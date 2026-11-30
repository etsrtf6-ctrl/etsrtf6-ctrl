import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { Compass, MapPin, AlertCircle, Navigation, Share2, RefreshCw } from 'lucide-react';
import { safeShare } from '../lib/utils';

export const QiblaSection = () => {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [qiblaAngle, setQiblaAngle] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [heading, setHeading] = useState<number>(0);
  const [needsCompassPermission, setNeedsCompassPermission] = useState(false);

  const KAABA_COORDS = { lat: 21.4225, lng: 39.8262 };

  const calculateQibla = (lat: number, lng: number) => {
    const φ1 = lat * Math.PI / 180;
    const λ1 = lng * Math.PI / 180;
    const φ2 = KAABA_COORDS.lat * Math.PI / 180;
    const λ2 = KAABA_COORDS.lng * Math.PI / 180;

    const y = Math.sin(λ2 - λ1);
    const x = Math.cos(φ1) * Math.tan(φ2) - Math.sin(φ1) * Math.cos(λ2 - λ1);
    let qibla = Math.atan2(y, x) * 180 / Math.PI;
    qibla = (qibla + 360) % 360;
    setQiblaAngle(qibla);
  };

  const requestLocation = useCallback(() => {
    setError(null);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setCoords({ lat: latitude, lng: longitude });
          calculateQibla(latitude, longitude);
          window.dispatchEvent(new CustomEvent('log_spiritual_event', {
            detail: {
              content: `حددت اتجاه القبلة من موقعك الحالي`,
              icon: '🧭',
              type: 'qibla'
            }
          }));
        },
        () => {
          setError("يرجى تفعيل صلاحيات الموقع الجغرافي لتحديد القبلة.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setError("متصفحك لا يدعم تحديد الموقع الجغرافي.");
    }
  }, []);

  useEffect(() => {
    requestLocation();

    if (typeof (DeviceOrientationEvent as any)?.requestPermission === 'function') {
      setNeedsCompassPermission(true);
    }

    const handleOrientation = (e: DeviceOrientationEvent) => {
      const webkitCompassHeading = (e as any).webkitCompassHeading;
      if (typeof webkitCompassHeading === 'number') {
        setHeading(webkitCompassHeading);
      } else if (typeof e.alpha === 'number') {
        setHeading(360 - e.alpha);
      }
    };

    window.addEventListener('deviceorientationabsolute' as any, handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientationabsolute' as any, handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [requestLocation]);

  const enableIOSCompass = async () => {
    try {
      const req = (DeviceOrientationEvent as any).requestPermission;
      if (typeof req === 'function') {
        const result = await req();
        if (result === 'granted') {
          setNeedsCompassPermission(false);
        }
      }
    } catch (e) {
      console.warn('Compass permission request failed:', e);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div className="text-right">
          <h2 className="text-2xl sm:text-4xl font-black text-amber-900 dark:text-amber-100">اتجاه القبلة</h2>
          <p className="text-xs sm:text-sm text-amber-800/80 dark:text-amber-300/75 mt-1">تحديد اتجاه القبلة بناءً على موقعك الحالي</p>
        </div>
        {navigator.share && coords && qiblaAngle !== null && (
          <button
            onClick={() => {
              safeShare({
                title: 'اتجاه القبلة',
                text: `موقعي الحالي: ${coords.lat.toFixed(4)}° N, ${coords.lng.toFixed(4)}° E\nزاوية القبلة: ${qiblaAngle.toFixed(1)}° من الشمال`
              });
            }}
            className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-colors shrink-0"
            title="مشاركة اتجاه القبلة"
          >
            <Share2 size={20} />
          </button>
        )}
      </div>

      <div className="bg-white/95 dark:bg-[#1c1917]/95 p-5 sm:p-8 rounded-3xl shadow-xl border border-amber-100 dark:border-amber-900/60 flex flex-col items-center space-y-6 relative overflow-hidden">
        {error ? (
          <div className="flex flex-col items-center text-center space-y-4 text-red-600 dark:text-red-400 p-6 bg-red-50 dark:bg-red-900/15 rounded-2xl border border-red-200/70 dark:border-red-900/40 w-full">
            <AlertCircle size={40} />
            <p className="text-base sm:text-lg font-bold">{error}</p>
            <button
              onClick={requestLocation}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-sm transition-colors shadow-sm"
            >
              <RefreshCw size={16} />
              إعادة المحاولة
            </button>
          </div>
        ) : !coords ? (
          <div className="flex flex-col items-center space-y-4 py-10">
            <div className="w-12 h-12 border-4 border-amber-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-base font-bold text-amber-800 dark:text-amber-200">جاري تحديد موقعك...</p>
          </div>
        ) : (
          <>
            {needsCompassPermission && (
              <button
                onClick={enableIOSCompass}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                تفعيل مستشعر البوصلة في الجهاز
              </button>
            )}

            <div className="relative w-60 h-60 sm:w-72 sm:h-72 my-2">
              <div className="absolute inset-0 border-8 border-amber-100 dark:border-amber-900/30 rounded-full shadow-inner"></div>

              <motion.div
                className="absolute inset-0 flex items-center justify-center"
                animate={{ rotate: -heading }}
                transition={{ type: 'spring', stiffness: 50 }}
              >
                <Compass size={210} className="text-amber-200 dark:text-amber-900/20" strokeWidth={0.6} />

                {qiblaAngle !== null && (
                  <motion.div
                    className="absolute inset-0 flex items-center justify-center"
                    style={{ rotate: qiblaAngle }}
                  >
                    <div className="relative h-full w-1 flex justify-center">
                      <div className="absolute top-0 w-8 h-8 bg-amber-600 rounded-full shadow-lg flex items-center justify-center -translate-y-4">
                        <Navigation size={16} className="text-white fill-current" />
                      </div>
                      <div className="w-1 h-1/2 bg-gradient-to-b from-amber-600 to-transparent"></div>
                    </div>
                  </motion.div>
                )}
              </motion.div>

              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-4 h-4 bg-amber-800 dark:bg-amber-200 rounded-full shadow-lg z-10 border-2 border-white dark:border-black"></div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
              <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-2xl border border-amber-100 dark:border-amber-800/50 text-center">
                <div className="text-xs text-amber-700 dark:text-amber-400 mb-1 flex items-center justify-center gap-1">
                  <MapPin size={12} /> موقعك الحالي
                </div>
                <div className="font-bold text-sm text-amber-900 dark:text-amber-100" dir="ltr">
                  {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
                </div>
              </div>
              <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-2xl border border-amber-100 dark:border-amber-800/50 text-center">
                <div className="text-xs text-amber-700 dark:text-amber-400 mb-1">زاوية القبلة</div>
                <div className="font-bold text-sm text-amber-900 dark:text-amber-100">
                  {qiblaAngle?.toFixed(1)}° من الشمال
                </div>
              </div>
            </div>

            <p className="text-center text-amber-800/75 dark:text-amber-300/70 text-xs italic">
              * دقة البوصلة تعتمد على حساسات جهازك. يُفضّل تحريك الجهاز على شكل (8) لمعايرة البوصلة.
            </p>
          </>
        )}
      </div>
    </div>
  );
};

