"use client";
// Free in-browser proctoring with MediaPipe (face/gaze + phone detection) and browser events.
// It never interrupts the candidate: it only records events for the final report.
import type { ProctorEvent, ProctorEventType, ProctorSummary } from "../types";

const VERSION = "1.3.0";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const FACE_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const OBJECT_MODEL = "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";

type Face = import("@mediapipe/tasks-vision").FaceLandmarker;
type Obj = import("@mediapipe/tasks-vision").ObjectDetector;

// MediaPipe's WASM prints routine logs (e.g. "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.")
// through console.error. In `next dev` that pops the error overlay over the interview, so silence those
// logs while MediaPipe runs. Real errors still surface through exceptions, which are caught below.
function quietly<T>(fn: () => T): T {
  const orig = console.error;
  console.error = (...args: unknown[]) => {
    const first = String(args[0] ?? "");
    if (/^(INFO|WARNING|W\d{4}|I\d{4})|TensorFlow Lite|XNNPACK|gl_context|OpenGL/i.test(first)) return;
    orig(...args);
  };
  try {
    return fn();
  } finally {
    console.error = orig;
  }
}

async function quietlyAsync<T>(fn: () => Promise<T>): Promise<T> {
  const orig = console.error;
  console.error = (...args: unknown[]) => {
    const first = String(args[0] ?? "");
    if (/^(INFO|WARNING|W\d{4}|I\d{4})|TensorFlow Lite|XNNPACK|gl_context|OpenGL/i.test(first)) return;
    orig(...args);
  };
  try {
    return await fn();
  } finally {
    console.error = orig;
  }
}

interface Opts {
  video: HTMLVideoElement; // camera preview
  isCoding: () => boolean; // looking down at the keyboard is fine while coding
  elapsed: () => number; // seconds since interview start
  onEvent?: (e: ProctorEvent) => void;
}

export class Proctor {
  private face: Face | null = null;
  private obj: Obj | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private events: ProctorEvent[] = [];
  private faceSamples = 0;
  private awaySamples = 0;
  private noFaceSamples = 0;
  private movementSum = 0;
  private movementN = 0;
  private lastPose: [number, number] | null = null;
  private snapshots = 0;
  private tick = 0;
  private phoneHits = 0;
  private lastPhoneAt = -999;
  private open: Partial<Record<"looking_away" | "no_face" | "multiple_faces", { since: number; event?: ProctorEvent }>> = {};
  private cleanup: (() => void)[] = [];
  private startedAt = 0;
  private lastTs = 0;
  private failures = 0;
  ready = false;

  constructor(private o: Opts) {}

  async init() {
    const { FaceLandmarker, ObjectDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const mk = <T,>(f: (d: "GPU" | "CPU") => Promise<T>) => quietlyAsync(() => f("CPU"));
    this.face = await mk((delegate) =>
      FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate },
        runningMode: "VIDEO",
        numFaces: 3,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      }),
    );
    try {
      this.obj = await mk((delegate) =>
        ObjectDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: OBJECT_MODEL, delegate },
          runningMode: "VIDEO",
          scoreThreshold: 0.45,
          categoryAllowlist: ["cell phone"],
          maxResults: 2,
        }),
      );
    } catch (e) {
      console.warn("[proctor] phone detector unavailable", e);
    }
    this.ready = true;
  }

  private screenOn = false;

  /** Starts the checks. Screen share is optional; without it that check is simply skipped. */
  start(screen?: MediaStream | null) {
    this.startedAt = performance.now();
    this.screenOn = !!screen;
    this.timer = setInterval(() => this.sample(), 250);
    const on = <K extends keyof DocumentEventMap>(t: K, fn: (e: DocumentEventMap[K]) => void) => {
      document.addEventListener(t, fn, true);
      this.cleanup.push(() => document.removeEventListener(t, fn, true));
    };
    // Only a real tab/app switch counts: the page must actually be hidden for 2 s or more.
    // Focus/blur is ignored entirely (editor, screen-share bar, OS popups and permission prompts all steal focus).
    let hiddenAt = 0;
    let hiddenAtElapsed = 0;
    on("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        hiddenAtElapsed = this.o.elapsed();
      } else if (hiddenAt) {
        const secs = (Date.now() - hiddenAt) / 1000;
        hiddenAt = 0;
        if (secs >= 2) this.push({ type: "tab_switch", at: hiddenAtElapsed, durationSec: Math.round(secs), detail: `Page hidden for ${Math.round(secs)}s (switched tab or app)` });
      }
    });
    on("fullscreenchange", () => {
      if (!document.fullscreenElement) this.push({ type: "fullscreen_exit", at: this.o.elapsed() });
    });
    on("copy", () => this.push({ type: "copy", at: this.o.elapsed() }));
    on("paste", (e) => {
      const len = e.clipboardData?.getData("text")?.length ?? 0;
      this.push({ type: "paste", at: this.o.elapsed(), detail: `${len} characters pasted` });
    });
    for (const t of screen?.getVideoTracks() ?? []) {
      const fn = () => this.push({ type: "screen_share_stopped", at: this.o.elapsed() });
      t.addEventListener("ended", fn);
      this.cleanup.push(() => t.removeEventListener("ended", fn));
    }
  }

  recordBackgroundVoice(seconds: number) {
    this.push({ type: "background_voice", at: this.o.elapsed(), durationSec: Math.round(seconds), detail: "Voice picked up while the interviewer was preparing the next question" });
  }

  private push(e: ProctorEvent) {
    this.events.push(e);
    this.o.onEvent?.(e);
  }

  private snapshot(): string | undefined {
    if (this.snapshots >= 14) return undefined;
    const v = this.o.video;
    if (!v.videoWidth) return undefined;
    const c = document.createElement("canvas");
    c.width = 192;
    c.height = Math.round((192 * v.videoHeight) / v.videoWidth);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    this.snapshots++;
    return c.toDataURL("image/jpeg", 0.6);
  }

  private state(kind: "looking_away" | "no_face" | "multiple_faces", active: boolean, minSec: number, detail?: string) {
    const t = this.o.elapsed();
    const cur = this.open[kind];
    if (active) {
      if (!cur) this.open[kind] = { since: t };
      else if (!cur.event && t - cur.since >= minSec) {
        cur.event = { type: kind, at: Math.round(cur.since), detail, snapshot: this.snapshot() };
        this.push(cur.event);
      }
    } else if (cur) {
      if (cur.event) cur.event.durationSec = Math.max(1, Math.round(t - cur.since));
      delete this.open[kind];
    }
  }

  private sample() {
    try {
      this.sampleInner();
    } catch (e) {
      // Never let tracking break the interview. After repeated failures, turn face tracking off.
      if (++this.failures >= 5) {
        console.warn("[proctor] face tracking disabled after repeated errors", e);
        this.face = null;
        this.obj = null;
      }
    }
  }

  private sampleInner() {
    const v = this.o.video;
    if (!this.face || v.readyState < 2 || !v.videoWidth || !v.videoHeight || v.paused) {
      if (v.paused && v.srcObject) v.play().catch(() => {});
      return;
    }
    // MediaPipe needs strictly increasing timestamps (ms).
    const ts = Math.max(performance.now(), this.lastTs + 1);
    this.lastTs = ts + 1; // reserve ts+1 for the phone detector below
    this.tick++;
    const res = quietly(() => this.face!.detectForVideo(v, ts));
    const n = res.faceLandmarks.length;
    this.state("no_face", n === 0, 2);
    this.state("multiple_faces", n > 1, 1.5, n > 1 ? `${n} faces` : undefined);
    if (n === 0) {
      this.noFaceSamples++;
      this.state("looking_away", false, 3);
    } else {
      this.faceSamples++;
      const m = res.facialTransformationMatrixes?.[0]?.data;
      let yaw = 0,
        pitch = 0;
      if (m) {
        yaw = (Math.asin(Math.max(-1, Math.min(1, -m[2]))) * 180) / Math.PI;
        pitch = (Math.atan2(m[6], m[10]) * 180) / Math.PI;
      }
      const bs = Object.fromEntries((res.faceBlendshapes?.[0]?.categories ?? []).map((c) => [c.categoryName, c.score]));
      const eyesSide = Math.max(bs.eyeLookOutLeft ?? 0, bs.eyeLookOutRight ?? 0, bs.eyeLookInLeft ?? 0, bs.eyeLookInRight ?? 0);
      const eyesUp = Math.min(bs.eyeLookUpLeft ?? 0, bs.eyeLookUpRight ?? 0);
      const coding = this.o.isCoding();
      const away = Math.abs(yaw) > 28 || eyesSide > 0.62 || eyesUp > 0.6 || (!coding && Math.abs(pitch) > 25);
      if (away) this.awaySamples++;
      this.state("looking_away", away, 3);
      if (this.lastPose) {
        this.movementSum += Math.hypot(yaw - this.lastPose[0], pitch - this.lastPose[1]);
        this.movementN++;
      }
      this.lastPose = [yaw, pitch];
    }

    // phone check every ~2 seconds
    if (this.obj && this.tick % 8 === 0) {
      try {
        const obj = this.obj;
        const det = quietly(() => obj.detectForVideo(v, ts + 1));
        const phone = det.detections.some((d) => d.categories.some((c) => c.categoryName === "cell phone"));
        this.phoneHits = phone ? this.phoneHits + 1 : 0;
        const t = this.o.elapsed();
        if (this.phoneHits >= 2 && t - this.lastPhoneAt > 20) {
          this.lastPhoneAt = t;
          this.push({ type: "phone_detected", at: Math.round(t), snapshot: this.snapshot() });
        }
      } catch {}
    }
  }

  summary(): ProctorSummary {
    // close open episodes
    for (const k of Object.keys(this.open) as ("looking_away" | "no_face" | "multiple_faces")[]) this.state(k, false, 0);
    return {
      durationSec: Math.round((performance.now() - this.startedAt) / 1000),
      faceSamples: this.faceSamples,
      gazeAwaySamples: this.awaySamples,
      noFaceSamples: this.noFaceSamples,
      headMovement: this.movementN ? Math.round((this.movementSum / this.movementN) * 100) / 100 : 0,
      events: this.events,
      camera: !!(this.o.video.srcObject as MediaStream | null)?.getVideoTracks().length,
      screen: this.screenOn,
    };
  }

  liveCounts() {
    const c: Partial<Record<ProctorEventType, number>> = {};
    for (const e of this.events) c[e.type] = (c[e.type] ?? 0) + 1;
    return c;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
    this.face?.close();
    this.obj?.close();
  }
}
