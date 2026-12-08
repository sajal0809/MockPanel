"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Wraps a group of .choice buttons and slides one violet pill to the pressed one
 * (instead of each button switching colour on its own). Buttons keep aria-pressed.
 */
export default function SlidePill({ active, className = "", children }: { active: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const el = root.querySelector<HTMLElement>(`[data-key="${CSS.escape(active)}"]`);
      if (!el) return setBox(null);
      setBox({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [active]);
  useLayoutEffect(() => {
    if (box) requestAnimationFrame(() => (first.current = false));
  }, [box]);
  return (
    <div ref={ref} className={`slide-group relative ${className}`}>
      {box && (
        <span
          aria-hidden="true"
          className="slide-pill"
          data-instant={first.current || undefined}
          style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }}
        />
      )}
      {children}
    </div>
  );
}
