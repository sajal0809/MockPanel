import "server-only";
import { z } from "zod";

export const resumeProfileSchema = z.object({
  name: z.string().optional().describe("Candidate name if present"),
  summary: z.string().describe("Two-sentence summary of the candidate"),
  yearsOfExperience: z.number().optional(),
  skills: z.array(z.string()),
  techStack: z.array(z.string()).describe("Languages, frameworks, databases, tools"),
  projects: z.array(z.object({ name: z.string(), description: z.string(), tech: z.array(z.string()) })),
  experience: z.array(
    z.object({ company: z.string(), title: z.string(), duration: z.string().optional(), highlights: z.array(z.string()) }),
  ),
  education: z.array(z.string()),
});

export const turnSchema = z.object({
  say: z
    .string()
    .describe("What the interviewer says out loud next. Natural spoken English, 1-4 short sentences, one question at a time. No markdown."),
  openCodeEditor: z.boolean().describe("true when you are asking a coding question that needs code"),
  codingPrompt: z
    .string()
    .optional()
    .describe("When openCodeEditor is true: the problem statement with 1-2 example inputs/outputs and constraints, shown next to the editor. Plain statement only: NO topic tags, NO hints, NO mention of the technique or data structure to use."),
  codeLanguage: z.enum(["python", "javascript", "java", "cpp", "c", "sql"]).optional(),
  starterCode: z
    .string()
    .optional()
    .describe(
      "When openCodeEditor is true: LeetCode-style stub ONLY, i.e. the function (or class Solution with one method) signature with typed parameters and an empty body containing a single '# your code here' / '// your code here' comment. NO main(), NO input reading, NO printing, NO test calls.",
    ),
  harness: z
    .string()
    .optional()
    .describe(
      "When openCodeEditor is true: a complete runnable program in the same language that contains the exact line USER_CODE_HERE (where the candidate's code will be pasted) and then calls the function on 2-3 example inputs and prints each result. Hidden from the candidate.",
    ),
  closeCodeEditor: z
    .boolean()
    .optional()
    .describe("true when the coding question is finished (solution submitted and discussed, or abandoned) and you are moving to a non-coding question"),
  moveToNextSegment: z
    .boolean()
    .optional()
    .describe("true when you are leaving the current segment early (candidate doesn't know / topic exhausted) and your 'say' already starts the NEXT segment"),
  endInterview: z.boolean().describe("true only in your final closing turn. Never true in a turn that asks the candidate a question (e.g. asking them to confirm they want to stop)."),
});

const skillKey = z.enum(["project_depth", "problem_solving", "cs_fundamentals", "design", "communication", "behavioral"]);

export const reportSchema = z.object({
  summary: z.string().describe("3-4 sentence overall assessment addressed to the candidate"),
  skills: z
    .array(
      z.object({
        skill: skillKey,
        rating: z.number().describe("1-5 (5 = excellent). 0 only if the skill was never assessed in the transcript."),
        reason: z.string().describe("Specific reason quoting or paraphrasing what the candidate said"),
      }),
    )
    .describe("Exactly one entry for each of the six skills"),
  answers: z
    .array(
      z.object({
        question: z.string(),
        answerSummary: z.string(),
        rating: z.number().describe("1-5"),
        reason: z.string(),
        betterAnswer: z.string().describe("A concise model answer the candidate could have given"),
      }),
    )
    .describe("One entry per substantive question the interviewer asked (skip greetings and logistics)"),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  communication: z.object({
    aspects: z
      .array(
        z.object({
          aspect: z.enum(["structure", "clarity", "conciseness", "thinking_aloud", "listening", "confidence"]),
          rating: z.number().describe("1-5, half points allowed"),
          note: z.string().describe("What the candidate did, citing a moment from the transcript"),
          tip: z.string().describe("One concrete, practicable tip for next time"),
        }),
      )
      .describe("Exactly one entry for each of the six aspects"),
    improvements: z
      .array(z.string())
      .describe("Top 3 communication areas to improve, most important first, each tied to a moment in the transcript and phrased as an action. About HOW they communicated (structure, clarity, brevity, answering the question, thinking aloud, handling not-knowing), never about technical knowledge gaps (those go in gaps)"),
  }),
  resume: z.object({
    parts: z.array(
      z.object({
        part: z.enum(["impact", "relevance", "project_quality", "claims_verified", "clarity_format"]),
        score: z.number(),
        reason: z.string(),
      }),
    ),
    unbackedClaims: z.array(z.string()).describe("Resume claims the candidate could not explain or back up when asked"),
    fixes: z.array(z.string()).describe("3 concrete resume fixes"),
  }),
});
