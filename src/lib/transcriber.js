import { logger } from '@/lib/logger';

const WHISPER_API = 'https://api.openai.com/v1/audio/transcriptions';
const GEMINI_AUDIO_API = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

async function transcribeWithGemini(audioBuffer, mimeType, geminiKey) {
  try {
    const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();
    const base64Audio = Buffer.from(audioBuffer).toString('base64');
    const res = await fetch(`${GEMINI_AUDIO_API}?key=${encodeURIComponent(geminiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: 'Transcribe this dental clinical voice dictation accurately into plain English text. Preserve FDI tooth numbers (e.g., 36, 11, 46), dental terms (caries, RCT, mesio-occlusal, crown), and medicine names/dosages. Output ONLY the transcribed text, nothing else.',
              },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: base64Audio,
                },
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      logger.error('GEMINI_TRANSCRIBER_API_ERROR', { status: res.status, error: err });
      return null;
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return text.trim();
  } catch (error) {
    logger.error('GEMINI_TRANSCRIBER_NETWORK_ERROR', { error: error.message });
    return null;
  }
}

export async function transcribeAudio(audioBuffer, mimeType) {
  const apiKey = process.env.OPENAI_API_KEY || process.env.WHISPER_API_KEY;
  if (!apiKey) {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      return transcribeWithGemini(audioBuffer, mimeType, geminiKey);
    }
    logger.warn('TRANSCRIBER_API_KEY_MISSING');
    return null;
  }

  const ext = mimeType === 'audio/ogg' ? 'ogg' :
              mimeType === 'audio/mpeg' ? 'mp3' :
              mimeType === 'audio/mp4' ? 'm4a' :
              mimeType === 'audio/amr' ? 'amr' : 'webm';

  try {
    const form = new FormData();
    const blob = new Blob([audioBuffer], { type: mimeType });
    form.append('file', blob, `audio.${ext}`);
    form.append('model', 'whisper-1');
    form.append('language', 'en');

    const res = await fetch(WHISPER_API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (!res.ok) {
      const err = await res.text();
      logger.error('TRANSCRIBER_API_ERROR', { status: res.status, error: err });
      return null;
    }

    const data = await res.json();
    return (data.text || '').trim();
  } catch (error) {
    logger.error('TRANSCRIBER_NETWORK_ERROR', { error: error.message });
    return null;
  }
}
