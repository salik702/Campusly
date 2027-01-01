import { ArrowUpRight, Heart } from "lucide-react";
import Link from "next/link";
import { Logo } from "./Logo";

const COLUMNS = [
  {
    title: "Navigate",
    links: [
      { label: "3D Campus Map", href: "/explore" },
      { label: "Walking Navigation", href: "/navigate" },
      { label: "Campus Directory", href: "/directory" },
      { label: "First-Day Mode", href: "/first-day" },
    ],
  },
  {
    title: "Discover",
    links: [
      { label: "AI Companion", href: "/companion" },
      { label: "HBS Computer Labs", href: "/directory?q=HBS%20computer%20lab" },
      { label: "Cafeteria", href: "/directory?q=cafeteria" },
      { label: "Library", href: "/directory?q=library" },
    ],
  },
  {
    title: "Campus data",
    links: [
      { label: "Admin Mapping Console", href: "/admin" },
      { label: "University Website", href: "https://usa.edu.pk/", external: true },
      { label: "OpenStreetMap Way", href: "https://www.openstreetmap.org/way/689593892", external: true },
      { label: "OpenStreetMap Copyright", href: "https://www.openstreetmap.org/copyright", external: true },
    ],
  },
];

export function Footer() {
  return (
    <footer className="no-print relative mt-24 border-t border-white/6 bg-ink-950/60">
      <div className="container-page py-14">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_2fr]">
          <div className="max-w-sm">
            <Logo />
            <p className="muted mt-4 text-sm">
              An AI-powered 3D smart campus navigation platform for first-semester students at the University of South
              Asia, Cantt Campus — 47 Tufail Road, Lahore Cantt.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-[11px] text-mist-400">
              <span className="rounded-full border border-white/8 bg-white/4 px-3 py-1">Next.js 16</span>
              <span className="rounded-full border border-white/8 bg-white/4 px-3 py-1">React Three Fiber</span>
              <span className="rounded-full border border-white/8 bg-white/4 px-3 py-1">Leaflet maps</span>
              <span className="rounded-full border border-white/8 bg-white/4 px-3 py-1">Groq AI</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <p className="text-[11px] font-bold tracking-[0.18em] text-mist-400 uppercase">{column.title}</p>
                <ul className="mt-4 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      {"external" in link && link.external ? (
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-sm text-mist-300 transition hover:text-sky-200"
                        >
                          {link.label}
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                        </a>
                      ) : (
                        <Link href={link.href} className="text-sm text-mist-300 transition hover:text-sky-200">
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="divider my-8" />
        <div className="flex flex-col gap-3 text-xs text-mist-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} CAMPUSLY · Built for University of South Asia, Cantt Campus. Map data ©
            OpenStreetMap contributors (ODbL).
          </p>
          <p className="inline-flex items-center gap-1.5">
            Locations marked estimated or demo must be verified on site <Heart className="h-3 w-3 text-sky-300" aria-hidden />
          </p>
        </div>
      </div>
    </footer>
  );
}
