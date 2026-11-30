import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CreditCard, Sparkles, ChevronLeft, Lock, Unlock } from 'lucide-react';
import { safeLocalStorageGet, safeLocalStorageSet } from '../lib/utils';

interface PaymentGateProps {
  onUnlock: () => void;
}

const GATE_PHRASE_LINES: [string, string] = [
  'الحمد لله وحده',
  'والصلاة والسلام على رسول الله',
];

interface MushafFontOption {
  id: string;
  label: string;
  className: string;
  textSizeClass: string;
}

const MUSHAF_FONTS: MushafFontOption[] = [
  {
    id: 'nastaliq',
    label: 'خط النستعليق',
    className: 'font-nastaliq',
    textSizeClass: 'text-2xl sm:text-4xl md:text-[2.65rem] leading-[2.7] sm:leading-[3.0]',
  },
  {
    id: 'amiri-quran',
    label: 'خط المصحف (أميري قرآن)',
    className: 'font-quran',
    textSizeClass: 'text-2xl sm:text-4xl md:text-5xl leading-[2.2] sm:leading-[2.4]',
  },
  {
    id: 'scheherazade',
    label: 'خط المصحف (شهرزاد)',
    className: 'font-scheherazade',
    textSizeClass: 'text-3xl sm:text-4xl md:text-5xl leading-[2.1] sm:leading-[2.3]',
  },
  {
    id: 'amiri',
    label: 'خط النسخ المصحفي (أميري)',
    className: 'font-amiri',
    textSizeClass: 'text-3xl sm:text-4xl md:text-5xl leading-[2.1] sm:leading-[2.3]',
  },
  {
    id: 'lateef',
    label: 'خط المصحف (لطيف)',
    className: 'font-lateef',
    textSizeClass: 'text-3xl sm:text-5xl md:text-[3.25rem] leading-[2.0] sm:leading-[2.2]',
  },
  {
    id: 'harmattan',
    label: 'خط المصحف (هرمتان)',
    className: 'font-harmattan',
    textSizeClass: 'text-3xl sm:text-4xl md:text-5xl leading-[2.1] sm:leading-[2.3]',
  },
];

const GATE_FONT_STORAGE_KEY = 'midad_gate_mushaf_font_idx';

export const PaymentGate: React.FC<PaymentGateProps> = ({ onUnlock }) => {
  const [mode, setMode] = useState<'selection' | 'prayer'>('selection');
  const [clickedWords, setClickedWords] = useState<Set<string>>(new Set());
  const [showSkip, setShowSkip] = useState(false);
  const [payNotice, setPayNotice] = useState<string | null>(null);
  const [hasEnteredPhraseOnce, setHasEnteredPhraseOnce] = useState(false);

  const [fontIndex, setFontIndex] = useState<number>(() => {
    const raw = safeLocalStorageGet(GATE_FONT_STORAGE_KEY);
    const parsed = raw !== null ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 && parsed < MUSHAF_FONTS.length ? parsed : 0;
  });

  const activeFont = MUSHAF_FONTS[fontIndex] ?? MUSHAF_FONTS[0];
  const hasAdvancedNextOpenRef = useRef(false);
  const fontIndexRef = useRef(fontIndex);
  fontIndexRef.current = fontIndex;

  const particles = useMemo(() => (
    Array.from({ length: 20 }).map(() => ({
      y0: Math.random() * 1000,
      x0: Math.random() * 100,
      duration: 10 + Math.random() * 20,
    }))
  ), []);

  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setShowSkip(true), 1000);
    const rotateTimer = setTimeout(() => {
      if (!hasAdvancedNextOpenRef.current) {
        hasAdvancedNextOpenRef.current = true;
        const nextIdx = (fontIndexRef.current + 1) % MUSHAF_FONTS.length;
        safeLocalStorageSet(GATE_FONT_STORAGE_KEY, String(nextIdx));
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      clearTimeout(rotateTimer);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    };
  }, []);

  const handleUnlock = () => {
    if (!hasAdvancedNextOpenRef.current) {
      hasAdvancedNextOpenRef.current = true;
      const nextIdx = (fontIndex + 1) % MUSHAF_FONTS.length;
      safeLocalStorageSet(GATE_FONT_STORAGE_KEY, String(nextIdx));
    }
    onUnlock();
  };

  const handleEnterPhraseMode = () => {
    if (hasEnteredPhraseOnce) {
      const nextIdx = (fontIndex + 1) % MUSHAF_FONTS.length;
      setFontIndex(nextIdx);
      const followingIdx = (nextIdx + 1) % MUSHAF_FONTS.length;
      safeLocalStorageSet(GATE_FONT_STORAGE_KEY, String(followingIdx));
      hasAdvancedNextOpenRef.current = true;
    } else {
      setHasEnteredPhraseOnce(true);
    }
    setClickedWords(new Set());
    setMode('prayer');
  };

  const [phraseLine1, phraseLine2] = useMemo(() => (
    [GATE_PHRASE_LINES[0].split(' '), GATE_PHRASE_LINES[1].split(' ')]
  ), []);

  const allWords = useMemo(() => [
    ...phraseLine1.map((word, i) => ({ id: `p1_${i}`, word })),
    ...phraseLine2.map((word, i) => ({ id: `p2_${i}`, word }))
  ], [phraseLine1, phraseLine2]);

  const handleWordClick = (id: string) => {
    if (clickedWords.has(id)) return;
    const newClicked = new Set(clickedWords);
    newClicked.add(id);
    setClickedWords(newClicked);

    if (newClicked.size === allWords.length) {
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = setTimeout(() => {
        handleUnlock();
      }, 800);
    }
  };

  const handleGooglePay = () => {
    setPayNotice('هذه المبادرة مجانية بالكامل لوجه الله؛ يمكنك فتح البوابة بالذكر والحمد أو تخطي البداية مباشرة.');
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#0a0705] text-white p-4 overflow-hidden select-none">
      {/* Immersive Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] bg-emerald-900/20 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[600px] h-[600px] bg-amber-900/10 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '2s' }}></div>
        
        {/* Islamic Pattern Overlay */}
        <div className="absolute inset-0 opacity-[0.03] islamic-pattern scale-150"></div>
        
        {/* Floating Particles */}
        {particles.map((p, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: p.y0 }}
            animate={{ 
              opacity: [0, 0.5, 0], 
              y: [p.y0, p.y0 - 500],
              x: [p.x0, p.x0 + 50]
            }}
            transition={{ 
              duration: p.duration, 
              repeat: Infinity, 
              ease: "linear" 
            }}
            className="absolute w-1 h-1 bg-amber-200 rounded-full"
          />
        ))}
      </div>

      <AnimatePresence mode="wait">
        {mode === 'selection' ? (
          <motion.div
            key="selection"
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -30, scale: 0.9 }}
            className="max-w-lg w-full bg-white/[0.03] backdrop-blur-2xl p-6 sm:p-10 rounded-3xl sm:rounded-[3rem] shadow-[0_0_100px_rgba(0,0,0,0.5)] border border-white/10 text-center relative z-10 overflow-hidden max-h-[92vh] overflow-y-auto"
          >
            {/* Decorative Arch */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-24 sm:h-32 opacity-10 pointer-events-none">
              <svg viewBox="0 0 400 200" className="w-full h-full fill-amber-500">
                <path d="M0,200 L0,100 C0,44.77 89.54,0 200,0 C310.46,0 400,44.77 400,100 L400,200 Z" />
              </svg>
            </div>

            <div className="mb-6 sm:mb-8 relative">
              <motion.div 
                animate={{ rotate: [0, 5, -5, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                className="w-16 h-16 sm:w-20 sm:h-20 mx-auto bg-gradient-to-br from-amber-500/20 to-emerald-500/20 rounded-full flex items-center justify-center mb-4 sm:mb-6 border border-amber-500/30 shadow-[0_0_30px_rgba(245,158,11,0.2)]"
              >
                <Lock className="w-7 h-7 sm:w-9 sm:h-9 text-amber-400" />
              </motion.div>
              <h1 className="text-3xl sm:text-4xl font-bold mb-2 sm:mb-3 text-amber-50 font-kufi tracking-wide">بوابة المداد</h1>
              <p className="text-amber-200/75 text-sm sm:text-base leading-relaxed font-arabic max-w-sm mx-auto">
                مرحباً بك في رحاب القرآن. للبدء، افتح قلبك بالذكر والحمد:
              </p>
            </div>

            <div className="space-y-4">
              <button
                onClick={handleEnterPhraseMode}
                className="w-full group relative overflow-hidden flex items-center justify-center gap-3 bg-gradient-to-r from-amber-600 to-amber-500 text-white py-3.5 sm:py-4 px-6 rounded-2xl font-bold text-base sm:text-lg transition-all duration-500 shadow-[0_10px_40px_rgba(217,119,6,0.3)] hover:shadow-[0_15px_50px_rgba(217,119,6,0.5)] hover:-translate-y-0.5 font-arabic"
              >
                <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 skew-x-12"></div>
                <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-amber-100 animate-pulse" />
                الدخول بالحمد والصلاة على النبي (مجاني)
              </button>

              <div className="flex items-center gap-4 py-1">
                <div className="flex-1 h-px bg-white/10"></div>
                <span className="text-xs font-bold text-amber-500/50 uppercase tracking-widest font-sans">أو المساهمة</span>
                <div className="flex-1 h-px bg-white/10"></div>
              </div>

              <button
                onClick={handleGooglePay}
                className="w-full flex items-center justify-center gap-3 bg-white/[0.05] hover:bg-white/[0.1] text-white/90 py-3.5 sm:py-4 px-6 rounded-2xl font-bold text-base sm:text-lg transition-all duration-300 border border-white/10 hover:border-white/30 font-arabic group"
              >
                <CreditCard className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 group-hover:scale-110 transition-transform" />
                دعم التطبيق (1 درهم)
              </button>
              {payNotice && (
                <p className="text-xs text-amber-200/85 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5 leading-relaxed">
                  {payNotice}
                </p>
              )}

              {showSkip && (
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={handleUnlock}
                  className="mt-4 text-amber-400/70 hover:text-amber-300 text-sm font-bold transition-colors flex items-center gap-2 mx-auto"
                >
                  تخطي البداية والدخول مباشرة
                  <ChevronLeft size={16} />
                </motion.button>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="prayer"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-4xl w-full bg-white/[0.02] backdrop-blur-3xl p-6 sm:p-10 rounded-3xl sm:rounded-[3rem] shadow-2xl border border-white/10 text-center relative z-10 max-h-[92vh] overflow-y-auto"
          >
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 sm:mb-8"
            >
              <div className="inline-block p-2.5 sm:p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 mb-4">
                <Unlock className="w-7 h-7 text-amber-400" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-amber-200 font-kufi mb-2">
                الحمد والصلاة على النبي لفتح البوابة
              </h2>
              <p className="text-amber-200/55 font-arabic text-sm sm:text-base">
                المس الكلمات بقلبك ولسانك لتفتح آفاق المداد
              </p>
              <p className="mt-2 text-xs text-amber-300/60 font-arabic">
                الخط: {activeFont.label}
              </p>
            </motion.div>
            
            <div className={`space-y-4 sm:space-y-8 py-3 ${activeFont.className} ${activeFont.textSizeClass}`} dir="rtl">
              {/* First Line */}
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-4 sm:gap-x-6 sm:gap-y-6">
                {phraseLine1.map((word, i) => {
                  const id = `p1_${i}`;
                  const isClicked = clickedWords.has(id);
                  return (
                    <motion.button
                      key={id}
                      whileHover={{ scale: isClicked ? 1 : 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => handleWordClick(id)}
                      className={`transition-all duration-1000 relative px-1 ${
                        isClicked 
                          ? 'text-amber-300 drop-shadow-[0_0_30px_rgba(245,158,11,0.8)] scale-105 font-bold' 
                          : 'text-white/25 hover:text-white/55 cursor-pointer'
                      }`}
                    >
                      {word}
                      {isClicked && (
                        <motion.div
                          layoutId={`sparkle-${id}`}
                          className="absolute -top-4 -right-4 text-amber-400 pointer-events-none"
                          initial={{ scale: 0, rotate: -45 }}
                          animate={{ scale: 1, rotate: 0 }}
                        >
                          <Sparkles className="w-6 h-6 opacity-45" />
                        </motion.div>
                      )}
                    </motion.button>
                  );
                })}
              </div>
              
              {/* Second Line */}
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-4 sm:gap-x-6 sm:gap-y-6">
                {phraseLine2.map((word, i) => {
                  const id = `p2_${i}`;
                  const isClicked = clickedWords.has(id);
                  return (
                    <motion.button
                      key={id}
                      whileHover={{ scale: isClicked ? 1 : 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => handleWordClick(id)}
                      className={`transition-all duration-1000 relative px-1 ${
                        isClicked 
                          ? 'text-amber-300 drop-shadow-[0_0_30px_rgba(245,158,11,0.8)] scale-105 font-bold' 
                          : 'text-white/25 hover:text-white/55 cursor-pointer'
                      }`}
                    >
                      {word}
                      {isClicked && (
                        <motion.div
                          layoutId={`sparkle-${id}`}
                          className="absolute -top-4 -right-4 text-amber-400 pointer-events-none"
                          initial={{ scale: 0, rotate: -45 }}
                          animate={{ scale: 1, rotate: 0 }}
                        >
                          <Sparkles className="w-6 h-6 opacity-45" />
                        </motion.div>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 sm:mt-12 max-w-xl mx-auto">
              <div className="relative h-2.5 bg-white/5 rounded-full overflow-hidden border border-white/5">
                <motion.div 
                  className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600 bg-[length:200%_100%] animate-shimmer"
                  initial={{ width: 0 }}
                  animate={{ width: `${(clickedWords.size / allWords.length) * 100}%` }}
                  transition={{ duration: 0.8, ease: "circOut" }}
                />
              </div>
              <div className="flex justify-between mt-3 text-amber-400/60 text-xs font-bold tracking-widest uppercase">
                <span>اكتمال الذكر</span>
                <span>{Math.round((clickedWords.size / allWords.length) * 100)}%</span>
              </div>
            </div>

            <button 
              onClick={() => {
                setClickedWords(new Set());
                setMode('selection');
              }}
              className="mt-6 sm:mt-10 text-white/50 hover:text-white/80 transition-colors text-sm font-arabic flex items-center gap-2 mx-auto"
            >
              <ChevronLeft size={16} className="rotate-180" />
              العودة للخيارات
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
