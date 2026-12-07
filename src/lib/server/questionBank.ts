import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { CompanyType, Level, Role, Round } from "../types";
import bundled from "@/data/questionBank.json";

export interface BankQuestion {
  round: string;
  question: string;
  probes: string | null;
  difficulty: string | null;
  source: string | null;
}

type Row = BankQuestion & { company_type: string; role: string; level: string };
let cache: { at: number; rows: Row[] } | null = null;

let loading: Promise<void> | null = null;

function refresh() {
  if (loading) return loading;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(4000) }) },
  });
  loading = (async () => {
    try {
      const { data, error } = await sb
        .from("question_bank")
        .select("company_type, round, role, level, difficulty, question, probes, source");
      if (error || !data?.length) throw new Error(error?.message ?? "empty");
      cache = { at: Date.now(), rows: data as Row[] };
    } catch (e) {
      console.warn("[question bank] DB load failed, using bundled copy", e instanceof Error ? e.message : e);
      cache = { at: Date.now() - 9 * 60 * 1000, rows: cache?.rows ?? (bundled as Row[]) }; // retry in a minute
    } finally {
      loading = null;
    }
  })();
  return loading;
}

// Never make a turn wait on the database: answer from the cached (or bundled) copy and refresh in the background.
async function all() {
  if (!cache || Date.now() - cache.at > 10 * 60 * 1000) refresh();
  return cache?.rows ?? (bundled as Row[]);
}

/** Real questions for this round, filtered by company type, role and level, shuffled. */
export async function questionsFor(opts: { round: Round; companyType: CompanyType; role: Role; level: Level; limit?: number }) {
  const rows = await all();
  const levelOk = (l: string) => l === "any" || l === opts.level || (l === "mid" && (opts.level === "mid" || opts.level === "senior"));
  const roleMatch = rows.filter((r) => r.round === opts.round && r.role === opts.role && levelOk(r.level));
  const companyMatch = rows.filter(
    (r) => r.round === opts.round && r.role === "any" && r.company_type === opts.companyType && levelOk(r.level),
  );
  const generic = rows.filter((r) => r.round === opts.round && r.role === "any" && r.company_type === "any" && levelOk(r.level));
  const domain = opts.round === "fundamentals" ? rows.filter((r) => r.round === "domain" && (r.role === opts.role || r.role === "any")) : [];
  const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const picked = [...shuffle(roleMatch), ...shuffle(companyMatch), ...shuffle(domain), ...shuffle(generic)];
  return picked.slice(0, opts.limit ?? 8);
}
