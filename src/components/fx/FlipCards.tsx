"use client";
import { useState } from "react";

const CARDS = [
  { tag: "Resume", q: "Your resume says you cut API latency by 60%. What exactly did you change?", a: ["What you owned vs the team", "The before and after numbers", "Why that fix, and what you'd try next"] },
  { tag: "Coding", q: "Return the length of the longest substring without repeating characters.", a: ["Brute force first, then a sliding window", "Time and space complexity, said out loud", "Edge cases: empty string, all same chars"] },
  { tag: "Design", q: "How would you design a URL shortener for a million users a day?", a: ["API and data model before boxes", "Read-heavy: caching and key generation", "Trade-offs you'd revisit at 10x scale"] },
];

/** Click or press Enter to flip a sample question and see what Aria listens for. */
export default function FlipCards() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {CARDS.map((c, i) => (
        <button
          key={c.tag}
          type="button"
          data-reveal
          style={{ transitionDelay: `${i * 80}ms` }}
          onClick={() => setOpen(open === i ? null : i)}
          aria-pressed={open === i}
          aria-label={`${c.tag} question. ${open === i ? "Showing what Aria listens for" : "Flip to see what Aria listens for"}`}
          className="flip h-[230px] text-left"
        >
          <span className={`flip-inner ${open === i ? "is-flipped" : ""}`}>
            <span className="flip-face card flex h-full flex-col">
              <span className="eyebrow">{c.tag} question</span>
              <span className="mt-4 text-[17px] font-medium leading-snug tracking-[-0.01em]">&ldquo;{c.q}&rdquo;</span>
              <span className="mt-auto flex items-center gap-2 text-xs text-fg-3">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5" /></svg>
                Click to see what Aria listens for
              </span>
            </span>
            <span className="flip-face flip-back card flex h-full flex-col !border-ink">
              <span className="eyebrow !text-pop">What a strong answer covers</span>
              <span className="mt-4 space-y-2.5">
                {c.a.map((x, k) => (
                  <span key={k} className="flex gap-2.5 text-sm text-fg">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-ink" aria-hidden="true" />{x}
                  </span>
                ))}
              </span>
              <span className="mt-auto text-xs text-fg-3">Click to flip back</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
