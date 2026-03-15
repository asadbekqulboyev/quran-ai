# ☪ Quron AI

Qur'on oyatlarini qidirish va o'qish veb-platformasi.  
Arabiy matn + Alouddin Mansur o'zbek tarjimasi.

---

## Texnologiyalar

| Qatlam   | Stack                          |
|----------|-------------------------------|
| Frontend | HTML · CSS · Vanilla JS        |
| Backend  | Node.js · Express              |
| Database | Supabase (PostgreSQL)          |

---

## Papka strukturasi

```
quran-ai/
├── server/
│   ├── app.js                        # Express kirish nuqtasi
│   ├── config/
│   │   └── supabase.js               # Supabase client (singleton)
│   ├── routes/
│   │   └── quranRoutes.js            # Barcha /api/* routelari
│   ├── controllers/
│   │   └── quranController.js        # HTTP req/res, input validation
│   └── services/
│       └── quranService.js           # DB so'rovlari (biznes mantiq)
├── public/
│   ├── index.html                    # SPA — yagona sahifa
│   ├── style.css                     # Dark theme, RTL, responsive
│   └── app.js                        # fetch API + render + XSS himoya
├── .env.example                      # Muhit o'zgaruvchilari namunasi
├── package.json
└── README.md
```

---

## O'rnatish

### 1. Paketlar o'rnatish

```bash
cd quran-ai
npm install
```

### 2. `.env` faylini yaratish

```bash
cp .env.example .env
```

`.env` faylini oching:

```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-anon-key-here
PORT=3000
NODE_ENV=development

# Optional AI (kalit bo'lmasa search-only fallback ishlaydi)
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1

# Ixtiyoriy: faqat o'zingiz limit qo'ymoqchi bo'lsangiz
# OPENAI_MAX_OUTPUT_TOKENS=400
```

Xarajatsiz local AI ishlatish uchun (Ollama):

```env
OPENAI_API_KEY=
OPENAI_MODEL=qwen2.5:7b
OPENAI_BASE_URL=http://localhost:11434/v1
```

So'ng lokal modelni yuklang va ishga tushiring:

```bash
ollama pull qwen2.5:7b
ollama serve
```

> Supabase kalitlarini **Dashboard → Settings → API** bo'limidan oling.

### 3. Serverni ishga tushirish

```bash
# Development — nodemon bilan (hot-reload)
npm run dev

# Production
npm start
```

Brauzerda oching: **http://localhost:3000**

---

## Database jadvallari (Supabase)

### `quran_arabic`

```sql
CREATE TABLE quran_arabic (
  id          SERIAL    PRIMARY KEY,
  sura_number SMALLINT  NOT NULL,
  aya_number  SMALLINT  NOT NULL,
  arabic_text TEXT      NOT NULL,
  UNIQUE (sura_number, aya_number)
);
```

### `quran_mansour`

```sql
CREATE TABLE quran_mansour (
  id          SERIAL      PRIMARY KEY,
  sura_number SMALLINT    NOT NULL,
  aya_number  SMALLINT    NOT NULL,
  translation TEXT,
  footnotes   TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (sura_number, aya_number)
);
```

---

## API Endpointlar

### `GET /api/verse?sura=1&aya=1`

Bitta oyatni arabiy matn + tarjima bilan qaytaradi.

```json
{
  "sura_number": 1,
  "aya_number":  1,
  "arabic_text": "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ",
  "translation": "Mehribon va rahmdil Allohning nomi bilan",
  "footnotes":   null
}
```

---

### `GET /api/surah/1`

Sura ichidagi barcha oyatlarni `aya_number` tartibida qaytaradi.

```json
[
  { "sura_number": 1, "aya_number": 1, "arabic_text": "...", "translation": "...", "footnotes": null },
  { "sura_number": 1, "aya_number": 2, "arabic_text": "...", "translation": "...", "footnotes": null }
]
```

---

### `GET /api/search?q=rahmat`

Mansur tarjimasi bo'yicha `ILIKE` qidiruv, maks 20 natija.

```json
{
  "query": "rahmat",
  "limit": 20,
  "count": 1,
  "results": [
    { "sura_number": 1, "aya_number": 3, "arabic_text": "...", "translation": "...", "footnotes": null }
  ]
}
```

---

### `POST /api/chat`

Qidiruv + AI asosida javob beradi. Agar `OPENAI_API_KEY` bo'lmasa avtomatik fallback (qidiruv asosidagi javob) qaytadi.

Body:

```json
{ "message": "sabr haqida aytib bering" }
```

Response:

```json
{
  "query": "sabr haqida aytib bering",
  "count": 3,
  "results": [
    { "sura_number": 2, "aya_number": 153, "arabic_text": "...", "translation": "...", "footnotes": null }
  ],
  "answer": "Sabr Qur'onda ... [2:153]",
  "mode": "ai",
  "model": "gpt-4o-mini"
}
```

---

### `GET /api/random`

Tasodifiy bitta oyat qaytaradi.

```json
{
  "sura_number": 36,
  "aya_number":  82,
  "arabic_text": "إِنَّمَآ أَمۡرُهُۥٓ إِذَآ أَرَادَ شَيۡـًٔا...",
  "translation": "Uning buyrug'i — biror narsani xohlasa...",
  "footnotes":   null
}
```

---

### `GET /health`

Server holati tekshiruvi.

```json
{ "status": "ok", "timestamp": "2026-03-14T10:00:00.000Z" }
```

---

## Xavfsizlik

- Foydalanuvchi kiritgan ma'lumotlar `encodeURIComponent` orqali URL-safe qilinadi
- `innerHTML` ga chiqarilgan barcha matnlar `escapeHtml()` orqali XSS dan himoyalangan
- Supabase kalitlari faqat `process.env` dan o'qiladi — kodga hardcode qilinmaydi
- CORS production muhitida faqat `CORS_ORIGIN` domeniga cheklangan

---

## Kelajak rejalari

- [ ] Tafsiri Hilol moduli
- [ ] Hadislar DB va qidiruv
- [ ] Audio qidiruv (speech-to-text)
- [ ] OCR — suratdan oyat aniqlash
- [ ] Sura ro'yxati sahifasi
- [ ] Sevimlilar (localStorage)
