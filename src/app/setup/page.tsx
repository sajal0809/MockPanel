"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/client/useAuth";
import { loadKokoro } from "@/lib/client/tts";
import { useSession } from "@/lib/store";
import { buildPlan, totalMinutes } from "@/lib/plan";
import SlidePill from "@/components/fx/SlidePill";
import CountUp from "@/components/fx/CountUp";
import { claimInterview, limitMessage, usageStatus, type UsageStatus } from "@/lib/client/usage";
import PlanTimeline from "@/components/fx/PlanTimeline";
import { reducedMotion } from "@/components/fx/motion";
import { COMPANY_TYPES, LEVELS, ROLES, type CompanyType, type DurationMode, type Level, type ResumeProfile, type Role } from "@/lib/types";

export default function SetupPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const session = useSession();
  const [guest, setGuest] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ResumeProfile | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [role, setRole] = useState<Role>("sde");
  const [level, setLevel] = useState<Level>("fresher");
  const [companyType, setCompanyType] = useState<CompanyType>("startup");
  const [jd, setJd] = useState("");
  const [duration, setDuration] = useState<DurationMode>("quick");
  const [drag, setDrag] = useState(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const [usage, setUsage] = useState<UsageStatus | null>(null);
  const [claiming, setClaiming] = useState(false);
  const blocked = !!usage && !usage.ok;

  useEffect(() => {
    setGuest(new URLSearchParams(location.search).get("guest") === "1");
    // Start loading the interviewer's voice now so it's ready by the permissions step.
    loadKokoro();
  }, []);

  // Daily limit: check before the candidate spends time on the form.
  useEffect(() => {
    if (loading) return;
    usageStatus().then(setUsage);
  }, [loading, user]);

  async function parse(f: File) {
    if (f.size > 4 * 1024 * 1024) {
      setError("That file is larger than 4 MB. Export a smaller PDF (text-only resumes are usually under 1 MB).");
      return;
    }
    setFile(f);
    setParsing(true);
    setError(null);
    setProfile(null);
    const fd = new FormData();
    fd.append("file", f);
    try {
      const res = await fetch("/api/resume", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProfile(data.profile);
      setResumeText(data.text);
      const yrs = data.profile?.yearsOfExperience ?? 0;
      setLevel(yrs >= 5 ? "senior" : yrs > 3 ? "mid" : yrs >= 1 ? "junior" : "fresher");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read the resume");
    } finally {
      setParsing(false);
    }
  }

  const setup = { role, level, companyType, jobDescription: jd.trim() || undefined, duration };
  const plan = buildPlan(setup);

  async function start() {
    if (!profile || !file || claiming) return;
    setClaiming(true);
    const claim = await claimInterview();
    setClaiming(false);
    if (claim && !claim.ok) {
      setUsage(claim);
      return;
    }
    session.reset();
    session.set({ setup, profile, resumeText, resumeFileName: file.name, plan });
    // keep the file in memory for upload after login users start (guest: never uploaded)
    (window as unknown as { __resumeFile?: File }).__resumeFile = file;
    router.push("/interview");
  }

  if (!loading && !user && !guest) {
    return (
      <div className="mx-auto max-w-md px-6 py-16">
        <div className="card enter p-8 text-center">
          <h1 className="mb-2 text-[22px] font-semibold tracking-[-0.02em]">How do you want to continue?</h1>
          <p className="mb-6 text-sm text-fg-2">Log in to save reports to your dashboard, or try once as a guest.</p>
          <div className="flex flex-col gap-3">
            <button className="btn-primary" onClick={() => router.push("/login")}>Log in / Sign up</button>
            <button className="btn-ghost" onClick={() => setGuest(true)}>Continue as guest</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-x max-w-5xl pt-12 pb-20">
      <p className="eyebrow enter">New interview</p>
      <h1 className="enter mt-3 mb-2 text-[clamp(24px,2.8vw,32px)] font-semibold leading-[1.05] tracking-[-0.035em]">Set up your interview</h1>
      <p className="enter enter-2 mb-10 text-fg-2">
        {user ? "This interview will be saved to your dashboard." : "Guest mode: nothing is saved. Download your report at the end."}
      </p>

      {blocked && usage && <div className="enter mb-6 rounded-xl border border-warn/50 bg-surface p-4 text-sm text-warn">{limitMessage(usage)}</div>}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card enter enter-2 self-start">
          <h2 className="mb-4 flex items-baseline gap-3 text-lg font-semibold tracking-[-0.01em]"><span className="eyebrow">01</span>Your resume</h2>
          <label
            data-drag={drag}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) parse(f); }}
            className="dropzone flex min-h-[148px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line-hover p-8 text-center hover:border-line-strong hover:bg-surface-alt focus-within:border-line-strong">
            <svg aria-hidden="true" className="drop-icon mb-3 text-pop" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && parse(e.target.files[0])}
            />
            <span className="text-sm">{file ? file.name : "Upload PDF or DOCX (max 4 MB)"}</span>
            <span className="mt-1 text-xs text-fg-3">{parsing ? "Reading your resume..." : "Drop it here or click to choose"}</span>
          </label>
          {error && <p className="mt-3 text-sm text-bad">{error}</p>}
          {profile && !parsing && (
            <p className="mt-3 flex items-center gap-2 text-sm text-ok">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
              Resume read successfully
            </p>
          )}
        </div>

        <div className="card enter enter-3 space-y-5">
          <h2 className="flex items-baseline gap-3 text-lg font-semibold tracking-[-0.01em]"><span className="eyebrow">02</span>The interview</h2>
          <div>
            <label className="label">Length</label>
            <SlidePill active={duration} className="flex gap-2">
              {(["quick", "full"] as const).map((d) => (
                <button key={d} data-key={d} type="button" aria-pressed={duration === d} onClick={() => setDuration(d)} className="choice min-h-[44px] flex-1 p-2 text-sm">
                  {d === "full" ? "Full interview (45–60 min)" : "Quick practice (15 min)"}
                </button>
              ))}
            </SlidePill>
          </div>
          <div>
            <label className="label">Role</label>
            <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Level</label>
            <select className="input" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              {LEVELS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Company type</label>
            <SlidePill active={companyType} className="grid grid-cols-2 gap-2">
              {COMPANY_TYPES.map((c) => (
                <button
                  key={c.value}
                  data-key={c.value}
                  type="button"
                  aria-pressed={companyType === c.value}
                  onClick={() => {
                    setCompanyType(c.value);
                    // bring the Continue button into view so the next step is obvious
                    setTimeout(() => continueRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" }), 150);
                  }}
                  className="choice group p-3 text-left text-sm"
                >
                  <div className="font-medium">{c.label}</div>
                  <div className="text-xs text-fg-3 group-aria-pressed:text-inverse/70">{c.hint}</div>
                </button>
              ))}
            </SlidePill>
          </div>
          <div>
            <label className="label">Job description (optional)</label>
            <textarea className="input h-24" placeholder="Paste the JD to tailor questions and the resume score" value={jd} onChange={(e) => setJd(e.target.value)} />
          </div>
          <div className="rounded-xl border border-line p-4 text-xs text-fg-2">
            <div className="mb-2 flex justify-between"><span className="eyebrow">Plan</span><span className="font-medium text-fg"><CountUp to={totalMinutes(plan)} duration={600} /> min</span></div>
            <div className="mb-3"><PlanTimeline plan={plan} compact /></div>
            <div key={`${companyType}-${level}-${duration}`}>
              {plan.map((p, i) => (
                <div key={p.round} className="swap-in flex justify-between py-0.5" style={{ animationDelay: `${i * 35}ms` }}><span>{p.title}</span><span className="tnum">{p.minutes} min</span></div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-4">
        {usage && (
          <p className={`text-sm ${blocked ? "text-warn" : "text-fg-3"}`}>
            {blocked ? limitMessage(usage) : `${usage.mineLeft} free interview${usage.mineLeft === 1 ? "" : "s"} left for you today.`}
          </p>
        )}
        <button ref={continueRef} className="btn-primary btn-lg" disabled={!profile || parsing || blocked || claiming} onClick={start}>
          {claiming ? "Checking..." : "Continue to permissions"}
        </button>
      </div>
    </div>
  );
}
