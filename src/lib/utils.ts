export const getSurahDisplayName = (name: string) => {
  if (!name || typeof name !== 'string') return '';
  return name.includes('سورة') || name.includes('سُورَة') ? name : `سورة ${name}`;
};

export const safeLocalStorageGet = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    console.error("Failed to read from localStorage:", e);
    return null;
  }
};

export const safeLocalStorageSet = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    console.error("Failed to save to localStorage:", e);
    if ((e as any).name === 'QuotaExceededError') {
      // Try to clear some space
      localStorage.clear();
      localStorage.setItem(key, value);
    }
  }
};

export const isShareCanceledError = (err: unknown): boolean => {
  if (!err) return false;
  if (typeof err === 'string') {
    const s = err.toLowerCase();
    return s.includes('share canceled') || s.includes('share cancelled') || s.includes('abort');
  }
  if (typeof err === 'object') {
    const e = err as { name?: string; message?: string };
    const msg = (e.message || '').toLowerCase();
    return (
      e.name === 'AbortError' ||
      msg.includes('share canceled') ||
      msg.includes('share cancelled') ||
      msg.includes('cancellation') ||
      msg.includes('abort')
    );
  }
  return false;
};

export const safeCopyToClipboard = async (text: string): Promise<boolean> => {
  if (!text || typeof navigator === 'undefined') return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

export const safeShare = async (data: ShareData): Promise<boolean> => {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  try {
    await navigator.share(data);
    return true;
  } catch (err) {
    if (isShareCanceledError(err)) {
      return false;
    }
    const fallbackText = [data.title, data.text, data.url].filter(Boolean).join('\n');
    if (fallbackText) {
      safeCopyToClipboard(fallbackText).catch(() => {});
    }
    return false;
  }
};
