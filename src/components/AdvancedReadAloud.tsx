import React, { useState, useRef, useEffect } from 'react';
import { Volume2, VolumeX, Loader2 } from 'lucide-react';
import { generateRecitationStream } from '../services/aiService';

interface AdvancedReadAloudProps {
  text: string;
  className?: string;
  buttonClassName?: string;
  iconSize?: number;
  voiceName?: string;
}

export const AdvancedReadAloud: React.FC<AdvancedReadAloudProps> = ({ 
  text, 
  className = '', 
  buttonClassName = '', 
  iconSize = 15,
  voiceName
}) => {
  const actualVoiceName = voiceName || localStorage.getItem('ai_recitation_voice') || 'Kore';
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const stopRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isSelfDispatchRef = useRef(false);

  const stopLocalAudio = () => {
    stopRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsSpeaking(false);
    setIsLoading(false);
  };

  useEffect(() => {
    const handleGlobalStop = () => {
      if (isSelfDispatchRef.current) return;
      stopLocalAudio();
    };
    window.addEventListener('stop_all_audio', handleGlobalStop);
    return () => {
      window.removeEventListener('stop_all_audio', handleGlobalStop);
      stopLocalAudio();
    };
  }, []);

  const stopAllOtherAudio = () => {
    stopLocalAudio();
    const audioElements = document.querySelectorAll('audio');
    audioElements.forEach(audio => {
      audio.pause();
      audio.currentTime = 0;
    });
    isSelfDispatchRef.current = true;
    window.dispatchEvent(new CustomEvent('stop_all_audio'));
    isSelfDispatchRef.current = false;
  };

  const handleReadAloud = async (e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (isSpeaking) {
      stopAllOtherAudio();
      return;
    }

    stopAllOtherAudio();
    stopRef.current = false;
    setIsLoading(true);
    try {
      const stream = generateRecitationStream(text, actualVoiceName);
      
      const audioQueue: string[] = [];
      let isPlaying = false;
      let isFinishedGenerating = false;

      const playNext = () => {
        if (stopRef.current) {
          while(audioQueue.length > 0) {
            const qUrl = audioQueue.shift()!;
            if (qUrl.startsWith('blob:')) URL.revokeObjectURL(qUrl);
          }
          setIsSpeaking(false);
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
              if (url.startsWith('blob:')) URL.revokeObjectURL(url);
              playNext();
            }
          };

          audio.onended = callNext;
          audio.onerror = callNext;

          audio.play().catch(err => {
            if (err.name !== 'AbortError') console.error("Audio play error", err);
            callNext();
          });
        } else {
          isPlaying = false;
          if (isFinishedGenerating) {
            setIsSpeaking(false);
          }
        }
      };

      setIsSpeaking(true);
      
      for await (const chunk of stream) {
        if (stopRef.current) {
          while(audioQueue.length > 0) {
            const qUrl = audioQueue.shift()!;
            if (qUrl.startsWith('blob:')) URL.revokeObjectURL(qUrl);
          }
          break;
        }
        
        const audioUrl = `data:${chunk.mimeType || 'audio/wav'};base64,${chunk.data}`;
        audioQueue.push(audioUrl);
        
        if (!isPlaying) {
          playNext();
        }
      }
      
      isFinishedGenerating = true;
      if (!isPlaying) {
        setIsSpeaking(false);
      }
      
    } catch (error) {
      console.warn("Advanced Gemini TTS error:", error instanceof Error ? error.message : String(error));
      setIsSpeaking(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <button
        onClick={handleReadAloud}
        className={buttonClassName || `p-1.5 rounded-lg transition-all hover:scale-105 ${isSpeaking ? 'bg-amber-500 text-white animate-pulse' : 'bg-amber-100 dark:bg-amber-800/70 text-amber-800 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-700'}`}
        aria-label={isSpeaking ? "إيقاف القراءة" : "قراءة بصوت عالٍ"}
        title={isSpeaking ? "إيقاف القراءة" : "قراءة بصوت عالٍ"}
        disabled={isLoading}
      >
        {isLoading ? <Loader2 size={iconSize} className="animate-spin" /> : isSpeaking ? <VolumeX size={iconSize} /> : <Volume2 size={iconSize} />}
      </button>
    </span>
  );
};
