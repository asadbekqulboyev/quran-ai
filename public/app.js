const SURA_NAMES = [
  "Fotiha", "Baqara", "Oli Imron", "Niso", "Moida", "An'om", "A'rof", "Anfol", "Tavba", "Yunus",
  "Hud", "Yusuf", "Ra'd", "Ibrohim", "Hijr", "Nahl", "Isro", "Kahf", "Maryam", "Toha",
  "Anbiyo", "Haj", "Mo'minun", "Nur", "Furqon", "Shuaro", "Naml", "Qasas", "Ankabut", "Rum",
  "Luqmon", "Sajda", "Ahzob", "Saba'", "Fotir", "Yosin", "Soffot", "Sod", "Zumar", "G'ofir",
  "Fussilat", "Sho'ro", "Zuxruf", "Duxon", "Josiya", "Ahqof", "Muhammad", "Fath", "Hujurot", "Qof",
  "Zoriyot", "Tur", "Najm", "Qamar", "Ar-Rohman", "Voqea", "Hadid", "Mujodala", "Hashr", "Mumtahana",
  "Soff", "Juma", "Munofiqun", "Tag'obun", "Taloq", "Tahrim", "Mulk", "Qalam", "Haaqqa", "Maorij",
  "Nuh", "Jin", "Muzzammil", "Muddassir", "Qiyomat", "Inson", "Mursalot", "Naba'", "Naziot", "Abasa",
  "Takvir", "Infitor", "Mutoffifun", "Inshiqoq", "Buruj", "Toriq", "A'lo", "G'oshiya", "Fajr", "Balad",
  "Shams", "Layl", "Zuho", "Sharh", "Tiyn", "Alaq", "Qadr", "Bayyina", "Zalzala", "Odiyot",
  "Qoria", "Takosur", "Asr", "Humaza", "Fil", "Quraysh", "Mo'un", "Kavsar", "Kofirun", "Nasr",
  "Masad", "Ixlos", "Falaq", "Nos"
];

function getSurahName(num) {
  return SURA_NAMES[num - 1] || `${num}-sura`;
}

const API_BASE =
  window.location.hostname === "localhost" && window.location.port && window.location.port !== "3000"
    ? "http://localhost:3000"
    : "";

const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");
const newChatBtn = document.querySelector(".btn--new-chat");
const loader = document.getElementById("loader");
const errorBox = document.getElementById("errorBox");
const chatFeed = document.getElementById("chatFeed");
const knowledgeSpot = document.getElementById("knowledgeSpot");
const knowledgeLabel = document.getElementById("knowledgeLabel");
const knowledgeMeta = document.getElementById("knowledgeMeta");
const knowledgeArabic = document.getElementById("knowledgeArabic");
const knowledgeTranslation = document.getElementById("knowledgeTranslation");

const CHAT_STORAGE_KEY = "quranai.chat.history.v1";
const DAILY_VERSE_STORAGE_KEY = "quranai.daily.verse.v1";
const MAX_HISTORY_ITEMS = 160;
let chatHistory = [];
let pendingTurnEl = null;
let pendingResultsSkeletonEl = null;

const KNOWLEDGE_TOPICS = ["ilm", "o'qing", "tafakkur", "aql", "donolik"];
const MOTIVATION_TOPICS = ["iymon", "sabr", "shukr", "rahmat", "tavakkul", "umid"];

function setLoading(isLoading) {
  loader.classList.add("hidden");
  searchBtn.disabled = isLoading;
  searchInput.disabled = isLoading;
  searchBtn.classList.toggle("is-busy", isLoading);
}

function clearError() {
  errorBox.classList.add("hidden");
  errorBox.textContent = "";
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function escapeHtml(value) {
  const str = String(value || "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function stripBracketNoteIndexes(value) {
  return String(value || "")
    .replace(/\[\d+\]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toSafeMultilineHtml(value) {
  return escapeHtml(stripBracketNoteIndexes(value)).replace(/\r?\n/g, "<br>");
}

function renderAssistantText(value) {
  return toSafeMultilineHtml(value || "Javob topilmadi");
}

function scrollToBottom(smooth = false) {
  window.requestAnimationFrame(() => {
    if (!chatFeed) return;

    const hasInternalScroll = chatFeed.scrollHeight > chatFeed.clientHeight + 2;
    if (hasInternalScroll) {
      chatFeed.scrollTo({
        top: chatFeed.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
      return;
    }

    window.scrollTo({
      top: document.body.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
  });
}

function appendTurn(role, innerHtml) {
  const turn = document.createElement("div");
  turn.className = `turn turn--${role}`;
  turn.innerHTML = `<div class="msg msg--${role}">${innerHtml}</div>`;
  chatFeed.appendChild(turn);
  scrollToBottom(false);
  return turn;
}

function appendPendingReply() {
  removePendingReply();
  pendingTurnEl = appendTurn(
    "pending",
    `
      <div class="pending-inline" aria-live="polite">
        <span class="pending-inline__dot"></span>
        <span class="pending-inline__dot"></span>
        <span class="pending-inline__dot"></span>
        <span>Javob tayyorlanmoqda...</span>
      </div>
    `
  );
}

function removePendingReply() {
  if (!pendingTurnEl) return;
  pendingTurnEl.remove();
  pendingTurnEl = null;
}

function appendResultsSkeleton() {
  removeResultsSkeleton();

  pendingResultsSkeletonEl = appendTurn(
    "assistant",
    `
      <p class="msg__meta">Natijalar yuklanmoqda...</p>
      <div class="skeleton-list" aria-hidden="true">
        <div class="skeleton-verse-card">
          <span class="skeleton skeleton-line skeleton-line--sm"></span>
          <span class="skeleton skeleton-line skeleton-line--lg"></span>
          <span class="skeleton skeleton-line skeleton-line--md"></span>
        </div>
        <div class="skeleton-verse-card">
          <span class="skeleton skeleton-line skeleton-line--sm"></span>
          <span class="skeleton skeleton-line skeleton-line--lg"></span>
          <span class="skeleton skeleton-line skeleton-line--md"></span>
        </div>
      </div>
    `
  );
}

function removeResultsSkeleton() {
  if (!pendingResultsSkeletonEl) return;
  pendingResultsSkeletonEl.remove();
  pendingResultsSkeletonEl = null;
}

function persistHistory() {
  try {
    const capped = chatHistory.slice(-MAX_HISTORY_ITEMS);
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(capped));
  } catch (err) {
    // localStorage to'lgan yoki bloklangan bo'lsa, chat ishlashi davom etadi.
    console.warn("[chat-history] save failed", err?.message);
  }
}

function pushHistory(item) {
  chatHistory.push(item);
  if (chatHistory.length > MAX_HISTORY_ITEMS) {
    chatHistory = chatHistory.slice(-MAX_HISTORY_ITEMS);
  }
  persistHistory();
}

function clearHistory() {
  chatHistory = [];
  try {
    localStorage.removeItem(CHAT_STORAGE_KEY);
  } catch (err) {
    console.warn("[chat-history] clear failed", err?.message);
  }
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (err) {
    console.warn("[chat-history] load failed", err?.message);
    return [];
  }
}

function addTurn(role, innerHtml, item) {
  const turn = appendTurn(role, innerHtml);
  if (item) pushHistory(item);
  return turn;
}

function appendWelcome(options = {}) {
  const { remember = true } = options;
  addTurn(
    "assistant",
    `
      <p class="msg__meta">Quron AI Assistant</p>
      <p class="msg__text">Assalomu alaykum. So'rov yuboring, men mos oyatlarni topib beraman.</p>
      <p class="msg__text">Masalan: <strong>rahmat</strong>, <strong>sabr</strong>, <strong>alloh nomi</strong>.</p>
    `,
    remember ? { type: "welcome" } : null
  );
}

function renderResultCards(results) {
  return results
    .map((v) => {
      const href = `surah.html?sura=${encodeURIComponent(v.sura_number)}&aya=${encodeURIComponent(v.aya_number)}#aya-${encodeURIComponent(v.aya_number)}`;
      const footnotesHtml = v.footnotes
        ? `
          <div class="verse-note">
            <p class="verse-note__label">Izoh</p>
            <p class="verse-note__text">${toSafeMultilineHtml(v.footnotes)}</p>
          </div>
        `
        : "";

      return `
        <a class="verse-card" href="${href}" data-sura="${v.sura_number}" data-aya="${v.aya_number}">
          <p class="verse-card__meta"><strong>${getSurahName(v.sura_number)}</strong> · Oyat ${v.aya_number}</p>
          <p class="verse-card__ar" dir="rtl" lang="ar">${escapeHtml(v.arabic_text || "")}</p>
          <p class="verse-card__tr">${escapeHtml(stripBracketNoteIndexes(v.translation || ""))}</p>
          ${footnotesHtml}
        </a>
      `;
    })
    .join("");
}

function appendSearchResponse(results, query, options = {}) {
  const { remember = true } = options;

  if (!results.length) {
    addTurn(
      "assistant",
      `
        <p class="msg__meta">Natija</p>
        <p class="msg__text">"${escapeHtml(query)}" bo'yicha natija topilmadi.</p>
      `,
      remember ? { type: "no_results", query } : null
    );
    return;
  }

  const cards = renderResultCards(results);
  const turn = appendTurn(
    "assistant",
    `
      <p class="msg__meta">Topildi: ${results.length} ta oyat</p>
      <p class="msg__text">Quyidagi oyatlardan birini tanlang:</p>
      ${cards}
    `
  );

  if (remember) {
    pushHistory({ type: "results", query, results });
  }
}

function appendAssistantAnswer(answer, meta = {}, options = {}) {
  const { remember = true } = options;
  const mode = meta.mode || "search-only";
  const model = meta.model || "";

  const modeLabel =
    mode === "ai"
      ? `AI javob${model ? ` (${escapeHtml(model)})` : ""}`
      : "Qidiruv asosidagi javob";

  addTurn(
    "assistant",
    `
      <p class="msg__meta">${modeLabel}</p>
      <p class="msg__text">${renderAssistantText(answer)}</p>
    `,
    remember
      ? {
          type: "assistant_answer",
          answer: answer || "",
          mode,
          model,
        }
      : null
  );
}

function appendVerseDetail(verse, options = {}) {
  const { remember = true } = options;

  const footnotesHtml = verse.footnotes
    ? `
      <div class="verse-note">
        <p class="verse-note__label">Izoh</p>
        <p class="verse-note__text">${toSafeMultilineHtml(verse.footnotes)}</p>
      </div>
    `
    : "";

  addTurn(
    "assistant",
    `
      <p class="msg__meta">${getSurahName(verse.sura_number)} · Oyat ${verse.aya_number}</p>
      <div class="verse-detail">
        <p class="verse-card__ar" dir="rtl" lang="ar">${escapeHtml(verse.arabic_text || "")}</p>
        <p class="verse-card__tr">${escapeHtml(stripBracketNoteIndexes(verse.translation || ""))}</p>
        ${footnotesHtml}
      </div>
    `,
    remember ? { type: "verse_detail", verse } : null
  );
}

function appendAssistantError(message, options = {}) {
  const { remember = true } = options;
  addTurn(
    "assistant",
    `<p class="msg__text">${escapeHtml(message)}</p>`,
    remember ? { type: "assistant_error", message } : null
  );
}

function appendUserText(text, options = {}) {
  const { remember = true } = options;
  return addTurn(
    "user",
    `<p class="msg__text">${escapeHtml(text)}</p>`,
    remember ? { type: "user_text", text } : null
  );
}

function replayHistoryItem(item) {
  if (!item || typeof item !== "object") return;

  if (item.type === "welcome") {
    appendWelcome({ remember: false });
    return;
  }

  if (item.type === "user_text") {
    appendUserText(item.text || "", { remember: false });
    return;
  }

  if (item.type === "no_results") {
    appendSearchResponse([], item.query || "", { remember: false });
    return;
  }

  if (item.type === "results") {
    appendSearchResponse(Array.isArray(item.results) ? item.results : [], item.query || "", { remember: false });
    return;
  }

  if (item.type === "verse_detail") {
    appendVerseDetail(item.verse || {}, { remember: false });
    return;
  }

  if (item.type === "assistant_answer") {
    appendAssistantAnswer(
      item.answer || "",
      {
        mode: item.mode || "search-only",
        model: item.model || "",
      },
      { remember: false }
    );
    return;
  }

  if (item.type === "assistant_error") {
    appendAssistantError(item.message || "Xatolik yuz berdi", { remember: false });
  }
}

function initializeChat() {
  const loaded = loadHistory();
  chatHistory = Array.isArray(loaded) ? loaded.slice(-MAX_HISTORY_ITEMS) : [];

  if (!chatHistory.length) {
    appendWelcome({ remember: true });
    return;
  }

  chatFeed.innerHTML = "";
  chatHistory.forEach((item) => replayHistoryItem(item));
  scrollToBottom(false);
}

async function fetchJson(url, fallbackMessage, options = {}) {
  const res = await fetch(url, options);
  const contentType = res.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    const text = await res.text();
    const isHtml = /<!doctype html|<html/i.test(text);
    if (isHtml) {
      throw new Error(
        "API topilmadi. Backend serverni `npm run dev` bilan ishga tushiring va frontend `http://localhost:3000` da ochilsin."
      );
    }
    throw new Error(fallbackMessage);
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || fallbackMessage);
  return data;
}

function renderKnowledgeVerse(verse) {
  if (!knowledgeSpot || !knowledgeMeta || !knowledgeArabic || !knowledgeTranslation) return;

  knowledgeMeta.textContent = `${getSurahName(verse.sura_number)} · Oyat ${verse.aya_number}`;
  knowledgeArabic.textContent = verse.arabic_text || "";
  knowledgeTranslation.textContent = stripBracketNoteIndexes(verse.translation || "") || "(Tarjima topilmadi)";
  knowledgeSpot.classList.remove("hidden");
}

function pickRandom(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function stableHash(input) {
  const str = String(input || "");
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function pickDailyResult(results, seed) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const idx = stableHash(seed) % results.length;
  return results[idx];
}

function loadDailyVerseFromCache(todayKey) {
  try {
    const raw = localStorage.getItem(DAILY_VERSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.dateKey !== todayKey || !parsed.verse) return null;
    return parsed.verse;
  } catch (err) {
    return null;
  }
}

function saveDailyVerseToCache(todayKey, verse) {
  try {
    localStorage.setItem(
      DAILY_VERSE_STORAGE_KEY,
      JSON.stringify({ dateKey: todayKey, verse })
    );
  } catch (err) {
    // ignore cache failures
  }
}

async function fetchTopicResults(topic) {
  const data = await fetchJson(
    `${API_BASE}/api/search?q=${encodeURIComponent(topic)}`,
    "Mavzu bo'yicha oyatlarni olishda xato"
  );

  return Array.isArray(data.results) ? data.results : [];
}

async function loadByTopics(topics, dayKey) {
  for (const topic of topics) {
    try {
      const results = await fetchTopicResults(topic);
      if (results.length > 0) {
        return {
          verse: pickDailyResult(results, `${dayKey}:${topic}`),
          topic,
        };
      }
    } catch (err) {
      // Keyingi topic bilan davom etamiz.
      continue;
    }
  }

  return null;
}

async function loadKnowledgeSpotlight() {
  if (!knowledgeSpot || !knowledgeMeta || !knowledgeArabic || !knowledgeTranslation || !knowledgeLabel) return;

  knowledgeSpot.classList.add("hidden");
  knowledgeLabel.textContent = "Kun oyati";
  knowledgeMeta.textContent = "Yuklanmoqda...";
  knowledgeArabic.textContent = "";
  knowledgeTranslation.textContent = "";

  try {
    const todayKey = getTodayKey();
    const cachedVerse = loadDailyVerseFromCache(todayKey);
    if (cachedVerse) {
      renderKnowledgeVerse(cachedVerse);
      return;
    }

    const knowledgeCandidate = await loadByTopics(KNOWLEDGE_TOPICS, todayKey);
    if (knowledgeCandidate?.verse) {
      renderKnowledgeVerse(knowledgeCandidate.verse);
      saveDailyVerseToCache(todayKey, knowledgeCandidate.verse);
      return;
    }

    const motivationCandidate = await loadByTopics(MOTIVATION_TOPICS, todayKey);
    if (motivationCandidate?.verse) {
      renderKnowledgeVerse(motivationCandidate.verse);
      saveDailyVerseToCache(todayKey, motivationCandidate.verse);
      return;
    }
  } catch (err) {
    knowledgeSpot.classList.add("hidden");
  }
}

async function handleSearch(query) {
  appendUserText(query, { remember: true });
  clearError();
  setLoading(true);
  appendPendingReply();
  appendResultsSkeleton();

  try {
    const data = await fetchJson(
      `${API_BASE}/api/chat`,
      "So'rovni qayta ishlashda xato yuz berdi",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: query }),
      }
    );

    const results = Array.isArray(data.results) ? data.results : [];
    const answer = String(data.answer || "").trim();

    removePendingReply();
    removeResultsSkeleton();

    if (answer) {
      appendAssistantAnswer(
        answer,
        {
          mode: data.mode || "search-only",
          model: data.model || "",
        },
        { remember: true }
      );
    }

    appendSearchResponse(results, query, { remember: true });
  } catch (err) {
    removePendingReply();
    removeResultsSkeleton();
    showError(err.message || "Xatolik yuz berdi");
    appendAssistantError("Kechirasiz, qidiruvda xatolik bo'ldi.", { remember: true });
  } finally {
    setLoading(false);
  }
}

searchBtn.addEventListener("click", () => {
  const query = searchInput.value.trim();
  if (!query) {
    showError("Qidiruv so'zini kiriting");
    return;
  }

  handleSearch(query);
  searchInput.value = "";
});

searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") searchBtn.click();
});

if (newChatBtn) {
  newChatBtn.addEventListener("click", () => {
    clearError();
    removePendingReply();
    removeResultsSkeleton();
    clearHistory();
    chatFeed.innerHTML = "";
    appendWelcome({ remember: true });
  });
}

initializeChat();
loadKnowledgeSpotlight();
