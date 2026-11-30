import { safeLocalStorageGet, isShareCanceledError } from "../lib/utils";

export const downloadAudio = (data: Uint8Array, fileName: string, mimeType: string) => {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const shareAudio = async (data: Uint8Array, fileName: string, mimeType: string) => {
  const blob = new Blob([data], { type: mimeType });
  const file = new File([blob], fileName, { type: mimeType });
  const canShareFiles = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [file] }));
  if (canShareFiles) {
    try {
      await navigator.share({
        files: [file],
        title: 'Share Audio',
        text: 'Check out this audio',
      });
      return;
    } catch (error) {
      if (isShareCanceledError(error)) {
        return;
      }
      console.warn('Web Share fallback to download:', error);
    }
  }
  downloadAudio(data, fileName, mimeType);
};

export const generateAudioId = (surah: number, ayah: number, reciterId: string) => {
  return `audio_${surah}_${ayah}_${reciterId}`;
};

export const getCachedAudio = (id: string) => {
  const cached = safeLocalStorageGet(id);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch {
      return null;
    }
  }
  return null;
};
