"use client";
import { supabase } from "@/lib/supabase";

/** A random ID kept in this browser. It holds nothing personal; it only lets us count returning visitors. */
export function visitorId() {
  const k = "mp-visitor";
  let id = localStorage.getItem(k);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(k, id);
  }
  return id;
}

export type UsageEvent = "visit" | "start" | "finish";

/** Fire-and-forget; never blocks or breaks the page. */
export function logEvent(event: UsageEvent) {
  try {
    // one "visit" per browser per day is enough for the counts
    if (event === "visit") {
      const today = new Date().toDateString();
      if (localStorage.getItem("mp-visit") === today) return;
      localStorage.setItem("mp-visit", today);
    }
    supabase()
      .rpc("log_event", { p_visitor: visitorId(), p_event: event })
      .then(({ error }) => error && console.warn("[usage] log failed", error.message));
  } catch {}
}

export interface UsageStatus {
  ok: boolean;
  reason: "site" | "personal" | null;
  siteLeft: number;
  mineLeft: number;
  siteDaily: number;
  perDaily: number;
}

/** null means we couldn't check; the app then lets the interview go ahead. */
export async function usageStatus(): Promise<UsageStatus | null> {
  try {
    const { data, error } = await supabase().rpc("usage_status", { p_visitor: visitorId() });
    return error ? null : (data as UsageStatus);
  } catch {
    return null;
  }
}

export async function claimInterview(): Promise<UsageStatus | null> {
  try {
    const { data, error } = await supabase().rpc("claim_interview", { p_visitor: visitorId() });
    return error ? null : (data as UsageStatus);
  } catch {
    return null;
  }
}

export async function sendFeedback(rating: number, comment: string, score?: number) {
  const { error } = await supabase().rpc("submit_feedback", { p_visitor: visitorId(), p_rating: rating, p_comment: comment, p_score: score ?? null });
  if (error) throw new Error(error.message);
}

export function limitMessage(s: UsageStatus) {
  return s.reason === "site"
    ? `MockPanel has hit today's limit of ${s.siteDaily} free interviews across the site, which keeps it free for everyone. Please come back tomorrow.`
    : `You've used your ${s.perDaily} free interviews for today. Please come back tomorrow.`;
}
