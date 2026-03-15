'use strict';

/**
 * quranRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Barcha /api/* route lari shu yerda ta'riflanadi.
 * app.js: app.use('/api', quranRoutes)
 */

const { Router } = require('express');
const ctrl = require('../controllers/quranController');

const router = Router();

// GET /api/verse?sura=1&aya=1  — Bitta oyat
router.get('/verse',           ctrl.getVerse);

// GET /api/surah/:suraNumber   — Butun sura
router.get('/surah/:suraNumber', ctrl.getSurah);

// GET /api/search?q=...        — Tarjima bo'yicha qidiruv (ILIKE, limit 20)
router.get('/search',          ctrl.searchVerses);

// GET /api/random              — Tasodifiy oyat
router.get('/random',          ctrl.getRandomVerse);

// POST /api/chat               — Qidiruv + AI yordamida javob
router.post('/chat',           ctrl.chat);

module.exports = router;
