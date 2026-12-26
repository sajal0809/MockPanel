"use client";
import { use, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/store";
import ReportView from "@/components/ReportView";
import FeedbackBox from "@/components/FeedbackBox";
import type { ChatMessage, Report, Setup } from "@/lib/types";

interface Row {
  report: Report | null;
  role: Setup["role"];
  level: Setup["level"];
  company_type: Setup["companyType"];
  transcript: ChatMessage[];
  created_at: string;
}

export default function SavedReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [row, setRow] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    supabase()
      .from("interviews")
      .select("report, role, level, company_type, transcript, created_at")
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        const local = useSession.getState();
        // If the database copy is missing (e.g. save failed), fall back to the report kept in this tab.
        if ((error || !data?.report) && local.report && local.setup && local.interviewId === id)
          return setRow({ report: local.report, role: local.setup.role, level: local.setup.level, company_type: local.setup.companyType, transcript: local.messages, created_at: new Date().toISOString() });
        if (error) setErr("Report not found, or you need to log in.");
        else setRow(data as Row);
      });
  }, [id]);
  if (err) return <div className="p-16 text-center text-fg-2">{err}</div>;
  if (!row) return <div className="p-16 text-center text-fg-3">Loading report...</div>;
  if (!row.report) return <div className="p-16 text-center text-fg-2">This interview didn't finish, so there's no report.</div>;
  return (
    <>
    <ReportView
      report={row.report}
      setup={{ role: row.role, level: row.level, companyType: row.company_type, duration: "full" }}
      messages={row.transcript}
      createdAt={row.created_at}
    />
    <FeedbackBox id={id} score={row.report.interviewScore} />
    </>
  );
}
