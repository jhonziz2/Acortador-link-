'use strict';

const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── In-Memory Database ───────────────────────────────────────────────────────
// Map<shortCode, { originalUrl, createdAt, visits }>
const db = new Map();

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Generates a random alphanumeric code of the given length.
 * Uses crypto.randomBytes for better randomness.
 */
function generateCode(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join('');
}

/**
 * Validates that the provided string is a well-formed HTTP/HTTPS URL.
 */
function isValidUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Finds an existing code if the same URL was already shortened.
 */
function findExistingCode(originalUrl) {
  for (const [code, entry] of db.entries()) {
    if (entry.originalUrl === originalUrl) return code;
  }
  return null;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

/**
 * POST /api/shorten
 * Body: { url: "https://..." }
 * Returns: { shortCode, shortUrl, originalUrl }
 */
app.post('/api/shorten', (req, res) => {
  const { url } = req.body;

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Campo "url" requerido.' });
  }

  const trimmed = url.trim();

  if (!isValidUrl(trimmed)) {
    return res.status(400).json({
      error: 'URL inválida. Debe comenzar con http:// o https://',
    });
  }

  // Reuse existing code if URL was already shortened
  const existing = findExistingCode(trimmed);
  if (existing) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    return res.json({
      shortCode: existing,
      shortUrl: `${baseUrl}/${existing}`,
      originalUrl: trimmed,
      reused: true,
    });
  }

  // Generate a unique code
  let code;
  let attempts = 0;
  do {
    code = generateCode(6);
    attempts++;
    if (attempts > 100) {
      return res.status(500).json({ error: 'No se pudo generar un código único. Intenta de nuevo.' });
    }
  } while (db.has(code));

  db.set(code, {
    originalUrl: trimmed,
    createdAt: new Date().toISOString(),
    visits: 0,
  });

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  return res.status(201).json({
    shortCode: code,
    shortUrl: `${baseUrl}/${code}`,
    originalUrl: trimmed,
    reused: false,
  });
});

/**
 * GET /api/stats
 * Returns stats for all stored URLs (for demo purposes).
 */
app.get('/api/stats', (req, res) => {
  const stats = [];
  for (const [code, entry] of db.entries()) {
    stats.push({ code, ...entry });
  }
  // Most recent first
  stats.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return res.json({ total: stats.length, urls: stats });
});

/**
 * GET /:code
 * Looks up the code and redirects (302) to the original URL.
 * 302 (Found/Temporary) is preferred over 301 so browsers don't cache it permanently,
 * which allows future changes to the mapping.
 */
app.get('/:code', (req, res) => {
  const { code } = req.params;

  // Ignore favicon requests etc.
  if (code === 'favicon.ico') {
    return res.status(204).end();
  }

  const entry = db.get(code);

  if (!entry) {
    // Return the SPA so it can show a "not found" message
    return res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
  }

  // Increment visit counter
  entry.visits += 1;

  return res.redirect(302, entry.originalUrl);
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n  URL Shortener running at http://localhost:${PORT}\n`);
});
