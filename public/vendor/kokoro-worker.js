// Runs the Kokoro voice model off the main thread so the page (timer, captions) never freezes.
const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

let tts = null;
let queue = Promise.resolve(); // the ONNX session can only run one generation at a time
const stage = (s) => self.postMessage({ type: "stage", stage: s });

async function load(voice) {
  stage("Loading voice engine");
  const { KokoroTTS, env } = await import("./kokoro.web.js");
  env.useBrowserCache = true; // download once, then load from Cache Storage
  env.allowLocalModels = false;
  stage("Fetching voice model");
  tts = await KokoroTTS.from_pretrained(MODEL_ID, {
    dtype: "q8",
    device: "wasm",
    progress_callback: (p) => {
      if (!p) return;
      if (p.status === "progress" && typeof p.progress === "number" && /\.onnx$/.test(p.file || ""))
        self.postMessage({ type: "progress", progress: Math.round(p.progress) });
      else if (p.status === "initiate" || p.status === "done") stage(`${p.status === "done" ? "Loaded" : "Getting"} ${p.file || ""}`);
    },
  });
  stage("Warming up");
  await tts.generate("Hello.", { voice: voice || "af_heart" });
}

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === "load") {
    queue = queue.then(async () => {
      try {
        if (!tts) await load(m.voice);
        self.postMessage({ type: "ready" });
      } catch (err) {
        self.postMessage({ type: "error", error: String((err && err.stack) || err) });
      }
    });
  } else if (m.type === "generate") {
    queue = queue.then(async () => {
      try {
        const out = await tts.generate(m.text, { voice: m.voice, speed: m.speed || 1 });
        const audio = out.audio;
        self.postMessage({ type: "audio", id: m.id, audio, sr: out.sampling_rate }, [audio.buffer]);
      } catch (err) {
        self.postMessage({ type: "audio-error", id: m.id, error: String(err) });
      }
    });
  }
};
self.postMessage({ type: "stage", stage: "Voice worker started" });
