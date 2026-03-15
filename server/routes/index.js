const express = require('express');
const router = express.Router();
const verseController = require('../controllers/verseController');

// GET /api/verse?sura=1&aya=1
router.get('/verse', verseController.getVerse);

// GET /api/surah/:suraNumber
router.get('/surah/:suraNumber', verseController.getSurah);

// GET /api/search?q=...
router.get('/search', verseController.searchVerses);

// GET /api/random
router.get('/random', verseController.getRandomVerse);

module.exports = router;
