"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/store";
import { useAuth } from "@/lib/client/useAuth";
import { supabase } from "@/lib/supabase";
import { segmentAt, totalMinutes } from "@/lib/plan";
import { Listener, type ListenerState } from "@/lib/client/stt";
import { VOICES, kokoroCached, kokoroReady, loadKokoro, onVoiceStage, prefetchSpeech, speak, stopSpeaking, unlockAudio } from "@/lib/client/tts";
import { Proctor } from "@/lib/client/proctor";
import { logEvent } from "@/lib/client/usage";
import CodePanel, { STARTERS, prefetchStubs, type CodeState } from "@/components/CodePanel";
import type { ChatMessage } from "@/lib/types";

type Phase = "permissions" | "live" | "finishing" | "error";
type Status = "idle" | "thinking" | "speaking" | "listening";

function mmss(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function InterviewPage() {
  const router = useRouter();
  const { user } = useAuth();
  const s = useSession();
  const [phase, setPhase] = useState<Phase>("permissions");
  const [hydrated, setHydrated] = useState(false);

  // media
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [permError, setPermError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // voice settings
  const [natural, setNatural] = useState(true);
  const [voice, setVoice] = useState("Kore");
  const [voiceLoad, setVoiceLoad] = useState<number | "ready" | "failed" | null>(kokoroReady() ? "ready" : null);
  const [voiceCached, setVoiceCached] = useState(false);
  const [voiceStage, setVoiceStage] = useState("");
  const [proctorReady, setProctorReady] = useState<"loading" | "ready" | "failed">("loading");

  // live state
  const [status, setStatus] = useState<Status>("idle");
  const [listenState, setListenState] = useState<ListenerState>("off");
  const [sttMode, setSttMode] = useState<"whisper" | "browser">("whisper");
  // Mic level is written straight to the meter element every frame, not through React state (re-rendering the page 60x a second).
  const meterRef = useRef<HTMLSpanElement>(null);
  const [draft, setDraft] = useState("");
  const [now, setNow] = useState(Date.now());
  const [turnError, setTurnError] = useState<string | null>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codePrompt, setCodePrompt] = useState<string | null>(null);
  const [code, setCode] = useState<CodeState>({ language: "python", source: STARTERS.python, output: "" });
  const [fullscreen, setFullscreen] = useState(true);
  const [screenLive, setScreenLive] = useState(true);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [ariaCaption, setAriaCaption] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [startLog, setStartLog] = useState<string[]>([]);
  const [pageError, setPageError] = useState<string | null>(null);

  // Show any unexpected error on screen instead of failing silently.
  useEffect(() => {
    const onErr = (e: ErrorEvent) => setPageError(e.message);
    const onRej = (e: PromiseRejectionEvent) => setPageError(String((e.reason && e.reason.message) || e.reason));
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => {
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
    };
  }, []);
  const [typing, setTyping] = useState(false);
  const [autoSendIn, setAutoSendIn] = useState<number | null>(null);
  const lastTypedRef = useRef(0);
  const sendingRef = useRef(false);

  const listener = useRef<Listener | null>(null);
  const proctor = useRef<Proctor | null>(null);
  const codeOpenRef = useRef(false);
  const statusRef = useRef<Status>("idle");
  const statusSinceRef = useRef(0);
  const silenceStageRef = useRef(0);
  const replyClockRef = useRef(0); // when the candidate's answer was sent, for latency logs // 0 = nothing said yet, 1 = Aria already checked in
  const busyRef = useRef(false);
  const endedRef = useRef(false);
  const chatEnd = useRef<HTMLDivElement>(null);
  const draftRef = useRef("");
  const finishRef = useRef<() => void>(() => {});

  codeOpenRef.current = codeOpen;
  const codeRef = useRef(code);
  codeRef.current = code;
  const lastSentCodeRef = useRef("");
  const lastStubRef = useRef("");
  // While a coding problem is open and not submitted, the interview stays in that round regardless of the clock.
  const codingSegRef = useRef<number | null>(null);
  const typingRef = useRef(false);
  typingRef.current = typing;
  draftRef.current = draft;
  if (statusRef.current !== status) statusSinceRef.current = Date.now();
  statusRef.current = status;

  useEffect(() => {
    // zustand persist hydrates from sessionStorage on the client
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated && (!s.setup || !s.profile)) router.replace("/setup");
  }, [hydrated, s.setup, s.profile, router]);

  const elapsed = useCallback(() => {
    const t = useSession.getState().startedAt;
    return t ? (Date.now() - t) / 1000 : 0;
  }, []);

  // ---------- permissions ----------
  async function shareScreen() {
    setPermError(null);
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "monitor" } as MediaTrackConstraints,
        audio: false,
        // @ts-expect-error Chrome-only hints
        monitorTypeSurfaces: "include",
        surfaceSwitching: "exclude",
        selfBrowserSurface: "exclude",
      });
      const surface = st.getVideoTracks()[0]?.getSettings().displaySurface;
      if (surface && surface !== "monitor") {
        st.getTracks().forEach((t) => t.stop());
        setPermError("Please share your entire screen, not a window or tab.");
        return;
      }
      setScreen(st);
      st.getVideoTracks()[0].addEventListener("ended", () => setScreenLive(false));
    } catch {
      setPermError("Screen sharing was cancelled. That's fine: it's optional, you can start without it.");
    }
  }

  const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  async function shareMic() {
    setPermError(null);
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
      setCam((c) => new MediaStream([...st.getAudioTracks(), ...(c?.getVideoTracks() ?? [])]));
    } catch {
      setPermError("Microphone access was blocked. Aria needs your mic to hear you. Allow it in the browser's address bar and try again.");
    }
  }

  async function shareCamera() {
    setPermError(null);
    try {
      const needMic = !cam?.getAudioTracks().length;
      const st = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: needMic ? AUDIO : false });
      setCam((c) => new MediaStream([...(needMic ? st.getAudioTracks() : c?.getAudioTracks() ?? []), ...st.getVideoTracks()]));
    } catch {
      setPermError("Camera access was blocked. That's fine: the camera is optional, you can start without it.");
    }
  }

  useEffect(() => {
    if (videoRef.current && cam) videoRef.current.srcObject = cam;
  }, [cam, phase]);

  // preload models while the candidate is on the permissions screen
  useEffect(() => {
    if (!natural || voiceLoad !== null) return;
    setVoiceLoad(0);
    onVoiceStage(setVoiceStage);
    kokoroCached().then(setVoiceCached);
    loadKokoro((p) => setVoiceLoad(p)).then((k) => setVoiceLoad(k ? "ready" : "failed"));
  }, [natural, voiceLoad]);

  const hasMic = !!cam?.getAudioTracks().length;
  const hasVideo = !!cam?.getVideoTracks().length;
  const pvRef = useRef<HTMLVideoElement | null>(null);
  const proctorInit = useRef(false);
  useEffect(() => {
    if (!cam) return;
    if (!proctor.current) {
      const pv = document.createElement("video");
      pv.muted = true;
      pv.playsInline = true;
      // keep it in the page (invisible) so the browser keeps decoding frames
      pv.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;";
      document.body.appendChild(pv);
      pvRef.current = pv;
      proctor.current = new Proctor({ video: pv, isCoding: () => codeOpenRef.current, elapsed });
    }
    const pv = pvRef.current!;
    pv.srcObject = cam;
    pv.play().catch(() => {});
    // Face tracking only loads when the (optional) camera is on.
    if (hasVideo && !proctorInit.current) {
      proctorInit.current = true;
      proctor.current
        .init()
        .then(() => setProctorReady("ready"))
        .catch((e) => {
          console.warn("[proctor] init failed", e);
          setProctorReady("failed");
        });
    }
  }, [cam, hasVideo, elapsed]);

  const allGranted = hasMic && consent;
  const missing = [!hasMic && "turn on your microphone", !consent && "tick the consent box"].filter(Boolean);

  // ---------- interview loop ----------
  // Speculative turn: while the candidate pauses, ask for Aria's reply to what they've said so far.
  // If they add nothing before the answer is sent, that reply is used and Aria answers 1-2 s sooner.
  const specRef = useRef<{ key: string; index: number; promise: Promise<{ ok: boolean; data: TurnData }> } | null>(null);
  const turnKey = (messages: ChatMessage[]) => {
    const last = messages[messages.length - 1];
    return `${messages.length}|${last?.role}|${last?.text}|${last?.code?.source ?? ""}`;
  };
  function requestTurn(messages: ChatMessage[]) {
    const st = useSession.getState();
    const el = st.startedAt ? (Date.now() - st.startedAt) / 1000 : 0;
    const timed = segmentAt(st.plan, el, st.minSegment ?? 0);
    const pinned = codingSegRef.current;
    const index = pinned ?? timed.index;
    const secondsLeft = pinned != null ? Math.max(timed.secondsLeft, 600) : timed.secondsLeft;
    const totalLeft = totalMinutes(st.plan) * 60 - el;
    const promise = fetch("/api/turn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        setup: st.setup,
        plan: st.plan,
        profile: st.profile,
        messages,
        segmentIndex: index,
        segmentSecondsLeft: secondsLeft,
        totalSecondsLeft: totalLeft,
        codingInProgress: pinned != null,
      }),
    }).then(async (r) => ({ ok: r.ok, data: (await r.json().catch(() => ({ error: "Bad response" }))) as TurnData }));
    return { index, promise };
  }
  function speculate(draftText: string) {
    const st = useSession.getState();
    const msgs: ChatMessage[] = [...st.messages, { role: "candidate", text: draftText, at: 0, segment: st.plan[0]?.round ?? "intro" }];
    const key = turnKey(msgs);
    if (specRef.current?.key === key) return;
    const { index, promise } = requestTurn(msgs);
    promise.catch(() => {});
    specRef.current = { key, index, promise };
  }

  // Prepare Aria's opening line (and its audio) while the candidate is still on the permissions screen,
  // so the interview starts talking the moment they press Start.
  useEffect(() => {
    if (phase !== "permissions") return;
    const st = useSession.getState();
    if (!st.setup || st.messages.length > 0) return;
    if (!specRef.current || specRef.current.key !== turnKey([])) {
      const { index, promise } = requestTurn([]);
      promise.catch(() => {});
      specRef.current = { key: turnKey([]), index, promise };
    }
    const spec = specRef.current;
    let live = true;
    spec.promise.then(({ ok, data }) => {
      if (live && ok && data.say && natural) prefetchSpeech(data.say, voice);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, voice, natural]);

  async function askInterviewer(messages: ChatMessage[]) {
    {
      if (busyRef.current || endedRef.current) return;
      busyRef.current = true;
      setTurnError(null);
      setStatus("thinking");
      listener.current?.stop();
      const st = useSession.getState();
      const el = st.startedAt ? (Date.now() - st.startedAt) / 1000 : 0;
      try {
        const spec = specRef.current;
        specRef.current = null;
        const req = spec && spec.key === turnKey(messages) ? spec : requestTurn(messages);
        const index = req.index;
        let { ok, data } = await req.promise;
        if (!ok && req === spec) ({ ok, data } = await requestTurn(messages).promise); // speculative call failed: retry for real
        for (let retry = 1; !ok && retry <= 2 && !endedRef.current; retry++) {
          console.warn(`[aria] reply failed (${data.error ?? "unknown"}); retrying ${retry}/2`);
          await new Promise((r) => setTimeout(r, 800 * retry));
          ({ ok, data } = await requestTurn(messages).promise);
        }
        if (!ok) {
          // AI service is down: say so and keep listening rather than going silent.
          console.warn("[aria] reply failed after retries; asking the candidate to repeat");
          busyRef.current = false;
          setStatus("speaking");
          await speak("Sorry, I lost my connection for a second. Could you say that again?", { natural, voice });
          if (endedRef.current) return;
          setStatus("listening");
          listener.current?.start();
          return;
        }
        const turnMs = replyClockRef.current ? Math.round(performance.now() - replyClockRef.current) : 0;
        const segIdx = data.moveToNextSegment ? Math.min(index + 1, st.plan.length - 1) : index;
        if (segIdx !== index) useSession.getState().set({ minSegment: segIdx });
        const msg: ChatMessage = { role: "interviewer", text: data.say, at: Math.round(el), segment: st.plan[segIdx].round };
        useSession.getState().addMessage(msg);
        const openEditorAfterSpeaking = !!data.openCodeEditor;
        if (data.openCodeEditor) {
          codingSegRef.current = segIdx;
          if (data.codingPrompt) setCodePrompt(data.codingPrompt);
          const lang = data.codeLanguage || "python";
          if (data.codingPrompt && data.starterCode?.trim()) prefetchStubs(data.codingPrompt, lang, data.starterCode.trimEnd() + "\n");
          setCode((c) => {
            const untouched = Object.values(STARTERS).includes(c.source) || !c.source.trim() || c.source === lastStubRef.current;
            const stub = data.starterCode?.trim() ? data.starterCode.trimEnd() + "\n" : STARTERS[lang];
            if (untouched) lastStubRef.current = stub;
            return {
              ...c,
              language: untouched ? lang : c.language,
              source: untouched ? stub : c.source,
              output: untouched ? "" : c.output,
              harness: data.harness ? { language: lang, code: data.harness } : c.harness,
              stubs: untouched || data.starterCode ? { [lang]: { starter: stub, harness: data.harness } } : c.stubs,
            };
          });
        }
        setStatus("speaking");
        busyRef.current = false;
        setAriaCaption("");
        let firstAudio = true;
        await speak(data.say, {
          natural,
          voice,
          onCaption: (c) => {
            if (firstAudio && c && replyClockRef.current) {
              firstAudio = false;
              console.warn(`[aria] reply timing: answer sent → reply text ${turnMs} ms → voice started ${Math.round(performance.now() - replyClockRef.current)} ms`);
              replyClockRef.current = 0;
            }
            setAriaCaption(c);
          },
        });
        // show the editor only once Aria has finished presenting the problem
        if (openEditorAfterSpeaking && !endedRef.current) setCodeOpen(true);
        if (endedRef.current) return;
        // Safety net: if the closing line is actually a question ("are you sure you want to wrap up?"), wait for the answer.
        const timeUp = (useSession.getState().startedAt ? (Date.now() - useSession.getState().startedAt!) / 1000 : 0) >= totalMinutes(st.plan) * 60;
        if (data.endInterview && (timeUp || !/\?\s*["')]*\s*$/.test(data.say.trim()))) {
          finishRef.current();
          return;
        }
        setStatus("listening");
        listener.current?.start();
      } catch (e) {
        busyRef.current = false;
        setStatus("idle");
        setTurnError(e instanceof Error ? e.message : "Something went wrong");
      }
    }
  }

  async function saveInterviewRow() {
    // Logged-in users get a saved row; guests store nothing. Runs in the background so it can never block the start.
    const st = useSession.getState();
    if (!user || st.interviewId) return;
    try {
      const sb = supabase();
      let resumePath: string | null = null;
      const file = (window as unknown as { __resumeFile?: File }).__resumeFile;
      if (file) {
        const path = `${user.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
        const up = await sb.storage.from("resumes").upload(path, file);
        if (!up.error) resumePath = path;
      }
      const { data, error } = await sb
        .from("interviews")
        .insert({
          user_id: user.id,
          role: st.setup!.role,
          level: st.setup!.level,
          company_type: st.setup!.companyType,
          job_description: st.setup!.jobDescription ?? null,
          resume_path: resumePath,
          resume_profile: st.profile,
        })
        .select("id")
        .single();
      if (error) console.warn("[db] couldn't save interview row", error.message);
      if (data) useSession.getState().set({ interviewId: data.id });
    } catch (e) {
      console.warn("[db] save failed", e);
    }
  }

  function step(msg: string) {
    console.info("[start]", msg);
    setStartLog((l) => [...l.slice(-6), msg]);
  }

  async function begin() {
    step("Start clicked");
    if (starting) return step("Already starting…");
    if (!cam || !hasMic) return setStartError("Your microphone isn't on. Click \"Turn on mic\".");
    if (!consent) return setStartError("Please tick the consent box first.");
    const liveScreen = screen && screen.getVideoTracks()[0]?.readyState !== "ended" ? screen : null;
    if (screen && !liveScreen) setScreen(null);
    setStarting(true);
    setStartError(null);
    try {
      unlockAudio();
      step("Audio unlocked");
    } catch (e) {
      console.warn("[start] audio unlock failed", e);
    }
    // Fullscreen must be requested straight from the click; don't let it hold anything up.
    try {
      document.documentElement.requestFullscreen?.()?.catch(() => {});
    } catch {}
    try {
      const st = useSession.getState();
      if (!st.startedAt) {
        st.set({ startedAt: Date.now() });
        logEvent("start");
      }
      saveInterviewRow();
      step("Starting microphone");
      listener.current = new Listener({
        stream: cam,
        onText: (t) => setDraft((d) => (d ? d.trimEnd() + " " : "") + t),
        onState: setListenState,
        onLevel: (v) => {
          const m = meterRef.current;
          if (m) m.style.transform = `scaleX(${statusRef.current === "listening" ? v : 0})`;
        },
        onModeChange: setSttMode,
        onUnexpectedSpeech: (sec) => {
          // Only while Aria is silently preparing, and not in the first 3 s after an answer was sent
          // (people finish their sentence). While Aria talks, the mic mostly hears her own voice.
          const startedAt = Date.now() - 800 - sec * 1000;
          if (statusRef.current === "thinking" && sec >= 3 && startedAt - statusSinceRef.current > 3000) proctor.current?.recordBackgroundVoice(sec);
        },
      });
      try {
        proctor.current?.start(liveScreen);
      } catch (e) {
        console.warn("[proctor] start failed; continuing without it", e);
      }
      step("Opening interview");
      setPhase("live");

      const msgs = useSession.getState().messages;
      if (msgs.length === 0 || msgs[msgs.length - 1].role === "candidate") askInterviewer(msgs);
      else {
        setStatus("listening");
        listener.current.start();
      }
    } catch (e) {
      console.error("[start]", e);
      setStartError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  }

  async function sendAnswer(submitted?: CodeState) {
    if (statusRef.current !== "listening" || sendingRef.current) return;
    sendingRef.current = true;
    setAutoSendIn(null);
    await listener.current?.drain();
    listener.current?.stop();
    // drained text arrives through onText; let React commit it first
    await new Promise((r) => setTimeout(r, 80));
    const text = draftRef.current.trim();
    setDraft("");
    draftRef.current = "";
    const st = useSession.getState();
    const el = elapsed();
    const msg: ChatMessage = {
      role: "candidate",
      text,
      at: Math.round(el),
      segment: st.plan[segmentAt(st.plan, el, st.minSegment ?? 0).index].round,
    };
    const c = submitted ?? codeRef.current;
    if (submitted) {
      msg.code = { language: c.language, source: c.source, output: c.output || undefined, submitted: true };
      if (!msg.text) msg.text = "(submitted the code)";
      lastSentCodeRef.current = c.source;
      setCodeOpen(false);
      codingSegRef.current = null;
    }
    const codeChanged = !submitted && codeOpenRef.current && c.source.trim() && c.source !== lastSentCodeRef.current && !Object.values(STARTERS).includes(c.source) && c.source !== lastStubRef.current && !Object.values(c.stubs ?? {}).some((x) => x.starter === c.source);
    if (codeChanged) {
      msg.code = { language: c.language, source: c.source, output: c.output || undefined };
      lastSentCodeRef.current = c.source;
    }
    sendingRef.current = false;
    if (!text && !msg.code) {
      listener.current?.start();
      setStatus("listening");
      return;
    }
    silenceStageRef.current = 0;
    st.addMessage(msg);
    replyClockRef.current = performance.now();
    // Ending early is handled locally (instant, and works even if the AI service is down).
    const prevAria = [...st.messages].reverse().find((m) => m.role === "interviewer")?.text ?? "";
    if (!msg.code && askedToConfirmEnd(prevAria) && confirmsEnd(text)) {
      goodbye();
      return;
    }
    if (!msg.code && wantsToEnd(text) && !askedToConfirmEnd(prevAria)) {
      nudge("Sure. Do you want to wrap up the interview now, or keep going?", true);
      return;
    }
    askInterviewer(useSession.getState().messages);
  }

  function goodbye() {
    listener.current?.stop();
    const st = useSession.getState();
    const el = elapsed();
    const text = "Okay, thank you for your time today. I'll put your report together now.";
    st.addMessage({ role: "interviewer", text, at: Math.round(el), segment: st.plan[segmentAt(st.plan, el, st.minSegment ?? 0).index].round });
    setStatus("speaking");
    setAriaCaption("");
    speak(text, { natural, voice, onCaption: setAriaCaption }).finally(() => finishRef.current());
  }

  // Aria says a short line locally (no model call), then listens again.
  function nudge(text: string, record: boolean) {
    if (statusRef.current !== "listening" || endedRef.current) return;
    listener.current?.stop();
    if (record) {
      const st = useSession.getState();
      const el = elapsed();
      st.addMessage({ role: "interviewer", text, at: Math.round(el), segment: st.plan[segmentAt(st.plan, el, st.minSegment ?? 0).index].round });
    }
    setStatus("speaking");
    setAriaCaption("");
    speak(text, { natural, voice, onCaption: setAriaCaption }).then(() => {
      if (endedRef.current) return;
      setStatus("listening");
      listener.current?.start();
    });
  }

  const sendRef = useRef(sendAnswer);
  sendRef.current = sendAnswer;

  // Hands-free: send the answer automatically once the candidate pauses.
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => {
      const l = listener.current;
      if (statusRef.current !== "listening" || !l || sendingRef.current || typingRef.current) {
        setAutoSendIn(null);
        return;
      }
      const coding = codeOpenRef.current;
      const hasAnswer = draftRef.current.trim().length > 0;
      const sinceTyped = Date.now() - lastTypedRef.current;
      // Silence handling (not while coding: thinking and typing quietly is normal there).
      if (!hasAnswer && !l.busy && !coding && sinceTyped > 5000) {
        const listeningFor = Date.now() - statusSinceRef.current;
        const quietFor = Math.min(listeningFor, l.msSinceVoice());
        if (l.heardMs > 1200 && quietFor > 4500) {
          // They spoke but nothing came back from speech-to-text.
          console.warn(`[aria] heard ${Math.round(l.heardMs / 100) / 10}s of voice but got no text; asking to repeat`);
          nudge("Sorry, I didn't catch that. Could you say it again?", false);
          return;
        }
        if (l.heardMs < 600 && quietFor > (silenceStageRef.current === 0 ? 5000 : 9000)) {
          if (silenceStageRef.current === 0) {
            silenceStageRef.current = 1;
            console.warn("[aria] no answer after 5s; checking in");
            nudge("Take your time. Are you able to answer this one, or shall we move on to the next question?", true);
          } else {
            silenceStageRef.current = 0;
            console.warn("[aria] still no answer; moving on");
            const st = useSession.getState();
            const el = elapsed();
            st.addMessage({ role: "candidate", text: "(no answer: the candidate stayed silent)", at: Math.round(el), segment: st.plan[segmentAt(st.plan, el, st.minSegment ?? 0).index].round });
            listener.current?.stop();
            askInterviewer(useSession.getState().messages);
          }
          return;
        }
      }
      if (!hasAnswer || l.busy || sinceTyped < (coding ? 6000 : 3000)) {
        setAutoSendIn(null);
        return;
      }
      // people pause to think: wait longer for short (probably unfinished) answers and while coding
      const words = draftRef.current.trim().split(/\s+/).length;
      // Aria replies ~1.5 s after a complete answer; very short replies get a bit longer in case they're mid-thought.
      const pause = coding ? 4000 : words < 6 ? 1800 : 1100;
      const silent = l.msSinceVoice();
      if (silent > 700 && !coding) speculate(draftRef.current.trim());
      const remaining = pause - silent;
      if (remaining <= 0) {
        setAutoSendIn(null);
        sendRef.current();
      } else setAutoSendIn(remaining < 1600 ? Math.ceil(remaining / 1000) : null);
    }, 200);
    return () => clearInterval(t);
  }, [phase]);

  // Text fallback without on-screen links: start typing anywhere (outside the code editor) to open the answer box.
  useEffect(() => {
    if (phase !== "live") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (typingRef.current || statusRef.current !== "listening" || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      if (t?.closest("input, textarea, select, .monaco-editor, [contenteditable]")) return;
      setTyping(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase]);

  function repeatQuestion() {
    const last = [...s.messages].reverse().find((m) => m.role === "interviewer");
    if (!last) return;
    listener.current?.stop();
    setStatus("speaking");
    setAriaCaption("");
    speak(last.text, { natural, voice, onCaption: setAriaCaption }).then(() => {
      if (endedRef.current) return;
      setStatus("listening");
      listener.current?.start();
    });
  }

  async function finish() {
    if (endedRef.current) return;
    endedRef.current = true;
    stopSpeaking();
    listener.current?.destroy();
    const summary = proctor.current?.summary() ?? null;
    proctor.current?.stop();
    screen?.getTracks().forEach((t) => t.stop());
    cam?.getTracks().forEach((t) => t.stop());
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setPhase("finishing");
    // Coding problem still open when the interview ended: hand the unfinished code to the report.
    if (codingSegRef.current != null) {
      const c = codeRef.current;
      const st0 = useSession.getState();
      st0.addMessage({
        role: "candidate",
        text: "(the interview ended before the code was submitted)",
        at: Math.round(elapsed()),
        segment: st0.plan[codingSegRef.current].round,
        code: { language: c.language, source: c.source, output: c.output || undefined },
      });
      codingSegRef.current = null;
    }
    const st = useSession.getState();
    st.set({ proctor: summary });
    await generateReport();
  }
  finishRef.current = finish;

  async function generateReport() {
    setFinishError(null);
    const st = useSession.getState();
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          setup: st.setup,
          profile: st.profile,
          resumeText: st.resumeText,
          messages: st.messages,
          proctor: st.proctor,
          plan: st.plan,
          durationSeconds: st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      st.set({ report: data.report });
      logEvent("finish");
      if (st.interviewId) {
        const saved = await supabase()
          .from("interviews")
          .update({
            transcript: st.messages,
            proctoring: st.proctor,
            report: data.report,
            interview_score: data.report.interviewScore,
            resume_score: data.report.resume.score,
            integrity_score: data.report.integrity.score,
            verdict: data.report.verdict,
            duration_seconds: st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : null,
            status: "completed",
          })
          .eq("id", st.interviewId)
          .then(({ error }) => error, (e) => e);
        if (saved) console.warn("[db] couldn't save report; showing it from this tab", saved);
        router.push(saved ? "/report" : `/report/${st.interviewId}`);
      } else router.push("/report");
    } catch (e) {
      setFinishError(e instanceof Error ? e.message : "Report failed");
    }
  }

  // clock + hard stop 2 minutes after the plan ends
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => {
      setNow(Date.now());
      const st = useSession.getState();
      if (st.startedAt && (Date.now() - st.startedAt) / 1000 > totalMinutes(st.plan) * 60 + 120) finishRef.current();
    }, 1000);
    const fs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      clearInterval(t);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, [phase]);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [s.messages.length, status]);

  useEffect(
    () => () => {
      listener.current?.destroy();
      proctor.current?.stop();
      stopSpeaking();
    },
    [],
  );

  if (!hydrated || !s.setup) return null;

  // ---------- render ----------
  if (phase === "permissions") {
    const voiceLabel =
      voiceLoad === "ready" ? "Offline backup voice ready" : voiceLoad === "failed" ? "Offline backup voice unavailable (the main voice still works)" : typeof voiceLoad === "number"
            ? voiceCached
              ? "Loading offline backup voice from this browser's storage..."
              : `Downloading offline backup voice (one time only)... ${voiceLoad}%`
            : "";
    return (
      <div className="container-x max-w-5xl pt-12 pb-16">
        <p className="eyebrow enter">Step 2 of 2</p>
        <h1 className="enter mt-3 mb-2 text-[clamp(24px,2.8vw,32px)] font-semibold leading-[1.05] tracking-[-0.035em]">Before we start</h1>
        <p className="enter enter-2 mb-10 text-fg-2">Only your microphone is needed. Camera and screen share are optional: they only feed the integrity part of your report, and nothing is recorded.</p>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="card enter enter-2 space-y-4">
            <Step done={hasMic} title="1. Turn on your microphone" onClick={() => { unlockAudio(); shareMic(); }} button="Turn on mic" />
            <Step done={hasVideo} optional title="2. Turn on your camera" onClick={() => { unlockAudio(); shareCamera(); }} button="Turn on camera" />
            <Step done={!!screen} optional title="3. Share your entire screen" onClick={() => { unlockAudio(); shareScreen(); }} button="Share screen" />
            <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--ink)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span className="text-fg">
                I agree that this practice interview notes tab switches, full-screen exits, copy/paste and background voices, and, if I turn
                them on, eye and face tracking from my camera and my screen share. These are checked in my browser and summarised in my report.
                {user ? " The report is saved to my account." : " As a guest, nothing is stored on the server."}
              </span>
            </label>
            {permError && <p className="text-sm text-bad">{permError}</p>}
            <div className="space-y-2 rounded-xl border border-line p-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={natural} onChange={(e) => setNatural(e.target.checked)} />
                Natural AI voice
              </label>
              {natural && (
                <div className="flex gap-2">
                <select className="input py-1" value={voice} onChange={(e) => setVoice(e.target.value)}>
                  {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
                <button
                  type="button"
                  className="btn-ghost shrink-0 py-1"
                  onClick={() => {
                    unlockAudio();
                    speak("Hi, I'm your interviewer today. Whenever you're ready, we'll get started.", { natural, voice });
                  }}
                >
                  Test voice
                </button>
                </div>
              )}
              {natural && (
                <p className="text-xs text-fg-3">
                  {voiceLabel}
                  {voiceStage && voiceLoad !== "ready" && <span className="block text-fg-3">Status: {voiceStage}</span>}
                  {typeof voiceLoad === "number" && (
                    <span className="ml-1">You can start now.</span>
                  )}
                </p>
              )}
            </div>
            <button type="button" className={`btn-primary btn-lg w-full ${allGranted ? "" : "opacity-60"}`} onClick={() => { begin().catch((e) => setStartError(String(e?.message ?? e))); }}>
              {s.messages.length ? "Resume interview" : "Enter full screen and start"}
            </button>
            {startError && <p className="text-sm text-bad">{startError}</p>}
            {startLog.length > 0 && <p className="text-xs text-fg-3">{startLog.join(" → ")}</p>}
            {pageError && <p className="text-xs text-bad">Page error: {pageError}</p>}
            {!allGranted && <p className="text-xs text-warn">To start: {missing.join(", ")}.</p>}
            {hasVideo && proctorReady === "loading" && <p className="text-xs text-fg-3">Loading face tracking...</p>}
            {hasVideo && proctorReady === "failed" && <p className="text-xs text-warn">Face tracking couldn't load on this device; other checks still run.</p>}
          </div>
          <div className="card enter enter-3 space-y-4">
            <div className="relative">
              <video ref={videoRef} autoPlay muted playsInline className={`aspect-video w-full rounded-xl bg-deep object-cover [transform:scaleX(-1)] ${hasVideo ? "" : "invisible"}`} />
              {!hasVideo && <div className="absolute inset-0 grid place-items-center rounded-xl bg-deep text-sm text-fg-3">Camera off (optional)</div>}
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-fg-2">
              <li>Sit in a quiet room. If your camera is on, keep your face in view.</li>
              <li>If your mic isn't working, just start typing and an answer box will open.</li>
              <li>Just talk, like a video call. When you pause for about three seconds, your answer is sent automatically.</li>
              <li>The code editor opens after Aria presents a coding problem. Use Run to test your code and Submit when you're done.</li>
              <li>Nothing will interrupt you. Unusual activity is only noted in the final report.</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "finishing") {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <div className="card enter p-10">
          {!finishError ? (
            <>
              <div aria-hidden="true" className="mx-auto mb-6 h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink [animation-duration:600ms]" />
              <h1 className="text-xl font-semibold">Preparing your report</h1>
              <p className="mt-2 text-sm text-fg-2">Scoring every answer, your resume and the integrity checks. This takes about 20-40 seconds.</p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold">The report couldn't be generated</h1>
              <p className="mt-2 text-sm text-bad">{finishError}</p>
              <button className="btn-primary mt-4" onClick={generateReport}>Try again</button>
            </>
          )}
        </div>
      </div>
    );
  }

  const el = s.startedAt ? (now - s.startedAt) / 1000 : 0;
  const total = totalMinutes(s.plan) * 60;
  const lastAria = [...s.messages].reverse().find((m) => m.role === "interviewer");
  const youTalking = status === "listening" && listenState === "speaking";

  return (
    <div className="flex h-screen flex-col bg-bg">
      {/* top bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-bad" />
          <div className="text-sm font-medium tracking-[-0.01em]">Interview with Aria</div>
        </div>
        <div className="flex items-center gap-3">
          <span aria-label="Time left" className={`tnum min-w-[4ch] text-right font-mono text-sm ${total - el < 120 ? "text-warn" : "text-fg-2"}`}>{mmss(total - el)}</span>
          <button className="btn-ghost min-w-[118px]" aria-pressed={showTranscript} onClick={() => setShowTranscript(!showTranscript)}>{showTranscript ? "Hide transcript" : "Transcript"}</button>
          <button className="btn-ghost min-w-[92px]" aria-pressed={codeOpen} onClick={() => setCodeOpen(!codeOpen)}>{codeOpen ? "Hide code" : "Code"}</button>
          <button className="btn-danger" onClick={() => confirmEnd(() => finishRef.current())}>End</button>
        </div>
      </div>

      {(!fullscreen || !screenLive) && (
        <div className="flex items-center justify-center gap-3 bg-surface-alt py-1.5 text-xs text-warn">
          {!fullscreen && (
            <>
              You left full screen.
              <button className="link" onClick={() => document.documentElement.requestFullscreen().catch(() => {})}>Return to full screen</button>
            </>
          )}
          {!screenLive && <span>Screen sharing stopped. This is noted in the report.</span>}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* video call area */}
        <div className={`flex min-h-0 min-w-0 flex-col ${codeOpen ? "w-[42%]" : "w-full"}`}>
          <div className={`grid gap-3 p-4 ${codeOpen ? "shrink-0 grid-cols-2 [&>*]:aspect-video" : "min-h-0 flex-1 gap-4 p-5 md:grid-cols-2"}`}>
            {/* Aria tile */}
            <div className={`relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 bg-surface-alt transition-[border-color] duration-200 ${status === "speaking" ? "border-ink" : "border-transparent"}`}>
              <div className={`grid ${codeOpen ? "h-14 w-14 text-2xl" : "h-28 w-28 text-4xl"} place-items-center rounded-full bg-ink font-semibold tracking-[-0.04em] text-inverse`}>A</div>
              {status === "speaking" && (
                <div aria-hidden="true" className="speak-bars mt-5 flex h-[18px] items-end gap-1 text-fg">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span key={i} />
                  ))}
                </div>
              )}
              {status !== "speaking" && <div aria-hidden="true" className="mt-5 h-[18px]" />}
              <div className="eyebrow absolute bottom-3 left-4">Aria · Interviewer</div>
            </div>
            {/* candidate tile */}
            <div className={`relative overflow-hidden rounded-2xl border-2 bg-deep transition-[border-color] duration-200 ${youTalking ? "border-ink" : "border-transparent"}`}>
              <video ref={videoRef} autoPlay muted playsInline className={`h-full w-full object-cover [transform:scaleX(-1)] ${hasVideo ? "" : "invisible"}`} />
              {!hasVideo && (
                <div className="absolute inset-0 grid place-items-center">
                  <div className="grid h-24 w-24 place-items-center rounded-full bg-surface-alt text-2xl font-semibold text-fg-2">{(s.profile?.name ?? "You").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</div>
                </div>
              )}
              <div className="absolute bottom-3 left-4 flex items-center gap-2 rounded-md bg-black/60 px-2 py-1 text-xs text-inverse">
                You
                <span aria-hidden="true" className="h-1 w-16 overflow-hidden rounded-full bg-inverse/25">
                  <span ref={meterRef} className="block h-full origin-left bg-inverse" style={{ transform: "scaleX(0)" }} />
                </span>
              </div>
            </div>
          </div>

          {/* captions */}
          <div className={`px-6 pb-5 text-center ${codeOpen ? "min-h-0 flex-1 overflow-y-auto" : "min-h-[120px]"}`}>
            {turnError ? (
              <div className="text-sm text-bad">
                {turnError} <button className="link ml-2" onClick={() => askInterviewer(useSession.getState().messages)}>Retry</button>
              </div>
            ) : status === "listening" ? (
              <>
                {lastAria && <p className="mx-auto max-w-[60ch] text-[clamp(15px,1.5vw,19px)] font-medium leading-snug tracking-[-0.01em] text-fg">{lastAria.text}</p>}

              </>
            ) : (
              <p className="mx-auto max-w-[60ch] text-[clamp(15px,1.5vw,19px)] font-medium leading-snug tracking-[-0.01em] text-fg">{status === "speaking" ? ariaCaption : status === "thinking" ? "" : lastAria?.text}</p>
            )}
            {typing && status === "listening" && (
              <div className="mx-auto mt-3 flex max-w-3xl gap-2">
                <textarea
                  autoFocus
                  className="input h-16 flex-1 resize-none"
                  placeholder="Type your answer, then press Ctrl+Enter"
                  value={draft}
                  onChange={(e) => {
                    lastTypedRef.current = Date.now();
                    setDraft(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      sendAnswer();
                    }
                  }}
                />
                <button className="btn-primary" onClick={() => sendAnswer()}>Send</button>
              </div>
            )}
          </div>
        </div>

        {codeOpen && (
          <div className="panel-in min-h-0 flex-1 overflow-y-auto border-l border-line p-4">
            <CodePanel
              prompt={codePrompt}
              code={code}
              onChange={(c) => { lastTypedRef.current = Date.now(); setCode(c); }}
              onClose={() => setCodeOpen(false)}
              canSubmit={status === "listening"}
              onSubmit={(final) => sendRef.current(final)}
            />
          </div>
        )}

        {showTranscript && (
          <div className="panel-in w-80 shrink-0 space-y-4 overflow-y-auto border-l border-line p-4 text-sm">
            {s.messages.map((m, i) => (
              <div key={i}>
                <div className="eyebrow mb-1 !text-[11px]">{m.role === "interviewer" ? "Aria" : "You"} · {mmss(m.at)}</div>
                <div className={m.role === "candidate" ? "text-fg-2" : "text-fg"}>{m.text}{m.code && <span className="text-fg-3"> (+ code)</span>}</div>
              </div>
            ))}
            <div ref={chatEnd} />
          </div>
        )}
      </div>
    </div>
  );
}

interface TurnData {
  say: string;
  openCodeEditor?: boolean;
  codingPrompt?: string;
  codeLanguage?: string;
  starterCode?: string;
  harness?: string;
  closeCodeEditor?: boolean;
  moveToNextSegment?: boolean;
  endInterview?: boolean;
  error?: string;
}

function confirmEnd(finish: () => void) {
  // a lightweight inline confirm without a blocking browser dialog
  const el = document.getElementById("end-confirm");
  if (el) return finish();
  const div = document.createElement("div");
  div.id = "end-confirm";
  div.className = "fixed inset-0 z-50 grid place-items-center bg-black/60";
  div.innerHTML = `<div class="card enter max-w-sm p-8 text-center elevated"><p class="mb-6 text-[14px] font-medium">End the interview now and generate your report?</p><div class="flex justify-center gap-2"><button id="ec-no" class="btn-ghost">Keep going</button><button id="ec-yes" class="btn-danger">End interview</button></div></div>`;
  document.body.appendChild(div);
  div.querySelector("#ec-no")!.addEventListener("click", () => div.remove());
  div.querySelector("#ec-yes")!.addEventListener("click", () => {
    div.remove();
    finish();
  });
}

function Step({ done, title, onClick, button, optional }: { done: boolean; title: string; onClick: () => void; button: string; optional?: boolean }) {
  return (
    <div className={`flex min-h-[60px] items-center justify-between rounded-xl border p-3 transition-colors duration-200 ${done ? "border-line-strong" : "border-line"}`}>
      <span className="text-sm">{title}{optional && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-[11px] text-fg-3">Optional</span>}</span>
      {done ? (
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          Done
        </span>
      ) : (
        <button className={optional ? "btn-ghost" : "btn-primary"} onClick={onClick}>{button}</button>
      )}
    </div>
  );
}

// ---- Ending early, handled on the device ----
function askedToConfirmEnd(aria: string) {
  return /\?\s*$/.test(aria.trim()) && /\b(wrap (it |things )?up|end (the|our|this) (interview|session|call)|stop (here|now|the interview)|finish (up|here|now)|call it a day)\b/i.test(aria);
}
function confirmsEnd(answer: string) {
  const a = answer.toLowerCase().trim();
  if (/\b(keep going|continue|carry on|not yet|don'?t (end|stop)|no\b|nope)/.test(a)) return false;
  return /\b(yes|yeah|yep|yup|sure|ok(ay)?|please|go ahead|end it|wrap( it)? up|let'?s (end|stop|wrap|finish)|i('d| would)? (like|want) to (end|stop|finish)|done|that'?s it|end the interview|stop)\b/.test(a);
}
function wantsToEnd(answer: string) {
  const a = answer.toLowerCase();
  return /\b(can|could|shall) we (please )?(end|stop|finish|wrap up|close)\b|\b(i want|i'd like|i would like|let'?s|please) (to )?(end|stop|finish|wrap up)\b.*\b(interview|here|now|it|this)\b|\bend (the|this) interview\b/.test(a);
}
