"use client";
import { useMemo, useState } from "react";
import { buildPlan, WEIGHTS, SKILL_LABELS, COMPANY_LABEL } from "@/lib/plan";
import type { CompanyType, SkillKey } from "@/lib/types";
import PlanTimeline from "./PlanTimeline";
import SlidePill from "./SlidePill";
import CountUp from "./CountUp";

const TYPES: CompanyType[] = ["startup", "midsize", "mnc_product", "it_services"];

/** Home-page toy: pick a company type and watch the rounds and skill weights re-shape. */
export default function PlanExplorer() {
  const [ct, setCt] = useState<CompanyType>("startup");
  const plan = useMemo(() => buildPlan({ role: "sde", level: "junior", companyType: ct, duration: "full" }), [ct]);
  const weights = WEIGHTS[ct];
  return (
    <div className="card">
      <SlidePill active={ct} className="flex flex-wrap gap-2">
      <div className="contents" role="tablist" aria-label="Company type">
        {TYPES.map((t) => (
          <button key={t} data-key={t} role="tab" aria-selected={ct === t} aria-pressed={ct === t} onClick={() => setCt(t)} className="choice px-3 py-2 text-sm">
            {COMPANY_LABEL[t]}
          </button>
        ))}
      </div>
      </SlidePill>
      <div className="mt-6">
        <div className="mb-2 flex justify-between text-xs text-fg-3"><span className="eyebrow">Rounds</span><span><CountUp to={plan.reduce((a, p) => a + p.minutes, 0)} duration={600} /> min</span></div>
        <PlanTimeline plan={plan} />
        <div key={ct} className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
          {plan.map((p, i) => <span key={p.round} className="swap-in" style={{ animationDelay: `${i * 40}ms` }}>{p.title}</span>)}
        </div>
      </div>
      <div className="mt-7 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {(Object.keys(weights) as SkillKey[]).map((k) => (
          <div key={k}>
            <div className="flex justify-between text-sm"><span className="text-fg-2">{SKILL_LABELS[k]}</span><span className="font-mono text-fg"><CountUp to={weights[k]} duration={600} />%</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="bar-live h-full rounded-full bg-ink" style={{ ["--v" as string]: weights[k] / 30 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
