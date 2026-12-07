"use client";
import { useEffect, useState } from "react";
import { reducedMotion } from "./motion";

/** Cycles through words with a slide-up swap. Width is fixed to the longest word to avoid layout shift. */
export default function WordRotator({ words, interval = 2200, className = "" }: { words: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    const t = setInterval(() => setI((x) => (x + 1) % words.length), interval);
    return () => clearInterval(t);
  }, [words.length, interval]);
  const longest = words.reduce((a, w) => (w.length > a.length ? w : a), "");
  return (
    <span className={`rotator ${className}`}>
      <span className="invisible" aria-hidden="true">{longest}</span>
      {words.map((w, k) => (
        <span key={w} aria-hidden={k !== i} className={`rotator-word ${k === i ? "is-on" : ""}`}>{w}</span>
      ))}
    </span>
  );
}
