import Link from "next/link";
import { PublicHeader } from "@/components/community/PublicHeader";

const OPTIONS = [
  {
    href: "/gym",
    icon: "▤",
    title: "Gym classes",
    text: "See the weekly class schedule and reserve your spot.",
    cta: "View class schedule",
  },
  {
    href: "/golf",
    icon: "◎",
    title: "Golf simulator",
    text: "Book a 9-hole (2 h) or 18-hole (4 h) session for up to 4 players.",
    cta: "Book the simulator",
  },
] as const;

export default function PublicPortalPage() {
  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader />

      <main className="mx-auto max-w-4xl px-5 py-12 sm:px-6">
        <h1 className="text-[30px] font-medium">What would you like to book?</h1>
        <p className="mt-2 max-w-xl text-base text-black/50">
          Reserve in a minute — no account needed. Just your name, phone and email.
        </p>

        <div className="mt-9 grid gap-5 sm:grid-cols-2">
          {OPTIONS.map((o) => (
            <Link
              key={o.href}
              href={o.href}
              className="group flex flex-col rounded-card border border-black/5 bg-white p-7 transition hover:border-gold"
            >
              <span
                className="flex h-12 w-12 items-center justify-center rounded-full bg-sidebar text-xl text-gold"
                aria-hidden
              >
                {o.icon}
              </span>
              <h2 className="mt-5 text-[22px] font-medium">{o.title}</h2>
              <p className="mt-2 flex-1 text-[15px] text-black/55">{o.text}</p>
              <span className="mt-6 text-[14.5px] text-gold group-hover:underline">
                {o.cta} →
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
