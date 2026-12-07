"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ChatMessage, ProctorSummary, Report, ResumeProfile, Segment, Setup } from "./types";

interface SessionState {
  setup: Setup | null;
  profile: ResumeProfile | null;
  resumeText: string;
  resumeFileName: string;
  plan: Segment[];
  messages: ChatMessage[];
  proctor: ProctorSummary | null;
  report: Report | null;
  interviewId: string | null; // DB row id for logged-in users
  startedAt: number | null; // epoch ms
  minSegment: number; // segments the interviewer already moved past
  set: (p: Partial<SessionState>) => void;
  addMessage: (m: ChatMessage) => void;
  reset: () => void;
}

const initial = {
  setup: null,
  profile: null,
  resumeText: "",
  resumeFileName: "",
  plan: [],
  messages: [],
  proctor: null,
  report: null,
  interviewId: null,
  startedAt: null,
  minSegment: 0,
};

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      ...initial,
      set: (p) => set(p),
      addMessage: (m) => set((s) => ({ messages: [...s.messages, m] })),
      reset: () => set(initial),
    }),
    { name: "interview-session", storage: createJSONStorage(() => sessionStorage) },
  ),
);
