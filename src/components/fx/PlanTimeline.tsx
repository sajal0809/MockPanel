import type { Segment } from "@/lib/types";

/** Horizontal timeline: one block per round, width = minutes. Widths animate when the plan changes. */
export default function PlanTimeline({ plan, compact = false }: { plan: Segment[]; compact?: boolean }) {
  const total = plan.reduce((a, p) => a + p.minutes, 0) || 1;
  return (
    <div>
      <div className={`flex w-full gap-1 ${compact ? "h-2" : "h-10"}`}>
        {plan.map((p, i) => (
          <div
            key={p.round}
            title={`${p.title}: ${p.minutes} min`}
            className={`timeline-seg group relative overflow-hidden rounded-md ${i % 2 ? "bg-ink/55" : "bg-ink"}`}
            style={{ flexGrow: p.minutes, flexBasis: 0, ["--i" as string]: i }}
          >
            {!compact && p.minutes / total > 0.09 && (
              <span className="absolute inset-0 grid place-items-center truncate px-1 text-[11px] font-medium text-inverse">{p.minutes}m</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
