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

const params = new URLSearchParams(window.location.search);
const sura = Number(params.get("sura") || 0);
const targetAya = Number(params.get("aya") || 0);

const surahTitle = document.getElementById("surahTitle");
const surahError = document.getElementById("surahError");
const surahList = document.getElementById("surahList");

const INITIAL_CHUNK_SIZE = 24;
const NEXT_CHUNK_SIZE = 18;

let allVerses = [];
let renderedCount = 0;
let lazyObserver = null;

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

function showError(message) {
  surahError.textContent = message;
  surahError.classList.remove("hidden");
}

function clearError() {
  surahError.classList.add("hidden");
  surahError.textContent = "";
}

async function fetchJson(url, fallbackMessage) {
  const res = await fetch(url);
  const contentType = res.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    throw new Error(fallbackMessage);
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || fallbackMessage);
  return data;
}

function renderSurahSkeleton(count = 9) {
  const items = Array.from({ length: count }, () => `
    <article class="surah-verse surah-verse--skeleton" aria-hidden="true">
      <p class="skeleton skeleton-line skeleton-line--sm"></p>
      <p class="skeleton skeleton-line skeleton-line--xl"></p>
      <p class="skeleton skeleton-line skeleton-line--md"></p>
      <p class="skeleton skeleton-line skeleton-line--lg"></p>
    </article>
  `).join("");

  surahList.innerHTML = items;
}

function renderVerseHtml(v) {
  const footnotesHtml = v.footnotes
    ? `
      <div class="verse-note verse-note--surah">
        <p class="verse-note__label">Izoh</p>
        <p class="verse-note__text">${toSafeMultilineHtml(v.footnotes)}</p>
      </div>
    `
    : "";

  return `
    <article id="aya-${v.aya_number}" class="surah-verse ${v.aya_number === targetAya ? "surah-verse--active" : ""}">
      <p class="surah-verse__meta">${getSurahName(v.sura_number)} · Oyat ${v.aya_number}</p>
      <p class="surah-verse__ar" dir="rtl" lang="ar">${escapeHtml(v.arabic_text || "")}</p>
      <p class="surah-verse__tr">${escapeHtml(stripBracketNoteIndexes(v.translation || ""))}</p>
      ${footnotesHtml}
    </article>
  `;
}

function detachLazyObserver() {
  if (lazyObserver) {
    lazyObserver.disconnect();
    lazyObserver = null;
  }
}

function syncLazyMarker() {
  const existing = document.getElementById("surahLazyMarker");
  if (existing) existing.remove();

  if (renderedCount >= allVerses.length) return;

  const marker = document.createElement("div");
  marker.id = "surahLazyMarker";
  marker.className = "surah-lazy-marker";
  marker.innerHTML = '<span class="skeleton skeleton-line skeleton-line--sm"></span>';
  surahList.appendChild(marker);

  lazyObserver = new IntersectionObserver(
    (entries) => {
      const [entry] = entries;
      if (!entry?.isIntersecting) return;
      appendVerseChunk(NEXT_CHUNK_SIZE);
    },
    {
      rootMargin: "320px 0px",
    }
  );

  lazyObserver.observe(marker);
}

function appendVerseChunk(size) {
  if (renderedCount >= allVerses.length) {
    detachLazyObserver();
    return;
  }

  const end = Math.min(renderedCount + size, allVerses.length);
  const chunk = allVerses.slice(renderedCount, end);
  const html = chunk.map((v) => renderVerseHtml(v)).join("");
  surahList.insertAdjacentHTML("beforeend", html);
  renderedCount = end;

  syncLazyMarker();
}

function initLazyVerses(verses) {
  allVerses = verses;
  renderedCount = 0;
  detachLazyObserver();
  surahList.innerHTML = "";

  const targetIndex = targetAya > 0
    ? verses.findIndex((v) => Number(v.aya_number) === targetAya)
    : -1;

  const initialSize = targetIndex >= 0
    ? Math.max(INITIAL_CHUNK_SIZE, targetIndex + 2)
    : INITIAL_CHUNK_SIZE;

  appendVerseChunk(initialSize);

  if (targetAya > 0) {
    const targetEl = document.getElementById(`aya-${targetAya}`);
    if (targetEl) {
      requestAnimationFrame(() => {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }
}

async function init() {
  clearError();

  if (!sura || sura < 1 || sura > 114) {
    surahTitle.textContent = "Sura sahifasi";
    showError("Sura raqami noto'g'ri. Linkni tekshiring.");
    return;
  }

  surahTitle.textContent = `${getSurahName(sura)} surasi`;
  renderSurahSkeleton();

  try {
    const verses = await fetchJson(
      `${API_BASE}/api/surah/${sura}`,
      "Sura oyatlarini yuklab bo'lmadi"
    );

    if (!Array.isArray(verses) || verses.length === 0) {
      showError("Bu sura uchun oyatlar topilmadi.");
      return;
    }

    initLazyVerses(verses);
  } catch (err) {
    showError(err.message || "Sura yuklanmadi.");
  }
}

init();
