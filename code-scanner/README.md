# code.scanner

AI-powered architecture review and code polish tool.  
Paste a file to get it rewritten cleanly, or point it at a GitHub repo for an architectural deep-dive.

Built with: React + TypeScript · Express · Socket.io · Groq (Llama 3.3 70B) · Vite

---

## Local setup

### 1. Clone and install

```bash
# Backend
cd server
npm install
cp .env.example .env
# → paste your Groq API key into .env

# Frontend
cd ../client
npm install
cp .env.example .env
# → VITE_API_URL=http://localhost:5000 (already set)
```

### 2. Get a free Groq API key

1. Go to [console.groq.com](https://console.groq.com)
2. Sign up (free, no credit card)
3. Create an API key
4. Paste it into `server/.env` as `GROQ_API_KEY`

### 3. Run locally

```bash
# Terminal 1 — backend
cd server && npm run dev

# Terminal 2 — frontend
cd client && npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## Deployment (free)

### Backend → Render

1. Push the `server/` folder to a GitHub repo (or a monorepo)
2. Go to [render.com](https://render.com) → New Web Service
3. Connect your GitHub repo
4. Set:
   - Build command: `npm install`
   - Start command: `node index.js`
   - Environment variable: `GROQ_API_KEY=your_key`
5. Deploy — Render gives you a free HTTPS URL

### Frontend → GitHub Pages

1. In `client/.env`, set `VITE_API_URL=https://your-render-url.onrender.com`
2. Build: `cd client && npm run build`
3. Push the `client/dist/` folder to your `gh-pages` branch
4. Enable GitHub Pages in repo settings → point to `gh-pages` branch

Or use [Vercel](https://vercel.com) for the frontend — it's even easier (import repo, set env var, done).

---

## What it does

### Repo scan
- Clones any public GitHub repo (shallow clone, fast)
- Reads up to 15 source files (.js, .jsx, .ts, .tsx, .py, .go, .java)
- AI analyzes architecture, performance, cost inefficiencies, and security
- Returns a score (0–100) + prioritized findings with concrete fixes

### Code polish
- Paste any file → AI rewrites it cleanly
- Side-by-side diff view (original vs. polished)
- Changelog of every improvement with type label (fix / performance / style / architecture)
- One-click copy of polished code

---

## Project structure

```
code-scanner/
├── client/          # React + TypeScript + Vite
│   ├── src/
│   │   ├── App.tsx  # All UI and logic
│   │   └── main.tsx
│   ├── index.html
│   └── vite.config.ts
└── server/          # Express + Socket.io + Groq
    ├── index.js     # All routes and AI calls
    └── .env         # GROQ_API_KEY (never commit this)
```
