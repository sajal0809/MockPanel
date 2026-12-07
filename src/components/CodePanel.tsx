"use client";
import dynamic from "next/dynamic";
import { useState } from "react";

const Editor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-inverse/70">Loading editor...</div>,
});

export const LANGS = [
  { id: "python", label: "Python", monaco: "python" },
  { id: "javascript", label: "JavaScript", monaco: "javascript" },
  { id: "java", label: "Java", monaco: "java" },
  { id: "cpp", label: "C++", monaco: "cpp" },
  { id: "c", label: "C", monaco: "c" },
  { id: "sql", label: "SQL (SQLite)", monaco: "sql" },
] as const;

export const STARTERS: Record<string, string> = {
  python: "def solution():\n    # your code here\n    pass\n",
  javascript: "function solution() {\n  // your code here\n}\n",
  java: "class Solution {\n    public void solution() {\n        // your code here\n    }\n}\n",
  cpp: "class Solution {\npublic:\n    void solution() {\n        // your code here\n    }\n};\n",
  c: "void solution() {\n    // your code here\n}\n",
  sql: "-- write your query here\n",
};

const LOADING = "// Loading the function in"; // legacy placeholder; still recognised so old state counts as untouched

type Stub = { starter: string; harness?: string };
const stubCache = new Map<string, Promise<Stub | null>>();
const stubKey = (problem: string, lang: string) => `${lang}::${problem}`;

/** Fetch (once) the starter function + hidden harness for a problem in another language. */
function fetchStub(problem: string, lang: string, fromLanguage: string, fromStub: string): Promise<Stub | null> {
  const k = stubKey(problem, lang);
  let p = stubCache.get(k);
  if (!p) {
    p = fetch("/api/stub", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ problem, language: lang, fromLanguage, fromStub }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.starterCode) throw new Error();
        return { starter: String(data.starterCode).trimEnd() + "\n", harness: data.harness } as Stub;
      })
      .catch(() => {
        stubCache.delete(k); // allow a retry later
        return null;
      });
    stubCache.set(k, p);
  }
  return p;
}

/** Called as soon as a coding problem arrives, so switching language later is instant. */
export function prefetchStubs(problem: string, fromLanguage: string, fromStub: string) {
  for (const l of ["python", "cpp", "java", "javascript"]) if (l !== fromLanguage) fetchStub(problem, l, fromLanguage, fromStub);
}

export interface CodeState {
  language: string;
  source: string;
  output: string;
  harness?: { language: string; code: string } | null; // hidden runner from the interviewer
  stubs?: Record<string, { starter: string; harness?: string }>; // per-language stub + harness for the current problem
}

type CodeUpdate = CodeState | ((c: CodeState) => CodeState);

export default function CodePanel({
  prompt,
  code,
  onChange,
  onClose,
  onSubmit,
  canSubmit,
}: {
  prompt: string | null;
  code: CodeState;
  onChange: (c: CodeUpdate) => void;
  onClose: () => void;
  onSubmit?: (final: CodeState) => void;
  canSubmit?: boolean;
}) {
  const [running, setRunning] = useState(false);
  const [stdin, setStdin] = useState("");
  const [showStdin, setShowStdin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);

  async function switchLanguage(lang: string) {
    const stubs = code.stubs ?? {};
    const known = [...Object.values(STARTERS), ...Object.values(stubs).map((x) => x.starter)].map((x) => x.trim());
    const untouched = !code.source.trim() || known.includes(code.source.trim()) || code.source.startsWith(LOADING);
    if (!untouched) {
      // keep their code; only the highlighting/runtime language changes
      onChange({ ...code, language: lang });
      return;
    }
    const have = stubs[lang];
    if (have) {
      onChange({ ...code, language: lang, source: have.starter, output: "", harness: have.harness ? { language: lang, code: have.harness } : null });
      return;
    }
    const from = stubs[code.language];
    if (!prompt || lang === "sql" || !from) {
      onChange({ ...code, language: lang, source: STARTERS[lang], output: "" });
      return;
    }
    // Keep the current code visible (dimmed) until the new language's function is ready; usually instant (prefetched).
    setSwitching(lang);
    const got = await fetchStub(prompt, lang, code.language, from.starter);
    setSwitching(null);
    onChange((c) => {
      if (c.source !== code.source) return c; // they started typing meanwhile: leave their code alone
      if (!got) return { ...c, language: lang, source: STARTERS[lang], output: "" };
      return { ...c, language: lang, source: got.starter, output: "", harness: got.harness ? { language: lang, code: got.harness } : null, stubs: { ...(c.stubs ?? {}), [lang]: got } };
    });
  }

  async function run(): Promise<string> {
    setRunning(true);
    let out = "";
    onChange({ ...code, output: "Running..." });
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          language: code.language,
          source: code.source,
          stdin,
          harness: code.harness && code.harness.language === code.language ? code.harness.code : undefined,
        }),
      });
      const data = await res.json();
      out = res.ok ? `${data.status}${data.time ? ` (${data.time}s)` : ""}\n${data.output}` : data.error;
    } catch {
      out = "Could not reach the code runner.";
    } finally {
      setRunning(false);
    }
    onChange({ ...code, output: out });
    return out;
  }

  async function submit() {
    if (!onSubmit) return;
    setSubmitting(true);
    const out = code.language === "sql" ? code.output : await run();
    setSubmitting(false);
    onSubmit({ ...code, output: out });
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="eyebrow !text-fg">Code editor</h3>
        <div className="flex items-center gap-2">
          <select
            aria-label="Language"
            className="input w-36"
            value={switching ?? code.language}
            disabled={!!switching}
            onChange={(e) => switchLanguage(e.target.value)}
          >
            {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
          <button className="btn-ghost" onClick={onClose} title="Hide editor">Hide</button>
        </div>
      </div>
      {prompt && <div className="max-h-40 overflow-auto whitespace-pre-wrap rounded-xl border border-line p-4 text-sm leading-relaxed text-fg">{prompt}</div>}
      <div className={`relative min-h-[260px] flex-1 overflow-hidden rounded-xl border border-line bg-deep transition-opacity duration-200 ${switching ? "opacity-50" : ""}`}>
        <Editor
          height="100%"
          theme="vs-dark"
          language={LANGS.find((l) => l.id === code.language)?.monaco}
          value={code.source}
          onChange={(v) => onChange({ ...code, source: v ?? "" })}
          options={{ readOnly: !!switching, fontSize: 14, minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true }}
        />
      </div>
      {showStdin && <textarea className="input h-16 font-mono text-xs" placeholder="Custom input (stdin)" value={stdin} onChange={(e) => setStdin(e.target.value)} />}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost min-w-[88px]" onClick={() => run()} disabled={running || submitting}>{running && !submitting ? "Running..." : "Run"}</button>
        {onSubmit && (
          <button className="btn-primary min-w-[104px]" onClick={submit} disabled={running || submitting || !canSubmit} title={canSubmit ? "Run the tests and hand your solution to the interviewer" : "Wait for Aria to finish speaking"}>
            {submitting ? "Submitting..." : "Submit"}
          </button>
        )}
        <button className="btn-ghost" onClick={() => setShowStdin(!showStdin)}>{showStdin ? "Hide input" : "Custom input"}</button>
        <span className="text-xs text-fg-3">
          {code.harness && code.harness.language === code.language ? "Run checks the examples. Submit hands your final solution to Aria." : "Submit hands your final solution to Aria."}
        </span>
      </div>
      {code.output && <pre className="max-h-36 overflow-auto rounded-xl border border-line bg-surface-alt p-3 font-mono text-xs text-fg">{code.output}</pre>}
    </div>
  );
}
