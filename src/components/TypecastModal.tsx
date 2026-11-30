import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ExternalLink, Play, Check } from 'lucide-react';

interface TypecastModalProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
}

export const TypecastModal: React.FC<TypecastModalProps> = ({ isOpen, onClose, text }) => {
  const [showText, setShowText] = useState(true);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyAndPlay = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => {
          setCopied(true);
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
          copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
        })
        .catch(console.error);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="typecast-modal" 
          className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4" 
          dir="rtl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-5xl h-[90vh] bg-white dark:bg-[#1c1917] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-amber-200/30 dark:border-amber-900/40"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-3 sm:p-4 border-b border-amber-200/30 dark:border-amber-900/30 bg-white dark:bg-[#1c1917] z-10">
              <div className="flex items-center gap-2">
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-amber-100/60 dark:hover:bg-amber-900/30 rounded-full transition-colors text-amber-800 dark:text-amber-300"
                  aria-label="إغلاق"
                >
                  <X size={20} />
                </button>
                <button
                  onClick={() => setShowText(!showText)}
                  className="px-3 py-1.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-lg text-xs sm:text-sm font-bold hover:bg-emerald-200 dark:hover:bg-emerald-900/50 transition-colors"
                >
                  {showText ? 'إخفاء النص' : 'إظهار النص'}
                </button>
              </div>
              
              <a
                href="https://typecast.ai/text-to-speech/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-amber-950 dark:text-amber-50 font-bold hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors sm:text-lg text-sm"
              >
                <span>مساحة عمل Typecast.ai</span>
                <ExternalLink size={16} className="text-emerald-600 dark:text-emerald-400" />
              </a>
            </div>

            {/* Text Display */}
            <AnimatePresence>
              {showText && (
                <motion.div
                  key="typecast-text"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-b border-amber-200/30 dark:border-amber-900/30 bg-white dark:bg-[#1c1917] z-10 overflow-hidden"
                >
                  <div className="p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <button 
                      onClick={handleCopyAndPlay}
                      className={`flex-shrink-0 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors shadow-sm ${
                        copied ? 'bg-emerald-700 text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {copied ? <Check size={16} /> : <Play size={16} className="fill-current" />}
                      <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
                    </button>
                    <div className="flex-1 p-2.5 bg-amber-50/40 dark:bg-[#292524] rounded-xl text-sm text-amber-950 dark:text-amber-100 max-h-24 overflow-y-auto border border-amber-200/40 dark:border-amber-900/50 font-vazir leading-relaxed">
                      {text}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Iframe */}
            <div className="flex-1 w-full bg-gray-50 dark:bg-gray-950 relative">
              <iframe
                src="https://typecast.ai/text-to-speech/"
                className="absolute inset-0 w-full h-full border-0"
                title="Typecast Workspace"
                sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
