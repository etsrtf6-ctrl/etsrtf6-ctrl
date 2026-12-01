## 🚀 التشغيل السريع — حزمة جاهزة (بدون أي خطوة إضافية)

> سبب عدم العمل سابقاً: لم يكن في المستودع `node_modules` ولا `dist` ولا ملف إعداد OpenCode. الحزمة الجاهزة أدناه تضمّها جميعاً.

### أوبنتو / لينكس x64
```bash
mkdir -p ~/midad && cd ~/midad
curl -LO https://github.com/etsrtf6-ctrl/etsrtf6-ctrl/releases/latest/download/midad-rahman-READY.tar.gz
tar -xzf midad-rahman-READY.tar.gz
npm start
# افتح: http://localhost:3000
```

### تيرمكس أندرويد (ARM)
```bash
pkg install -y nodejs-lts git tar curl
mkdir -p ~/midad && cd ~/midad
curl -LO https://github.com/etsrtf6-ctrl/etsrtf6-ctrl/releases/latest/download/midad-rahman-SOURCE.tar.gz
tar -xzf midad-rahman-SOURCE.tar.gz
npm install
PORT=3000 npm run dev
```

- 📦 صفحة الإصدار والحزم: https://github.com/etsrtf6-ctrl/etsrtf6-ctrl/releases/tag/v1.0.0
- نماذج OpenCode المجانية (`big-pickle` و`nemotron-free`) تعمل بلا مفتاح عبر ملف الإعداد المضمّن.
- لميزات Gemini: `cp .env.example .env` ثم ضع `GEMINI_API_KEY`.

---

# مداد الرحمن — Midad Al-Rahman

<div dir="rtl">

منصة عربية متكاملة لخدمة القرآن الكريم: تلاوة واستماع، قراءات متعددة، تفسير وترجمة، تصحيح تلاوة بالذكاء الاصطناعي، مواقيت الصلاة والقبلة، أذكار وأدعية، ومساعد ذكي — مع دعم كامل للعربية والوضع الليلي وتطبيق ويب قابل للتثبيت (PWA).

> «وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا» — نسأل الله أن ينفع به، وأن يجعله صدقةً جارية.

</div>

An open-source Arabic-first platform for the Holy Qur'an: recitation & listening, multiple Qira'at, Tafsir and translations, AI-assisted Tajweed feedback, prayer times, Qibla, Adhkar/Du'a, and an AI assistant — as an installable PWA (React + TypeScript + Express).

---

## ✨ أهم المزايا

- **تلاوة واستماع:** أكثر من 30 قارئًا (العفاسي، السديس، المعيقلي، الحصري، المنشاوي، عبد الباسط، وغيرهم) مع تحكم كامل بالتشغيل والتكرار والسرعة.
- **القراءات:** دعم حفص وورش وقالون وروايات أخرى، مع نصوص قرآنية من مصادر موثوقة.
- **التفسير والترجمة:** الجلالين، الميسر، القرطبي، البغوي، ابن كثير، السعدي، الطبري، وتفسير بالذكاء الاصطناعي + ترجمات بعدة لغات.
- **تصحيح التلاوة والتجويد:** تسجيل صوتي وتحليل بالذكاء الاصطناعي (Gemini) لبيان الأخطاء وتحسين النطق.
- **العبادات والمواقيت:** مواقيت الصلاة، اتجاه القبلة، التقويم الهجري، التسبيح، الأذكار والأدعية.
- **المساعد الذكي (AI Hub):** تكامل مع Gemini وRouteway وOpenRouter وOpenCode، مع توليد الصور والقراءة الصوتية.
- **لوحات علمية:** تكاملات AlphaGenome وAlphaFold وAlphaMissense (اختيارية).
- **المحادثة والوسائط:** إرفاق الملفات، ومعاينة الصور والفيديو والصوت وروابط YouTube/Vimeo مضمّنة.
- **تكامل OpenCode:** كونسول، أذونات، ومساحة مشتركة للتواصل والملاحظات.
- **PWA:** قابل للتثبيت، دعم العمل دون اتصال جزئيًا، وواجهة عربية RTL.

---

## 🧱 التقنيات

| الطبقة | التقنية |
|---|---|
| الواجهة | React 19، TypeScript، Tailwind CSS 4، Motion |
| البناء | Vite 6، esbuild |
| الخادم | Express 4 (Node.js) |
| الذكاء الاصطناعي | `@google/genai` (Gemini)، OpenCode، Routeway/OpenRouter |
| PWA | `vite-plugin-pwa` (Workbox) |
| أخرى | react-markdown، react-virtuoso، adhan، idb |

---

## 🚀 البدء السريع

المتطلبات: **Node.js 20+** (يُوصى بـ 22) وnpm.

```bash
git clone https://github.com/etsrtf6-ctrl/etsrtf6-ctrl.git
cd etsrtf6-ctrl
npm install

# إعداد متغيرات البيئة
cp .env.example .env
# ثم عدّل .env وضع مفاتيحك (GEMINI_API_KEY على الأقل)

npm run dev
```

افتح: <http://localhost:3000>

### بناء الإنتاج

```bash
npm run lint      # فحص الأنواع TypeScript
npm run build     # يبني dist/ (واجهة + server.cjs)
npm start         # تشغيل نسخة الإنتاج من dist/server.cjs
```

> مجلد `dist/` **مُستثنى من Git** لأنه يُعاد بناؤه بالكامل عبر `npm run build`.

---

## 🔐 متغيرات البيئة

راجع [`.env.example`](.env.example) للقائمة الكاملة. الأهم:

| المتغير | الوصف | إلزامي |
|---|---|---|
| `GEMINI_API_KEY` | مفتاح Google Gemini للذكاء الاصطناعي | نعم للمزايا الذكية |
| `ROUTEWAY_API_KEY` | مفتاح Routeway (اختياري) | لا |
| `OPENROUTER_API_KEY` | مفتاح OpenRouter (اختياري) | لا |
| `OPENCODE_API_KEY` | مفتاح OpenCode (القيمة `public` للطبقة المجانية المجهولة) | لا |
| `ALPHAGENOME_API_KEY` | مفتاح AlphaGenome | لا |
| `HF_API_KEY` | Hugging Face للنماذج المقيّدة | لا |
| `APP_URL` | رابط استضافة التطبيق | لا |

> ⚠️ لا ترفع ملف `.env` أو أي مفاتيح إلى المستودع. جميعها تُقرأ على الخادم فقط.

---

## 📜 السكربتات

| الأمر | الوظيفة |
|---|---|
| `npm run dev` | تشغيل بيئة التطوير (`tsx server.ts`) |
| `npm run lint` | فحص النوع عبر `tsc --noEmit` |
| `npm run build` | بناء الواجهة والخادم إلى `dist/` |
| `npm start` | تشغيل الإنتاج (`node dist/server.cjs`) |
| `npm run preview` | معاينة بناء Vite |
| `npm run clean` | حذف `dist/` |

---

## 🗂️ بنية المشروع

```
├── src/              # واجهة React (مكونات، خدمات، خطافات، أنواع)
│   ├── components/   # المكونات (القرآن، الصلاة، AI Hub، OpenCode، ...)
│   ├── services/     # الخدمات (AI، التجويد، التخزين الصوتي)
│   └── lib/          # أدوات مساعدة
├── server/           # وحدات الخادم (OpenCode runtime، PWA، مزامنة dev/prod)
├── server.ts         # خادم Express + تكامل Vite + واجهات API
├── public/           # الأصول العامة (أيقونات، لقطات، وسائط)
├── scripts/          # سكربتات مساعدة
├── protos/           # تعريفات protobuf الاختيارية
├── .env.example
├── vite.config.ts
└── package.json
```

---

## 🔌 لمحة عن واجهات API

- `POST /api/gemini/generate` و`/stream` و`/speech` و`/transcribe` و`/image` — قدرات Gemini.
- `POST /api/proxy/:provider` — تمرير الطلبات لمزودي النماذج.
- `POST /api/search` — بحث ويب مباشر.
- `POST /api/files/upload` و`GET /api/files/download/:name` — رفع الملفات وتنزيلها.
- `GET /api/opencode/status` ومسارات `/api/opencode/*` — تكامل OpenCode والمساحة المشتركة.
- `GET /api/system/sync-status` و`POST /api/system/sync-now` — مزامنة التطوير/الإنتاج.

---

## 🤝 المساهمة

نرحّب بمساهمات المطوّرين والباحثين:

1. افتح Issue لمناقشة الفكرة أو الخلل.
2. أنشئ فرعًا: `git checkout -b feature/اسم-الميزة`.
3. التزم بالأسلوب الحالي واكتب TypeScript نظيفًا.
4. شغّل `npm run lint` قبل الـCommit، وتأكد من نجاح `npm run build`.
5. افتح Pull Request مع وصف واضح.

### ضوابط مهمة للنصوص الشرعية
- **لا تُعدَّل** نصوص المصحف أو التشكيل يدويًا؛ اعتمد المصادر المعتمدة.
- أي إضافة تفسير أو ترجمة يجب أن تُوثَّق بمصدرها.
- مخرجات الذكاء الاصطناعي قابلة للخطأ؛ لا تُعتمد مرجعًا شرعيًا دون مراجعة أهل العلم.

---

## 🛡️ الأمان والخصوصية

- المفاتيح تُحفظ على الخادم فقط، ولا تُرسل للواجهة.
- الملفات المرفوعة تُخزَّن محليًا في `.midad-uploads/` (مستثناة من Git).
- للإبلاغ عن ثغرة أمنية، تواصل بشكل خاص مع المشرفين بدل فتح Issue عام.

---

## 📄 الترخيص

هذا المشروع مرخّص بموجب **MIT License** — انظر ملف [LICENSE](LICENSE).

---

## 🙏 شكر وتقدير

- مصادر النصوص القرآنية والقراءات: `quran-json`، بيانات KFGQPC، وAlQuran.cloud.
- مكتبات ومنصات: React، Vite، Express، Google Gemini، OpenCode.
- كل من ساهم أو دعا لهذا العمل.

<div dir="rtl">

> اللهم اجعله علمًا نافعًا، وصدقةً جارية، واجعله خالصًا لوجهك الكريم.

</div>
