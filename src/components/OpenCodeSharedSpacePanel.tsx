import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  FileCode2,
  Loader2,
  MessageSquarePlus,
  Pin,
  RefreshCw,
  Reply,
  Send,
  Sparkles,
  Tag,
  Trash2,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  SharedSpaceMarkerKind,
  SharedSpaceMessage,
  deleteSharedSpaceMessage,
  getSharedSpace,
  postSharedSpaceMessage,
  updateSharedSpaceMessage,
} from '../services/aiService';
import { RichMediaPreview } from './RichMediaPreview';
import { OpenCodePermissionsBanner } from './OpenCodePermissionsBanner';

interface OpenCodeSharedSpacePanelProps {
  dark?: boolean;
  activeModel?: string;
  activeAgent?: string;
  onMessageCountChange?: (count: number) => void;
  onClose?: () => void;
}

const MARKER_PRESETS: Array<{ kind: SharedSpaceMarkerKind; label: string; toneLight: string; toneDark: string }> = [
  { kind: 'idea', label: 'فكرة', toneLight: 'bg-amber-50 text-amber-800 border-amber-200', toneDark: 'bg-amber-500/15 text-amber-200 border-amber-500/30' },
  { kind: 'todo', label: 'مهمة', toneLight: 'bg-sky-50 text-sky-800 border-sky-200', toneDark: 'bg-sky-500/15 text-sky-200 border-sky-500/30' },
  { kind: 'note', label: 'ملاحظة', toneLight: 'bg-stone-100 text-stone-700 border-stone-200', toneDark: 'bg-slate-800 text-slate-200 border-slate-700' },
  { kind: 'important', label: 'مهم', toneLight: 'bg-rose-50 text-rose-800 border-rose-200', toneDark: 'bg-rose-500/15 text-rose-200 border-rose-500/30' },
  { kind: 'question', label: 'سؤال', toneLight: 'bg-purple-50 text-purple-800 border-purple-200', toneDark: 'bg-purple-500/15 text-purple-200 border-purple-500/30' },
  { kind: 'bug', label: 'خلل', toneLight: 'bg-red-50 text-red-800 border-red-200', toneDark: 'bg-red-500/15 text-red-200 border-red-500/30' },
  { kind: 'done', label: 'منجز', toneLight: 'bg-emerald-50 text-emerald-800 border-emerald-200', toneDark: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30' },
  { kind: 'praise', label: 'تقدير', toneLight: 'bg-teal-50 text-teal-800 border-teal-200', toneDark: 'bg-teal-500/15 text-teal-200 border-teal-500/30' },
];

const getMarkerTone = (kind: SharedSpaceMarkerKind, dark: boolean) => {
  const found = MARKER_PRESETS.find((p) => p.kind === kind);
  if (!found) {
    return dark ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-stone-100 text-stone-700 border-stone-200';
  }
  return dark ? found.toneDark : found.toneLight;
};

export const OpenCodeSharedSpacePanel: React.FC<OpenCodeSharedSpacePanelProps> = ({
  dark = false,
  activeModel = 'big-pickle',
  activeAgent = 'build',
  onMessageCountChange,
  onClose,
}) => {
  const [messages, setMessages] = useState<SharedSpaceMessage[]>([]);
  const [filesMeta, setFilesMeta] = useState<{
    boardJson: string;
    boardMarkdown: string;
    agentsMd: string;
    workspaceBridge: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pinned' | 'open' | 'opencode' | 'user' | 'builder'>('all');

  const [authorRole, setAuthorRole] = useState<'user' | 'builder'>('user');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [draftMarkers, setDraftMarkers] = useState<Array<{ label: string; kind: SharedSpaceMarkerKind; targetRef?: string }>>([]);
  const [customMarkerLabel, setCustomMarkerLabel] = useState('');
  const [customMarkerKind, setCustomMarkerKind] = useState<SharedSpaceMarkerKind>('note');
  const [customTargetRef, setCustomTargetRef] = useState('');

  const [markingMessageId, setMarkingMessageId] = useState<string | null>(null);
  const [inlineMarkerLabel, setInlineMarkerLabel] = useState('');
  const [inlineMarkerKind, setInlineMarkerKind] = useState<SharedSpaceMarkerKind>('note');
  const [inlineTargetRef, setInlineTargetRef] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    try {
      const res = await getSharedSpace();
      const list = Array.isArray(res.messages) ? res.messages : [];
      setMessages(list);
      setFilesMeta(res.files || null);
      onMessageCountChange?.(list.length);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [onMessageCountChange]);

  useEffect(() => {
    void loadBoard();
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
            void loadBoard();
          } else if (parsed.type === 'task.completed' && parsed.properties?.task?.status === 'completed') {
            void loadBoard();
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
  }, [loadBoard]);

  const filteredMessages = useMemo(() => {
    const sorted = [...messages].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
    return sorted.filter((m) => {
      if (filter === 'pinned') return Boolean(m.pinned);
      if (filter === 'open') return !m.resolved;
      if (filter === 'opencode') return m.author === 'opencode';
      if (filter === 'user') return m.author === 'user';
      if (filter === 'builder') return m.author === 'builder';
      return true;
    });
  }, [messages, filter]);

  const addDraftMarker = (label: string, kind: SharedSpaceMarkerKind, targetRef?: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    setDraftMarkers((prev) => [...prev, { label: trimmed, kind, targetRef: targetRef?.trim() || undefined }]);
  };

  const handleSubmit = async (triggerOpenCode: boolean) => {
    if (!content.trim() || posting) return;
    setPosting(true);
    setStatusNote(null);
    try {
      const res = await postSharedSpaceMessage({
        author: authorRole,
        title: title.trim() || undefined,
        content: content.trim(),
        markers: draftMarkers,
        replyToId: replyToId || undefined,
        triggerOpenCode,
        model: activeModel,
        agent: activeAgent,
      });
      setTitle('');
      setContent('');
      setDraftMarkers([]);
      setReplyToId(null);
      setCustomMarkerLabel('');
      setCustomTargetRef('');
      await loadBoard();
      if (triggerOpenCode && res.task) {
        setStatusNote('تم نشر رسالتك واستدعاء OpenCode للرد في الخلفية — سيظهر رده وعلاماته تلقائياً هنا.');
      } else {
        setStatusNote('تم حفظ الرسالة والعلامات في المساحة المشتركة بنجاح.');
      }
    } catch (e: any) {
      setStatusNote(e?.message || 'تعذر نشر الرسالة في المساحة المشتركة.');
    } finally {
      setPosting(false);
    }
  };

  const handleAddInlineMarker = async (msgId: string) => {
    if (!inlineMarkerLabel.trim()) return;
    await updateSharedSpaceMessage(msgId, {
      addMarker: {
        label: inlineMarkerLabel.trim(),
        kind: inlineMarkerKind,
        targetRef: inlineTargetRef.trim() || undefined,
        author: authorRole,
      },
    });
    setMarkingMessageId(null);
    setInlineMarkerLabel('');
    setInlineTargetRef('');
    await loadBoard();
  };

  const cardSurface = dark
    ? 'bg-slate-900/80 border-slate-700/70 text-slate-100'
    : 'bg-white border-stone-200/90 text-stone-800';
  const mutedText = dark ? 'text-slate-400' : 'text-stone-500';
  const inputCls = dark
    ? 'bg-slate-950/70 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-emerald-500'
    : 'bg-[#FAF8F4] border-stone-300 text-stone-900 placeholder-stone-400 focus:border-emerald-600';

  return (
    <div dir="rtl" className={`flex flex-col h-full ${dark ? 'bg-[#0B1220] text-slate-100' : 'bg-[#F8F5EE] text-stone-900'}`}>
      {/* Header */}
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${dark ? 'border-slate-800 bg-slate-900/90' : 'border-stone-200 bg-white/95'}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Bookmark className={`w-4 h-4 shrink-0 ${dark ? 'text-emerald-400' : 'text-emerald-700'}`} />
            <h3 className="font-bold text-sm truncate">المساحة المشتركة مع OpenCode</h3>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}>
              {messages.length} رسالة
            </span>
          </div>
          {filesMeta && (
            <p dir="ltr" className={`text-[10px] font-mono truncate mt-0.5 ${mutedText}`}>
              {filesMeta.boardJson} • {filesMeta.boardMarkdown} • {filesMeta.agentsMd}
              {filesMeta.workspaceBridge ? ` • ${filesMeta.workspaceBridge}` : ''}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadBoard()}
            title="تحديث اللوحة"
            className={`p-1.5 rounded-lg border text-xs transition-colors ${dark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-stone-200 hover:bg-stone-100 text-stone-600'}`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="إغلاق"
              className={`p-1.5 rounded-lg border text-xs transition-colors ${dark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-stone-200 hover:bg-stone-100 text-stone-600'}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`px-4 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${dark ? 'border-slate-800/80 bg-slate-900/50' : 'border-stone-200/80 bg-[#F3EFE6]'}`}>
        {[
          { id: 'all', label: 'الكل' },
          { id: 'pinned', label: 'المثبتة' },
          { id: 'open', label: 'المفتوحة' },
          { id: 'opencode', label: 'OpenCode' },
          { id: 'user', label: 'المستخدم' },
          { id: 'builder', label: 'المطوّر' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
              filter === f.id
                ? 'bg-emerald-700 text-white'
                : dark
                  ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200/80'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Permissions & Device Access Bar (سماح / دائماً / رفض) */}
      <div className="px-3.5 pt-2 shrink-0 empty:hidden">
        <OpenCodePermissionsBanner compact dark={dark} showDeviceStrip />
      </div>

      {/* Composer */}
      <div className={`p-3.5 border-b space-y-2.5 shrink-0 ${dark ? 'border-slate-800 bg-slate-900/40' : 'border-stone-200 bg-white/80'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <MessageSquarePlus className={`w-4 h-4 ${dark ? 'text-emerald-400' : 'text-emerald-700'}`} />
            <span>اترك رسالة أو علامة لـ OpenCode</span>
            {replyToId && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] ${dark ? 'bg-sky-500/20 text-sky-200' : 'bg-sky-50 text-sky-800'}`}>
                رد على {replyToId.slice(0, 10)}
                <button type="button" onClick={() => setReplyToId(null)} className="hover:text-rose-500">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setAuthorRole('user')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold border ${
                authorRole === 'user'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : dark
                    ? 'border-slate-700 text-slate-300'
                    : 'border-stone-200 text-stone-600 bg-white'
              }`}
            >
              <User className="w-3 h-3" />
              <span>أنت</span>
            </button>
            <button
              type="button"
              onClick={() => setAuthorRole('builder')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold border ${
                authorRole === 'builder'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : dark
                    ? 'border-slate-700 text-slate-300'
                    : 'border-stone-200 text-stone-600 bg-white'
              }`}
            >
              <Wrench className="w-3 h-3" />
              <span>المطوّر</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان قصير (اختياري)..."
            className={`w-full px-3 py-1.5 rounded-xl border text-xs outline-none ${inputCls}`}
          />
          <input
            type="text"
            dir="ltr"
            value={customTargetRef}
            onChange={(e) => setCustomTargetRef(e.target.value)}
            placeholder="مسار ملف أو موضع (اختياري مثل src/App.tsx)..."
            className={`w-full px-3 py-1.5 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
          />
        </div>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={2}
          placeholder="اكتب رسالتك أو ملاحظتك أو سؤالك المفتوح ليقرأه OpenCode ويرد عليه..."
          className={`w-full px-3 py-2 rounded-xl border text-xs outline-none resize-y min-h-[62px] ${inputCls}`}
        />

        {/* Quick Markers Selector */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`text-[11px] font-semibold flex items-center gap-1 ${mutedText}`}>
              <Tag className="w-3 h-3" />
              علامات سريعة:
            </span>
            {MARKER_PRESETS.map((preset) => (
              <button
                key={preset.kind}
                type="button"
                onClick={() => addDraftMarker(preset.label, preset.kind, customTargetRef)}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-transform active:scale-95 ${dark ? preset.toneDark : preset.toneLight}`}
              >
                + {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={customMarkerLabel}
              onChange={(e) => setCustomMarkerLabel(e.target.value)}
              placeholder="علامة مخصصة..."
              className={`px-2.5 py-1 rounded-lg border text-[11px] outline-none w-36 ${inputCls}`}
            />
            <select
              value={customMarkerKind}
              onChange={(e) => setCustomMarkerKind(e.target.value as SharedSpaceMarkerKind)}
              className={`px-2 py-1 rounded-lg border text-[11px] outline-none ${inputCls}`}
            >
              {MARKER_PRESETS.map((p) => (
                <option key={p.kind} value={p.kind}>
                  {p.label}
                </option>
              ))}
              <option value="custom">مخصص</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (customMarkerLabel.trim()) {
                  addDraftMarker(customMarkerLabel, customMarkerKind, customTargetRef);
                  setCustomMarkerLabel('');
                }
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${dark ? 'border-slate-700 hover:bg-slate-800 text-slate-200' : 'border-stone-300 hover:bg-stone-100 text-stone-700 bg-white'}`}
            >
              إضافة العلامة
            </button>
          </div>

          {draftMarkers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {draftMarkers.map((dm, idx) => (
                <span
                  key={`${dm.label}-${idx}`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getMarkerTone(dm.kind, dark)}`}
                >
                  <span>{dm.label}</span>
                  {dm.targetRef && <span className="font-mono text-[10px] opacity-75">({dm.targetRef})</span>}
                  <button
                    type="button"
                    onClick={() => setDraftMarkers((prev) => prev.filter((_, i) => i !== idx))}
                    className="hover:opacity-75"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={!content.trim() || posting}
              onClick={() => void handleSubmit(false)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors disabled:opacity-50 ${
                dark ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100' : 'bg-white hover:bg-stone-100 border-stone-300 text-stone-800'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>ترك رسالة وعلامة</span>
            </button>
            <button
              type="button"
              disabled={!content.trim() || posting}
              onClick={() => void handleSubmit(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors disabled:opacity-50"
            >
              {posting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>نشر + استدعاء OpenCode للرد</span>
            </button>
          </div>
          {statusNote && <span className={`text-[11px] font-medium ${dark ? 'text-emerald-300' : 'text-emerald-700'}`}>{statusNote}</span>}
        </div>
      </div>

      {/* Messages Board */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {loading ? (
          <div className={`text-center py-8 text-xs ${mutedText}`}>جارٍ تحميل المساحة المشتركة...</div>
        ) : filteredMessages.length === 0 ? (
          <div className={`text-center py-8 text-xs ${mutedText}`}>لا توجد رسائل في هذا التصنيف حالياً.</div>
        ) : (
          filteredMessages.map((msg) => {
            const isOpenCode = msg.author === 'opencode';
            const isBuilder = msg.author === 'builder';
            return (
              <div
                key={msg.id}
                className={`rounded-2xl border p-3.5 transition-all ${cardSurface} ${
                  msg.pinned ? (dark ? 'ring-1 ring-amber-500/40' : 'ring-1 ring-amber-300') : ''
                } ${msg.resolved ? 'opacity-80' : ''}`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          isOpenCode
                            ? dark
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : isBuilder
                              ? dark
                                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : dark
                                ? 'bg-amber-500/15 text-amber-200 border-amber-500/30'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {msg.authorName || (isOpenCode ? 'OpenCode' : isBuilder ? 'المطوّر' : 'المستخدم')}
                      </span>
                      {msg.pinned && (
                        <span className={`text-[10px] font-bold ${dark ? 'text-amber-300' : 'text-amber-700'}`}>• مثبّت</span>
                      )}
                      {msg.resolved && (
                        <span className={`text-[10px] font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>• مكتمل</span>
                      )}
                      <span className={`text-[10px] ${mutedText}`}>
                        {new Date(msg.createdAt).toLocaleString('ar-EG', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </div>
                    {msg.title && <h4 className="font-bold text-xs sm:text-sm pt-0.5">{msg.title}</h4>}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="إضافة علامة"
                      onClick={() => setMarkingMessageId(markingMessageId === msg.id ? null : msg.id)}
                      className={`p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 ${mutedText}`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="رد"
                      onClick={() => setReplyToId(msg.id)}
                      className={`p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 ${mutedText}`}
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={msg.pinned ? 'إلغاء التثبيت' : 'تثبيت'}
                      onClick={() => void updateSharedSpaceMessage(msg.id, { pinned: !msg.pinned }).then(loadBoard)}
                      className={`p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 ${msg.pinned ? 'text-amber-500' : mutedText}`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={msg.resolved ? 'إعادة فتح' : 'وضع كمكتمل'}
                      onClick={() => void updateSharedSpaceMessage(msg.id, { resolved: !msg.resolved }).then(loadBoard)}
                      className={`p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 ${msg.resolved ? 'text-emerald-500' : mutedText}`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="حذف"
                      onClick={() => void deleteSharedSpaceMessage(msg.id).then(loadBoard)}
                      className={`p-1 rounded-lg hover:text-rose-500 ${mutedText}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-xs leading-relaxed whitespace-pre-wrap break-words">{msg.content}</div>

                <RichMediaPreview content={msg.content} dark={dark} variant="shared" />

                {msg.markers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-dashed border-stone-200/70 dark:border-slate-700/70">
                    {msg.markers.map((mk) => (
                      <span
                        key={mk.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getMarkerTone(mk.kind, dark)}`}
                      >
                        <span>{mk.label}</span>
                        {mk.targetRef && (
                          <span dir="ltr" className="inline-flex items-center gap-0.5 font-mono text-[10px] opacity-80">
                            <FileCode2 className="w-2.5 h-2.5" />
                            {mk.targetRef}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void updateSharedSpaceMessage(msg.id, { removeMarkerId: mk.id }).then(loadBoard)}
                          className="hover:opacity-70"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {markingMessageId === msg.id && (
                  <div className="mt-2.5 pt-2 border-t border-stone-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={inlineMarkerLabel}
                      onChange={(e) => setInlineMarkerLabel(e.target.value)}
                      placeholder="نص العلامة..."
                      className={`px-2 py-1 rounded-lg border text-[11px] outline-none w-32 ${inputCls}`}
                    />
                    <select
                      value={inlineMarkerKind}
                      onChange={(e) => setInlineMarkerKind(e.target.value as SharedSpaceMarkerKind)}
                      className={`px-2 py-1 rounded-lg border text-[11px] outline-none ${inputCls}`}
                    >
                      {MARKER_PRESETS.map((p) => (
                        <option key={p.kind} value={p.kind}>
                          {p.label}
                        </option>
                      ))}
                      <option value="custom">مخصص</option>
                    </select>
                    <input
                      type="text"
                      dir="ltr"
                      value={inlineTargetRef}
                      onChange={(e) => setInlineTargetRef(e.target.value)}
                      placeholder="مرجع ملف..."
                      className={`px-2 py-1 rounded-lg border text-[11px] font-mono outline-none w-28 ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddInlineMarker(msg.id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold"
                    >
                      حفظ العلامة
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
