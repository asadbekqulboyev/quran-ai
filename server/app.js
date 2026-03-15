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

const createApp = require('./createApp');

const app = createApp();
const PORT = process.env.PORT || 3000;

// ─── Server ishga tushirish ───────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅  Quron AI server ishga tushdi → http://localhost:${PORT}`);
  console.log(`   NODE_ENV : ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
