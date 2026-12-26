"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/store";
import ReportView from "@/components/ReportView";
import FeedbackBox from "@/components/FeedbackBox";

export default function GuestReport() {
  const s = useSession();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  if (!s.report || !s.setup)
    return (
      <div className="p-16 text-center text-fg-2">
        No report in this browser tab. <Link className="underline" href="/setup">Start an interview</Link>
      </div>
    );
  return (
    <>
      <p className="no-print container-x max-w-5xl pt-8 text-sm text-fg-2">
        Guest report: it isn't saved anywhere. Use Download PDF to keep a copy, or <Link className="link" href="/login">sign up</Link> to save future interviews.
      </p>
      <ReportView report={s.report} setup={s.setup} messages={s.messages} />
      <FeedbackBox id={String(s.interviewId ?? s.startedAt ?? "guest")} score={s.report.interviewScore} />
    </>
  );
}
