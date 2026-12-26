import Link from "next/link";
import ReportView from "@/components/ReportView";
import { SAMPLE_MESSAGES, SAMPLE_REPORT, SAMPLE_SETUP } from "@/lib/demo/sampleReport";

export const metadata = { title: "Sample report · MockPanel" };

export default function SampleReportPage() {
  return (
    <>
      <div className="no-print border-b border-line bg-surface">
        <div className="container-x flex max-w-5xl flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <span className="text-fg-2">This is a sample report for a made-up candidate, Rahul Verma. Yours will be based on your own resume and answers.</span>
          <Link href="/setup?guest=1" className="btn-primary">Try it yourself</Link>
        </div>
      </div>
      <ReportView report={SAMPLE_REPORT} setup={SAMPLE_SETUP} messages={SAMPLE_MESSAGES} />
    </>
  );
}
