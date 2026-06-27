import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

// ── types ──────────────────────────────────────────────────────────────────

type Mode = 'repo' | 'polish';
type Severity = 'high' | 'medium' | 'low';
type ChangeType = 'fix' | 'performance' | 'style' | 'architecture';

interface Issue {
  severity: Severity;
  category: string;
  title: string;
  description: string;
  suggestion: string;
  file?: string;
}

interface RepoResult {
  summary: string;
  score: number;
  issues: Issue[];
  fileCount: number;
}

interface PolishChange {
  type: ChangeType;
  description: string;
}

interface PolishResult {
  polished: string;
  changes: PolishChange[];
  summary: string;
}

interface FixGuide {
  steps: { title: string; detail: string; code?: string }[];
  effort: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
}

// ── constants ──────────────────────────────────────────────────────────────

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const SEV_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

const SEV_COLOR: Record<Severity, string> = {
  high:   '#f85149',
  medium: '#e3b341',
  low:    '#3fb950',
};

const SEV_BG: Record<Severity, string> = {
  high:   'rgba(248,81,73,0.08)',
  medium: 'rgba(227,179,65,0.08)',
  low:    'rgba(63,185,80,0.08)',
};

const CHANGE_COLOR: Record<ChangeType, string> = {
  fix:          '#f85149',
  performance:  '#e3b341',
  style:        '#58a6ff',
  architecture: '#a371f7',
};

const EFFORT_COLOR: Record<string, string> = {
  low: '#3fb950', medium: '#e3b341', high: '#f85149'
};

// ── styles ─────────────────────────────────────────────────────────────────

const css = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:ital,wght@0,400;0,500;1,400&family=Inter:wght@400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    background: #0d1117;
    color: #c9d1d9;
    font-family: 'Inter', sans-serif;
    min-height: 100vh;
  }

  .app {
    max-width: 960px;
    margin: 0 auto;
    padding: 3rem 1.5rem 5rem;
  }

  .header { text-align: center; margin-bottom: 3rem; }
  .header h1 {
    font-family: 'DM Mono', monospace;
    font-size: 1.9rem;
    font-weight: 500;
    color: #e6edf3;
    letter-spacing: -0.03em;
  }
  .header h1 span { color: #58a6ff; }
  .header p { color: #8b949e; font-size: 0.85rem; margin-top: 0.5rem; }

  .mode-toggle {
    display: flex;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 10px;
    padding: 4px;
    margin-bottom: 1.75rem;
    gap: 4px;
  }
  .mode-btn {
    flex: 1;
    padding: 0.6rem 1rem;
    background: none;
    border: none;
    border-radius: 7px;
    color: #8b949e;
    font-family: 'DM Mono', monospace;
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 0.15s;
  }
  .mode-btn.active { background: #21262d; color: #e6edf3; box-shadow: 0 1px 3px rgba(0,0,0,0.4); }
  .mode-btn:hover:not(.active) { color: #c9d1d9; }

  .input-group { margin-bottom: 1rem; }
  .input-label {
    display: block;
    font-size: 0.72rem;
    color: #8b949e;
    font-family: 'DM Mono', monospace;
    margin-bottom: 0.4rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .text-input {
    width: 100%;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 8px;
    color: #c9d1d9;
    font-family: 'DM Mono', monospace;
    font-size: 0.82rem;
    padding: 0.65rem 0.9rem;
    outline: none;
    transition: border-color 0.15s;
  }
  .text-input:focus { border-color: #388bfd; }
  .text-input::placeholder { color: #484f58; }

  .editor-wrap { position: relative; }
  .editor-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #161b22;
    border: 1px solid #30363d;
    border-bottom: none;
    border-radius: 8px 8px 0 0;
    padding: 0.5rem 0.9rem;
  }
  .editor-filename { font-family: 'DM Mono', monospace; font-size: 0.75rem; color: #8b949e; }
  .editor-lang {
    font-family: 'DM Mono', monospace;
    font-size: 0.68rem;
    color: #58a6ff;
    background: rgba(88,166,255,0.1);
    padding: 2px 8px;
    border-radius: 4px;
  }
  .code-textarea {
    width: 100%;
    background: #161b22;
    border: 1px solid #30363d;
    border-top: none;
    border-radius: 0 0 8px 8px;
    color: #c9d1d9;
    font-family: 'DM Mono', monospace;
    font-size: 0.78rem;
    line-height: 1.65;
    padding: 1rem;
    resize: vertical;
    min-height: 280px;
    outline: none;
    tab-size: 2;
    transition: border-color 0.15s;
  }
  .code-textarea:focus { border-color: #388bfd; }
  .code-textarea::placeholder { color: #484f58; }

  .scan-btn {
    width: 100%;
    margin-top: 1.25rem;
    padding: 0.8rem;
    background: #1f6feb;
    color: #fff;
    border: none;
    border-radius: 8px;
    font-family: 'DM Mono', monospace;
    font-size: 0.85rem;
    cursor: pointer;
    transition: background 0.15s, opacity 0.15s;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
  }
  .scan-btn:hover:not(:disabled) { background: #388bfd; }
  .scan-btn:disabled { opacity: 0.5; cursor: not-allowed; }

  .progress-wrap {
    margin-top: 1.25rem;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 8px;
    padding: 1rem 1.25rem;
  }
  .progress-step {
    font-family: 'DM Mono', monospace;
    font-size: 0.75rem;
    color: #8b949e;
    margin-bottom: 0.6rem;
  }
  .progress-step::before { content: '> '; color: #58a6ff; }
  .bar-track { background: #21262d; border-radius: 4px; height: 3px; overflow: hidden; }
  .bar-fill { background: linear-gradient(90deg, #1f6feb, #58a6ff); height: 100%; border-radius: 4px; transition: width 0.5s ease; }

  .results { margin-top: 2rem; }
  .results-top {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: start;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }
  .results-summary { font-size: 0.85rem; color: #8b949e; line-height: 1.6; }
  .score-ring { width: 72px; height: 72px; flex-shrink: 0; }
  .results-meta {
    font-family: 'DM Mono', monospace;
    font-size: 0.72rem;
    color: #484f58;
    margin-bottom: 1.25rem;
  }
  .section-label {
    font-family: 'DM Mono', monospace;
    font-size: 0.72rem;
    color: #8b949e;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 0.75rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .section-label::after { content: ''; flex: 1; height: 1px; background: #21262d; }

  /* issue cards */
  .issue-card {
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 8px;
    margin-bottom: 0.6rem;
    border-left: 3px solid transparent;
    overflow: hidden;
  }
  .issue-main {
    padding: 1rem 1.25rem;
    cursor: pointer;
    transition: background 0.12s;
  }
  .issue-main:hover { background: rgba(255,255,255,0.02); }
  .issue-top {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.4rem;
  }
  .issue-title { font-size: 0.83rem; color: #e6edf3; font-weight: 500; }
  .sev-badge {
    font-family: 'DM Mono', monospace;
    font-size: 0.62rem;
    padding: 2px 7px;
    border-radius: 4px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    flex-shrink: 0;
  }
  .cat-badge {
    font-family: 'DM Mono', monospace;
    font-size: 0.62rem;
    padding: 2px 7px;
    border-radius: 4px;
    background: #21262d;
    color: #8b949e;
    flex-shrink: 0;
  }
  .issue-file {
    font-family: 'DM Mono', monospace;
    font-size: 0.68rem;
    color: #484f58;
    margin-left: auto;
  }
  .issue-desc { font-size: 0.8rem; color: #8b949e; line-height: 1.55; }

  .fix-trigger {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.65rem;
    font-size: 0.78rem;
    color: #58a6ff;
    background: rgba(88,166,255,0.07);
    border: none;
    border-left: 2px solid #1f6feb;
    border-radius: 0 6px 6px 0;
    padding: 0.5rem 0.75rem;
    width: 100%;
    text-align: left;
    cursor: pointer;
    font-family: 'Inter', sans-serif;
    transition: background 0.15s;
  }
  .fix-trigger:hover { background: rgba(88,166,255,0.12); }
  .fix-trigger .arrow {
    font-size: 0.7rem;
    transition: transform 0.2s;
    flex-shrink: 0;
  }
  .fix-trigger .arrow.open { transform: rotate(90deg); }

  /* fix guide panel */
  .fix-guide {
    border-top: 1px solid #21262d;
    background: #0d1117;
    padding: 1.25rem;
    animation: slideDown 0.2s ease;
  }
  @keyframes slideDown { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }

  .fix-meta {
    display: flex;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .fix-meta-item {
    font-family: 'DM Mono', monospace;
    font-size: 0.68rem;
    color: #8b949e;
  }
  .fix-meta-item span { font-weight: 500; }

  .fix-loading {
    font-family: 'DM Mono', monospace;
    font-size: 0.75rem;
    color: #8b949e;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0;
  }
  .fix-loading::before { content: '> '; color: #58a6ff; }

  .fix-steps { display: flex; flex-direction: column; gap: 0.75rem; }
  .fix-step {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
  }
  .step-num {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #21262d;
    border: 1px solid #30363d;
    font-family: 'DM Mono', monospace;
    font-size: 0.65rem;
    color: #58a6ff;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 1px;
  }
  .step-content { flex: 1; }
  .step-title { font-size: 0.82rem; color: #e6edf3; font-weight: 500; margin-bottom: 0.25rem; }
  .step-detail { font-size: 0.78rem; color: #8b949e; line-height: 1.55; }
  .step-code {
    margin-top: 0.5rem;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 6px;
    padding: 0.6rem 0.8rem;
    font-family: 'DM Mono', monospace;
    font-size: 0.72rem;
    color: #c9d1d9;
    white-space: pre-wrap;
    word-break: break-all;
  }

  /* polish */
  .polish-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }
  @media (max-width: 640px) { .polish-grid { grid-template-columns: 1fr; } }
  .polish-panel {
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 8px;
    overflow: hidden;
  }
  .polish-panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.55rem 0.9rem;
    border-bottom: 1px solid #21262d;
    background: #0d1117;
  }
  .polish-panel-label { font-family: 'DM Mono', monospace; font-size: 0.7rem; color: #8b949e; }
  .copy-btn {
    font-family: 'DM Mono', monospace;
    font-size: 0.68rem;
    color: #58a6ff;
    background: none;
    border: none;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 4px;
    transition: background 0.15s;
  }
  .copy-btn:hover { background: rgba(88,166,255,0.1); }
  .polish-code {
    font-family: 'DM Mono', monospace;
    font-size: 0.75rem;
    line-height: 1.65;
    color: #c9d1d9;
    padding: 1rem;
    white-space: pre-wrap;
    word-break: break-all;
    max-height: 480px;
    overflow-y: auto;
  }
  .change-item {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    padding: 0.6rem 0;
    border-bottom: 1px solid #21262d;
    font-size: 0.8rem;
    color: #8b949e;
    line-height: 1.5;
  }
  .change-item:last-child { border-bottom: none; }
  .change-type {
    font-family: 'DM Mono', monospace;
    font-size: 0.65rem;
    padding: 2px 7px;
    border-radius: 4px;
    flex-shrink: 0;
    margin-top: 1px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .spinner {
    width: 12px; height: 12px;
    border: 2px solid rgba(255,255,255,0.2);
    border-top-color: #fff;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
    flex-shrink: 0;
  }
  .spinner-sm {
    width: 10px; height: 10px;
    border: 1.5px solid rgba(88,166,255,0.2);
    border-top-color: #58a6ff;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
    flex-shrink: 0;
    display: inline-block;
  }
  @keyframes spin { to { transform: rotate(360deg); } }

  .error-box {
    margin-top: 1rem;
    background: rgba(248,81,73,0.08);
    border: 1px solid rgba(248,81,73,0.3);
    border-radius: 8px;
    padding: 0.75rem 1rem;
    font-size: 0.8rem;
    color: #f85149;
    font-family: 'DM Mono', monospace;
  }
`;

// ── score ring ─────────────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 75 ? '#3fb950' : score >= 45 ? '#e3b341' : '#f85149';
  return (
    <svg className="score-ring" viewBox="0 0 72 72">
      <circle cx="36" cy="36" r={r} fill="none" stroke="#21262d" strokeWidth="5" />
      <circle cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="5"
        strokeDasharray={`${fill} ${circ}`} strokeLinecap="round" transform="rotate(-90 36 36)" />
      <text x="36" y="40" textAnchor="middle" fill={color}
        fontSize="14" fontFamily="DM Mono, monospace" fontWeight="500">{score}</text>
    </svg>
  );
}

// ── issue card ─────────────────────────────────────────────────────────────

function IssueCard({ issue }: { issue: Issue }) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState<FixGuide | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(false);

  const fetchGuide = async () => {
    if (guide) { setOpen(o => !o); return; }
    setOpen(true);
    setLoadingGuide(true);
    try {
      const res = await fetch(`${API}/api/fix-guide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issue }),
      });
      const data = await res.json();
      if (data.success) setGuide(data.guide);
    } catch {
      setGuide({ steps: [{ title: 'Error', detail: 'Could not load guide. Check your connection.' }], effort: 'low', impact: 'low' });
    } finally {
      setLoadingGuide(false);
    }
  };

  return (
    <div className="issue-card" style={{ borderLeftColor: SEV_COLOR[issue.severity], background: SEV_BG[issue.severity] }}>
      <div className="issue-main" onClick={fetchGuide}>
        <div className="issue-top">
          <span className="issue-title">{issue.title}</span>
          <span className="sev-badge" style={{ background: `${SEV_COLOR[issue.severity]}18`, color: SEV_COLOR[issue.severity] }}>
            {issue.severity}
          </span>
          <span className="cat-badge">{issue.category}</span>
          {issue.file && <span className="issue-file">{issue.file}</span>}
        </div>
        <div className="issue-desc">{issue.description}</div>
        <button className="fix-trigger" onClick={e => { e.stopPropagation(); fetchGuide(); }}>
          <span className={`arrow${open ? ' open' : ''}`}>▶</span>
          {issue.suggestion}
        </button>
      </div>

      {open && (
        <div className="fix-guide">
          {loadingGuide ? (
            <div className="fix-loading">
              <span className="spinner-sm" /> Generating step-by-step fix...
            </div>
          ) : guide && (
            <>
              <div className="fix-meta">
                <div className="fix-meta-item">
                  effort: <span style={{ color: EFFORT_COLOR[guide.effort] }}>{guide.effort}</span>
                </div>
                <div className="fix-meta-item">
                  impact: <span style={{ color: EFFORT_COLOR[guide.impact] }}>{guide.impact}</span>
                </div>
              </div>
              <div className="fix-steps">
                {guide.steps.map((step, i) => (
                  <div key={i} className="fix-step">
                    <div className="step-num">{i + 1}</div>
                    <div className="step-content">
                      <div className="step-title">{step.title}</div>
                      <div className="step-detail">{step.detail}</div>
                      {step.code && <pre className="step-code">{step.code}</pre>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── main app ───────────────────────────────────────────────────────────────

export default function App() {
  const [mode, setMode] = useState<Mode>('repo');
  const [repoUrl, setRepoUrl] = useState('');
  const [repoResult, setRepoResult] = useState<RepoResult | null>(null);
  const [code, setCode] = useState('');
  const [filename, setFilename] = useState('MyComponent.tsx');
  const [polishResult, setPolishResult] = useState<PolishResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStep, setProgressStep] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    socketRef.current = io(API);
    socketRef.current.on('progress', ({ step, progress }: { step: string; progress: number }) => {
      setProgressStep(step);
      setProgress(progress);
    });
    return () => { socketRef.current?.disconnect(); };
  }, []);

  const ext = filename.split('.').pop() || 'ts';

  const copyCode = useCallback(() => {
    if (polishResult?.polished) {
      navigator.clipboard.writeText(polishResult.polished);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }, [polishResult]);

  const handleScan = async () => {
    setError('');
    setLoading(true);
    setProgress(0);
    setProgressStep('Starting...');
    setRepoResult(null);
    setPolishResult(null);

    try {
      if (mode === 'repo') {
        if (!repoUrl.trim()) throw new Error('Enter a GitHub repo URL');
        setProgressStep('Connecting...');
        const res = await fetch(`${API}/api/scan-repo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repoUrl, socketId: socketRef.current?.id }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Scan failed');
        // sort high → medium → low
        data.issues = [...data.issues].sort((a: Issue, b: Issue) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);
        setRepoResult(data);
      } else {
        if (!code.trim()) throw new Error('Paste some code first');
        setProgressStep('Sending to AI...');
        setProgress(30);
        const res = await fetch(`${API}/api/polish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, filename }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Polish failed');
        setProgress(100);
        setProgressStep('Done');
        setPolishResult(data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const btnLabel = loading
    ? mode === 'repo' ? 'Scanning repository...' : 'Polishing code...'
    : mode === 'repo' ? 'Scan repository' : 'Polish code';

  return (
    <>
      <style>{css}</style>
      <div className="app">
        <div className="header">
          <h1>// code<span>.</span>scanner</h1>
          <p>Architecture review &amp; AI-powered code polish</p>
        </div>

        <div className="mode-toggle">
          <button className={`mode-btn${mode === 'repo' ? ' active' : ''}`} onClick={() => setMode('repo')}>repo scan</button>
          <button className={`mode-btn${mode === 'polish' ? ' active' : ''}`} onClick={() => setMode('polish')}>polish code</button>
        </div>

        {mode === 'repo' ? (
          <div className="input-group">
            <label className="input-label">GitHub repo URL</label>
            <input className="text-input" value={repoUrl} onChange={e => setRepoUrl(e.target.value)}
              placeholder="https://github.com/username/repo"
              onKeyDown={e => e.key === 'Enter' && !loading && handleScan()} />
          </div>
        ) : (
          <>
            <div className="input-group">
              <label className="input-label">Filename</label>
              <input className="text-input" value={filename} onChange={e => setFilename(e.target.value)} style={{ maxWidth: 260 }} />
            </div>
            <div className="editor-wrap">
              <div className="editor-header">
                <span className="editor-filename">{filename}</span>
                <span className="editor-lang">{ext}</span>
              </div>
              <textarea className="code-textarea" value={code} onChange={e => setCode(e.target.value)}
                placeholder={'// paste your code here\n// AI will rewrite it cleanly and explain every change'}
                spellCheck={false} />
            </div>
          </>
        )}

        <button className="scan-btn" onClick={handleScan} disabled={loading}>
          {loading && <span className="spinner" />}
          {btnLabel}
        </button>

        {error && <div className="error-box">{error}</div>}

        {loading && (
          <div className="progress-wrap">
            <div className="progress-step">{progressStep}</div>
            <div className="bar-track"><div className="bar-fill" style={{ width: `${progress}%` }} /></div>
          </div>
        )}

        {repoResult && (
          <div className="results">
            <div className="results-top">
              <div>
                <div className="results-summary">{repoResult.summary}</div>
                <div className="results-meta" style={{ marginTop: '0.5rem' }}>
                  {repoResult.fileCount} files scanned · {repoResult.issues.length} findings
                </div>
              </div>
              <ScoreRing score={repoResult.score} />
            </div>
            <div className="section-label">findings</div>
            {repoResult.issues.map((issue, i) => <IssueCard key={i} issue={issue} />)}
          </div>
        )}

        {polishResult && (
          <div className="results">
            <div className="results-summary" style={{ marginBottom: '1.25rem' }}>{polishResult.summary}</div>
            <div className="section-label">before → after</div>
            <div className="polish-grid">
              <div className="polish-panel">
                <div className="polish-panel-header">
                  <span className="polish-panel-label">original</span>
                </div>
                <pre className="polish-code">{code}</pre>
              </div>
              <div className="polish-panel">
                <div className="polish-panel-header">
                  <span className="polish-panel-label">polished</span>
                  <button className="copy-btn" onClick={copyCode}>{copied ? 'copied ✓' : 'copy'}</button>
                </div>
                <pre className="polish-code">{polishResult.polished}</pre>
              </div>
            </div>
            <div className="section-label">changes</div>
            <div className="polish-panel" style={{ padding: '0 1rem' }}>
              {polishResult.changes.map((c, i) => (
                <div key={i} className="change-item">
                  <span className="change-type" style={{ background: `${CHANGE_COLOR[c.type]}18`, color: CHANGE_COLOR[c.type] }}>
                    {c.type}
                  </span>
                  {c.description}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
