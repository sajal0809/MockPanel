"use client";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { logEvent } from "@/lib/client/usage";

export default function Footer() {
  const path = usePathname();
  useEffect(() => logEvent("visit"), []);
  if (path?.startsWith("/interview")) return null;
  return (
    <footer className="no-print border-t border-line">
      <div className="container-x flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 text-sm text-fg-3">
        <span>MockPanel · Free AI mock interviews</span>
        <span className="text-xs">Free for everyone, with a small daily limit on interviews so it stays free.</span>
        <nav className="flex gap-5">
          <Link href="/sample-report" className="hover:text-fg">Sample report</Link>
          <Link href="/privacy" className="hover:text-fg">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}
