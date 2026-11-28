import React, { useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Wand2 } from 'lucide-react';

interface VoiceDictationButtonProps {
  currentText: string;
  onTextChange: (nextText: string) => void;
  contextLabel?: string;
  compact?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

export const VoiceDictationButton: React.FC<VoiceDictationButtonProps> = ({
  currentText,
  onTextChange,
  contextLabel = 'Catatan evaluasi guru',
  compact = false,
}) => {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setRecording(false);
  };

  const stopMediaRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleToggleMic = async () => {
    setVoiceError(null);
    if (recording) {
      stopSpeechRecognition();
      stopMediaRecording();
      return;
    }

    // Prefer native Indonesian Web Speech API for zero-latency dictation when available
    const SpeechRecCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = 'id-ID';
        rec.interimResults = false;
        rec.continuous = true;

        const basePrefix = currentText.trim() ? `${currentText.trim()} ` : '';
        let collected = '';

        rec.onresult = (event) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            parts.push(event.results[i][0]?.transcript || '');
          }
          collected = parts.join(' ').trim();
          if (collected) {
            onTextChange(`${basePrefix}${collected}`.trim());
          }
        };

        rec.onerror = (ev) => {
          setRecording(false);
          if (ev.error === 'not-allowed') {
            setVoiceError('Izin mikrofon ditolak browser.');
          }
        };

        rec.onend = () => {
          setRecording(false);
        };

        recognitionRef.current = rec;
        rec.start();
        setRecording(true);
        return;
      } catch {
        // Fall through to MediaRecorder + Gemini transcription
      }
    }

    // Fallback: MediaRecorder -> /api/ai/transcribe (gemini-3.5-transcribe)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Peramban ini tidak mendukung perekaman suara.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;

        setProcessing(true);
        try {
          const base64Full = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Gagal membaca audio.'));
            reader.readAsDataURL(blob);
          });
          const audioBase64 = base64Full.split(',')[1] || '';
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mimeType: blob.type || 'audio/webm',
              audioBase64,
              context: contextLabel,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Gagal mentranskripsi suara.');
          }
          const prefix = currentText.trim() ? `${currentText.trim()} ` : '';
          onTextChange(`${prefix}${data.polishedText || data.transcript}`.trim());
        } catch (err: unknown) {
          setVoiceError(err instanceof Error ? err.message : 'Gagal memproses audio.');
        } finally {
          setProcessing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setVoiceError('Mikrofon tidak dapat diakses. Periksa izin perangkat.');
    }
  };

  const handlePolishWithAi = async () => {
    if (!currentText.trim()) return;
    setVoiceError(null);
    setPolishing(true);
    try {
      const res = await fetch('/api/ai/polish-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: currentText.trim(),
          context: contextLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal merapikan teks.');
      if (data.polishedText) {
        onTextChange(data.polishedText);
      }
    } catch (err: unknown) {
      setVoiceError(err instanceof Error ? err.message : 'Gagal merapikan teks dengan AI.');
    } finally {
      setPolishing(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleToggleMic}
          disabled={processing}
          title="Dikte Suara (Bahasa Indonesia)"
          className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            recording
              ? 'bg-red-600 border-red-600 text-white'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          {processing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : recording ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
          )}
          {!compact && (
            <span>{processing ? 'Transkrip...' : recording ? 'Stop Dikte' : 'Dikte Suara'}</span>
          )}
        </button>

        {currentText.trim().length > 0 && (
          <button
            type="button"
            onClick={handlePolishWithAi}
            disabled={polishing}
            title="Rapikan kalimat dikte menjadi bahasa formal dengan Gemini AI"
            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {polishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            <span>{polishing ? 'Merapikan...' : 'Rapikan AI'}</span>
          </button>
        )}
      </div>

      {voiceError && <span className="text-[11px] text-red-600 dark:text-red-400">{voiceError}</span>}
    </div>
  );
};
