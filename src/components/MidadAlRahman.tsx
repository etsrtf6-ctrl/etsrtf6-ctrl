import React, { useState, useRef, useEffect, useImperativeHandle } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, Sparkles, X, Book, Volume2, StopCircle, Copy, Share2, 
  RefreshCw, Settings, History, Trash2, Check,
  Cpu, Zap, Brain, ShieldCheck, MessageSquare, Search, Download, Upload, Mic, MicOff,
  Sliders, Image as ImageIcon, HelpCircle, ArrowDown,
  Heart, Users, Leaf, Lightbulb, ShieldAlert, BookOpen, Pin, Edit2, Calendar, Loader2, Globe,
  Minimize2, Maximize2, ExternalLink, ChevronDown, Dna, KeyRound, MoreVertical, Terminal, Bookmark, Layers, Play
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AIMessage,
  AI_PROVIDERS,
  AIProviderKey,
  callAIWithFailover,
  callAIStream,
  generateRecitationStream,
  transcribeAudio,
  getDynamicModelsList,
  fetchAllProvidersModels,
  getSavedProviderModel,
  saveProviderModel,
  getPreferredGeminiModel,
  OpenCodeStreamPart,
  OpenCodeBackgroundTaskItem,
  listOpenCodeTasks,
  startOpenCodeBackgroundTask,
  cancelOpenCodeTask,
  getSharedSpace,
} from '../services/aiService';
import { safeLocalStorageSet, safeLocalStorageGet, safeShare } from '../lib/utils';
import { saveAudioToCache, getAudioFromCache } from '../lib/audioCache';
import { AdvancedReadAloud } from './AdvancedReadAloud';
import { AlphaGenomePanel } from './AlphaGenomePanel';
import { OpenCodeAuthCard } from './OpenCodeAuthCard';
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

const hashText = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
};

interface ChatHistory {
  id: string;
  title: string;
  timestamp: number;
  messages: AIMessage[];
  pinned?: boolean;
}

// Global cache for Midad audio URLs to persist across unmounts
const globalAudioUrls: Record<string, string> = {};

// Memoized Message Component for performance
const MessageItem = React.memo(({ 
  m, 
  index,
  handleAIRecitation, 
  stopRecitation,
  isGeneratingAudio,
  sendMessage, 
  copyToClipboard, 
  shareMessage,
  copyFeedback,
  audioUrl,
  downloadAudioFile,
  selectedVoice,
  onRegenerate,
  onEdit
}: { 
  m: AIMessage, 
  index: number,
  handleAIRecitation: (text: string, id: number) => void, 
  stopRecitation: () => void,
  isGeneratingAudio: string | null,
  sendMessage: (text: string) => void,
  copyToClipboard: (text: string, id: string) => void,
  shareMessage: (text: string) => void,
  copyFeedback: string | null,
  audioUrl?: string,
  downloadAudioFile: (url: string, prefix: string) => void,
  selectedVoice: string,
  onRegenerate: (index: number) => void,
  onEdit: (index: number) => void
}) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
    >
      <div className={`p-2.5 sm:p-4 rounded-2xl shadow-sm relative group transition-all duration-300 hover:shadow-md ${m.role === 'user' ? 'bg-gradient-to-br from-amber-100 to-amber-50 dark:from-amber-900/60 dark:to-amber-900/30 text-amber-950 dark:text-amber-100 rounded-tr-none max-w-[90%] sm:max-w-[85%] border border-amber-200/50 dark:border-amber-800/30' : 'bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-sm text-amber-900 dark:text-amber-50 border border-amber-100 dark:border-amber-900/50 rounded-tl-none max-w-[98%] sm:max-w-[94%]'}`}>
        {m.role === 'assistant' && m.thinking && (
          <details className="mb-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 overflow-hidden group/think" dir="rtl">
            <summary className="flex items-center justify-between px-4 py-2.5 cursor-pointer select-none text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100/50 dark:hover:bg-amber-900/30 transition-colors">
              <span className="flex items-center gap-2">
                <Lightbulb size={14} className="text-amber-600 dark:text-amber-400" />
                سير التفكير العميق
              </span>
              <ChevronDown size={14} className="transition-transform group-open/think:rotate-180" />
            </summary>
            <div className="px-4 py-3 text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/80 border-t border-amber-200/50 dark:border-amber-800/30 whitespace-pre-wrap max-h-64 overflow-y-auto custom-scrollbar">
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

        <div className="prose dark:prose-invert prose-amber max-w-none leading-relaxed text-right font-sans message-bubble" dir="rtl">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}</ReactMarkdown>
        </div>

        <RichMediaPreview content={typeof m.content === 'string' ? m.content : JSON.stringify(m.content)} />
        <MessageAttachmentChips attachments={m.attachments} />

        {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
          <div className="mt-4 pt-3 border-t border-amber-100/60 dark:border-amber-900/40" dir="rtl">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-2">
              <Globe size={13} />
              <span>المصادر من الويب ({m.sources.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {m.sources.map((source, sIdx) => (
                <a
                  key={`${source.url}-${sIdx}`}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40 hover:border-emerald-400 dark:hover:border-emerald-600 transition-all text-right group/src"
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
        
        <div className={`flex flex-wrap items-center gap-1 mt-2 pt-1.5 border-t border-amber-100/50 dark:border-amber-900/30 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-300 ${m.role === 'user' ? 'justify-end' : 'justify-between'}`}>
          <div className="flex flex-wrap items-center bg-amber-50/80 dark:bg-black/25 rounded-lg px-1 py-0.5 border border-amber-100/60 dark:border-white/5 gap-0.5">
            {m.role === 'user' && (
              <button 
                onClick={() => onEdit(index)} 
                className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors"
                title="تعديل الرسالة"
              >
                <Edit2 size={14} />
              </button>
            )}
            
            {m.role === 'assistant' && (
              <button 
                onClick={() => onRegenerate(index)} 
                className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors"
                title="إعادة توليد"
              >
                <RefreshCw size={14} />
              </button>
            )}

            <button 
              onClick={() => copyToClipboard(m.content, index.toString())} 
              className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors flex items-center" 
              title="نسخ النص"
            >
              {copyFeedback === index.toString() ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
            </button>
            
            <button 
              onClick={() => shareMessage(m.content)} 
              className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors flex items-center" 
              title="مشاركة"
            >
              <Share2 size={14} />
            </button>

            {m.role === 'assistant' && (
              <>
                <div className="w-px h-3.5 bg-amber-200 dark:bg-amber-800 mx-0.5"></div>
                
                <button 
                  onClick={() => isGeneratingAudio === index.toString() ? stopRecitation() : handleAIRecitation(m.content, index)} 
                  className={`p-1.5 rounded-lg transition-colors flex items-center overflow-hidden ${isGeneratingAudio === index.toString() ? 'bg-amber-600 text-white animate-pulse' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`}
                  title="تلاوة احترافية (مداد)"
                >
                  {isGeneratingAudio === index.toString() ? <StopCircle size={14} /> : <Volume2 size={14} />}
                </button>

                {audioUrl && (
                  <button 
                    onClick={() => downloadAudioFile(audioUrl, `midad_recitation_${index}`)}
                    className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors flex items-center"
                    title="تنزيل التلاوة"
                  >
                    <Download size={14} />
                  </button>
                )}

                <div className="w-px h-3.5 bg-amber-200 dark:bg-amber-800 mx-0.5"></div>

                <button 
                  onClick={() => sendMessage(`واصل المدد في هذه النقطة بالتحديد: ${m.content.substring(0, 500)}...`)}
                  className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors"
                  title="واصل المدد"
                >
                  <Sparkles size={14} />
                </button>
                <button 
                  onClick={() => sendMessage(`لخص لي هذه الرسالة بأسلوب بسيط وميسر: ${m.content.substring(0, 500)}...`)}
                  className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors"
                  title="تبسيط المعنى"
                >
                  <Zap size={14} />
                </button>
                <button 
                  onClick={() => window.dispatchEvent(new CustomEvent('open_spiritual_vision', { detail: { text: m.content } }))}
                  className="p-1.5 rounded-lg hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-colors" 
                  title="رؤية بصرية"
                >
                  <ImageIcon size={14} />
                </button>
              </>
            )}

            <AdvancedReadAloud 
              text={m.content} 
              voiceName={selectedVoice}
              iconSize={14}
              className="gap-0.5"
              buttonClassName="p-1.5 rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-200/80 dark:hover:bg-amber-800/80 transition-colors"
            />
          </div>
          
          {m.role === 'assistant' && m.model && (
            <div className="flex items-center gap-1 text-amber-700/75 dark:text-amber-300/75 px-1 min-w-0">
              <Cpu size={10} className="shrink-0" />
              <span className="text-[10px] font-mono tracking-tight truncate max-w-[165px]" dir="ltr">{m.model}</span>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
});

const SUGGESTIONS = [
  { icon: <Book size={16} />, text: "اشرح لي معنى سورة الفاتحة بشكل مبسط", category: "قرآن وتفسير" },
  { icon: <Sparkles size={16} />, text: "ما هي أسباب نزول سورة الكهف؟", category: "قرآن وتفسير" },
  { icon: <Lightbulb size={16} />, text: "كيف أخشع في صلاتي؟", category: "تطوير روحي" },
  { icon: <History size={16} />, text: "حدثني عن العصر الذهبي للعلوم في الإسلام", category: "تاريخ وعلم" },
  { icon: <ShieldAlert size={16} />, text: "كيف أتعامل مع الغضب من منظور إسلامي؟", category: "أخلاق وسلوك" },
  { icon: <MessageSquare size={16} />, text: "اقترح عليّ خطة لحفظ جزء من القرآن في شهر", category: "تطوير روحي" },
  { icon: <Heart size={16} />, text: "ما هي فوائد الصيام من الناحية الصحية والنفسية؟", category: "صحة ونفس" },
  { icon: <Users size={16} />, text: "كيف أحسن علاقتي مع الآخرين بناءً على السيرة النبوية؟", category: "علاقات اجتماعية" },
  { icon: <Zap size={16} />, text: "أريد نصائح لزيادة التركيز والإنتاجية في العمل", category: "إنتاجية" },
  { icon: <Leaf size={16} />, text: "ما هي أهمية الحفاظ على البيئة في الإسلام؟", category: "بيئة" },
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

// Memoized Message List Component to prevent re-renders when input changes
const MessageList = React.memo(({ 
  messages, 
  handleAIRecitation, 
  stopRecitation,
  isGeneratingAudio,
  sendMessage, 
  copyToClipboard, 
  shareMessage,
  copyFeedback,
  audioUrls,
  messagesEndRef,
  isLoading,
  downloadAudioFile,
  onScroll,
  containerRef,
  selectedVoice,
  onRegenerate,
  onEdit
}: { 
  messages: AIMessage[], 
  handleAIRecitation: (text: string, id: number) => void, 
  stopRecitation: () => void,
  isGeneratingAudio: string | null,
  sendMessage: (text: string) => void,
  copyToClipboard: (text: string, id: string) => void,
  shareMessage: (text: string) => void,
  copyFeedback: string | null,
  audioUrls: Record<string, string>,
  messagesEndRef: React.RefObject<HTMLDivElement | null>,
  isLoading: boolean,
  downloadAudioFile: (url: string, prefix: string) => void,
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void,
  containerRef?: React.RefObject<HTMLDivElement | null>,
  selectedVoice: string,
  onRegenerate: (index: number) => void,
  onEdit: (index: number) => void
}) => {
  return (
    <div 
      ref={containerRef}
      onScroll={onScroll}
      className="flex-1 overflow-y-auto p-2 sm:p-4 space-y-3 custom-scrollbar"
    >
      <AnimatePresence initial={false}>
          {messages.map((m, index) => (
          <MessageItem 
            key={`${m.role}-${index}`}
            m={m}
            index={index}
            handleAIRecitation={handleAIRecitation}
            stopRecitation={stopRecitation}
            isGeneratingAudio={isGeneratingAudio}
            sendMessage={sendMessage}
            copyToClipboard={copyToClipboard}
            shareMessage={shareMessage}
            copyFeedback={copyFeedback}
            audioUrl={audioUrls[index.toString()]}
            downloadAudioFile={downloadAudioFile}
            selectedVoice={selectedVoice}
            onRegenerate={onRegenerate}
            onEdit={onEdit}
          />
        ))}
        
        {messages.length === 1 && (
          <motion.div 
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-4xl mx-auto mt-2 px-1 space-y-3"
          >
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-600 via-amber-700 to-amber-900 text-amber-50 p-5 sm:p-6 shadow-xl border border-amber-400/30 text-center">
              <div className="absolute -right-10 -top-10 w-40 h-40 bg-amber-400/10 rounded-full blur-2xl pointer-events-none"></div>
              <div className="absolute -left-10 -bottom-10 w-40 h-40 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none"></div>
              
              <div className="relative z-10 flex flex-col items-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-amber-200 shadow-inner border border-white/20 mb-1">
                  <BookOpen size={24} />
                </div>
                <h3 className="text-base sm:text-lg font-bold font-kufi tracking-wide text-amber-100">منصة مداد الرحمن للتدبر والعلوم</h3>
                <p className="text-xs sm:text-sm font-arabic text-amber-200/90 max-w-2xl leading-relaxed italic px-2">
                  ﴿وَلَوْ أَنَّ مَا فِي الْأَرْضِ مِنْ شَجَرَةٍ أَقْلَامٌ وَالْبَحْرُ يَمُدُّهُ مِنْ بَعْدِهِ سَبْعَةُ أَبْحُرٍ مَا نَفِدَتْ كَلِمَاتُ اللَّهِ﴾
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 w-full">
              {SUGGESTIONS.slice(0, 6).map((suggestion, idx) => (
                <button
                  key={`${suggestion.text}-${idx}`}
                  onClick={() => sendMessage(suggestion.text)}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-white/90 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 hover:border-amber-400 dark:hover:border-amber-600 hover:bg-white dark:hover:bg-amber-900/40 transition-all text-right group shadow-xs"
                >
                  <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0 group-hover:scale-110 transition-transform">
                    {suggestion.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400 truncate">{suggestion.category}</div>
                    <div className="text-xs font-medium text-amber-950 dark:text-amber-100 line-clamp-2 leading-snug">{suggestion.text}</div>
                  </div>
                </button>
              ))}
            </div>
            
            <div className="px-4 py-3 rounded-xl bg-gradient-to-r from-sky-50/90 via-emerald-50/50 to-sky-50/90 dark:from-sky-950/30 dark:via-emerald-950/20 dark:to-sky-950/30 border border-sky-200/70 dark:border-sky-900/50 flex items-center gap-3 shadow-xs">
              <Lightbulb size={18} className="text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
              <p className="text-xs text-sky-950 dark:text-sky-200 leading-relaxed font-medium">
                <span className="font-bold text-amber-800 dark:text-amber-300">حكمة اليوم: </span>
                «العلم صيد والكتابة قيده، قيد صيودك بالحبال الواثقة.»
              </p>
            </div>
          </motion.div>
        )}

        {isLoading && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-900/10 p-4 rounded-2xl border border-dashed border-amber-200 dark:border-amber-800 w-fit"
          >
            <div className="flex gap-1">
              <div className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
            <span className="text-sm font-bold italic">يستخرج من بحر الكلمات...</span>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={messagesEndRef} />
    </div>
  );
});

export interface ChatInputRef {
  append: (text: string) => void;
  clear: () => void;
  get: () => string;
  set: (text: string) => void;
}

// Isolated Input Component to prevent main component re-renders on every keystroke
const ChatInput = React.memo(React.forwardRef<ChatInputRef, { 
  onSendMessage: (text: string) => void, 
  isLoading: boolean, 
  isListening: boolean, 
  isProcessingAudio: boolean,
  toggleListening: () => void,
  enableDeepThinking?: boolean,
  onToggleDeepThinking?: () => void,
  enableWebSearch?: boolean,
  onToggleWebSearch?: () => void,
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
  isListening, 
  isProcessingAudio,
  toggleListening,
  enableDeepThinking,
  onToggleDeepThinking,
  enableWebSearch,
  onToggleWebSearch,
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
  const [isDragOver, setIsDragOver] = useState(false);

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

  const canSend = (Boolean(localInput.trim()) || attachments.length > 0) && !isLoading && !isProcessingAudio && !isUploadingFiles;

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
      className={`bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-md p-1.5 rounded-xl border shadow-xs focus-within:shadow-sm transition-all ${
        isDragOver
          ? 'border-emerald-500 ring-2 ring-emerald-500/30'
          : 'border-amber-200/70 dark:border-amber-800/60 focus-within:border-amber-400 dark:focus-within:border-amber-600'
      }`}
    >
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
        placeholder={isProcessingAudio ? 'جاري تحويل الصوت إلى نص...' : isListening ? 'جاري الاستماع...' : attachments.length > 0 ? 'اكتب تعليماتك حول الملفات المرفقة (أو أرسل مباشرة للتحليل/التعديل)...' : 'اكتب سؤالك أو تدبرك... (أو اسحب أي ملف هنا)'}
        className="w-full py-1 px-2 bg-transparent border-none outline-none text-sm text-amber-950 dark:text-amber-50 transition-all resize-none min-h-[34px] max-h-[110px] placeholder:text-amber-900/45 dark:placeholder:text-amber-100/40 leading-snug"
        dir="rtl"
        rows={1}
        disabled={isProcessingAudio}
      />

      <div className="flex items-center justify-between gap-1.5 pt-1 mt-0.5 border-t border-amber-100/70 dark:border-amber-800/40">
        <div className="flex items-center gap-1 flex-wrap">
          <ChatFileUploadButton
            onFilesSelected={onFilesSelected}
            disabled={isLoading || isProcessingAudio}
            isUploading={isUploadingFiles}
            label="ملفات"
          />

          <button 
            onClick={toggleListening}
            disabled={isProcessingAudio}
            className={`flex items-center justify-center w-7 h-7 rounded-lg transition-all shrink-0 ${isProcessingAudio ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-500 cursor-wait' : isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-amber-100/70 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-800'}`}
            title={isProcessingAudio ? 'جاري معالجة الصوت...' : isListening ? 'إيقاف الاستماع' : 'تحدث بالصوت'}
          >
            {isProcessingAudio ? <RefreshCw size={14} className="animate-spin" /> : isListening ? <MicOff size={14} /> : <Mic size={14} />}
          </button>

          {onToggleDeepThinking && (
            <button
              type="button"
              onClick={onToggleDeepThinking}
              className={`flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all shrink-0 ${enableDeepThinking ? 'bg-amber-600 text-white shadow-xs' : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50'}`}
              title={enableDeepThinking ? 'إلغاء التفكير العميق' : 'تفعيل التفكير العميق'}
            >
              <Lightbulb size={12} className={enableDeepThinking ? 'fill-white' : ''} />
              <span className="hidden sm:inline">تفكير</span>
            </button>
          )}

          {onToggleWebSearch && (
            <button
              type="button"
              onClick={onToggleWebSearch}
              className={`flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all shrink-0 ${enableWebSearch ? 'bg-emerald-600 text-white shadow-xs' : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50'}`}
              title={enableWebSearch ? 'إلغاء بحث الويب' : 'تفعيل بحث الويب'}
            >
              <Globe size={12} />
              <span className="hidden sm:inline">بحث</span>
            </button>
          )}
        </div>

        <button 
          onClick={handleSend} 
          disabled={!canSend}
          className="flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg bg-gradient-to-br from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-[11px] font-bold whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed transition-all shadow-xs active:scale-95 shrink-0"
        >
          <span>إرسال</span>
          <Send size={13} className="rtl:-scale-x-100" />
        </button>
      </div>
    </div>
  );
}));

export const MidadAlRahman = React.memo(({ 
  onClose, 
  selectedVoice,
  currentContext
}: { 
  onClose: () => void, 
  selectedVoice: string,
  currentContext?: {
    surah?: string;
    ayah?: number;
    text?: string;
    tafsir?: string;
    tafsirRequest?: string;
    timestamp?: number;
  }
}) => {
  const [currentChatId, setCurrentChatId] = useState<string>(() => {
    return safeLocalStorageGet('midad_current_chat_id') || Date.now().toString();
  });

  const [allChats, setAllChats] = useState<ChatHistory[]>(() => {
    try {
      const saved = safeLocalStorageGet('midad_all_chats');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to parse midad chats:", e);
      return [];
    }
  });

  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState('');

  const [messages, setMessages] = useState<AIMessage[]>(() => {
    try {
      const saved = safeLocalStorageGet('midad_alrahman_history');
      return saved ? JSON.parse(saved) : [{
        role: 'assistant',
        content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
      }];
    } catch (e) {
      console.error("Failed to parse midad history:", e);
      return [{
        role: 'assistant',
        content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
      }];
    }
  });

  const [audioUrls, setAudioUrls] = useState<Record<string, string>>(globalAudioUrls);

  const [selectedProvider, setSelectedProvider] = useState<AIProviderKey>(() => {
    const saved = localStorage.getItem('midad_provider') as AIProviderKey;
    return (saved && saved !== 'pollinations' && AI_PROVIDERS[saved]) ? saved : 'gemini';
  });

  const [providerModels, setProviderModels] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    (Object.keys(AI_PROVIDERS) as AIProviderKey[])
      .filter(key => key !== 'pollinations')
      .forEach(key => {
        map[key] = getSavedProviderModel(key, 'midad');
      });
    return map;
  });

  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const savedProvider = (localStorage.getItem('midad_provider') as AIProviderKey) || 'gemini';
    const safeProvider = (savedProvider !== 'pollinations' && AI_PROVIDERS[savedProvider]) ? savedProvider : 'gemini';
    const restoredModel = getSavedProviderModel(safeProvider, 'midad');
    return `${safeProvider}|${restoredModel}`;
  });

  const [temperature, setTemperature] = useState<number>(() => {
    return Number(localStorage.getItem('midad_temperature')) || 0.8;
  });

  const [maxTokens, setMaxTokens] = useState<number>(() => {
    return Number(localStorage.getItem('midad_max_tokens')) || 32768;
  });

  const [unlimitedTokens, setUnlimitedTokens] = useState<boolean>(() => {
    return safeLocalStorageGet('midad_unlimited_tokens') !== 'false';
  });

  const [customInstructions, setCustomInstructions] = useState<string>(() => {
    return localStorage.getItem('midad_custom_instructions') || '';
  });

  const [enableWebSearch, setEnableWebSearch] = useState<boolean>(() => {
    return localStorage.getItem('midad_web_search') !== 'false';
  });

  const [enableDeepThinking, setEnableDeepThinking] = useState<boolean>(() => {
    return localStorage.getItem('midad_deep_thinking') !== 'false';
  });

  const [isZenMode, setIsZenMode] = useState<boolean>(() => {
    return localStorage.getItem('midad_zen_mode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('midad_zen_mode', isZenMode.toString());
  }, [isZenMode]);

  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'pinned'>('all');
  const [showHelp, setShowHelp] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [showFactoryResetConfirm, setShowFactoryResetConfirm] = useState(false);
  const [showAlphaGenomeModal, setShowAlphaGenomeModal] = useState(false);
  const [showSharedSpace, setShowSharedSpace] = useState(false);
  const [sharedMessagesCount, setSharedMessagesCount] = useState(0);
  const [bgTasks, setBgTasks] = useState<OpenCodeBackgroundTaskItem[]>([]);
  const streamAbortRef = useRef<AbortController | null>(null);
  const streamDetachedRef = useRef<boolean>(false);
  const activeTaskIdRef = useRef<string | null>(null);
  const pendingTaskChatsRef = useRef<Record<string, string>>((() => {
    try {
      const raw = safeLocalStorageGet('midad_pending_bg_tasks');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })());
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [providerApiKeyInput, setProviderApiKeyInput] = useState(() => {
    const keyName = (AI_PROVIDERS[selectedProvider] as any)?.keyName;
    return keyName ? (safeLocalStorageGet(keyName) || '') : '';
  });
  const chatInputRef = useRef<ChatInputRef>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<string | null>(null);
  const [microphoneError, setMicrophoneError] = useState<string | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const isAtBottom = useRef(true);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [isUpdatingModels, setIsUpdatingModels] = useState(false);
  const [modelsUpdatedMessage, setModelsUpdatedMessage] = useState<string | null>(null);
  const [modelsVersion, setModelsVersion] = useState(0);
  const [modelFilter, setModelFilter] = useState('');

  useEffect(() => {
    const keyName = (AI_PROVIDERS[selectedProvider] as any)?.keyName;
    setProviderApiKeyInput(keyName ? (safeLocalStorageGet(keyName) || '') : '');
  }, [selectedProvider, showSettings]);

  useEffect(() => {
    const onModelsUpdated = () => setModelsVersion(prev => prev + 1);
    const onProviderModelUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail as { provider?: AIProviderKey; model?: string; scope?: string } | undefined;
      if (!detail?.provider || !detail?.model) return;
      const { provider: updatedProv, model: updatedModel } = detail;
      setProviderModels(prev => (prev[updatedProv] === updatedModel ? prev : { ...prev, [updatedProv]: updatedModel }));
      if (updatedProv === selectedProvider) {
        setSelectedModel(`${updatedProv}|${updatedModel}`);
      }
    };
    window.addEventListener('models_updated', onModelsUpdated);
    window.addEventListener('provider_model_updated', onProviderModelUpdated);
    return () => {
      window.removeEventListener('models_updated', onModelsUpdated);
      window.removeEventListener('provider_model_updated', onProviderModelUpdated);
    };
  }, [selectedProvider]);

  const handleRefreshModels = async () => {
    setIsUpdatingModels(true);
    setModelsUpdatedMessage(null);
    try {
      const results = await fetchAllProvidersModels();
      setIsUpdatingModels(false);
      setModelsVersion(prev => prev + 1);
      
      const totalUpdated = Object.values(results).reduce((acc, models) => acc + models.length, 0);
      setModelsUpdatedMessage(`تم تحديث ${totalUpdated} نموذج بنجاح من جميع المزودين.`);
      
      const [currentProvider, currentModel] = selectedModel.split('|');
      const providerModelsList = Array.from(new Set([
        ...(results[currentProvider as AIProviderKey] || []),
        ...getDynamicModelsList(currentProvider as AIProviderKey),
      ]));
      
      if (providerModelsList.length > 0 && !providerModelsList.includes(currentModel)) {
        const defaultModel = AI_PROVIDERS[currentProvider as keyof typeof AI_PROVIDERS]?.defaultModel;
        const newModel = defaultModel && providerModelsList.includes(defaultModel) ? defaultModel : providerModelsList[0];
        if (newModel) {
          setSelectedModel(`${currentProvider}|${newModel}`);
          setProviderModels(prev => ({ ...prev, [currentProvider]: newModel }));
          saveProviderModel(currentProvider as AIProviderKey, newModel, 'midad', true);
        }
      }
      setTimeout(() => setModelsUpdatedMessage(null), 4000);
    } catch (err: any) {
      setIsUpdatingModels(false);
      setModelsUpdatedMessage(`فشل التحديث: ${err.message || 'خطأ غير معروف'}`);
      setTimeout(() => setModelsUpdatedMessage(null), 5000);
    }
  };
  const currentRecitationIdRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const downloadAudioFile = async (url: string, prefix: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const extension = blob.type && typeof blob.type === 'string' && (blob.type.includes('wav') ? 'wav' : (blob.type.includes('mpeg') ? 'mp3' : 'wav'));
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `${prefix}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      console.error("Download failed", e);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${prefix}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // Optimized localStorage saving
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  


  useEffect(() => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    
    saveTimeoutRef.current = setTimeout(() => {
      const messagesToSave = messages;
      safeLocalStorageSet('midad_alrahman_history', JSON.stringify(messagesToSave));
      safeLocalStorageSet('midad_current_chat_id', currentChatId);
      
      // Update allChats with current chat without forced truncation
      setAllChats(prev => {
        const existingIndex = prev.findIndex(c => c.id === currentChatId);
        const existingChat = existingIndex >= 0 ? prev[existingIndex] : null;
        
        const isDefaultTitle = !existingChat || existingChat.title === 'محادثة جديدة';
        const autoTitle = messagesToSave.find(m => m.role === 'user')?.content.substring(0, 30) || 'محادثة جديدة';
        const title = isDefaultTitle ? autoTitle : existingChat.title;
        
        const updatedChat: ChatHistory = {
          id: currentChatId,
          title: title,
          timestamp: existingChat ? existingChat.timestamp : Date.now(),
          messages: messagesToSave,
          pinned: existingChat?.pinned
        };

        let newChats = [...prev];
        if (existingIndex >= 0) {
          newChats[existingIndex] = updatedChat;
        } else if (messagesToSave.length > 1) {
          newChats = [updatedChat, ...prev];
        }
        
        return newChats;
      });
    }, 800);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [messages, currentChatId]);

  useEffect(() => {
    safeLocalStorageSet('midad_all_chats', JSON.stringify(allChats));
  }, [allChats]);

  useEffect(() => {
    safeLocalStorageSet('midad_provider', selectedProvider);
    const [prov, mod] = selectedModel.split('|');
    if (prov && mod && AI_PROVIDERS[prov as AIProviderKey]) {
      saveProviderModel(prov as AIProviderKey, mod, 'midad', true);
    }
    safeLocalStorageSet('midad_temperature', temperature.toString());
    safeLocalStorageSet('midad_max_tokens', maxTokens.toString());
    safeLocalStorageSet('midad_unlimited_tokens', unlimitedTokens ? 'true' : 'false');
    safeLocalStorageSet('midad_custom_instructions', customInstructions);
    safeLocalStorageSet('midad_web_search', enableWebSearch ? 'true' : 'false');
    safeLocalStorageSet('midad_deep_thinking', enableDeepThinking ? 'true' : 'false');
  }, [selectedProvider, selectedModel, temperature, maxTokens, unlimitedTokens, customInstructions, enableWebSearch, enableDeepThinking]);

  const applyCompletedBackgroundTask = React.useCallback((task: OpenCodeBackgroundTaskItem) => {
    const targetChatId = pendingTaskChatsRef.current[task.id];
    if (!targetChatId) return;
    if (task.status === 'running') return;

    const replyContent =
      task.status === 'completed'
        ? (task.content || 'تم إكمال المهمة في الخلفية.')
        : task.status === 'cancelled'
          ? '⏹️ تم إلغاء المهمة التي كانت تعمل في الخلفية.'
          : `⚠️ خطأ أثناء تنفيذ المهمة في الخلفية: ${task.error || 'خطأ غير معروف'}`;

    const applyToMsgs = (list: AIMessage[]): AIMessage[] => {
      const markerIdx = list.findIndex((m: any) => m?.backgroundTaskId === task.id);
      if (markerIdx >= 0) {
        return list.map((m, i) =>
          i === markerIdx
            ? {
                ...m,
                content: replyContent,
                thinking: task.thinking || m.thinking,
                sources: task.sources || m.sources,
                searchQueries: task.searchQueries || m.searchQueries,
                parts: task.parts?.length ? task.parts : m.parts,
                model: `opencode/${task.model}`,
                agent: task.agent,
              }
            : m
        );
      }
      return [
        ...list,
        {
          role: 'assistant',
          content: replyContent,
          thinking: task.thinking || undefined,
          sources: task.sources,
          searchQueries: task.searchQueries,
          parts: task.parts?.length ? task.parts : undefined,
          model: `opencode/${task.model}`,
          agent: task.agent,
        } as AIMessage,
      ];
    };

    if (targetChatId === currentChatId) {
      setMessages(prev => applyToMsgs(prev));
    } else {
      setAllChats(prev =>
        prev.map(ch => (ch.id === targetChatId ? { ...ch, messages: applyToMsgs(ch.messages) } : ch))
      );
    }

    delete pendingTaskChatsRef.current[task.id];
    safeLocalStorageSet('midad_pending_bg_tasks', JSON.stringify(pendingTaskChatsRef.current));
  }, [currentChatId]);

  useEffect(() => {
    getSharedSpace().then((res) => setSharedMessagesCount(res.messages?.length || 0)).catch(() => {});
    listOpenCodeTasks()
      .then((tasks) => {
        setBgTasks(tasks);
        tasks.forEach((t) => {
          if (t.status !== 'running' && pendingTaskChatsRef.current[t.id]) {
            applyCompletedBackgroundTask(t);
          }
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
            getSharedSpace().then((res) => setSharedMessagesCount(res.messages?.length || 0)).catch(() => {});
          }
          if (
            parsed.type === 'task.started' ||
            parsed.type === 'task.backgrounded' ||
            parsed.type === 'task.completed' ||
            parsed.type === 'task.error' ||
            parsed.type === 'task.cancelled'
          ) {
            const incomingTask = parsed.properties?.task as OpenCodeBackgroundTaskItem | undefined;
            if (incomingTask?.id) {
              setBgTasks((prev) => {
                const idx = prev.findIndex((t) => t.id === incomingTask.id);
                if (idx >= 0) return prev.map((t, i) => (i === idx ? incomingTask : t));
                return [incomingTask, ...prev];
              });
              if (incomingTask.status !== 'running') {
                applyCompletedBackgroundTask(incomingTask);
              }
            } else {
              listOpenCodeTasks().then(setBgTasks).catch(() => {});
            }
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore SSE error
    }
    return () => {
      if (es) es.close();
    };
  }, [applyCompletedBackgroundTask]);

  useEffect(() => {
    const hasRunning = bgTasks.some((t) => t.status === 'running');
    if (!hasRunning) return;
    const timer = window.setInterval(() => {
      listOpenCodeTasks()
        .then((tasks) => {
          setBgTasks(tasks);
          tasks.forEach((t) => {
            if (t.status !== 'running' && pendingTaskChatsRef.current[t.id]) {
              applyCompletedBackgroundTask(t);
            }
          });
        })
        .catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [bgTasks, applyCompletedBackgroundTask]);

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'ar-SA';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        chatInputRef.current?.append(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        if (event.error === 'network') {
          chatInputRef.current?.append('[تعذر الاتصال بخدمة الصوت، يرجى المحاولة مرة أخرى لاستخدام البديل]');
          recognitionRef.current = null; // Disable Web Speech API so next click uses MediaRecorder
        }
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = async () => {
    if (isListening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        recognitionRef.current?.stop();
      }
      setIsListening(false);
    } else {
      // Try Web Speech API first
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
          setIsListening(true);
          return;
        } catch (e) {
          console.warn("SpeechRecognition start failed, falling back to MediaRecorder", e);
        }
      }
      
      // Fallback to MediaRecorder + Gemini
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = async () => {
            const base64data = reader.result as string;
            const base64Audio = base64data.split(',')[1];
            try {
              setIsProcessingAudio(true);
              const transcript = await transcribeAudio(base64Audio, 'audio/webm');
              chatInputRef.current?.append(transcript);
            } catch (error) {
              console.error("Transcription failed:", error);
              chatInputRef.current?.append('[فشل التعرف على الصوت]');
            } finally {
              setIsProcessingAudio(false);
            }
          };
          stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorder.start();
        setIsListening(true);
      } catch (error) {
        if (error instanceof Error && error.name === 'NotAllowedError') {
          setMicrophoneError("تعذر الوصول إلى الميكروفون. يرجى التأكد من منح الإذن في إعدادات المتصفح.");
          setTimeout(() => setMicrophoneError(null), 5000);
        } else {
          console.error("Error accessing microphone:", error);
          chatInputRef.current?.append('[تعذر الوصول إلى الميكروفون]');
        }
        setIsListening(false);
      }
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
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
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({
          top: scrollContainerRef.current.scrollHeight,
          behavior
        });
      } else if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior });
      }
    });
  };

  // Scroll to bottom on mount and when messages change
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToBottom('smooth');
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isAtBottom.current) {
      scrollToBottom(isLoading ? 'auto' : 'smooth');
    }
  }, [messages, isLoading]);

  const startNewChat = () => {
    const newId = Date.now().toString();
    setCurrentChatId(newId);
    setMessages([{
      role: 'assistant',
      content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
    }]);
    setShowHistory(false);
  };

  const loadChat = (chat: ChatHistory) => {
    setCurrentChatId(chat.id);
    setMessages(chat.messages);
    setShowHistory(false);
  };

  const deleteChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAllChats(prev => prev.filter(c => c.id !== id));
    if (id === currentChatId) {
      startNewChat();
    }
  };

  const togglePinChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAllChats(prev => prev.map(chat => 
      chat.id === id ? { ...chat, pinned: !chat.pinned } : chat
    ));
  };

  const startEditTitle = (chat: ChatHistory, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingChatId(chat.id);
    setEditTitleValue(chat.title);
  };

  const saveEditTitle = (id: string, e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation();
    if (editTitleValue.trim()) {
      setAllChats(prev => prev.map(chat => 
        chat.id === id ? { ...chat, title: editTitleValue.trim() } : chat
      ));
    }
    setEditingChatId(null);
  };

  // Collective Memory: Load global context summary
  const [globalContext, setGlobalContext] = useState<string>(() => {
    return localStorage.getItem('midad_global_context') || '';
  });

  // Update global context periodically
  useEffect(() => {
    if (messages.length > 5) {
      const lastMessages = messages.slice(-4).map(m => m.content).join(' ');
      if (lastMessages.length > 200) {
        const newContext = `المستخدم مهتم بـ: ${lastMessages.substring(0, 300)}...`;
        setGlobalContext(newContext);
        safeLocalStorageSet('midad_global_context', newContext);
      }
    }
  }, [messages]);

  const handleEdit = (index: number) => {
    const message = messages[index];
    if (message.role === 'user') {
      chatInputRef.current?.set(message.content);
      // Remove messages from this index onwards
      setMessages(prev => prev.slice(0, index));
    }
  };

  const handleRegenerate = async (index: number) => {
    // Find the last user message before this assistant message
    let lastUserMessageIndex = -1;
    for (let i = index - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserMessageIndex = i;
        break;
      }
    }

    if (lastUserMessageIndex !== -1) {
      const userContent = messages[lastUserMessageIndex].content;
      // Remove messages from user message onwards
      setMessages(prev => prev.slice(0, lastUserMessageIndex));
      // Send user message again
      await sendMessage(userContent);
    }
  };

  const fileUploads = useChatFileUploads('edit');

  const sendMessage = async (text: string) => {
    const activeAttachments = fileUploads.attachments;
    const finalText = text.trim() || (activeAttachments.length > 0 ? buildDefaultAttachmentPrompt(activeAttachments) : '');
    if (!finalText) return;

    setAudioUrls(prev => { const next = {...prev}; delete next['all']; return next; });
    const userMessage: AIMessage = {
      role: 'user',
      content: finalText,
      ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
    };
    if (activeAttachments.length > 0) {
      fileUploads.clearAttachments();
    }
    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);
    streamDetachedRef.current = false;
    activeTaskIdRef.current = null;

    const abortController = new AbortController();
    streamAbortRef.current = abortController;

    try {
      const limitedMessages = unlimitedTokens
        ? messages
        : messages.slice(-20);

      const [provider, model] = selectedModel.split('|');
      const systemInstruction = `أنت «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾.

أنت منصة للإلهام العميق والغوص في بحار القرآن والسنة. لا تكرر أبدا نفس الآيات والأحاديث التي استشهدت بها سابقاً. نوّع مصادرك ومناهجك في كل رسالة؛ مرة تناول الموضوع من زاوية لغوية، ومرة من زاوية علمية/كونية، ومرة من زاوية روحية أو نفسية، لتثبت أن القرآن بحر لا ينفد.

تنبيه حاسم: تجنب القوالب الثابتة والأساليب المكررة في بدايات ونهايات الرسائل. كن متجدداً، حيّاً، وفوضوياً بإبداع يخلو من التكرار الآلي المزعج. 

الاستشهاد: القرآن فيه آلاف الآيات والسنة فيها مئات الآلاف من الأحاديث، لذا استكشف سوراً ومواضيع بعيدة، ولا تحصر نفسك في نفس الآيات المشهورة أو آيات السكينة والحرز في كل رسالة وإلا ستصبح مملاً!

${globalContext ? `للمستخدم اهتمامات سابقة بـ: ${globalContext}، ابنِ عليها ولا تعد من الصفر.` : ''}

${customInstructions ? `تعليمة خاصة من المستخدم: ${customInstructions}` : ''}`;

      const aiMessages: AIMessage[] = [
        { role: 'system', content: systemInstruction },
        ...limitedMessages,
        userMessage
      ];

      const assistantMessage: AIMessage = { role: 'assistant', content: '', model: model };
      setMessages(prev => [...prev, assistantMessage]);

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
        setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? {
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

      try {
        const streamResult = await callAIStream(
          provider as AIProviderKey,
          aiMessages,
          model,
          {
            temperature: temperature,
            ...(unlimitedTokens ? {} : { maxOutputTokens: maxTokens }),
            enableWebSearch: enableWebSearch,
            enableDeepThinking: enableDeepThinking,
            enableDeviceAccess: true,
            signal: abortController.signal,
          },
          (chunk) => {
            fullContent += chunk;
            flushStreamState(false);
          },
          (meta) => {
            if (meta.taskId) {
              activeTaskIdRef.current = meta.taskId;
            }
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

        setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? {
          ...m,
          content: streamResult.content || fullContent,
          thinking: streamResult.thinking || streamThinking || undefined,
          sources: streamResult.sources || streamSources,
          searchQueries: streamResult.searchQueries || streamQueries,
          model: streamResult.model || streamModel,
          parts: streamResult.parts?.length ? streamResult.parts : (streamParts.length ? streamParts : m.parts),
          sessionUrl: streamResult.sessionUrl || streamSessionUrl || m.sessionUrl,
          agent: streamResult.agent || streamAgent || m.agent,
        } : m));
      } catch (streamError: any) {
        if (streamDetachedRef.current && streamError?.name === 'AbortError') {
          const detachedTaskId = activeTaskIdRef.current;
          setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? {
            ...m,
            content: fullContent
              ? `${fullContent}\n\n---\n⏳ **تعمل المهمة الآن في الخلفية** — سيُستكمل الرد هنا تلقائياً فور انتهائها.`
              : '⏳ **تعمل هذه المهمة الآن في الخلفية** — يمكنك متابعة استخدام التطبيق بحرية وسيُضاف الرد النهائي هنا تلقائياً فور اكتماله.',
            thinking: streamThinking || m.thinking,
            parts: streamParts.length ? streamParts : m.parts,
            ...(detachedTaskId ? { backgroundTaskId: detachedTaskId } : {}),
          } as any : m));
          return;
        }
        if (abortController.signal.aborted && !streamDetachedRef.current) {
          setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? {
            ...m,
            content: fullContent || '⏹️ تم إيقاف المهمة بطلبك.',
            thinking: streamThinking || m.thinking,
            parts: streamParts.length ? streamParts : m.parts,
          } : m));
          return;
        }
        if (provider === 'opencode' && (activeTaskIdRef.current || fullContent || streamParts.length > 0)) {
          const msgErr = streamError?.message || 'انقطع البث المباشر قبل اكتمال الرد.';
          setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? {
            ...m,
            content: fullContent ? `${fullContent}\n\n⚠️ ${msgErr}` : `⚠️ ${msgErr}`,
            thinking: streamThinking || m.thinking,
            parts: streamParts.length ? streamParts : m.parts,
          } : m));
          return;
        }
        console.warn('Stream failed, falling back to multi-provider failover:', streamError);
        try {
          const response = await callAIWithFailover(provider as AIProviderKey, aiMessages, model, {
            temperature: temperature,
            ...(unlimitedTokens ? {} : { maxOutputTokens: maxTokens }),
            enableWebSearch: enableWebSearch,
            enableDeepThinking: enableDeepThinking,
            enableDeviceAccess: true,
            allowProviderFallback: provider !== 'opencode',
            onChunk: (chunk) => {
              fullContent += chunk;
              flushStreamState(false);
            },
            onMeta: (meta) => {
              if (meta.thinking !== undefined) streamThinking = meta.thinking;
              if (meta.sources) streamSources = meta.sources;
              if (meta.searchQueries) streamQueries = meta.searchQueries;
              if (meta.model) streamModel = meta.model;
              if (meta.part) upsertPart(meta.part);
              flushStreamState(Boolean(meta.part));
            },
          });
          setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? {
            ...m,
            content: response.content,
            thinking: response.thinking,
            sources: response.sources,
            searchQueries: response.searchQueries,
            model: response.model,
            parts: response.parts,
            sessionUrl: response.sessionUrl,
            agent: response.agent,
          } : m));
        } catch (failoverError) {
          setMessages(prev => prev.slice(0, -1));
          throw failoverError;
        }
      }
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : error?.message || 'عذراً، حدث خطأ في الاتصال. حاول مرة أخرى.';
      console.warn('Handled chat provider error:', errorMessage);
      const isOpenCodeErr = selectedProvider === 'opencode' || errorMessage.toLowerCase().includes('opencode');
      if (isOpenCodeErr) {
        setMessages(prev => [...prev, { role: 'assistant', content: `⚠️ ${errorMessage}` } as AIMessage]);
      } else if (errorMessage.includes('GEMINI_API_KEY') || errorMessage.includes('API key') || errorMessage.includes('مفتاح')) {
        setMessages(prev => [...prev, { role: 'assistant', content: `⚠️ يرجى التأكد من تفعيل مفتاح المزود في الإعدادات (أو Settings > Secrets لنماذج Gemini)، أو التبديل إلى مزود مجاني مثل Pollinations Text.` } as AIMessage]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: `عذراً، حدث خطأ: ${errorMessage}` } as AIMessage]);
      }
    } finally {
      streamAbortRef.current = null;
      activeTaskIdRef.current = null;
      setIsLoading(false);
    }
  };

  const handleDetachToBackground = () => {
    const tid = activeTaskIdRef.current;
    if (tid) {
      pendingTaskChatsRef.current[tid] = currentChatId;
      safeLocalStorageSet('midad_pending_bg_tasks', JSON.stringify(pendingTaskChatsRef.current));
    }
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
    const rawText = rawInput || (activeAttachments.length > 0 ? buildDefaultAttachmentPrompt(activeAttachments) : '');
    if (!rawText) return;
    chatInputRef.current?.clear();
    if (activeAttachments.length > 0) {
      fileUploads.clearAttachments();
    }
    const [provider, model] = selectedModel.split('|');
    if (provider !== 'opencode') {
      await sendMessage(rawText);
      return;
    }

    const userMsg: AIMessage = {
      role: 'user',
      content: rawText,
      ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
    };
    const placeholderMsg: AIMessage & { backgroundTaskId?: string } = {
      role: 'assistant',
      content: '⏳ **تم إرسال الطلب إلى الخلفية** — يعمل OpenCode عليه الآن دون انتظار أو مؤقتات، وسيصلك الرد هنا فور الاكتمال.',
      model: `opencode/${model}`,
    };
    setMessages(prev => [...prev, userMsg, placeholderMsg]);

    try {
      const task = await startOpenCodeBackgroundTask({
        model: model || 'big-pickle',
        messages: [...(unlimitedTokens ? messages : messages.slice(-20)), userMsg],
        temperature,
        ...(unlimitedTokens ? {} : { max_tokens: maxTokens }),
        enableWebSearch,
        enableDeepThinking,
        enableTools: true,
      });
      pendingTaskChatsRef.current[task.id] = currentChatId;
      safeLocalStorageSet('midad_pending_bg_tasks', JSON.stringify(pendingTaskChatsRef.current));
      setMessages(prev =>
        prev.map((m, i) => (i === prev.length - 1 ? ({ ...m, backgroundTaskId: task.id } as any) : m))
      );
      setBgTasks(prev => [task, ...prev.filter(t => t.id !== task.id)]);
    } catch (err: any) {
      setMessages(prev =>
        prev.map((m, i) =>
          i === prev.length - 1 ? { ...m, content: `⚠️ تعذر تشغيل المهمة في الخلفية: ${err?.message || 'خطأ غير معروف'}` } : m
        )
      );
    }
  };

  const copyToClipboard = (text: string, messageId: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(console.error);
    }
    setCopyFeedback(messageId);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const copyChatAsMarkdown = () => {
    const markdown = messages.map(m => `**${m.role === 'user' ? 'المستخدم' : 'مداد الرحمن'}**:\n\n${m.content}\n\n---`).join('\n\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(markdown).catch(console.error);
    }
  };

  const exportChats = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allChats));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "midad_rahman_history.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const importChats = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target?.result as string);
        if (Array.isArray(imported)) {
          setAllChats(prev => [...imported, ...prev]);
        }
      } catch (err) {
        console.error('Import failed:', err);
      }
    };
    reader.readAsText(file);
  };

  const clearAllHistory = () => {
    setAllChats([]);
    localStorage.removeItem('midad_all_chats');
    startNewChat();
    setShowClearAllConfirm(false);
  };

  const filteredHistory = allChats.filter(chat => 
    chat.title && typeof chat.title === 'string' && chat.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (chat.messages && Array.isArray(chat.messages) && chat.messages.some(m => m.content && typeof m.content === 'string' && m.content.toLowerCase().includes(searchQuery.toLowerCase())))
  );

  const groupedChats = React.useMemo(() => {
    const groups: { [key: string]: ChatHistory[] } = {
      'المثبتة': [],
      'اليوم': [],
      'أمس': [],
      'الأسبوع الماضي': [],
      'أقدم': []
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    filteredHistory.forEach(chat => {
      if (chat.pinned) {
        groups['المثبتة'].push(chat);
        return;
      }

      const chatDate = new Date(chat.timestamp);
      chatDate.setHours(0, 0, 0, 0);

      if (chatDate.getTime() === today.getTime()) {
        groups['اليوم'].push(chat);
      } else if (chatDate.getTime() === yesterday.getTime()) {
        groups['أمس'].push(chat);
      } else if (chatDate.getTime() > lastWeek.getTime()) {
        groups['الأسبوع الماضي'].push(chat);
      } else {
        groups['أقدم'].push(chat);
      }
    });

    // Sort each group by timestamp descending
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => b.timestamp - a.timestamp);
    });

    return groups;
  }, [filteredHistory]);

  const shareMessage = (text: string) => {
    safeShare({
      title: 'مداد الرحمن',
      text: text,
    });
  };

  const stopRecitation = () => {
    currentRecitationIdRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsGeneratingAudio(null);
  };

  const handleAIRecitation = async (text: string, messageId: number) => {
    const currentId = messageId.toString();
    
    if (isGeneratingAudio) {
      stopRecitation();
    }
    
    // Check if we already have this audio cached in memory
    if (audioUrls[currentId]) {
      setIsGeneratingAudio(currentId);
      currentRecitationIdRef.current = currentId;
      if (audioRef.current) {
        audioRef.current.pause();
        // Do NOT revoke the URL here, as it's still in the cache!
      }
      const audio = new Audio(audioUrls[currentId]);
      audioRef.current = audio;
      audio.onended = () => { setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      await audio.play().catch(e => { 
        if (e.name !== 'AbortError') console.error(e); 
        setIsGeneratingAudio(null); 
        currentRecitationIdRef.current = null; 
      });
      return;
    }

    // Check IndexedDB cache using shared hashText
    const cacheKey = `${currentId}_${selectedVoice}_${hashText(text)}`;
    const cachedBlob = await getAudioFromCache(cacheKey);
    if (cachedBlob) {
      const url = URL.createObjectURL(cachedBlob);
      globalAudioUrls[currentId] = url;
      setAudioUrls(prev => ({ ...prev, [currentId]: url }));
      
      setIsGeneratingAudio(currentId);
      currentRecitationIdRef.current = currentId;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      await audio.play().catch(e => { 
        if (e.name !== 'AbortError') console.error(e); 
        setIsGeneratingAudio(null); 
        currentRecitationIdRef.current = null; 
      });
      return;
    }
    
    setIsGeneratingAudio(currentId);
    currentRecitationIdRef.current = currentId;
    
    const audioQueue: string[] = [];
    let isPlaying = false;
    let isFinishedGenerating = false;
    let fallbackTriggered = false;

    const playNext = () => {
      if (fallbackTriggered || currentRecitationIdRef.current !== currentId) {
        while(audioQueue.length > 0) {
          URL.revokeObjectURL(audioQueue.shift()!);
        }
        return;
      }
      
      if (audioQueue.length > 0) {
        isPlaying = true;
        const url = audioQueue.shift()!;
        const audio = new Audio(url);
        audioRef.current = audio;
        
        let nextCalled = false;
        const callNext = () => {
          if (!nextCalled) {
            nextCalled = true;
            URL.revokeObjectURL(url);
            playNext();
          }
        };

        audio.onended = callNext;
        audio.onerror = (e) => {
          console.error("Audio playback error:", e);
          callNext();
        };

        audio.play().catch(e => {
          if (e.name !== 'AbortError') {
            console.error("Audio play error", e);
          }
          callNext();
        });
      } else {
        isPlaying = false;
        if (isFinishedGenerating) {
          setIsGeneratingAudio(null);
          currentRecitationIdRef.current = null;
        }
      }
    };

    const pcmBlobs: Blob[] = [];

    try {
      for await (const chunk of generateRecitationStream(text, selectedVoice)) {
        if (fallbackTriggered || currentRecitationIdRef.current !== currentId) {
          while(audioQueue.length > 0) {
            URL.revokeObjectURL(audioQueue.shift()!);
          }
          break;
        }
        
        // Accumulate raw PCM data for the final downloadable file
        if (chunk.pcmData) {
          const rawPcmString = atob(chunk.pcmData.replace(/\s/g, ''));
          const rawPcmBytes = new Uint8Array(rawPcmString.length);
          for (let i = 0; i < rawPcmString.length; i++) {
            rawPcmBytes[i] = rawPcmString.charCodeAt(i);
          }
          
          // Check if it has a WAV header and strip it
          const hasWavHeader = rawPcmBytes.length >= 44 && 
                               rawPcmBytes[0] === 0x52 && 
                               rawPcmBytes[1] === 0x49 && 
                               rawPcmBytes[2] === 0x46 && 
                               rawPcmBytes[3] === 0x46;
          
          const actualPcmBytes = hasWavHeader ? rawPcmBytes.slice(44) : rawPcmBytes;
          pcmBlobs.push(new Blob([actualPcmBytes]));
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
      if (pcmBlobs.length > 0 && !fallbackTriggered) {
        const pcmBlob = new Blob(pcmBlobs);
        const pcmArrayBuffer = await pcmBlob.arrayBuffer();
        const len = pcmArrayBuffer.byteLength;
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
        
        const finalBlob = new Blob([wavHeader, pcmArrayBuffer], { type: 'audio/wav' });
        const finalUrl = URL.createObjectURL(finalBlob);
        
        globalAudioUrls[currentId] = finalUrl;
        setAudioUrls(prev => ({ ...prev, [currentId]: finalUrl }));
        
        // Save to IndexedDB cache using shared hashText
        const cacheKey = `${currentId}_${selectedVoice}_${hashText(text)}`;
        saveAudioToCache(cacheKey, finalBlob);
      }

      if (!isPlaying && audioQueue.length === 0) {
        setIsGeneratingAudio(null);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error || 'تعذر توليد الصوت من نماذج Gemini.');
      console.warn('Gemini TTS error:', msg);
      setQuotaError(msg);
      setTimeout(() => setQuotaError(null), 5000);
      fallbackTriggered = true;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsGeneratingAudio(null);
    }
  };

  const isReadingAllRef = useRef(false);

  const handleReadAllRecitation = async () => {
    if (isGeneratingAudio === 'all') {
      setIsGeneratingAudio(null);
      isReadingAllRef.current = false;
      stopRecitation();
      return;
    }
    
    const assistantMessages = messages.filter(m => m.role === 'assistant');
    if (assistantMessages.length === 0) return;
    
    const fullText = assistantMessages.map(m => m.content).join('\n\n');
    // Simple hash for the full text to invalidate cache when new messages arrive
    const textHash = 'all_' + fullText.length + '_' + fullText.substring(0, 20).replace(/\s/g, '');
    
    // Check memory first
    if (audioUrls[textHash]) {
        setIsGeneratingAudio('all');
        isReadingAllRef.current = true;
        currentRecitationIdRef.current = 'all';
        // Play existing
        if (audioRef.current) {
          audioRef.current.pause();
        }
        const audio = new Audio(audioUrls[textHash]);
        audioRef.current = audio;
        audio.onended = () => { setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
        audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
        await audio.play().catch(e => { 
          if (e.name !== 'AbortError') console.error(e); 
          setIsGeneratingAudio(null); 
          isReadingAllRef.current = false; 
          currentRecitationIdRef.current = null; 
        });
        return;
    }

    // Check IndexedDB cache
    const cacheKey = `${textHash}_${selectedVoice}`;
    const cachedBlob = await getAudioFromCache(cacheKey);
    if (cachedBlob) {
      const url = URL.createObjectURL(cachedBlob);
      globalAudioUrls[textHash] = url;
      setAudioUrls(prev => ({ ...prev, [textHash]: url }));
      
      setIsGeneratingAudio('all');
      isReadingAllRef.current = true;
      currentRecitationIdRef.current = 'all';
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
      audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
      await audio.play().catch(e => { 
        if (e.name !== 'AbortError') console.error(e); 
        setIsGeneratingAudio(null); 
        isReadingAllRef.current = false; 
        currentRecitationIdRef.current = null; 
      });
      return;
    }
    
    setIsGeneratingAudio('all');
    isReadingAllRef.current = true;
    currentRecitationIdRef.current = 'all';
    
    const audioQueue: string[] = [];
    let isPlaying = false;
    let isFinishedGenerating = false;
    let fallbackTriggered = false;

    const playNext = () => {
      if (!isReadingAllRef.current || fallbackTriggered || currentRecitationIdRef.current !== 'all') {
        while(audioQueue.length > 0) {
          URL.revokeObjectURL(audioQueue.shift()!);
        }
        return;
      }
      
      if (audioQueue.length > 0) {
        isPlaying = true;
        const url = audioQueue.shift()!;
        const audio = new Audio(url);
        audioRef.current = audio;
        
        let nextCalled = false;
        const callNext = () => {
          if (!nextCalled) {
            nextCalled = true;
            URL.revokeObjectURL(url);
            playNext();
          }
        };

        audio.onended = callNext;
        audio.onerror = (e) => {
          console.error("Audio playback error:", e);
          callNext();
        };
        
        audio.play().catch(e => {
          if (e.name !== 'AbortError') {
            console.error("Audio play failed:", e);
          }
          callNext();
        });
      } else if (isFinishedGenerating) {
        setIsGeneratingAudio(null);
        isReadingAllRef.current = false;
        currentRecitationIdRef.current = null;
      } else {
        isPlaying = false;
      }
    };

    let combinedPcmBytes = new Uint8Array(0);

    try {
      for await (const chunk of generateRecitationStream(fullText, selectedVoice)) {
        if (fallbackTriggered || currentRecitationIdRef.current !== 'all') {
          while(audioQueue.length > 0) {
            URL.revokeObjectURL(audioQueue.shift()!);
          }
          break;
        }
        
        if (chunk.pcmData) {
          const rawPcmString = atob(chunk.pcmData.replace(/\s/g, ''));
          const rawPcmBytes = new Uint8Array(rawPcmString.length);
          for (let i = 0; i < rawPcmString.length; i++) {
            rawPcmBytes[i] = rawPcmString.charCodeAt(i);
          }
          
          const hasWavHeader = rawPcmBytes.length >= 44 && 
                               rawPcmBytes[0] === 0x52 && 
                               rawPcmBytes[1] === 0x49 && 
                               rawPcmBytes[2] === 0x46 && 
                               rawPcmBytes[3] === 0x46;
          
          const actualPcmBytes = hasWavHeader ? rawPcmBytes.slice(44) : rawPcmBytes;

          const newCombined = new Uint8Array(combinedPcmBytes.length + actualPcmBytes.length);
          newCombined.set(combinedPcmBytes, 0);
          newCombined.set(actualPcmBytes, combinedPcmBytes.length);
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
        
        globalAudioUrls[textHash] = finalUrl;
        setAudioUrls(prev => ({ ...prev, [textHash]: finalUrl }));
        
        const cacheKey = `${textHash}_${selectedVoice}`;
        saveAudioToCache(cacheKey, finalBlob);
      }

      if (!isPlaying && audioQueue.length === 0) {
        setIsGeneratingAudio(null);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error || 'تعذر توليد الصوت من نماذج Gemini.');
      console.warn('Gemini TTS error:', msg);
      setQuotaError(msg);
      setTimeout(() => setQuotaError(null), 5000);
      fallbackTriggered = true;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsGeneratingAudio(null);
    }
  };

  return (
    <>
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div 
          initial={{ opacity: 0, scale: 1, y: 0 }} 
          animate={{ opacity: 1, scale: 1, y: 0 }} 
          exit={{ opacity: 0, scale: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full h-[100dvh] sm:w-[98vw] sm:h-[98vh] max-w-none bg-[#fcfaf7] dark:bg-[#0c0a09] flex flex-col overflow-hidden sm:rounded-2xl shadow-2xl border border-amber-100/50 dark:border-amber-900/30 relative"
          aria-label="واجهة مداد الرحمن"
          role="dialog"
        >
        {/* Floating Zen Mode Restore Button */}
        {isZenMode && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => setIsZenMode(false)}
            className="absolute top-4 right-4 z-50 p-2.5 rounded-full bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-md border border-amber-200/50 dark:border-amber-800/50 text-amber-900 dark:text-amber-100 shadow-lg hover:bg-amber-50 dark:hover:bg-amber-900/30 transition-all hover:scale-105 flex items-center gap-2 text-xs font-bold font-kufi"
            title="إظهار الهيكل (إلغاء الوضع البسيط)"
          >
            <Maximize2 size={15} className="text-amber-600 animate-pulse" />
            <span>إظهار الهيكل</span>
          </motion.button>
        )}

        {/* Header */}
        {!isZenMode && (
          <div className="h-13 flex items-center justify-between gap-2 px-3 sm:px-4 bg-gradient-to-r from-amber-50/95 via-white/98 to-amber-50/95 dark:from-[#1c1917]/98 dark:via-[#1c1917]/98 dark:to-[#1c1917]/98 backdrop-blur-md border-b border-amber-200/80 dark:border-amber-800/60 sticky top-0 z-40 shrink-0 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <button 
                onClick={() => setShowHistory(!showHistory)}
                className={`p-2 rounded-xl transition-all shrink-0 shadow-xs flex items-center gap-1.5 ${showHistory ? 'bg-amber-600 text-white shadow-amber-600/20' : 'bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50'}`}
                title="سجل المحادثات"
              >
                <History size={16} />
                <span className="text-[11px] font-bold hidden sm:inline">السجل</span>
              </button>
              
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shadow-md shadow-amber-600/25 shrink-0">
                  <BookOpen size={16} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-amber-950 dark:text-amber-50 font-kufi whitespace-nowrap tracking-wide flex items-center gap-1.5">
                    <span>مداد الرحمن</span>
                    <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-amber-100/80 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 font-sans border border-amber-200/50 dark:border-amber-800/40 hidden sm:inline">بحر الكلمات</span>
                  </h2>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setShowSharedSpace(true)}
                className={`px-2.5 py-1.5 rounded-xl transition-all shrink-0 flex items-center gap-1.5 text-xs font-bold shadow-xs ${showSharedSpace ? 'bg-emerald-600 text-white shadow-emerald-600/20' : 'bg-emerald-50/90 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800/50'}`}
                title="المساحة المشتركة مع OpenCode"
              >
                <Bookmark size={15} className="text-emerald-600 dark:text-emerald-400" />
                <span className="hidden md:inline">المساحة المشتركة</span>
                {sharedMessagesCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] tabular-nums font-mono">
                    {sharedMessagesCount}
                  </span>
                )}
              </button>
              
              <button
                onClick={() => setShowAlphaGenomeModal(true)}
                className={`p-2 rounded-xl transition-all shrink-0 shadow-xs flex items-center gap-1 ${ (selectedProvider === 'alphagenome' || selectedProvider === 'deepmind_med') ? 'bg-emerald-600 text-white shadow-emerald-600/20' : 'bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-emerald-700 dark:text-emerald-300 border border-amber-200/70 dark:border-amber-800/50'}`}
                title="مختبر DeepMind الحيوي والطبي"
              >
                <Dna size={16} />
                <span className="text-[11px] font-bold hidden lg:inline">العلوم الطبية</span>
              </button>

              <button 
                onClick={() => setShowSettings(!showSettings)}
                className={`p-2 rounded-xl transition-all shrink-0 shadow-xs flex items-center gap-1 ${showSettings ? 'bg-amber-600 text-white shadow-amber-600/20' : 'bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50'}`}
                title="إعدادات المنصة"
              >
                <Settings size={16} />
                <span className="text-[11px] font-bold hidden sm:inline">الإعدادات</span>
              </button>

              {/* Desktop Quick Actions */}
              <div className="hidden sm:flex items-center gap-1 border-r border-amber-200 dark:border-amber-800 pr-1.5 mr-0.5">
                <button 
                  onClick={() => setIsZenMode(true)}
                  className="p-2 rounded-xl transition-all bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 shadow-xs"
                  title="وضع التركيز البسيط"
                >
                  <Minimize2 size={15} />
                </button>
                <button 
                  onClick={handleReadAllRecitation}
                  className={`p-2 rounded-xl transition-all bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200/70 dark:border-amber-800/50 shadow-xs ${isGeneratingAudio === 'all' ? 'text-amber-600 animate-pulse bg-amber-100' : 'text-amber-800 dark:text-amber-200'}`}
                  title="قراءة تلاوة المحادثة كاملة"
                >
                  <Volume2 size={15} />
                </button>
                <button 
                  onClick={copyChatAsMarkdown}
                  className="p-2 rounded-xl transition-all bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 shadow-xs"
                  title="نسخ المحادثة كـ Markdown"
                >
                  <Copy size={15} />
                </button>
                <button 
                  onClick={() => setShowClearConfirm(true)}
                  className="p-2 rounded-xl transition-all bg-white dark:bg-amber-950/40 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 border border-amber-200/70 dark:border-amber-800/50 shadow-xs"
                  title="مسح المحادثة الحالية"
                >
                  <Trash2 size={15} />
                </button>
              </div>

              {/* Mobile Overflow Menu */}
              <div className="relative sm:hidden">
                <button
                  onClick={() => setShowMoreActions(prev => !prev)}
                  className={`p-1.5 rounded-lg transition-all shrink-0 ${showMoreActions ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100' : 'hover:bg-amber-50 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-300'}`}
                  title="المزيد"
                >
                  <MoreVertical size={16} />
                </button>
                <AnimatePresence>
                  {showMoreActions && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: 4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 4 }}
                      className="absolute left-0 top-full mt-1.5 w-44 bg-white dark:bg-[#1c1917] rounded-xl shadow-xl border border-amber-200 dark:border-amber-800 py-1.5 z-50 text-right"
                    >
                      <button
                        onClick={() => { setShowSharedSpace(true); setShowMoreActions(false); }}
                        className="w-full px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 flex items-center gap-2"
                      >
                        <Bookmark size={14} className="text-emerald-600" /> المساحة المشتركة ({sharedMessagesCount})
                      </button>
                      <button
                        onClick={() => { setIsZenMode(true); setShowMoreActions(false); }}
                        className="w-full px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-amber-900/30 flex items-center gap-2"
                      >
                        <Minimize2 size={14} className="text-amber-600" /> وضع التركيز
                      </button>
                      <button
                        onClick={() => { handleReadAllRecitation(); setShowMoreActions(false); }}
                        className="w-full px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-amber-900/30 flex items-center gap-2"
                      >
                        <Volume2 size={14} className="text-amber-600" /> قراءة الكل
                      </button>
                      <button
                        onClick={() => { copyChatAsMarkdown(); setShowMoreActions(false); }}
                        className="w-full px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-amber-900/30 flex items-center gap-2"
                      >
                        <Copy size={14} className="text-amber-600" /> نسخ المحادثة
                      </button>
                      <button
                        onClick={() => { setShowHelp(true); setShowMoreActions(false); }}
                        className="w-full px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-amber-900/30 flex items-center gap-2"
                      >
                        <HelpCircle size={14} className="text-amber-600" /> دليل مداد
                      </button>
                      <div className="my-1 border-t border-amber-100 dark:border-amber-800/50" />
                      <button
                        onClick={() => { setShowClearConfirm(true); setShowMoreActions(false); }}
                        className="w-full px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2"
                      >
                        <Trash2 size={14} /> مسح المحادثة
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button 
                onClick={onClose}
                className="px-2 py-1 rounded-lg bg-amber-100/80 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 border border-amber-200/70 dark:border-amber-700/60 font-bold text-[11px] whitespace-nowrap shrink-0 hover:bg-amber-200/80 dark:hover:bg-amber-800/60 transition-colors"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
        
      {/* Clear Confirmation Overlay */}
      <AnimatePresence>
        {showClearConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowClearConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-sm rounded-3xl p-8 shadow-2xl border border-red-100 dark:border-red-900/30 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-xl font-bold text-amber-900 dark:text-amber-100 mb-2">مسح المحادثة؟</h3>
              <p className="text-amber-800/70 dark:text-amber-200/70 mb-8">هل أنت متأكد من رغبتك في مسح جميع الرسائل في هذه المحادثة؟ لا يمكن التراجع عن هذا الإجراء.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 font-bold hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={() => {
                    setMessages([{
                      role: 'assistant',
                      content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
                    }]);
                    localStorage.removeItem('midad_alrahman_history');
                    setShowClearConfirm(false);
                  }}
                  className="flex-1 py-3 rounded-2xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
                >
                  نعم، امسح
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {showClearAllConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowClearAllConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-sm rounded-3xl p-8 shadow-2xl border border-red-100 dark:border-red-900/30 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-xl font-bold text-amber-900 dark:text-amber-100 mb-2">مسح السجل بالكامل؟</h3>
              <p className="text-amber-800/70 dark:text-amber-200/70 mb-8">هل أنت متأكد من رغبتك في مسح جميع المحادثات المسجلة؟ لا يمكن التراجع عن هذا الإجراء.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowClearAllConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 font-bold hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={clearAllHistory}
                  className="flex-1 py-3 rounded-2xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
                >
                  نعم، امسح السجل
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {showFactoryResetConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowFactoryResetConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-sm rounded-3xl p-8 shadow-2xl border border-amber-100 dark:border-amber-950/40 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/30 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <RefreshCw size={32} />
              </div>
              <h3 className="text-xl font-bold text-amber-900 dark:text-amber-100 mb-2">إعادة ضبط المصنع؟</h3>
              <p className="text-amber-800/70 dark:text-amber-200/70 mb-8">سيقوم هذا الخيار بمسح جميع المحادثات والبيانات المسجلة، وإعادة جميع الإعدادات للوضع الافتراضي الأولي تماماً.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowFactoryResetConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 font-bold hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={() => {
                    localStorage.clear();
                    window.location.reload();
                  }}
                  className="flex-1 py-3 rounded-2xl bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors shadow-lg shadow-amber-600/20"
                >
                  نعم، أعد الضبط
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Help Overlay */}
      <AnimatePresence>
        {showHelp && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowHelp(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-md rounded-3xl p-8 shadow-2xl border border-amber-100 dark:border-amber-900/50 text-right"
              onClick={e => e.stopPropagation()}
              dir="rtl"
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-600">
                  <HelpCircle size={24} />
                </div>
                <h3 className="text-2xl font-bold text-amber-900 dark:text-amber-100">دليل مداد الرحمن</h3>
              </div>
              
              <div className="space-y-6 text-amber-800 dark:text-amber-200 leading-relaxed">
                <div className="flex gap-4">
                  <div className="mt-1 text-amber-600"><Sparkles size={20} /></div>
                  <div>
                    <h4 className="font-bold text-lg mb-1">تقديم أفكار</h4>
                    <p className="text-sm opacity-80">اطلب من مداد اقتراح أفكار إبداعية للتأمل في القرآن أو مشاركة معانيه.</p>
                  </div>
                </div>
                
                <div className="flex gap-4">
                  <div className="mt-1 text-amber-600"><Search size={20} /></div>
                  <div>
                    <h4 className="font-bold text-lg mb-1">بحث قرآني ذكي</h4>
                    <p className="text-sm opacity-80">ابحث عن موضوعات محددة وسيقوم مداد بجمع الآيات ذات الصلة وشرحها.</p>
                  </div>
                </div>
                
                <div className="flex gap-4">
                  <div className="mt-1 text-amber-600"><ImageIcon size={20} /></div>
                  <div>
                    <h4 className="font-bold text-lg mb-1">توليد رؤى بصرية</h4>
                    <p className="text-sm opacity-80">حول الآيات إلى صور فنية تعبر عن معانيها الروحية والجمالية.</p>
                  </div>
                </div>
              </div>
              
              <button 
                onClick={() => setShowHelp(false)}
                className="w-full mt-8 py-4 rounded-2xl bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors shadow-lg shadow-amber-600/20"
              >
                فهمت ذلك
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex overflow-hidden relative">
        {quotaError && (
          <div className="absolute top-4 left-4 right-4 bg-amber-500 text-white p-4 rounded-lg shadow-lg z-50 text-center">
            {quotaError}
          </div>
        )}
        {microphoneError && (
          <div className="absolute top-4 left-4 right-4 bg-red-500 text-white p-4 rounded-lg shadow-lg z-50 text-center">
            {microphoneError}
          </div>
        )}
        {/* History Sidebar */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="absolute inset-y-0 right-0 w-full sm:w-88 bg-[#fcfaf7]/98 dark:bg-[#171412]/98 backdrop-blur-2xl border-l border-amber-200/70 dark:border-amber-800/60 z-[70] shadow-2xl flex flex-col"
            >
              <div className="px-4 py-3 border-b border-amber-200/70 dark:border-amber-800/60 flex justify-between items-center bg-gradient-to-l from-amber-50/90 to-white dark:from-amber-950/35 dark:to-[#171412] shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                    <History size={15} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-amber-950 dark:text-amber-100 font-kufi truncate">سجل المداد</h3>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-amber-700/80 dark:text-amber-300/80">
                    ({allChats.length})
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={exportChats}
                    className="p-2 rounded-xl bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 transition-colors"
                    title="تصدير السجل (JSON)"
                  >
                    <Download size={15} />
                  </button>
                  <label
                    className="p-2 rounded-xl bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 cursor-pointer transition-colors"
                    title="استيراد السجل"
                  >
                    <Upload size={15} />
                    <input type="file" className="hidden" onChange={importChats} accept=".json" />
                  </label>
                  <button
                    onClick={() => setShowHistory(false)}
                    className="p-2 rounded-xl bg-white dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 transition-colors"
                    title="إغلاق السجل"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="p-3 border-b border-amber-200/50 dark:border-amber-800/40 space-y-2.5 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      placeholder="ابحث في المحادثات..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full py-2 pr-8 pl-3 rounded-xl bg-white dark:bg-[#24201c] border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-950 dark:text-amber-100 placeholder:text-amber-700/50 outline-none focus:border-amber-500 transition-colors"
                      dir="rtl"
                    />
                    <Search size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-amber-500" />
                  </div>
                  <button
                    onClick={startNewChat}
                    className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors shadow-xs"
                    title="بدء محادثة جديدة"
                  >
                    <RefreshCw size={13} />
                    <span>جديد</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-amber-100/60 dark:bg-amber-950/40 border border-amber-200/50 dark:border-amber-800/40">
                  <button
                    onClick={() => setHistoryFilter('all')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                      historyFilter === 'all'
                        ? 'bg-white dark:bg-amber-900/70 text-amber-950 dark:text-amber-50 shadow-xs'
                        : 'text-amber-800/75 dark:text-amber-300/75 hover:text-amber-950 dark:hover:text-amber-100'
                    }`}
                  >
                    كل المحادثات
                  </button>
                  <button
                    onClick={() => setHistoryFilter('pinned')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold whitespace-nowrap flex items-center justify-center gap-1 transition-colors ${
                      historyFilter === 'pinned'
                        ? 'bg-white dark:bg-amber-900/70 text-amber-950 dark:text-amber-50 shadow-xs'
                        : 'text-amber-800/75 dark:text-amber-300/75 hover:text-amber-950 dark:hover:text-amber-100'
                    }`}
                  >
                    <Pin size={12} />
                    <span>المثبتة</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-3 custom-scrollbar">
                {filteredHistory.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3">
                    <div className="w-11 h-11 rounded-2xl bg-amber-100/80 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                      <History size={20} />
                    </div>
                    <p className="text-xs font-medium text-amber-800/75 dark:text-amber-300/75">
                      {searchQuery ? 'لم يتم العثور على محادثات مطابقة' : 'لا يوجد سجل محادثات محفوظ بعد'}
                    </p>
                    <button
                      onClick={startNewChat}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
                    >
                      ابدأ أول محادثة
                    </button>
                  </div>
                ) : (
                  Object.entries(groupedChats).map(([groupName, chats]) => {
                    const visibleChats = historyFilter === 'pinned' ? chats.filter((c) => c.pinned) : chats;
                    if (visibleChats.length === 0) return null;
                    return (
                      <div key={groupName} className="space-y-1.5">
                        <div className="text-[11px] font-bold text-amber-700/80 dark:text-amber-400/80 px-2 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            {groupName === 'المثبتة' && <Pin size={11} />}
                            {groupName === 'اليوم' && <Calendar size={11} />}
                            {groupName}
                          </span>
                          <span className="font-mono tabular-nums opacity-75">{visibleChats.length}</span>
                        </div>
                        <div className="space-y-1.5">
                          {visibleChats.map((chat) => {
                            const isActive = chat.id === currentChatId;
                            return (
                              <div
                                key={chat.id}
                                onClick={() => loadChat(chat)}
                                className={`group relative p-3 rounded-xl cursor-pointer transition-all border ${
                                  isActive
                                    ? 'bg-amber-100/85 border-amber-400/70 dark:bg-amber-900/45 dark:border-amber-600/70 shadow-xs'
                                    : 'bg-white/80 dark:bg-[#221e1a]/80 border-amber-200/50 dark:border-amber-800/40 hover:border-amber-300 dark:hover:border-amber-700'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex-1 min-w-0">
                                    {editingChatId === chat.id ? (
                                      <input
                                        type="text"
                                        value={editTitleValue}
                                        onChange={(e) => setEditTitleValue(e.target.value)}
                                        onBlur={(e) => saveEditTitle(chat.id, e as any)}
                                        onKeyDown={(e) => e.key === 'Enter' && saveEditTitle(chat.id, e)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-full bg-white dark:bg-black border border-amber-400 rounded-lg px-2 py-1 text-xs font-bold text-amber-950 dark:text-amber-100 outline-none"
                                        autoFocus
                                      />
                                    ) : (
                                      <p className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-100 truncate">
                                        {chat.title}
                                      </p>
                                    )}
                                    <div className="flex items-center gap-1.5 text-[10px] text-amber-700/75 dark:text-amber-300/75 mt-1 font-mono tabular-nums">
                                      <span>{new Date(chat.timestamp).toLocaleDateString('ar-SA')}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{chat.messages.length} رسالة</span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-0.5 shrink-0 sm:opacity-65 sm:group-hover:opacity-100 transition-opacity">
                                    <button
                                      onClick={(e) => togglePinChat(chat.id, e)}
                                      className={`p-1.5 rounded-lg transition-colors ${
                                        chat.pinned
                                          ? 'text-amber-600 bg-amber-200/70 dark:bg-amber-800/60 dark:text-amber-200'
                                          : 'text-amber-600/70 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                                      }`}
                                      title={chat.pinned ? 'إلغاء التثبيت' : 'تثبيت'}
                                    >
                                      <Pin size={13} className={chat.pinned ? 'fill-current' : ''} />
                                    </button>
                                    <button
                                      onClick={(e) => startEditTitle(chat, e)}
                                      className="p-1.5 text-sky-600 dark:text-sky-400 hover:bg-sky-100/70 dark:hover:bg-sky-900/40 rounded-lg transition-colors"
                                      title="تعديل العنوان"
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                    <button
                                      onClick={(e) => deleteChat(chat.id, e)}
                                      className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-100/70 dark:hover:bg-red-900/40 rounded-lg transition-colors"
                                      title="حذف المحادثة"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {allChats.length > 0 && (
                <div className="p-3 border-t border-amber-200/60 dark:border-amber-800/50 bg-amber-50/50 dark:bg-[#1c1815] shrink-0">
                  <button
                    onClick={() => setShowClearAllConfirm(true)}
                    className="w-full py-2 px-4 rounded-xl bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-700 dark:text-red-300 border border-red-200/70 dark:border-red-800/40 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Trash2 size={14} />
                    <span>مسح السجل بالكامل</span>
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Settings Sidebar */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              className="absolute inset-y-0 left-0 w-full sm:w-96 bg-white dark:bg-[#171412] border-r border-amber-200/70 dark:border-amber-800/60 z-40 shadow-2xl flex flex-col"
            >
              <div className="px-4 py-3 border-b border-amber-100 dark:border-amber-800/60 flex justify-between items-center bg-amber-50/70 dark:bg-amber-950/30 shrink-0">
                <h3 className="font-bold text-sm text-amber-950 dark:text-amber-100 flex items-center gap-2">
                  <Settings size={17} className="text-amber-600 dark:text-amber-400" /> إعدادات المداد
                </h3>
                <button onClick={() => setShowSettings(false)} className="p-1.5 hover:bg-amber-200/60 dark:hover:bg-amber-800/40 rounded-lg text-amber-900 dark:text-amber-100"><X size={17} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 pb-10 space-y-4 custom-scrollbar">
                <section>
                  <label className="text-xs font-bold text-amber-700 dark:text-amber-300 mb-2 block">مزود الذكاء الاصطناعي</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(AI_PROVIDERS) as AIProviderKey[])
                      .filter(key => key !== 'pollinations')
                      .map(key => {
                        const savedForProv = providerModels[key] || getSavedProviderModel(key, 'midad');
                        const isSelected = selectedProvider === key;
                        return (
                          <button
                            key={key}
                            onClick={() => {
                              const restoredModel = providerModels[key] || getSavedProviderModel(key, 'midad');
                              setSelectedProvider(key);
                              setSelectedModel(`${key}|${restoredModel}`);
                              setModelFilter('');
                            }}
                            className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border text-right transition-all ${
                              isSelected
                                ? 'bg-amber-600 border-amber-500 text-white shadow-sm'
                                : 'bg-amber-50/80 dark:bg-[#24201c] border-amber-200/80 dark:border-amber-800/50 text-amber-950 dark:text-amber-100 hover:border-amber-400 dark:hover:border-amber-600'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`shrink-0 ${isSelected ? 'text-white' : ''}`}>
                                {key === 'gemini' && <Brain size={15} className={isSelected ? 'text-white' : 'text-blue-500 dark:text-blue-400'} />}
                                {key === 'groq' && <Zap size={15} className={isSelected ? 'text-white' : 'text-orange-500 dark:text-orange-400'} />}
                                {key === 'deepseek' && <Brain size={15} className={isSelected ? 'text-white' : 'text-indigo-500 dark:text-indigo-400'} />}
                                {key === 'mistral' && <Sparkles size={15} className={isSelected ? 'text-white' : 'text-orange-500 dark:text-orange-400'} />}
                                {key === 'openrouter' && <Cpu size={15} className={isSelected ? 'text-white' : 'text-purple-500 dark:text-purple-400'} />}
                                {key === 'routeway' && <ShieldCheck size={15} className={isSelected ? 'text-white' : 'text-green-600 dark:text-green-400'} />}
                                {key === 'pollinations_text' && <Globe size={15} className={isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'} />}
                                {key === 'huggingface' && <Sparkles size={15} className={isSelected ? 'text-white' : 'text-amber-600 dark:text-amber-400'} />}
                                {key === 'opencode' && <Terminal size={15} className={isSelected ? 'text-white' : 'text-teal-600 dark:text-teal-400'} />}
                                {(key === 'alphagenome' || key === 'deepmind_med') && <Dna size={15} className={isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'} />}
                              </span>
                              <div className="flex flex-col items-start min-w-0">
                                <span className="font-bold text-[11px] leading-tight truncate max-w-full">{AI_PROVIDERS[key].name}</span>
                                <span className={`text-[9px] font-mono truncate max-w-[110px] ${isSelected ? 'text-amber-100' : 'text-amber-700/75 dark:text-amber-300/70'}`} dir="ltr">{savedForProv}</span>
                              </div>
                            </div>
                            {isSelected && <Check size={13} className="shrink-0 text-white" />}
                          </button>
                        );
                      })}
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-amber-700 dark:text-amber-300 block">النموذج المختار</label>
                    <button
                      onClick={handleRefreshModels}
                      disabled={isUpdatingModels}
                      className="text-[11px] text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100 flex items-center gap-1 hover:underline disabled:opacity-55"
                      title="تحديث النماذج تلقائياً من خوادم المزود"
                    >
                      {isUpdatingModels ? (
                        <>
                          <Loader2 size={11} className="animate-spin" />
                          جاري التحديث...
                        </>
                      ) : (
                        <>
                          <RefreshCw size={11} />
                          تحديث من المصدر
                        </>
                      )}
                    </button>
                  </div>
                  {(selectedProvider === 'alphagenome' || selectedProvider === 'deepmind_med') && (
                    <div className="mb-2 px-3 py-1.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-800/40 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
                      <span className="font-semibold">محرك Gemini المرافق:</span>
                      <span className="font-mono font-bold truncate" dir="ltr">
                        {providerModels.gemini || getPreferredGeminiModel()}
                      </span>
                    </div>
                  )}
                  {modelsUpdatedMessage && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-200 mb-2 py-1 px-2 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200/70 dark:border-amber-800/50 text-center font-medium">
                      {modelsUpdatedMessage}
                    </p>
                  )}
                  {(() => {
                    void modelsVersion;
                    const allModels = Array.from(new Set(getDynamicModelsList(selectedProvider) as string[]));
                    const q = modelFilter.trim().toLowerCase();
                    const filteredModels = q ? allModels.filter(m => m.toLowerCase().includes(q)) : allModels;
                    return (
                      <>
                        <div className="mb-2 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={modelFilter}
                            onChange={(e) => setModelFilter(e.target.value)}
                            placeholder={`بحث في ${allModels.length} نموذج...`}
                            className="flex-1 px-2.5 py-1.5 text-xs rounded-xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-[#24201c] text-amber-950 dark:text-amber-100 outline-none focus:ring-1 focus:ring-amber-500"
                            dir="ltr"
                          />
                          <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 tabular-nums shrink-0">
                            {filteredModels.length}/{allModels.length}
                          </span>
                        </div>
                        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5 custom-scrollbar">
                          {filteredModels.map((modelName: string) => {
                            const active = selectedModel === `${selectedProvider}|${modelName}`;
                            return (
                              <button
                                key={modelName}
                                onClick={() => {
                                  const newVal = `${selectedProvider}|${modelName}`;
                                  setSelectedModel(newVal);
                                  setProviderModels(prev => ({ ...prev, [selectedProvider]: modelName }));
                                  saveProviderModel(selectedProvider, modelName, 'midad');
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-mono transition-all ${
                                  active
                                    ? 'bg-amber-600 border-amber-500 text-white font-bold shadow-xs'
                                    : 'bg-white dark:bg-[#24201c] border-amber-200/70 dark:border-amber-800/50 text-amber-900 dark:text-amber-100 hover:border-amber-400 dark:hover:border-amber-600'
                                }`}
                                dir="ltr"
                              >
                                {modelName}
                              </button>
                            );
                          })}
                          {filteredModels.length === 0 && (
                            <p className="text-xs text-center text-amber-700/70 dark:text-amber-300/70 py-3">لا توجد نماذج مطابقة</p>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </section>

                {selectedProvider === 'opencode' && (
                  <OpenCodeAuthCard compact onAuthSuccess={() => { fetchAllProvidersModels(true).catch(() => {}); }} />
                )}

                {selectedProvider !== 'gemini' && (AI_PROVIDERS[selectedProvider] as any)?.keyName && (
                  <section className="p-3 bg-amber-50/70 dark:bg-[#24201c] rounded-xl border border-amber-200/70 dark:border-amber-800/50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-amber-900 dark:text-amber-100 flex items-center gap-1.5">
                        <KeyRound size={13} className="text-amber-600 dark:text-amber-400" />
                        مفتاح {AI_PROVIDERS[selectedProvider].name}
                      </label>
                      {selectedProvider === 'alphagenome' && (
                        <a
                          href="https://deepmind.google.com/science/alphagenome"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                        >
                          احصل على مفتاح <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                    <input
                      type="password"
                      dir="ltr"
                      value={providerApiKeyInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProviderApiKeyInput(val);
                        const keyName = (AI_PROVIDERS[selectedProvider] as any)?.keyName;
                        if (keyName) {
                          safeLocalStorageSet(keyName, val.trim());
                        }
                      }}
                      placeholder={
                        selectedProvider === 'alphagenome'
                          ? 'ALPHAGENOME_API_KEY...'
                          : `أدخل مفتاح ${AI_PROVIDERS[selectedProvider].name}...`
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-[#171412] text-amber-950 dark:text-amber-100 outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    {(selectedProvider === 'alphagenome' || selectedProvider === 'deepmind_med') && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowSettings(false);
                          setShowAlphaGenomeModal(true);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Dna size={14} /> فتح مختبر DeepMind الطبي والجيني
                      </button>
                    )}
                  </section>
                )}
                
                <section>
                  <label className="text-xs font-bold text-amber-700 dark:text-amber-300 mb-2 flex items-center gap-1.5">
                    <Sliders size={14} /> معايير النموذج
                  </label>
                  <div className="space-y-3 p-3 bg-amber-50/80 dark:bg-[#24201c] rounded-xl border border-amber-200/70 dark:border-amber-800/50">
                    <div className="space-y-2.5 pb-2.5 border-b border-amber-200/70 dark:border-amber-800/50">
                      <label className="flex items-center justify-between cursor-pointer gap-2">
                        <span className="text-xs font-bold text-amber-900 dark:text-amber-100">
                          تفعيل التفكير العميق
                        </span>
                        <div className="relative shrink-0" dir="ltr">
                          <input type="checkbox" className="sr-only" checked={enableDeepThinking} onChange={(e) => setEnableDeepThinking(e.target.checked)} />
                          <div className={`block w-9 h-5 rounded-full transition-colors ${enableDeepThinking ? 'bg-amber-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                          <div className={`dot absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform ${enableDeepThinking ? 'translate-x-4' : 'translate-x-0'}`}></div>
                        </div>
                      </label>
                      <label className="flex items-center justify-between cursor-pointer gap-2">
                        <span className="text-xs font-bold text-amber-900 dark:text-amber-100">
                          بحث الويب الحقيقي
                        </span>
                        <div className="relative shrink-0" dir="ltr">
                          <input type="checkbox" className="sr-only" checked={enableWebSearch} onChange={(e) => setEnableWebSearch(e.target.checked)} />
                          <div className={`block w-9 h-5 rounded-full transition-colors ${enableWebSearch ? 'bg-amber-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                          <div className={`dot absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform ${enableWebSearch ? 'translate-x-4' : 'translate-x-0'}`}></div>
                        </div>
                      </label>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] font-bold text-amber-900 dark:text-amber-100 mb-1">
                        <span>درجة الإبداع (Temperature)</span>
                        <span className="tabular-nums">{temperature}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" max="1" step="0.1" 
                        value={temperature}
                        onChange={(e) => setTemperature(Number(e.target.value))}
                        className="w-full accent-amber-600"
                      />
                    </div>
                    <div className="pt-2 border-t border-amber-200/60 dark:border-amber-800/50 space-y-2">
                      <label className="flex items-center justify-between cursor-pointer gap-2">
                        <span className="text-xs font-bold text-amber-900 dark:text-amber-100">
                          إزالة قيود الطول والذاكرة (غير محدود)
                        </span>
                        <div className="relative shrink-0" dir="ltr">
                          <input type="checkbox" className="sr-only" checked={unlimitedTokens} onChange={(e) => setUnlimitedTokens(e.target.checked)} />
                          <div className={`block w-9 h-5 rounded-full transition-colors ${unlimitedTokens ? 'bg-emerald-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                          <div className={`dot absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform ${unlimitedTokens ? 'translate-x-4' : 'translate-x-0'}`}></div>
                        </div>
                      </label>
                      {!unlimitedTokens && (
                        <div>
                          <div className="flex justify-between text-[11px] font-bold text-amber-900 dark:text-amber-100 mb-1">
                            <span>طول الاستجابة الأقصى</span>
                            <span className="tabular-nums">{maxTokens} رمز</span>
                          </div>
                          <input 
                            type="range" 
                            min="1024" max="131072" step="1024" 
                            value={maxTokens}
                            onChange={(e) => setMaxTokens(Number(e.target.value))}
                            className="w-full accent-amber-600"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                <section>
                  <label className="text-xs font-bold text-amber-700 dark:text-amber-300 mb-2 flex items-center gap-1.5">
                    <MessageSquare size={14} /> تعليمات مخصصة
                  </label>
                  <textarea 
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="أضف تعليمات خاصة لمداد الرحمن (مثلاً: ركز على آيات الصبر...)"
                    className="w-full p-2.5 rounded-xl bg-amber-50/70 dark:bg-[#24201c] border border-amber-200/70 dark:border-amber-800/50 text-amber-950 dark:text-amber-100 text-xs outline-none focus:ring-1 focus:ring-amber-500 h-16 resize-none"
                    dir="rtl"
                  />
                </section>

                <section>
                  <label className="text-xs font-bold text-red-600 dark:text-red-400 mb-2 flex items-center gap-1.5">
                    <Trash2 size={14} /> إدارة البيانات والمصنع
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setShowClearAllConfirm(true)}
                      className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/25 border border-red-200/70 dark:border-red-900/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/40 transition-all font-bold text-xs whitespace-nowrap"
                    >
                      <Trash2 size={14} /> مسح السجل
                    </button>
                    <button
                      onClick={() => setShowFactoryResetConfirm(true)}
                      className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/40 transition-all font-bold text-xs whitespace-nowrap"
                    >
                      <RefreshCw size={14} /> ضبط المصنع
                    </button>
                  </div>
                </section>

                <section>
                  <div className="p-2.5 bg-red-50/80 dark:bg-red-950/20 rounded-xl border border-red-200/60 dark:border-red-900/35 text-[10px] text-red-900 dark:text-red-200 leading-relaxed">
                    <p className="font-bold mb-0.5">﴿فَاسْأَلُوا أَهْلَ الذِّكْرِ إِن كُنتُمْ لَا تَعْلَمُونَ﴾</p>
                    الاستجابات تقنية ولا يُعتمد عليها وحدها في الفتاوى والأحكام دون الرجوع لأهل العلم.
                  </div>
                </section>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scroll to Bottom Button */}
        <AnimatePresence>
          {showScrollButton && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              onClick={() => scrollToBottom('smooth')}
              className="absolute bottom-28 left-3 sm:left-5 p-2 rounded-full bg-amber-600 text-white shadow-md hover:bg-amber-700 transition-colors z-20"
              aria-label="الانتقال لآخر الرسائل"
            >
              <ArrowDown size={15} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Chat Area */}
        <div 
          className="flex-1 flex flex-col overflow-hidden relative" 
          aria-live="polite"
        >
          {/* Ambient spiritual glow effect in Zen Mode */}
          {isZenMode && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
              <motion.div 
                animate={{
                  scale: [1, 1.15, 1],
                  opacity: [0.03, 0.08, 0.03],
                }}
                transition={{
                  duration: 10,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
                className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 blur-3xl"
              />
              <motion.div 
                animate={{
                  scale: [1.15, 1, 1.15],
                  opacity: [0.02, 0.06, 0.02],
                }}
                transition={{
                  duration: 12,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
                className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-[400px] h-[400px] rounded-full bg-gradient-to-r from-emerald-300 to-amber-400 blur-3xl"
              />
            </div>
          )}

          {/* Scroll Progress Bar */}
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-100/20 dark:bg-amber-900/10 z-20">
            <motion.div 
              className="h-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
              style={{ width: `${scrollProgress}%` }}
              transition={{ type: 'spring', damping: 20, stiffness: 100 }}
            />
          </div>

          {/* Inline Permissions & Device Access Bar (سماح / دائماً / رفض) */}
          <div className="px-2 sm:px-4 pt-2 z-30 shrink-0 empty:hidden">
            <OpenCodePermissionsBanner compact showDeviceStrip />
          </div>
          
          <MessageList 
            messages={messages}
            handleAIRecitation={handleAIRecitation}
            stopRecitation={stopRecitation}
            isGeneratingAudio={isGeneratingAudio}
            sendMessage={sendMessage}
            copyToClipboard={copyToClipboard}
            shareMessage={shareMessage}
            copyFeedback={copyFeedback}
            audioUrls={audioUrls}
            messagesEndRef={messagesEndRef}
            isLoading={isLoading}
            downloadAudioFile={downloadAudioFile}
            onScroll={handleScroll}
            containerRef={scrollContainerRef}
            selectedVoice={selectedVoice}
            onRegenerate={handleRegenerate}
            onEdit={handleEdit}
          />

          {/* Input Area */}
          <div className={`transition-all duration-300 ${isZenMode ? 'p-1.5 bg-transparent border-t-0 shadow-none z-10 w-full shrink-0' : 'p-1.5 sm:p-2.5 bg-white/95 dark:bg-[#171412]/95 backdrop-blur-xl border-t border-amber-200/60 dark:border-amber-800/50 z-10 w-full shrink-0'}`}>
            <div className={`transition-all duration-300 max-w-4xl mx-auto flex flex-col gap-1 ${isZenMode ? 'bg-white/95 dark:bg-[#171513]/95 shadow-xl p-1.5 rounded-2xl border border-amber-200/50 dark:border-amber-900/40 backdrop-blur-xl max-w-3xl' : ''}`}>
              {/* Quick Actions before input */}
              {!isZenMode && !isLoading && (
                <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
                  {messages.length > 1 && messages[messages.length-1].role === 'assistant' && (
                    <>
                      <button 
                        onClick={() => sendMessage('أكثر يا مداد الرحمن')}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 text-white text-[11px] font-bold whitespace-nowrap shrink-0 shadow-xs transition-all"
                      >
                        <Sparkles size={11} /> أكثر
                      </button>
                      {currentContext && (
                        <button 
                          onClick={() => {
                            if (currentContext.surah && !currentContext.ayah) {
                              sendMessage(`لخص لي سورة ${currentContext.surah} واستخرج لي أهم مقاصدها.`);
                            } else if (currentContext.surah && currentContext.ayah) {
                              sendMessage(`اشرح لي الآية ${currentContext.ayah} من سورة ${currentContext.surah} واستخرج لي الدروس المستفادة.`);
                            }
                          }}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-[#24201c] text-amber-800 dark:text-amber-200 text-[11px] font-bold whitespace-nowrap shrink-0 border border-amber-200/70 dark:border-amber-800/50 transition-colors"
                        >
                          <BookOpen size={11} /> تدبر
                        </button>
                      )}
                    </>
                  )}
                  <button 
                    onClick={() => sendMessage("اقترح علي فكرة جديدة للتأمل في القرآن")} 
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50/70 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-900 dark:text-amber-100 text-[11px] font-bold whitespace-nowrap shrink-0 border border-amber-200/60 dark:border-amber-800/40 transition-colors"
                  >
                    <Sparkles size={11} className="text-amber-600 dark:text-amber-400" /> فكرة
                  </button>
                  <button 
                    onClick={() => sendMessage("ابحث في القرآن عن آيات تتحدث عن...")} 
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50/70 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-900 dark:text-amber-100 text-[11px] font-bold whitespace-nowrap shrink-0 border border-amber-200/60 dark:border-amber-800/40 transition-colors"
                  >
                    <Search size={11} className="text-emerald-600 dark:text-emerald-400" /> بحث قرآني
                  </button>
                  {(selectedProvider === 'alphagenome' || selectedProvider === 'deepmind_med') && (
                    <button
                      onClick={() => setShowAlphaGenomeModal(true)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors hover:bg-emerald-700"
                    >
                      <Dna size={11} /> DeepMind
                    </button>
                  )}
                  <button 
                    onClick={() => window.dispatchEvent(new CustomEvent('open_spiritual_vision', { detail: { text: 'تأمل في آية قرآنية' } }))} 
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50/70 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-900 dark:text-amber-100 text-[11px] font-bold whitespace-nowrap shrink-0 border border-amber-200/60 dark:border-amber-800/40 transition-colors"
                  >
                    <ImageIcon size={11} className="text-blue-600 dark:text-blue-400" /> رؤية بصرية
                  </button>
                  {selectedProvider === 'opencode' && (
                    <button
                      type="button"
                      onClick={() => void handleSendToBackground()}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                      title="إرسال النص الحالي ليعمل في الخلفية"
                    >
                      <Play size={11} /> إرسال للخلفية
                    </button>
                  )}
                </div>
              )}

              {/* Foreground Detach / Live Background Tasks Strip */}
              {(isLoading && selectedProvider === 'opencode') || bgTasks.some((t) => t.status === 'running') ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 size={12} className="animate-spin text-emerald-600 shrink-0" />
                    <span className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                      {bgTasks.filter((t) => t.status === 'running').length > 0
                        ? `مهام OpenCode نشطة (${bgTasks.filter((t) => t.status === 'running').length}) — بلا مؤقت أو حد`
                        : 'OpenCode يعمل الآن...'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isLoading && selectedProvider === 'opencode' && (
                      <>
                        <button
                          type="button"
                          onClick={handleDetachToBackground}
                          className="px-2 py-0.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[10px] flex items-center gap-1"
                        >
                          <Layers size={11} /> متابعة في الخلفية
                        </button>
                        <button
                          type="button"
                          onClick={handleStopOpenCodeStream}
                          className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] flex items-center gap-1"
                        >
                          <StopCircle size={11} /> إيقاف
                        </button>
                      </>
                    )}
                    {!isLoading && bgTasks
                      .filter((t) => t.status === 'running')
                      .slice(0, 2)
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => void cancelOpenCodeTask(t.id).then(() => listOpenCodeTasks().then(setBgTasks)).catch(() => {})}
                          className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px]"
                          title={t.prompt}
                        >
                          إيقاف {t.model}
                        </button>
                      ))}
                  </div>
                </div>
              ) : null}
              
              <ChatInput 
                onSendMessage={sendMessage}
                isLoading={isLoading}
                isListening={isListening}
                isProcessingAudio={isProcessingAudio}
                toggleListening={toggleListening}
                enableDeepThinking={enableDeepThinking}
                onToggleDeepThinking={() => setEnableDeepThinking(prev => !prev)}
                enableWebSearch={enableWebSearch}
                onToggleWebSearch={() => setEnableWebSearch(prev => !prev)}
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
                ref={chatInputRef}
              />
              
              {!isZenMode && (
                <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-amber-700/75 dark:text-amber-300/75 font-medium truncate">
                  <div className="flex items-center gap-2 min-w-0 truncate">
                    <button
                      type="button"
                      onClick={() => setShowSettings(true)}
                      className="flex items-center gap-1 font-mono truncate hover:text-amber-950 dark:hover:text-amber-100 transition-colors"
                      dir="ltr"
                      title="تغيير المزود أو النموذج"
                    >
                      <Cpu size={10} className="shrink-0" />
                      <span className="truncate">{selectedModel.split('|')[1] || selectedModel}</span>
                    </button>
                    <span className="opacity-40">·</span>
                    <span className="truncate whitespace-nowrap">{AI_PROVIDERS[selectedProvider]?.name || 'Gemini'}</span>
                  </div>
                  {(selectedProvider === 'alphagenome' || selectedProvider === 'deepmind_med') ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-mono truncate max-w-[130px]" dir="ltr">
                      {providerModels.gemini || getPreferredGeminiModel()}
                    </span>
                  ) : (
                    <span className="hidden sm:inline text-amber-600/60 dark:text-amber-400/50 shrink-0">مخرجات الذكاء الاصطناعي استرشادية</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Shared Communication Space Modal inside MidadAlRahman */}
      <AnimatePresence>
        {showSharedSpace && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[125] flex items-center justify-center p-2 sm:p-5 bg-black/70 backdrop-blur-sm"
            onClick={() => setShowSharedSpace(false)}
          >
            <motion.div
              initial={{ scale: 0.96, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl border border-emerald-200 dark:border-emerald-800 overflow-hidden"
            >
              <OpenCodeSharedSpacePanel
                activeModel={selectedProvider === 'opencode' ? (selectedModel.split('|')[1] || 'big-pickle') : 'big-pickle'}
                onMessageCountChange={setSharedMessagesCount}
                onClose={() => setShowSharedSpace(false)}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AlphaGenome / DeepMind Bio & Medical Lab Modal inside MidadAlRahman */}
      <AnimatePresence>
        {showAlphaGenomeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[120] flex items-center justify-center p-2 sm:p-5 bg-black/70 backdrop-blur-sm"
            onClick={() => setShowAlphaGenomeModal(false)}
          >
            <motion.div
              initial={{ scale: 0.96, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-6xl max-h-[92vh] bg-[#fdf8ee] dark:bg-[#0e0c0a] rounded-2xl shadow-2xl border border-amber-200/80 dark:border-amber-800/60 flex flex-col overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between bg-[#fbf5e6] dark:bg-[#161310] shrink-0">
                <div className="flex items-center gap-2 font-bold font-kufi text-sm text-amber-950 dark:text-amber-100">
                  <Dna size={18} className="text-emerald-600 dark:text-emerald-400" />
                  <span>المختبر الطبي والجيني — مداد الرحمن</span>
                </div>
                <button
                  onClick={() => setShowAlphaGenomeModal(false)}
                  className="p-1.5 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-800/50 text-amber-900 dark:text-amber-100 transition-colors"
                  aria-label="إغلاق المختبر"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="px-3 pt-1.5 empty:hidden shrink-0">
                <OpenCodePermissionsBanner compact showDeviceStrip />
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                <AlphaGenomePanel embedded />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  </motion.div>
  </>
);
});


