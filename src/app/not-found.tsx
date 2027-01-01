import { Compass, Home, Map as MapIcon, Search } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[70dvh] flex-col items-center justify-center py-16 text-center">
      <div className="relative">
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-500/20 blur-3xl" />
        <p className="font-display relative text-7xl font-semibold text-white sm:text-8xl">
          4<span className="text-gradient">0</span>4
        </p>
      </div>
      <p className="eyebrow mt-6 justify-center">
        <Compass className="h-3.5 w-3.5" aria-hidden /> Off the mapped walkway
      </p>
      <h1 className="font-display mt-3 max-w-lg text-2xl font-semibold text-white sm:text-3xl">This page isn&apos;t on the campus map.</h1>
      <p className="muted mt-3 max-w-md">
        The link may be old, or the page may have moved. Let&apos;s get you back to a known landmark.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <Link href="/" className="btn-primary px-5 py-2.5">
          <Home className="h-4 w-4" aria-hidden /> Back to home
        </Link>
        <Link href="/explore" className="btn-secondary px-5 py-2.5">
          <MapIcon className="h-4 w-4" aria-hidden /> Explore 3D campus
        </Link>
        <Link href="/directory" className="btn-secondary px-5 py-2.5">
          <Search className="h-4 w-4" aria-hidden /> Search the directory
        </Link>
      </div>
    </div>
  );
}
