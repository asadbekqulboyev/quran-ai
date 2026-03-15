'use strict';

/**
 * quranController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP request/response mantiq.
 * Input validation shu yerda — biznes mantiq quranService da.
 *
 * Endpointlar:
 *   GET /api/verse?sura=&aya=
 *   GET /api/surah/:suraNumber
 *   GET /api/search?q=
 *   GET /api/random
 */

const quranService = require('../services/quranService');
const chatService = require('../services/chatService');

const SURA_NAMES = [
  'fotiha', 'baqara', 'oli imron', 'niso', 'moida', "an'om", "a'rof", 'anfol', 'tavba', 'yunus',
  'hud', 'yusuf', "ra'd", 'ibrohim', 'hijr', 'nahl', 'isro', 'kahf', 'maryam', 'toha',
  'anbiyo', 'haj', "mo'minun", 'nur', 'furqon', 'shuaro', 'naml', 'qasas', 'ankabut', 'rum',
  'luqmon', 'sajda', 'ahzob', "saba'", 'fotir', 'yosin', 'soffot', 'sod', 'zumar', "g'ofir",
  'fussilat', "sho'ro", 'zuxruf', 'duxon', 'josiya', 'ahqof', 'muhammad', 'fath', 'hujurot', 'qof',
  'zoriyot', 'tur', 'najm', 'qamar', 'ar-rohman', 'voqea', 'hadid', 'mujodala', 'hashr', 'mumtahana',
  'soff', 'juma', 'munofiqun', "tag'obun", 'taloq', 'tahrim', 'mulk', 'qalam', 'haaqqa', 'maorij',
  'nuh', 'jin', 'muzzammil', 'muddassir', 'qiyomat', 'inson', 'mursalot', "naba'", 'naziot', 'abasa',
  'takvir', 'infitor', 'mutoffifun', 'inshiqoq', 'buruj', 'toriq', "a'lo", "g'oshiya", 'fajr', 'balad',
  'shams', 'layl', 'zuho', 'sharh', 'tiyn', 'alaq', 'qadr', 'bayyina', 'zalzala', 'odiyot',
  'qoria', 'takosur', 'asr', 'humaza', 'fil', 'quraysh', "mo'un", 'kavsar', 'kofirun', 'nasr',
  'masad', 'ixlos', 'falaq', 'nos',
];

const SURA_AYA_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
];

function normalizeIntentText(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[ʻʼʽ՚’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSurahNumberFromText(text) {
  const normalized = normalizeIntentText(text);

  const byNumber = normalized.match(/(\d{1,3})\s*[- ]?\s*sura/);
  if (byNumber) {
    const sura = parseInt(byNumber[1], 10);
    if (sura >= 1 && sura <= 114) return sura;
  }

  for (let i = 0; i < SURA_NAMES.length; i += 1) {
    const name = SURA_NAMES[i];
    if (!name) continue;
    if (normalized.includes(`${name} sura`) || normalized.includes(`${name} surasi`) || normalized.includes(name)) {
      return i + 1;
    }
  }

  return null;
}

function isLastVerseIntent(text) {
  const normalized = normalizeIntentText(text);
  return /oxirgi\s+oyat|so'nggi\s+oyat|eng\s+oxirgi\s+oyat/.test(normalized);
}

async function resolveDirectVerseIntent(message) {
  if (!isLastVerseIntent(message)) return null;

  const suraNumber = detectSurahNumberFromText(message);
  if (!suraNumber) return null;

  const ayaNumber = SURA_AYA_COUNTS[suraNumber - 1];
  if (!ayaNumber) return null;

  const verse = await quranService.getVerse(suraNumber, ayaNumber);
  if (!verse) return null;

  return {
    query: message,
    count: 1,
    results: [verse],
    answer: `${SURA_NAMES[suraNumber - 1]} surasining oxirgi oyati — ${ayaNumber}-oyat topildi.`,
    mode: 'direct-intent',
    model: null,
  };
}

function filterAndOrderResultsByKeys(results, keys) {
  const keyOrder = (keys || [])
    .map((key) => String(key || '').trim())
    .filter(Boolean);

  if (!keyOrder.length) return results || [];

  const resultMap = new Map((results || []).map((item) => [`${item.sura_number}:${item.aya_number}`, item]));
  return keyOrder.map((key) => resultMap.get(key)).filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/verse?sura=1&aya=1
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Bitta oyatni sura va aya raqami bo'yicha qaytaradi.
 *
 * Sample response (200):
 * {
 *   "sura_number": 1,
 *   "aya_number":  1,
 *   "arabic_text": "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ",
 *   "translation": "Mehribon va rahmdil Allohning nomi bilan",
 *   "footnotes":   null
 * }
 */
async function getVerse(req, res) {
  const sura = parseInt(req.query.sura, 10);
  const aya  = parseInt(req.query.aya,  10);

  if (!req.query.sura || !req.query.aya) {
    return res.status(400).json({ error: 'sura va aya query parametrlari majburiy' });
  }
  if (isNaN(sura) || isNaN(aya) || sura < 1 || sura > 114 || aya < 1) {
    return res.status(400).json({ error: 'sura: 1–114, aya: 1 dan katta musbat son bo\'lishi kerak' });
  }

  try {
    const verse = await quranService.getVerse(sura, aya);
    if (!verse) {
      return res.status(404).json({ error: `Sura ${sura}, oyat ${aya} topilmadi` });
    }
    return res.json(verse);
  } catch (err) {
    console.error('[getVerse]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/surah/:suraNumber
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Sura ichidagi barcha oyatlarni aya tartibida qaytaradi.
 *
 * Sample response (200):
 * [
 *   { "sura_number": 1, "aya_number": 1, "arabic_text": "...", "translation": "...", "footnotes": null },
 *   { "sura_number": 1, "aya_number": 2, "arabic_text": "...", "translation": "...", "footnotes": null }
 * ]
 */
async function getSurah(req, res) {
  const sura = parseInt(req.params.suraNumber, 10);

  if (isNaN(sura) || sura < 1 || sura > 114) {
    return res.status(400).json({ error: 'Sura raqami 1 dan 114 gacha bo\'lishi kerak' });
  }

  try {
    const verses = await quranService.getSurah(sura);
    if (!verses) {
      return res.status(404).json({ error: `Sura ${sura} topilmadi` });
    }
    return res.json(verses);
  } catch (err) {
    console.error('[getSurah]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/search?q=rahmat
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tarjima matni bo'yicha ILIKE qidiruv (limit 20).
 *
 * Sample response (200):
 * {
 *   "query": "rahmat",
 *   "limit": 20,
 *   "count": 1,
 *   "results": [
 *     { "sura_number": 1, "aya_number": 3, "arabic_text": "...", "translation": "...", "footnotes": null }
 *   ]
 * }
 */
async function searchVerses(req, res) {
  const q = (req.query.q || '').trim();
  const requestedLimit = parseInt(req.query.limit, 10);
  const limit = Number.isFinite(requestedLimit) && requestedLimit > 0 ? requestedLimit : 20;

  if (!q) {
    return res.status(400).json({ error: 'q (qidiruv matni) parametri majburiy' });
  }
  if (q.length < 2) {
    return res.status(400).json({ error: 'Qidiruv so\'zi kamida 2 ta belgi bo\'lishi kerak' });
  }

  try {
    const results = await quranService.searchVerses(q, {
      limit,
      minResults: 3,
      minScoreRatio: 0.45,
    });

    return res.json({
      query: q,
      limit,
      count: results.length,
      results,
    });
  } catch (err) {
    console.error('[searchVerses]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/random
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tasodifiy bitta oyat qaytaradi.
 *
 * Sample response (200):
 * { "sura_number": 36, "aya_number": 82, "arabic_text": "...", "translation": "...", "footnotes": null }
 */
async function getRandomVerse(req, res) {
  try {
    const verse = await quranService.getRandomVerse();
    return res.json(verse);
  } catch (err) {
    console.error('[getRandomVerse]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/chat
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Qidiruv natijalariga tayangan holda AI (yoki fallback) javob qaytaradi.
 * Body: { "message": "sabr haqida oyatlar" }
 */
async function chat(req, res) {
  const message = String(req.body?.message || '').trim();

  if (!message) {
    return res.status(400).json({ error: 'message parametri majburiy' });
  }

  if (message.length < 2) {
    return res.status(400).json({ error: 'message kamida 2 ta belgi bo\'lishi kerak' });
  }

  try {
    const directIntent = await resolveDirectVerseIntent(message);
    if (directIntent) {
      return res.json(directIntent);
    }

    const results = await quranService.searchVerses(message, {
      limit: 80,
      minResults: 5,
      minScoreRatio: 0.42,
    });

    const chatAnswer = await chatService.generateChatAnswer(message, results);
    const selectedResults = filterAndOrderResultsByKeys(results, chatAnswer.selectedVerseKeys);
    const finalResults = (selectedResults.length ? selectedResults : results).slice(0, 12);

    return res.json({
      query: message,
      count: finalResults.length,
      results: finalResults,
      answer: chatAnswer.answer,
      mode: chatAnswer.mode,
      model: chatAnswer.model,
    });
  } catch (err) {
    console.error('[chat]', err.message);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
module.exports = {
  getVerse,
  getSurah,
  searchVerses,
  getRandomVerse,
  chat,
};
