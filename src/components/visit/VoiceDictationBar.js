'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { Mic, MicOff, Sparkles, Check, X, AlertCircle } from 'lucide-react';
import { parseDentalDictation } from '@/lib/voiceDentalParser';

const SPEECH_ERROR_MESSAGES = {
  'not-allowed': 'Microphone permission denied. Allow mic access in your browser address bar.',
  'service-not-allowed': 'Speech service blocked. Use Chrome on http://localhost:3000 or HTTPS.',
  'network': 'Browser speech service unreachable (common in Brave/offline). Trying audio recorder...',
  'no-speech': 'No speech detected. Please speak closer to the microphone.',
  'audio-capture': 'No microphone found on this device.',
};

export default function VoiceDictationBar({ onApply }) {
  const [listening, setListening] = useState(false);
  const [recordingFallback, setRecordingFallback] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [autoApply, setAutoApply] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [speechSupported] = useState(
    () => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const transcriptRef = useRef('');

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    return () => {
      try { recognitionRef.current?.stop(); } catch {}
      try { mediaRecorderRef.current?.stop(); } catch {}
    };
  }, []);

  const parsed = useMemo(() => parseDentalDictation(transcript), [transcript]);
  const hasParsed = parsed.teeth.length > 0 || parsed.medicines.length > 0 || Boolean(parsed.notes);

  function applyTextToChart(textToApply) {
    const res = parseDentalDictation(textToApply);
    if (res.teeth.length > 0 || res.medicines.length > 0 || res.notes) {
      onApply?.(res);
      setTranscript('');
      setExpanded(false);
      return true;
    }
    return false;
  }

  async function startAudioFallback() {
    setStatusError('');
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatusError('Microphone access requires http://localhost:3000 or HTTPS.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setRecordingFallback(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 500) return;
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'dictation.webm');
          const res = await fetch('/api/dashboard/transcribe', { method: 'POST', body: fd });
          const data = await res.json();
          if (res.ok && data.text) {
            const nextText = transcriptRef.current ? `${transcriptRef.current} ${data.text}` : data.text;
            setTranscript(nextText);
            if (autoApply) applyTextToChart(nextText);
          } else {
            setStatusError(data.error || 'Could not transcribe audio. You can type below.');
          }
        } catch {
          setStatusError('Transcription failed. You can type below.');
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      setExpanded(true);
      setRecordingFallback(true);
      recorder.start();
    } catch {
      setStatusError('Could not access microphone. Check browser permissions or use localhost/HTTPS.');
    }
  }

  function toggleListening() {
    setStatusError('');
    if (recordingFallback) {
      try { mediaRecorderRef.current?.stop(); } catch {}
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop(); } catch {}
      setListening(false);
      if (autoApply && transcriptRef.current) {
        applyTextToChart(transcriptRef.current);
      }
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setExpanded(true);
      setStatusError('Browser blocks microphone on non-HTTPS IP URLs. Open http://localhost:3000 or HTTPS, or type below.');
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      startAudioFallback();
      return;
    }

    const recognition = new SR();
    recognition.lang = 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    let finalBuffer = transcript ? `${transcript.trim()} ` : '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalBuffer += `${res[0].transcript.trim()} `;
        } else {
          interim += res[0].transcript;
        }
      }
      setTranscript((finalBuffer + interim).trim());
    };
    recognition.onerror = (event) => {
      setListening(false);
      const code = event?.error || '';
      if (code === 'network') {
        setStatusError(SPEECH_ERROR_MESSAGES.network);
        startAudioFallback();
      } else {
        setStatusError(SPEECH_ERROR_MESSAGES[code] || `Speech error: ${code || 'unknown'}`);
      }
    };
    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognitionRef.current = recognition;
      setExpanded(true);
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      startAudioFallback();
    }
  }

  function handleApply() {
    applyTextToChart(transcript);
  }

  const isActive = listening || recordingFallback;

  return (
    <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleListening}
            disabled={transcribing}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
              isActive
                ? 'bg-red-600 text-white animate-pulse shadow-sm'
                : 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50'
            }`}
          >
            {isActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {transcribing
              ? 'Transcribing...'
              : isActive
                ? 'Stop & Apply'
                : 'Voice Charting'}
          </button>
          {isActive ? (
            <span className="text-xs font-medium text-red-600 dark:text-red-400">
              {recordingFallback ? 'Recording audio... click Stop & Apply when done' : 'Listening... speak now'}
            </span>
          ) : (
            <span className="text-xs text-gray-500 dark:text-gray-400 hidden sm:inline">
              e.g. &ldquo;Tooth 36 mesio occlusal caries severe plan RCT prescribe Augmentin 625 BD 5 days&rdquo;
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400 cursor-pointer">
            <input
              type="checkbox"
              checked={autoApply}
              onChange={e => setAutoApply(e.target.checked)}
              className="rounded border-gray-300 text-blue-600"
            />
            Auto-apply
          </label>
          <button
            type="button"
            onClick={() => setExpanded(e => !e)}
            className="text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 cursor-pointer"
          >
            {expanded ? 'Hide' : 'Type / Edit'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2.5 pt-2.5 border-t border-gray-100 dark:border-gray-800">
          {statusError && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{statusError}</span>
            </div>
          )}
          {!speechSupported && !statusError && (
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Live speech recognition not supported in this browser; mic button uses audio recording or you can type below.
            </p>
          )}
          <div className="relative">
            <textarea
              rows={2}
              value={transcript}
              onChange={e => setTranscript(e.target.value)}
              placeholder="Speak or type: Tooth 36 caries severe plan RCT prescribe Augmentin 625 twice daily 5 days..."
              className="w-full px-3 py-2 pr-8 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {transcript && (
              <button
                type="button"
                onClick={() => setTranscript('')}
                className="absolute right-2.5 top-2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {hasParsed && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50 rounded-xl px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                {parsed.teeth.map(t => (
                  <span key={t.tooth} className="px-2 py-0.5 rounded-lg bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold text-gray-800 dark:text-gray-200">
                    #{t.tooth}
                    {t.surface ? ` (${t.surface})` : ''}
                    {t.diagnoses.length ? ` · ${t.diagnoses.join(', ')}` : ''}
                    {t.severity ? ` · ${t.severity}` : ''}
                    {t.treatment ? ` → ${t.treatment}` : ''}
                  </span>
                ))}
                {parsed.medicines.map((m, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    Rx: {m.name} {m.dosage} · {m.frequency} · {m.duration}
                  </span>
                ))}
                {parsed.notes && (
                  <span className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-[11px] text-gray-700 dark:text-gray-300">
                    Note: {parsed.notes}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleApply}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                Apply to Chart
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
