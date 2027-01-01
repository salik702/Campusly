import Link from "next/link";

export function Logo({ compact = false, href = "/" }: { compact?: boolean; href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="CAMPUSLY home">
      <span className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-sky-300 via-sky-400 to-cyan-400 shadow-[0_8px_24px_-8px_rgba(56,189,248,0.8)] transition group-hover:scale-105">
        <svg viewBox="0 0 36 36" className="h-9 w-9" fill="none" aria-hidden>
          <path d="M8 25.5 18 8l10 17.5H8Z" fill="rgba(3,8,20,0.16)" />
          <path d="M18 8 8 25.5h6.2L18 18.7l3.8 6.8H28L18 8Z" fill="#031024" />
          <circle cx="18" cy="22.8" r="2.2" fill="#031024" />
        </svg>
      </span>
      {!compact ? (
        <span className="font-display text-[19px] font-bold tracking-[0.06em] text-white">
          CAMPUS<span className="text-sky-300">LY</span>
        </span>
      ) : null}
    </Link>
  );
}
