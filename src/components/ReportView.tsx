"use client";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from "recharts";
import { CHART } from "@/lib/chart";
import ScoreRing from "@/components/fx/ScoreRing";
import CountUp from "@/components/fx/CountUp";
import Reveal from "@/components/Reveal";
import { SKILL_LABELS, COMPANY_LABEL } from "@/lib/plan";
import { LEVELS, ROLES } from "@/lib/types";
import type { ChatMessage, Report, Setup } from "@/lib/types";

const RESUME_LABEL: Record<string, string> = {
  impact: "Impact and numbers",
  relevance: "Relevance to role",
  project_quality: "Project quality",
  claims_verified: "Claims backed up in interview",
  clarity_format: "Clarity and ATS format",
};

const ASPECT_LABEL: Record<string, string> = {
  structure: "Structure",
  clarity: "Clarity",
  conciseness: "Conciseness",
  thinking_aloud: "Thinking aloud",
  listening: "Answering the question",
  confidence: "Confidence",
};

function mmss(sec: number) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

function ringColor(v: number) {
  return v >= 55 ? CHART.ink : v >= 40 ? CHART.warn : CHART.bad;
}

export default function ReportView({ report, setup, messages, createdAt }: { report: Report; setup: Setup; messages?: ChatMessage[]; createdAt?: string }) {
  const radar = report.skills.map((s) => ({ skill: SKILL_LABELS[s.skill].split(" ")[0], value: s.rating }));
  return (
    <div className="container-x max-w-5xl space-y-6 pt-12 pb-20">
      <Reveal />
      <div className="enter flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Report</p>
          <h1 className="mt-3 text-[clamp(24px,2.8vw,32px)] font-semibold leading-[1.05] tracking-[-0.035em]">Interview report</h1>
          <p className="mt-2 text-fg-2 print-dark">
            {ROLES.find((r) => r.value === setup.role)?.label} · {LEVELS.find((l) => l.value === setup.level)?.label} · {COMPANY_LABEL[setup.companyType]}
            {createdAt ? ` · ${new Date(createdAt).toLocaleString()}` : ""}
          </p>
        </div>
        <button className="btn-ghost no-print" onClick={() => window.print()}>Download PDF</button>
      </div>

      <div className="card enter enter-2 grid items-center gap-6 py-8 md:grid-cols-4">
        <ScoreRing value={report.interviewScore} label="Interview score" color={ringColor(report.interviewScore)} />
        <ScoreRing value={report.resume.score} label="Resume score" color={ringColor(report.resume.score)} />
        <ScoreRing value={report.integrity.score} label="Integrity score" color={ringColor(report.integrity.score)} />
        <div className="text-center">
          <div className="tnum text-[34px] font-semibold leading-none tracking-[-0.04em]">
            <CountUp to={report.weightedAverage} decimals={2} /><span className="text-xl text-fg-3">/5</span>
          </div>
          <p className="eyebrow mt-3 print-dark">Skill average</p>
        </div>
      </div>

      {report.pace && (
        <div data-reveal className="card card-hover">
          <h2 className="mb-1 text-lg font-semibold tracking-[-0.01em]">Pace</h2>
          <p className="text-sm text-fg print-dark">
            {report.pace.roundsCovered} of {report.pace.roundsPlanned} rounds covered
            {report.pace.minutesUsed != null ? ` in ${report.pace.minutesUsed} of ${report.pace.minutesPlanned} minutes` : ""}. {report.pace.note}
          </p>
        </div>
      )}

      <div data-reveal className="card card-hover">
        <h2 className="mb-3 text-lg font-semibold tracking-[-0.01em]">Summary</h2>
        <p className="text-fg print-dark">{report.summary}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="eyebrow mb-2">Strengths</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-fg print-dark">{report.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
          <div>
            <h3 className="eyebrow mb-2">Gaps to work on</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-fg print-dark">{report.gaps.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        </div>
      </div>

      <div data-reveal className="card card-hover grid gap-6 md:grid-cols-5">
        <div className="md:col-span-2" style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="70%">
              <PolarGrid stroke={CHART.grid} />
              <PolarAngleAxis dataKey="skill" tick={{ fill: CHART.tick, fontSize: 11 }} />
              <PolarRadiusAxis domain={[0, 5]} tick={false} axisLine={false} />
              <Radar dataKey="value" stroke={CHART.ink} strokeWidth={1.5} fill={CHART.ink} fillOpacity={0.08} isAnimationActive={false} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-3 md:col-span-3">
          <h2 className="text-lg font-semibold tracking-[-0.01em]">Skill ratings <span className="text-xs font-normal text-fg-3">(weights for this company type)</span></h2>
          {report.skills.map((s) => (
            <div key={s.skill}>
              <div className="flex justify-between text-sm">
                <span>{SKILL_LABELS[s.skill]} <span className="text-fg-3">· {s.weight}%</span></span>
                <span className="tnum font-mono">{s.rating ? `${s.rating}/5` : "not assessed"}</span>
              </div>
              <div data-reveal className="mt-1.5 h-1 overflow-hidden rounded-full bg-line"><div className="fill-bar h-full rounded-full bg-ink" style={{ ["--v" as string]: s.rating / 5 }} /></div>
              <p className="mt-1 text-xs text-fg-2 print-dark">{s.reason}</p>
            </div>
          ))}
        </div>
      </div>

      {report.communication && (
        <div data-reveal className="card card-hover">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.01em]">Communication</h2>
              <p className="mt-1 max-w-xl text-sm text-fg-2 print-dark">How clearly you got your thinking across. Accent, nerves and speech-recognition errors are not counted.</p>
            </div>
            <div className="text-right">
              <div className="tnum text-3xl font-semibold tracking-[-0.03em]"><CountUp to={report.communication.score} />/100</div>
              <p className="eyebrow mt-1">Communication score</p>
            </div>
          </div>

          <div className="mt-6 grid gap-x-8 gap-y-5 md:grid-cols-2">
            {report.communication.aspects.map((a) => (
              <div key={a.aspect}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{ASPECT_LABEL[a.aspect] ?? a.aspect}</span>
                  <span className="tnum font-mono">{a.rating}/5</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line"><div className="fill-bar h-full rounded-full bg-ink" style={{ ["--v" as string]: a.rating / 5 }} /></div>
                <p className="mt-1.5 text-xs text-fg-2 print-dark">{a.note}</p>
                {a.tip && <p className="mt-1 text-xs text-fg print-dark"><span className="font-medium">Try: </span>{a.tip}</p>}
              </div>
            ))}
          </div>

          {report.communication.improvements.length > 0 && (
            <div className="mt-6 rounded-xl border border-line-strong p-4">
              <h3 className="eyebrow mb-2">Areas to improve</h3>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-fg print-dark">{report.communication.improvements.map((x, i) => <li key={i}>{x}</li>)}</ol>
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-line p-3"><div className="tnum text-xl font-semibold">{report.communication.stats.avgWords}</div><div className="eyebrow mt-1">Avg words per answer</div></div>
            <div className="rounded-xl border border-line p-3"><div className="tnum text-xl font-semibold">{report.communication.stats.longestWords}</div><div className="eyebrow mt-1">Longest answer (words)</div></div>
            <div className="rounded-xl border border-line p-3"><div className="tnum text-xl font-semibold">{report.communication.stats.fillerPer100}</div><div className="eyebrow mt-1">Fillers per 100 words</div></div>
          </div>
          <p className="mt-2 text-xs text-fg-3">These counts are for your own practice and don&apos;t affect any score. Speech recognition often drops fillers, so the filler count may be low.</p>
        </div>
      )}

      <div data-reveal className="card card-hover">
        <h2 className="mb-4 text-lg font-semibold tracking-[-0.01em]">Answer-by-answer feedback</h2>
        <div className="space-y-4">
          {report.answers.map((a, i) => (
            <details key={i} className="rounded-xl border border-line p-4 transition-colors duration-200 hover:border-line-hover open:border-line-strong" open={i < 2}>
              <summary className="flex cursor-pointer items-start justify-between gap-4 text-sm font-medium">
                <span>{a.question}</span>
                <span className={`tnum shrink-0 rounded-md border px-2 py-0.5 font-mono text-xs ${a.rating >= 4 ? "border-ink bg-ink text-inverse" : a.rating >= 3 ? "border-line-strong" : "border-bad text-bad"}`}>{a.rating}/5</span>
              </summary>
              <div className="mt-3 space-y-2 text-sm">
                <p><span className="text-fg-3">Your answer: </span>{a.answerSummary}</p>
                <p><span className="text-fg-3">Why this rating: </span>{a.reason}</p>
                <p className="rounded-lg border-l-2 border-ink bg-surface-alt p-3"><span className="font-medium">A stronger answer: </span>{a.betterAnswer}</p>
              </div>
            </details>
          ))}
        </div>
      </div>

      <div data-reveal className="card card-hover">
        <h2 className="mb-4 text-lg font-semibold tracking-[-0.01em]">Resume score: {report.resume.score}/100</h2>
        <div className="space-y-3">
          {report.resume.parts.map((p) => (
            <div key={p.part}>
              <div className="flex justify-between text-sm"><span>{RESUME_LABEL[p.part]}</span><span className="tnum font-mono">{p.score}/{p.max}</span></div>
              <div data-reveal className="mt-1.5 h-1 overflow-hidden rounded-full bg-line"><div className="fill-bar h-full rounded-full bg-ink" style={{ ["--v" as string]: p.score / p.max }} /></div>
              <p className="mt-1 text-xs text-fg-2 print-dark">{p.reason}</p>
            </div>
          ))}
        </div>
        {report.resume.unbackedClaims.length > 0 && (
          <div className="mt-4">
            <h3 className="eyebrow mb-2">Claims you couldn't back up</h3>
            <ul className="list-disc pl-5 text-sm text-fg print-dark">{report.resume.unbackedClaims.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        )}
        <div className="mt-4">
          <h3 className="eyebrow mb-2">Top fixes for your resume</h3>
          <ol className="list-decimal pl-5 text-sm text-fg print-dark">{report.resume.fixes.map((x, i) => <li key={i}>{x}</li>)}</ol>
        </div>
      </div>

      <div data-reveal className="card card-hover">
        <h2 className="mb-1 text-lg font-semibold tracking-[-0.01em]">Integrity and body language: {report.integrity.score}/100</h2>
        <p className="mb-4 text-sm text-fg-2 print-dark">{report.integrity.note}</p>
        <div className="mb-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
          <div className="rounded-xl border border-line p-4"><div className="eyebrow">Eye contact</div><div className="tnum mt-2 text-2xl font-semibold tracking-[-0.02em]">{report.integrity.eyeContactPct < 0 ? "n/a" : `${report.integrity.eyeContactPct}%`}</div></div>
          <div className="rounded-xl border border-line p-4"><div className="eyebrow">Posture / steadiness</div><div className="tnum mt-2 text-2xl font-semibold tracking-[-0.02em]">{report.integrity.eyeContactPct < 0 ? "n/a" : report.integrity.steadiness}</div></div>
          <div className="rounded-xl border border-line p-4"><div className="eyebrow">Flags (above usual)</div><div className="tnum mt-2 text-2xl font-semibold tracking-[-0.02em]">{report.integrity.flags.length}</div></div>
        </div>
        {report.integrity.flags.map((f) => (
          <div key={f.type} className="mb-3 rounded-xl border border-warn p-3">
            <div className="text-sm font-medium text-warn">{f.title}</div>
            <div className="text-xs text-fg-2 print-dark">{f.detail}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {f.occurrences.slice(0, 12).map((o, i) => (
                <div key={i} className="text-center text-[10px] text-fg-2">
                  {o.snapshot ? <img src={o.snapshot} alt={`Snapshot at ${mmss(o.at)}`} className="mb-1 h-16 rounded-md" /> : null}
                  {mmss(o.at)}{o.durationSec ? ` · ${o.durationSec}s` : ""}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {messages && messages.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">Full transcript</summary>
          <div className="mt-4 space-y-2 text-sm">
            {messages.map((m, i) => (
              <p key={i}><span className="font-mono text-xs text-fg-3">{mmss(m.at)}</span> <b>{m.role === "interviewer" ? "Aria" : "You"}:</b> {m.text}</p>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
