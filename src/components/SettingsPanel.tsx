import React from 'react';
import { motion } from 'motion/react';
import { X, Settings2, RotateCcw, RefreshCw, Activity } from 'lucide-react';
import { AI_PROVIDERS, AIProviderKey, VOICES, getDynamicModelsList, OpenCodeServerStatus } from '../services/aiService';
import { TRANSLATIONS, QIRAAT } from '../constants';
import { RecitationSettings } from '../types';
import { OpenCodeAuthCard } from './OpenCodeAuthCard';

interface SettingsPanelProps {
  show: boolean;
  onClose: () => void;
  provider: AIProviderKey;
  onProviderChange: (provider: AIProviderKey) => void;
  apiKeyInput: string;
  onApiKeyChange: (key: string) => void;
  selectedTranslation: string;
  onTranslationChange: (id: string) => void;
  selectedQiraat: string;
  onQiraatChange: (id: string) => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  fontFamily: string;
  onFontFamilyChange: (family: string) => void;
  selectedVoice: string;
  onVoiceChange: (voice: string) => void;
  ttsModel: string;
  onTtsModelChange: (model: string) => void;
  aiRecitationSettings: RecitationSettings;
  onAiRecitationSettingsChange: (settings: RecitationSettings) => void;
  humanRecitationSettings: RecitationSettings;
  onHumanRecitationSettingsChange: (settings: RecitationSettings) => void;
  onResetApp: () => void;
  onRefreshModels: () => Promise<void>;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  show,
  onClose,
  provider,
  onProviderChange,
  apiKeyInput,
  onApiKeyChange,
  selectedTranslation,
  onTranslationChange,
  selectedQiraat,
  onQiraatChange,
  fontSize,
  onFontSizeChange,
  fontFamily,
  onFontFamilyChange,
  selectedVoice,
  onVoiceChange,
  ttsModel,
  onTtsModelChange,
  aiRecitationSettings,
  onAiRecitationSettingsChange,
  humanRecitationSettings,
  onHumanRecitationSettingsChange,
  onResetApp,
  onRefreshModels
}) => {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [geminiModels, setGeminiModels] = React.useState<string[]>(() => {
    return getDynamicModelsList('gemini');
  });

  React.useEffect(() => {
    const handleUpdate = () => {
      setGeminiModels(getDynamicModelsList('gemini'));
    };
    window.addEventListener('models_updated', handleUpdate);
    return () => {
      window.removeEventListener('models_updated', handleUpdate);
    };
  }, []);

  const ttsModels = React.useMemo(() => {
    const filtered = geminiModels.filter(m =>
      m.includes('-tts') &&
      !m.includes('image') &&
      !m.includes('embedding')
    );
    const defaults = [
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-tts-preview',
      'gemini-2.5-flash-preview-tts',
      'gemini-2.5-pro-preview-tts',
    ];
    return Array.from(new Set([...defaults, ...filtered]));
  }, [geminiModels]);

  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [refreshMessage, setRefreshMessage] = React.useState<{ text: string; type: 'success' | 'error' | 'loading' } | null>(null);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshMessage({ text: 'جاري تحديث نماذج الذكاء الاصطناعي من السحاب...', type: 'loading' });
    try {
      await onRefreshModels();
      setRefreshMessage({ text: 'تم تحديث النماذج بنجاح من السحاب!', type: 'success' });
      setTimeout(() => setRefreshMessage(null), 4000);
    } catch (e: any) {
      console.error(e);
      setRefreshMessage({ text: `فشل تحديث النماذج: ${e.message || e || 'خطأ غير معروف'}`, type: 'error' });
      setTimeout(() => setRefreshMessage(null), 5000);
    } finally {
      setIsRefreshing(false);
    }
  };

  const filteredVoices = React.useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return VOICES;
    return VOICES.filter(v => 
      v.name.toLowerCase().includes(term) || 
      v.desc.toLowerCase().includes(term)
    );
  }, [searchTerm]);

  const [ocPing, setOcPing] = React.useState<{
    checking: boolean;
    connected: boolean;
    latencyMs: number | null;
    mode?: OpenCodeServerStatus['mode'];
    isTermux?: boolean;
    isUbuntu?: boolean;
    serverUrl?: string;
    checkedAt?: number;
  }>({
    checking: true,
    connected: false,
    latencyMs: null,
  });

  const checkOpenCodeLatency = React.useCallback(async () => {
    setOcPing((prev) => ({ ...prev, checking: true }));
    const t0 = performance.now();
    try {
      const res = await fetch('/api/opencode/server/status', {
        cache: 'no-store',
        signal: AbortSignal.timeout(4500),
      });
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      const raw = await res.text().catch(() => '');
      const data = raw && !/^\s*</.test(raw) ? (JSON.parse(raw) as OpenCodeServerStatus) : null;
      if (res.ok && data?.connected) {
        setOcPing({
          checking: false,
          connected: true,
          latencyMs: elapsed,
          mode: data.mode,
          isTermux: Boolean(data.environment?.isTermux),
          isUbuntu: Boolean(data.environment?.isUbuntu),
          serverUrl: data.serverUrl,
          checkedAt: Date.now(),
        });
      } else {
        setOcPing({
          checking: false,
          connected: false,
          latencyMs: res.ok ? elapsed : null,
          checkedAt: Date.now(),
        });
      }
    } catch {
      setOcPing({
        checking: false,
        connected: false,
        latencyMs: null,
        checkedAt: Date.now(),
      });
    }
  }, []);

  React.useEffect(() => {
    if (!show) return;
    checkOpenCodeLatency();
    const timer = window.setInterval(checkOpenCodeLatency, 8000);
    return () => window.clearInterval(timer);
  }, [show, checkOpenCodeLatency]);

  if (!show) return null;

  return (
    <motion.div 
      initial={{ height: 0, opacity: 0, y: -12 }} 
      animate={{ height: 'auto', opacity: 1, y: 0 }} 
      exit={{ height: 0, opacity: 0, y: -12 }}
      transition={{ duration: 0.25, ease: "easeInOut" }}
      className="mb-6 p-4 sm:p-6 bg-white/90 dark:bg-[#1c1917]/95 backdrop-blur-xl rounded-2xl border border-amber-200/70 dark:border-amber-800/50 shadow-xl overflow-hidden relative"
    >
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300 dark:from-amber-700 dark:via-amber-500 dark:to-amber-700"></div>
      
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
        <div className="flex flex-col gap-1 text-right">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 bg-amber-100 dark:bg-amber-900/50 rounded-xl text-amber-700 dark:text-amber-400">
              <Settings2 size={20} />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-amber-950 dark:text-amber-50 font-kufi">إعدادات التطبيق</h3>
          </div>
          {refreshMessage && (
            <div className={`mt-1.5 text-xs font-sans px-3 py-1.5 rounded-xl border transition-all ${
              refreshMessage.type === 'loading' ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900/40' :
              refreshMessage.type === 'success' ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/30 dark:text-green-300 dark:border-green-900/40' :
              'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900/40'
            }`}>
              {refreshMessage.text}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* OpenCode Local Server Status & Latency Indicator */}
          <div
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs transition-colors ${
              ocPing.connected
                ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-100'
                : 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200/80 dark:border-rose-800/60 text-rose-900 dark:text-rose-100'
            }`}
            title={ocPing.serverUrl ? `خادم OpenCode: ${ocPing.serverUrl}` : 'حالة خادم OpenCode'}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                ocPing.checking && ocPing.latencyMs === null
                  ? 'bg-amber-500 animate-pulse'
                  : ocPing.connected
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-rose-500'
              }`}
            />
            <div className="flex items-center gap-1.5 font-bold">
              <Activity size={13} className={ocPing.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} />
              <span>OpenCode:</span>
              <span>{ocPing.checking && ocPing.latencyMs === null ? 'جاري الفحص...' : ocPing.connected ? 'متصل' : 'غير متصل'}</span>
            </div>
            {ocPing.connected && ocPing.latencyMs !== null && (
              <span
                dir="ltr"
                className="font-mono tabular-nums text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-black/30 border border-emerald-200/70 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200"
              >
                {ocPing.latencyMs} ms
              </span>
            )}
            {ocPing.connected && ocPing.mode && (
              <span className="hidden sm:inline text-[10px] font-medium opacity-80">
                ({ocPing.isTermux ? 'Termux' : ocPing.mode === 'embedded-runtime' ? 'مدمج' : 'محلي'})
              </span>
            )}
            <button
              type="button"
              onClick={checkOpenCodeLatency}
              disabled={ocPing.checking}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
              title="فحص زمن الاستجابة الآن"
            >
              <RefreshCw size={12} className={ocPing.checking ? 'animate-spin' : ''} />
            </button>
          </div>

          <button onClick={onClose} className="p-2 bg-amber-50 hover:bg-amber-100 dark:bg-white/5 dark:hover:bg-white/10 rounded-xl text-amber-700 dark:text-amber-300 transition-all active:scale-95">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-w-5xl mx-auto">
        <div className="space-y-4 bg-amber-50/60 dark:bg-[#141210] p-4 rounded-2xl border border-amber-200/50 dark:border-amber-800/30">
          <h4 className="text-base font-bold text-amber-900 dark:text-amber-100 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className="w-1 h-5 bg-amber-500 rounded-full"></span>
              إعدادات الذكاء الاصطناعي
            </span>
            <button 
              onClick={handleRefresh} 
              disabled={isRefreshing}
              className={`p-2 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 rounded-xl transition-all ${isRefreshing ? 'animate-spin opacity-50' : 'active:scale-95'}`} 
              title="تحديث النماذج"
            >
              <RefreshCw size={15} />
            </button>
          </h4>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">مزود الذكاء الاصطناعي</label>
              <select 
                value={provider} 
                onChange={(e) => onProviderChange(e.target.value as AIProviderKey)} 
                className="p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 text-sm transition-all shadow-sm"
              >
                {Object.entries(AI_PROVIDERS)
                  .filter(([key]) => key !== 'pollinations')
                  .map(([key, p]) => (
                  <option key={key} value={key}>
                    {p.name} {p.isFree ? '(مجاني)' : ''}
                  </option>
                ))}
              </select>
            </div>
            
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">نموذج الصوت (TTS)</label>
              <select 
                value={ttsModel} 
                onChange={(e) => onTtsModelChange(e.target.value)} 
                className="p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 text-sm transition-all shadow-sm"
              >
                {ttsModels.map(m => (
                  <option key={m} value={m}>
                    {m === 'gemini-3.8-flash-lite-tts' ? 'Gemini 3.8 Flash Lite TTS' :
                     m === 'gemini-3.8-flash-tts' ? 'Gemini 3.8 Flash TTS' :
                     m === 'gemini-3.1-flash-tts-preview' ? 'Gemini 3.1 Flash TTS Preview' :
                     m === 'gemini-2.5-flash-preview-tts' ? 'Gemini 2.5 Flash Preview TTS' :
                     m === 'gemini-2.5-pro-preview-tts' ? 'Gemini 2.5 Pro Preview TTS' : m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">سرعة AI: <span className="font-mono tabular-nums">{aiRecitationSettings.rate.toFixed(1)}x</span></label>
              <input type="range" min="0.5" max="2.0" step="0.1" value={aiRecitationSettings.rate} onChange={(e) => onAiRecitationSettingsChange({...aiRecitationSettings, rate: parseFloat(e.target.value)})} className="w-full accent-amber-600" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">نبرة AI: <span className="font-mono tabular-nums">{aiRecitationSettings.pitch.toFixed(1)}</span></label>
              <input type="range" min="0.5" max="2.0" step="0.1" value={aiRecitationSettings.pitch} onChange={(e) => onAiRecitationSettingsChange({...aiRecitationSettings, pitch: parseFloat(e.target.value)})} className="w-full accent-amber-600" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">سرعة التلاوة: <span className="font-mono tabular-nums">{humanRecitationSettings.rate.toFixed(1)}x</span></label>
              <input type="range" min="0.5" max="2.0" step="0.1" value={humanRecitationSettings.rate} onChange={(e) => onHumanRecitationSettingsChange({...humanRecitationSettings, rate: parseFloat(e.target.value)})} className="w-full accent-amber-600" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">نبرة التلاوة: <span className="font-mono tabular-nums">{humanRecitationSettings.pitch.toFixed(1)}</span></label>
              <input type="range" min="0.5" max="2.0" step="0.1" value={humanRecitationSettings.pitch} onChange={(e) => onHumanRecitationSettingsChange({...humanRecitationSettings, pitch: parseFloat(e.target.value)})} className="w-full accent-amber-600" />
            </div>
          </div>
          
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-amber-800 dark:text-amber-300 flex justify-between items-center">
              <span>صوت القارئ (الذكاء الاصطناعي)</span>
              {filteredVoices.length !== VOICES.length && (
                <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                  {filteredVoices.length} / {VOICES.length}
                </span>
              )}
            </label>
            <input 
              type="text"
              placeholder="ابحث عن قارئ أو نمط صوتي (مثال: عمر، الخاشع، نجد)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 transition-all placeholder:text-amber-900/40 dark:placeholder:text-amber-100/40"
            />
            <select 
              value={selectedVoice} 
              onChange={(e) => onVoiceChange(e.target.value)} 
              className="p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 text-sm transition-all shadow-sm"
            >
              {filteredVoices.length === 0 ? (
                <option value="" disabled>لا يوجد نتائج تطابق بحثك</option>
              ) : (
                filteredVoices.map(v => (
                  <option key={v.id} value={v.id} title={v.desc}>{v.name} ({v.desc})</option>
                ))
              )}
            </select>
          </div>
          
          {provider === 'opencode' ? (
            <OpenCodeAuthCard onAuthSuccess={() => { onRefreshModels().catch(() => {}); }} />
          ) : AI_PROVIDERS[provider]?.keyName ? (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">مفتاح API ({AI_PROVIDERS[provider]?.name || provider})</label>
              <input
                type="password"
                placeholder={provider === 'gemini' ? 'مفتاح Gemini (اختياري - يعمل مدمجاً عبر الخادم)' : `أدخل مفتاح ${AI_PROVIDERS[provider]?.name || ''}`}
                value={apiKeyInput}
                onChange={(e) => onApiKeyChange(e.target.value)}
                className="p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 outline-none transition-all bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 placeholder:text-amber-900/35 dark:placeholder:text-amber-100/35 text-xs font-mono"
                dir="ltr"
              />
              <p className="text-[11px] text-amber-700 dark:text-amber-300/80 flex items-center justify-between">
                <span>{apiKeyInput.trim() ? 'مفتاح مخصص مفعل' : 'يعمل بالمفتاح المدمج تلقائياً'}</span>
                {provider === 'gemini' && (
                  <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="underline font-bold">الحصول على مفتاح Gemini</a>
                )}
              </p>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-amber-100/50 dark:bg-amber-900/20 border border-amber-200/60 dark:border-amber-800/40 text-[11px] text-amber-800 dark:text-amber-200">
              هذا المزود مجاني ولا يتطلب إدخال مفتاح API.
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-amber-800 dark:text-amber-300">حجم الخط (<span className="font-mono tabular-nums">{fontSize}px</span>)</label>
            <input 
              type="range" 
              min="12" 
              max="32" 
              value={fontSize} 
              onChange={(e) => onFontSizeChange(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-amber-200 dark:bg-amber-800 rounded-lg appearance-none cursor-pointer accent-amber-600"
            />
          </div>
        </div>

        <div className="space-y-4 bg-amber-50/60 dark:bg-[#141210] p-4 rounded-2xl border border-amber-200/50 dark:border-amber-800/30 flex flex-col justify-between">
          <div className="space-y-4">
            <h4 className="text-base font-bold text-amber-900 dark:text-amber-100 flex items-center gap-2">
              <span className="w-1 h-5 bg-amber-500 rounded-full"></span>
              إعدادات العرض والقراءة
            </h4>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">ترجمة معاني القرآن</label>
              <select 
                value={selectedTranslation} 
                onChange={(e) => onTranslationChange(e.target.value)} 
                className="w-full p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 text-sm transition-all shadow-sm"
              >
                {TRANSLATIONS.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">القراءة</label>
              <select 
                value={selectedQiraat} 
                onChange={(e) => onQiraatChange(e.target.value)} 
                className="w-full p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 text-sm transition-all shadow-sm"
              >
                {QIRAAT.map(q => (
                  <option key={q.id} value={q.id}>{q.name}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-amber-800 dark:text-amber-300">نوع الخط</label>
              <select 
                value={fontFamily} 
                onChange={(e) => onFontFamilyChange(e.target.value)} 
                className="w-full p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 focus:border-amber-500 outline-none bg-white dark:bg-[#1c1917] text-amber-950 dark:text-amber-50 text-sm transition-all shadow-sm"
              >
                <option value="font-amiri">أميري (Amiri)</option>
                <option value="font-sans">افتراضي (Sans)</option>
                <option value="font-mono">نصي (Mono)</option>
              </select>
            </div>
          </div>

          <button 
            onClick={() => {
              onResetApp();
            }}
            className="w-full flex items-center justify-center gap-2 p-3 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-300 rounded-xl border border-red-200 dark:border-red-900/50 transition-all font-bold text-sm active:scale-95 mt-2"
          >
            <RotateCcw size={16} />
            إعادة تعيين التطبيق
          </button>
        </div>
      </div>
    </motion.div>
  );
};
