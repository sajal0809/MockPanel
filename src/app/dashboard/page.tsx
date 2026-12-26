"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CHART } from "@/lib/chart";
import CountUp from "@/components/fx/CountUp";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/client/useAuth";
import { COMPANY_LABEL } from "@/lib/plan";
import { ROLES, type CompanyType } from "@/lib/types";

interface Row {
  id: string;
  created_at: string;
  role: string;
  level: string;
  company_type: CompanyType;
  interview_score: number | null;
  resume_score: number | null;
  integrity_score: number | null;
  weightedAverage: number | null;
  status: string;
  resume_path?: string | null;
}

export default function Dashboard() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    supabase()
      .from("interviews")
      .select("id, created_at, role, level, company_type, interview_score, resume_score, integrity_score, report->weightedAverage, status, resume_path")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data }) => setRows((data as Row[]) ?? []));
  }, [user, loading, router]);

  const [armed, setArmed] = useState<string | null>(null);
  async function remove(r: Row) {
    if (armed !== r.id) return setArmed(r.id);
    const sb = supabase();
    if (r.resume_path) await sb.storage.from("resumes").remove([r.resume_path]);
    const { error } = await sb.from("interviews").delete().eq("id", r.id);
    if (!error) setRows((rs) => (rs ?? []).filter((x) => x.id !== r.id));
    setArmed(null);
  }

  const done = (rows ?? []).filter((r) => r.status === "completed");
  const trend = [...done].reverse().map((r, i) => ({ n: i + 1, Interview: r.interview_score, Resume: r.resume_score }));
  const avg = (k: keyof Row) => (done.length ? Math.round(done.reduce((a, r) => a + (Number(r[k]) || 0), 0) / done.length) : 0);

  return (
    <div className="container-x max-w-5xl space-y-6 pt-12 pb-20">
      <div className="enter flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1 className="mt-3 text-[clamp(24px,2.8vw,32px)] font-semibold leading-[1.05] tracking-[-0.035em]">Your interviews</h1>
          <p className="mt-2 text-fg-2">Track your scores across mock interviews.</p>
        </div>
        <Link href="/setup" className="btn-primary">New interview</Link>
      </div>

      {rows === null ? (
        <p className="text-fg-3">Loading...</p>
      ) : rows.length === 0 ? (
        <div className="card enter py-16 text-center text-fg-2">No interviews yet. <Link href="/setup" className="link">Start your first one</Link>.</div>
      ) : (
        <>
          <div className="enter enter-2 grid gap-4 md:grid-cols-4">
            {[["Interviews", done.length], ["Avg interview score", avg("interview_score")], ["Avg resume score", avg("resume_score")], ["Avg integrity", avg("integrity_score")]].map(([k, v], i) => (
              <div key={k} className="swap-in card card-hover" style={{ animationDelay: `${120 + i * 70}ms` }}><div className="eyebrow">{k}</div><div className="mt-3 text-[30px] font-semibold leading-none tracking-[-0.04em]"><CountUp to={Number(v)} /></div></div>
            ))}
          </div>
          {trend.length > 1 && (
            <div className="card enter enter-3" style={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="n" tick={{ fill: CHART.tick, fontSize: 11 }} stroke={CHART.grid} />
                  <YAxis domain={[0, 100]} tick={{ fill: CHART.tick, fontSize: 11 }} stroke={CHART.grid} />
                  <Tooltip contentStyle={{ background: CHART.surface, border: `1px solid ${CHART.grid}`, borderRadius: 8 }} />
                  <Line type="monotone" dataKey="Interview" stroke={CHART.ink} strokeWidth={2} dot={{ r: 3, fill: CHART.ink }} animationDuration={900} />
                  <Line type="monotone" dataKey="Resume" stroke={CHART.light} strokeWidth={2} strokeDasharray="4 4" dot={false} animationDuration={900} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="eyebrow text-left">
                <tr><th className="p-4">Date</th><th>Role</th><th>Company type</th><th>Interview</th><th>Resume</th><th>Integrity</th><th>Skill avg</th><th></th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} style={{ ["--i" as string]: i }} className="row-in border-t border-line transition-colors duration-200 hover:bg-surface-alt">
                    <td className="p-4">{new Date(r.created_at).toLocaleDateString()}</td>
                    <td>{ROLES.find((x) => x.value === r.role)?.label ?? r.role} <span className="text-fg-3">({r.level})</span></td>
                    <td>{COMPANY_LABEL[r.company_type]}</td>
                    <td className="tnum">{r.interview_score ?? "-"}</td>
                    <td className="tnum">{r.resume_score ?? "-"}</td>
                    <td className="tnum">{r.integrity_score ?? "-"}</td>
                    <td className="tnum">{r.weightedAverage != null ? `${Number(r.weightedAverage).toFixed(2)}/5` : r.status === "in_progress" ? "Not finished" : "-"}</td>
                    <td className="whitespace-nowrap pr-4">
                      {r.status === "completed" && <Link className="link" href={`/report/${r.id}`}>View</Link>}
                      <button onClick={() => remove(r)} onBlur={() => setArmed(null)} className="ml-3 text-xs text-fg-3 hover:text-bad" aria-label="Delete this interview and its resume file">
                        {armed === r.id ? "Click again to delete" : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
