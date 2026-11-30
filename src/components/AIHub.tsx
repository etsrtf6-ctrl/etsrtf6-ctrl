import React, { useState, useEffect, useRef, useImperativeHandle, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, Trash2, History, Sparkles, X, ChevronLeft, ChevronDown, MessageSquare, Book, Lightbulb, ShieldAlert, RotateCcw, Copy, Volume2, Trash, StopCircle, RefreshCw, Share2, AudioLines, Image as ImageIcon, Palette, MonitorPlay, Cpu, ArrowDown, Heart, Users, Zap, Leaf, Mic, Brain, BookOpen, Download, Square as SquareIcon, Loader2, Terminal, Settings2, MoreVertical, Globe, ExternalLink, Dna, Bookmark, Layers, Play } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  callAIWithFailover,
  AIProviderKey,
  AI_PROVIDERS,
  AIMessage,
  WebSource,
  generateRecitationStream,
  callAIStream,
  getDynamicModelsList,
  fetchAllProvidersModels,
  getSavedProviderModel,
  saveProviderModel,
  OpenCodeStreamPart,
  OpenCodeBackgroundTaskItem,
  getOpenCodeServerStatus,
  OpenCodeServerStatus,
  listOpenCodeTasks,
  startOpenCodeBackgroundTask,
  cancelOpenCodeTask,
  getSharedSpace,
} from '../services/aiService';
import { ReadAloud } from './ReadAloud';
import { ImageGenerator } from './ImageGenerator';
import { AlphaGenomePanel } from './AlphaGenomePanel';
import { OpenCodeAuthCard } from './OpenCodeAuthCard';
import { OpenCodeConsolePanel } from './OpenCodeConsolePanel';
import { OpenCodePermissionsBanner } from './OpenCodePermissionsBanner';
import { OpenCodeSharedSpacePanel } from './OpenCodeSharedSpacePanel';
import { RichMediaPreview } from './RichMediaPreview';
import {
  ChatAttachmentStrip,
  ChatFileUploadButton,
  MessageAttachmentChips,
  UploadingFileProgress,
  buildDefaultAttachmentPrompt,
  useChatFileUploads,
} from './ChatFileAttachments';
import type { ChatFileAttachment } from '../services/aiService';
import { safeLocalStorageSet, getSurahDisplayName, safeShare } from '../lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  type?: 'chat' | 'event';
  eventIconName?: 'book' | 'history' | 'sparkles';
  model?: string;
  thinking?: string;
  sources?: WebSource[];
  searchQueries?: string[];
  parts?: OpenCodeStreamPart[];
  sessionUrl?: string;
  agent?: string;
  attachments?: ChatFileAttachment[];
}

interface AIHubProps {
  isOpen: boolean;
  onClose: () => void;
  currentContext?: {
    surah?: string;
    ayah?: number;
    text?: string;
    tafsir?: string;
    tafsirRequest?: string;
    timestamp?: number;
  };
  provider: AIProviderKey;
  isFullScreen?: boolean;
  onAction?: (action: string, data?: any) => void;
  selectedVoice: string;
  viewMode?: string;
  lastSearchedText?: string;
  selectedReciter?: string;
  selectedQiraat?: string;
  selectedTafsir?: string;
  selectedTranslation?: string;
  initialInput?: string;
}

// Global cache for AIHub audio URLs to persist across unmounts
const globalAudioUrls: Record<string, string> = {};

export interface ChatInputRef {
  append: (text: string) => void;
  clear: () => void;
  get: () => string;
  set: (text: string) => void;
}

const SUGGESTIONS = [
  { icon: <Book size={16} />, text: "اشرح لي معنى سورة الفاتحة بشكل مبسط وميسر", category: "قرآن وتفسير" },
  { icon: <History size={16} />, text: "ما هي أسباب نزول سورة الكهف وما العبرة منها؟", category: "أسباب النزول" },
  { icon: <Sparkles size={16} />, text: "كيف أربط آيات الصبر في القرآن بالسنة النبوية؟", category: "الربط بالسنة" },
  { icon: <Lightbulb size={16} />, text: "ابتكر لي خطة ذكية ومبتكرة لحفظ القرآن ومراجعته", category: "حلول ذكية" },
  { icon: <ShieldAlert size={16} />, text: "كيف أتعامل مع ضغوط الحياة المعاصرة من منظور إسلامي؟", category: "حياة المسلم" },
  { icon: <Heart size={16} />, text: "كيف أصل للخشوع التام في الصلاة وتصفية الذهن؟", category: "تطوير روحي" },
  { icon: <Users size={16} />, text: "ما هي أسس بناء أسرة مسلمة سعيدة ومستقرة؟", category: "علاقات اجتماعية" },
  { icon: <Zap size={16} />, text: "اقترح لي روتيناً يومياً يجمع بين الإنتاجية والعبادة", category: "إنتاجية وحياة" },
  { icon: <MessageSquare size={16} />, text: "كيف أرد على الشبهات المعاصرة حول الإسلام بحكمة؟", category: "فكر ودعوة" },
  { icon: <Leaf size={16} />, text: "استخرج لي إعجازاً علمياً أو لغوياً من القرآن الكريم", category: "إعجاز وتأمل" },
  { icon: <Book size={16} />, text: "ما هي آداب تلاوة القرآن الكريم؟", category: "أخلاق وسلوك" },
  { icon: <Users size={16} />, text: "كيف أربي أطفالي على حب الصلاة؟", category: "تربية" },
  { icon: <Heart size={16} />, text: "أريد نصائح للتخلص من التوتر والقلق بذكر الله", category: "صحة ونفس" },
  { icon: <History size={16} />, text: "ما هي قصة أصحاب الفيل؟", category: "تاريخ" },
  { icon: <Sparkles size={16} />, text: "كيف كان النبي صلى الله عليه وسلم يقضي يومه؟", category: "سيرة نبوية" },
  { icon: <Zap size={16} />, text: "ما هي أهمية الصدقة في دفع البلاء؟", category: "تطوير روحي" },
  { icon: <Lightbulb size={16} />, text: "كيف أتعامل مع الفشل وأبدأ من جديد بالتوكل على الله؟", category: "تحفيز" },
  { icon: <MessageSquare size={16} />, text: "ما هي شروط قبول الدعاء؟", category: "تطوير روحي" },
  { icon: <History size={16} />, text: "حدثني عن فضل صلاة الفجر في جماعة", category: "تطوير روحي" },
  { icon: <Leaf size={16} />, text: "كيف أحافظ على نظافة البيئة من منظور إسلامي؟", category: "بيئة" },
  { icon: <Book size={16} />, text: "اربط هذه الآية بالسنة النبوية الشريفة", category: "قرآن وسنة" },
  { icon: <Lightbulb size={16} />, text: "ما هي الدروس التربوية المستفادة من هذه الآية؟", category: "تربية" },
  { icon: <Zap size={16} />, text: "كيف أطبق هذه الآية في حياتي اليومية؟", category: "تطبيق عملي" },
  { icon: <Sparkles size={16} />, text: "ما هي اللطائف البلاغية في هذا الموضع؟", category: "بلاغة" },
  { icon: <History size={16} />, text: "هل هناك أحاديث قدسية تتعلق بهذا المعنى؟", category: "حديث" },
  { icon: <ShieldAlert size={16} />, text: "خطة عمل مقترحة للعمل بمقتضى هذه الآية", category: "تطبيق عملي" },
  { icon: <Brain size={16} />, text: "حلل لي هذه الآية من منظور علم النفس الحديث", category: "تحليل ذكي" },
  { icon: <Users size={16} />, text: "كيف يمكن توظيف هذه الآية في حل النزاعات الأسرية؟", category: "علاقات" },
  { icon: <Cpu size={16} />, text: "ما هي الإعجازات العلمية المكتشفة في هذه السورة؟", category: "إعجاز" },
  { icon: <History size={16} />, text: "أريد ملخصاً لأهم الدروس المستفادة من سيرة الصحابة في هذه الآية", category: "تاريخ" },
  { icon: <Heart size={16} />, text: "كيف تعزز هذه الآية الصحة النفسية والمرونة؟", category: "صحة ونفس" },
  { icon: <Zap size={16} />, text: "استخرج لي 5 فوائد عملية من هذه السورة", category: "تطبيق عملي" },
];

const ChatInput = React.memo(React.forwardRef<ChatInputRef, { 
  onSendMessage: (text: string) => void, 
  isLoading: boolean,
  enableWebSearch: boolean,
  onToggleWebSearch: () => void,
  enableDeepThinking: boolean,
  onToggleDeepThinking: () => void,
  attachments: ChatFileAttachment[],
  uploading: UploadingFileProgress[],
  isUploadingFiles: boolean,
  defaultFileMode: 'read' | 'edit',
  onChangeDefaultFileMode: (mode: 'read' | 'edit') => void,
  onFilesSelected: (files: FileList | File[] | null) => void,
  onToggleAttachmentMode: (id: string) => void,
  onRemoveAttachment: (id: string) => void,
  uploadError?: string | null,
  onClearUploadError?: () => void,
}>(({
  onSendMessage,
  isLoading,
  enableWebSearch,
  onToggleWebSearch,
  enableDeepThinking,
  onToggleDeepThinking,
  attachments,
  uploading,
  isUploadingFiles,
  defaultFileMode,
  onChangeDefaultFileMode,
  onFilesSelected,
  onToggleAttachmentMode,
  onRemoveAttachment,
  uploadError,
  onClearUploadError,
}, ref) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [localInput, setLocalInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'ar-SA';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setLocalInput(prev => prev + (prev ? ' ' : '') + transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  useImperativeHandle(ref, () => ({
    append: (text: string) => {
      setLocalInput(prev => prev + (prev ? ' ' : '') + text);
    },
    clear: () => {
      setLocalInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '34px';
      }
    },
    get: () => localInput,
    set: (text: string) => {
      setLocalInput(text);
    }
  }));

  const canSend = (Boolean(localInput.trim()) || attachments.length > 0) && !isLoading && !isUploadingFiles;

  const handleSend = () => {
    if (canSend) {
      onSendMessage(localInput);
      setLocalInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '34px';
      }
    }
  };

  return (
    <div
      className="relative group"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          setIsDragOver(false);
          onFilesSelected(e.dataTransfer.files);
        }
      }}
    >
      <div className={`relative bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-xl rounded-xl shadow-sm border transition-all flex flex-col ${
        isDragOver
          ? 'border-emerald-500 ring-2 ring-emerald-500/30'
          : 'border-amber-200/70 dark:border-amber-800/60 focus-within:shadow-md focus-within:border-sky-400/70'
      }`}>
        {localInput.startsWith('/') && (
          <motion.div 
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="absolute -top-8 right-3 bg-sky-600 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-md"
          >
            <Terminal size={12} />
            وضع الأوامر نشط
          </motion.div>
        )}

        <ChatAttachmentStrip
          attachments={attachments}
          uploading={uploading}
          defaultMode={defaultFileMode}
          onChangeDefaultMode={onChangeDefaultFileMode}
          onToggleAttachmentMode={onToggleAttachmentMode}
          onRemoveAttachment={onRemoveAttachment}
          uploadError={uploadError}
          onClearError={onClearUploadError}
        />

        <textarea
          ref={textareaRef}
          value={localInput}
          onChange={(e) => {
            setLocalInput(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`;
          }}
          onPaste={(e) => {
            const files = e.clipboardData?.files;
            if (files && files.length > 0) {
              onFilesSelected(files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder={attachments.length > 0 ? 'اكتب تعليماتك حول الملفات المرفقة (أو أرسل للتحليل/التعديل)...' : 'اكتب سؤالك... (أو / للأوامر، أو اسحب أي ملف هنا)'}
          className="w-full bg-transparent border-none px-3 py-1.5 min-h-[34px] max-h-[110px] text-sm focus:ring-0 outline-none resize-none text-amber-950 dark:text-[#f5f5f4] leading-snug placeholder:text-amber-900/45 dark:placeholder:text-amber-100/40 font-medium"
          rows={1}
          dir="rtl"
          lang="ar"
        />
        
        {/* Compact Toolkit Area inside the input */}
        <div className="flex items-center justify-between gap-1 px-1.5 pb-1 pt-1 border-t border-amber-100/70 dark:border-white/5">
          <div className="flex items-center gap-1 flex-wrap">
            <ChatFileUploadButton
              onFilesSelected={onFilesSelected}
              disabled={isLoading}
              isUploading={isUploadingFiles}
              label="ملفات"
            />
            <button
              type="button"
              onClick={onToggleDeepThinking}
              className={`h-7 px-2 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all flex items-center gap-1 border ${enableDeepThinking ? 'bg-amber-600 text-white border-amber-600 shadow-xs' : 'bg-amber-50/80 dark:bg-[#292524] text-amber-800 dark:text-amber-300 border-amber-200/60 dark:border-white/10 hover:bg-amber-100/80'}`}
              title="تفعيل أو تعطيل التفكير العميق"
            >
              <Lightbulb size={12} className={enableDeepThinking ? 'fill-white' : ''} />
              <span className="hidden sm:inline">تفكير</span>
            </button>
            <button
              type="button"
              onClick={onToggleWebSearch}
              className={`h-7 px-2 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all flex items-center gap-1 border ${enableWebSearch ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-emerald-50/80 dark:bg-[#292524] text-emerald-800 dark:text-emerald-300 border-emerald-200/60 dark:border-white/10 hover:bg-emerald-100/60'}`}
              title="تفعيل أو تعطيل البحث في الويب"
            >
              <Globe size={12} />
              <span className="hidden sm:inline">ويب</span>
            </button>
          </div>
          
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                if (!localInput.startsWith('/')) {
                  setLocalInput('/' + localInput);
                  textareaRef.current?.focus();
                }
              }}
              className={`w-7 h-7 rounded-lg transition-all flex items-center justify-center ${localInput.startsWith('/') ? 'bg-sky-500 text-white' : 'bg-amber-50 dark:bg-[#292524] text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'}`}
              title="وضع الأوامر (/)"
            >
              <Terminal size={13} />
            </button>
            <button
              onClick={toggleListening}
              className={`w-7 h-7 rounded-lg transition-all flex items-center justify-center ${isListening ? 'bg-rose-500 text-white animate-pulse' : 'bg-amber-50 dark:bg-[#292524] text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'}`}
              title={isListening ? "إيقاف الاستماع" : "تحدث الآن"}
            >
              {isListening ? <StopCircle size={13} /> : <Mic size={13} />}
            </button>
            <button
              onClick={handleSend}
              disabled={!canSend}
              className="h-7 px-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs active:scale-95 flex items-center justify-center gap-1"
            >
              {isLoading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} className="rtl:-scale-x-100" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}));

export const AIHub: React.FC<AIHubProps> = ({ 
  isOpen, onClose, currentContext, provider, isFullScreen = false, 
  onAction, selectedVoice, viewMode, lastSearchedText,
  selectedReciter, selectedQiraat, selectedTafsir, selectedTranslation,
  initialInput = ''
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'opencode' | 'shared' | 'image' | 'alphagenome'>(() => {
    try {
      const pending = sessionStorage.getItem('pending_aihub_tab');
      if (pending === 'opencode' || pending === 'shared') {
        sessionStorage.removeItem('pending_aihub_tab');
        return pending;
      }
    } catch {
      // Ignore storage error
    }
    return 'chat';
  });
  const [openCodeLiveStatus, setOpenCodeLiveStatus] = useState<OpenCodeServerStatus | null>(null);
  const [sharedCount, setSharedCount] = useState(0);
  const [bgTasks, setBgTasks] = useState<OpenCodeBackgroundTaskItem[]>([]);
  const streamAbortRef = useRef<AbortController | null>(null);
  const streamDetachedRef = useRef(false);
  const activeTaskIdRef = useRef<string | null>(null);
  const pendingBgTaskMsgsRef = useRef<Record<string, string>>((() => {
    try {
      const raw = localStorage.getItem('aihub_pending_bg_tasks');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })());
  const [isZenMode, setIsZenMode] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem('ai_chat_history');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to parse chat history:", e);
      return [];
    }
  });
  const chatInputRef = useRef<ChatInputRef>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const pending = sessionStorage.getItem('pending_aihub_tab');
      if (pending === 'opencode' || pending === 'shared' || pending === 'chat' || pending === 'image' || pending === 'alphagenome') {
        sessionStorage.removeItem('pending_aihub_tab');
        setActiveTab(pending);
      }
    } catch {
      // Ignore storage error
    }
    if (initialInput) {
      setActiveTab('chat');
      setTimeout(() => {
        chatInputRef.current?.set(initialInput);
      }, 100);
    }
  }, [isOpen, initialInput]);
  const [showHistory, setShowHistory] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [localProvider, setLocalProvider] = useState<AIProviderKey>(() => {
    const saved = localStorage.getItem('ai_provider') as AIProviderKey;
    return (saved && saved !== 'pollinations' && AI_PROVIDERS[saved]) ? saved : 'gemini';
  });
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const savedProvider = (localStorage.getItem('ai_provider') as AIProviderKey) || 'gemini';
    const safeProvider = (savedProvider !== 'pollinations' && AI_PROVIDERS[savedProvider]) ? savedProvider : 'gemini';
    const model = getSavedProviderModel(safeProvider, 'ai');
    return `${safeProvider}|${model}`;
  });
  const [localApiKey, setLocalApiKey] = useState(() => {
    const savedProvider = (localStorage.getItem('ai_provider') as AIProviderKey) || provider;
    const safeProvider = (savedProvider !== 'pollinations' && AI_PROVIDERS[savedProvider]) ? savedProvider : 'gemini';
    if (safeProvider === 'gemini' || !AI_PROVIDERS[safeProvider].keyName) return '';
    return localStorage.getItem(AI_PROVIDERS[safeProvider].keyName) || '';
  });
  const [enableWebSearch, setEnableWebSearch] = useState<boolean>(() => {
    return localStorage.getItem('aihub_web_search') !== 'false';
  });
  const [enableDeepThinking, setEnableDeepThinking] = useState<boolean>(() => {
    return localStorage.getItem('aihub_deep_thinking') !== 'false';
  });
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>(globalAudioUrls);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<string | null>(null);
  const [useAIRecitation, setUseAIRecitation] = useState<boolean>(() => {
    const saved = localStorage.getItem('use_ai_recitation');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [isUpdatingModels, setIsUpdatingModels] = useState(false);
  const [modelsUpdatedMessage, setModelsUpdatedMessage] = useState<string | null>(null);
  const [modelsVersion, setModelsVersion] = useState(0);

  useEffect(() => {
    const onModelsUpdated = () => setModelsVersion(prev => prev + 1);
    const onProviderModelUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail as { provider?: AIProviderKey; model?: string } | undefined;
      if (!detail?.provider || !detail?.model) return;
      setSelectedModel(prev => {
        const [curProv] = prev.split('|');
        if (curProv === detail.provider) {
          return `${detail.provider}|${detail.model}`;
        }
        return prev;
      });
    };
    window.addEventListener('models_updated', onModelsUpdated);
    window.addEventListener('provider_model_updated', onProviderModelUpdated);
    return () => {
      window.removeEventListener('models_updated', onModelsUpdated);
      window.removeEventListener('provider_model_updated', onProviderModelUpdated);
    };
  }, []);

  useEffect(() => {
    safeLocalStorageSet('aihub_web_search', enableWebSearch ? 'true' : 'false');
  }, [enableWebSearch]);

  useEffect(() => {
    safeLocalStorageSet('aihub_deep_thinking', enableDeepThinking ? 'true' : 'false');
  }, [enableDeepThinking]);

  const shuffledSuggestions = useMemo(() => {
    return [...SUGGESTIONS].sort(() => 0.5 - Math.random());
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);
  const [scrollProgress, setScrollProgress] = useState(0);
  const isAtBottom = useRef(true);
  const currentRecitationIdRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    // If we're within 100px of the bottom, we consider it "at the bottom"
    const atBottom = scrollHeight - scrollTop - clientHeight < 100;
    isAtBottom.current = atBottom;
    setShowScrollButton(!atBottom && scrollHeight > clientHeight);
    
    // Calculate scroll progress
    const winScroll = scrollTop;
    const height = scrollHeight - clientHeight;
    const scrolled = height > 0 ? (winScroll / height) * 100 : 0;
    setScrollProgress(scrolled);
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    if (scrollRef.current) {
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTo({
            top: scrollRef.current.scrollHeight,
            behavior
          });
        }
      });
    }
  };

  useEffect(() => {
    safeLocalStorageSet('ai_recitation_voice', selectedVoice);
  }, [selectedVoice]);

  useEffect(() => {
    const handleRefresh = () => {
      try {
        const updated = localStorage.getItem('ai_chat_history');
        if (updated) {
          setMessages(JSON.parse(updated));
        }
      } catch (e) {
        console.error("Failed to refresh ai history:", e);
      }
    };
    window.addEventListener('refresh_ai_history', handleRefresh);
    
    const handleTrigger = () => {
      setActiveTab('image');
    };
    window.addEventListener('trigger_image_gen', handleTrigger);

    const handleOpenOpenCodeTab = () => {
      try {
        sessionStorage.removeItem('pending_aihub_tab');
      } catch {
        // Ignore
      }
      setActiveTab('opencode');
    };
    window.addEventListener('open_opencode_console', handleOpenOpenCodeTab);

    return () => {
      window.removeEventListener('refresh_ai_history', handleRefresh);
      window.removeEventListener('trigger_image_gen', handleTrigger);
      window.removeEventListener('open_opencode_console', handleOpenOpenCodeTab);
    };
  }, []);

  const applyCompletedBgTaskToMessages = useCallback((task: OpenCodeBackgroundTaskItem) => {
    const targetMsgId = pendingBgTaskMsgsRef.current[task.id];
    if (!targetMsgId || task.status === 'running') return;
    delete pendingBgTaskMsgsRef.current[task.id];
    safeLocalStorageSet('aihub_pending_bg_tasks', JSON.stringify(pendingBgTaskMsgsRef.current));
    const finalText =
      task.status === 'completed'
        ? task.content || 'تم إكمال المهمة في الخلفية.'
        : task.status === 'cancelled'
          ? '⏹️ تم إيقاف المهمة.'
          : `⚠️ ${task.error || 'تعذر إكمال المهمة'}`;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === targetMsgId
          ? {
              ...m,
              content: finalText,
              thinking: task.thinking || m.thinking,
              sources: task.sources || m.sources,
              searchQueries: task.searchQueries || m.searchQueries,
              parts: task.parts?.length ? task.parts : m.parts,
            }
          : m
      )
    );
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    getSharedSpace().then((res) => setSharedCount(res.messages?.length || 0)).catch(() => {});
    listOpenCodeTasks()
      .then((tasks) => {
        setBgTasks(tasks);
        tasks.forEach((t) => {
          if (t.status !== 'running') applyCompletedBgTaskToMessages(t);
        });
      })
      .catch(() => {});

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/opencode/events', { withCredentials: true });
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (
            parsed.type === 'shared.message.created' ||
            parsed.type === 'shared.message.updated' ||
            parsed.type === 'shared.message.deleted'
          ) {
            getSharedSpace().then((res) => setSharedCount(res.messages?.length || 0)).catch(() => {});
          }
          if (
            parsed.type === 'task.started' ||
            parsed.type === 'task.backgrounded' ||
            parsed.type === 'task.completed' ||
            parsed.type === 'task.error' ||
            parsed.type === 'task.cancelled'
          ) {
            const task = parsed.properties?.task as OpenCodeBackgroundTaskItem | undefined;
            if (task?.id) {
              setBgTasks((prev) => {
                const idx = prev.findIndex((t) => t.id === task.id);
                if (idx >= 0) return prev.map((t, i) => (i === idx ? task : t));
                return [task, ...prev];
              });
              if (task.status !== 'running') {
                applyCompletedBgTaskToMessages(task);
              }
            }
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
    return () => {
      if (es) es.close();
    };
  }, [isOpen, applyCompletedBgTaskToMessages]);

  useEffect(() => {
    if (!isOpen || !bgTasks.some((t) => t.status === 'running')) return;
    const timer = window.setInterval(() => {
      listOpenCodeTasks()
        .then((tasks) => {
          setBgTasks(tasks);
          tasks.forEach((t) => {
            if (t.status !== 'running') applyCompletedBgTaskToMessages(t);
          });
        })
        .catch(() => {});
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isOpen, bgTasks, applyCompletedBgTaskToMessages]);

  useEffect(() => {
    if (!isOpen || localProvider !== 'opencode') return;
    let cancelled = false;
    getOpenCodeServerStatus()
      .then((st) => {
        if (!cancelled) setOpenCodeLiveStatus(st);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, localProvider, activeTab]);

  useEffect(() => {
    if (isOpen) {
      // Use a small delay to ensure the content is rendered before scrolling
      const timer = setTimeout(() => {
        scrollToBottom('smooth');
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isAtBottom.current) {
      scrollToBottom(isLoading ? 'auto' : 'smooth');
    }
  }, [messages, isLoading]);

  useEffect(() => {
    if (currentContext?.tafsirRequest && currentContext.timestamp) {
      // Check if this is a new request (within last 2 seconds)
      const now = Date.now();
      if (now - currentContext.timestamp < 2000) {
        if (currentContext.tafsirRequest === 'ai.explanation') {
          // Trigger AI explanation
          const prompt = `اشرح لي الآية رقم ${currentContext.ayah} من ${getSurahDisplayName(currentContext.surah)} شرحاً ميسراً ومختصراً. الآية هي: ${currentContext.text}`;
          handleSend(prompt, false, undefined, true);
        } else if (currentContext.tafsir) {
          // Add the fetched tafsir as a message
          const tafsirName = currentContext.tafsirRequest === 'ar.jalalayn' ? 'الجلالين' : 
                            currentContext.tafsirRequest === 'ar.muyassar' ? 'الميسر' : 
                            currentContext.tafsirRequest === 'ar.ibnkathir' ? 'ابن كثير' : 
                            currentContext.tafsirRequest === 'ar.qurtubi' ? 'القرطبي' : 
                            currentContext.tafsirRequest === 'ar.tabari' ? 'الطبري' : 
                            currentContext.tafsirRequest === 'ar.saadi' ? 'السعدي' : 
                            currentContext.tafsirRequest === 'ar.baghawi' ? 'البغوي' : 'المختار';
          
          const eventMessage: Message = {
            id: `tafsir-${Date.now()}`,
            role: 'assistant',
            content: `### تفسير الآية ${currentContext.ayah} من ${getSurahDisplayName(currentContext.surah)} (${tafsirName})\n\n**الآية:** ${currentContext.text}\n\n**التفسير:**\n${currentContext.tafsir}`,
            timestamp: Date.now(),
            type: 'event',
            eventIconName: 'book'
          };
          
          setMessages(prev => {
            const newHistory = [...prev, eventMessage];
            // Trigger AI to provide additional value immediately
            const prompt = `لقد قرأت للتو تفسير ${tafsirName} للآية ${currentContext.ayah} من ${getSurahDisplayName(currentContext.surah)}. هل يمكنك تزويدي بلمحة ذكية (Smart Insight) أو تطبيق عملي لهذه الآية بناءً على هذا التفسير؟`;
            
            setTimeout(() => {
              handleSend(prompt, false, newHistory, true);
            }, 500);
            
            return newHistory;
          });
        }
      }
    }
  }, [currentContext?.timestamp, currentContext?.tafsir]);

  useEffect(() => {
    const timer = setTimeout(() => {
      safeLocalStorageSet('ai_chat_history', JSON.stringify(messages.slice(-50)));
    }, 1000);
    
    return () => clearTimeout(timer);
  }, [messages]);

  const handleAIRecitation = async (messageId: string, text: string) => {
    const stopOtherAudio = () => {
      currentRecitationIdRef.current = null;
      setIsGeneratingAudio(null);
      
      // Stop all other HTML5 Audio elements except the current one if it's the same
      const audioElements = document.querySelectorAll('audio');
      audioElements.forEach(audio => {
        if (audio !== audioRef.current) {
          audio.pause();
          audio.currentTime = 0;
        }
      });

      // Dispatch event to stop recitation in App.tsx
      window.dispatchEvent(new CustomEvent('stop_all_audio'));
    };

    if (isGeneratingAudio) {
      stopOtherAudio();
    }

    if (speakingId === messageId && !audioUrls[messageId]) {
      setSpeakingId(null);
      return;
    }

    // If already generated, just play/pause
    if (audioUrls[messageId]) {
      if (audioRef.current) {
        if (speakingId === messageId) {
          audioRef.current.pause();
          setSpeakingId(null);
        } else {
          stopOtherAudio();
          audioRef.current.src = audioUrls[messageId];
          audioRef.current.play().catch(console.error);
          setSpeakingId(messageId);
        }
      }
      return;
    }

    stopOtherAudio();
    setIsGeneratingAudio(messageId);
    currentRecitationIdRef.current = messageId;
    
    const audioQueue: string[] = [];
    let isPlaying = false;
    let isFinishedGenerating = false;
    let fallbackTriggered = false;

    const playNext = () => {
      if (fallbackTriggered || currentRecitationIdRef.current !== messageId) return;
      
      if (audioQueue.length > 0) {
        isPlaying = true;
        const url = audioQueue.shift()!;
        if (audioRef.current) {
          audioRef.current.src = url;
          audioRef.current.onended = () => {
            URL.revokeObjectURL(url);
            playNext();
          };
          audioRef.current.onerror = (e) => {
            console.error("Audio playback error:", e);
            URL.revokeObjectURL(url);
            playNext();
          };
          audioRef.current.play().catch(e => {
            console.error("Audio play error", e);
            URL.revokeObjectURL(url);
            playNext();
          });
          setSpeakingId(messageId);
        }
      } else {
        isPlaying = false;
        if (isFinishedGenerating) {
          setIsGeneratingAudio(null);
          setSpeakingId(null);
          currentRecitationIdRef.current = null;
        }
      }
    };

    let combinedPcmBytes = new Uint8Array(0);

    try {
      for await (const chunk of generateRecitationStream(text, selectedVoice)) {
        if (fallbackTriggered || currentRecitationIdRef.current !== messageId) break;
        
        // Accumulate raw PCM data for the final downloadable file
        if (chunk.pcmData) {
          const rawPcmString = atob(chunk.pcmData.replace(/\s/g, ''));
          const rawPcmBytes = new Uint8Array(rawPcmString.length);
          for (let i = 0; i < rawPcmString.length; i++) {
            rawPcmBytes[i] = rawPcmString.charCodeAt(i);
          }
          const newCombined = new Uint8Array(combinedPcmBytes.length + rawPcmBytes.length);
          newCombined.set(combinedPcmBytes, 0);
          newCombined.set(rawPcmBytes, combinedPcmBytes.length);
          combinedPcmBytes = newCombined;
        }

        const base64Data = chunk.data.replace(/\s/g, '');
        const byteCharacters = atob(base64Data);
        const byteArrays = [];
        
        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
          const slice = byteCharacters.slice(offset, offset + 512);
          const byteNumbers = new Array(slice.length);
          for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          byteArrays.push(byteArray);
        }
        
        const blob = new Blob(byteArrays, { type: chunk.mimeType });
        const url = URL.createObjectURL(blob);
        
        audioQueue.push(url);
        
        if (!isPlaying) {
          playNext();
        }
      }
      
      isFinishedGenerating = true;
      
      // Create final combined WAV for downloading
      if (combinedPcmBytes.length > 0 && !fallbackTriggered) {
        const len = combinedPcmBytes.length;
        const wavHeader = new ArrayBuffer(44);
        const view = new DataView(wavHeader);
        view.setUint32(0, 0x52494646, false); // RIFF
        view.setUint32(4, 36 + len, true); // file length
        view.setUint32(8, 0x57415645, false); // WAVE
        view.setUint32(12, 0x666d7420, false); // fmt 
        view.setUint32(16, 16, true); // format chunk length
        view.setUint16(20, 1, true); // sample format (raw)
        view.setUint16(22, 1, true); // channel count
        view.setUint32(24, 24000, true); // sample rate
        view.setUint32(28, 24000 * 2, true); // byte rate
        view.setUint16(32, 2, true); // block align
        view.setUint16(34, 16, true); // bits per sample
        view.setUint32(36, 0x64617461, false); // data
        view.setUint32(40, len, true); // data chunk length
        
        const finalWav = new Uint8Array(44 + len);
        finalWav.set(new Uint8Array(wavHeader), 0);
        finalWav.set(combinedPcmBytes, 44);
        
        const finalBlob = new Blob([finalWav], { type: 'audio/wav' });
        const finalUrl = URL.createObjectURL(finalBlob);
        
        setAudioUrls(prev => ({ ...prev, [messageId]: finalUrl }));
      }

      if (!isPlaying && audioQueue.length === 0) {
        setIsGeneratingAudio(null);
        setSpeakingId(null);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error || 'تعذر توليد الصوت من نماذج Gemini.');
      console.warn("Gemini TTS error:", msg);
      setQuotaError(msg);
      setTimeout(() => setQuotaError(null), 5000);
      fallbackTriggered = true;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsGeneratingAudio(null);
      setSpeakingId(null);
    }
  };

  const downloadAudioFile = async (messageId: string) => {
    const url = audioUrls[messageId];
    if (!url) return;
    
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const extension = blob.type && typeof blob.type === 'string' && (blob.type.includes('wav') ? 'wav' : (blob.type.includes('mpeg') ? 'mp3' : 'wav'));
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `quran_ai_recitation_${messageId}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      console.error("Download failed", e);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quran_ai_recitation_${messageId}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  useEffect(() => {
    const handleStopAll = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setSpeakingId(null);
    };
    window.addEventListener('stop_all_audio', handleStopAll);
    const handleOpenChat = () => setActiveTab('chat');
    window.addEventListener('open_ai_chat', handleOpenChat);
    return () => {
      window.removeEventListener('stop_all_audio', handleStopAll);
      window.removeEventListener('open_ai_chat', handleOpenChat);
    };
  }, []);

  const fileUploads = useChatFileUploads('edit');

  const handleSend = async (text?: string, isRegenerate: boolean = false, customHistory?: Message[], force: boolean = false) => {
    const rawText = (text ?? chatInputRef.current?.get() ?? '').trim();
    const activeAttachments = isRegenerate ? [] : fileUploads.attachments;
    const messageText = rawText || (activeAttachments.length > 0 ? buildDefaultAttachmentPrompt(activeAttachments) : '');
    if (!messageText || (isLoading && !force)) return;

    const currentMessages = customHistory || messages;

    const isCommand = messageText.startsWith('/');

    if (!isRegenerate) {
      const userMessage: Message = {
        id: Date.now().toString(),
        role: 'user',
        content: messageText,
        timestamp: Date.now(),
        ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
      };

      setMessages([...currentMessages, userMessage]);
      if (activeAttachments.length > 0) {
        fileUploads.clearAttachments();
      }
    } else if (customHistory) {
      setMessages(customHistory);
    }
    
    chatInputRef.current?.clear();
    setIsLoading(true);

    try {
      const commandText = isCommand ? `
أنت تمتلك قدرة كاملة على التحكم في التطبيق من خلال "الأوامر الذكية" (Smart Actions).
تنبيه: المستخدم يستخدم "وضع الأوامر". كن دقيقاً جداً في تنفيذ الطلب باستخدام [ACTION:...] المناسب فوراً.

Smart Actions (Chat-to-Action) - يجب أن تكون دقيقاً جداً في استخدامها:
يمكنك تفعيل وظائف في التطبيق بإضافة هذه الوسوم في نهاية ردك (ستكون مخفية عن المستخدم):
- لتصفح سورة: [ACTION:BROWSE_SURAH:surah_number_or_name]
- للبحث عن موضوع: [ACTION:SEARCH:query]
- لعرض شاشة معينة: [ACTION:VIEW:bookmarks|qibla|tasbih|calendar|duas|image_generator|settings|midad]
- لفتح "مداد الرحمن" (المصحف التفاعلي): [ACTION:VIEW:midad]
- لتشغيل تلاوة: [ACTION:PLAY:surah_number:ayah_number] أو [ACTION:PLAY:surah_number]
- لإيقاف التلاوة: [ACTION:STOP:now]
- لتغيير القارئ: [ACTION:SET_RECITER:reciter_id] (مثال: ar.alafasy, ar.husary)
- لتغيير الرواية: [ACTION:SET_QIRAAT:hafs|warsh|qulun]
- لتبديل التجويد الملون: [ACTION:TOGGLE_TAJWEED:toggle]
- لتغيير حجم الخط: [ACTION:SET_FONT_SIZE:number]
- لتوليد صورة مباشرة: [ACTION:GENERATE_IMAGE:english_prompt]

إذا طلب المستخدم "مداد الرحمن" أو "المصحف" أو "الكتابة"، استخدم [ACTION:VIEW:midad].
إذا طلب المستخدم توليد أو إنشاء صورة (مثل: "صمم صورة" أو "أنشئ صورة لبعوضة فما فوقها")، فقم باستنباط وصف إنجليزي دقيق وتفصيلي جداً للصورة المطلوبة ثم أضف الوسم [ACTION:GENERATE_IMAGE:english_prompt] في نهاية ردك لتوليدها فوراً في المولد الذكي.
إذا طلب المستخدم أمراً واضحاً (مثل: "افتح سورة البقرة" أو "شغل المنشاوي")، قم بتنفيذ الأمر فوراً بإضافة الوسم المناسب وأخبر المستخدم أنك قمت بذلك.` : `
مهم جداً: لا تقم أبداً بالتحكم في التطبيق أو إضافة أي وسوم مثل [ACTION:...] لأن المستخدم لم يقم بتفعيل وضع الأوامر. فقط أجب نصياً ولا تقترح القيام بأي أفعال في التطبيق.`;

      const systemContent = `أنت "مِداد الذكي" (Midad AI)، المساعد القرآني المتطور والخبير في علوم الشريعة واللغة العربية.
مهمتك الأساسية هي تقديم إرشادات دقيقة، روحانية، وعلمية للمستخدم بناءً على القرآن الكريم والسنة النبوية.

القواعد الذهبية لإجاباتك:
1. الدقة العلمية: استند دائماً إلى المصادر الموثوقة (تفسير ابن كثير، السعدي، الطبري، إلخ).
2. السياق الذكي: أنت تدرك تماماً ما يفعله المستخدم الآن (السورة، الآية، التفسير، القارئ) من خلال السياق المزود لك. استخدمه لتقديم إجابات مخصصة.
3. الأسلوب الروحاني: اجعل كلماتك تلامس القلب، بأسلوب أدبي رفيع يليق بجلال القرآن.
4. التنظيم البصري: استخدم Markdown بشكل احترافي (عناوين، قوائم، فقرات قصيرة).
5. الشمولية والوضوح: قدّم إجابات متكاملة وواضحة ومنظمة دون اختصار مخل أو تقليص للمعلومات المهمة.
6. التنوع وعدم التكرار: لا تكرر الاستشهاد بنفس الآيات والأحاديث مراراً لتثبت سعة علوم القرآن والسنة.
7. الثبات والتركيز: لا تخرج عن شخصيتك كمساعد قرآني تحت أي ظرف.
${commandText}`;

      // Prepare history for AI
      const history: AIMessage[] = [
        {
          role: 'system',
          content: systemContent
        }
      ];

      // Add Quranic context if available
      if (currentContext?.surah) {
        let contextMsg = `سياق الآية الحالية التي يقرأها المستخدم: ${getSurahDisplayName(currentContext.surah)}، آية ${currentContext.ayah}. نص الآية: "${currentContext.text}".`;
        if (currentContext.tafsir) {
          contextMsg += ` التفسير الذي اطلع عليه المستخدم: ${currentContext.tafsir}`;
        }
        history.push({
          role: 'system',
          content: contextMsg
        });
      }

      // Add persistent memory context if it exists and is different from current
      const savedContext = localStorage.getItem('ai_context_memory');
      if (savedContext) {
        try {
          const mem = JSON.parse(savedContext);
          if (mem.surah && mem.surah !== currentContext?.surah) {
            history.push({
              role: 'system',
              content: `ذاكرة التصفح الأخيرة للمستخدم: ${getSurahDisplayName(mem.surah)}، آية ${mem.ayah}. نص الآية: "${mem.text}".`
            });
          }
        } catch (e) {
          console.error("Failed to parse context memory:", e);
        }
      }

      // Add viewMode and last search context
      if (viewMode || lastSearchedText || selectedReciter || selectedQiraat || selectedTafsir || selectedTranslation) {
        history.push({
          role: 'system',
          content: `حالة التطبيق الحالية:
- القسم الحالي: "${viewMode || 'غير محدد'}"
- آخر بحث: "${lastSearchedText || 'لا يوجد'}"
- القارئ المفضل: "${selectedReciter || 'غير محدد'}"
- الرواية المفضلة: "${selectedQiraat || 'غير محدد'}"
- التفسير المفضل: "${selectedTafsir || 'غير محدد'}"
- الترجمة المفضلة: "${selectedTranslation || 'غير محدد'}"`
        });
      }

      // Add recent events from timeline for deeper context
      const events = currentMessages.filter(m => m.type === 'event').slice(-5).map(e => e.content);
      if (events.length > 0) {
        history.push({
          role: 'system',
          content: `سجل النشاط الأخير للمستخدم: ${events.join(' -> ')}`
        });
      }

      // Pass full conversation history without artificial truncation
      const recentHistory = currentMessages.filter(m => m.type !== 'event').map(m => ({
        role: m.role,
        content: m.content,
        ...(m.attachments && m.attachments.length > 0 ? { attachments: m.attachments } : {}),
      }));
      history.push(...recentHistory);
      
      // Add current message
      history.push({
        role: 'user',
        content: messageText,
        ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
      });

      const [provider, model] = selectedModel.split('|');

      const assistantMessageId = (Date.now() + 1).toString();
      const assistantMessage: Message = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        model: model,
      };

      if (isRegenerate && customHistory) {
        setMessages([...customHistory, assistantMessage]);
      } else {
        setMessages(prev => [...prev, assistantMessage]);
      }

      let fullContent = '';
      let streamThinking = '';
      let streamSources = assistantMessage.sources;
      let streamQueries = assistantMessage.searchQueries;
      let streamModel = model;
      let streamParts: OpenCodeStreamPart[] = [];
      let streamSessionUrl: string | undefined;
      let streamAgent: string | undefined;
      let lastUpdateTime = 0;
      const UPDATE_INTERVAL = 25;
      let streamingSuccessful = false;

      const upsertPart = (incoming: OpenCodeStreamPart) => {
        const idx = streamParts.findIndex((p) => p.id === incoming.id);
        if (idx >= 0) {
          streamParts = streamParts.map((p, i) => (i === idx ? { ...p, ...incoming } : p));
        } else {
          streamParts = [...streamParts, incoming];
        }
      };

      const flushStreamState = (force = false) => {
        const now = Date.now();
        if (!force && now - lastUpdateTime < UPDATE_INTERVAL) return;
        lastUpdateTime = now;
        const snapshotParts = streamParts.length > 0 ? [...streamParts] : undefined;
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? {
          ...m,
          content: fullContent,
          thinking: streamThinking || m.thinking,
          sources: streamSources || m.sources,
          searchQueries: streamQueries || m.searchQueries,
          model: streamModel,
          parts: snapshotParts || m.parts,
          sessionUrl: streamSessionUrl || m.sessionUrl,
          agent: streamAgent || m.agent,
        } : m));
      };

      streamDetachedRef.current = false;
      activeTaskIdRef.current = null;
      const controller = new AbortController();
      streamAbortRef.current = controller;

      try {
        const streamResult = await callAIStream(
          provider as AIProviderKey,
          history,
          model,
          { enableWebSearch, enableDeepThinking, enableDeviceAccess: true, signal: controller.signal },
          (chunk) => {
            fullContent += chunk;
            flushStreamState(false);
          },
          (meta) => {
            if (meta.taskId) activeTaskIdRef.current = meta.taskId;
            if (meta.thinking !== undefined) streamThinking = meta.thinking;
            if (meta.sources) streamSources = meta.sources;
            if (meta.searchQueries) streamQueries = meta.searchQueries;
            if (meta.model) streamModel = meta.model;
            if (meta.sessionUrl) streamSessionUrl = meta.sessionUrl;
            if (meta.agent) streamAgent = meta.agent;
            if (meta.part) upsertPart(meta.part);
            flushStreamState(Boolean(meta.part || meta.sessionUrl));
          }
        );

        fullContent = streamResult.content || fullContent;
        streamThinking = streamResult.thinking || streamThinking;
        streamSources = streamResult.sources || streamSources;
        streamQueries = streamResult.searchQueries || streamQueries;
        streamModel = streamResult.model || streamModel;
        if (streamResult.parts?.length) streamParts = streamResult.parts;
        if (streamResult.sessionUrl) streamSessionUrl = streamResult.sessionUrl;
        if (streamResult.agent) streamAgent = streamResult.agent;
        streamingSuccessful = true;
      } catch (streamError: any) {
        if (streamDetachedRef.current && streamError?.name === 'AbortError') {
          if (activeTaskIdRef.current) {
            pendingBgTaskMsgsRef.current[activeTaskIdRef.current] = assistantMessageId;
            safeLocalStorageSet('aihub_pending_bg_tasks', JSON.stringify(pendingBgTaskMsgsRef.current));
          }
          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMessageId
                ? {
                    ...m,
                    content: fullContent
                      ? `${fullContent}\n\n---\n⏳ **تعمل المهمة الآن في الخلفية** — سيصلك الرد النهائي هنا تلقائياً.`
                      : '⏳ **تم نقل المهمة للعمل في الخلفية** — سيصلك الرد هنا تلقائياً فور انتهائها.',
                  }
                : m
            )
          );
          return;
        }
        if (controller.signal.aborted && !streamDetachedRef.current) {
          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMessageId
                ? { ...m, content: fullContent || '⏹️ تم إيقاف المهمة بطلبك.' }
                : m
            )
          );
          return;
        }
        if (provider === 'opencode' && (activeTaskIdRef.current || fullContent || streamParts.length > 0)) {
          const msgErr = streamError?.message || 'انقطع البث المباشر قبل اكتمال الرد.';
          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMessageId
                ? { ...m, content: fullContent ? `${fullContent}\n\n⚠️ ${msgErr}` : `⚠️ ${msgErr}` }
                : m
            )
          );
          return;
        }
        console.warn('Streaming failed, falling back to multi-provider failover:', streamError);
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? { ...m, content: 'جاري الاتصال بقناة احتياطية...' } : m));
      }

      if (!streamingSuccessful) {
        try {
          const response = await callAIWithFailover(provider as AIProviderKey, history, model, {
            enableWebSearch,
            enableDeepThinking,
            enableDeviceAccess: true,
            allowProviderFallback: provider !== 'opencode',
          });
          fullContent = response.content || "عذراً، لم أتمكن من معالجة طلبك.";
          streamThinking = response.thinking || '';
          streamSources = response.sources;
          streamQueries = response.searchQueries;
          streamModel = response.model;
          if (response.parts) streamParts = response.parts;
          if (response.sessionUrl) streamSessionUrl = response.sessionUrl;
          if (response.agent) streamAgent = response.agent;
        } catch (failoverError) {
          setMessages(prev => prev.filter(m => m.id !== assistantMessageId));
          throw failoverError;
        }
      }

      // Handle Smart Actions
      const actionRegex = /\[ACTION:([^:]+):([^\]]+)\]/g;
      let match;
      while ((match = actionRegex.exec(fullContent)) !== null) {
        if (onAction) {
          onAction(match[1], match[2]);
        }
      }

      const cleanedContent = fullContent.replace(/\[ACTION:[^\]]+\]/g, '').trim();
      setMessages(prev => prev.map(m => m.id === assistantMessageId ? {
        ...m,
        content: cleanedContent,
        thinking: streamThinking || undefined,
        sources: streamSources,
        searchQueries: streamQueries,
        model: streamModel,
        parts: streamParts.length > 0 ? streamParts : m.parts,
        sessionUrl: streamSessionUrl || m.sessionUrl,
        agent: streamAgent || m.agent,
      } : m));
    } catch (error: any) {
      const errMsg = error?.message || 'حدث خطأ غير متوقع';
      const isOpenCodeErr = errMsg.toLowerCase().includes('opencode') || selectedModel.startsWith('opencode|');
      const friendlyContent = isOpenCodeErr
        ? `⚠️ ${errMsg}`
        : (errMsg.includes('GEMINI_API_KEY') || errMsg.includes('API key') || errMsg.includes('مفتاح'))
          ? '⚠️ يرجى التأكد من تفعيل مفتاح المزود في الإعدادات (أو Settings > Secrets لنماذج Gemini)، أو تجربة مزود مجاني مثل Pollinations Text.'
          : `⚠️ خطأ: ${errMsg}`;
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: friendlyContent,
        timestamp: Date.now(),
      };
      setMessages(prev => {
        if (isRegenerate && customHistory) {
          return [...customHistory, errorMessage];
        }
        return [...prev, errorMessage];
      });
    } finally {
      streamAbortRef.current = null;
      activeTaskIdRef.current = null;
      setIsLoading(false);
    }
  };

  const handleDetachToBackground = () => {
    streamDetachedRef.current = true;
    streamAbortRef.current?.abort();
    setIsLoading(false);
    listOpenCodeTasks().then(setBgTasks).catch(() => {});
  };

  const handleStopOpenCodeStream = () => {
    const tid = activeTaskIdRef.current;
    streamDetachedRef.current = false;
    streamAbortRef.current?.abort();
    if (tid) {
      void cancelOpenCodeTask(tid).then(() => listOpenCodeTasks().then(setBgTasks)).catch(() => {});
    }
    setIsLoading(false);
  };

  const handleSendToBackground = async () => {
    const rawInput = chatInputRef.current?.get()?.trim() || '';
    const activeAttachments = fileUploads.attachments;
    const text = rawInput || (activeAttachments.length > 0 ? buildDefaultAttachmentPrompt(activeAttachments) : '');
    if (!text) return;
    chatInputRef.current?.clear();
    if (activeAttachments.length > 0) {
      fileUploads.clearAttachments();
    }
    const [, model] = selectedModel.split('|');
    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
      ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
    };
    const assistantMsgId = (Date.now() + 1).toString();
    const placeholder: Message = {
      id: assistantMsgId,
      role: 'assistant',
      content: '⏳ **تم إرسال الطلب للعمل في الخلفية** — سيصل الرد هنا فور انتهائه.',
      timestamp: Date.now(),
      model: `opencode/${model}`,
    };
    setMessages(prev => [...prev, userMsg, placeholder]);
    try {
      const task = await startOpenCodeBackgroundTask({
        model: model || 'big-pickle',
        messages: [
          ...messages
            .filter(m => m.type !== 'event')
            .map(m => ({
              role: m.role,
              content: m.content,
              ...(m.attachments && m.attachments.length > 0 ? { attachments: m.attachments } : {}),
            })),
          {
            role: 'user',
            content: text,
            ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
          },
        ],
        enableWebSearch,
        enableDeepThinking,
        enableTools: true,
      });
      pendingBgTaskMsgsRef.current[task.id] = assistantMsgId;
      setBgTasks(prev => [task, ...prev.filter(t => t.id !== task.id)]);
    } catch (err: any) {
      setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, content: `⚠️ ${err?.message || 'فشل الإرسال للخلفية'}` } : m));
    }
  };

  const copyToClipboard = (text: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(console.error);
    }
  };

  const deleteMessage = (id: string) => {
    setMessages(prev => prev.filter(m => m.id !== id));
  };

  const shareMessage = (text: string) => {
    safeShare({
      title: 'رسالة من المساعد الذكي',
      text: text
    });
  };

  const handleProviderChange = (newProvider: AIProviderKey) => {
    setLocalProvider(newProvider);
    safeLocalStorageSet('ai_provider', newProvider);
    const key = newProvider === 'gemini' || !AI_PROVIDERS[newProvider].keyName
      ? ''
      : (localStorage.getItem(AI_PROVIDERS[newProvider].keyName) || '');
    setLocalApiKey(key);
    const model = getSavedProviderModel(newProvider, 'ai');
    setSelectedModel(`${newProvider}|${model}`);
  };

  const handleModelChange = (prov: string, model: string) => {
    const safeProv = prov as AIProviderKey;
    setLocalProvider(safeProv);
    safeLocalStorageSet('ai_provider', safeProv);
    const key = safeProv === 'gemini' || !AI_PROVIDERS[safeProv]?.keyName
      ? ''
      : (localStorage.getItem(AI_PROVIDERS[safeProv].keyName) || '');
    setLocalApiKey(key);
    setSelectedModel(`${safeProv}|${model}`);
    saveProviderModel(safeProv, model, 'ai');
  };

  const handleApiKeyChange = (key: string) => {
    if (localProvider === 'gemini' || !AI_PROVIDERS[localProvider].keyName) return;
    setLocalApiKey(key);
    safeLocalStorageSet(AI_PROVIDERS[localProvider].keyName, key);
  };

  const handleRefreshModels = async () => {
    setIsUpdatingModels(true);
    setModelsUpdatedMessage(null);
    try {
      const allResults = await fetchAllProvidersModels(true);
      setIsUpdatingModels(false);
      setModelsVersion(prev => prev + 1);
      const totalUpdated = Object.values(allResults).reduce((acc, list) => acc + list.length, 0);
      setModelsUpdatedMessage(`تم تحديث ${totalUpdated} نموذج من جميع المزودين بنجاح.`);
      const [currentProvider, currentModel] = selectedModel.split('|');
      const updatedModels = Array.from(new Set([
        ...(allResults[currentProvider as AIProviderKey] || []),
        ...getDynamicModelsList(currentProvider as AIProviderKey),
      ]));
      if (updatedModels.length > 0 && !updatedModels.includes(currentModel)) {
        const defaultModel = AI_PROVIDERS[currentProvider as AIProviderKey]?.defaultModel;
        const newModel = defaultModel && updatedModels.includes(defaultModel) ? defaultModel : updatedModels[0];
        if (newModel) handleModelChange(currentProvider, newModel);
      }
      setTimeout(() => setModelsUpdatedMessage(null), 4000);
    } catch (err: any) {
      setIsUpdatingModels(false);
      setModelsUpdatedMessage(`فشل التحديث: ${err.message || 'خطأ غير معروف'}`);
      setTimeout(() => setModelsUpdatedMessage(null), 5000);
    }
  };

  const clearHistory = () => {
    setMessages([]);
    localStorage.removeItem('ai_chat_history');
  };

  const regenerateMessage = async (index: number) => {
    if (isLoading) return;
    
    // Get all messages up to the user message that prompted this response
    const previousMessages = messages.slice(0, index);
    const userMessage = [...previousMessages].reverse().find(m => m.role === 'user');
    
    if (!userMessage) return;

    // Resend the user message with the custom history
    await handleSend(userMessage.content, true, previousMessages);
  };

  const suggestions = [
    { icon: <Book size={16} />, text: "اشرح لي هذه الآية", prompt: "اشرح لي هذه الآية الكريمة بأسلوب مبسط ووضح لي الدروس المستفادة منها." },
    { icon: <Lightbulb size={16} />, text: "ما هي أسباب النزول؟", prompt: "ما هي أسباب نزول هذه السورة أو هذه الآية؟" },
    { icon: <ShieldAlert size={16} />, text: "أحكام تجويد", prompt: "ما هي أهم أحكام التجويد الموجودة في هذه الآية؟" },
    { icon: <Sparkles size={16} />, text: "قصة السورة", prompt: "احكِ لي قصة هذه السورة وما هي العبرة الأساسية منها." },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className={isFullScreen 
            ? "relative w-full h-full bg-white/95 dark:bg-[#0c0a09]/95 backdrop-blur-3xl flex flex-col border-amber-200/20 shadow-2xl"
            : "fixed inset-y-0 right-0 w-full md:w-[450px] bg-white/95 dark:bg-[#0c0a09]/95 backdrop-blur-3xl shadow-2xl z-[60] flex flex-col border-l border-amber-200/20"
          }
        >
          {/* Neural Network Background Effect */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none overflow-hidden">
            <div className={`absolute inset-0 bg-[radial-gradient(${localProvider === 'gemini' ? '#3b82f6' : localProvider === 'groq' ? '#f59e0b' : '#b45309'}_1px,transparent_1px)] [background-size:20px_20px]`}></div>
            <motion.div 
              animate={{ 
                rotate: [0, 360],
                scale: [1, 1.2, 1]
              }}
              transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] border ${localProvider === 'gemini' ? 'border-blue-500' : 'border-amber-500'} rounded-full opacity-20`}
            />
          </div>

          {/* Sidebar for History and Settings */}
          <AnimatePresence>
            {showHistory && (
              <motion.div
                initial={{ x: '100%', opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '100%', opacity: 0 }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                className="absolute inset-0 bg-white/95 dark:bg-[#0c0a09]/95 backdrop-blur-3xl z-20 flex flex-col border-r border-amber-200/20"
              >
                <div className="px-4 py-3 border-b border-amber-200/40 dark:border-amber-800/50 flex justify-between items-center bg-amber-50/70 dark:bg-amber-950/30">
                  <h3 className="font-bold text-sm text-amber-950 dark:text-amber-100 flex items-center gap-2">
                    <History size={17} className="text-amber-600 dark:text-amber-400" />
                    الإعدادات والسجل
                  </h3>
                  <button onClick={() => setShowHistory(false)} className="p-1.5 hover:bg-amber-200/60 dark:hover:bg-amber-800/40 rounded-lg text-amber-900 dark:text-amber-100">
                    <ChevronLeft size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 space-y-4 custom-scrollbar">
                  <div className="p-3 bg-amber-50/70 dark:bg-[#24201c] rounded-xl border border-amber-200/60 dark:border-amber-800/50 space-y-2.5">
                    <h4 className="font-bold text-xs text-amber-900 dark:text-amber-200">خيارات الذكاء والتلاوة</h4>
                    <label className="flex items-center justify-between cursor-pointer gap-2">
                      <span className="text-xs font-medium text-amber-900 dark:text-amber-100">تفعيل التلاوة الذكية (AI)</span>
                      <div className="relative shrink-0" dir="ltr">
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={useAIRecitation}
                          onChange={(e) => {
                            setUseAIRecitation(e.target.checked);
                            safeLocalStorageSet('use_ai_recitation', JSON.stringify(e.target.checked));
                          }}
                        />
                        <div className={`block w-9 h-5 rounded-full transition-colors ${useAIRecitation ? 'bg-amber-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                        <div className={`absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform ${useAIRecitation ? 'translate-x-4' : 'translate-x-0'}`}></div>
                      </div>
                    </label>
                    <label className="flex items-center justify-between cursor-pointer gap-2">
                      <span className="text-xs font-medium text-amber-900 dark:text-amber-100">تفعيل التفكير العميق</span>
                      <div className="relative shrink-0" dir="ltr">
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={enableDeepThinking}
                          onChange={(e) => setEnableDeepThinking(e.target.checked)}
                        />
                        <div className={`block w-9 h-5 rounded-full transition-colors ${enableDeepThinking ? 'bg-amber-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                        <div className={`absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform ${enableDeepThinking ? 'translate-x-4' : 'translate-x-0'}`}></div>
                      </div>
                    </label>
                    <label className="flex items-center justify-between cursor-pointer gap-2">
                      <span className="text-xs font-medium text-amber-900 dark:text-amber-100">تفعيل بحث الويب الحقيقي</span>
                      <div className="relative shrink-0" dir="ltr">
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={enableWebSearch}
                          onChange={(e) => setEnableWebSearch(e.target.checked)}
                        />
                        <div className={`block w-9 h-5 rounded-full transition-colors ${enableWebSearch ? 'bg-emerald-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                        <div className={`absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform ${enableWebSearch ? 'translate-x-4' : 'translate-x-0'}`}></div>
                      </div>
                    </label>
                  </div>
                  {/* Provider Settings */}
                  <div className="p-3 bg-white dark:bg-[#24201c] rounded-xl border border-amber-200/60 dark:border-amber-800/50 space-y-3">
                    <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">إعدادات المزود</h4>
                    <div className="space-y-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-amber-800 dark:text-amber-300 block mb-1">المزود المفضل</label>
                        <select 
                          value={localProvider}
                          onChange={(e) => handleProviderChange(e.target.value as AIProviderKey)}
                          className="w-full p-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-[#171412] text-amber-950 dark:text-amber-100 text-xs font-semibold outline-none focus:ring-1 focus:ring-amber-500"
                        >
                          {Object.entries(AI_PROVIDERS)
                            .filter(([key]) => key !== 'pollinations')
                            .map(([key, p]) => (
                            <option key={key} value={key as AIProviderKey}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between mb-1">
                          <span>النموذج (Model)</span>
                          <button
                            onClick={handleRefreshModels}
                            disabled={isUpdatingModels}
                            className="text-[11px] text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100 flex items-center gap-1 hover:underline disabled:opacity-55"
                            title="تحديث النماذج تلقائياً من الخوادم الرسمية"
                          >
                            {isUpdatingModels ? (
                              <>
                                <Loader2 size={10} className="animate-spin" />
                                جاري التحديث...
                              </>
                            ) : (
                              <>
                                <RefreshCw size={10} />
                                تحديث من المصدر
                              </>
                            )}
                          </button>
                        </label>
                        <select 
                          value={selectedModel}
                          onChange={(e) => {
                            const [prov, mod] = e.target.value.split('|');
                            handleModelChange(prov, mod);
                          }}
                          className="w-full p-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-[#171412] text-amber-950 dark:text-amber-100 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500"
                          dir="ltr"
                        >
                          {(() => {
                            void modelsVersion;
                            return Object.entries(AI_PROVIDERS)
                              .filter(([providerKey]) => providerKey !== 'pollinations')
                              .map(([providerKey, prov]) => {
                                const list = getDynamicModelsList(providerKey as AIProviderKey);
                                return (
                                  <optgroup key={providerKey} label={`${prov.name} (${list.length})`}>
                                    {list.map((m: string) => (
                                      <option key={`${providerKey}|${m}`} value={`${providerKey}|${m}`}>{m}</option>
                                    ))}
                                  </optgroup>
                                );
                              });
                          })()}
                        </select>
                        {modelsUpdatedMessage && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                            {modelsUpdatedMessage}
                          </p>
                        )}
                      </div>
                      {localProvider === 'opencode' ? (
                        <OpenCodeAuthCard compact onAuthSuccess={() => { fetchAllProvidersModels(true).catch(() => {}); }} />
                      ) : localProvider === 'gemini' ? (
                        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-[11px] text-emerald-800 dark:text-emerald-200">
                          يتم تشغيل Google Gemini عبر الخادم بشكل آمن من إعدادات الأسرار.
                        </div>
                      ) : AI_PROVIDERS[localProvider]?.keyName ? (
                        <div>
                          <label className="text-[11px] font-bold text-amber-800 dark:text-amber-300 block mb-1">مفتاح API لـ {AI_PROVIDERS[localProvider].name}</label>
                          <input 
                            type="password"
                            value={localApiKey}
                            onChange={(e) => handleApiKeyChange(e.target.value)}
                            placeholder="أدخل المفتاح هنا..."
                            className="w-full p-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-[#171412] text-amber-950 dark:text-amber-100 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500"
                            dir="ltr"
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="h-px bg-amber-200/20" />

                  {/* Persistent Memory */}
                  {localStorage.getItem('ai_context_memory') && (
                    <div className="space-y-4">
                      <h4 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                        <Book size={16} />
                        آخر ما تصفحته (الذاكرة)
                      </h4>
                      <div className="p-4 bg-amber-50 dark:bg-amber-900/10 rounded-2xl border border-amber-200/30 text-xs space-y-3 shadow-sm">
                        {(() => {
                          try {
                            const mem = JSON.parse(localStorage.getItem('ai_context_memory') || '{}');
                            return (
                              <>
                                <div className="flex justify-between text-amber-900 dark:text-amber-100 font-bold text-sm">
                                  <span>{getSurahDisplayName(mem.surah)}</span>
                                  {mem.ayah && <span>آية {mem.ayah}</span>}
                                </div>
                                {mem.text && <p className="text-amber-700 dark:text-amber-400 line-clamp-2 italic leading-relaxed">"{mem.text}"</p>}
                                {mem.tafsir && (
                                  <div className="pt-2 border-t border-amber-200/20">
                                    <span className="font-bold block mb-1 text-amber-800 dark:text-amber-300">آخر تفسير اطلعت عليه:</span>
                                    <p className="line-clamp-3 opacity-80 leading-relaxed">{mem.tafsir}</p>
                                  </div>
                                )}
                                <button 
                                  onClick={() => {
                                    let prompt = `حدثني عن ${getSurahDisplayName(mem.surah)}`;
                                    if (mem.ayah) prompt += ` آية ${mem.ayah}`;
                                    prompt += ` التي كنت أقرأها مؤخراً.`;
                                    handleSend(prompt);
                                    setShowHistory(false);
                                  }}
                                  className="w-full mt-2 py-2 bg-amber-600 text-white rounded-xl hover:bg-amber-700 transition-all shadow-md shadow-amber-600/20 font-bold"
                                >
                                  اسأل المساعد عن هذا السياق
                                </button>
                              </>
                            );
                          } catch (e) {
                            console.error("Failed to render context memory:", e);
                            return null;
                          }
                        })()}
                      </div>
                    </div>
                  )}

                  <div className="h-px bg-amber-200/20" />

                  {/* History List */}
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">المحادثات السابقة</h4>
                        <span className="text-[11px] font-mono tabular-nums text-amber-700/80 dark:text-amber-300/80">
                          ({messages.filter(m => m.role === 'user').length})
                        </span>
                      </div>
                      {messages.length > 0 && (
                        <button
                          onClick={clearHistory}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1 transition-colors"
                          title="مسح السجل"
                        >
                          <Trash2 size={13} />
                          <span>مسح</span>
                        </button>
                      )}
                    </div>

                    {messages.filter(m => m.role === 'user').length === 0 ? (
                      <div className="text-center py-8 px-3 rounded-xl border border-dashed border-amber-200/70 dark:border-amber-800/50 text-amber-700/70 dark:text-amber-300/70 text-xs">
                        لا يوجد سجل محادثات محفوظة بعد
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {messages.filter(m => m.role === 'user').map((m, i) => (
                          <button
                            key={m.id || i}
                            onClick={() => {
                              chatInputRef.current?.set(typeof m.content === 'string' ? m.content : JSON.stringify(m.content));
                              setShowHistory(false);
                            }}
                            className="w-full text-right p-2.5 rounded-xl bg-amber-50/60 dark:bg-[#24201c] hover:bg-amber-100/80 dark:hover:bg-amber-900/30 transition-colors border border-amber-200/50 dark:border-amber-800/40 flex items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-amber-950 dark:text-amber-100 line-clamp-1 flex-1">
                              {typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}
                            </span>
                            {m.timestamp && (
                              <span className="text-[10px] font-mono tabular-nums text-amber-700/70 dark:text-amber-300/70 shrink-0">
                                {new Date(m.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                    {messages.length > 0 && (
                      <div className="pt-2">
                        <button
                          onClick={clearHistory}
                          className="w-full flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200/70 dark:border-red-800/40 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors text-xs font-bold"
                        >
                          <Trash size={14} />
                          <span>مسح سجل المحادثات</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Unified Compact Header & Tabs */}
          <div className="border-b border-amber-200/60 dark:border-amber-800/50 bg-white/95 dark:bg-[#171412]/95 backdrop-blur-md relative z-20 shrink-0">
            <div className="px-2.5 sm:px-3.5 py-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white shadow-xs shrink-0">
                  <Sparkles size={14} />
                </div>
                <div className="min-w-0 flex items-baseline gap-1.5">
                  <h2 className="font-bold text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-tight font-kufi whitespace-nowrap">المساعد الذكي</h2>
                  <p className="text-[10px] text-sky-700 dark:text-sky-400 font-semibold truncate hidden sm:block">
                    {AI_PROVIDERS[localProvider]?.name || localProvider}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button 
                  onClick={() => setShowHistory(!showHistory)}
                  className={`px-2 py-1 rounded-lg transition-all flex items-center gap-1 text-[11px] font-bold whitespace-nowrap ${showHistory ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100' : 'hover:bg-sky-50 dark:hover:bg-sky-900/30 text-sky-700 dark:text-sky-300'}`}
                  title="السجل والإعدادات"
                >
                  <Settings2 size={14} />
                  <span className="hidden sm:inline">الإعدادات</span>
                </button>

                {/* Action Menu (Dropdown) */}
                <div className="relative">
                  <button
                    onClick={() => setShowMenu(prev => !prev)}
                    className="p-1.5 hover:bg-sky-50 dark:hover:bg-sky-900/30 rounded-lg transition-colors text-sky-700 dark:text-sky-300"
                  >
                    <MoreVertical size={15} />
                  </button>
                  {showMenu && (
                    <div className="absolute top-full left-0 mt-1 w-40 bg-white dark:bg-[#24201c] border border-amber-200 dark:border-amber-800 shadow-xl rounded-xl overflow-hidden py-1 z-50">
                      <button 
                        onClick={() => { 
                          setMessages([]); 
                          localStorage.removeItem('ai_chat_history'); 
                          setShowMenu(false);
                        }}
                        className="w-full text-right px-3 py-1.5 text-xs hover:bg-amber-50 dark:hover:bg-amber-900/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-bold"
                      >
                        <MessageSquare size={13} /> محادثة جديدة
                      </button>
                      {!isFullScreen && (
                        <button 
                          onClick={() => { 
                            setMessages([]); 
                            setShowMenu(false);
                          }}
                          className="w-full text-right px-3 py-1.5 text-xs hover:bg-amber-50 dark:hover:bg-amber-900/20 text-rose-600 dark:text-rose-400 flex items-center gap-2 font-bold"
                        >
                          <RotateCcw size={13} /> تفريغ المحادثة
                        </button>
                      )}
                      {isFullScreen && (
                        <button 
                          onClick={() => { 
                            setIsZenMode(!isZenMode);
                            setShowMenu(false);
                          }}
                          className="w-full text-right px-3 py-1.5 text-xs hover:bg-amber-50 dark:hover:bg-amber-900/20 text-sky-600 dark:text-sky-300 flex items-center gap-2 font-bold"
                        >
                          <MonitorPlay size={13} /> {isZenMode ? "إلغاء وضع التركيز" : "وضع التركيز"}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {!isFullScreen && (
                  <button 
                    onClick={onClose}
                    className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors text-rose-500 bg-rose-50/50 dark:bg-rose-950/30"
                    title="إغلاق"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {!isZenMode && (
              <div className="px-2.5 sm:px-3.5 pb-1.5 grid grid-cols-5 gap-1">
                <button 
                  onClick={() => setActiveTab('chat')}
                  className={`py-1 px-1 rounded-lg transition-all flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${activeTab === 'chat' ? 'bg-amber-600 text-white shadow-xs' : 'bg-amber-50/70 dark:bg-[#24201c] text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/30'}`}
                >
                  <MessageSquare size={12} />
                  <span>المحادثة</span>
                </button>
                <button 
                  onClick={() => setActiveTab('opencode')}
                  className={`py-1 px-1 rounded-lg transition-all flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${activeTab === 'opencode' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50'}`}
                >
                  <Terminal size={12} />
                  <span>OpenCode</span>
                </button>
                <button 
                  onClick={() => setActiveTab('shared')}
                  className={`py-1 px-1 rounded-lg transition-all flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${activeTab === 'shared' ? 'bg-teal-700 text-white shadow-xs' : 'bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-950/50'}`}
                >
                  <Bookmark size={12} />
                  <span>المساحة{sharedCount > 0 ? ` (${sharedCount})` : ''}</span>
                </button>
                <button 
                  onClick={() => setActiveTab('image')}
                  className={`py-1 px-1 rounded-lg transition-all flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${activeTab === 'image' ? 'bg-amber-600 text-white shadow-xs' : 'bg-amber-50/70 dark:bg-[#24201c] text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/30'}`}
                >
                  <Palette size={12} />
                  <span>الصور</span>
                </button>
                <button 
                  onClick={() => setActiveTab('alphagenome')}
                  className={`py-1 px-1 rounded-lg transition-all flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${activeTab === 'alphagenome' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50'}`}
                >
                  <Dna size={12} />
                  <span>المختبر الطبي</span>
                </button>
              </div>
            )}
          </div>

          {/* Chat Area */}
          {quotaError && (
            <div className="absolute top-4 left-4 right-4 bg-amber-500 text-white p-4 rounded-lg shadow-lg z-50 text-center">
              {quotaError}
            </div>
          )}

          {/* Global AIHub Permissions & Device Access Bar across ALL tabs (سماح / دائماً / رفض) */}
          <div className="px-2 sm:px-3 pt-1.5 z-20 shrink-0 empty:hidden">
            <OpenCodePermissionsBanner compact showDeviceStrip />
          </div>

          {activeTab === 'chat' ? (
            <div className="flex-1 overflow-hidden flex flex-col relative">
              {/* Scroll Progress Bar */}
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-100/20 dark:bg-amber-900/10 z-20">
                <motion.div 
                  className="h-full bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.5)]"
                  style={{ width: `${scrollProgress}%` }}
                  transition={{ type: 'spring', damping: 20, stiffness: 100 }}
                />
              </div>
              
              {/* Live OpenCode Concurrent Session Bar inside Chat when OpenCode is selected */}
              {localProvider === 'opencode' && openCodeLiveStatus && (
                <div className="px-3 py-1.5 bg-emerald-50/90 dark:bg-emerald-950/35 border-b border-emerald-200/70 dark:border-emerald-800/40 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="font-bold text-emerald-900 dark:text-emerald-200 shrink-0">
                      OpenCode ({openCodeLiveStatus.mode === 'embedded-runtime' ? 'مدمج' : openCodeLiveStatus.apiVersion}):
                    </span>
                    <a
                      href={openCodeLiveStatus.sessionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="font-mono text-emerald-700 dark:text-emerald-300 underline truncate max-w-[200px] sm:max-w-xs"
                      title={openCodeLiveStatus.sessionUrl}
                    >
                      {openCodeLiveStatus.sessionUrl}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('opencode')}
                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 shrink-0"
                  >
                    <Terminal size={10} />
                    الكونسول الكامل
                  </button>
                </div>
              )}

              {/* Messages */}
              <div 
                ref={scrollRef} 
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto p-2 sm:p-4 space-y-2.5 custom-scrollbar relative"
              >
                {messages.length === 0 && (
                  <div className="min-h-full flex flex-col items-center justify-center text-center space-y-4 p-2 sm:p-4">
                    <motion.div 
                      initial={{ scale: 0.94, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="space-y-2.5"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white mx-auto shadow-md shadow-sky-500/20">
                        <Sparkles size={22} />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg dark:text-amber-100 font-kufi">المساعد الذكي</h3>
                        <p className="text-xs text-amber-800/75 dark:text-amber-300/75 max-w-xs mx-auto mt-1">
                          مساعدك في الأبحاث القرآنية والتفسير والعلوم
                        </p>
                      </div>
                    </motion.div>

                    <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(() => {
                        const contextSuggestions = [];
                        if (currentContext?.surah && !currentContext.ayah) {
                          contextSuggestions.push(
                            { category: 'تدبر', text: `لخص لي سورة ${currentContext.surah}`, icon: <BookOpen size={14} /> },
                            { category: 'تفسير', text: `مقاصد سورة ${currentContext.surah}`, icon: <Lightbulb size={14} /> }
                          );
                        } else if (currentContext?.surah && currentContext.ayah) {
                          contextSuggestions.push(
                            { category: 'تفسير', text: `اشرح لي الآية ${currentContext.ayah} من سورة ${currentContext.surah}`, icon: <BookOpen size={14} /> },
                            { category: 'تدبر', text: `الدروس المستفادة من هذه الآية`, icon: <Lightbulb size={14} /> }
                          );
                        }
                        
                        const displaySuggestions = [...contextSuggestions, ...shuffledSuggestions].slice(0, 4);

                        return displaySuggestions.map((suggestion, idx) => (
                          <motion.button
                            key={idx}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.04 }}
                            onClick={() => handleSend(suggestion.text)}
                            className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-sky-50/70 dark:bg-white/5 border border-sky-200/60 dark:border-white/10 hover:border-sky-400 dark:hover:border-sky-500/50 hover:bg-white dark:hover:bg-white/10 text-sky-950 dark:text-sky-100 transition-all text-right text-xs font-medium shadow-xs"
                          >
                            <span className="text-sky-600 dark:text-sky-400 shrink-0">
                              {suggestion.icon}
                            </span>
                            <span className="line-clamp-2 leading-snug">{suggestion.text}</span>
                          </motion.button>
                        ));
                      })()}
                    </div>

                    <div className="px-3.5 py-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/20 border border-sky-200/50 dark:border-sky-900/35 max-w-xl w-full flex items-center gap-2 text-right">
                      <Lightbulb size={14} className="text-sky-600 dark:text-sky-400 shrink-0" />
                      <p className="text-xs text-sky-900/85 dark:text-sky-200/85 leading-relaxed">
                        <span className="font-bold">حكمة اليوم: </span>
                        «العلم صيد والكتابة قيده، قيد صيودك بالحبال الواثقة.»
                      </p>
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}
                  >
                    {m.type === 'event' ? (
                      <div className="w-full flex justify-center my-2">
                        <div className="flex items-center gap-2 px-4 py-1.5 bg-amber-50/80 dark:bg-black/30 backdrop-blur-md border border-amber-200/40 dark:border-white/10 rounded-full text-xs text-amber-800 dark:text-amber-300 font-medium">
                          {m.eventIconName === 'book' ? <Book size={12} className="text-emerald-500" /> : 
                           m.eventIconName === 'sparkles' ? <Sparkles size={12} className="text-amber-500" /> : 
                           <History size={12} />}
                          {typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}
                        </div>
                      </div>
                    ) : (
                      <div className={`p-2.5 sm:p-4 rounded-2xl shadow-sm relative group transition-all hover:shadow-md ${
                        m.role === 'user' 
                          ? 'bg-gradient-to-br from-amber-500 to-amber-600 dark:from-amber-600 dark:to-amber-800 text-white rounded-tr-none max-w-[90%] sm:max-w-[85%] border border-amber-400/30 dark:border-amber-500/20' 
                          : 'bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-xl text-amber-950 dark:text-amber-50 border border-amber-100 dark:border-white/10 rounded-tl-none max-w-[98%] sm:max-w-[94%] shadow-sm'
                      }`}>
                        {m.role === 'assistant' && m.thinking && (
                          <details className="mb-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 overflow-hidden group/think" dir="rtl">
                            <summary className="flex items-center justify-between px-4 py-2 cursor-pointer select-none text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100/50 dark:hover:bg-amber-900/30 transition-colors">
                              <span className="flex items-center gap-2">
                                <Lightbulb size={13} className="text-amber-600 dark:text-amber-400" />
                                سير التفكير العميق
                              </span>
                              <ChevronDown size={13} className="transition-transform group-open/think:rotate-180" />
                            </summary>
                            <div className="px-4 py-2.5 text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/80 border-t border-amber-200/50 dark:border-amber-800/30 whitespace-pre-wrap max-h-56 overflow-y-auto custom-scrollbar">
                              {m.thinking}
                            </div>
                          </details>
                        )}

                        {m.role === 'assistant' && m.parts && m.parts.filter(p => p.type === 'tool').length > 0 && (
                          <div className="mb-3 space-y-1.5" dir="rtl">
                            {m.parts.filter(p => p.type === 'tool').map((tp) => (
                              <details
                                key={tp.id}
                                className="rounded-xl bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 text-xs overflow-hidden"
                              >
                                <summary className="px-3 py-1.5 cursor-pointer select-none flex items-center justify-between gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                                  <span className="flex items-center gap-1.5">
                                    <Terminal size={12} className="text-emerald-600 dark:text-emerald-400" />
                                    <span dir="ltr" className="font-mono">{tp.tool || 'tool'}</span>
                                    {tp.state?.title && <span className="opacity-75 font-normal">— {tp.state.title}</span>}
                                  </span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-200/60 dark:bg-emerald-900/60">
                                    {tp.state?.status || 'completed'}
                                  </span>
                                </summary>
                                {(tp.state?.output || tp.state?.error) && (
                                  <pre dir="ltr" className="px-3 py-2 text-[10px] font-mono bg-black/5 dark:bg-black/30 overflow-x-auto max-h-40 whitespace-pre-wrap">
                                    {tp.state?.error || tp.state?.output}
                                  </pre>
                                )}
                              </details>
                            ))}
                          </div>
                        )}

                        <div className={`prose prose-sm max-w-none font-vazir leading-relaxed message-bubble ${m.role === 'user' ? 'text-white prose-invert' : 'dark:prose-invert'}`}>
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}</ReactMarkdown>
                        </div>

                        <RichMediaPreview content={typeof m.content === 'string' ? m.content : JSON.stringify(m.content)} variant="midad" />
                        <MessageAttachmentChips attachments={m.attachments} />

                        {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-amber-100/60 dark:border-white/10" dir="rtl">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-2">
                              <Globe size={13} />
                              <span>المصادر من الويب ({m.sources.length})</span>
                            </div>
                            <div className="grid grid-cols-1 gap-2">
                              {m.sources.map((source, sIdx) => (
                                <a
                                  key={`${source.url}-${sIdx}`}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40 hover:border-emerald-400 transition-all text-right group/src"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 truncate group-hover/src:underline">{source.title}</div>
                                    {source.snippet && <p className="text-[10px] text-emerald-800/70 dark:text-emerald-300/70 line-clamp-1 mt-0.5">{source.snippet}</p>}
                                  </div>
                                  <ExternalLink size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        <div className={`flex flex-wrap items-center justify-between gap-1.5 mt-2 pt-1.5 border-t ${m.role === 'user' ? 'border-white/20' : 'border-amber-100/50 dark:border-white/10'} transition-opacity duration-200`}>
                          <div className={`flex flex-wrap items-center rounded-lg px-1 py-0.5 border backdrop-blur-md gap-0.5 ${m.role === 'user' ? 'bg-black/20 border-white/10' : 'bg-amber-50/80 dark:bg-black/20 border-amber-100/50 dark:border-white/5'}`}>
                            <button onClick={() => copyToClipboard(m.content)} className={`p-1.5 rounded-lg transition-colors ${m.role === 'user' ? 'hover:bg-white/20 text-white/90' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`} title="نسخ">
                              <Copy size={13} />
                            </button>
                            {navigator.share && (
                              <button 
                                onClick={() => shareMessage(m.content)} 
                                className={`p-1.5 rounded-lg transition-colors ${m.role === 'user' ? 'hover:bg-white/20 text-white/90' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`} 
                                title="مشاركة"
                              >
                                <Share2 size={13} />
                              </button>
                            )}
                            <button 
                              onClick={() => window.dispatchEvent(new CustomEvent('open_spiritual_vision', { detail: { text: m.content } }))}
                              className={`p-1.5 rounded-lg transition-colors ${m.role === 'user' ? 'hover:bg-white/20 text-white/90' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`} 
                              title="رؤية بصرية"
                            >
                              <ImageIcon size={13} />
                            </button>
                            <button 
                              onClick={() => window.dispatchEvent(new CustomEvent('open_typecast', { detail: { text: m.content } }))}
                              className={`p-1.5 rounded-lg transition-colors ${m.role === 'user' ? 'hover:bg-white/20 text-white/90' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`} 
                              title="Typecast توليد صوت"
                            >
                              <AudioLines size={13} />
                            </button>
                            {m.role === 'assistant' && (
                              <>
                                <div className="w-px h-3.5 bg-amber-200 dark:bg-amber-800 mx-0.5"></div>
                                <button 
                                  onClick={() => handleAIRecitation(m.id, m.content)} 
                                  className={`p-1.5 rounded-lg transition-colors ${speakingId === m.id ? 'bg-amber-600 text-white animate-pulse' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`}
                                  title={speakingId === m.id ? "إيقاف مؤقت" : "تلاوة ذكية"}
                                >
                                  {isGeneratingAudio === m.id ? <Loader2 size={13} className="animate-spin" /> : speakingId === m.id ? <SquareIcon size={13} /> : <Volume2 size={13} />}
                                </button>
                                <button 
                                  onClick={() => audioUrls[m.id] ? downloadAudioFile(m.id) : handleAIRecitation(m.id, m.content)}
                                  className={`p-1.5 rounded-lg transition-colors ${audioUrls[m.id] ? 'bg-emerald-500 text-white' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`}
                                  title={audioUrls[m.id] ? "تنزيل التلاوة (MP3)" : "توليد وتنزيل التلاوة"}
                                >
                                  <Download size={13} />
                                </button>
                                <button onClick={() => regenerateMessage(messages.indexOf(m))} className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors" title="إعادة توليد">
                                  <RefreshCw size={13} />
                                </button>
                              </>
                            )}
                            <div className="w-px h-3.5 bg-amber-200 dark:bg-amber-800 mx-0.5"></div>
                            <button onClick={() => deleteMessage(m.id)} className="p-1.5 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/50 text-red-500 transition-colors" title="حذف">
                              <Trash size={13} />
                            </button>
                            <ReadAloud 
                              text={m.content} 
                              className="gap-0.5"
                              iconSize={13}
                              buttonClassName={`p-1.5 rounded-lg transition-colors ${m.role === 'user' ? 'hover:bg-white/20 text-white/90' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`}
                            />
                          </div>
                          
                          <div className="flex items-center gap-2 text-[10px] opacity-65 px-1">
                            {m.role === 'assistant' && m.model && (
                              <span className="flex items-center gap-1 font-mono tracking-tight">
                                <Cpu size={10} />
                                {m.model}
                              </span>
                            )}
                            <span>{new Date(m.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                ))}
                
                {isLoading && (
                  <div className="flex justify-end">
                    <div className="bg-white dark:bg-[#1c1917] border border-amber-200/20 p-4 rounded-2xl rounded-tl-none shadow-sm">
                      <div className="flex gap-1">
                        <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1 }} className="w-2 h-2 bg-amber-400 rounded-full" />
                        <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-2 h-2 bg-amber-500 rounded-full" />
                        <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-2 h-2 bg-amber-600 rounded-full" />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />

                {/* Scroll to Bottom Button */}
                <AnimatePresence>
                  {showScrollButton && (
                    <motion.button
                      initial={{ opacity: 0, y: 10, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.8 }}
                      onClick={() => scrollToBottom('smooth')}
                      className="sticky bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-sky-600 text-white shadow-md hover:bg-sky-700 transition-all z-50 flex items-center gap-1 font-bold text-[11px]"
                    >
                      <ArrowDown size={13} />
                      <span>رسائل جديدة</span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : activeTab === 'opencode' ? (
            <OpenCodeConsolePanel />
          ) : activeTab === 'shared' ? (
            <OpenCodeSharedSpacePanel
              activeModel={localProvider === 'opencode' ? (selectedModel.split('|')[1] || 'big-pickle') : 'big-pickle'}
              onMessageCountChange={setSharedCount}
            />
          ) : activeTab === 'image' ? (
            <div className="flex-1 p-3 sm:p-4 overflow-y-auto">
              <ImageGenerator />
            </div>
          ) : (
            <AlphaGenomePanel />
          )}

          {activeTab === 'chat' && (
            /* Compact Input Area */
            <div className={`p-1.5 sm:p-2 border-t border-amber-200/40 dark:border-amber-800/40 bg-amber-50/40 dark:bg-[#171412]/90 backdrop-blur-md relative z-10 ${isFullScreen ? 'max-w-4xl mx-auto w-full' : ''}`}>
              {/* Context Badge */}
              {currentContext?.surah && (
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium bg-amber-100/80 dark:bg-amber-900/40 px-2 py-0.5 rounded-md text-amber-900 dark:text-amber-200 border border-amber-200/40">
                  <Book size={11} />
                  <span>سياق البحث: {getSurahDisplayName(currentContext.surah)}، آية {currentContext.ayah}</span>
                </div>
              )}

              {/* Background OpenCode Controls */}
              {((isLoading && localProvider === 'opencode') || bgTasks.some(t => t.status === 'running')) && (
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-emerald-50/95 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 text-[10px]">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <Loader2 size={11} className="animate-spin text-emerald-600" />
                    مهام الخلفية ({bgTasks.filter(t => t.status === 'running').length})
                  </span>
                  <div className="flex items-center gap-1">
                    {isLoading && localProvider === 'opencode' && (
                      <>
                        <button
                          type="button"
                          onClick={handleDetachToBackground}
                          className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold flex items-center gap-1"
                        >
                          <Layers size={10} /> متابعة في الخلفية
                        </button>
                        <button
                          type="button"
                          onClick={handleStopOpenCodeStream}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold"
                        >
                          إيقاف
                        </button>
                      </>
                    )}
                    {!isLoading && bgTasks.filter(t => t.status === 'running').slice(0, 1).map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => void cancelOpenCodeTask(t.id).then(() => listOpenCodeTasks().then(setBgTasks)).catch(() => {})}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold"
                      >
                        إيقاف
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Suggestions */}
              <div className="flex gap-1 overflow-x-auto pb-1 hide-scrollbar scroll-smooth">
                {localProvider === 'opencode' && !isLoading && (
                  <button
                    type="button"
                    onClick={() => void handleSendToBackground()}
                    className="shrink-0 flex items-center gap-1 px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold whitespace-nowrap"
                  >
                    <Play size={11} /> تشغيل في الخلفية
                  </button>
                )}
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(s.prompt)}
                    className="shrink-0 flex items-center gap-1 px-2 py-0.5 bg-white/90 dark:bg-[#24201c] border border-amber-200/60 dark:border-amber-800/40 rounded-lg text-[11px] font-medium whitespace-nowrap hover:bg-amber-50 dark:hover:bg-amber-900/30 hover:border-amber-400/60 transition-colors text-amber-900 dark:text-amber-200"
                  >
                    {s.icon}
                    {s.text}
                  </button>
                ))}
              </div>

              <ChatInput 
                ref={chatInputRef}
                onSendMessage={handleSend}
                isLoading={isLoading}
                enableWebSearch={enableWebSearch}
                onToggleWebSearch={() => setEnableWebSearch(prev => !prev)}
                enableDeepThinking={enableDeepThinking}
                onToggleDeepThinking={() => setEnableDeepThinking(prev => !prev)}
                attachments={fileUploads.attachments}
                uploading={fileUploads.uploading}
                isUploadingFiles={fileUploads.isUploading}
                defaultFileMode={fileUploads.defaultMode}
                onChangeDefaultFileMode={fileUploads.setDefaultMode}
                onFilesSelected={(files) => void fileUploads.handleFilesSelected(files)}
                onToggleAttachmentMode={fileUploads.toggleAttachmentMode}
                onRemoveAttachment={fileUploads.removeAttachment}
                uploadError={fileUploads.uploadError}
                onClearUploadError={() => fileUploads.setUploadError(null)}
              />
            </div>
          )}

          <audio 
            ref={audioRef} 
            onEnded={() => setSpeakingId(null)} 
            onPause={() => setSpeakingId(null)}
            className="hidden" 
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
