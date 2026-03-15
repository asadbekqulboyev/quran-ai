const verseService = require('../services/verseService');

/**
 * GET /api/verse?sura=1&aya=1
 * Bitta oyatni sura va aya raqami bo'yicha qaytaradi
 *
 * Sample response:
 * {
 *   "sura_number": 1,
 *   "aya_number": 1,
 *   "arabic_text": "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ",
 *   "translation": "Mehribon va rahmdil Allohning nomi bilan",
 *   "footnotes": null
 * }
 */
async function getVerse(req, res) {
  const { sura, aya } = req.query;

  if (!sura || !aya) {
    return res.status(400).json({ error: 'sura va aya parametrlari majburiy' });
  }

  const suraNum = parseInt(sura);
  const ayaNum = parseInt(aya);

  if (isNaN(suraNum) || isNaN(ayaNum) || suraNum < 1 || ayaNum < 1) {
    return res.status(400).json({ error: 'sura va aya musbat son bo\'lishi shart' });
  }

  try {
    const verse = await verseService.getVerseBySuraAya(suraNum, ayaNum);

    if (!verse) {
      return res.status(404).json({ error: 'Oyat topilmadi' });
    }

    return res.json(verse);
  } catch (err) {
    console.error('[getVerse]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

/**
 * GET /api/surah/:suraNumber
 * Berilgan suradagi barcha oyatlarni qaytaradi
 *
 * Sample response:
 * [
 *   { "sura_number": 1, "aya_number": 1, "arabic_text": "...", "translation": "...", "footnotes": null },
 *   ...
 * ]
 */
async function getSurah(req, res) {
  const suraNum = parseInt(req.params.suraNumber);

  if (isNaN(suraNum) || suraNum < 1 || suraNum > 114) {
    return res.status(400).json({ error: 'Sura raqami 1 dan 114 gacha bo\'lishi kerak' });
  }

  try {
    const verses = await verseService.getSurah(suraNum);

    if (!verses) {
      return res.status(404).json({ error: 'Sura topilmadi' });
    }

    return res.json(verses);
  } catch (err) {
    console.error('[getSurah]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

/**
 * GET /api/search?q=rahmat
 * Tarjima matni bo'yicha qidiruv (ILIKE, limit 20)
 *
 * Sample response:
 * [
 *   { "sura_number": 1, "aya_number": 1, "arabic_text": "...", "translation": "...", "footnotes": null },
 *   ...
 * ]
 */
async function searchVerses(req, res) {
  const { q } = req.query;

  if (!q || q.trim().length === 0) {
    return res.status(400).json({ error: 'q (qidiruv so\'zi) majburiy' });
  }

  if (q.trim().length < 2) {
    return res.status(400).json({ error: 'Qidiruv so\'zi kamida 2 ta belgi bo\'lishi kerak' });
  }

  try {
    const results = await verseService.searchVerses(q.trim());
    return res.json(results);
  } catch (err) {
    console.error('[searchVerses]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

/**
 * GET /api/random
 * Tasodifiy bitta oyat qaytaradi
 *
 * Sample response:
 * { "sura_number": 36, "aya_number": 82, "arabic_text": "...", "translation": "...", "footnotes": null }
 */
async function getRandomVerse(req, res) {
  try {
    const verse = await verseService.getRandomVerse();
    return res.json(verse);
  } catch (err) {
    console.error('[getRandomVerse]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

module.exports = {
  getVerse,
  getSurah,
  searchVerses,
  getRandomVerse,
};
