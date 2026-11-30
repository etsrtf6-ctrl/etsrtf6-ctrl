import { motion, AnimatePresence } from 'motion/react';
import { Play, Pause, Square, SkipBack, SkipForward, Download, Share2 } from 'lucide-react';
import { downloadAudio, shareAudio } from '../services/audioCacheService';

interface PlaybackControlsProps {
  isPlaying: boolean;
  activeAyah: { surah: number; ayah: number } | null;
  quranData: any[] | null;
  audioProgress: number;
  currentAudioData: Uint8Array | null;
  currentMimeType: string;
  togglePlayPause: () => void;
  stopRecitation: () => void;
  skipForward: () => void;
  skipBackward: () => void;
}

export const PlaybackControls = ({
  isPlaying,
  activeAyah,
  quranData,
  audioProgress,
  currentAudioData,
  currentMimeType,
  togglePlayPause,
  stopRecitation,
  skipForward,
  skipBackward,
}: PlaybackControlsProps) => {
  const audioExt = currentMimeType?.includes('mpeg') || currentMimeType?.includes('mp3') ? 'mp3' : 'wav';
  const surahName = quranData?.find(s => s.id === activeAyah?.surah)?.name || '';

  return (
    <AnimatePresence>
      {(isPlaying || activeAyah) && (
        <motion.div
          initial={{ y: 100 }}
          animate={{ y: 0 }}
          exit={{ y: 100 }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 w-full max-w-2xl px-3 sm:px-6 z-[100]"
        >
          <div className="bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-2xl p-3 sm:p-4 rounded-2xl sm:rounded-3xl shadow-[0_16px_40px_rgba(0,0,0,0.3)] border border-amber-200/40 dark:border-amber-900/30 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
            <div className="flex items-center justify-between gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2">
                <button
                  onClick={skipBackward}
                  aria-label="الآية السابقة"
                  className="w-9 h-9 flex items-center justify-center bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 rounded-full hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                >
                  <SkipBack size={16} />
                </button>
                <button
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center bg-amber-700 text-white rounded-full hover:bg-amber-800 transition-all shadow-md active:scale-95"
                >
                  {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
                </button>
                <button
                  onClick={skipForward}
                  aria-label="الآية التالية"
                  className="w-9 h-9 flex items-center justify-center bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 rounded-full hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                >
                  <SkipForward size={16} />
                </button>
                <button
                  onClick={stopRecitation}
                  aria-label="إيقاف التلاوة"
                  className="w-9 h-9 flex items-center justify-center bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full hover:bg-red-200 dark:hover:bg-red-900/50 transition-all"
                >
                  <Square size={15} fill="currentColor" />
                </button>
              </div>

              {/* Mobile-only compact utility buttons */}
              <div className="flex sm:hidden items-center gap-1.5 text-amber-600">
                <button
                  onClick={() => {
                    if (currentAudioData && activeAyah) {
                      downloadAudio(currentAudioData, `recitation_${activeAyah.surah}_${activeAyah.ayah}.${audioExt}`, currentMimeType);
                    }
                  }}
                  disabled={!currentAudioData}
                  className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-full hover:bg-amber-200 transition-all disabled:opacity-40"
                  title="تحميل التلاوة"
                >
                  <Download size={15} />
                </button>
                <button
                  onClick={() => {
                    if (currentAudioData && activeAyah) {
                      shareAudio(currentAudioData, `recitation_${activeAyah.surah}_${activeAyah.ayah}.${audioExt}`, currentMimeType);
                    }
                  }}
                  disabled={!currentAudioData}
                  className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-full hover:bg-amber-200 transition-all disabled:opacity-40"
                  title="مشاركة التلاوة"
                >
                  <Share2 size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex justify-between items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
                <span className="text-xs sm:text-sm shrink-0">الآية {activeAyah?.ayah === 0 ? 1 : activeAyah?.ayah}</span>
                <span className="text-sm sm:text-base truncate">{surahName}</span>
              </div>
              <div className="relative h-1.5 bg-amber-100 dark:bg-amber-900/50 rounded-full overflow-hidden">
                <motion.div
                  className="absolute top-0 left-0 h-full bg-amber-600 shadow-[0_0_10px_rgba(217,119,6,0.5)]"
                  style={{ width: `${audioProgress}%` }}
                />
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 text-amber-600 shrink-0">
              <button
                onClick={() => {
                  if (currentAudioData && activeAyah) {
                    downloadAudio(currentAudioData, `recitation_${activeAyah.surah}_${activeAyah.ayah}.${audioExt}`, currentMimeType);
                  }
                }}
                disabled={!currentAudioData}
                className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-full hover:bg-amber-200 transition-all disabled:opacity-40"
                title="تحميل التلاوة"
              >
                <Download size={16} />
              </button>
              <button
                onClick={() => {
                  if (currentAudioData && activeAyah) {
                    shareAudio(currentAudioData, `recitation_${activeAyah.surah}_${activeAyah.ayah}.${audioExt}`, currentMimeType);
                  }
                }}
                disabled={!currentAudioData}
                className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-full hover:bg-amber-200 transition-all disabled:opacity-40"
                title="مشاركة التلاوة"
              >
                <Share2 size={16} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
