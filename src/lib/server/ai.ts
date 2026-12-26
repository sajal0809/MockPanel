import "server-only";
import { generateText, Output, type ModelMessage, type JSONValue } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import type { z } from "zod";

const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY });
const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

// Free-tier models (checked Dec 2026). Override with env vars if Google/Groq rename them.
// "fast" is used for live interview turns and resume parsing (needs ~1-2 s replies),
// "smart" for the final report, where quality matters more than speed.
const MODELS = {
  fast: {
    google: [process.env.GEMINI_FAST_MODEL || "gemini-flash-lite-latest", process.env.GEMINI_FAST_FALLBACK || "gemini-3.1-flash-lite", process.env.GEMINI_SMART_MODEL || "gemini-3.5-flash"],
    groq: [process.env.GROQ_MODEL || "openai/gpt-oss-120b", process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b"],
    timeoutMs: 8_000,
    hedgeMs: 1_800, // if a model hasn't answered by then, start the next one in parallel and take whichever is first
  },
  smart: {
    google: [process.env.GEMINI_SMART_MODEL || "gemini-3.5-flash", process.env.GEMINI_FAST_MODEL || "gemini-flash-lite-latest"],
    groq: [process.env.GROQ_MODEL || "openai/gpt-oss-120b", process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b"],
    timeoutMs: 90_000,
    hedgeMs: 45_000,
  },
};

type Tier = keyof typeof MODELS;

function modelChain(tier: Tier) {
  const cfg = MODELS[tier];
  const chain: { name: string; model: Parameters<typeof generateText>[0]["model"]; google: boolean }[] = [];
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY)
    for (const id of new Set(cfg.google)) chain.push({ name: `google:${id}`, model: google(id), google: true });
  if (process.env.GROQ_API_KEY)
    for (const id of new Set(cfg.groq)) chain.push({ name: `groq:${id}`, model: groq(id), google: false });
  if (!chain.length) throw new Error("No AI key configured. Add GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY to .env.local");
  return chain;
}

/**
 * Structured generation over the free-tier model chain. Models are tried in order; a failure starts the next one
 * at once, and a slow model gets a "hedge" (the next model starts in parallel after hedgeMs). First success wins.
 */
export async function generateStructured<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  messages?: ModelMessage[];
  prompt?: string;
  temperature?: number;
  tier?: Tier;
  /** per-model timeout override, e.g. longer for resume parsing */
  timeoutMs?: number;
}): Promise<{ data: z.infer<S>; model: string }> {
  const tier = opts.tier ?? "fast";
  const cfg = { ...MODELS[tier], ...(opts.timeoutMs ? { timeoutMs: opts.timeoutMs, hedgeMs: Math.max(MODELS[tier].hedgeMs, opts.timeoutMs / 3) } : {}) };
  const chain = modelChain(tier);
  const errors: string[] = [];
  const controllers: AbortController[] = [];

  const attempt = async ({ name, model, google: isGoogle }: (typeof chain)[number]) => {
    const ctrl = new AbortController();
    controllers.push(ctrl);
    const base = {
      model,
      system: opts.system,
      temperature: opts.temperature ?? 0.6,
      maxRetries: 0,
      abortSignal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(cfg.timeoutMs)]),
      output: Output.object({ schema: opts.schema }),
      // Groq strict JSON schema rejects optional fields; non-strict schema mode accepts ours as-is.
      providerOptions: (isGoogle
        ? { google: { thinkingConfig: { thinkingLevel: tier === "fast" ? "minimal" : "low" } } }
        : { groq: { strictJsonSchema: false, reasoningEffort: tier === "fast" ? "low" : "medium" } }) as Record<string, Record<string, JSONValue>>,
    };
    const result = opts.messages
      ? await generateText({ ...base, messages: opts.messages })
      : await generateText({ ...base, prompt: opts.prompt ?? "" });
    return { data: result.output as z.infer<S>, model: name };
  };

  return new Promise((resolve, reject) => {
    let next = 0;
    let running = 0;
    let done = false;
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;
    const launch = () => {
      if (done || next >= chain.length) return;
      const m = chain[next++];
      running++;
      clearTimeout(hedgeTimer);
      hedgeTimer = setTimeout(launch, cfg.hedgeMs);
      attempt(m).then(
        (r) => {
          if (done) return;
          done = true;
          clearTimeout(hedgeTimer);
          controllers.forEach((c) => c.abort()); // cancel the slower hedged calls
          resolve(r);
        },
        (e) => {
          running--;
          if (done) return;
          const msg = e instanceof Error ? e.message : String(e);
          errors.push(`${m.name}: ${msg.slice(0, 200)}`);
          console.warn("[ai] model failed, trying next", m.name, msg.slice(0, 300));
          if (next < chain.length) launch();
          else if (running === 0) {
            done = true;
            clearTimeout(hedgeTimer);
            reject(new Error("All AI models failed. " + errors.join(" | ")));
          }
        },
      );
    };
    launch();
  });
}

export function groqClient() {
  return groq;
}
