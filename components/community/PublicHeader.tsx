import Link from "next/link";

/** Top bar shared by the public pages (landing, gym calendar, golf calendar). */
export function PublicHeader({ showBack = false, compact = false }: { showBack?: boolean; compact?: boolean }) {
  return (
    <header className={`flex flex-wrap items-center gap-4 bg-sidebar text-white ${compact ? "px-4 py-2 sm:px-6" : "px-6 py-5 sm:px-8"}`}>
      <Link href="/" className="flex items-center justify-center" aria-label="Fort McKay home">
        <img src="/logo.png" alt="Logo" className={compact ? "h-12 w-40 object-contain" : "h-13 w-48 object-contain"} />
      </Link>
      <span className="flex-1" />
      {showBack && (
        <Link
          href="/"
          className="rounded-lg border border-white/15 px-4 py-2.5 text-[13.5px] text-white/75"
        >
          ‹ All bookings
        </Link>
      )}
      <Link
        href="/login"
        className="rounded-lg border border-white/15 px-4 py-2.5 text-[13.5px] text-white/75"
      >
        Staff login
      </Link>
    </header>
  );
}
