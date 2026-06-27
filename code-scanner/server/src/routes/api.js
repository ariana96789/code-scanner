const express = require('express');
const { analyzeRepo, polishCode, generateFixGuide } = require('../services/ai');
const { cloneRepo, cleanupRepo, collectFiles, buildSnapshot } = require('../services/repo');
const { repoLimiter, polishLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const MAX_CODE_CHARS = 50_000; // ~12k tokens — hard ceiling on polish input

// ── POST /api/scan-repo ────────────────────────────────────────────────────

router.post('/scan-repo', repoLimiter, async (req, res) => {
  const { repoUrl, socketId } = req.body;

  if (!repoUrl || typeof repoUrl !== 'string') {
    return res.status(400).json({ error: 'repoUrl is required.' });
  }

  // grab socket for live progress (non-critical — scan continues even without it)
  const io = req.app.get('io');
  const emit = (step, progress) => {
    try {
      const socket = io?.sockets.sockets.get(socketId);
      if (socket) socket.emit('progress', { step, progress });
    } catch { /* non-fatal */ }
  };

  let repoPath = null;

  try {
    emit('Cloning repository...', 10);
    repoPath = await cloneRepo(repoUrl);

    emit('Collecting source files...', 35);
    const files = collectFiles(repoPath);

    if (files.length === 0) {
      cleanupRepo(repoPath);
      return res.status(422).json({ error: 'No supported source files found in this repository.' });
    }

    const snapshot = buildSnapshot(files, repoPath);
    emit(`Analyzing ${Math.min(files.length, 15)} files with AI...`, 60);

    const result = await analyzeRepo(snapshot);

    cleanupRepo(repoPath);
    repoPath = null;

    emit('Done', 100);
    return res.json({ success: true, ...result, fileCount: files.length });

  } catch (err) {
    cleanupRepo(repoPath);
    console.error('[scan-repo]', err.message);

    const status = err.message.includes('Invalid') || err.message.includes('Only GitHub') ? 400 : 500;
    return res.status(status).json({ error: err.message });
  }
});

// ── POST /api/polish ───────────────────────────────────────────────────────

router.post('/polish', polishLimiter, async (req, res) => {
  const { code, filename } = req.body;

  if (!code || typeof code !== 'string' || !code.trim()) {
    return res.status(400).json({ error: 'code is required.' });
  }
  if (code.length > MAX_CODE_CHARS) {
    return res.status(413).json({ error: `Code too large. Max ${MAX_CODE_CHARS / 1000}k characters.` });
  }

  const safeName = typeof filename === 'string'
    ? filename.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64) || 'file.ts'
    : 'file.ts';

  try {
    const result = await polishCode(code, safeName);
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[polish]', err.message);
    return res.status(500).json({ error: 'AI polish failed. Try again.' });
  }
});

// ── POST /api/fix-guide ────────────────────────────────────────────────────

router.post('/fix-guide', polishLimiter, async (req, res) => {
  const { issue } = req.body;

  if (!issue || typeof issue !== 'object') {
    return res.status(400).json({ error: 'issue is required.' });
  }

  // whitelist only the fields we actually send to the AI
  const safeIssue = {
    title:       String(issue.title       || '').slice(0, 200),
    category:    String(issue.category    || '').slice(0, 100),
    severity:    String(issue.severity    || '').slice(0, 20),
    description: String(issue.description || '').slice(0, 500),
    suggestion:  String(issue.suggestion  || '').slice(0, 500),
    file:        issue.file ? String(issue.file).slice(0, 200) : null,
  };

  try {
    const guide = await generateFixGuide(safeIssue);
    return res.json({ success: true, guide });
  } catch (err) {
    console.error('[fix-guide]', err.message);
    return res.status(500).json({ error: 'Could not generate fix guide.' });
  }
});

module.exports = router;
