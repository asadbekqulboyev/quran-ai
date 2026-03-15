const supabase = require('../config/supabase');

/**
 * Bitta oyatni sura va aya raqami bo'yicha olish
 * JOIN: quran_arabic + quran_mansour
 */
async function getVerseBySuraAya(suraNumber, ayaNumber) {
  const { data: arabic, error: arabicError } = await supabase
    .from('quran_arabic')
    .select('arabic_text')
    .eq('sura_number', suraNumber)
    .eq('aya_number', ayaNumber)
    .single();

  if (arabicError) throw new Error(`Arabic jadvalda xato: ${arabicError.message}`);
  if (!arabic) return null;

  const { data: mansour, error: mansourError } = await supabase
    .from('quran_mansour')
    .select('translation, footnotes')
    .eq('sura_number', suraNumber)
    .eq('aya_number', ayaNumber)
    .single();

  if (mansourError) throw new Error(`Mansour jadvalda xato: ${mansourError.message}`);

  return {
    sura_number: parseInt(suraNumber),
    aya_number: parseInt(ayaNumber),
    arabic_text: arabic.arabic_text,
    translation: mansour?.translation ?? null,
    footnotes: mansour?.footnotes ?? null,
  };
}

/**
 * Butun surani barcha oyatlari bilan olish
 * aya_number bo'yicha o'sma tartib
 */
async function getSurah(suraNumber) {
  // Arabiy matnlarni olamiz
  const { data: arabicList, error: arabicError } = await supabase
    .from('quran_arabic')
    .select('aya_number, arabic_text')
    .eq('sura_number', suraNumber)
    .order('aya_number', { ascending: true });

  if (arabicError) throw new Error(`Arabic jadvalda xato: ${arabicError.message}`);
  if (!arabicList || arabicList.length === 0) return null;

  // Mansour tarjimalarini olamiz
  const { data: mansourList, error: mansourError } = await supabase
    .from('quran_mansour')
    .select('aya_number, translation, footnotes')
    .eq('sura_number', suraNumber)
    .order('aya_number', { ascending: true });

  if (mansourError) throw new Error(`Mansour jadvalda xato: ${mansourError.message}`);

  // Mansour ma'lumotlarini tez lookup uchun Map ga aylantiramiz
  const mansourMap = new Map();
  (mansourList || []).forEach((row) => {
    mansourMap.set(row.aya_number, row);
  });

  // Arabiy matn va tarjimani birlashtirish
  const verses = arabicList.map((arabicRow) => {
    const m = mansourMap.get(arabicRow.aya_number);
    return {
      sura_number: parseInt(suraNumber),
      aya_number: arabicRow.aya_number,
      arabic_text: arabicRow.arabic_text,
      translation: m?.translation ?? null,
      footnotes: m?.footnotes ?? null,
    };
  });

  return verses;
}

/**
 * Tarjima matnida qidiruv (ILIKE - katta/kichik harfga sezgir emas)
 * Limit: 20 ta natija
 */
async function searchVerses(query) {
  const { data: mansourResults, error: mansourError } = await supabase
    .from('quran_mansour')
    .select('sura_number, aya_number, translation, footnotes')
    .ilike('translation', `%${query}%`)
    .limit(20);

  if (mansourError) throw new Error(`Qidiruv xatosi: ${mansourError.message}`);
  if (!mansourResults || mansourResults.length === 0) return [];

  // Topilgan oyatlar uchun arabiy matnlarni olamiz
  // Har bir oyat uchun parallel so'rov yuborish
  const resultsWithArabic = await Promise.all(
    mansourResults.map(async (m) => {
      const { data: arabic, error } = await supabase
        .from('quran_arabic')
        .select('arabic_text')
        .eq('sura_number', m.sura_number)
        .eq('aya_number', m.aya_number)
        .single();

      return {
        sura_number: m.sura_number,
        aya_number: m.aya_number,
        arabic_text: arabic?.arabic_text ?? null,
        translation: m.translation,
        footnotes: m.footnotes ?? null,
      };
    })
  );

  return resultsWithArabic;
}

/**
 * Tasodifiy bitta oyat qaytarish
 */
async function getRandomVerse() {
  // Jami oyatlar sonini olamiz
  const { count, error: countError } = await supabase
    .from('quran_arabic')
    .select('*', { count: 'exact', head: true });

  if (countError) throw new Error(`Count xatosi: ${countError.message}`);

  // Tasodifiy offset
  const randomOffset = Math.floor(Math.random() * count);

  const { data: arabic, error: arabicError } = await supabase
    .from('quran_arabic')
    .select('sura_number, aya_number, arabic_text')
    .range(randomOffset, randomOffset)
    .single();

  if (arabicError) throw new Error(`Random xato: ${arabicError.message}`);

  const { data: mansour } = await supabase
    .from('quran_mansour')
    .select('translation, footnotes')
    .eq('sura_number', arabic.sura_number)
    .eq('aya_number', arabic.aya_number)
    .single();

  return {
    sura_number: arabic.sura_number,
    aya_number: arabic.aya_number,
    arabic_text: arabic.arabic_text,
    translation: mansour?.translation ?? null,
    footnotes: mansour?.footnotes ?? null,
  };
}

module.exports = {
  getVerseBySuraAya,
  getSurah,
  searchVerses,
  getRandomVerse,
};
