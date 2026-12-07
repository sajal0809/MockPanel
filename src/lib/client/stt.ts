"use client";
// Candidate speech-to-text. Records each utterance (voice-activity detection on the mic),
// sends it to Groq Whisper via /api/stt, and falls back to the browser's Web Speech API.

export type ListenerState = "off" | "listening" | "speaking" | "transcribing";

interface Opts {
  stream: MediaStream;
  onText: (text: string) => void;
  onState?: (s: ListenerState) => void;
  onLevel?: (level: number) => void;
  onUnexpectedSpeech?: (seconds: number) => void; // speech while the candidate isn't answering
  onModeChange?: (mode: "whisper" | "browser") => void;
}

type SR = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: { isFinal: boolean; 0: { transcript: string } }[] }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: unknown) => void) | null;
  start: () => void;
  stop: () => void;
};

export class Listener {
  private ctx: AudioContext;
  private analyser: AnalyserNode;
  private buf: Float32Array<ArrayBuffer>;
  private raf = 0;
  private listening = false;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private speechStart = 0;
  private lastVoice = 0;
  /** ms of voice heard since listening started; lets the page notice speech that never became text */
  heardMs = 0;
  private lastFrame = 0;
  private inSpeech = false;
  private noise = 0.01;
  private failures = 0;
  private mode: "whisper" | "browser" = "whisper";
  private sr: SR | null = null;
  private unexpectedStart = 0;
  private pending = 0;
  private dest: MediaStreamAudioDestinationNode;

  constructor(private o: Opts) {
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(o.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
    // Record from a Web Audio copy of the mic, not the camera stream itself. Recording directly from a
    // getUserMedia track that also feeds video can make MediaRecorder.start() throw in Chrome.
    this.dest = this.ctx.createMediaStreamDestination();
    src.connect(this.dest);
    this.buf = new Float32Array(this.analyser.fftSize);
    this.loop();
  }

  get currentMode() {
    return this.mode;
  }

  private level() {
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    return Math.sqrt(sum / this.buf.length);
  }

  private loop = () => {
    const now = performance.now();
    const lvl = this.level();
    this.o.onLevel?.(Math.min(1, lvl * 12));
    const threshold = Math.max(0.012, this.noise * 2.8);
    const voiced = lvl > threshold;
    if (!voiced) this.noise = this.noise * 0.995 + lvl * 0.005; // slowly track room noise

    if (this.listening) {
      if (voiced) {
        this.lastVoice = now;
        this.heardMs += Math.min(100, now - (this.lastFrame || now));
      }
      if (this.mode === "whisper") {
        if (voiced && !this.inSpeech) {
          this.inSpeech = true;
          this.speechStart = now;
          this.o.onState?.("speaking");
        }
        const silentFor = now - this.lastVoice;
        // Transcribe while they talk: each phrase after ~0.6 s of silence, and long monologues in ~8 s pieces
        // (cut at a quiet moment, never later than 15 s), so only the last few seconds remain when they stop.
        const talked = now - this.speechStart;
        const long = this.inSpeech && ((talked > 8_000 && !voiced) || talked > 15_000);
        if (this.inSpeech && (silentFor > 600 || long)) {
          this.inSpeech = false;
          this.flush();
        }
      }
    } else if (!this.listening) {
      // Background speech check while the interviewer is talking / thinking.
      if (voiced) {
        if (!this.unexpectedStart) this.unexpectedStart = now;
        this.lastVoice = now;
      } else if (this.unexpectedStart && now - this.lastVoice > 800) {
        const dur = (this.lastVoice - this.unexpectedStart) / 1000;
        if (dur > 1.5) this.o.onUnexpectedSpeech?.(dur);
        this.unexpectedStart = 0;
      }
    }
    this.lastFrame = now;
    this.raf = requestAnimationFrame(this.loop);
  };

  private startRecorder(attempt = 0): void {
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", ""];
    const mime = candidates.find((m) => m === "" || MediaRecorder.isTypeSupported(m)) ?? "";
    const stream = attempt === 0 ? this.dest.stream : new MediaStream(this.o.stream.getAudioTracks().map((t) => t.clone()));
    try {
      if (this.ctx.state === "suspended") this.ctx.resume();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      this.chunks = [];
      rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      rec.start();
      this.recorder = rec;
    } catch (e) {
      console.warn("[stt] MediaRecorder failed to start", attempt, e);
      this.recorder = null;
      if (attempt < 1) return this.startRecorder(attempt + 1);
      // Recording isn't possible in this browser: use its built-in speech recognition instead.
      this.switchToBrowser();
    }
  }

  private flush() {
    const rec = this.recorder;
    if (!rec || rec.state !== "recording") return;
    rec.onstop = () => {
      const blob = new Blob(this.chunks, { type: rec.mimeType });
      if (this.listening) this.startRecorder();
      this.transcribe(blob);
    };
    rec.stop();
  }

  private async transcribe(blob: Blob) {
    this.pending++;
    this.o.onState?.("transcribing");
    try {
      const res = await fetch("/api/stt", { method: "POST", body: blob, headers: { "content-type": blob.type } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { text } = await res.json();
      this.failures = 0;
      const clean = (text as string).trim();
      console.warn(`[aria] heard ${Math.round(blob.size / 1024)} KB of speech, transcribed ${clean ? clean.split(/\s+/).length + " words" : "nothing"}`);
      // Whisper hallucinates these on silence
      if (clean && !/^(thank you\.?|thanks for watching\.?|you|bye\.?)$/i.test(clean)) this.o.onText(clean);
    } catch (e) {
      this.failures++;
      console.warn("[aria] speech-to-text failed", e instanceof Error ? e.message : e, this.failures >= 2 ? "(switching to the browser's speech recognition)" : "");
      if (this.failures >= 2) this.switchToBrowser();
    } finally {
      this.pending--;
      if (this.listening) this.o.onState?.(this.inSpeech ? "speaking" : "listening");
    }
  }

  get busy() {
    return this.pending > 0 || this.inSpeech;
  }

  /** Milliseconds since the candidate's voice was last heard while listening. */
  msSinceVoice() {
    return performance.now() - this.lastVoice;
  }

  private switchToBrowser() {
    const Ctor = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR })
      .SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
    if (!Ctor || this.mode === "browser") return;
    this.mode = "browser";
    this.o.onModeChange?.("browser");
    if (this.recorder?.state === "recording") {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.sr = new Ctor();
    this.sr.continuous = true;
    this.sr.interimResults = false;
    this.sr.lang = "en-IN";
    this.sr.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) this.o.onText(e.results[i][0].transcript.trim());
      }
    };
    this.sr.onend = () => {
      if (this.listening && this.mode === "browser") {
        try {
          this.sr?.start();
        } catch {}
      }
    };
    if (this.listening) this.sr.start();
  }

  /** Wait until any in-flight transcription finishes (used before sending an answer). */
  async drain(timeoutMs = 6000) {
    if (this.inSpeech) {
      this.inSpeech = false;
      this.flush();
    }
    const t0 = Date.now();
    while (this.pending > 0 && Date.now() - t0 < timeoutMs) await new Promise((r) => setTimeout(r, 100));
  }

  start() {
    if (this.listening) return;
    this.listening = true;
    this.heardMs = 0;
    this.unexpectedStart = 0;
    this.lastVoice = performance.now();
    if (this.ctx.state === "suspended") this.ctx.resume();
    if (this.mode === "whisper") this.startRecorder();
    if (this.mode === "browser")
      try {
        this.sr?.start();
      } catch {}
    this.o.onState?.("listening");
  }

  stop() {
    if (!this.listening) return;
    this.listening = false;
    this.inSpeech = false;
    if (this.mode === "whisper" && this.recorder?.state === "recording") {
      // drain() already flushed any speech; drop trailing silence
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.sr?.stop();
    this.o.onState?.("off");
  }

  destroy() {
    this.listening = false;
    cancelAnimationFrame(this.raf);
    try {
      this.recorder?.stop();
    } catch {}
    this.sr?.stop();
    if (this.ctx.state !== "closed") this.ctx.close().catch(() => {});
  }
}
