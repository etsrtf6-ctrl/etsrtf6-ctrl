import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Volume2, Square, Heart, Search, Copy, Check, Share2, Sparkles, Loader2, X, AlertCircle } from 'lucide-react';
import { ReadAloud } from './ReadAloud';
import { generateDua, getPreferredGeminiModel } from '../services/aiService';
import { safeLocalStorageGet, safeLocalStorageSet, safeShare } from '../lib/utils';

interface Dua {
  id: number | string;
  title: string;
  arabic: string;
  translation: string;
  source: string;
  category: string;
}

const DUAS: Dua[] = [
  {
    id: 1,
    category: 'أذكار الصباح',
    title: 'سيد الاستغفار',
    arabic: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
    translation: 'O Allah, You are my Lord, none has the right to be worshipped except You, You created me and I am Your servant and I abide to Your covenant and promise as best I can, I take refuge in You from the evil which I have committed. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for verily none can forgive sin except You.',
    source: 'صحيح البخاري'
  },
  {
    id: 2,
    category: 'أذكار المساء',
    title: 'دعاء الكرب',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَواتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ.',
    translation: 'There is no deity but Allah, the Great, the Forbearing. There is no deity but Allah, Lord of the Magnificent Throne. There is no deity but Allah, Lord of the heavens and Lord of the earth and Lord of the Noble Throne.',
    source: 'صحيح البخاري ومسلم'
  },
  {
    id: 3,
    category: 'الاستغفار والتوبة',
    title: 'دعاء يونس عليه السلام',
    arabic: 'لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ.',
    translation: 'None has the right to be worshipped but You (O Allah), Glorified (and Exalted) are You (above all that they associate with You). Truly, I have been of the wrong-doers.',
    source: 'جامع الترمذي'
  },
  {
    id: 4,
    category: 'الحماية والتحصين',
    title: 'الاستعاذة من الهم والحزن',
    arabic: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ.',
    translation: 'O Allah, I take refuge in You from anxiety and sorrow, weakness and laziness, miserliness and cowardice, the burden of debts and from being overpowered by men.',
    source: 'صحيح البخاري'
  },
  {
    id: 5,
    category: 'أذكار الصباح',
    title: 'بسم الله الذي لا يضر مع اسمه شيء',
    arabic: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاء وَهُوَ السَّمِيعُ الْعَلِيمُ.',
    translation: 'In the Name of Allah, Who with His Name nothing can cause harm in the earth nor in the heavens, and He is the All-Hearing, the All-Knowing.',
    source: 'سنن أبي داود والترمذي'
  },
  {
    id: 6,
    category: 'أذكار النوم',
    title: 'باسمك ربي وضعت جنبي',
    arabic: 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ.',
    translation: 'In Your name my Lord, I lie down and in Your name I rise, so if You should take my soul then have mercy upon it, and if You should return my soul then protect it in the manner You do for Your righteous servants.',
    source: 'صحيح البخاري ومسلم'
  },
  {
    id: 7,
    category: 'أذكار النوم',
    title: 'اللهم قني عذابك',
    arabic: 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ.',
    translation: 'O Allah, protect me from Your punishment on the day You resurrect Your servants.',
    source: 'سنن أبي داود والترمذي'
  },
  {
    id: 8,
    category: 'أذكار المساء',
    title: 'أمسينا وأمسى الملك لله',
    arabic: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.',
    translation: 'We have reached the evening and at this very time unto Allah belongs all sovereignty, and all praise is for Allah. None has the right to be worshipped except Allah, alone, without partner, to Him belongs all sovereignty and praise and He is over all things omnipotent.',
    source: 'صحيح مسلم'
  },
  {
    id: 9,
    category: 'أذكار الصباح',
    title: 'اللهم بك أصبحنا',
    arabic: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ.',
    translation: 'O Allah, by You we enter the morning and by You we enter the evening, by You we live and by You we die, and to You is the Final Return.',
    source: 'سنن الترمذي'
  },
  {
    id: 10,
    category: 'أذكار المساء',
    title: 'اللهم بك أمسينا',
    arabic: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ.',
    translation: 'O Allah, by You we enter the evening and by You we enter the morning, by You we live and by You we die, and to You is the final return.',
    source: 'سنن الترمذي'
  },
  {
    id: 11,
    category: 'أذكار النوم',
    title: 'آية الكرسي',
    arabic: 'اللَّهُ لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۚ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ.',
    translation: 'Allah - there is no deity except Him, the Ever-Living, the Sustainer of [all] existence. Neither drowsiness overtakes Him nor sleep. To Him belongs whatever is in the heavens and whatever is on the earth. Who is it that can intercede with Him except by His permission? He knows what is [presently] before them and what will be after them, and they encompass not a thing of His knowledge except for what He wills. His Kursi extends over the heavens and the earth, and their preservation tires Him not. And He is the Most High, the Most Great.',
    source: 'سورة البقرة - آية 255'
  },
  {
    id: 12,
    category: 'تيسير الأمور',
    title: 'دعاء تيسير الأمور',
    arabic: 'اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزَنَ إِذَا شِئْتَ سَهْلًا.',
    translation: 'O Allah, there is no ease except in that which You have made easy, and You make the difficulty, if You wish, easy.',
    source: 'صحيح ابن حبان'
  },
  {
    id: 13,
    category: 'طلب العلم',
    title: 'دعاء طلب العلم',
    arabic: 'رَبِّ زِدْنِي عِلْمًا.',
    translation: 'My Lord, increase me in knowledge.',
    source: 'سورة طه - آية 114'
  },
  {
    id: 14,
    category: 'الوالدين',
    title: 'دعاء الوالدين',
    arabic: 'رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا.',
    translation: 'My Lord, forgive me and my parents and have mercy on them as they brought me up when I was small.',
    source: 'سورة الإسراء - آية 24'
  },
  {
    id: 15,
    category: 'طلب الرزق',
    title: 'دعاء الرزق',
    arabic: 'اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ.',
    translation: 'O Allah, suffice me with what You have allowed instead of what You have forbidden, and make me independent of all others besides You.',
    source: 'جامع الترمذي'
  },
  {
    id: 16,
    category: 'الثبات على الدين',
    title: 'دعاء الثبات',
    arabic: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ.',
    translation: 'O Turner of the hearts, keep my heart firm upon Your religion.',
    source: 'جامع الترمذي'
  }
];

export const DuaSection = ({ speakText, stopSpeaking, isSpeaking }: { speakText: (t: string) => void, stopSpeaking: () => void, isSpeaking: boolean }) => {
  const [search, setSearch] = useState('');
  const [activeDua, setActiveDua] = useState<number | string | null>(null);
  const [duaOfTheDay, setDuaOfTheDay] = useState<Dua | null>(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const cached = safeLocalStorageGet(`dua_of_the_day_${todayKey}`);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [isGeneratingDua, setIsGeneratingDua] = useState(false);
  const [duaError, setDuaError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchDuaOfTheDay = async (forceRefresh = false) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    if (!forceRefresh) {
      const cached = safeLocalStorageGet(`dua_of_the_day_${todayKey}`);
      if (cached) {
        try {
          setDuaOfTheDay(JSON.parse(cached));
          return;
        } catch {
          // continue to generate
        }
      }
    }

    setIsGeneratingDua(true);
    setDuaError(null);
    try {
      const preferredModel = getPreferredGeminiModel();
      const generated = await generateDua('gemini', preferredModel);
      const nextDua: Dua = {
        id: `daily-${todayKey}`,
        ...generated,
        category: 'دعاء اليوم'
      };
      setDuaOfTheDay(nextDua);
      safeLocalStorageSet(`dua_of_the_day_${todayKey}`, JSON.stringify(nextDua));
    } catch (e: any) {
      console.error("Failed to generate dua:", e);
      if (forceRefresh) {
        setDuaError(e?.message || 'تعذر توليد دعاء اليوم حالياً. تأكد من الاتصال أو من إعدادات الذكاء الاصطناعي.');
      }
    } finally {
      setIsGeneratingDua(false);
    }
  };

  useEffect(() => {
    if (!duaOfTheDay) {
      fetchDuaOfTheDay(false);
    }
  }, []);

  const getCurrentTimeCategory = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'أذكار الصباح';
    if (hour >= 12 && hour < 17) return 'الاستغفار والتوبة';
    if (hour >= 17 && hour < 22) return 'أذكار المساء';
    return 'أذكار النوم';
  };

  const timeCategory = getCurrentTimeCategory();
  const allDuas = duaOfTheDay ? [duaOfTheDay, ...DUAS] : DUAS;

  const filteredDuas = allDuas.filter(d =>
    (d.title && typeof d.title === 'string' && d.title.includes(search)) ||
    (d.arabic && typeof d.arabic === 'string' && d.arabic.includes(search)) ||
    (d.category && typeof d.category === 'string' && d.category.includes(search))
  ).sort((a, b) => {
    if (a.category === 'دعاء اليوم') return -1;
    if (b.category === 'دعاء اليوم') return 1;
    if (a.category === timeCategory && b.category !== timeCategory) return -1;
    if (a.category !== timeCategory && b.category === timeCategory) return 1;
    return 0;
  });

  const handleRandomDua = () => {
    const randomDua = allDuas[Math.floor(Math.random() * allDuas.length)];
    setSearch(randomDua.title);
  };

  const handleCopy = (text: string, id: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(console.error);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="text-center space-y-3 relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 bg-amber-400/10 dark:bg-amber-600/10 rounded-full blur-3xl pointer-events-none"></div>
        <h2 className="text-3xl sm:text-5xl font-black text-amber-950 dark:text-amber-50 drop-shadow-sm relative z-10">الأدعية المأثورة</h2>
        <p className="text-sm sm:text-lg text-amber-800/80 dark:text-amber-300/75 font-medium relative z-10">من صحيح السنة النبوية والمصادر الموثوقة</p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1 relative z-10">
          <button
            onClick={() => fetchDuaOfTheDay(true)}
            disabled={isGeneratingDua}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl border border-emerald-500 shadow-md transition-all active:scale-95 font-bold text-sm disabled:opacity-50"
          >
            {isGeneratingDua ? <Loader2 className="animate-spin" size={16} /> : <Sparkles size={16} />}
            توليد دعاء اليوم
          </button>
          <button
            onClick={handleRandomDua}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl border border-amber-500 shadow-md transition-all active:scale-95 font-bold text-sm"
          >
            <Sparkles size={16} />
            دعاء عشوائي
          </button>
        </div>

        {duaError && (
          <div className="max-w-lg mx-auto mt-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-right">
              <AlertCircle size={16} className="shrink-0" />
              {duaError}
            </span>
            <button onClick={() => setDuaError(null)} className="p-1 hover:bg-red-100 dark:hover:bg-red-900/40 rounded-lg">
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="relative max-w-2xl mx-auto">
        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-amber-600/70 dark:text-amber-400/70 pointer-events-none">
          <Search size={18} />
        </div>
        <input
          type="text"
          placeholder="ابحث عن دعاء بالاسم أو المحتوى..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pr-11 pl-10 py-3 sm:py-3.5 bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-xl rounded-2xl shadow-sm border border-amber-200/70 dark:border-white/10 text-base sm:text-lg text-amber-950 dark:text-amber-50 font-bold text-right focus:ring-2 focus:ring-amber-500/30 focus:border-amber-400 dark:focus:border-amber-600 outline-none transition-all placeholder:text-amber-900/40 dark:placeholder:text-amber-100/40"
          dir="rtl"
          lang="ar"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 hover:bg-amber-200 transition-colors"
            title="مسح البحث"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {filteredDuas.map((dua, index) => (
          <motion.div
            key={dua.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.04, 0.3), duration: 0.35 }}
            className="bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-xl p-5 sm:p-6 rounded-2xl sm:rounded-3xl shadow-md hover:shadow-xl border border-amber-200/70 dark:border-white/10 relative overflow-hidden group transition-all duration-300 flex flex-col justify-between"
          >
            <div className="space-y-4 relative z-10">
              {/* Top Category & Action Row (Never overlaps title) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-3 py-1 bg-amber-100/80 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 rounded-lg text-xs font-bold border border-amber-200/60 dark:border-amber-700/40">
                    {dua.category}
                  </span>
                  {dua.category === timeCategory && (
                    <span className="px-2.5 py-1 bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-lg text-[11px] font-bold border border-emerald-200/60 dark:border-emerald-700/40">
                      مقترح الآن
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <ReadAloud
                    text={dua.arabic}
                    buttonClassName="p-2 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                  />
                  <button
                    onClick={() => handleCopy(dua.arabic, `ar-${dua.id}`)}
                    className="p-2 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                    title="نسخ الدعاء"
                  >
                    {copiedId === `ar-${dua.id}` ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                  </button>
                  {navigator.share && (
                    <button
                      onClick={() => safeShare({
                        title: dua.title,
                        text: `${dua.arabic}\n\n${dua.translation}`,
                      })}
                      className="p-2 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                      title="مشاركة الدعاء"
                    >
                      <Share2 size={16} />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (isSpeaking && activeDua === dua.id) {
                        stopSpeaking();
                        setActiveDua(null);
                      } else {
                        speakText(dua.arabic);
                        setActiveDua(dua.id);
                        window.dispatchEvent(new CustomEvent('log_spiritual_event', {
                          detail: {
                            content: `قرأت دعاء: ${dua.title}`,
                            icon: '🤲',
                            type: 'dua'
                          }
                        }));
                      }
                    }}
                    className={`p-2 rounded-xl transition-colors ${isSpeaking && activeDua === dua.id ? 'bg-amber-700 text-white animate-pulse' : 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800'}`}
                    title={isSpeaking && activeDua === dua.id ? 'إيقاف الصوت' : 'استماع'}
                  >
                    {isSpeaking && activeDua === dua.id ? <Square size={16} /> : <Volume2 size={16} />}
                  </button>
                </div>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-amber-950 dark:text-amber-50 leading-snug">{dua.title}</h3>

              <p className="text-2xl sm:text-3xl font-quran leading-[2] text-right text-amber-950 dark:text-amber-50" dir="rtl">
                {dua.arabic}
              </p>

              <div className="pt-4 border-t border-amber-100/80 dark:border-white/10 space-y-3">
                <div className="flex items-start gap-3">
                  <p className="text-sm sm:text-base text-amber-900/80 dark:text-amber-200/75 italic leading-relaxed flex-1 text-left" dir="ltr">
                    {dua.translation}
                  </p>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      onClick={() => handleCopy(dua.translation, `en-${dua.id}`)}
                      className="p-2 rounded-xl bg-amber-50/80 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                      title="نسخ الترجمة"
                    >
                      {copiedId === `en-${dua.id}` ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    </button>
                    <ReadAloud text={dua.translation} lang="en-US" buttonClassName="p-2 rounded-xl bg-amber-50/80 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors" />
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-amber-800/75 dark:text-amber-300/70 font-medium">
                  <Heart size={13} className="fill-current text-amber-600 dark:text-amber-400" />
                  <span>المصدر: {dua.source}</span>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

