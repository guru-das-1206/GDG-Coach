import React, { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../services/api';
import { formatRecordingTime, normalizeAudioMimeType } from '../utils/marketInsights';
import {
  classifyBrowserSpeechError,
  classifyMicrophoneError,
  PREFERRED_AUDIO_CONSTRAINTS,
  type MicPermissionState,
} from '../utils/microphone';
import { Loader2, Mic, MicOff, Square, Volume2 } from 'lucide-react';

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void;
  language?: string;
  label?: string;
  uid?: string;
}

function pickSupportedRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

function getBrowserSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceMicButton({ onTranscript, language = 'en-IN', label = 'Speak', uid }: VoiceMicButtonProps) {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'transcribing' | 'browser_listening'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusTone, setStatusTone] = useState<'neutral' | 'error'>('neutral');
  const [micPermission, setMicPermission] = useState<MicPermissionState>('unknown');
  const [offerBrowserFallback, setOfferBrowserFallback] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopTracksAndTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  // Monitor browser microphone permission state when Permissions API supports it
  useEffect(() => {
    let active = true;
    let permStatus: PermissionStatus | null = null;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicPermission('unsupported');
      return;
    }

    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          if (!active) return;
          permStatus = status;
          const syncState = () => {
            if (!active) return;
            const state = status.state as MicPermissionState;
            setMicPermission(state);
            if (state === 'granted') {
              setStatusMsg((prev) => (/permission|blocked/i.test(prev) ? '' : prev));
              setStatusTone('neutral');
            }
          };
          syncState();
          status.onchange = syncState;
        })
        .catch(() => {
          // Safari/Firefox may not support querying 'microphone'; defer check to click
        });
    }

    return () => {
      active = false;
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
        speechRecRef.current?.stop();
      } catch {
        // ignore cleanup errors
      }
      stopTracksAndTimer();
    };
  }, []);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    if (speechRecRef.current && phase === 'browser_listening') {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
    }
  };

  const startBrowserSpeechToText = () => {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setStatusTone('error');
      setStatusMsg('Microphone access requires a secure HTTPS connection (or localhost).');
      return;
    }
    const SR = getBrowserSpeechRecognition();
    if (!SR) {
      setStatusTone('error');
      setStatusMsg('Browser speech-to-text is not supported here. Please type your response.');
      return;
    }
    setStatusMsg('');
    setStatusTone('neutral');
    setOfferBrowserFallback(false);
    const rec = new SR();
    rec.lang = language;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onstart = () => {
      setPhase('browser_listening');
      setMicPermission('granted');
      setStatusTone('neutral');
      setStatusMsg('Listening with browser speech-to-text…');
    };
    rec.onresult = (e) => {
      let full = '';
      for (let i = 0; i < e.results.length; i++) {
        full += `${e.results[i][0].transcript} `;
      }
      if (full.trim()) {
        onTranscript(full.trim());
        setStatusMsg('');
        setStatusTone('neutral');
      }
    };
    rec.onerror = (e) => {
      const diag = classifyBrowserSpeechError(e.error);
      if (diag.isPermissionError) {
        setMicPermission('denied');
      }
      if (diag.message) {
        setStatusTone('error');
        setStatusMsg(diag.message);
      }
      setPhase('idle');
    };
    rec.onend = () => {
      setPhase('idle');
    };
    speechRecRef.current = rec;
    try {
      rec.start();
    } catch {
      setPhase('idle');
      setStatusTone('error');
      setStatusMsg('Could not start browser speech-to-text.');
    }
  };

  const requestMicrophoneStream = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: PREFERRED_AUDIO_CONSTRAINTS });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError' || name === 'TypeError') {
        return navigator.mediaDevices.getUserMedia({ audio: true });
      }
      throw err;
    }
  };

  const startRecording = async () => {
    setStatusMsg('');
    setStatusTone('neutral');
    setOfferBrowserFallback(false);

    const isSecure = typeof window === 'undefined' ? true : window.isSecureContext !== false;
    const inIframe =
      typeof window !== 'undefined' &&
      (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

    if (!isSecure) {
      const diag = classifyMicrophoneError(null, { isSecureContext: false, inIframe });
      setStatusTone('error');
      setStatusMsg(diag.message);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (getBrowserSpeechRecognition()) {
        startBrowserSpeechToText();
        return;
      }
      setStatusTone('error');
      setStatusMsg('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await requestMicrophoneStream();
      setMicPermission('granted');
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredMime = pickSupportedRecorderMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        stopTracksAndTimer();
        setPhase('idle');
        setStatusTone('error');
        setStatusMsg('Microphone recording error. Please try again.');
      };

      recorder.onstop = async () => {
        const mime = recorder.mimeType || preferredMime || 'audio/webm';
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];
        stopTracksAndTimer();

        if (recordedChunks.length === 0) {
          setPhase('idle');
          setStatusTone('neutral');
          setStatusMsg('No audio captured. Hold a moment while speaking.');
          return;
        }

        const blob = new Blob(recordedChunks, { type: mime });
        if (blob.size < 256) {
          setPhase('idle');
          setStatusTone('neutral');
          setStatusMsg('Audio clip was too short. Please try speaking again.');
          return;
        }

        setPhase('transcribing');
        setStatusTone('neutral');
        setStatusMsg('Transcribing speech…');
        try {
          const base64 = await blobToBase64(blob);
          const safeMime = normalizeAudioMimeType(mime) || 'audio/webm';
          const res = await api.transcribeAudio({
            uid,
            audioBase64: base64,
            mimeType: safeMime,
            language,
          });
          const transcript = (res.transcript || '').trim();
          if (transcript) {
            onTranscript(transcript);
            setStatusMsg('');
            setStatusTone('neutral');
          } else {
            setStatusTone('neutral');
            setStatusMsg('Could not hear clear speech. Please try again.');
          }
        } catch (err) {
          setStatusTone('error');
          if (err instanceof ApiError) {
            setStatusMsg(err.message);
            if (getBrowserSpeechRecognition()) {
              setOfferBrowserFallback(true);
            }
          } else {
            setStatusMsg('Could not transcribe audio right now. Please try again.');
            if (getBrowserSpeechRecognition()) {
              setOfferBrowserFallback(true);
            }
          }
        } finally {
          setPhase('idle');
        }
      };

      recorderRef.current = recorder;
      setElapsedSec(0);
      setPhase('recording');
      setStatusTone('neutral');
      setStatusMsg('Recording… click Stop to transcribe');
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= 90) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      stopTracksAndTimer();
      setPhase('idle');
      const diag = classifyMicrophoneError(err, { isSecureContext: isSecure, inIframe });
      if (diag.code === 'permission_denied' || diag.code === 'security_policy') {
        setMicPermission('denied');
      }
      setStatusTone('error');
      setStatusMsg(diag.message);
      if (diag.suggestBrowserStt && getBrowserSpeechRecognition()) {
        setOfferBrowserFallback(true);
      }
    }
  };

  const handleToggle = () => {
    if (phase === 'transcribing') return;
    if (phase === 'recording' || phase === 'browser_listening') {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const isActive = phase === 'recording' || phase === 'browser_listening';

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleToggle}
        disabled={phase === 'transcribing'}
        aria-label={
          phase === 'recording'
            ? 'Stop recording and transcribe speech'
            : phase === 'browser_listening'
            ? 'Stop browser speech-to-text'
            : phase === 'transcribing'
            ? 'Transcribing speech'
            : label
        }
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60 ${
          isActive
            ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        {phase === 'transcribing' ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" aria-hidden="true" />
            Transcribing…
          </>
        ) : phase === 'recording' ? (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" aria-hidden="true" />
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            Stop ({formatRecordingTime(elapsedSec)})
          </>
        ) : phase === 'browser_listening' ? (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" aria-hidden="true" />
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            Stop listening
          </>
        ) : micPermission === 'denied' ? (
          <>
            <MicOff className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            {label} (Mic blocked)
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            {label}
          </>
        )}
      </button>
      {statusMsg && (
        <span
          className={`text-xs ${statusTone === 'error' ? 'text-rose-700' : 'text-slate-500'}`}
          role={statusTone === 'error' ? 'alert' : 'status'}
        >
          {statusMsg}
        </span>
      )}
      {offerBrowserFallback && phase === 'idle' && (
        <button
          type="button"
          onClick={startBrowserSpeechToText}
          className="text-xs font-medium text-teal-700 underline hover:text-teal-800"
        >
          Use browser Speech-to-Text
        </button>
      )}
    </div>
  );
}

export function speakBrowserText(text: string, lang = 'en-IN'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[*#`_\[\]]/g, '').slice(0, 650);
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = lang;
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}

export function ReadAloudButton({ text, lang = 'en-IN' }: { text: string; lang?: string }) {
  return (
    <button
      type="button"
      onClick={() => speakBrowserText(text, lang)}
      aria-label="Read message aloud"
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
    >
      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
      Listen
    </button>
  );
}

// Safe lightweight Markdown-like prose renderer (bold + numbered/bullet lists + headings + paragraphs, zero raw HTML injection)
export function FormattedText({ text, className = '' }: { text: string; className?: string }) {
  const lines = String(text || '').split('\n');

  const renderInline = (line: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong key={i} className="font-semibold text-slate-900">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        return (
          <code key={i} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] text-slate-800">
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={i}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className={`space-y-2 text-sm leading-relaxed text-slate-700 ${className}`}>
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return null;

        const numberedMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="font-mono-num shrink-0 font-semibold text-teal-800">{numberedMatch[1]}.</span>
              <span className="min-w-0 flex-1">{renderInline(numberedMatch[2])}</span>
            </div>
          );
        }

        const bulletMatch = trimmed.match(/^[-•*]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
              <span className="min-w-0 flex-1">{renderInline(bulletMatch[1])}</span>
            </div>
          );
        }

        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="pt-2 text-sm font-semibold text-slate-900">
              {renderInline(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="pt-2 text-[15px] font-semibold text-slate-900">
              {renderInline(trimmed.slice(3))}
            </h3>
          );
        }
        return <p key={idx}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}
