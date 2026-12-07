"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/client/useAuth";
import { supabase } from "@/lib/supabase";

export default function Header() {
  const { user } = useAuth();
  const router = useRouter();
  const path = usePathname();
  if (path?.startsWith("/interview")) return null; // distraction-free interview room
  return (
    <header className="no-print sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-sm">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 text-[14px] font-semibold tracking-tight">
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-md bg-ink text-[11px] font-bold text-inverse">MP</span>
          MockPanel
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          {user ? (
            <>
              <Link
                href="/dashboard"
                aria-current={path === "/dashboard" ? "page" : undefined}
                className="hidden px-3 py-2 text-fg-2 transition-colors duration-200 hover:text-fg aria-[current=page]:text-fg sm:inline"
              >
                Dashboard
              </Link>
              <Link href="/setup" className="btn-primary">New interview</Link>
              <button
                className="btn-ghost"
                onClick={async () => {
                  await supabase().auth.signOut();
                  router.push("/");
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">Log in</Link>
              <Link href="/setup?guest=1" className="btn-primary">Try as guest</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
