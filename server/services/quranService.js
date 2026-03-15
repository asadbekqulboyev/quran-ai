'use strict';

/**
 * quranService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Barcha Supabase (PostgreSQL) so'rovlari shu joyda.
 * Controller bu moduldan foydalanadi — DB mantig'i controllerga chiqmaydi.
 * Jadvallar:
 *   - quran_arabic   : id, sura_number, aya_number, arabic_text
 *   - quran_mansour  : id, sura_number, aya_number, translation, footnotes, created_at
 */

const supabase = require('../config/supabase');

const SEARCH_LIMIT = 20;
const SEARCH_FETCH_LIMIT = 40;
const SEARCH_HARD_MAX_LIMIT = 120;
const SEARCH_DEFAULT_MIN_SCORE_RATIO = 0.45;
const SEARCH_DEFAULT_MIN_RESULTS = 3;
const SEARCH_CACHE_TTL_MS = 60 * 1000;
const SEARCH_CACHE_MAX_SIZE = 120;
const searchCache = new Map();

const SEMANTIC_TOKEN_MAP = {
  salomatlik: ['sihat', 'ofiyat', 'shifo', 'ne\'mat', 'nemat'],
  sihat: ['salomatlik', 'ofiyat', 'shifo'],
  ofiyat: ['salomatlik', 'sihat', 'shifo'],
  shifo: ['davo', 'sihat', 'salomatlik'],
  "ne'mat": ['nemat', 'fazl', 'ehson'],
  nemat: ['ne\'mat', 'fazl', 'ehson'],
  rahmat: ['magfirat', 'mehr', 'marhamat'],
  sabr: ['bardosh', 'matonat', 'sinov'],
  qiyomat: ['oxirat', 'hisob', 'jazo', 'azob', 'jahannam', 'do\'zax'],
  oxirat: ['qiyomat', 'hisob', 'jazo', 'azob'],
  jazo: ['azob', 'iqob', 'jahannam', 'do\'zax', 'uqubat'],
  azob: ['jazo', 'jahannam', 'do\'zax', 'uqubat'],
  jahannam: ['do\'zax', 'azob', 'olov', 'jazo'],
  "do'zax": ['jahannam', 'azob', 'olov', 'jazo'],
  kofir: ['kufr', 'inkor', 'azob', 'jahannam'],
  gunoh: ['ma\'siyat', 'azob', 'magfirat'],
};

/**
 * Uzbek lotin yozuvidagi matnni kirillga o'tkazadi.
 * Qidiruv fallbacki uchun minimal transliteratsiya.
 */
function latinToCyrillic(input) {
  const text = String(input || '');

  // Apostrofning turli unicode ko'rinishlarini bir xil ko'rinishga keltiramiz.
  const normalized = text
    .replace(/[ʻʼʽ՚’‘`´]/g, "'")
    .toLowerCase();

  const digraphMap = [
    ["o'", 'ў'],
    ["g'", 'ғ'],
    ['sh', 'ш'],
    ['ch', 'ч'],
    ['yo', 'ё'],
    ['yu', 'ю'],
    ['ya', 'я'],
    ['ts', 'ц'],
  ];

  const charMap = {
    a: 'а',
    b: 'б',
    d: 'д',
    e: 'е',
    f: 'ф',
    g: 'г',
    h: 'ҳ',
    i: 'и',
    j: 'ж',
    k: 'к',
    l: 'л',
    m: 'м',
    n: 'н',
    o: 'о',
    p: 'п',
    q: 'қ',
    r: 'р',
    s: 'с',
    t: 'т',
    u: 'у',
    v: 'в',
    x: 'х',
    y: 'й',
    z: 'з',
  };

  let result = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const two = normalized.slice(i, i + 2);
    const pair = digraphMap.find(([latin]) => latin === two);
    if (pair) {
      result += pair[1];
      i += 1;
      continue;
    }

    const ch = normalized[i];
    result += charMap[ch] || ch;
  }

  return result;
}

function normalizeSearchText(input) {
  return String(input || '')
    .trim()
    .replace(/[ʻʼʽ՚’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function stripSearchPunctuation(input) {
  return normalizeSearchText(input)
    .replace(/[^a-z0-9а-яёўқғҳ'\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeLikeValue(input) {
  return String(input || '').replace(/[\\%_]/g, '\\$&');
}

function toIlikePattern(value) {
  return `%${escapeLikeValue(value)}%`;
}

function tokenizeSearchText(input) {
  const normalized = stripSearchPunctuation(input);
  if (!normalized) return [];

  return normalized
    .split(' ')
    .filter((token) => token.length >= 2)
    .slice(0, 6);
}

function expandSemanticTokens(tokens) {
  const expanded = new Set(tokens || []);

  (tokens || []).forEach((token) => {
    const related = SEMANTIC_TOKEN_MAP[token] || [];
    related.forEach((item) => {
      if (item && String(item).length >= 2) expanded.add(String(item));
    });
  });

  return Array.from(expanded).slice(0, 10);
}

function buildQueryVariants(query) {
  const variants = new Set();
  const normalized = normalizeSearchText(query);
  if (normalized) variants.add(normalized);

  const stripped = stripSearchPunctuation(normalized);
  if (stripped && stripped !== normalized) variants.add(stripped);

  const tokenized = tokenizeSearchText(normalized).join(' ');
  if (tokenized && tokenized !== normalized && tokenized !== stripped) variants.add(tokenized);

  const noApostrophe = normalized.replace(/'/g, '');
  if (noApostrophe && noApostrophe !== normalized) variants.add(noApostrophe);

  const strippedNoApostrophe = stripped.replace(/'/g, '');
  if (strippedNoApostrophe && strippedNoApostrophe !== stripped) variants.add(strippedNoApostrophe);

  const cyrillic = latinToCyrillic(normalized);
  if (cyrillic && cyrillic !== normalized) variants.add(cyrillic);

  const strippedCyrillic = latinToCyrillic(stripped);
  if (strippedCyrillic && strippedCyrillic !== cyrillic && strippedCyrillic !== stripped) {
    variants.add(strippedCyrillic);
  }

  return Array.from(variants);
}

function getCachedSearch(cacheKey) {
  const cached = searchCache.get(cacheKey);
  if (!cached) return null;

  if (Date.now() > cached.expiresAt) {
    searchCache.delete(cacheKey);
    return null;
  }

  return cached.results;
}

function setCachedSearch(cacheKey, results) {
  if (searchCache.size >= SEARCH_CACHE_MAX_SIZE) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }

  searchCache.set(cacheKey, {
    results,
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
  });
}

function toSafePositiveInt(input, fallback) {
  const parsed = parseInt(String(input || ''), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function toSafeRatio(input, fallback) {
  const num = Number(input);
  if (!Number.isFinite(num) || num <= 0 || num > 1) return fallback;
  return num;
}

function mergeRowsByVerse(rowsCollection) {
  const merged = new Map();

  (rowsCollection || []).forEach((rows) => {
    (rows || []).forEach((row) => {
      const key = `${row.sura_number}:${row.aya_number}`;
      if (!merged.has(key)) merged.set(key, row);
    });
  });

  return Array.from(merged.values());
}

async function runPhraseQuery(variant) {
  if (!variant) return [];

  const phrasePattern = toIlikePattern(variant);

  const translationPromise = supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .ilike('translation', phrasePattern)
    .order('sura_number', { ascending: true })
    .order('aya_number', { ascending: true })
    .limit(SEARCH_FETCH_LIMIT);

  const footnotesPromise = supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .ilike('footnotes', phrasePattern)
    .order('sura_number', { ascending: true })
    .order('aya_number', { ascending: true })
    .limit(SEARCH_FETCH_LIMIT);

  const [translationResult, footnotesResult] = await Promise.all([
    translationPromise,
    footnotesPromise,
  ]);

  if (translationResult.error) {
    throw new Error(`Qidiruv xatosi: ${translationResult.error.message}`);
  }

  if (footnotesResult.error) {
    throw new Error(`Qidiruv xatosi: ${footnotesResult.error.message}`);
  }

  return mergeRowsByVerse([
    translationResult.data || [],
    footnotesResult.data || [],
  ]);
}

async function runAllTokensQuery(tokens) {
  if (!tokens || tokens.length < 1) return [];

  let translationQuery = supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .order('sura_number', { ascending: true })
    .order('aya_number', { ascending: true })
    .limit(SEARCH_FETCH_LIMIT);

  tokens.forEach((token) => {
    translationQuery = translationQuery.ilike('translation', toIlikePattern(token));
  });

  let footnotesQuery = supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .order('sura_number', { ascending: true })
    .order('aya_number', { ascending: true })
    .limit(SEARCH_FETCH_LIMIT);

  tokens.forEach((token) => {
    footnotesQuery = footnotesQuery.ilike('footnotes', toIlikePattern(token));
  });

  const [translationResult, footnotesResult] = await Promise.all([
    translationQuery,
    footnotesQuery,
  ]);

  if (translationResult.error) {
    throw new Error(`Qidiruv xatosi: ${translationResult.error.message}`);
  }

  if (footnotesResult.error) {
    throw new Error(`Qidiruv xatosi: ${footnotesResult.error.message}`);
  }

  return mergeRowsByVerse([
    translationResult.data || [],
    footnotesResult.data || [],
  ]);
}

async function runAnyTokensQuery(tokens) {
  if (!tokens || tokens.length < 1) return [];

  const translationOrFilter = tokens
    .map((token) => `translation.ilike.${toIlikePattern(token)}`)
    .join(',');

  const footnotesOrFilter = tokens
    .map((token) => `footnotes.ilike.${toIlikePattern(token)}`)
    .join(',');

  const translationPromise = supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .or(translationOrFilter)
    .order('sura_number', { ascending: true })
    .order('aya_number', { ascending: true })
    .limit(SEARCH_FETCH_LIMIT);

  const footnotesPromise = supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .or(footnotesOrFilter)
    .order('sura_number', { ascending: true })
    .order('aya_number', { ascending: true })
    .limit(SEARCH_FETCH_LIMIT);

  const [translationResult, footnotesResult] = await Promise.all([
    translationPromise,
    footnotesPromise,
  ]);

  if (translationResult.error) {
    throw new Error(`Qidiruv xatosi: ${translationResult.error.message}`);
  }

  if (footnotesResult.error) {
    throw new Error(`Qidiruv xatosi: ${footnotesResult.error.message}`);
  }

  return mergeRowsByVerse([
    translationResult.data || [],
    footnotesResult.data || [],
  ]);
}

function rankRows(rowsMap, variants, tokenSets) {
  const ranked = Array.from(rowsMap.values());

  ranked.forEach((item) => {
    const translation = normalizeSearchText(item.row.translation || '');
    const footnotes = normalizeSearchText(item.row.footnotes || '');

    variants.forEach((variant) => {
      if (!variant) return;
      const idx = translation.indexOf(variant);
      if (idx >= 0) {
        item.score += 80;
        item.score += Math.max(0, 30 - idx);
      }

      const footnoteIdx = footnotes.indexOf(variant);
      if (footnoteIdx >= 0) {
        item.score += 65;
        item.score += Math.max(0, 20 - footnoteIdx);
      }
    });

    tokenSets.forEach((tokens) => {
      if (!tokens.length) return;

      let translationMatched = 0;
      let footnotesMatched = 0;
      tokens.forEach((token) => {
        if (translation.includes(token)) translationMatched += 1;
        if (footnotes.includes(token)) footnotesMatched += 1;
      });

      item.score += translationMatched * 8;
      item.score += footnotesMatched * 6;

      if (tokens.length > 1 && translationMatched === tokens.length) {
        item.score += 22;
      }

      if (tokens.length > 1 && footnotesMatched === tokens.length) {
        item.score += 16;
      }
    });
  });

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.row.sura_number !== b.row.sura_number) return a.row.sura_number - b.row.sura_number;
    return a.row.aya_number - b.row.aya_number;
  });

  return ranked;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Bitta oyat — sura + aya bo'yicha
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Arabiy matn + Mansur tarjimasini bitta obyektda qaytaradi.
 *
 * @param {number} suraNumber  - Sura raqami (1–114)
 * @param {number} ayaNumber   - Oyat raqami
 * @returns {Promise<object|null>}
 */
async function getVerse(suraNumber, ayaNumber) {
  // Arabiy matnni olamiz
  const { data: arabic, error: arabicErr } = await supabase
    .from('quran_arabic')
    .select('arabic_text')
    .eq('sura_number', suraNumber)
    .eq('aya_number', ayaNumber)
    .single();

  if (arabicErr && arabicErr.code !== 'PGRST116') {
    throw new Error(`quran_arabic xato: ${arabicErr.message}`);
  }
  if (!arabic) return null; // Bunday oyat yo'q

  // Mansur tarjimasini olamiz (bo'lmasa null)
  const { data: mansour, error: mansourErr } = await supabase
    .from('quran_mansour')
    .select('translation, footnotes')
    .eq('sura_number', suraNumber)
    .eq('aya_number', ayaNumber)
    .maybeSingle();

  if (mansourErr) throw new Error(`quran_mansour xato: ${mansourErr.message}`);

  return {
    sura_number:  suraNumber,
    aya_number:   ayaNumber,
    arabic_text:  arabic.arabic_text,
    translation:  mansour?.translation  ?? null,
    footnotes:    mansour?.footnotes    ?? null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Butun sura — barcha oyatlar
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Berilgan suradagi barcha oyatlarni aya_number tartibida qaytaradi.
 *
 * @param {number} suraNumber
 * @returns {Promise<Array|null>}  null — bunday sura yo'q
 */
async function getSurah(suraNumber) {
  // Arabiy matnlar
  const { data: arabicList, error: arabicErr } = await supabase
    .from('quran_arabic')
    .select('aya_number, arabic_text')
    .eq('sura_number', suraNumber)
    .order('aya_number', { ascending: true });

  if (arabicErr) throw new Error(`quran_arabic xato: ${arabicErr.message}`);
  if (!arabicList || arabicList.length === 0) return null;

  // Mansur tarjimalari
  const { data: mansourList, error: mansourErr } = await supabase
    .from('quran_mansour')
    .select('aya_number, translation, footnotes')
    .eq('sura_number', suraNumber)
    .order('aya_number', { ascending: true });

  if (mansourErr) throw new Error(`quran_mansour xato: ${mansourErr.message}`);

  // Tez lookup uchun Map (aya_number → mansour row)
  const mansourMap = new Map(
    (mansourList || []).map((row) => [row.aya_number, row])
  );

  // Arabiy matn + tarjimani birlashtirish
  return arabicList.map((row) => {
    const m = mansourMap.get(row.aya_number);
    return {
      sura_number:  suraNumber,
      aya_number:   row.aya_number,
      arabic_text:  row.arabic_text,
      translation:  m?.translation ?? null,
      footnotes:    m?.footnotes   ?? null,
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Qidiruv — tarjima matni bo'yicha (ILIKE, limit 20)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `quran_mansour.translation` ichida ILIKE qidiruv.
 * Natijadagi oyatlar uchun arabiy matnni bitta batch so'rovda olib birlashtiradi.
 *
 * @param {string} query - Qidiruv so'zi
 * @returns {Promise<Array>}
 */
async function searchVerses(query, options = {}) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];

  const limit = Math.min(
    toSafePositiveInt(options.limit, SEARCH_LIMIT),
    SEARCH_HARD_MAX_LIMIT
  );

  const minResults = toSafePositiveInt(options.minResults, SEARCH_DEFAULT_MIN_RESULTS);
  const minScoreRatio = toSafeRatio(options.minScoreRatio, SEARCH_DEFAULT_MIN_SCORE_RATIO);

  const cacheKey = [normalizedQuery, limit, minResults, minScoreRatio].join('|');

  const cached = getCachedSearch(cacheKey);
  if (cached) return cached;

  const variants = buildQueryVariants(normalizedQuery);
  const tokenSets = variants.map((variant) => expandSemanticTokens(tokenizeSearchText(variant)));

  const tasks = [];

  variants.forEach((variant, index) => {
    const tokens = tokenSets[index] || [];

    tasks.push(
      runPhraseQuery(variant).then((rows) => ({
        rows,
        weight: 120,
      }))
    );

    tasks.push(
      runAllTokensQuery(tokens).then((rows) => ({
        rows,
        weight: 90,
      }))
    );

    tasks.push(
      runAnyTokensQuery(tokens).then((rows) => ({
        rows,
        weight: 45,
      }))
    );
  });

  const queryGroups = await Promise.all(tasks);
  const rowsMap = new Map();

  queryGroups.forEach(({ rows, weight }) => {
    (rows || []).forEach((row) => {
      const key = `${row.sura_number}:${row.aya_number}`;
      if (!rowsMap.has(key)) {
        rowsMap.set(key, { row, score: 0 });
      }
      rowsMap.get(key).score += weight;
    });
  });

  if (rowsMap.size === 0) {
    setCachedSearch(cacheKey, []);
    return [];
  }

  const ranked = rankRows(rowsMap, variants, tokenSets);
  const topScore = ranked[0]?.score || 0;
  const scoreThreshold = Math.max(1, Math.floor(topScore * minScoreRatio));

  let shortlisted = ranked.filter((item) => item.score >= scoreThreshold);
  if (shortlisted.length < minResults) {
    shortlisted = ranked.slice(0, Math.min(minResults, ranked.length));
  }

  const rankedRows = shortlisted.slice(0, limit).map((item) => item.row);

  // Batch filter: and(sura_number.eq.1,aya_number.eq.1),and(...)
  const compositeFilter = rankedRows
    .map((row) => `and(sura_number.eq.${row.sura_number},aya_number.eq.${row.aya_number})`)
    .join(',');

  const { data: arabicRows, error: arabicErr } = await supabase
    .from('quran_arabic')
    .select('sura_number, aya_number, arabic_text')
    .or(compositeFilter);

  if (arabicErr) throw new Error(`Arabiy matn qidiruv xatosi: ${arabicErr.message}`);

  const arabicMap = new Map(
    (arabicRows || []).map((row) => [`${row.sura_number}:${row.aya_number}`, row.arabic_text])
  );

  const results = rankedRows.map((m) => ({
    sura_number: m.sura_number,
    aya_number: m.aya_number,
    arabic_text: arabicMap.get(`${m.sura_number}:${m.aya_number}`) ?? null,
    translation: m.translation,
    footnotes: m.footnotes ?? null,
  }));

  setCachedSearch(cacheKey, results);

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Tasodifiy oyat
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Jami oyat sonini aniqlab, tasodifiy bittasini qaytaradi.
 *
 * @returns {Promise<object>}
 */
async function getRandomVerse() {
  // Jami qator soni
  const { count, error: countErr } = await supabase
    .from('quran_arabic')
    .select('*', { count: 'exact', head: true });

  if (countErr) throw new Error(`Count xatosi: ${countErr.message}`);
  if (!count || count === 0) throw new Error('quran_arabic jadvali bo\'sh');

  const offset = Math.floor(Math.random() * count);

  const { data: arabic, error: arabicErr } = await supabase
    .from('quran_arabic')
    .select('sura_number, aya_number, arabic_text')
    .range(offset, offset)
    .single();

  if (arabicErr) throw new Error(`Random xato: ${arabicErr.message}`);

  const { data: mansour } = await supabase
    .from('quran_mansour')
    .select('translation, footnotes')
    .eq('sura_number', arabic.sura_number)
    .eq('aya_number', arabic.aya_number)
    .maybeSingle();

  return {
    sura_number:  arabic.sura_number,
    aya_number:   arabic.aya_number,
    arabic_text:  arabic.arabic_text,
    translation:  mansour?.translation ?? null,
    footnotes:    mansour?.footnotes   ?? null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
module.exports = {
  getVerse,
  getSurah,
  searchVerses,
  getRandomVerse,
};
