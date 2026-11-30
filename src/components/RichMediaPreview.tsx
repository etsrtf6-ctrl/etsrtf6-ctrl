import React, { useState } from 'react';
import { ExternalLink, Film, Globe, Image as ImageIcon, Music, Play } from 'lucide-react';

export function getYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const isYt = host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com';
    const isShortYt = host === 'youtu.be';

    if (!isYt && !isShortYt) return null;

    const startParam = u.searchParams.get('t') || u.searchParams.get('start');
    const parseStartSeconds = (val: string | null): string => {
      if (!val) return '';
      if (/^\d+$/.test(val)) return `?start=${val}`;
      const match = val.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
      if (!match) return '';
      const secs =
        (parseInt(match[1] || '0', 10) * 3600) +
        (parseInt(match[2] || '0', 10) * 60) +
        parseInt(match[3] || '0', 10);
      return secs > 0 ? `?start=${secs}` : '';
    };
    const startSuffix = parseStartSeconds(startParam);

    if (isShortYt) {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}${startSuffix}` : null;
    }

    if (u.pathname === '/watch') {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}${startSuffix}`;
      const list = u.searchParams.get('list');
      if (list) return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}`;
      return null;
    }

    if (u.pathname === '/playlist') {
      const list = u.searchParams.get('list');
      return list ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}` : null;
    }

    const pathMatch = u.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/i);
    if (pathMatch && pathMatch[2]) {
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(pathMatch[2])}${startSuffix}`;
    }

    return null;
  } catch {
    return null;
  }
}

export function getVimeoEmbedUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
    const match = u.pathname.match(/(?:\/video)?\/(\d+)/);
    return match?.[1] ? `https://player.vimeo.com/video/${match[1]}` : null;
  } catch {
    return null;
  }
}

interface RichMediaPreviewProps {
  content: string;
  dark?: boolean;
  variant?: 'midad' | 'console' | 'shared';
}

export const RichMediaPreview: React.FC<RichMediaPreviewProps> = ({
  content,
  dark = false,
  variant = 'midad',
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  if (typeof content !== 'string' || !content.trim()) return null;

  const urlRegex = /(https?:\/\/[^\s<>"'\)\]]+)/g;
  const matches = content.match(urlRegex);
  if (!matches || matches.length === 0) return null;

  const uniqueUrls = Array.from(
    new Set(matches.map((u) => u.replace(/[),.;:!?\]}>]+$/, '')))
  )
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 6);

  if (uniqueUrls.length === 0) return null;

  const isConsoleOrDark = variant === 'console' || (variant === 'shared' && dark);

  const containerBorder = isConsoleOrDark
    ? 'border-slate-700/60'
    : 'border-amber-200/60 dark:border-amber-800/40';

  const cardBg = isConsoleOrDark
    ? 'bg-slate-900/70 border-slate-700/70 text-slate-100'
    : 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-200/70 dark:border-amber-800/50 text-amber-950 dark:text-amber-100';

  const headerText = isConsoleOrDark
    ? 'text-emerald-300'
    : 'text-amber-800 dark:text-amber-300';

  return (
    <div className={`mt-3 pt-3 border-t ${containerBorder} space-y-2`} dir="rtl">
      <div className={`text-[11px] font-bold flex items-center gap-1.5 ${headerText}`}>
        <Globe size={13} className="shrink-0" />
        <span>الوسائط والروابط المكتشفة ({uniqueUrls.length})</span>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {uniqueUrls.map((cleanUrl, uIdx) => {
          const ytEmbed = getYouTubeEmbedUrl(cleanUrl);
          const vimeoEmbed = getVimeoEmbedUrl(cleanUrl);
          const isDirectVideo = /\.(mp4|webm|ogv|ogg|m4v)(\?.*)?$/i.test(cleanUrl);
          const isDirectAudio = /\.(mp3|wav|m4a|aac|flac|opus)(\?.*)?$/i.test(cleanUrl);
          const isImage =
            /\.(png|jpg|jpeg|webp|gif|svg|avif)(\?.*)?$/i.test(cleanUrl) ||
            cleanUrl.includes('images.unsplash.com');

          if (ytEmbed || vimeoEmbed) {
            const embedSrc = ytEmbed || vimeoEmbed || '';
            return (
              <div
                key={`${cleanUrl}-${uIdx}`}
                className={`rounded-xl overflow-hidden border p-2.5 space-y-2 ${cardBg}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold truncate">
                    <Play size={13} className="text-red-500 shrink-0" />
                    <span>مشغّل الفيديو المضمّن</span>
                  </span>
                  <a
                    href={cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>فتح مباشرة</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
                <div className="w-full aspect-video rounded-lg overflow-hidden bg-black">
                  <iframe
                    src={embedSrc}
                    title={`فيديو مضمّن ${uIdx + 1}`}
                    className="w-full h-full border-0"
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              </div>
            );
          }

          if (isDirectVideo) {
            return (
              <div
                key={`${cleanUrl}-${uIdx}`}
                className={`rounded-xl overflow-hidden border p-2.5 space-y-2 ${cardBg}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold truncate">
                    <Film size={13} className="text-amber-600 shrink-0" />
                    <span>فيديو مباشر</span>
                  </span>
                  <a
                    href={cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>فتح مباشرة</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
                <video
                  src={cleanUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full aspect-video rounded-lg bg-black"
                />
              </div>
            );
          }

          if (isDirectAudio) {
            return (
              <div
                key={`${cleanUrl}-${uIdx}`}
                className={`rounded-xl border p-2.5 space-y-2 ${cardBg}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold truncate">
                    <Music size={13} className="text-emerald-600 shrink-0" />
                    <span>ملف صوتي مباشر</span>
                  </span>
                  <a
                    href={cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>فتح الرابط</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
                <audio src={cleanUrl} controls preload="metadata" className="w-full h-9" />
              </div>
            );
          }

          if (isImage) {
            const failed = Boolean(failedImages[cleanUrl]);
            return (
              <div
                key={`${cleanUrl}-${uIdx}`}
                className={`rounded-xl overflow-hidden border p-2 space-y-1.5 ${cardBg}`}
              >
                {!failed ? (
                  <a
                    href={cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block relative group/img rounded-lg overflow-hidden bg-black/5 dark:bg-black/30"
                  >
                    <img
                      src={cleanUrl}
                      alt="معاينة الصورة المرفقة"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full max-h-64 object-cover rounded-lg group-hover/img:scale-[1.01] transition-transform"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [cleanUrl]: true }))
                      }
                    />
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1.5 rounded-lg">
                      <ExternalLink size={14} />
                      <span>عرض الصورة بالحجم الكامل</span>
                    </div>
                  </a>
                ) : (
                  <a
                    href={cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-bold min-w-0">
                      <ImageIcon size={14} className="text-amber-600 shrink-0" />
                      <span className="truncate font-mono" dir="ltr">{cleanUrl}</span>
                    </span>
                    <ExternalLink size={13} className="shrink-0" />
                  </a>
                )}
              </div>
            );
          }

          let domain = 'موقع إلكتروني';
          try {
            domain = new URL(cleanUrl).hostname;
          } catch {
            // fallback
          }

          return (
            <a
              key={`${cleanUrl}-${uIdx}`}
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border hover:border-amber-500 transition-all text-right group/lnk ${cardBg}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-amber-100/90 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 shrink-0">
                  <Globe size={14} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate group-hover/lnk:underline">
                    {domain}
                  </div>
                  <div className="text-[10px] opacity-75 font-mono truncate" dir="ltr">
                    {cleanUrl}
                  </div>
                </div>
              </div>
              <ExternalLink size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
            </a>
          );
        })}
      </div>
    </div>
  );
};
