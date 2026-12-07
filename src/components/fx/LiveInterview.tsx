"use client";
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

const SCRIPT: { who: "Aria" | "You"; text: string }[] = [
  { who: "Aria", text: "Your resume says the dashboard cut reconciliation time by 80%. What did it actually automate?" },
  { who: "You", text: "A nightly job matched ledger rows by transaction ID and amount, and flagged the rest for review." },
  { who: "Aria", text: "Matched on amount but not on ID. How did you handle those?" },
  { who: "You", text: "They went to a review queue with the closest candidates ranked by date and counterparty." },
  { who: "Aria", text: "Okay. What would break first at ten times the volume?" },
];

/** The hero's mock interview: lines type out one by one, with a speaking indicator, then loop. */
export default function LiveInterview() {
  const [shown, setShown] = useState<{ who: string; text: string }[]>([]);
  const [typing, setTyping] = useState("");
  const [who, setWho] = useState<"Aria" | "You">("Aria");
  const [clock, setClock] = useState(18 * 60 + 42);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion()) {
      setShown(SCRIPT.slice(0, 3));
      return;
    }
    let cancelled = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await sleep(900);
      while (!cancelled) {
        for (const line of SCRIPT) {
          if (cancelled) return;
          setWho(line.who);
          for (let i = 1; i <= line.text.length && !cancelled; i++) {
            setTyping(line.text.slice(0, i));
            await sleep(line.who === "Aria" ? 22 : 16);
          }
          await sleep(500);
          setTyping("");
          setShown((s) => [...s.slice(-2), line]);
          await sleep(700);
        }
        await sleep(1500);
        setShown([]);
      }
    })();
    const t = setInterval(() => setClock((c) => c + 1), 1000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="tilt-shadow rounded-xl border border-line-strong bg-surface">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="eyebrow flex items-center gap-2">
          <span className="live-dot" aria-hidden="true" />
          Interview with Aria
        </span>
        <span className="eyebrow tnum">
          {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, "0")}
        </span>
      </div>
      <div ref={box} className="flex h-[300px] flex-col justify-end gap-5 overflow-hidden px-5 py-6 text-[14px] leading-relaxed [mask-image:linear-gradient(to_bottom,transparent,black_28%)]" aria-live="off">
        {shown.map((l, i) => (
          <div key={`${l.text}-${i}`} className="line-in">
            <div className="eyebrow mb-1">{l.who}</div>
            <p className={l.who === "You" ? "text-fg-2" : ""}>{l.text}</p>
          </div>
        ))}
        {typing && (
          <div>
            <div className="eyebrow mb-1 flex items-center gap-2">
              {who}
              {who === "Aria" ? (
                <span className="speak-bars flex h-3 items-end gap-[3px] text-fg" aria-hidden="true">
                  <span style={{ height: 12, width: 3 }} />
                  <span style={{ height: 12, width: 3 }} />
                  <span style={{ height: 12, width: 3 }} />
                </span>
              ) : (
                <span className="text-fg-3">speaking</span>
              )}
            </div>
            <p className={who === "You" ? "text-fg-2" : ""}>
              {typing}
              <span className="caret" aria-hidden="true" />
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
