"use client";
// Interviewer voice: Kokoro (free, runs in a Web Worker in the browser, ~90 MB one-time download that the
// browser keeps), played through a Web Audio context unlocked by the candidate's click. Falls back to the
// browser's built-in speechSynthesis.

const SPEED = 1.08;

let worker: Worker | null = null;
let readyPromise: Promise<boolean> | null = null;
let ready = false;
let failed = false;
let progressCb: ((pct: number) => void) | null = null;
let stageCb: ((stage: string) => void) | null = null;
let lastStage = "";
let nextId = 1;
const pending = new Map<number, (r: { audio?: Float32Array; sr?: number }) => void>();

let audioCtx: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let speakToken = 0;
let currentAbort: AbortController | null = null;

// Main voice: Gemini TTS streamed from /api/tts (first audio in ~0.5 s). Kokoro is the offline fallback.
export const VOICES = [
  { id: "Kore", label: "Aria (female, clear)", kokoro: "af_heart" },
  { id: "Aoede", label: "Maya (female, warm)", kokoro: "af_bella" },
  { id: "Leda", label: "Leda (female, young)", kokoro: "af_heart" },
  { id: "Charon", label: "Arjun (male, calm)", kokoro: "am_michael" },
  { id: "Puck", label: "Rohan (male, upbeat)", kokoro: "am_michael" },
];

// Remember across page loads in this tab when the cloud voice is out of quota, so we don't keep paying a delay for it.
let cloudDownUntil = typeof sessionStorage !== "undefined" ? Number(sessionStorage.getItem("cloudDownUntil") || 0) : 0;
function markCloudDown(ms: number) {
  cloudDownUntil = Date.now() + ms;
  try {
    sessionStorage.setItem("cloudDownUntil", String(cloudDownUntil));
  } catch {}
}

export const KOKORO_VOICES = [
  { id: "af_heart", label: "Aria (female, warm)" },
  { id: "af_bella", label: "Bella (female)" },
  { id: "am_michael", label: "Michael (male)" },
  { id: "bf_emma", label: "Emma (female, British)" },
  { id: "bm_george", label: "George (male, British)" },
];

/** Call from a click handler: browsers only allow audio after a user gesture. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!audioCtx) audioCtx = new AudioContext();
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  // also wake up speechSynthesis on Safari/Chrome
  if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
}

export async function kokoroCached(): Promise<boolean> {
  try {
    if (typeof caches === "undefined") return false;
    const cache = await caches.open("transformers-cache");
    const keys = await cache.keys();
    return keys.some((r) => r.url.includes("Kokoro-82M") && r.url.includes(".onnx"));
  } catch {
    return false;
  }
}

export function onVoiceStage(cb: (stage: string) => void) {
  stageCb = cb;
  if (lastStage) cb(lastStage);
}

export function loadKokoro(onProgress?: (pct: number) => void, voice = "af_heart"): Promise<boolean> {
  if (onProgress) progressCb = onProgress;
  if (ready) return Promise.resolve(true);
  if (failed) return Promise.resolve(false);
  if (readyPromise) return readyPromise;
  readyPromise = new Promise<boolean>((resolve) => {
    try {
      navigator.storage?.persist?.().catch(() => {});
      worker = new Worker("/vendor/kokoro-worker.js", { type: "module" });
    } catch (e) {
      console.warn("[tts] worker unavailable", e);
      failed = true;
      return resolve(false);
    }
    const timeout = setTimeout(() => {
      // Very slow network: don't hold the interview hostage; keep loading in the background.
      resolve(false);
    }, 5 * 60 * 1000);
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "progress") progressCb?.(m.progress);
      else if (m.type === "stage") {
        lastStage = m.stage;
        stageCb?.(m.stage);
        console.info("[tts]", m.stage);
      }
      else if (m.type === "ready") {
        ready = true;
        clearTimeout(timeout);
        resolve(true);
      } else if (m.type === "error") {
        console.warn("[tts] Kokoro failed to load, using browser voice:", m.error);
        lastStage = "Failed: " + String(m.error).split("\n")[0];
        stageCb?.(lastStage);
        failed = true;
        clearTimeout(timeout);
        resolve(false);
      } else if (m.type === "audio" || m.type === "audio-error") {
        const cb = pending.get(m.id);
        pending.delete(m.id);
        cb?.(m.type === "audio" ? { audio: m.audio, sr: m.sr } : {});
      }
    };
    worker.onerror = (e) => {
      console.warn("[tts] worker error", e.message, e.filename, e.lineno);
      lastStage = "Failed: " + (e.message || "voice worker crashed");
      stageCb?.(lastStage);
      failed = true;
      clearTimeout(timeout);
      resolve(false);
    };
    worker.postMessage({ type: "load", voice });
  });
  return readyPromise;
}

export function kokoroReady() {
  return ready;
}

function generate(text: string, voice: string) {
  return new Promise<{ audio?: Float32Array; sr?: number }>((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    worker!.postMessage({ type: "generate", id, text, voice, speed: SPEED });
  });
}

/** Split into short chunks: the first is kept small so audio starts fast; later chunks generate while earlier ones play. */
export function chunkText(text: string) {
  const sentences = (text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text]).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  const splitLong = (s: string, max: number): string[] => {
    if (s.length <= max) return [s];
    // break at a comma/semicolon/dash nearest the limit, else at a space
    // prefer a natural pause (comma etc.); only cut mid-phrase when the sentence is really long
    const window = s.slice(0, Math.max(max, 90));
    let cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(" - "));
    if (cut < 20) {
      if (s.length <= 140) return [s];
      cut = s.slice(0, 140).lastIndexOf(" ");
    }
    if (cut <= 0) return [s];
    return [s.slice(0, cut + 1).trim(), ...splitLong(s.slice(cut + 1).trim(), 140)];
  };
  sentences.forEach((sen, i) => out.push(...splitLong(sen, i === 0 ? 60 : 140)));
  // merge tiny fragments (except the first chunk) so speech doesn't sound choppy
  const merged: string[] = [];
  for (const c of out) {
    if (merged.length > 1 && (c.length < 15 || merged[merged.length - 1].length < 25)) merged[merged.length - 1] += " " + c;
    else merged.push(c);
  }
  return merged;
}

/** Trim the model's leading/trailing silence so chunks join smoothly. */
function trimSilence(a: Float32Array, sr: number) {
  const th = 0.008;
  let start = 0;
  let end = a.length - 1;
  while (start < end && Math.abs(a[start]) < th) start++;
  while (end > start && Math.abs(a[end]) < th) end--;
  const pad = Math.round(sr * 0.03);
  return a.subarray(Math.max(0, start - pad), Math.min(a.length, end + pad));
}

let playHead = 0;
let activeSources: AudioBufferSourceNode[] = [];

/** Schedule audio on the AudioContext timeline right after the previous chunk: no JavaScript gaps. */
function schedulePcm(audio: Float32Array, sr: number, pauseAfter: number, token: number, onStart?: () => void) {
  return new Promise<void>((resolve) => {
    if (!audioCtx || token !== speakToken) return resolve();
    const pcm = trimSilence(audio, sr);
    const buf = audioCtx.createBuffer(1, pcm.length, sr);
    buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    const startAt = Math.max(audioCtx.currentTime + 0.03, playHead);
    playHead = startAt + buf.duration + pauseAfter;
    src.onended = () => {
      activeSources = activeSources.filter((x) => x !== src);
      resolve();
    };
    activeSources.push(src);
    currentSource = src;
    src.start(startAt);
    if (onStart) setTimeout(onStart, Math.max(0, (startAt - audioCtx.currentTime) * 1000));
  });
}

function speakBrowser(text: string) {
  return new Promise<void>((resolve) => {
    if (typeof speechSynthesis === "undefined") return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices();
    const prefs = [/Google US English/, /Google UK English Female/, /Ava \(Premium\)|Ava \(Enhanced\)|Samantha \(Enhanced\)/, /Samantha/, /Google .*English/];
    u.voice = prefs.map((re) => voices.find((v) => re.test(v.name))).find(Boolean) ?? voices.find((v) => v.lang.startsWith("en")) ?? null;
    u.rate = 1.1;
    // Chrome sometimes never fires onend for long utterances; guard with a timer.
    const guard = setTimeout(resolve, Math.max(4000, text.length * 90));
    u.onend = u.onerror = () => {
      clearTimeout(guard);
      resolve();
    };
    speechSynthesis.speak(u);
  });
}

// Audio fetched ahead of time (e.g. Aria's opening line while the candidate is on the permissions screen).
const speechCache = new Map<string, { bytes: ArrayBuffer; rate: number }>();
export async function prefetchSpeech(text: string, voiceId: string) {
  const key = `${voiceId}|${text}`;
  if (speechCache.has(key) || Date.now() < cloudDownUntil) return;
  try {
    const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, voice: voiceId }) });
    if (!r.ok) {
      if (r.status === 503) markCloudDown(15 * 60_000);
      return;
    }
    const bytes = await r.arrayBuffer();
    if (bytes.byteLength > 1000) speechCache.set(key, { bytes, rate: Number(r.headers.get("x-sample-rate")) || 24000 });
  } catch {}
}

/** Stream Gemini TTS audio and play it as it arrives. Returns false if the cloud voice isn't available. */
async function speakCloud(text: string, voiceId: string, token: number, onCaption?: (shown: string) => void): Promise<boolean> {
  if (Date.now() < cloudDownUntil || !audioCtx) return false;
  const ctrl = new AbortController();
  currentAbort = ctrl;
  const firstByteTimer = setTimeout(() => ctrl.abort(), 4000);
  let res: Response;
  const cached = speechCache.get(`${voiceId}|${text}`);
  try {
    res = cached
      ? new Response(cached.bytes, { headers: { "x-sample-rate": String(cached.rate) } })
      : await fetch("/api/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, voice: voiceId }),
      signal: ctrl.signal,
    });
  } catch {
    clearTimeout(firstByteTimer);
    if (token === speakToken) markCloudDown(60_000);
    return false;
  }
  if (!res.ok || !res.body) {
    clearTimeout(firstByteTimer);
    // 503 = every free cloud voice is out of quota: use the on-device voice for a good while
    markCloudDown(res.status === 503 ? 15 * 60_000 : 90_000);
    return false;
  }
  const reader = res.body.getReader();
  const SR = Number(res.headers.get("x-sample-rate")) || 24000;
  let leftover: Uint8Array | null = null;
  let pending: Float32Array[] = [];
  let pendingLen = 0;
  let started = false;
  let firstStart = 0;
  let totalSec = 0;
  const endings: Promise<void>[] = [];
  playHead = 0;

  const flush = () => {
    if (!pendingLen) return;
    const merged = new Float32Array(pendingLen);
    let o = 0;
    for (const p of pending) {
      merged.set(p, o);
      o += p.length;
    }
    pending = [];
    pendingLen = 0;
    const buf = audioCtx!.createBuffer(1, merged.length, SR);
    buf.copyToChannel(merged as Float32Array<ArrayBuffer>, 0);
    const src = audioCtx!.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx!.destination);
    const startAt = Math.max(audioCtx!.currentTime + 0.05, playHead);
    if (!started) {
      started = true;
      firstStart = startAt;
    }
    playHead = startAt + buf.duration;
    totalSec += buf.duration;
    endings.push(
      new Promise<void>((resolve) => {
        src.onended = () => {
          activeSources = activeSources.filter((x) => x !== src);
          resolve();
        };
      }),
    );
    activeSources.push(src);
    src.start(startAt);
  };

  // Reveal the caption in step with the audio (estimated from speaking rate).
  const words = text.split(/\s+/);
  const captionTimer = setInterval(() => {
    if (token !== speakToken || !started || !audioCtx) return;
    const elapsed = audioCtx.currentTime - firstStart;
    if (elapsed < 0) return;
    const estTotal = Math.max(totalSec, words.length / 2.6);
    const n = Math.min(words.length, Math.ceil((elapsed / estTotal) * words.length) + 1);
    onCaption?.(words.slice(0, n).join(" "));
  }, 120);

  try {
    while (true) {
      // a stream that stalls mid-answer must not leave Aria "speaking" forever
      const stall = new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), started ? 5000 : 8000));
      const { done, value } = await Promise.race([reader.read(), stall]);
      if (token !== speakToken) {
        reader.cancel().catch(() => {});
        return true;
      }
      if (done) break;
      clearTimeout(firstByteTimer);
      let bytes = value;
      if (leftover) {
        const joined = new Uint8Array(leftover.length + bytes.length);
        joined.set(leftover);
        joined.set(bytes, leftover.length);
        bytes = joined;
        leftover = null;
      }
      const even = bytes.length - (bytes.length % 2);
      if (even < bytes.length) leftover = bytes.slice(even);
      const view = new DataView(bytes.buffer, bytes.byteOffset, even);
      const f = new Float32Array(even / 2);
      for (let i = 0; i < f.length; i++) f[i] = view.getInt16(i * 2, true) / 32768;
      pending.push(f);
      pendingLen += f.length;
      // first piece as soon as we have ~0.3 s, then ~0.5 s blocks
      if (pendingLen >= SR * (started ? 0.5 : 0.3)) flush();
    }
    flush();
    if (!started) return false;
    await Promise.all(endings);
    if (token === speakToken) onCaption?.(text);
    return true;
  } catch {
    if (token !== speakToken) return true;
    if (!started) {
      markCloudDown(60_000);
      return false;
    }
    await Promise.all(endings);
    return true;
  } finally {
    clearTimeout(firstByteTimer);
    clearInterval(captionTimer);
  }
}

export async function speak(text: string, opts: { natural: boolean; voice: string; onCaption?: (shown: string) => void }) {
  // Watchdog: never wait longer than the text could possibly take to say (+ slack). Some browsers never
  // fire the "ended" events, which used to leave Aria stuck and the mic never re-opened.
  const maxMs = 9000 + (text.split(/\s+/).length / 1.8) * 1000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watchdog = new Promise<void>((r) => {
    timer = setTimeout(() => {
      console.warn("[aria] speech playback did not finish in time; moving on");
      stopSpeaking();
      opts.onCaption?.(text);
      r();
    }, maxMs);
  });
  try {
    await Promise.race([speakInner(text, opts), watchdog]);
  } finally {
    clearTimeout(timer);
  }
}

async function speakInner(text: string, opts: { natural: boolean; voice: string; onCaption?: (shown: string) => void }) {
  stopSpeaking();
  const token = ++speakToken;
  unlockAudio();
  const v = VOICES.find((x) => x.id === opts.voice) ?? VOICES[0];
  if (opts.natural) {
    if (await speakCloud(text, v.id, token, opts.onCaption)) return;
    if (token !== speakToken) return;
  }
  if (opts.natural && ready && worker && audioCtx) {
    const chunks = chunkText(text);
    // queue every chunk now; the worker generates them in order while earlier ones play
    const jobs = chunks.map((c) => generate(c, v.kokoro));
    playHead = 0;
    const endings: Promise<void>[] = [];
    let scheduled = 0;
    for (let i = 0; i < jobs.length; i++) {
      const r = await jobs[i];
      if (token !== speakToken) return;
      if (!r.audio || !r.sr) break;
      // natural pause: longer after a full stop, short after a comma
      const pause = /[.!?]["')\]]*$/.test(chunks[i]) ? 0.22 : 0.08;
      const shown = chunks.slice(0, i + 1).join(" ");
      endings.push(schedulePcm(r.audio, r.sr, pause, token, () => token === speakToken && opts.onCaption?.(shown)));
      scheduled++;
    }
    await Promise.all(endings);
    if (token !== speakToken || scheduled === chunks.length) return;
    opts.onCaption?.(text);
    return speakBrowser(chunks.slice(scheduled).join(" "));
  }
  opts.onCaption?.(text);
  await speakBrowser(text);
}

export function stopSpeaking() {
  speakToken++;
  currentAbort?.abort();
  currentAbort = null;
  for (const src of activeSources) {
    try {
      src.stop(); // fires onended, which resolves the waiting speak()
    } catch {}
  }
  activeSources = [];
  try {
    currentSource?.stop();
  } catch {}
  currentSource = null;
  playHead = 0;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
