import { Reciter, Tafsir, Translation } from './types';

export const QIRAAT_MODES = {
  HAFS: 'hafs',
  WARSH: 'warsh',
  QALOON: 'qaloon'
};

export const QURAN_TEXT_URLS: Record<string, string> = {
  'hafs': 'https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/quran.json',
  'hafs-old': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/hafs/quran.json',
  'shuba': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/shuba/quran.json',
  'warsh': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/warsh/data/warshData_v10.json',
  'qaloon': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/qaloon/quran.json',
  'al-bazzi': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/al-bazzi/quran.json',
  'qunbul': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/qunbul/quran.json',
  'ad-douri': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ad-douri/quran.json',
  'alsusi': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/alsusi/quran.json',
  'hisham': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/hisham/quran.json',
  'ibn-dhakwan': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ibn-dhakwan/quran.json',
  'khalaf': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/khalaf/quran.json',
  'khallad': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/khallad/quran.json',
  'abu-al-harith': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/abu-al-harith/quran.json',
  'ad-douri-kisai': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ad-douri-kisai/quran.json',
  'ibn-wardan': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ibn-wardan/quran.json',
  'ibn-jummaz': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ibn-jummaz/quran.json',
  'ruways': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ruways/quran.json',
  'rawh': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/rawh/quran.json',
  'ishaq': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/ishaq/quran.json',
  'idris': 'https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/idris/quran.json',
};

// Map Qiraat IDs to AlQuran.cloud editions
export const QIRAAT_EDITIONS: Record<string, string> = {
  'hafs': 'quran-uthmani',
  'shuba': 'quran-shuba',
  'warsh': 'quran-warsh',
  'qaloon': 'quran-qaloon',
  'al-bazzi': 'quran-uthmani',
  'qunbul': 'quran-uthmani',
  'ad-douri': 'quran-uthmani',
  'alsusi': 'quran-uthmani',
  'hisham': 'quran-uthmani',
  'ibn-dhakwan': 'quran-uthmani',
  'khalaf': 'quran-uthmani',
  'khallad': 'quran-uthmani',
  'abu-al-harith': 'quran-uthmani',
  'ad-douri-kisai': 'quran-uthmani',
  'ibn-wardan': 'quran-uthmani',
  'ibn-jummaz': 'quran-uthmani',
  'ruways': 'quran-uthmani',
  'rawh': 'quran-uthmani',
  'ishaq': 'quran-uthmani',
  'idris': 'quran-uthmani'
};

export const RECITERS: Reciter[] = [
  { id: 'ar.alafasy', name: 'مشاري العفاسي' },
  { id: 'ar.abdurrahmaansudais', name: 'عبدالرحمن السديس' },
  { id: 'ar.mahermuaiqly', name: 'ماهر المعيقلي' },
  { id: 'ar.yasseraddussary', name: 'ياسر الدوسري' },
  { id: 'ar.faresabbad', name: 'فارس عباد' },
  { id: 'ar.nasseralqatami', name: 'ناصر القطامي' },
  { id: 'ar.ahmedajamy', name: 'أحمد بن علي العجمي' },
  { id: 'ar.saoodshuraym', name: 'سعود الشريم' },
  { id: 'ar.abdulbasitmurattal', name: 'عبد الباسط عبد الصمد (مرتل)' },
  { id: 'ar.abdulsamad', name: 'عبد الباسط عبد الصمد (مجود)' },
  { id: 'ar.husary', name: 'محمود خليل الحصري' },
  { id: 'ar.husarymujawwad', name: 'محمود خليل الحصري (مجود)' },
  { id: 'ar.minshawi', name: 'محمد صديق المنشاوي' },
  { id: 'ar.minshawimujawwad', name: 'محمد صديق المنشاوي (مجود)' },
  { id: 'ar.muhammadayyoub', name: 'محمد أيوب' },
  { id: 'ar.muhammadjibreel', name: 'محمد جبريل' },
  { id: 'ar.hudhaify', name: 'علي الحذيفي' },
  { id: 'ar.shaatree', name: 'أبو بكر الشاطري' },
  { id: 'ar.abdullahbasfar', name: 'عبد الله بصفر' },
  { id: 'ar.salahalbudair', name: 'صلاح البدير' },
  { id: 'ar.alijaber', name: 'علي جابر' },
  { id: 'ar.mahmoudalialbanna', name: 'محمود علي البنا' },
  { id: 'ar.mustafaismail', name: 'مصطفى إسماعيل' },
  { id: 'ar.aymanswoaid', name: 'أيمن سويد' },
  { id: 'ar.hanirifai', name: 'هاني الرفاعي' },
  { id: 'ar.ibrahimakhbar', name: 'إبراهيم الأخضر' },
  { id: 'ar.parhizgar', name: 'شهريار پرهيزگار' },
  { id: 'ai.reciter.pro', name: 'قارئ الذكاء الاصطناعي (Gemini TTS)' },
  { id: 'en.walk', name: 'إبراهيم ووك (إنجليزي)' },
  { id: 'fr.leclerc', name: 'يوسف ليكلير (فرنسي)' },
  { id: 'ru.kuliev-audio', name: 'إلمير كولييف (روسي)' },
  { id: 'fa.hedayatfarfooladvand', name: 'فولادوند - هدايتفر (فارسي)' },
  { id: 'ur.khan', name: 'شمشاد علي خان (أوردو)' },
  { id: 'zh.chinese', name: 'الصينية' }
];

export const TAFASIR: Tafsir[] = [
  { id: 'ai.explanation', name: 'تفسير بالذكاء الاصطناعي' },
  { id: 'ar.jalalayn', name: 'تفسير الجلالين' },
  { id: 'ar.muyassar', name: 'التفسير الميسر' },
  { id: 'ar.qurtubi', name: 'تفسير القرطبي' },
  { id: 'ar.baghawi', name: 'تفسير البغوي' },
  { id: 'ar.ibnkathir', name: 'تفسير ابن كثير' },
  { id: 'ar.saadi', name: 'تفسير السعدي' },
  { id: 'ar.tabari', name: 'تفسير الطبري' },
];

export const TRANSLATIONS: Translation[] = [
  { id: 'none', name: 'بدون ترجمة', language: 'ar' },
  { id: 'en.sahih', name: 'English (Saheeh International)', language: 'en' },
  { id: 'fr.hamidullah', name: 'Français (Hamidullah)', language: 'fr' },
  { id: 'es.asad', name: 'Español (Asad)', language: 'es' },
  { id: 'ur.ahmedraza', name: 'اردو (Ahmed Raza Khan)', language: 'ur' },
  { id: 'tr.diyanet', name: 'Türkçe (Diyanet İşleri)', language: 'tr' },
  { id: 'id.indonesian', name: 'Bahasa Indonesia', language: 'id' },
  { id: 'ru.kuliev', name: 'Русский (Kuliev)', language: 'ru' },
  { id: 'de.aburida', name: 'Deutsch (Abu Rida)', language: 'de' },
  { id: 'zh.mazhonggang', name: '中文 (Muhammad Makin)', language: 'zh' },
];

export const SURAH_AYAH_COUNTS = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];

export const QIRAAT = [
  { id: 'hafs', name: 'حفص عن عاصم' },
  { id: 'shuba', name: 'شعبة عن عاصم' },
  { id: 'warsh', name: 'ورش عن نافع' },
  { id: 'qaloon', name: 'قالون عن نافع' },
  { id: 'al-bazzi', name: 'البزي عن ابن كثير' },
  { id: 'qunbul', name: 'قنبل عن ابن كثير' },
  { id: 'ad-douri', name: 'الدوري عن أبي عمرو' },
  { id: 'alsusi', name: 'السوسي عن أبي عمرو' },
  { id: 'hisham', name: 'هشام عن ابن عامر' },
  { id: 'ibn-dhakwan', name: 'ابن ذكوان عن ابن عامر' },
  { id: 'khalaf', name: 'خلف عن حمزة' },
  { id: 'khallad', name: 'خلاد عن حمزة' },
  { id: 'abu-al-harith', name: 'أبو الحارث عن الكسائي' },
  { id: 'ad-douri-kisai', name: 'الدوري عن الكسائي' },
  { id: 'ibn-wardan', name: 'ابن وردان عن أبي جعفر' },
  { id: 'ibn-jummaz', name: 'ابن جماز عن أبي جعفر' },
  { id: 'ruways', name: 'رويس عن يعقوب' },
  { id: 'rawh', name: 'روح عن يعقوب' },
  { id: 'ishaq', name: 'إسحاق عن خلف العاشر' },
  { id: 'idris', name: 'إدريس عن خلف العاشر' }
];
