const SURA_LATIN_NAMES = [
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

const SURA_ARABIC_NAMES = [
  "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس",
  "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه",
  "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم",
  "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر",
  "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق",
  "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة",
  "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج",
  "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس",
  "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد",
  "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات",
  "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر",
  "المسد", "الإخلاص", "الفلق", "الناس"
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
  5, 4, 5, 6
];

const TOTAL_SURA_COUNT = 114;

function buildSurahItems() {
  const items = new Array(TOTAL_SURA_COUNT);
  for (let index = 0; index < TOTAL_SURA_COUNT; index += 1) {
    items[index] = {
      number: index + 1,
      latinName: SURA_LATIN_NAMES[index] || "",
      arabicName: SURA_ARABIC_NAMES[index] || "",
      ayaCount: SURA_AYA_COUNTS[index] || 0,
    };
  }
  return items;
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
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

function createSurahCard(item) {
  const card = document.createElement("a");
  card.className = "surah-index-card";
  card.href = `surah.html?sura=${item.number}`;
  card.innerHTML = `
    <div class="surah-index-card__left">
      <span class="surah-index-card__number">${item.number}</span>
      <div class="surah-index-card__body">
        <p class="surah-index-card__latin">${escapeHtml(item.latinName)}</p>
        <p class="surah-index-card__meta">${item.number}-sura • ${item.ayaCount} oyat</p>
      </div>
    </div>
    <p class="surah-index-card__arabic" dir="rtl" lang="ar">${escapeHtml(item.arabicName)}</p>
  `;
  return card;
}

const surahFilterInput = document.getElementById("surahFilterInput");
const surahFilterMeta = document.getElementById("surahFilterMeta");
const surahIndexList = document.getElementById("surahIndexList");

const SURAH_ITEMS = buildSurahItems();

const SURAH_SEARCH_INDEX = SURAH_ITEMS.map((item) => ({
  ...item,
  latinNameNormalized: normalizeText(item.latinName),
  arabicNameNormalized: normalizeText(item.arabicName),
  numberString: String(item.number),
}));

function filterSurahs(rawQuery) {
  const q = normalizeText(rawQuery);
  if (!q) return SURAH_SEARCH_INDEX;

  return SURAH_SEARCH_INDEX.filter((item) => {
    return (
      item.numberString === q ||
      item.latinNameNormalized.includes(q) ||
      item.arabicNameNormalized.includes(q)
    );
  });
}

function renderList(items) {
  const fragment = document.createDocumentFragment();
  items.forEach((item) => {
    fragment.appendChild(createSurahCard(item));
  });
  surahIndexList.replaceChildren(fragment);
  surahFilterMeta.textContent = `${items.length} ta sura ko'rsatildi (jami ${TOTAL_SURA_COUNT} ta)`;
}

function init() {
  renderList(SURAH_ITEMS);

  surahFilterInput.addEventListener("input", (e) => {
    const filtered = filterSurahs(e.target.value);
    renderList(filtered);
  });
}

init();
