import type { ChatMessage, Report, Setup } from "@/lib/types";

/** A sample report for a made-up candidate (Rahul Verma), shown on /sample-report. */
export const SAMPLE_SETUP: Setup = {"role": "sde", "level": "junior", "companyType": "mnc_product", "duration": "quick"};

export const SAMPLE_REPORT = {
 "interviewScore": 69,
 "weightedAverage": 3.55,
 "verdict": "Hire",
 "summary": "Rahul gave a confident walkthrough of DevConnect, his MERN developer network, and solved the coding problem cleanly with a stack, explaining complexity without prompting. The system design answer was sensible but stayed high level. With more depth on scaling real-time features, this would be a strong interview.",
 "skills": [
  {
   "skill": "project_depth",
   "rating": 3.5,
   "reason": "Explained DevConnect's REST APIs and JWT auth clearly, and why Redis caches the feed; light on how real-time chat scales.",
   "weight": 30
  },
  {
   "skill": "problem_solving",
   "rating": 4,
   "reason": "Solved Valid Parentheses with a stack in one pass, stated O(n) time and O(n) space, and walked through the empty-string case.",
   "weight": 15
  },
  {
   "skill": "cs_fundamentals",
   "rating": 3.5,
   "reason": "Correctly contrasted hash maps and balanced trees for lookups; brief on why Socket.io falls back to long polling.",
   "weight": 5
  },
  {
   "skill": "design",
   "rating": 3,
   "reason": "Sketched a sensible feed design with Redis caching, but didn't cover fan-out or cache invalidation in depth.",
   "weight": 20
  },
  {
   "skill": "communication",
   "rating": 4,
   "reason": "Answers were structured and easy to follow; thought out loud while coding.",
   "weight": 15
  },
  {
   "skill": "behavioral",
   "rating": 3.5,
   "reason": "Gave a clear STAR story about a hackathon deadline, though the result could have been more specific.",
   "weight": 15
  }
 ],
 "answers": [
  {
   "question": "Walk me through DevConnect and what you personally built.",
   "answerSummary": "Built the Express REST API, JWT auth and real-time chat with Socket.io; added Redis caching for the feed.",
   "rating": 4,
   "reason": "Clear ownership and concrete stack choices.",
   "betterAnswer": "Add one number, e.g. how much Redis cut feed latency, and one trade-off you made."
  },
  {
   "question": "Valid Parentheses: return whether a string of brackets is valid.",
   "answerSummary": "Used a stack with a closing-to-opening map; O(n) time and O(n) space.",
   "rating": 4,
   "reason": "Optimal approach, correct code, complexity stated.",
   "betterAnswer": "Mention the early exit when the length is odd, and test an input like \"(]\"."
  },
  {
   "question": "How would you design the feed so it stays fast with 100k users?",
   "answerSummary": "Cache recent posts per user in Redis, paginate, and move heavy work to a queue.",
   "rating": 3,
   "reason": "Good direction, but no discussion of fan-out or invalidation.",
   "betterAnswer": "Compare fan-out on write vs on read, then explain when you'd invalidate cached feeds."
  },
  {
   "question": "Tell me about a time you had to deliver under a tight deadline.",
   "answerSummary": "Led a 36-hour hackathon team, cut scope to a working MVP and demoed on time.",
   "rating": 3.5,
   "reason": "Clear STAR structure; result could be more specific.",
   "betterAnswer": "Close with the outcome: placing, users, or what you'd do differently."
  }
 ],
 "strengths": [
  "Clean, optimal stack solution with complexity stated up front.",
  "Clear ownership of DevConnect's API and auth design.",
  "Thinks out loud, which makes reasoning easy to follow."
 ],
 "gaps": [
  "Go deeper on scaling real-time chat (rooms, horizontal Socket.io scaling).",
  "Discuss cache invalidation and fan-out in feed design.",
  "Quantify results in behavioural stories."
 ],
 "resume": {
  "score": 78,
  "parts": [
   {
    "part": "impact",
    "max": 25,
    "score": 18,
    "reason": "Some metrics, but most bullets describe features rather than results."
   },
   {
    "part": "relevance",
    "max": 20,
    "score": 17,
    "reason": "Strong full-stack match for an SDE role."
   },
   {
    "part": "project_quality",
    "max": 20,
    "score": 16,
    "reason": "DevConnect and SmartAttend show real design decisions beyond CRUD."
   },
   {
    "part": "claims_verified",
    "max": 20,
    "score": 15,
    "reason": "Explained DevConnect well; Docker usage was only mentioned briefly."
   },
   {
    "part": "clarity_format",
    "max": 15,
    "score": 12,
    "reason": "Clean single-column layout; a few bullets are long."
   }
  ],
  "unbackedClaims": [
   "Docker deployment details"
  ],
  "fixes": [
   "Add a result number to each project bullet (users, latency, time saved).",
   "Split long bullets into action plus outcome.",
   "Name the scale you tested at for real-time chat."
  ]
 },
 "integrity": {
  "score": 100,
  "eyeContactPct": 92,
  "steadiness": "Steady",
  "flags": [],
  "note": "Nothing was higher than usual during this interview."
 },
 "communication": {
  "score": 78,
  "aspects": [
   {
    "aspect": "structure",
    "rating": 4,
    "note": "Answers followed context, approach, result.",
    "tip": "Keep opening with a one-line summary."
   },
   {
    "aspect": "clarity",
    "rating": 4,
    "note": "Explained JWT and Redis in plain terms.",
    "tip": "Use one concrete example per concept."
   },
   {
    "aspect": "conciseness",
    "rating": 3.5,
    "note": "Mostly to the point; the design answer wandered a little.",
    "tip": "State your plan in three steps before details."
   },
   {
    "aspect": "thinking_aloud",
    "rating": 4.5,
    "note": "Narrated the stack approach while coding.",
    "tip": "Also say which edge cases you're checking."
   },
   {
    "aspect": "listening",
    "rating": 4,
    "note": "Answered what was asked.",
    "tip": "Ask one clarifying question on design prompts."
   },
   {
    "aspect": "confidence",
    "rating": 3.5,
    "note": "Steady, slightly hesitant on scaling.",
    "tip": "Say what you'd try first even when unsure."
   }
  ],
  "improvements": [
   "Outline design answers in three steps before diving into details.",
   "Name edge cases out loud while coding.",
   "End stories with a measurable result."
  ],
  "stats": {
   "answers": 6,
   "avgWords": 48,
   "fillerPer100": 1.2,
   "longestWords": 96
  }
 },
 "pace": {
  "roundsPlanned": 3,
  "roundsCovered": 3,
  "coveragePct": 92,
  "minutesUsed": 13,
  "minutesPlanned": 15,
  "multiplier": 0.92,
  "note": "The interview was 92% complete (3 of 3 rounds reached, 13 of 15 minutes used), so the interview score was multiplied by 0.92."
 }
} as unknown as Report;

export const SAMPLE_MESSAGES = [
 {
  "role": "interviewer",
  "text": "Hi Rahul, I am Aria, and it is great to meet you today. We will chat briefly about your background, dive into some technical questions, and wrap up with any questions you have for me. To kick things off, could you walk me through your background and what got you into software engineering?",
  "at": 0,
  "segment": "intro"
 },
 {
  "role": "candidate",
  "text": "hHi Aria, I'm Rahul. I studied CS at VIT and built DevConnect, a MERN developer network with real-time chat using Socket.io and Redis caching.h",
  "at": 9,
  "segment": "intro"
 },
 {
  "role": "interviewer",
  "text": "Redis caching and real-time chat, sounds engaging. What made you choose this company and this specific role at this stage of your career?",
  "at": 9,
  "segment": "intro"
 },
 {
  "role": "candidate",
  "text": "Sure. Can we move to the coding round now?",
  "at": 18,
  "segment": "intro"
 },
 {
  "role": "interviewer",
  "text": "Keen to code, alright. I've put a problem in the editor for you to solve.",
  "at": 18,
  "segment": "intro"
 },
 {
  "role": "candidate",
  "text": "(the interview ended before the code was submitted)",
  "at": 36,
  "segment": "intro",
  "code": {
   "language": "python",
   "source": "def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x i seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []\n\n"
  }
 }
] as unknown as ChatMessage[];
