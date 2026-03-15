'use strict';

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');

const CHAT_CONTEXT_LIMIT = 8;
const CHAT_HEURISTIC_POOL_LIMIT = 18;
const CHAT_RERANK_LIMIT = 6;
const CHAT_MIN_TOP_SCORE = 12;
const CHAT_MIN_TOP_TOKEN_MATCH = 2;

const SURA_NAMES = [
  'Fotiha', 'Baqara', 'Oli Imron', 'Niso', 'Moida', 'An\'om', 'A\'rof', 'Anfol', 'Tavba', 'Yunus',
  'Hud', 'Yusuf', 'Ra\'d', 'Ibrohim', 'Hijr', 'Nahl', 'Isro', 'Kahf', 'Maryam', 'Toha',
  'Anbiyo', 'Haj', 'Mo\'minun', 'Nur', 'Furqon', 'Shuaro', 'Naml', 'Qasas', 'Ankabut', 'Rum',
  'Luqmon', 'Sajda', 'Ahzob', 'Saba\'', 'Fotir', 'Yosin', 'Soffot', 'Sod', 'Zumar', 'G\'ofir',
  'Fussilat', 'Sho\'ro', 'Zuxruf', 'Duxon', 'Josiya', 'Ahqof', 'Muhammad', 'Fath', 'Hujurot', 'Qof',
  'Zoriyot', 'Tur', 'Najm', 'Qamar', 'Ar-Rohman', 'Voqea', 'Hadid', 'Mujodala', 'Hashr', 'Mumtahana',
  'Soff', 'Juma', 'Munofiqun', 'Tag\'obun', 'Taloq', 'Tahrim', 'Mulk', 'Qalam', 'Haaqqa', 'Maorij',
  'Nuh', 'Jin', 'Muzzammil', 'Muddassir', 'Qiyomat', 'Inson', 'Mursalot', 'Naba\'', 'Naziot', 'Abasa',
  'Takvir', 'Infitor', 'Mutoffifun', 'Inshiqoq', 'Buruj', 'Toriq', 'A\'lo', 'G\'oshiya', 'Fajr', 'Balad',
  'Shams', 'Layl', 'Zuho', 'Sharh', 'Tiyn', 'Alaq', 'Qadr', 'Bayyina', 'Zalzala', 'Odiyot',
  'Qoria', 'Takosur', 'Asr', 'Humaza', 'Fil', 'Quraysh', 'Mo\'un', 'Kavsar', 'Kofirun', 'Nasr',
  'Masad', 'Ixlos', 'Falaq', 'Nos',
];

function getSurahName(suraNumber) {
  return SURA_NAMES[Number(suraNumber) - 1] || `${suraNumber}-sura`;
}

function toReadableVerseRef(verse) {
  return `${getSurahName(verse.sura_number)} surasi, ${verse.aya_number}-oyat`;
}

function isLocalOpenAICompatible(baseUrl) {
  return /https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?/i.test(String(baseUrl || ''));
}

function getPositiveIntOrNull(input) {
  const num = parseInt(String(input || '').trim(), 10);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function formatVerse(verse) {
  return toReadableVerseRef(verse);
}

function normalizeText(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[ʻʼʽ՚’‘`´]/g, "'")
    .replace(/[^a-z0-9а-яёўқғҳ'\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input) {
  return normalizeText(input)
    .split(' ')
    .filter((token) => token.length >= 2)
    .slice(0, 12);
}

function getMatchedTokenCount(question, verse) {
  const qTokens = tokenize(question);
  if (!qTokens.length) return 0;

  const haystack = normalizeText(`${verse.translation || ''} ${verse.footnotes || ''}`);
  if (!haystack) return 0;

  let matched = 0;
  qTokens.forEach((token) => {
    if (haystack.includes(token)) matched += 1;
  });

  return matched;
}

function scoreVerseByMeaning(question, verse) {
  const qTokens = tokenize(question);
  if (!qTokens.length) return 0;

  const haystack = normalizeText(`${verse.translation || ''} ${verse.footnotes || ''}`);
  if (!haystack) return 0;

  let score = 0;
  qTokens.forEach((token) => {
    if (haystack.includes(token)) {
      score += 8;
      if ((verse.translation || '').toLowerCase().includes(token)) score += 4;
      if ((verse.footnotes || '').toLowerCase().includes(token)) score += 3;
    }
  });

  const normalizedQuestion = normalizeText(question);
  if (normalizedQuestion && haystack.includes(normalizedQuestion)) score += 50;

  return score;
}

function selectTopHeuristicVerses(question, verses, limit = CHAT_CONTEXT_LIMIT) {
  const ranked = (verses || [])
    .map((verse) => ({
      verse,
      score: scoreVerseByMeaning(question, verse),
      matchedTokenCount: getMatchedTokenCount(question, verse),
    }))
    .sort((a, b) => b.score - a.score || a.verse.sura_number - b.verse.sura_number || a.verse.aya_number - b.verse.aya_number);

  const filtered = ranked.filter((item) => item.score > 0);
  const pool = filtered.length ? filtered : ranked;
  return pool.slice(0, Math.max(1, limit)).map((item) => item.verse);
}

function hasSufficientConfidence(question, verses) {
  const top = (verses || [])[0];
  if (!top) return false;

  const topScore = scoreVerseByMeaning(question, top);
  const matchedTokenCount = getMatchedTokenCount(question, top);

  return topScore >= CHAT_MIN_TOP_SCORE && matchedTokenCount >= CHAT_MIN_TOP_TOKEN_MATCH;
}

function buildLowConfidenceAnswer(question) {
  return [
    `"${question}" bo'yicha ishonchli darajada mos oyat topilmadi.`,
    'Iltimos, savolni aniqroq yozing (masalan: "qiyomatdagi azob", "jahannam jazosi", "kofirlar uchun azob").',
  ].join('\n');
}

function verseKey(verse) {
  return `${verse.sura_number}:${verse.aya_number}`;
}

function pickVersesByKeys(verses, keys) {
  const keySet = new Set((keys || []).map((k) => String(k || '').trim()).filter(Boolean));
  if (!keySet.size) return [];

  const selected = [];
  (verses || []).forEach((verse) => {
    if (keySet.has(verseKey(verse))) selected.push(verse);
  });
  return selected;
}

async function callOpenAIRerank(question, candidateVerses, headers) {
  if (!Array.isArray(candidateVerses) || candidateVerses.length === 0) return [];

  const candidateList = candidateVerses
    .slice(0, CHAT_HEURISTIC_POOL_LIMIT)
    .map((v) => `- ${verseKey(v)} | ${toReadableVerseRef(v)} | ${v.translation || ''}`)
    .join('\n');

  const rerankSystemPrompt = [
    'Siz oyat relevansini baholovchi yordamchisiz.',
    'Faqat berilgan ro\'yxatdan eng mos oyatlarni tanlang.',
    'Natijani faqat JSON formatida qaytaring: {"selected":["2:153","3:200"]}.',
    'Maksimal 6 ta oyat tanlang, minimal 1 ta.',
  ].join(' ');

  const rerankUserPrompt = [
    `Savol: ${question}`,
    '',
    'Nomzod oyatlar:',
    candidateList,
  ].join('\n');

  const response = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0,
      messages: [
        { role: 'system', content: rerankSystemPrompt },
        { role: 'user', content: rerankUserPrompt },
      ],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) return [];

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (!content) return [];

  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed?.selected)) return [];

    return parsed.selected
      .map((v) => String(v || '').trim())
      .filter((v) => /^\d{1,3}:\d{1,3}$/.test(v))
      .slice(0, CHAT_RERANK_LIMIT);
  } catch (_err) {
    return [];
  }
}

function buildFallbackAnswer(question, verses) {
  if (!Array.isArray(verses) || verses.length === 0) {
    return `"${question}" bo'yicha aniq oyat topilmadi. So'rovni qisqaroq yoki boshqa kalit so'zlar bilan kiriting.`;
  }

  const topVerses = verses
    .slice(0, 5)
    .map((v, idx) => `${idx + 1}) ${formatVerse(v)}`)
    .join('\n');

  return [
    `"${question}" bo'yicha ${verses.length} ta mos oyat topildi.`,
    'Eng mos natijalar:',
    topVerses,
    'Quyidagi kartalardan birini ochib to\'liq matn va izohni ko\'ring.',
  ].join('\n');
}

function buildContext(verses) {
  return (verses || [])
    .map((v, idx) => `${idx + 1}. [${toReadableVerseRef(v)}] ${v.translation || ''}`)
    .join('\n');
}

async function callOpenAI(question, verses) {
  const apiKey = process.env.OPENAI_API_KEY;
  const localProvider = isLocalOpenAICompatible(OPENAI_BASE_URL);

  if (!apiKey && !localProvider) {
    const fallbackSelected = selectTopHeuristicVerses(question, verses, 5);

    if (!hasSufficientConfidence(question, fallbackSelected)) {
      return {
        mode: 'search-only',
        answer: buildLowConfidenceAnswer(question),
        selectedVerseKeys: [],
        model: null,
      };
    }

    return {
      mode: 'search-only',
      answer: buildFallbackAnswer(question, fallbackSelected),
      selectedVerseKeys: fallbackSelected.map((v) => verseKey(v)),
      model: null,
    };
  }

  const heuristicPool = selectTopHeuristicVerses(question, verses, CHAT_HEURISTIC_POOL_LIMIT);
  const systemPrompt = [
    'Siz Qur\'on oyatlari bo\'yicha yordamchi assistantsiz.',
    'Faqat berilgan context ichidagi ma\'lumotdan foydalaning.',
    'Javobni o\'zbek tilida yozing, qisqa va aniq bo\'lsin.',
    'Iloji bo\'lsa oyat manbasini sura nomi bilan keltiring (masalan: "Oli Imron surasi, 3-oyat").',
    'Contextda yo\'q ma\'lumotni taxmin qilmang.',
  ].join(' ');

  const headers = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const aiSelectedKeys = await callOpenAIRerank(question, heuristicPool, headers);
  const reranked = pickVersesByKeys(heuristicPool, aiSelectedKeys);
  const contextVerses = (reranked.length ? reranked : heuristicPool).slice(0, CHAT_CONTEXT_LIMIT);

  if (!hasSufficientConfidence(question, contextVerses)) {
    return {
      mode: 'ai',
      answer: buildLowConfidenceAnswer(question),
      selectedVerseKeys: [],
      model: OPENAI_MODEL,
    };
  }

  const context = buildContext(contextVerses);
  const userPrompt = [
    `Savol: ${question}`,
    '',
    'Context oyatlar:',
    context || 'Topilmadi',
  ].join('\n');

  const configuredMaxTokens = getPositiveIntOrNull(process.env.OPENAI_MAX_OUTPUT_TOKENS);
  const requestBody = {
    model: OPENAI_MODEL,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  // Default holatda ilova token limit qo'ymaydi; providerning o'z limitlari ishlaydi.
  if (configuredMaxTokens) {
    requestBody.max_tokens = configuredMaxTokens;
  }

  const response = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`AI provider xatosi: ${response.status} ${errorText}`);
  }

  const payload = await response.json();
  const answer = payload?.choices?.[0]?.message?.content?.trim();

  if (!answer) {
    throw new Error('AI javobi bo\'sh qaytdi');
  }

  return {
    mode: 'ai',
    answer,
    selectedVerseKeys: contextVerses.map((v) => verseKey(v)),
    model: OPENAI_MODEL,
  };
}

async function generateChatAnswer(question, verses) {
  try {
    return await callOpenAI(question, verses);
  } catch (err) {
    const fallbackSelected = selectTopHeuristicVerses(question, verses, 5);

    if (!hasSufficientConfidence(question, fallbackSelected)) {
      return {
        mode: 'fallback',
        answer: buildLowConfidenceAnswer(question),
        selectedVerseKeys: [],
        model: null,
        error: err.message,
      };
    }

    return {
      mode: 'fallback',
      answer: buildFallbackAnswer(question, fallbackSelected),
      selectedVerseKeys: fallbackSelected.map((v) => verseKey(v)),
      model: null,
      error: err.message,
    };
  }
}

module.exports = {
  generateChatAnswer,
};
