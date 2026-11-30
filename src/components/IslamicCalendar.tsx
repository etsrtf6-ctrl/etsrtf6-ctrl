import { useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Star, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Occasion {
  day: number;
  month: number;
  name: string;
  description?: string;
  type: 'holiday' | 'event' | 'sunnah';
}

const ISLAMIC_OCCASIONS: Occasion[] = [
  { day: 1, month: 1, name: 'رأس السنة الهجرية', type: 'holiday' },
  { day: 10, month: 1, name: 'يوم عاشوراء', type: 'sunnah' },
  { day: 12, month: 3, name: 'المولد النبوي الشريف', type: 'event' },
  { day: 27, month: 7, name: 'الإسراء والمعراج', type: 'event' },
  { day: 15, month: 8, name: 'ليلة النصف من شعبان', type: 'event' },
  { day: 1, month: 9, name: 'أول أيام رمضان المبارك', type: 'holiday' },
  { day: 17, month: 9, name: 'غزوة بدر الكبرى', type: 'event' },
  { day: 27, month: 9, name: 'ليلة القدر (تحري)', type: 'event' },
  { day: 1, month: 10, name: 'عيد الفطر السعيد', type: 'holiday' },
  { day: 8, month: 12, name: 'يوم التروية', type: 'event' },
  { day: 9, month: 12, name: 'يوم عرفة', type: 'holiday' },
  { day: 10, month: 12, name: 'عيد الأضحى المبارك', type: 'holiday' },
  { day: 11, month: 12, name: 'أيام التشريق', type: 'event' },
  { day: 12, month: 12, name: 'أيام التشريق', type: 'event' },
  { day: 13, month: 12, name: 'أيام التشريق', type: 'event' },
];

export const IslamicCalendar = () => {
  const [currentDate] = useState(new Date());
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedOccasion, setSelectedOccasion] = useState<Occasion | null>(null);

  const getHijriInfo = (date: Date) => {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    }).formatToParts(date);
    
    const day = parseInt(parts.find(p => p.type === 'day')?.value || '0');
    const month = parseInt(parts.find(p => p.type === 'month')?.value || '0');
    const year = parseInt(parts.find(p => p.type === 'year')?.value || '0');
    
    const monthName = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      month: 'long'
    }).format(date);

    return { day, month, year, monthName };
  };

  const getOccasion = (hijriDay: number, hijriMonth: number) => {
    return ISLAMIC_OCCASIONS.find(o => o.day === hijriDay && o.month === hijriMonth);
  };

  const hijriToday = getHijriInfo(currentDate);
  const todayOccasion = getOccasion(hijriToday.day, hijriToday.month);

  const renderCalendarDays = () => {
    const days = [];
    const startOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
    const endOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0);
    
    // Get the day of the week for the first day of the month
    const startDay = startOfMonth.getDay();
    
    // Add empty slots for days before the start of the month
    for (let i = 0; i < startDay; i++) {
      days.push(<div key={`empty-${i}`} className="h-12 md:h-16" />);
    }

    for (let d = 1; d <= endOfMonth.getDate(); d++) {
      const date = new Date(viewDate.getFullYear(), viewDate.getMonth(), d);
      const hijri = getHijriInfo(date);
      const occasion = getOccasion(hijri.day, hijri.month);
      const isToday = date.toDateString() === currentDate.toDateString();

      days.push(
        <motion.div
          key={d}
          whileHover={{ scale: 1.03 }}
          onClick={() => occasion && setSelectedOccasion(occasion)}
          className={`relative h-14 sm:h-18 flex flex-col items-center justify-center rounded-xl border transition-all p-1 ${occasion ? 'cursor-pointer' : ''}
            ${isToday ? 'bg-amber-100 border-amber-400 dark:bg-amber-900/35 dark:border-amber-700 shadow-inner' : 'bg-white/60 border-amber-100 dark:bg-[#1c1917]/40 dark:border-amber-900/25'}
            ${occasion ? 'ring-2 ring-amber-500 ring-inset bg-amber-50/80 dark:bg-amber-900/25' : ''}
          `}
        >
          <span className="text-[9px] text-gray-500 dark:text-gray-400 absolute top-0.5 right-1 font-mono">{d}</span>
          <span className="text-base sm:text-lg font-bold text-amber-900 dark:text-amber-100">{hijri.day}</span>
          {occasion && (
            <div className="mt-0.5 w-full text-center">
              <span className={`text-[8px] font-bold px-1 py-0.5 rounded line-clamp-1 leading-tight
                ${occasion.type === 'holiday' ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' :
                  occasion.type === 'sunnah' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' :
                  'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'}
              `}>
                {occasion.name}
              </span>
            </div>
          )}
        </motion.div>
      );
    }

    return days;
  };

  const nextMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
  };

  const prevMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  };

  const resetToToday = () => {
    setViewDate(new Date());
    setSelectedOccasion(null);
  };

  const viewHijri = getHijriInfo(viewDate);
  const isCurrentMonth =
    viewDate.getFullYear() === currentDate.getFullYear() &&
    viewDate.getMonth() === currentDate.getMonth();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full max-w-2xl mx-auto bg-white/90 dark:bg-[#1c1917]/90 backdrop-blur-md rounded-3xl p-4 sm:p-6 border border-amber-200/80 dark:border-amber-900/50 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-100 dark:bg-amber-900/50 rounded-xl text-amber-700 dark:text-amber-300">
            <CalendarIcon size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-amber-900 dark:text-amber-100">اليومية الإسلامية</h2>
            <p className="text-xs sm:text-sm text-amber-700 dark:text-amber-400">{viewHijri.monthName} {viewHijri.year} هـ</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {!isCurrentMonth && (
            <button
              onClick={resetToToday}
              className="px-2.5 py-1 text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 rounded-lg hover:bg-amber-200 transition-colors"
            >
              اليوم
            </button>
          )}
          <button onClick={prevMonth} className="p-2 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-xl transition-colors" title="الشهر السابق">
            <ChevronRight size={18} />
          </button>
          <button onClick={nextMonth} className="p-2 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-xl transition-colors" title="الشهر التالي">
            <ChevronLeft size={18} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {(selectedOccasion || todayOccasion) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-5 p-3.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500 rounded-xl text-white shrink-0">
                <Star size={18} className="fill-white" />
              </div>
              <div>
                <p className="text-[11px] text-amber-700 dark:text-amber-400 font-bold">
                  {selectedOccasion ? 'المناسبة المختارة' : 'مناسبة اليوم'}
                </p>
                <h3 className="text-base font-bold text-amber-900 dark:text-amber-100">
                  {(selectedOccasion || todayOccasion)!.name}
                </h3>
                {(selectedOccasion || todayOccasion)?.description && (
                  <p className="text-xs text-amber-800/80 dark:text-amber-200/80 mt-0.5">
                    {(selectedOccasion || todayOccasion)!.description}
                  </p>
                )}
              </div>
            </div>
            {selectedOccasion && (
              <button
                onClick={() => setSelectedOccasion(null)}
                className="p-1.5 rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-800/50 text-amber-700 dark:text-amber-300"
                title="إغلاق"
              >
                <X size={16} />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-4">
        {['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'].map(day => (
          <div key={day} className="text-center text-[10px] sm:text-xs font-bold text-amber-700 dark:text-amber-400 py-1.5 truncate">
            {day}
          </div>
        ))}
        {renderCalendarDays()}
      </div>

      <div className="mt-6 space-y-3">
        <h3 className="text-base font-bold text-amber-900 dark:text-amber-100 flex items-center gap-2">
          <Star size={16} className="text-amber-500" />
          أهم المناسبات في {viewHijri.monthName}
        </h3>
        <div className="grid gap-2.5">
          {ISLAMIC_OCCASIONS.filter(o => o.month === viewHijri.month).map((o, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="p-3 bg-amber-50/70 dark:bg-amber-900/15 border border-amber-100 dark:border-amber-900/30 rounded-xl flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-2 h-2 rounded-full shrink-0 ${o.type === 'holiday' ? 'bg-red-500' : o.type === 'sunnah' ? 'bg-green-500' : 'bg-blue-500'}`} />
                <span className="font-bold text-sm text-amber-900 dark:text-amber-100 truncate">{o.name}</span>
              </div>
              <span className="text-xs font-mono bg-amber-100 dark:bg-amber-900/50 px-2.5 py-1 rounded-full text-amber-800 dark:text-amber-300 shrink-0">
                {o.day} {viewHijri.monthName}
              </span>
            </motion.div>
          ))}
          {ISLAMIC_OCCASIONS.filter(o => o.month === viewHijri.month).length === 0 && (
            <p className="text-center text-xs text-gray-500 dark:text-gray-400 py-3 italic">لا توجد مناسبات رئيسية في هذا الشهر</p>
          )}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-amber-100 dark:border-amber-900/30 flex flex-wrap justify-between items-center gap-2 text-[11px] text-amber-800/80 dark:text-amber-400/80">
        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-red-500" />
            <span>عطلة رسمية</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-500" />
            <span>سنة نبوية</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-blue-500" />
            <span>حدث تاريخي</span>
          </div>
        </div>
        <div className="font-medium">المصدر: تقويم أم القرى</div>
      </div>
    </motion.div>
  );
};
