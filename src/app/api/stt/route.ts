import { NextResponse } from "next/server";
import { transcribe } from "ai";
import { groqClient } from "@/lib/server/ai";

export const runtime = "nodejs";
export const maxDuration = 30;

const STT_MODEL = process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo";

// Older builds sent a keyword hint to Whisper, which it sometimes echoed back on
// pauses or noise ("Terms, Redis, Kubernetes, DSA..."). Strip such runs and
// common silence hallucinations so they never reach the transcript.
const HINT = "(?:react|node(?:\\.js)?|redis|kubernetes|dsa|lld|hld|sql|jwt)";
const HINT_RUN = new RegExp(`(?:\\bterms?\\s*[:,]?\\s*)?\\b${HINT}(?:\\s*[,.]\\s*${HINT}){2,}\\b\\.?`, "gi");
const SILENCE = /^(?:thank you\.?|thanks for watching\.?|you\.?|\.+)$/i;

function cleanTranscript(raw: string): string {
  const t = raw.replace(HINT_RUN, " ").replace(/\s{2,}/g, " ").replace(/\s+([,.?!])/g, "$1").trim();
  return SILENCE.test(t) ? "" : t;
}

export async function POST(req: Request) {
  if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: "Groq not configured" }, { status: 501 });
  try {
    const audio = new Uint8Array(await req.arrayBuffer());
    if (audio.byteLength < 2000) return NextResponse.json({ text: "" });
    if (audio.byteLength > 20 * 1024 * 1024) return NextResponse.json({ error: "Audio too long" }, { status: 413 });
    const result = await transcribe({
      model: groqClient().transcription(STT_MODEL),
      audio,
      providerOptions: {
        groq: { language: "en" },
      },
    });
    return NextResponse.json({ text: cleanTranscript(result.text) });
  } catch (e) {
    console.error("[stt]", e);
    return NextResponse.json({ error: "Transcription failed" }, { status: 502 });
  }
}
