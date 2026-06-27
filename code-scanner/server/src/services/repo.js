const simpleGit = require('simple-git');
const fs = require('fs');
const path = require('path');

const TEMP_DIR = path.resolve('./temp-repos');
const ALLOWED_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.py', '.go', '.java', '.rb', '.rs']);
const MAX_FILES = 15;
const MAX_FILE_LINES = 120;

// Ensure temp dir exists
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

// ── validation ─────────────────────────────────────────────────────────────

function validateGitHubUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'github.com') throw new Error('Only GitHub URLs are supported.');
    const parts = parsed.pathname.replace(/^\//, '').split('/');
    if (parts.length < 2 || !parts[0] || !parts[1]) throw new Error('Invalid GitHub repo URL format.');
    // block obviously dangerous paths
    if (parts.some(p => p.includes('..') || p.includes(';') || p.includes('&'))) {
      throw new Error('Invalid URL.');
    }
    return true;
  } catch (err) {
    throw new Error(err.message || 'Invalid URL.');
  }
}

// ── file collection ────────────────────────────────────────────────────────

function collectFiles(dir) {
  const files = [];
  const blocked = ['node_modules', '.git', 'dist', 'build', '.next', 'vendor', '__pycache__'];

  function walk(current) {
    if (files.length >= MAX_FILES * 3) return; // collect extra, slice later
    let entries;
    try { entries = fs.readdirSync(current); } catch { return; }

    for (const entry of entries) {
      if (blocked.some(b => entry === b)) continue;
      const full = path.join(current, entry);
      // prevent path traversal
      if (!full.startsWith(dir)) continue;
      try {
        const stat = fs.statSync(full);
        if (stat.isDirectory()) { walk(full); continue; }
        if (stat.size > 200_000) continue; // skip files > 200kb
        if (ALLOWED_EXTS.has(path.extname(entry))) files.push(full);
      } catch { continue; }
    }
  }

  walk(dir);
  return files;
}

// ── snapshot builder ───────────────────────────────────────────────────────

function buildSnapshot(files, repoPath) {
  return files.slice(0, MAX_FILES).map(f => {
    const rel = path.relative(repoPath, f);
    let lines;
    try {
      lines = fs.readFileSync(f, 'utf-8').split('\n').slice(0, MAX_FILE_LINES).join('\n');
    } catch {
      lines = '// could not read file';
    }
    return `### ${rel}\n\`\`\`\n${lines}\n\`\`\``;
  }).join('\n\n');
}

// ── clone + cleanup ────────────────────────────────────────────────────────

async function cloneRepo(repoUrl) {
  validateGitHubUrl(repoUrl);

  const repoName = repoUrl.split('/').pop()?.replace(/\.git$/, '').replace(/[^a-zA-Z0-9-_]/g, '') || 'repo';
  const repoPath = path.join(TEMP_DIR, `${repoName}-${Date.now()}`);

  const git = simpleGit();
  // timeout after 30s
  await Promise.race([
    git.clone(repoUrl, repoPath, ['--depth', '1', '--single-branch']),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Clone timed out after 30s.')), 30_000)),
  ]);

  return repoPath;
}

function cleanupRepo(repoPath) {
  if (!repoPath || !repoPath.startsWith(TEMP_DIR)) return; // safety check
  try { fs.rmSync(repoPath, { recursive: true, force: true }); } catch { /* best effort */ }
}

// ── stale cleanup (run on startup) ────────────────────────────────────────

function cleanupStaleRepos() {
  try {
    const entries = fs.readdirSync(TEMP_DIR);
    const ONE_HOUR = 60 * 60 * 1000;
    for (const entry of entries) {
      const full = path.join(TEMP_DIR, entry);
      try {
        const stat = fs.statSync(full);
        if (Date.now() - stat.mtimeMs > ONE_HOUR) {
          fs.rmSync(full, { recursive: true, force: true });
        }
      } catch { continue; }
    }
  } catch { /* ignore */ }
}

cleanupStaleRepos();

module.exports = { validateGitHubUrl, cloneRepo, cleanupRepo, collectFiles, buildSnapshot };
