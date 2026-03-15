'use strict';

/**
 * app.js — Express ilovasi kirish nuqtasi
 * ─────────────────────────────────────────────────────────────────────────────
 * - Middleware: CORS, JSON, statik fayllar
 * - API: /api  → quranRoutes
 * - Health:    /health
 * - Fallback:  barcha noma'lum yo'llar → public/index.html (SPA)
 */

require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const path    = require('path');

const quranRoutes = require('./routes/quranRoutes');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── CORS ─────────────────────────────────────────────────────────────────────
// Development: barcha origin
// Production:  faqat CORS_ORIGIN env da ko'rsatilgan domen
const corsOptions = {
  origin: process.env.NODE_ENV === 'production'
    ? (process.env.CORS_ORIGIN || false)
    : '*',
  methods: ['GET', 'POST'],
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// ─── Body parser ─────────────────────────────────────────────────────────────
app.use(express.json());

// ─── Statik fayllar (frontend) ────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '../public')));

// ─── API routelari ────────────────────────────────────────────────────────────
app.use('/api', quranRoutes);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── 404 va SPA fallback ──────────────────────────────────────────────────────
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint topilmadi' });
  }
  // Frontend SPA uchun index.html qaytariladi
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// ─── Global xato handleri ─────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[Unhandled Error]', err.stack);
  res.status(500).json({ error: 'Kutilmagan server xatosi' });
});

// ─── Server ishga tushirish ───────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅  Quron AI server ishga tushdi → http://localhost:${PORT}`);
  console.log(`   NODE_ENV : ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
