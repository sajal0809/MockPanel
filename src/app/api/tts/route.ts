import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export const runtime = "nodejs";
export const maxDuration = 60;

// Gemini text-to-speech, streamed: first audio arrives in ~0.5 s and the whole reply is generated
// several times faster than real time. Free tier, uses the same Google AI Studio key.
// Each model has its own quota, so we fall through the list if one is rate-limited.

// Models whose quota is used up, remembered on disk so a dev-server restart doesn't retry them (each retry adds delay).
const COOLDOWN_FILE = join(tmpdir(), "mockpanel-tts-cooldown.json");
const cooldown = new Map<string, number>(
  (() => {
    try {
      return Object.entries(JSON.parse(readFileSync(COOLDOWN_FILE, "utf8")) as Record<string, number>).filter(([, t]) => t > Date.now());
    } catch {
      return [];
    }
  })(),
);
const setCooldown = (model: string, until: number) => {
  cooldown.set(model, until);
  try {
    writeFileSync(COOLDOWN_FILE, JSON.stringify(Object.fromEntries(cooldown)));
  } catch {}
};
const TTS_MODELS = (process.env.GEMINI_TTS_MODELS || "gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts,gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const GEMINI_VOICES = ["Kore", "Aoede", "Leda", "Puck", "Charon", "Fenrir"] as const;

const body = z.object({ text: z.string().min(1).max(2000), voice: z.enum(GEMINI_VOICES).default("Kore") });

export async function POST(req: Request) {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) return new Response("TTS not configured", { status: 501 });
  const parsed = body.safeParse(await req.json());
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const { text, voice } = parsed.data;

  // Skip models whose quota is used up, so a busy model never adds delay.
  const order = TTS_MODELS.filter((m) => !((cooldown.get(m) ?? 0) > Date.now()));
  for (const model of order) {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    ).catch((e) => {
      console.warn("[tts]", model, e);
      return null;
    });
    if (!upstream || !upstream.ok || !upstream.body) {
      const msg = upstream ? await upstream.text().catch(() => "") : "";
      if (upstream?.status === 429) {
        // Skip a rate-limited model so later turns go straight to one that works (daily quota: skip for 1 h).
        const daily = /PerDay|per day/i.test(msg);
        setCooldown(model, daily ? nextQuotaReset() : Date.now() + 60_000);
        console.warn("[tts]", model, daily ? "daily quota used up, trying the next voice model" : "busy (per-minute limit), trying the next voice model");
      } else console.warn("[tts]", model, "failed", upstream?.status, msg.slice(0, 200));
      continue;
    }

    // Turn the SSE stream of base64 PCM chunks into a plain stream of 16-bit PCM bytes (24 kHz mono).
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        while (true) {
          const nl = buffer.indexOf("\n");
          if (nl >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line.startsWith("data:")) continue;
            try {
              const d = JSON.parse(line.slice(5));
              const parts = d?.candidates?.[0]?.content?.parts ?? [];
              for (const p of parts) {
                const b64 = p?.inlineData?.data;
                if (b64) controller.enqueue(new Uint8Array(Buffer.from(b64, "base64")));
              }
              return;
            } catch {
              continue;
            }
          }
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
        }
      },
      cancel() {
        reader.cancel().catch(() => {});
      },
    });
    return new Response(stream, {
      headers: { "content-type": "audio/l16; rate=24000; channels=1", "x-sample-rate": "24000", "x-tts-model": model, "cache-control": "no-store" },
    });
  }
  const groq = await groqSpeech(text, voice);
  if (groq) return groq;
  return new Response("All TTS models are busy", { status: 503 });
}

// Free-tier daily quotas reset at midnight Pacific time (~08:00 UTC).
function nextQuotaReset() {
  const d = new Date();
  d.setUTCHours(8, 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime();
}

// Fallback: Groq's Orpheus voice (free tier ~100 requests/day, 200 characters per request, WAV only).
const GROQ_VOICE: Record<string, string> = { Kore: "hannah", Aoede: "autumn", Leda: "diana", Puck: "austin", Charon: "daniel", Fenrir: "troy" };

function splitForGroq(text: string, max = 190): string[] {
  const parts: string[] = [];
  let cur = "";
  for (const piece of text.match(/[^.!?,;]+[.!?,;]*\s*/g) ?? [text]) {
    if ((cur + piece).length > max && cur) {
      parts.push(cur.trim());
      cur = "";
    }
    if (piece.length > max) {
      for (let i = 0; i < piece.length; i += max) parts.push(piece.slice(i, i + max).trim());
    } else cur += piece;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.filter(Boolean);
}

function wavToPcm(buf: ArrayBuffer): { pcm: Uint8Array; rate: number } | null {
  const v = new DataView(buf);
  if (buf.byteLength < 44 || v.getUint32(0, false) !== 0x52494646) return null; // "RIFF"
  let rate = 24000;
  let off = 12;
  while (off + 8 <= buf.byteLength) {
    const id = v.getUint32(off, false);
    let size = v.getUint32(off + 4, true);
    if (id === 0x666d7420) rate = v.getUint32(off + 12, true); // "fmt "
    if (id === 0x64617461) {
      // "data" (streamed WAVs may report a bogus size)
      if (size === 0 || size === 0xffffffff || off + 8 + size > buf.byteLength) size = buf.byteLength - off - 8;
      return { pcm: new Uint8Array(buf, off + 8, size - (size % 2)), rate };
    }
    off += 8 + size + (size % 2);
  }
  return null;
}

async function groqSpeech(text: string, voice: string): Promise<Response | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key || (cooldown.get("groq") ?? 0) > Date.now()) return null;
  const pieces = splitForGroq(text);
  const one = async (input: string) => {
    const r = await fetch("https://api.groq.com/openai/v1/audio/speech", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.GROQ_TTS_MODEL || "canopylabs/orpheus-v1-english", voice: GROQ_VOICE[voice] ?? "hannah", input, response_format: "wav" }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) {
      const msg = await r.text().catch(() => "");
      if (r.status === 429) setCooldown("groq", /day/i.test(msg) ? nextQuotaReset() : Date.now() + 60_000);
      else setCooldown("groq", Date.now() + 600_000); // e.g. model terms not accepted yet
      console.warn("[tts] groq orpheus failed", r.status, msg.slice(0, 200));
      return null;
    }
    return wavToPcm(await r.arrayBuffer());
  };
  try {
    // fetch the next piece while the current one plays
    const pending = pieces.map(() => null as Promise<{ pcm: Uint8Array; rate: number } | null> | null);
    const get = (i: number) => (pending[i] ??= one(pieces[i]));
    const first = await get(0);
    if (!first) return null;
    if (pieces.length > 1) get(1);
    let i = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const cur = i === 0 ? first : await get(i);
        if (i + 1 < pieces.length) get(i + 1);
        i++;
        if (!cur || (cur.rate !== first.rate)) return controller.close();
        controller.enqueue(cur.pcm);
        if (i >= pieces.length) controller.close();
      },
    });
    return new Response(stream, {
      headers: { "content-type": `audio/l16; rate=${first.rate}; channels=1`, "x-sample-rate": String(first.rate), "x-tts-model": "groq-orpheus", "cache-control": "no-store" },
    });
  } catch (e) {
    console.warn("[tts] groq orpheus error", e);
    return null;
  }
}
