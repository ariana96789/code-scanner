const rateLimit = require('express-rate-limit');

// repo scan — expensive, allow 10 per hour per IP
const repoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many repo scans. Try again in an hour.' },
});

// polish + fix-guide — cheaper, allow 30 per 15 minutes per IP
const polishLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again in 15 minutes.' },
});

module.exports = { repoLimiter, polishLimiter };
