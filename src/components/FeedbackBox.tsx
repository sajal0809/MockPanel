"use client";
import { useEffect, useState } from "react";
import { sendFeedback } from "@/lib/client/usage";

/** One question after the report. Saved without a name; remembered per interview so it's asked once. */
export default function FeedbackBox({ id, score }: { id: string; score?: number }) {
  const key = `mp-feedback-${id}`;
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"ask" | "sending" | "done" | "error">("ask");
  useEffect(() => {
    if (localStorage.getItem(key)) setState("done");
  }, [key]);

  async function submit(r = rating) {
    if (!r) return;
    setState("sending");
    try {
      await sendFeedback(r, comment, score);
      localStorage.setItem(key, "1");
      setState("done");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="no-print container-x max-w-5xl pb-20">
      <div className="card swap-in">
        {state === "done" ? (
          <p className="text-sm text-fg-2">Thanks for the feedback. It helps make MockPanel better.</p>
        ) : (
          <>
            <h2 className="text-lg font-semibold tracking-[-0.01em]">How useful was this practice interview?</h2>
            <p className="mt-1 text-sm text-fg-3">One question, no name attached.</p>
            <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Rating from 1 (not useful) to 5 (very useful)">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-pressed={rating === n} onClick={() => setRating(n)} className="choice h-11 w-11 text-sm font-medium">
                  {n}
                </button>
              ))}
              <span className="ml-1 self-center text-xs text-fg-3">1 = not useful, 5 = very useful</span>
            </div>
            {rating && (
              <div className="swap-in mt-4 space-y-3">
                <textarea className="input h-20" maxLength={1000} placeholder="Anything we should fix or add? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
                <button className="btn-primary" disabled={state === "sending"} onClick={() => submit()}>
                  {state === "sending" ? "Sending..." : "Send feedback"}
                </button>
                {state === "error" && <p className="text-sm text-bad">Couldn&apos;t send it. Please try again.</p>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
