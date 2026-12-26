import { NextResponse } from "next/server";
import { z } from "zod";
import { generateStructured } from "@/lib/server/ai";

// Translates the coding problem's function stub + hidden test harness into another language
// when the candidate switches the editor language.
const bodySchema = z.object({
  problem: z.string().max(6000),
  language: z.enum(["python", "javascript", "java", "cpp", "c"]),
  fromLanguage: z.string().max(20).optional(),
  fromStub: z.string().max(4000).optional(),
});

const outSchema = z.object({
  starterCode: z
    .string()
    .describe("LeetCode-style stub ONLY: the function (or class Solution with one method) with typed parameters and an empty body containing one '// your code here' or '# your code here' comment. NO main, NO input reading, NO printing."),
  harness: z
    .string()
    .describe("A complete runnable program in the same language with the exact line USER_CODE_HERE where the candidate's code goes, then calls the function on 2-3 example inputs from the problem and prints each result. Include all needed imports/headers."),
});

const NAMES: Record<string, string> = { python: "Python 3", javascript: "JavaScript (Node.js)", java: "Java (class Main for the harness)", cpp: "C++17", c: "C" };

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const b = parsed.data;
  try {
    const { data } = await generateStructured({
      schema: outSchema,
      system: "You write function stubs and hidden test harnesses for coding interview problems. Keep the same function name (adapted to the language's conventions), parameters and return type as the original stub.",
      prompt: `Language: ${NAMES[b.language]}\n\nProblem:\n${b.problem}\n\n${b.fromStub ? `Original stub (${b.fromLanguage}):\n${b.fromStub}` : ""}`,
      temperature: 0.2,
      timeoutMs: 15_000,
    });
    return NextResponse.json(data);
  } catch (e) {
    console.error("[stub]", e);
    return NextResponse.json({ error: "Couldn't convert the stub" }, { status: 503 });
  }
}
