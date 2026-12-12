import Link from "next/link";
import { ArrowLeft, LogIn } from "lucide-react";

const linkStyle =
  "inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-3 text-[13.5px] text-white/80 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-4";

/** Top bar shared by the public gym and golf pages. Labels collapse to icons on phones. */
export function PublicHeader() {
  return (
    <header className="flex items-center gap-2 bg-sidebar px-4 py-3 text-white sm:gap-4 sm:px-8 sm:py-4">
      <Link href="/" className="flex items-center" aria-label="Fort McKay home">
        <img src="/logo.png" alt="Fort McKay First Nation" className="h-12 w-40 object-contain sm:w-48" />
      </Link>
      <span className="flex-1" />
      <Link href="/" className={linkStyle} aria-label="All bookings">
        <ArrowLeft size={18} aria-hidden />
        <span className="hidden sm:inline">All bookings</span>
      </Link>
      <Link href="/login" className={linkStyle} aria-label="Staff login">
        <LogIn size={18} aria-hidden />
        <span className="hidden sm:inline">Staff login</span>
      </Link>
    </header>
  );
}
