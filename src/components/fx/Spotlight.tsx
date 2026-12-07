"use client";
import { useEffect, useRef } from "react";
import { canHover, reducedMotion } from "./motion";

/** Dot grid that lights up around the cursor. Writes CSS vars on the element (rAF-throttled), no React re-renders. */
export default function Spotlight({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.parentElement;
    const layer = ref.current;
    if (!el || !layer || !canHover() || reducedMotion()) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      x = e.clientX - r.left;
      y = e.clientY - r.top;
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          layer.style.setProperty("--mx", `${x}px`);
          layer.style.setProperty("--my", `${y}px`);
          layer.style.opacity = "1";
        });
    };
    const leave = () => (layer.style.opacity = "0");
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <>
      <div aria-hidden="true" className={`dot-grid pointer-events-none absolute inset-0 ${className}`} />
      <div ref={ref} aria-hidden="true" className={`dot-grid dot-grid-lit pointer-events-none absolute inset-0 opacity-0 ${className}`} />
    </>
  );
}
