import { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Clock, Share2, Copy } from 'lucide-react';
import { motion } from 'motion/react';
import { ReadAloud } from './ReadAloud';
import { safeShare } from '../lib/utils';

export const HijriClock = () => {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hijriDate = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(time);

  const gregorianDate = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(time);

  const hours = time.getHours();
  const minutes = time.getMinutes();
  const seconds = time.getSeconds();
  const ampm = hours >= 12 ? 'م' : 'ص';
  const hours12 = hours % 12 || 12;

  const padZero = (num: number) => num.toString().padStart(2, '0');

  const timeString = `${padZero(hours12)}:${padZero(minutes)}:${padZero(seconds)}`;

  const fullDateTimeText = `الوقت الآن هو ${timeString} ${ampm}، والتاريخ الهجري هو ${hijriDate}، والتاريخ الميلادي هو ${gregorianDate}`;

  return (
    <motion.div 
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-xl mx-auto mb-2 bg-white/90 dark:bg-[#1c1917]/90 backdrop-blur-xl rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 border border-amber-200/60 dark:border-amber-800/40 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        {/* Time Section */}
        <div className="flex items-center justify-between sm:justify-start gap-2.5">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-100">
            <div className="p-1.5 rounded-lg bg-amber-100/80 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 shrink-0">
              <Clock size={16} />
            </div>
            <div className="flex items-baseline gap-1" dir="ltr">
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight">{timeString}</span>
              <span className="text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400">{ampm}</span>
            </div>
          </div>

          <div className="flex sm:hidden items-center gap-0.5 bg-amber-50/80 dark:bg-amber-900/20 px-1.5 py-0.5 rounded-xl border border-amber-200/50 dark:border-amber-800/30">
            <ReadAloud
              text={fullDateTimeText}
              iconSize={14}
              buttonClassName="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-800/50 rounded-lg transition-colors"
            />
            <button
              onClick={() => navigator.clipboard.writeText(fullDateTimeText)}
              className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-800/50 rounded-lg transition-colors"
              title="نسخ"
            >
              <Copy size={14} />
            </button>
            {navigator.share && (
              <button
                onClick={() => {
                  safeShare({
                    title: 'الوقت والتاريخ',
                    text: fullDateTimeText,
                  });
                }}
                className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-800/50 rounded-lg transition-colors"
                title="مشاركة"
              >
                <Share2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Date Section */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 border-t sm:border-t-0 pt-1.5 sm:pt-0 border-amber-100 dark:border-amber-900/40">
          <div className="flex flex-col sm:items-end text-right min-w-0">
            <div className="flex items-center gap-1.5 text-amber-950 dark:text-amber-100 font-bold text-xs sm:text-sm truncate">
              <CalendarIcon size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">{hijriDate}</span>
            </div>
            <div className="text-[11px] text-amber-700/85 dark:text-amber-300/75 font-medium truncate">
              الموافق: {gregorianDate} م
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-0.5 bg-amber-50/80 dark:bg-amber-900/20 px-1.5 py-0.5 rounded-xl border border-amber-200/50 dark:border-amber-800/30 shrink-0">
            <ReadAloud
              text={fullDateTimeText}
              iconSize={14}
              buttonClassName="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-800/50 rounded-lg transition-colors"
            />
            <button
              onClick={() => navigator.clipboard.writeText(fullDateTimeText)}
              className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-800/50 rounded-lg transition-colors"
              title="نسخ"
            >
              <Copy size={14} />
            </button>
            {navigator.share && (
              <button
                onClick={() => {
                  safeShare({
                    title: 'الوقت والتاريخ',
                    text: fullDateTimeText,
                  });
                }}
                className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-800/50 rounded-lg transition-colors"
                title="مشاركة"
              >
                <Share2 size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
