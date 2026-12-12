"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const MODULES = {
  gym: {
    href: "/admin",
    label: "Gym",
    icon: "▤",
    activeClass: "bg-gold text-ink",
    hoverClass: "hover:bg-gold/15 hover:text-gold",
    sections: [
      { href: "/admin", label: "Dashboard", icon: "▦" },
      { href: "/admin/members", label: "Members", icon: "◍" },
      { href: "/admin/checkin", label: "Check-in", icon: "⇥" },
      { href: "/admin/calendar", label: "Calendar", icon: "▤" },
    ],
  },
  golf: {
    href: "/admin/golf",
    label: "Golf",
    icon: "◎",
    activeClass: "bg-blue text-ink",
    hoverClass: "hover:bg-blue/15 hover:text-blue",
    sections: [
      { href: "/admin/golf", label: "Dashboard", icon: "▦" },
      { href: "/admin/golf/members", label: "Member", icon: "◍" }
    ],
  },
} as const;

export function Sidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeModule =
    pathname === MODULES.golf.href || pathname.startsWith(`${MODULES.golf.href}/`)
      ? MODULES.golf
      : MODULES.gym;

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
  }

  return (
    <aside className="shrink-0 bg-sidebar text-white md:sticky md:top-0 md:flex md:h-dvh overflow-y-hidden overflow-x-hidden">
      <nav
        aria-label="Admin modules"
        className="flex gap-2 border-b border-white/10 bg-ink px-3 py-2 md:w-[72px] md:flex-col md:border-b-0 md:border-r md:px-2 md:py-6"
      >
        {Object.values(MODULES).map((module) => {
          const active = module === activeModule;
          return (
            <Link
              key={module.href}
              href={module.href}
              aria-current={active ? "true" : undefined}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium md:flex-col md:gap-1 md:px-0 md:py-2.5 md:text-xs ${active ? module.activeClass : `text-white/75 ${module.hoverClass}`}`}
            >
              <span className="text-xl leading-none" aria-hidden>
                {module.icon}
              </span>
              {module.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex min-w-0 flex-col md:w-52 md:overflow-y-auto md:py-6">
        <div className="mb-6 hidden border-b border-white/10 px-5 pb-5 md:block">
          <img src="/logo.png" alt="Fort McKay First Nation" className="object-contain" />
        </div>

        <nav
          aria-label={`${activeModule.label} sections`}
          className="flex flex-wrap gap-1 px-3 py-2 md:flex-col md:py-0"
        >
          {activeModule.sections.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-sm md:gap-3.5 md:px-3.5 md:text-[15px] ${active ? activeModule.activeClass : `text-white/75 ${activeModule.hoverClass}`}`}
              >
                <span className="w-5 text-center" aria-hidden>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex  items-center gap-3 border-t border-white/10 px-4 py-3 md:mt-auto md:flex-col md:items-stretch md:gap-5 md:border-t-0 md:pb-0 md:pt-6">
          <Link
            href="/"
            className="rounded-lg border border-white/15 px-3 py-2.5 text-center text-[13.5px] text-white/70"
          >
            View public portal ↗
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-3 md:border-t md:border-white/10 md:pt-4">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs ${activeModule.activeClass}`}>
              {email.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{email}</span>
              <button onClick={signOut} className="text-xs text-white/45 hover:text-white">
                Sign out
              </button>
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
