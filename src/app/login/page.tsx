"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = supabase();
    if (mode === "signup") {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback` },
      });
      if (error) setMsg(error.message);
      else if (!data.session) setMsg("Check your email to confirm your account, then log in.");
      else router.push("/dashboard");
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setMsg(error.message);
      else router.push("/dashboard");
    }
    setBusy(false);
  }

  async function google() {
    const { error } = await supabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
    if (error) setMsg(error.message);
  }

  return (
    <div className="mx-auto max-w-md px-6 py-16">
      <div className="card enter p-8">
        <h1 className="mb-1 text-[22px] font-semibold tracking-[-0.02em]">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="mb-6 text-sm text-fg-2">Your interviews and reports are saved to your dashboard.</p>
        <button onClick={google} className="btn-ghost mb-4 w-full">Continue with Google</button>
        <div className="mb-4 flex items-center gap-3 text-xs text-fg-3"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && (
            <input className="input" aria-label="Full name" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          )}
          <input className="input" aria-label="Email" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" aria-label="Password" type="password" required minLength={6} placeholder="Password (6+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button disabled={busy} className="btn-primary w-full">{busy ? "Please wait..." : mode === "login" ? "Log in" : "Sign up"}</button>
        </form>
        {msg && <p role="alert" className="mt-3 text-sm text-bad">{msg}</p>}
        <p className="mt-6 text-center text-sm text-fg-2">
          {mode === "login" ? "New here? " : "Already have an account? "}
          <button className="link" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "Create an account" : "Log in"}
          </button>
        </p>
      </div>
    </div>
  );
}
