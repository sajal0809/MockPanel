# MockPanel: AI resume interviewer

A free-tier, voice-first AI mock interviewer. Upload a resume, pick role, level and company type
(Startup, Mid-size, Product MNC, IT services), and get a 45-60 minute proctored interview with a scored report.

## Run it

```bash
npm install
npm run dev
# open http://localhost:3000 in Chrome or Edge
```

`.env.local` holds the keys (gitignored). See `.env.example`.

## How it works

| Part | What it uses (all free tier) |
|---|---|
| App | Next.js 16 (App Router), React 19, Tailwind 4, Zustand |
| Database, login, storage | Supabase (Postgres + RLS, email/Google auth, private `resumes` bucket) |
| Interviewer AI | Vercel AI SDK. Live turns: Gemini Flash-Lite, then Groq gpt-oss-120b / Llama 3.3 as backup. Report: Gemini 3.5 Flash |
| Listening | Groq Whisper (`/api/stt`), falling back to the browser's Web Speech API, plus typing |
| Speaking | Kokoro (in-browser, ~90 MB one-time download), falling back to the browser voice |
| Resume parsing | unpdf (PDF), mammoth (DOCX), then the AI extracts skills/projects/experience |
| Code | Monaco editor; code runs on Judge0 CE, with Piston as backup (`/api/run`) |
| Proctoring | MediaPipe Face Landmarker (gaze, head pose, faces) + Object Detector (phone), browser events (tabs, full screen, copy/paste), mic voice activity |

### Interview flow
Intro → resume deep dive → company-type rounds, timed per segment (`src/lib/plan.ts`).
Each turn the server picks real questions from `question_bank` for the current segment (`src/lib/server/questionBank.ts`),
and the AI asks one question at a time with follow-ups. The code editor opens automatically for coding questions.

### Scoring (`src/app/api/report/route.ts`)
- Six skills rated 1-5 with reasons; weighted by company type. Interview score = weighted average x 20.
  Verdict: 4.0+ Strong hire, 3.3+ Hire, 2.6+ Borderline, else No hire.
- Resume score /100: impact 25, relevance 20, project quality 20, claims backed up in interview 20, clarity/ATS 15.
- Integrity score /100 (`src/lib/integrity.ts`): only behaviour above "usual" levels is penalised and flagged, with timestamps and snapshots.

### Modes
- Guest: nothing stored server-side; report lives in the browser tab (Download PDF via print).
- Logged in: interview, transcript, report and resume file saved; dashboard shows history and trends.

## Supabase setup notes
- Schema is in `supabase/migrations/0001_init.sql` (already applied), questions in `supabase/seed_question_bank.sql` (already loaded).
- Auth → URL configuration: set Site URL to your deployed URL and add `http://localhost:3000/**` to redirect URLs.
- Google login needs the Google provider enabled in Supabase (Auth → Providers → Google) with a Google Cloud OAuth client.
