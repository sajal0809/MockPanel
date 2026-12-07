"use client";
import { useEffect, useRef } from "react";
import { canHover, reducedMotion } from "./motion";

/** Pulls its child a few pixels toward the cursor; springs back on leave. */
export default function Magnetic({ children, strength = 0.25 }: { children: React.ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canHover() || reducedMotion()) return;
    let raf = 0;
    let dx = 0;
    let dy = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      dx = (e.clientX - (r.left + r.width / 2)) * strength;
      dy = (e.clientY - (r.top + r.height / 2)) * strength;
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          el.style.transform = `translate(${dx}px, ${dy}px)`;
        });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      el.style.transform = "";
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [strength]);
  return (
    <span ref={ref} className="magnetic inline-block">
      {children}
    </span>
  );
}
