export type CompanyType = "startup" | "midsize" | "mnc_product" | "it_services";
export type Level = "fresher" | "junior" | "mid" | "senior";
export type Role =
  | "sde"
  | "frontend"
  | "backend"
  | "fullstack"
  | "data_analyst"
  | "data_engineer"
  | "embedded";
export type Round = "intro" | "resume" | "dsa" | "fundamentals" | "design" | "behavioral" | "wrapup";
export type DurationMode = "full" | "quick";

export const COMPANY_TYPES: { value: CompanyType; label: string; hint: string }[] = [
  { value: "startup", label: "Startup", hint: "Project deep dive, light DSA, practical design" },
  { value: "midsize", label: "Mid-size product", hint: "Medium DSA, LLD / machine coding" },
  { value: "mnc_product", label: "MNC (product)", hint: "Amazon, Microsoft, Google style: 2 DSA + behavioural" },
  { value: "it_services", label: "IT services", hint: "TCS, Infosys, Cognizant, Accenture style" },
];

export const LEVELS: { value: Level; label: string }[] = [
  { value: "fresher", label: "Fresher / intern (0–1 yr)" },
  { value: "junior", label: "Junior (1–3 yrs)" },
  { value: "mid", label: "Mid (3–5 yrs)" },
  { value: "senior", label: "Senior (5+ yrs)" },
];

export const ROLES: { value: Role; label: string }[] = [
  { value: "sde", label: "Software engineer (SDE)" },
  { value: "frontend", label: "Frontend engineer" },
  { value: "backend", label: "Backend engineer" },
  { value: "fullstack", label: "Full-stack engineer" },
  { value: "data_analyst", label: "Data analyst" },
  { value: "data_engineer", label: "Data engineer" },
  { value: "embedded", label: "C++ / embedded engineer" },
];

export interface ResumeProfile {
  name?: string;
  summary: string;
  yearsOfExperience?: number;
  skills: string[];
  techStack: string[];
  projects: { name: string; description: string; tech: string[] }[];
  experience: { company: string; title: string; duration?: string; highlights: string[] }[];
  education: string[];
}

export interface Setup {
  role: Role;
  level: Level;
  companyType: CompanyType;
  jobDescription?: string;
  duration: DurationMode;
}

export interface Segment {
  round: Round;
  title: string;
  minutes: number;
  guidance: string;
}

export interface ChatMessage {
  role: "interviewer" | "candidate";
  text: string;
  at: number; // seconds since interview start
  segment: Round;
  code?: { language: string; source: string; output?: string; submitted?: boolean };
}

export type ProctorEventType =
  | "looking_away"
  | "no_face"
  | "multiple_faces"
  | "phone_detected"
  | "tab_switch"
  | "fullscreen_exit"
  | "copy"
  | "paste"
  | "background_voice"
  | "screen_share_stopped";

export interface ProctorEvent {
  type: ProctorEventType;
  at: number; // seconds since start
  durationSec?: number;
  detail?: string;
  snapshot?: string; // small jpeg data URL
}

export interface ProctorSummary {
  durationSec: number;
  faceSamples: number;
  gazeAwaySamples: number;
  noFaceSamples: number;
  headMovement: number; // average frame-to-frame head motion (degrees)
  events: ProctorEvent[];
  camera?: boolean; // camera was turned on (optional)
  screen?: boolean; // screen was shared (optional)
}

export interface SkillRating {
  skill: SkillKey;
  rating: number; // 1-5, 0 = not assessed
  reason: string;
}

export type SkillKey =
  | "project_depth"
  | "problem_solving"
  | "cs_fundamentals"
  | "design"
  | "communication"
  | "behavioral";

export interface AnswerRating {
  question: string;
  answerSummary: string;
  rating: number;
  reason: string;
  betterAnswer: string;
}

export interface ResumePart {
  part: "impact" | "relevance" | "project_quality" | "claims_verified" | "clarity_format";
  score: number;
  max: number;
  reason: string;
}

export interface IntegrityFlag {
  type: ProctorEventType | "gaze";
  title: string;
  detail: string;
  occurrences: { at: number; durationSec?: number; snapshot?: string }[];
}

export interface IntegrityReport {
  score: number;
  eyeContactPct: number;
  steadiness: "Steady" | "Some movement" | "Restless";
  flags: IntegrityFlag[];
  note: string;
}

export type CommAspect = "structure" | "clarity" | "conciseness" | "thinking_aloud" | "listening" | "confidence";

export interface Report {
  interviewScore: number;
  weightedAverage: number;
  verdict: "Strong hire" | "Hire" | "Borderline" | "No hire";
  summary: string;
  skills: (SkillRating & { weight: number })[];
  answers: AnswerRating[];
  strengths: string[];
  gaps: string[];
  resume: {
    score: number;
    parts: ResumePart[];
    unbackedClaims: string[];
    fixes: string[];
  };
  integrity: IntegrityReport;
  communication?: {
    score: number; // 0-100, same curve as the interview score, no pace scaling
    aspects: { aspect: CommAspect; rating: number; note: string; tip: string }[];
    improvements: string[];
    stats: { answers: number; avgWords: number; fillerPer100: number; longestWords: number };
  };
  pace?: {
    roundsPlanned: number;
    roundsCovered: number;
    coveragePct: number; // share of planned rounds reached within the time
    minutesUsed: number | null;
    minutesPlanned: number;
    multiplier: number; // applied to the interview score
    note: string;
  };
}
