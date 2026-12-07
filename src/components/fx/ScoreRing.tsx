"use client";
import { useEffect, useRef, useState } from "react";
import CountUp from "./CountUp";
import { CHART } from "@/lib/chart";

/** Ring that draws itself when it scrolls into view, with the number counting up. */
export default function ScoreRing({ value, size = 120, label, color = CHART.ink }: { value: number; size?: number; label?: string; color?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setOn(true), io.disconnect()), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg ref={ref} width={size} height={size} viewBox="0 0 110 110" role="img" aria-label={`${label ?? "Score"}: ${value} out of 100`}>
          <circle cx="55" cy="55" r={r} stroke={CHART.grid} strokeWidth="6" fill="none" />
          <circle
            className="ring-draw"
            cx="55"
            cy="55"
            r={r}
            stroke={color}
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={on ? c * (1 - value / 100) : c}
            transform="rotate(-90 55 55)"
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-[clamp(18px,24%,30px)] font-bold tracking-[-0.04em]" style={{ fontSize: size * 0.26 }}>
          <CountUp to={value} />
        </div>
      </div>
      {label && <span className="eyebrow mt-2 print-dark">{label}</span>}
    </div>
  );
}
