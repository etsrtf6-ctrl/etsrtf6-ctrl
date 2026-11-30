import { useState, useEffect } from 'react';
import { Coordinates, CalculationMethod, PrayerTimes, SunnahTimes } from 'adhan';
import { format, formatDistanceToNow } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Clock, MapPin, ChevronDown, ChevronUp, Globe, Share2, Copy } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReadAloud } from './ReadAloud';
import { safeShare } from '../lib/utils';

const PRAYER_NAMES_AR: Record<string, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  imsak: 'الإمساك',
  midnight: 'منتصف الليل',
  lastthird: 'الثلث الأخير',
};

const MAJOR_CITIES = [
  { name: 'مكة المكرمة', country: 'السعودية', lat: 21.4225, lng: 39.8262 },
  { name: 'المدينة المنورة', country: 'السعودية', lat: 24.4672, lng: 39.6068 },
  { name: 'القاهرة', country: 'مصر', lat: 30.0444, lng: 31.2357 },
  { name: 'الدار البيضاء', country: 'المغرب', lat: 33.5731, lng: -7.5898 },
  { name: 'الجزائر', country: 'الجزائر', lat: 36.7538, lng: 3.0588 },
  { name: 'تونس', country: 'تونس', lat: 36.8065, lng: 10.1815 },
  { name: 'دبي', country: 'الإمارات', lat: 25.2048, lng: 55.2708 },
  { name: 'إسطنبول', country: 'تركيا', lat: 41.0082, lng: 28.9784 },
  { name: 'عمان', country: 'الأردن', lat: 31.9454, lng: 35.9284 },
  { name: 'بيروت', country: 'لبنان', lat: 33.8938, lng: 35.5018 },
  { name: 'بغداد', country: 'العراق', lat: 33.3152, lng: 44.3661 },
  { name: 'الكويت', country: 'الكويت', lat: 29.3759, lng: 47.9774 },
  { name: 'الدوحة', country: 'قطر', lat: 25.2854, lng: 51.5310 },
  { name: 'مسقط', country: 'عمان', lat: 23.5859, lng: 58.4059 },
  { name: 'المنامة', country: 'البحرين', lat: 26.2285, lng: 50.5860 },
  { name: 'القدس', country: 'فلسطين', lat: 31.7683, lng: 35.2137 },
];

export const PrayerTimesCard = () => {
  const [coords, setCoords] = useState<{ lat: number; lng: number; name?: string } | null>({ lat: 33.5731, lng: -7.5898, name: 'الدار البيضاء' });
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimes | null>(null);
  const [sunnahTimes, setSunnahTimes] = useState<SunnahTimes | null>(null);
  const [nextPrayer, setNextPrayer] = useState<{ name: string; time: Date } | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detectLocation = () => {
    setError(null);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setCoords({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            name: 'موقعي الحالي'
          });
          setShowCityMenu(false);
        },
        (err) => {
          console.warn('Geolocation error:', err);
          setError('يرجى تفعيل الموقع للحصول على مواقيت الصلاة الدقيقة. تم الضبط التلقائي على الدار البيضاء.');
          setCoords({ lat: 33.5731, lng: -7.5898, name: 'الدار البيضاء' });
        }
      );
    } else {
      setError('المتصفح لا يدعم تحديد الموقع. تم الضبط التلقائي على الدار البيضاء.');
      setCoords({ lat: 33.5731, lng: -7.5898, name: 'الدار البيضاء' });
    }
  };

  useEffect(() => {
    detectLocation();
  }, []);

  useEffect(() => {
    if (!coords) return;

    const coordinates = new Coordinates(coords.lat, coords.lng);
    const params = CalculationMethod.MuslimWorldLeague();

    const updatePrayerState = () => {
      const now = new Date();
      const ptCurrent = new PrayerTimes(coordinates, now, params);
      const stCurrent = new SunnahTimes(ptCurrent);
      setPrayerTimes(ptCurrent);
      setSunnahTimes(stCurrent);

      const next = ptCurrent.nextPrayer();
      if (next !== 'none') {
        setNextPrayer({
          name: next,
          time: ptCurrent.timeForPrayer(next)!,
        });
      } else {
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const ptTomorrow = new PrayerTimes(coordinates, tomorrow, params);
        setNextPrayer({
          name: 'fajr',
          time: ptTomorrow.fajr,
        });
      }
    };

    updatePrayerState();
    const interval = setInterval(updatePrayerState, 60000);

    return () => clearInterval(interval);
  }, [coords]);

  if (!prayerTimes || !nextPrayer) return null;

  const prayers = [
    { id: 'fajr', time: prayerTimes.fajr },
    { id: 'sunrise', time: prayerTimes.sunrise },
    { id: 'dhuhr', time: prayerTimes.dhuhr },
    { id: 'asr', time: prayerTimes.asr },
    { id: 'maghrib', time: prayerTimes.maghrib },
    { id: 'isha', time: prayerTimes.isha },
  ];

  return (
    <div className="w-full max-w-xl mx-auto mb-2 relative">
      <motion.div 
        layout
        className="bg-white/90 dark:bg-[#1c1917]/90 backdrop-blur-xl rounded-2xl shadow-sm border border-amber-200/60 dark:border-amber-800/40 overflow-hidden"
      >
        <div className="flex items-stretch">
          <div 
            className="flex-1 min-w-0 p-2.5 sm:p-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-amber-50/70 dark:hover:bg-amber-900/20 transition-colors"
            onClick={() => {
              const newExpanded = !isExpanded;
              setIsExpanded(newExpanded);
              if (newExpanded) {
                window.dispatchEvent(new CustomEvent('log_spiritual_event', {
                  detail: {
                    content: `اطلعت على مواقيت الصلاة لمدينة ${coords?.name || 'موقعي الحالي'}`,
                    icon: '🕌',
                    type: 'prayer'
                  }
                }));
              }
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="bg-amber-100/80 dark:bg-amber-900/50 p-1.5 rounded-lg text-amber-700 dark:text-amber-300 shrink-0">
                <Clock size={16} />
              </div>
              <div className="text-right min-w-0">
                <p className="text-[11px] sm:text-xs text-amber-800 dark:text-amber-400 font-bold truncate">
                  الصلاة القادمة: {PRAYER_NAMES_AR[nextPrayer.name]}
                  <span className="mr-1 font-medium opacity-75">· {coords?.name}</span>
                </p>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-amber-950 dark:text-amber-100">
                  <span className="text-sm sm:text-base font-bold font-mono tabular-nums whitespace-nowrap" dir="ltr">
                    {format(nextPrayer.time, 'hh:mm')} {format(nextPrayer.time, 'a') === 'AM' ? 'ص' : 'م'}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-medium text-amber-700/80 dark:text-amber-300/75 whitespace-nowrap">
                    (بعد {formatDistanceToNow(nextPrayer.time, { locale: ar })})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              <ReadAloud 
                text={`الصلاة القادمة هي صلاة ${PRAYER_NAMES_AR[nextPrayer.name]} في تمام الساعة ${format(nextPrayer.time, 'hh:mm a')}`} 
                iconSize={14}
                buttonClassName="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg transition-colors"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`الصلاة القادمة هي صلاة ${PRAYER_NAMES_AR[nextPrayer.name]} في تمام الساعة ${format(nextPrayer.time, 'hh:mm a')} بتوقيت ${coords?.name || 'موقعي الحالي'}`);
                }}
                className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg transition-colors hidden sm:inline-flex"
                title="نسخ"
              >
                <Copy size={14} />
              </button>
              {navigator.share && (
                <button
                  onClick={() => {
                    safeShare({
                      title: 'مواقيت الصلاة',
                      text: `الصلاة القادمة هي صلاة ${PRAYER_NAMES_AR[nextPrayer.name]} في تمام الساعة ${format(nextPrayer.time, 'hh:mm a')} بتوقيت ${coords?.name || 'موقعي الحالي'}`,
                    });
                  }}
                  className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg transition-colors hidden sm:inline-flex"
                  title="مشاركة"
                >
                  <Share2 size={14} />
                </button>
              )}
              {error && <MapPin size={14} className="text-red-500" />}
              <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg transition-colors"
                aria-label={isExpanded ? 'إخفاء المواقيت' : 'عرض جميع المواقيت'}
              >
                {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
          </div>
          
          <button 
            onClick={() => setShowCityMenu(!showCityMenu)}
            className="px-2.5 sm:px-3 border-r border-amber-100 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors flex items-center justify-center shrink-0"
            title="اختيار المدينة"
          >
            <Globe size={16} />
          </button>
        </div>

        <AnimatePresence>
          {showCityMenu && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-amber-50 dark:bg-amber-900/10 border-t border-amber-100 dark:border-amber-900 overflow-hidden"
            >
              <div className="p-4 max-h-60 overflow-y-auto grid grid-cols-2 gap-2">
                <button 
                  onClick={detectLocation}
                  className="col-span-2 p-3 rounded-xl bg-amber-700 text-white font-bold flex items-center justify-center gap-2 mb-2"
                >
                  <MapPin size={16} /> تحديد تلقائي للموقع
                </button>
                {MAJOR_CITIES.map((city) => (
                  <button 
                    key={city.name}
                    onClick={() => {
                      setCoords({ lat: city.lat, lng: city.lng, name: city.name });
                      setShowCityMenu(false);
                    }}
                    className={`p-2 rounded-xl text-sm text-right border transition-all ${coords?.name === city.name ? 'border-amber-600 bg-amber-100 dark:bg-amber-900/40 font-bold' : 'border-amber-200 dark:border-amber-800 hover:bg-amber-100'}`}
                  >
                    <div className="text-amber-900 dark:text-amber-100">{city.name}</div>
                    <div className="text-[10px] opacity-80">{city.country}</div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isExpanded && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-t border-amber-100 dark:border-amber-900"
            >
              <div className="grid grid-cols-3 gap-2 p-4">
                {prayers.map((p) => (
                  <div 
                    key={p.id} 
                    className={`p-3 rounded-2xl text-center transition-all ${nextPrayer.name === p.id ? 'bg-amber-700 text-white shadow-lg scale-105' : 'bg-amber-50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100'}`}
                  >
                    <p className="text-xs opacity-70 mb-1">{PRAYER_NAMES_AR[p.id]}</p>
                    <p className="font-bold flex items-center justify-center gap-1" dir="ltr">
                      <span>{format(p.time, 'hh:mm')}</span>
                      <span className="text-[10px]">{format(p.time, 'a') === 'AM' ? 'ص' : 'م'}</span>
                    </p>
                  </div>
                ))}
              </div>
              {sunnahTimes && (
                <div className="px-4 pb-4 flex justify-between text-[10px] text-amber-800 dark:text-amber-500 font-bold opacity-80">
                  <span className="flex items-center gap-1">
                    {PRAYER_NAMES_AR.lastthird}: <span dir="ltr">{format(sunnahTimes.lastThirdOfTheNight, 'hh:mm')} {format(sunnahTimes.lastThirdOfTheNight, 'a') === 'AM' ? 'ص' : 'م'}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    {PRAYER_NAMES_AR.midnight}: <span dir="ltr">{format(sunnahTimes.middleOfTheNight, 'hh:mm')} {format(sunnahTimes.middleOfTheNight, 'a') === 'AM' ? 'ص' : 'م'}</span>
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
