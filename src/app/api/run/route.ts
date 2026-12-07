import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const maxDuration = 30;

// Free public code runners. Judge0 CE first, Piston as backup. Both can be self-hosted later via env vars.
const JUDGE0_URL = process.env.JUDGE0_URL || "https://ce.judge0.com";
const JUDGE0_KEY = process.env.JUDGE0_RAPIDAPI_KEY; // optional, for the RapidAPI-hosted Judge0
const PISTON_URL = process.env.PISTON_URL || "https://emkc.org/api/v2/piston";

const JUDGE0_LANG: Record<string, number> = { python: 71, javascript: 63, java: 62, cpp: 54, c: 50, sql: 82 };
const PISTON_LANG: Record<string, string> = { python: "python", javascript: "javascript", java: "java", cpp: "c++", c: "c", sql: "sqlite3" };

const body = z.object({
  language: z.enum(["python", "javascript", "java", "cpp", "c", "sql"]),
  source: z.string().max(50_000),
  stdin: z.string().max(10_000).optional(),
  harness: z.string().max(20_000).optional(),
});

async function judge0(language: string, source: string, stdin?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (JUDGE0_KEY) {
    headers["X-RapidAPI-Key"] = JUDGE0_KEY;
    headers["X-RapidAPI-Host"] = new URL(JUDGE0_URL).host;
  }
  const res = await fetch(`${JUDGE0_URL}/submissions?base64_encoded=false&wait=true`, {
    method: "POST",
    headers,
    body: JSON.stringify({ language_id: JUDGE0_LANG[language], source_code: source, stdin: stdin ?? "" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`judge0 ${res.status}`);
  const r = await res.json();
  const out = [r.compile_output, r.stdout, r.stderr, r.message].filter(Boolean).join("\n");
  return { output: out || "(no output)", status: r.status?.description ?? "Done", time: r.time, runner: "judge0" };
}

async function piston(language: string, source: string, stdin?: string) {
  const res = await fetch(`${PISTON_URL}/execute`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      language: PISTON_LANG[language],
      version: "*",
      files: [{ name: language === "java" ? "Main.java" : undefined, content: source }],
      stdin: stdin ?? "",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`piston ${res.status}`);
  const r = await res.json();
  const out = [r.compile?.output, r.run?.output].filter(Boolean).join("\n");
  return { output: out || "(no output)", status: r.run?.code === 0 ? "Accepted" : `Exit ${r.run?.code}`, runner: "piston" };
}

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { language, stdin, harness } = parsed.data;
  // Wrap the candidate's function in the interviewer's hidden test program, LeetCode style.
  const source = harness && harness.includes("USER_CODE_HERE") ? harness.replace(/^.*USER_CODE_HERE.*$/m, () => parsed.data.source) : parsed.data.source;
  const errors: string[] = [];
  for (const run of [judge0, piston]) {
    try {
      return NextResponse.json(await run(language, source, stdin));
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return NextResponse.json(
    { error: "Code runners are unavailable right now. Explain your output verbally instead.", details: errors },
    { status: 503 },
  );
}
