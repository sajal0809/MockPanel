"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Callback() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("code");
    const sb = supabase();
    (async () => {
      if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (error && !(await sb.auth.getSession()).data.session) return setErr(error.message);
      }
      router.replace("/dashboard");
    })();
  }, [router]);
  return <div className="p-10 text-center text-white/70">{err ?? "Signing you in..."}</div>;
}
