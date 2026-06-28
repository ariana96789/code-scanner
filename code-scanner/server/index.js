require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');
const apiRoutes = require('./src/routes/api');

// ── validate env on startup ────────────────────────────────────────────────

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ERROR: ANTHROPIC_API_KEY is not set. Add it to your .env file.');
  process.exit(1);
}

// ── app setup ──────────────────────────────────────────────────────────────

const app = express();
const server = http.createServer(app);

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:3000', 'http://localhost:5173'];

// security headers
app.use(helmet());

// CORS — locked to known origins in production
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? ALLOWED_ORIGINS : '*',
  methods: ['GET', 'POST'],
}));

// body parsing — 100kb hard limit
app.use(express.json({ limit: '100kb' }));

// socket.io — mirrors CORS policy
const io = new Server(server, {
  cors: {
    origin: process.env.NODE_ENV === 'production' ? ALLOWED_ORIGINS : '*',
    methods: ['GET', 'POST'],
  },
});

// make io available to route handlers
app.set('io', io);

// ── routes ─────────────────────────────────────────────────────────────────

app.use('/api', apiRoutes);

app.get('/health', (_, res) => res.json({ ok: true, env: process.env.NODE_ENV || 'development' }));

app.use((_, res) => res.status(404).json({ error: 'Not found.' }));

app.use((err, _req, res, _next) => {
  console.error('[unhandled]', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ── start ──────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 5000;
server.listen(PORT, () =>
  console.log(`Server running on :${PORT} [${process.env.NODE_ENV || 'development'}]`)
);