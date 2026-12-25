import { NextResponse } from 'next/server';
import { transcribeAudio } from '@/lib/transcriber';
import { checkRateLimit, jsonError } from '@/lib/apiAuth';

export async function POST(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const formData = await req.formData();
    const audio = formData.get('audio');
    if (!audio) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }
    const buffer = Buffer.from(await audio.arrayBuffer());
    const text = await transcribeAudio(buffer, audio.type || 'audio/webm');
    if (text === null) {
      return NextResponse.json(
        { error: 'Voice transcription failed or no API key (GEMINI_API_KEY / OPENAI_API_KEY) configured.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ text });
  } catch (error) {
    return jsonError(error);
  }
}
