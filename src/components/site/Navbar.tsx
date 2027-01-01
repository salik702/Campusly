"use client";

import {
  Bot,
  Compass,
  Home,
  Map,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const NAV_LINKS = [
  { href: "/explore", label: "Explore", icon: Map },
  { href: "/directory", label: "Directory", icon: Search },
  { href: "/companion", label: "Companion", icon: Sparkles },
  { href: "/qr", label: "QR Scan", icon: QrCode },
  { href: "/first-day", label: "First Day", icon: Compass },
  { href: "/admin", label: "Admin", icon: ShieldCheck },
];

export function Navbar() {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="no-print sticky top-0 z-50 border-b border-white/6 bg-ink-950/70 backdrop-blur-xl">
      <div className="container-page flex h-[68px] items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => {
            const Icon = link.icon;
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  active ? "bg-sky-400/12 text-white" : "text-mist-300 hover:bg-white/5 hover:text-white"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon className={`h-4 w-4 ${active ? "text-sky-300" : ""}`} aria-hidden />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-2 rounded-full border border-white/8 bg-white/4 px-3 py-1.5 text-[11px] font-medium text-mist-300 xl:inline-flex">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-sky-300" />
            </span>
            Cantt Campus · Lahore
          </span>
          <Link href="/admin" className="btn-ghost px-2.5 py-2 lg:hidden" aria-label="Open admin mapping console">
            <ShieldCheck className="h-4.5 w-4.5" aria-hidden />
          </Link>
          <Link href="/navigate" className="btn-primary px-4 py-2 text-[13px]">
            <Compass className="h-4 w-4" aria-hidden />
            Navigate
          </Link>
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Map },
    { href: "/directory", label: "Find", icon: Search },
    { href: "/companion", label: "AI Guide", icon: Bot },
    { href: "/first-day", label: "First Day", icon: Compass },
  ];
  return (
    <nav
      className="no-print fixed inset-x-0 bottom-0 z-50 border-t border-white/8 bg-ink-950/88 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-semibold transition ${
                active ? "text-sky-300" : "text-mist-400 hover:text-mist-100"
              }`}
            >
              {active ? <span className="absolute top-0 h-0.5 w-8 rounded-full bg-sky-300" aria-hidden /> : null}
              <Icon className="h-[19px] w-[19px]" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
