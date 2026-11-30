import React, { useCallback, useRef, useState } from 'react';
import {
  Paperclip,
  X,
  FileText,
  FileCode2,
  Image as ImageIcon,
  Film,
  Music,
  Archive,
  File as FileIcon,
  Eye,
  PencilLine,
  Loader2,
  ExternalLink,
  Download,
  AlertCircle,
} from 'lucide-react';
import {
  ChatFileAttachment,
  formatAttachmentSize,
  uploadChatFile,
} from '../services/aiService';

export interface UploadingFileProgress {
  tempId: string;
  name: string;
  size: number;
  progress: number;
}

export function useChatFileUploads(initialMode: 'read' | 'edit' = 'edit') {
  const [attachments, setAttachments] = useState<ChatFileAttachment[]>([]);
  const [uploading, setUploading] = useState<UploadingFileProgress[]>([]);
  const [defaultMode, setDefaultMode] = useState<'read' | 'edit'>(initialMode);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFilesSelected = useCallback(
    async (filesLike: FileList | File[] | null, overrideMode?: 'read' | 'edit') => {
      if (!filesLike || filesLike.length === 0) return;
      setUploadError(null);
      const files = Array.from(filesLike);
      const modeToUse = overrideMode || defaultMode;

      await Promise.all(
        files.map(async (file, idx) => {
          const tempId = `up-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
          setUploading((prev) => [
            ...prev,
            { tempId, name: file.name, size: file.size, progress: 0 },
          ]);

          try {
            const uploaded = await uploadChatFile(file, modeToUse, (pct) => {
              setUploading((prev) =>
                prev.map((u) => (u.tempId === tempId ? { ...u, progress: pct } : u))
              );
            });
            setAttachments((prev) => [...prev, uploaded]);
          } catch (err: any) {
            setUploadError(err?.message || `تعذر رفع الملف: ${file.name}`);
          } finally {
            setUploading((prev) => prev.filter((u) => u.tempId !== tempId));
          }
        })
      );
    },
    [defaultMode]
  );

  const toggleAttachmentMode = useCallback((id: string) => {
    setAttachments((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, mode: a.mode === 'edit' ? 'read' : 'edit' } : a
      )
    );
  }, []);

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachments([]);
    setUploadError(null);
  }, []);

  return {
    attachments,
    setAttachments,
    uploading,
    isUploading: uploading.length > 0,
    defaultMode,
    setDefaultMode,
    uploadError,
    setUploadError,
    handleFilesSelected,
    toggleAttachmentMode,
    removeAttachment,
    clearAttachments,
  };
}

function getFileIcon(mimeType: string, name: string) {
  const mime = (mimeType || '').toLowerCase();
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (mime.startsWith('image/')) return <ImageIcon size={13} className="text-sky-600 dark:text-sky-400 shrink-0" />;
  if (mime.startsWith('video/')) return <Film size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />;
  if (mime.startsWith('audio/')) return <Music size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (
    ['ts', 'tsx', 'js', 'jsx', 'py', 'json', 'html', 'css', 'sql', 'sh', 'yaml', 'yml', 'xml', 'rs', 'go', 'java', 'cpp', 'c', 'php'].includes(ext) ||
    mime.includes('javascript') ||
    mime.includes('json') ||
    mime.includes('xml')
  ) {
    return <FileCode2 size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext) || mime.includes('zip') || mime.includes('compressed')) {
    return <Archive size={13} className="text-orange-600 dark:text-orange-400 shrink-0" />;
  }
  if (mime.startsWith('text/') || ext === 'pdf' || ext === 'md' || ext === 'txt' || ext === 'csv' || ext === 'docx') {
    return <FileText size={13} className="text-amber-700 dark:text-amber-300 shrink-0" />;
  }
  return <FileIcon size={13} className="text-stone-600 dark:text-stone-300 shrink-0" />;
}

export const ChatFileUploadButton: React.FC<{
  onFilesSelected: (files: FileList | null) => void;
  disabled?: boolean;
  isUploading?: boolean;
  label?: string;
  compact?: boolean;
  className?: string;
  title?: string;
}> = ({
  onFilesSelected,
  disabled,
  isUploading,
  label,
  compact = false,
  className = '',
  title = 'إرفاق أي ملف بدون حد حجم أو تنسيق (قراءة / تعديل)',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          onFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        title={title}
        className={
          className ||
          `flex items-center justify-center gap-1 ${compact ? 'h-7 px-2' : 'h-7 px-2'} rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-all bg-amber-50 dark:bg-[#292524] text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-45`
        }
      >
        {isUploading ? <Loader2 size={13} className="animate-spin shrink-0" /> : <Paperclip size={13} className="shrink-0" />}
        {label && <span className="hidden sm:inline">{label}</span>}
      </button>
    </>
  );
};

export const ChatAttachmentStrip: React.FC<{
  attachments: ChatFileAttachment[];
  uploading: UploadingFileProgress[];
  defaultMode: 'read' | 'edit';
  onChangeDefaultMode: (mode: 'read' | 'edit') => void;
  onToggleAttachmentMode: (id: string) => void;
  onRemoveAttachment: (id: string) => void;
  uploadError?: string | null;
  onClearError?: () => void;
}> = ({
  attachments,
  uploading,
  defaultMode,
  onChangeDefaultMode,
  onToggleAttachmentMode,
  onRemoveAttachment,
  uploadError,
  onClearError,
}) => {
  if (attachments.length === 0 && uploading.length === 0 && !uploadError) {
    return null;
  }

  return (
    <div className="px-2 pt-1.5 pb-1 border-b border-amber-100/80 dark:border-amber-800/40 space-y-1.5" dir="rtl">
      {uploadError && (
        <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-[11px] text-rose-700 dark:text-rose-200">
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <AlertCircle size={12} className="shrink-0" />
            <span className="truncate">{uploadError}</span>
          </span>
          {onClearError && (
            <button type="button" onClick={onClearError} className="shrink-0 p-0.5 hover:opacity-75">
              <X size={12} />
            </button>
          )}
        </div>
      )}

      {(attachments.length > 0 || uploading.length > 0) && (
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="font-bold text-amber-900 dark:text-amber-200">
            الملفات المرفقة ({attachments.length + uploading.length})
          </span>
          <div className="inline-flex items-center rounded-lg border border-amber-200/80 dark:border-amber-800/60 overflow-hidden bg-amber-50/70 dark:bg-[#24201c]">
            <button
              type="button"
              onClick={() => onChangeDefaultMode('read')}
              className={`px-2 py-0.5 font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                defaultMode === 'read'
                  ? 'bg-sky-600 text-white'
                  : 'text-amber-900/75 dark:text-amber-200/75 hover:bg-amber-100/70 dark:hover:bg-white/5'
              }`}
              title="الوضع الافتراضي للملفات: قراءة وتحليل"
            >
              <Eye size={10} />
              قراءة وتحليل
            </button>
            <button
              type="button"
              onClick={() => onChangeDefaultMode('edit')}
              className={`px-2 py-0.5 font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                defaultMode === 'edit'
                  ? 'bg-emerald-600 text-white'
                  : 'text-amber-900/75 dark:text-amber-200/75 hover:bg-amber-100/70 dark:hover:bg-white/5'
              }`}
              title="الوضع الافتراضي للملفات: قراءة وتعديل وحفظ"
            >
              <PencilLine size={10} />
              قراءة وتعديل
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
        {uploading.map((u) => (
          <div
            key={u.tempId}
            className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-50/80 dark:bg-[#292524] border border-amber-200/70 dark:border-amber-700/50 text-[11px] max-w-[230px]"
          >
            <Loader2 size={12} className="animate-spin text-amber-600 shrink-0" />
            <span className="truncate font-medium text-amber-950 dark:text-amber-100" title={u.name}>
              {u.name}
            </span>
            <span className="text-[10px] font-mono tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
              {u.progress}%
            </span>
          </div>
        ))}

        {attachments.map((att) => (
          <div
            key={att.id}
            className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-[#24201c] border border-amber-200/80 dark:border-amber-800/60 text-[11px] shadow-2xs max-w-[280px]"
          >
            {getFileIcon(att.mimeType, att.name)}
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold text-amber-950 dark:text-amber-50" title={`${att.name} (${att.relativePath})`}>
                {att.name}
              </div>
              <div className="flex items-center gap-1.5 text-[9.5px] text-amber-700/80 dark:text-amber-300/80 tabular-nums">
                <span>{formatAttachmentSize(att.size)}</span>
                {att.lineCount ? <span>• {att.lineCount} سطر</span> : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleAttachmentMode(att.id)}
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold whitespace-nowrap shrink-0 flex items-center gap-0.5 transition-colors ${
                att.mode === 'edit'
                  ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-sky-600/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
              }`}
              title="انقر للتبديل بين وضع القراءة والتحليل أو القراءة والتعديل"
            >
              {att.mode === 'edit' ? <PencilLine size={9} /> : <Eye size={9} />}
              {att.mode === 'edit' ? 'تعديل' : 'قراءة'}
            </button>
            <a
              href={att.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-0.5 text-amber-700 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white shrink-0"
              title="معاينة أو تحميل الملف"
            >
              <ExternalLink size={11} />
            </a>
            <button
              type="button"
              onClick={() => onRemoveAttachment(att.id)}
              className="p-0.5 text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 shrink-0"
              title="إزالة الملف"
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const MessageAttachmentChips: React.FC<{
  attachments?: ChatFileAttachment[];
}> = ({ attachments }) => {
  if (!Array.isArray(attachments) || attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-black/10 dark:border-white/10" dir="rtl">
      {attachments.map((att) => (
        <a
          key={att.id}
          href={`${att.url}?download=1`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 text-[11px] transition-colors max-w-[260px]"
          title={`${att.name} — ${att.relativePath}`}
        >
          {getFileIcon(att.mimeType, att.name)}
          <span className="truncate font-bold">{att.name}</span>
          <span className="text-[9.5px] opacity-80 tabular-nums shrink-0">
            ({formatAttachmentSize(att.size)})
          </span>
          <span className="text-[9px] px-1 py-0.2 rounded bg-black/10 dark:bg-white/10 shrink-0">
            {att.mode === 'edit' ? 'قراءة وتعديل' : 'تحليل'}
          </span>
          <Download size={11} className="shrink-0 opacity-80" />
        </a>
      ))}
    </div>
  );
};

export const buildDefaultAttachmentPrompt = (attachments: ChatFileAttachment[]): string => {
  const hasEdit = attachments.some((a) => a.mode === 'edit');
  if (attachments.length === 1) {
    return hasEdit
      ? `قم بقراءة وتحليل الملف "${attachments[0].name}" بالكامل ثم عدّله واحفظ التعديلات المطلوبة.`
      : `قم بقراءة وتحليل الملف "${attachments[0].name}" وشرح محتواه وتفاصيله بدقة.`;
  }
  return hasEdit
    ? `قم بقراءة وتحليل الملفات المرفقة (${attachments.length}) ثم نفّذ التعديلات المطلوبة واحفظها.`
    : `قم بقراءة وتحليل الملفات المرفقة (${attachments.length}) وتلخيص محتواها بدقة.`;
};
