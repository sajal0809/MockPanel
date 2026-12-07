import { NextResponse } from "next/server";
import { z } from "zod";
import { generateStructured } from "@/lib/server/ai";
import { reportSchema } from "@/lib/server/schemas";
import { COMPANY_LABEL, SKILL_LABELS, WEIGHTS, verdictFor } from "@/lib/plan";
import { computeIntegrity } from "@/lib/integrity";
import type { ChatMessage, Report, ResumeProfile, Segment, Setup, SkillKey } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const RESUME_MAX = { impact: 25, relevance: 20, project_quality: 20, claims_verified: 20, clarity_format: 15 } as const;

const bodySchema = z.object({
  setup: z.any(),
  profile: z.any(),
  resumeText: z.string().max(25_000),
  messages: z.array(z.any()).max(400),
  proctor: z.any().optional(),
  plan: z.array(z.any()).optional(),
  durationSeconds: z.number().optional(),
});

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const setup = parsed.data.setup as Setup;
  const profile = parsed.data.profile as ResumeProfile;
  const messages = parsed.data.messages as ChatMessage[];

  const transcript = messages
    .map((m) => {
      const who = m.role === "interviewer" ? "INTERVIEWER" : "CANDIDATE";
      const code = m.code?.source ? `\n[CODE ${m.code.language}]\n${m.code.source.slice(0, 4000)}${m.code.output ? `\n[OUTPUT]\n${m.code.output.slice(0, 800)}` : ""}` : "";
      return `[${Math.floor(m.at / 60)}:${String(Math.floor(m.at % 60)).padStart(2, "0")}] ${who} (${m.segment}): ${m.text}${code}`;
    })
    .join("\n");

  const system = `You are a senior hiring panel lead writing an honest, evidence-based interview report. Be fair but strict, like a real ${COMPANY_LABEL[setup.companyType]} interviewer for a ${setup.level} ${setup.role} role. Base every rating ONLY on the transcript; quote or paraphrase the candidate. Refer to the candidate by first name or as \"you\"/\"the candidate\"; never assume gender (no he/she/his/her). If a skill was never tested because the interview never got to it, give it rating 0. But if the candidate was asked about it and refused, skipped it, asked to move on without trying, or ended the interview instead of answering, rate it 1 (that is evidence, not missing evidence). Speech was transcribed automatically, so ignore transcription errors: misheard words, repeated fragments, and stray keyword lists (e.g. \"Terms, Redis, Kubernetes, DSA\") are speech-recognition noise, not the candidate's words. Never lower Communication or any other rating because of such noise; judge Communication only on structure, clarity and reasoning.

Skill rubric. Use behaviourally anchored levels (like Google/Meta/Amazon scorecards): 5 = strong hire, 4 = hire, 3 = lean hire, 2 = lean no hire, 1 = no hire. Half points (e.g. 3.5) are allowed when evidence sits between two anchors. Rate only what the transcript shows; if there is too little evidence for a skill, give 0 (not assessed) rather than a low score.
- project_depth: 5 = architecture, own contribution, trade-offs and numbers without prompting. 4 = clear ownership and decent depth, minor gaps on follow-ups. 3 = explains what was built and their part, but thin on why/trade-offs. 2 = vague, mostly team-level, struggles with follow-ups. 1 = cannot explain listed work.
- problem_solving: 5 = several approaches with trade-offs, picks the optimal one, states complexity, tests edge cases, working code. 4 = optimal approach and complexity with little help, code mostly correct (small bugs fixed or trivial). 3 = reaches a correct or near-optimal approach (possibly with a hint) and explains complexity, but code is incomplete, unsubmitted, or has minor syntax bugs. 2 = brute force only or needed substantial help; code largely missing or wrong. 1 = no workable approach.
  Partial credit: judge the reasoning, approach and complexity analysis first, code second. A minor syntax slip (wrong method arguments, missing semicolon) in otherwise correct logic costs at most half a point. Unfinished or unsubmitted code caps this skill at 3.5, never below what the spoken approach earned.
- cs_fundamentals: 5 = correct and precise, with an example from their own work. 4 = correct with small imprecision. 3 = mostly correct, surface level. 2 = notable misconceptions. 1 = incorrect.
- design: 5 = clear components, data model, justified storage/API choices, handles scale and failure. 4 = sensible design with small gaps. 3 = reasonable high-level outline, light on data model or scale. 2 = vague idea only, or says they are unfamiliar and offers little. 1 = no meaningful attempt.
- communication: 5 = structured, concise, thinks aloud throughout. 4 = clear and easy to follow. 3 = understandable, some rambling or needs prompting to explain. 2 = often hard to follow even after clarification. 1 = could not convey ideas. Do NOT penalise accent, filler words ("um"), nervousness, shyness, small amounts of repetition, or anything that looks like a transcription error. Judge clarity of reasoning, not polish of speech.
- behavioral: 5 = STAR answers with a real result and reflection. 4 = good STAR with a result. 3 = relevant story, missing result or own role. 2 = generic or hypothetical. 1 = no relevant example.
Communication breakdown (the "communication" field): rate each aspect 1-5 with the same anchors and the same rule to ignore accent, transcription noise and nervous fillers.
- structure: answers have a clear shape (context, approach, result; or a plan before details).
- clarity: ideas and technical terms are explained so a listener can follow.
- conciseness: gets to the point; answer length fits the question.
- thinking_aloud: narrates reasoning while solving and designing, instead of going silent or only stating conclusions.
- listening: answers the question actually asked; asks clarifying questions when needed.
- confidence: commits to an answer, handles not-knowing honestly and constructively (e.g. "I haven't built one, but I'd start by...").
Notes and tips must point to specific moments ("When asked about Redis, you described JSON attributes instead of why Redis...") and the tip must be something they can practise. The average of the six aspects should agree with the communication skill rating.
A candidate who answered correctly after a hint should still land at 3 or above for that item; reserve 2 and below for answers that were mostly wrong or absent.

Resume score parts (score each out of its max): impact (25: bullets show outcomes with numbers), relevance (20: skills/projects match the role and level${setup.jobDescription ? " and the job description" : ""}), project_quality (20: non-trivial projects with real design decisions, beyond CRUD), claims_verified (20: stack items and claims the candidate could explain when asked in the interview), clarity_format (15: concise, action verbs, no typos, ATS-readable single-column text, right length for level).`;

  const prompt = `RESUME TEXT:\n"""${parsed.data.resumeText.slice(0, 15000)}"""\n\nPARSED PROFILE: ${JSON.stringify(profile).slice(0, 4000)}\n${setup.jobDescription ? `\nJOB DESCRIPTION:\n${setup.jobDescription.slice(0, 3000)}\n` : ""}\nINTERVIEW TRANSCRIPT:\n${transcript.slice(0, 60000)}`;

  try {
    const { data, model } = await generateStructured({ schema: reportSchema, system, prompt, temperature: 0.2, tier: "smart" });
    const weights = WEIGHTS[setup.companyType];
    const keys = Object.keys(weights) as SkillKey[];
    const skills = keys.map((k) => {
      const r = data.skills.find((s) => s.skill === k);
      const rating = Math.max(0, Math.min(5, Math.round((r?.rating ?? 0) * 10) / 10));
      return { skill: k, rating, reason: r?.reason ?? "Not assessed in this interview.", weight: weights[k] };
    });
    const assessed = skills.filter((s) => s.rating > 0);
    const wsum = assessed.reduce((a, s) => a + s.weight, 0);
    const avg = wsum ? assessed.reduce((a, s) => a + s.rating * s.weight, 0) / wsum : 1;
    // Pace: credit for getting through every planned round within the time limit.
    const plan = (parsed.data.plan ?? []) as Segment[];
    const core = plan.filter((p) => p.round !== "intro" && p.round !== "wrapup").map((p) => p.round);
    const reached = new Set(messages.filter((m) => m.role === "interviewer").map((m) => m.segment));
    const covered = core.filter((r) => reached.has(r)).length;
    const coverage = core.length ? covered / core.length : 1;
    const minutesPlanned = plan.reduce((a, p) => a + p.minutes, 0);
    const usedSec = parsed.data.durationSeconds ?? null;
    const minutesUsed = usedSec != null ? Math.round(usedSec / 60) : null;
    // Completion = how much of the interview actually happened: rounds reached and time used (finishing within
    // ~85% of the planned time counts as full). Quitting early leaves skills unassessed, so it must cost real points.
    const timeShare = usedSec != null && minutesPlanned ? Math.min(1, usedSec / (0.85 * minutesPlanned * 60)) : coverage;
    const completion = (coverage + timeShare) / 2;
    const multiplier = Math.round((0.4 + 0.6 * completion) * 100) / 100;
    const pace = {
      roundsPlanned: core.length,
      roundsCovered: covered,
      coveragePct: Math.round(completion * 100),
      minutesUsed,
      minutesPlanned,
      multiplier,
      note:
        multiplier >= 0.99
          ? "You got through every round in the planned time, so nothing was deducted for pace or completion."
          : `The interview was ${Math.round(completion * 100)}% complete (${covered} of ${core.length} rounds reached${minutesUsed != null ? `, ${minutesUsed} of ${minutesPlanned} minutes used` : ""}), so the interview score was multiplied by ${multiplier}. Skills that were never reached can't earn credit, so ending early or skipping rounds costs real points.`,
    };
    // Curve so anchors read naturally: 1/5≈25 (no hire), 2/5≈46, 3/5≈65 (lean hire), 4/5≈83 (hire), 5/5=100, then scaled by pace.
    const interviewScore = Math.round(100 * Math.pow(Math.max(0, avg) / 5, 0.85) * multiplier);

    const parts = (Object.keys(RESUME_MAX) as (keyof typeof RESUME_MAX)[]).map((p) => {
      const r = data.resume.parts.find((x) => x.part === p);
      const max = RESUME_MAX[p];
      return { part: p, max, score: Math.max(0, Math.min(max, Math.round(r?.score ?? 0))), reason: r?.reason ?? "" };
    });

    // Communication: aspect ratings from the model, plus simple transcript stats (informational, not scored).
    const ASPECTS = ["structure", "clarity", "conciseness", "thinking_aloud", "listening", "confidence"] as const;
    const aspects = ASPECTS.map((a) => {
      const r = data.communication?.aspects?.find((x) => x.aspect === a);
      return { aspect: a, rating: Math.max(0, Math.min(5, Math.round((r?.rating ?? 0) * 2) / 2)), note: r?.note ?? "", tip: r?.tip ?? "" };
    }).filter((a) => a.rating > 0);
    const commAvg = aspects.length ? aspects.reduce((x, a) => x + a.rating, 0) / aspects.length : 0;
    const spoken = messages.filter((m) => m.role === "candidate" && !m.code?.source && m.text.trim() && !m.text.startsWith("["));
    const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
    const totalWords = spoken.reduce((x, m) => x + wordsOf(m.text), 0);
    const fillers = spoken.reduce((x, m) => x + (m.text.match(/\b(um+|uh+|erm|hmm+|you know|basically|actually|i mean|sort of|kind of)\b/gi)?.length ?? 0), 0);
    const communication = aspects.length
      ? {
          score: Math.round(100 * Math.pow(commAvg / 5, 0.85)),
          aspects,
          improvements: (data.communication?.improvements ?? []).slice(0, 3),
          stats: {
            answers: spoken.length,
            avgWords: spoken.length ? Math.round(totalWords / spoken.length) : 0,
            fillerPer100: totalWords ? Math.round((fillers / totalWords) * 1000) / 10 : 0,
            longestWords: spoken.reduce((x, m) => Math.max(x, wordsOf(m.text)), 0),
          },
        }
      : undefined;

    const report: Report = {
      interviewScore: Math.max(0, Math.min(100, interviewScore)),
      weightedAverage: Math.round(avg * 100) / 100,
      verdict: verdictFor(avg),
      summary: data.summary,
      skills,
      answers: data.answers.map((a) => ({ ...a, rating: Math.max(1, Math.min(5, Math.round(a.rating))) })),
      strengths: data.strengths,
      gaps: data.gaps,
      resume: {
        score: parts.reduce((a, p) => a + p.score, 0),
        parts,
        unbackedClaims: data.resume.unbackedClaims,
        fixes: data.resume.fixes,
      },
      integrity: computeIntegrity(parsed.data.proctor),
      communication,
      pace,
    };
    return NextResponse.json({ report, model, labels: SKILL_LABELS });
  } catch (e) {
    console.error("[report]", e);
    return NextResponse.json({ error: "Couldn't generate the report right now. Please retry in a minute." }, { status: 503 });
  }
}
