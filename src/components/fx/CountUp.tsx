"use client";
import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

/**
 * Counts from 0 to `to` once it scrolls into view. When `to` changes later it
 * rolls from the number on screen to the new one. Writes textContent directly.
 */
export default function CountUp({ to, decimals = 0, duration = 1100, className = "" }: { to: number; decimals?: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const seen = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fmt = (v: number) => v.toFixed(decimals);
    if (reducedMotion()) {
      el.textContent = fmt(to);
      shown.current = to;
      return;
    }
    let raf = 0;
    const run = () => {
      const from = shown.current;
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 4); // strong ease-out
        shown.current = from + (to - from) * eased;
        el.textContent = fmt(shown.current);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    if (seen.current) {
      run();
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        seen.current = true;
        run();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, decimals, duration]);
  return (
    <span ref={ref} className={`tnum ${className}`}>
      {(0).toFixed(decimals)}
    </span>
  );
}
