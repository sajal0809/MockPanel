import type { CompanyType, Level, Role, Round, Segment, Setup, SkillKey } from "./types";

type Mins = Partial<Record<Round, number>>;

// Minutes per segment, from the research doc (real 2025-26 interview write-ups).
const BASE: Record<CompanyType, Mins> = {
  startup: { intro: 5, resume: 15, dsa: 8, design: 8, behavioral: 6, wrapup: 3 },
  midsize: { intro: 5, resume: 12, dsa: 13, fundamentals: 4, design: 10, behavioral: 4, wrapup: 2 },
  mnc_product: { intro: 5, resume: 8, dsa: 22, fundamentals: 8, design: 10, behavioral: 5, wrapup: 2 },
  it_services: { intro: 5, resume: 10, dsa: 7, fundamentals: 13, behavioral: 8, wrapup: 2 },
};

const ORDER: Round[] = ["intro", "resume", "dsa", "fundamentals", "design", "behavioral", "wrapup"];

function designLabel(level: Level, ct: CompanyType, role?: Role) {
  if (role === "embedded") return "Embedded system design";
  if (ct === "startup") return "Practical design";
  if (level === "fresher" || level === "junior") return "Low-level design (LLD)";
  return "System design (LLD + HLD)";
}

function dsaLabel(role: Role) {
  if (role === "frontend") return "Coding (UI / JavaScript)";
  if (role === "data_analyst") return "SQL and data problem";
  if (role === "data_engineer") return "SQL + DSA";
  if (role === "embedded") return "Coding in C/C++";
  return "Coding / DSA";
}

const DIFFICULTY: Record<Level, string> = {
  fresher: "easy to medium",
  junior: "medium",
  mid: "medium to medium-hard",
  senior: "one medium problem, focus on clean code and trade-offs",
};

export function buildPlan(setup: Setup): Segment[] {
  const m: Mins = { ...BASE[setup.companyType] };
  const { level, companyType: ct } = setup;

  // Level adjustments from the research doc.
  if (level === "fresher" && ct === "mnc_product" && m.design) {
    m.dsa = (m.dsa ?? 0) + 5;
    m.fundamentals = (m.fundamentals ?? 0) + 5;
    delete m.design;
  }
  if (level === "senior") {
    if (ct === "startup") {
      m.design = (m.design ?? 0) + (m.dsa ?? 0);
      delete m.dsa;
    } else if (m.dsa && m.dsa > 10) {
      const moved = m.dsa - 12;
      m.dsa = 12;
      m.design = (m.design ?? 0) + moved;
    } else if (!m.design && m.fundamentals) {
      m.design = 5;
      m.fundamentals -= 5;
    }
  }

  const segments: Segment[] = [];
  for (const round of ORDER) {
    const minutes = m[round];
    if (!minutes) continue;
    segments.push({ round, minutes, title: titleFor(round, setup), guidance: guidanceFor(round, setup) });
  }

  if (setup.duration === "quick") {
    // 15-minute practice version, same order, proportionally scaled.
    const total = segments.reduce((s, x) => s + x.minutes, 0);
    for (const s of segments) s.minutes = Math.max(1, Math.round((s.minutes / total) * 15 * 2) / 2);
  }
  return segments;
}

function titleFor(round: Round, setup: Setup): string {
  switch (round) {
    case "intro":
      return "Introduction";
    case "resume":
      return "Resume deep dive";
    case "dsa":
      return dsaLabel(setup.role);
    case "fundamentals":
      return setup.role === "embedded" ? "C++ and embedded fundamentals" : "CS fundamentals";
    case "design":
      return designLabel(setup.level, setup.companyType, setup.role);
    case "behavioral":
      return setup.companyType === "it_services" ? "HR round" : "Behavioural / culture fit";
    case "wrapup":
      return "Your questions and wrap-up";
  }
}

function guidanceFor(round: Round, setup: Setup): string {
  const ct = setup.companyType;
  switch (round) {
    case "intro":
      return "Greet the candidate warmly, introduce yourself as the interviewer, explain the format in one sentence, then ask them to walk you through their background. One follow-up about why this role or this kind of company.";
    case "resume":
      return "Go deep on the 1-2 strongest projects and any work experience from the resume: end-to-end walkthrough, architecture, why tech A over B, hardest bug, exact personal contribution vs team, testing and scale, what they'd change. Verify each important tech-stack item by asking HOW it works, not what it is. If they say 'we', ask what they personally did. If vague, ask for a number.";
    case "dsa":
      return `Ask ${ct === "mnc_product" ? "two coding problems (one after the other, if time allows)" : "one coding problem"} of ${DIFFICULTY[setup.level]} difficulty${ct === "it_services" ? " (keep it easy, e.g. a simple program)" : ""}${setup.role === "embedded" ? " suited to C/C++ embedded work (bit manipulation, ring buffer, parsing a byte stream, string or array handling without the STL, memory-safe pointer code). Set codeLanguage to cpp" : ""}. Open the code editor (set openCodeEditor true and give a clear codingPrompt with an example input/output). Ask for the brute-force approach first, then optimise, then ask for time and space complexity and edge cases. Do not give the solution. Give small hints only if they are stuck for long.`;
    case "fundamentals":
      if (setup.role === "embedded")
        return "Ask C/C++ and embedded fundamentals, one at a time: pointers and memory layout, stack vs heap, volatile and const, RAII and smart pointers, virtual functions and their cost, interrupts and ISRs, RTOS tasks/mutexes/priority inversion, bit manipulation and registers, UART/SPI/I2C basics, and debugging on hardware. Follow up by asking for an example from their own projects.";
      return `Ask CS fundamentals questions (OS, DBMS, networks, OOP)${ct === "midsize" ? " tied to the candidate's own stack" : ""}. One concept at a time, then a follow-up asking for an example from their own work.`;
    case "design":
      if (setup.role === "embedded")
        return "Ask one embedded design problem sized to their level (e.g. a ring buffer driver for UART, firmware for a low-power sensor node, a hardware abstraction layer, a bootloader with safe updates). Probe memory and timing limits, interrupts vs polling, error handling and testing on hardware.";
      if (ct === "startup")
        return "Ask one light, practical design scenario (e.g. API + database choice for a feature, or 'backend is down, team of two, demo in 3 hours'). Add one constraint as a follow-up.";
      return setup.level === "fresher" || setup.level === "junior"
        ? "Ask one low-level design problem (classes, interfaces, data model, e.g. LRU cache, rate limiter, parking lot, billing with discounts). Ask them to name the main classes and methods; they may sketch code in the editor. Add one constraint as a follow-up."
        : "Ask one design problem: LLD or HLD of something relevant (ideally a system they built). Probe components, data model, SQL vs NoSQL, APIs, scale (10x/100x), failure handling and trade-offs.";
    case "behavioral":
      if (ct === "mnc_product") return "Ask 1-2 behavioural questions using STAR (Amazon Leadership Principles style: ownership, going above and beyond, shortcut vs long-term fix). Push for a concrete result.";
      if (ct === "it_services") return "HR-style questions: why this company, readiness to relocate, five-year plan, any gaps. Keep it friendly.";
      return "Ask 1-2 culture-fit questions (ownership, ambiguity, disagreements with teammates, what motivates them). Push for a concrete example.";
    case "wrapup":
      return "Ask if the candidate has any questions for you and answer briefly and honestly as a generic interviewer. Then thank them and close the interview (set endInterview true in your closing turn).";
  }
}

export function totalMinutes(plan: Segment[]) {
  return plan.reduce((s, x) => s + x.minutes, 0);
}

/** Which segment we're in given elapsed seconds. */
// minIndex lets the interviewer move on early (e.g. candidate doesn't know); the skipped time
// rolls into the segment we jumped to.
export function segmentAt(plan: Segment[], elapsedSec: number, minIndex = 0) {
  let acc = 0;
  for (let i = 0; i < plan.length; i++) {
    const end = acc + plan[i].minutes * 60;
    if (elapsedSec < end && i >= minIndex) return { index: i, secondsLeft: end - elapsedSec };
    acc = end;
  }
  return { index: plan.length - 1, secondsLeft: 0 };
}

// Company-type skill weights (research doc). IT-services leans on fundamentals.
export const WEIGHTS: Record<CompanyType, Record<SkillKey, number>> = {
  startup: { project_depth: 30, problem_solving: 15, cs_fundamentals: 5, design: 20, communication: 15, behavioral: 15 },
  midsize: { project_depth: 20, problem_solving: 25, cs_fundamentals: 10, design: 25, communication: 10, behavioral: 10 },
  mnc_product: { project_depth: 15, problem_solving: 30, cs_fundamentals: 20, design: 15, communication: 10, behavioral: 10 },
  it_services: { project_depth: 15, problem_solving: 20, cs_fundamentals: 30, design: 5, communication: 15, behavioral: 15 },
};

export const SKILL_LABELS: Record<SkillKey, string> = {
  project_depth: "Project depth and ownership",
  problem_solving: "Problem solving / coding",
  cs_fundamentals: "CS fundamentals",
  design: "Design (LLD/HLD)",
  communication: "Communication",
  behavioral: "Behavioural / culture fit",
};

export function verdictFor(avg: number) {
  if (avg >= 4.0) return "Strong hire" as const;
  if (avg >= 3.3) return "Hire" as const;
  if (avg >= 2.6) return "Borderline" as const;
  return "No hire" as const;
}

export const COMPANY_LABEL: Record<CompanyType, string> = {
  startup: "Startup",
  midsize: "Mid-size product company",
  mnc_product: "Product MNC",
  it_services: "IT-services company",
};
