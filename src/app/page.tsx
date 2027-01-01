"use client";

import {
  ArrowRight,
  Bot,
  Compass,
  Footprints,
  Image as ImageIcon,
  Map as MapIcon,
  Navigation,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Waypoints,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SmartSearch } from "@/components/search/SmartSearch";
import { Photo, SectionHeading, StatusBadge } from "@/components/ui/Primitives";
import { useCampus } from "@/components/providers/CampusProvider";
import { STATUS_META } from "@/lib/categories";
import { POPULAR_SEARCHES } from "@/lib/search";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";

const FEATURES = [
  {
    icon: MapIcon,
    title: "Interactive 3D campus",
    text: "Orbit, zoom and tap real extruded buildings on an isometric model of the Cantt Campus — with a 2D map fallback on any device.",
    accent: "from-sky-400/20 to-transparent",
    href: "/explore",
    cta: "Open 3D map",
  },
  {
    icon: Navigation,
    title: "Live GPS walking guidance",
    text: "Accurate location detection, turn-by-turn steps, progress tracking, and automatic recalculation if you wander off the walkway.",
    accent: "from-cyan-400/20 to-transparent",
    href: "/navigate",
    cta: "Start walking",
  },
  {
    icon: ImageIcon,
    title: "Landmark guidance with real photos",
    text: "Know what to look for before you arrive. Every step can show the actual rotunda, lab, lawn or ground you are walking toward.",
    accent: "from-blue-500/20 to-transparent",
    href: "/explore",
    cta: "See landmarks",
  },
  {
    icon: Bot,
    title: "AI Campus Companion",
    text: "Ask in plain English or Roman Urdu. Powered by Groq on the server, with a built-in offline guide that never invents a route.",
    accent: "from-indigo-400/20 to-transparent",
    href: "/companion",
    cta: "Ask the companion",
  },
  {
    icon: Compass,
    title: "First-Day Mode",
    text: "A guided checklist from the main gate to your classroom, lab, cafeteria and library — made for semester one, week one.",
    accent: "from-sky-300/20 to-transparent",
    href: "/first-day",
    cta: "Plan your first day",
  },
  {
    icon: Footprints,
    title: "Step-free routes",
    text: "Switch on accessible routing to avoid stairs and restricted lanes. The playground, for example, has a longer ramp route.",
    accent: "from-teal-400/20 to-transparent",
    href: "/navigate?pref=accessible",
    cta: "Try accessible routing",
  },
];

const STEPS = [
  { icon: Search, step: "01", title: "Say where you're going", text: "Type it naturally — “where is the cafeteria?” or “HBS computer lab”. Smart search understands synonyms and typos." },
  { icon: Waypoints, step: "02", title: "Let CAMPUSLY find the way", text: "A* pathfinding over the campus walkway graph picks the shortest or step-free route and breaks it into clear steps." },
  { icon: Route, step: "03", title: "Walk with confidence", text: "Follow the line on the map, watch the landmark photos, and get nudged back if you drift off course." },
];

export default function HomePage() {
  const router = useRouter();
  const { data } = useCampus();
  const mounted = useHasMounted();
  const welcomeDismissed = useAppStore((s) => s.welcomeDismissed);
  const dismissWelcome = useAppStore((s) => s.dismissWelcome);
  const [query, setQuery] = useState("");

  const showWelcome = mounted && !welcomeDismissed;

  const submitSearch = (value: string) => {
    const cleaned = value.trim();
    if (!cleaned) return;
    router.push(`/directory?q=${encodeURIComponent(cleaned)}`);
  };

  const galleryPhotos = data
    ? ["rc-1", "hbs2-6", "cafe", "lovegarden", "classroom-2", "basketball", "rc", "playground"]
        .map((id) => data.photos.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
    : [];

  return (
    <>
      {/* First-visit welcome */}
      {showWelcome ? (
        <div className="no-print border-b border-sky-300/15 bg-sky-400/8">
          <div className="container-page flex items-center gap-3 py-2.5 text-xs sm:text-sm">
            <Sparkles className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
            <p className="min-w-0 flex-1 text-mist-200">
              <span className="font-semibold text-white">New to campus?</span>{" "}
              <Link href="/first-day" className="font-semibold text-sky-200 underline underline-offset-2 hover:text-white">
                First-Day Mode
              </Link>{" "}
              walks you from the gate to your classroom, lab and cafeteria.
            </p>
            <button
              type="button"
              onClick={dismissWelcome}
              className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-mist-300 transition hover:bg-white/8 hover:text-white"
              aria-label="Dismiss welcome message"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {/* Hero */}
      <section className="relative overflow-hidden pt-12 pb-16 sm:pt-16 lg:pt-20 lg:pb-24">
        <div className="pointer-events-none absolute top-[-180px] left-1/2 -z-10 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(37,99,235,0.34),transparent_65%)] blur-2xl" />
        <div className="container-page grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="animate-rise">
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300" aria-hidden />
              University of South Asia · Cantt Campus · Lahore
            </p>
            <h1 className="font-display mt-5 text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.03em] text-white sm:text-6xl lg:text-[4.1rem]">
              Never get lost on <span className="text-gradient">your first day</span> — or any day.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-mist-300 sm:text-lg">
              CAMPUSLY is your AI-powered companion for the Cantt Campus at 47 Tufail Road. Explore a living 3D campus,
              search in plain language, and walk to any mapped place with GPS-guided steps and real landmark photos.
            </p>

            <div className="mt-8">
              {data ? (
                <SmartSearch data={data} value={query} onChange={setQuery} onSubmit={submitSearch} placeholder="Where do you want to go? Try “HBS computer lab”" />
              ) : (
                <div className="flex h-[60px] items-center gap-3 rounded-2xl border border-sky-300/20 bg-ink-950/75 px-5 text-sm text-mist-400">
                  <Search className="h-5 w-5 text-sky-300" aria-hidden /> Loading campus search…
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-mist-400 uppercase">Popular</span>
              {POPULAR_SEARCHES.slice(0, 5).map((item) => (
                <Link key={item.label} href={`/directory?q=${encodeURIComponent(item.query)}`} className="chip">
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/first-day" className="btn-primary px-5 py-3">
                <Compass className="h-4.5 w-4.5" aria-hidden /> Start First-Day Mode
              </Link>
              <Link href="/explore" className="btn-secondary px-5 py-3">
                <MapIcon className="h-4.5 w-4.5" aria-hidden /> Explore the 3D campus
              </Link>
            </div>

            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-3">
              {[
                { value: data ? `${data.buildings.length}` : "6", label: "3D buildings" },
                { value: data ? `${data.destinations.length}` : "15", label: "Places in directory" },
                { value: data ? `${data.photos.length}` : "24", label: "Real campus photos" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3.5">
                  <dt className="sr-only">{stat.label}</dt>
                  <dd className="font-display text-2xl font-semibold text-white">{stat.value}</dd>
                  <dd className="mt-0.5 text-[11px] font-medium tracking-wide text-mist-400">{stat.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Hero visual */}
          <div className="relative mx-auto w-full max-w-[540px] animate-rise [animation-delay:120ms]">
            <div className="relative aspect-[5/5.1] overflow-hidden rounded-[2rem] border border-sky-300/15 bg-[radial-gradient(ellipse_at_30%_20%,rgba(37,99,235,0.35),transparent_60%),radial-gradient(ellipse_at_80%_80%,rgba(34,211,238,0.2),transparent_55%),linear-gradient(160deg,#081428,#040a17)] p-5 shadow-[0_50px_120px_-40px_rgba(14,165,233,0.45)] sm:p-6">
              {/* Decorative isometric grid */}
              <div
                className="pointer-events-none absolute inset-0 opacity-50"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(125,211,252,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(125,211,252,0.14) 1px, transparent 1px)",
                  backgroundSize: "44px 44px",
                  transform: "perspective(700px) rotateX(48deg) scale(1.6)",
                  transformOrigin: "50% 30%",
                  maskImage: "linear-gradient(to bottom, black 10%, transparent 85%)",
                }}
              />

              <div className="relative flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full border border-sky-300/25 bg-ink-950/60 px-3 py-1.5 text-[11px] font-semibold text-sky-100 backdrop-blur">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  Live campus model
                </span>
                <span className="rounded-full border border-white/10 bg-ink-950/60 px-3 py-1.5 text-[11px] font-medium text-mist-300 backdrop-blur">
                  Cantt Campus · 31.533°N
                </span>
              </div>

              {/* Stylised isometric campus */}
              <svg viewBox="0 0 420 300" className="relative mx-auto mt-2 w-full" role="img" aria-label="Stylised preview of the CAMPUSLY 3D campus with a walking route">
                <defs>
                  <linearGradient id="hero-route" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#facc15" />
                    <stop offset="0.5" stopColor="#7dd3fc" />
                    <stop offset="1" stopColor="#22d3ee" />
                  </linearGradient>
                  <linearGradient id="hero-b1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#5ea8ff" />
                    <stop offset="1" stopColor="#1d4ed8" />
                  </linearGradient>
                  <linearGradient id="hero-b2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#67e8f9" />
                    <stop offset="1" stopColor="#0e7490" />
                  </linearGradient>
                  <linearGradient id="hero-b3" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#a5b4fc" />
                    <stop offset="1" stopColor="#4338ca" />
                  </linearGradient>
                </defs>
                {/* ground diamond */}
                <polygon points="210,28 396,128 210,232 24,132" fill="rgba(14,165,233,0.07)" stroke="rgba(125,211,252,0.3)" strokeWidth="1.2" />
                <polyline points="110,106 196,152 290,104 352,136" fill="none" stroke="rgba(125,211,252,0.22)" strokeWidth="1" strokeDasharray="4 5" />
                {/* buildings (isometric blocks) */}
                <g>
                  <polygon points="86,124 126,102 166,124 126,146" fill="#1e3a8a" opacity="0.9" />
                  <polygon points="86,124 126,146 126,186 86,164" fill="url(#hero-b1)" />
                  <polygon points="126,146 166,124 166,164 126,186" fill="#12306f" />
                  <text x="126" y="176" textAnchor="middle" fill="#dbeafe" fontSize="11" fontWeight="700" fontFamily="Space Grotesk, sans-serif">HBS</text>
                </g>
                <g>
                  <polygon points="168,150 210,126 252,150 210,174" fill="#155e75" />
                  <polygon points="168,150 210,174 210,214 168,190" fill="url(#hero-b2)" />
                  <polygon points="210,174 252,150 252,190 210,214" fill="#0b4f63" />
                  <text x="210" y="204" textAnchor="middle" fill="#cffafe" fontSize="11" fontWeight="700" fontFamily="Space Grotesk, sans-serif">CLASS</text>
                </g>
                <g>
                  <polygon points="262,100 292,84 322,100 292,116" fill="#312e81" />
                  <polygon points="262,100 292,116 292,144 262,128" fill="url(#hero-b3)" />
                  <polygon points="292,116 322,100 322,128 292,144" fill="#25246b" />
                  <text x="292" y="138" textAnchor="middle" fill="#e0e7ff" fontSize="10" fontWeight="700" fontFamily="Space Grotesk, sans-serif">RC</text>
                </g>
                <g>
                  <polygon points="198,62 226,48 254,62 226,76" fill="#164e63" />
                  <polygon points="198,62 226,76 226,96 198,82" fill="#22d3ee" opacity="0.75" />
                  <polygon points="226,76 254,62 254,82 226,96" fill="#0e7490" />
                </g>
                {/* trees */}
                <circle cx="66" cy="176" r="10" fill="#0e7490" opacity="0.8" />
                <circle cx="58" cy="182" r="6" fill="#155e75" />
                <circle cx="350" cy="170" r="9" fill="#0e7490" opacity="0.8" />
                <circle cx="342" cy="176" r="6" fill="#155e75" />
                {/* route */}
                <polyline points="352,136 322,152 292,152 252,176 210,196 168,170 126,162" fill="none" stroke="url(#hero-route)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points="352,136 322,152 292,152 252,176 210,196 168,170 126,162" fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 10" opacity="0.85" />
                {/* gate pulse */}
                <circle cx="352" cy="136" r="13" fill="rgba(250,204,21,0.16)" />
                <circle cx="352" cy="136" r="6" fill="#facc15" stroke="#fff" strokeWidth="2" />
                {/* destination pin */}
                <g transform="translate(126 118)">
                  <circle cx="0" cy="14" r="12" fill="rgba(34,211,238,0.18)" />
                  <path d="M0 -14 C-9 -14 -15 -7 -15 1 C-15 10 0 24 0 24 C0 24 15 10 15 1 C15 -7 9 -14 0 -14 Z" fill="#22d3ee" stroke="#ecfeff" strokeWidth="1.6" />
                  <circle cx="0" cy="1" r="5" fill="#031024" />
                </g>
              </svg>

              {/* Floating info cards */}
              <div className="absolute top-[24%] right-4 w-[168px] animate-float rounded-2xl border border-white/12 bg-ink-950/78 p-3 shadow-xl backdrop-blur-xl sm:right-6" style={{ animationDelay: "0.6s" }}>
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-400/15 text-sky-300">
                    <Navigation className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-white">HBS Computer Lab 1</p>
                    <p className="text-[10px] text-mist-400">3 min walk · 190 m</p>
                  </div>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                  <div className="h-full w-[62%] rounded-full bg-gradient-to-r from-sky-400 to-cyan-300" />
                </div>
                <p className="mt-1.5 text-[10px] text-sky-200/90">Head south-west along HBS Walk…</p>
              </div>

              <div className="absolute bottom-[8%] left-4 hidden w-[190px] animate-float items-center gap-2.5 rounded-2xl border border-white/12 bg-ink-950/78 p-2.5 shadow-xl backdrop-blur-xl sm:flex" style={{ animationDelay: "1.4s" }}>
                {data?.photos.find((p) => p.id === "rc") ? (
                  <Photo photo={data.photos.find((p) => p.id === "rc")!} className="h-14 w-16 shrink-0 rounded-xl" sizes="64px" />
                ) : null}
                <div>
                  <p className="text-[11px] font-semibold text-white">Landmark ahead</p>
                  <p className="text-[10px] leading-snug text-mist-400">Red-brick rotunda with white pillars</p>
                </div>
              </div>
            </div>

            <div className="pointer-events-none absolute -right-3 -bottom-5 hidden rotate-[-4deg] items-center gap-2 rounded-2xl border border-emerald-300/25 bg-ink-950/85 px-3.5 py-2.5 text-[11px] font-medium text-emerald-100 shadow-xl backdrop-blur sm:flex">
              <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden />
              Every place is labelled verified, estimated or demo
            </div>
          </div>
        </div>
      </section>

      {/* Feature bento */}
      <section className="container-page py-16 sm:py-20">
        <SectionHeading
          eyebrow="Built for semester one"
          title="Everything you need to find your way"
          description="No cluttered dashboard, no guessing. CAMPUSLY combines a cinematic 3D campus with practical, tested navigation tools for the Cantt Campus."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className={`card card-hover relative overflow-hidden p-6`}>
                <div className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${feature.accent}`} />
                <div className="relative">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="font-display mt-5 text-lg font-semibold text-white">{feature.title}</h3>
                  <p className="muted mt-2">{feature.text}</p>
                  <Link href={feature.href} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-200 transition hover:text-white">
                    {feature.cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3D promo band */}
      <section className="container-page py-8">
        <div className="panel relative overflow-hidden p-6 sm:p-10 lg:p-12">
          <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
            <div>
              <p className="eyebrow">3D campus explorer</p>
              <h2 className="section-title mt-3">See the whole campus before you step inside.</h2>
              <p className="mt-4 text-[15px] leading-relaxed text-mist-300">
                Spin the Cantt Campus like a model on your desk. Select any building to see its real photographs, what is
                inside, and how confident we are about its location. On older phones or slow connections, the same campus
                opens on a fast 2D map.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-mist-200">
                {["Click or tap extruded 3D buildings to explore", "Toggle 3D / 2D any time — both stay in sync", "Works with mouse, touch and keyboard-friendly labels"].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-sky-400/15 text-sky-300">
                      <ArrowRight className="h-3 w-3" aria-hidden />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/explore" className="btn-primary px-5 py-3">
                  <MapIcon className="h-4.5 w-4.5" aria-hidden /> Open the 3D campus
                </Link>
                <Link href="/directory" className="btn-secondary px-5 py-3">
                  <Search className="h-4.5 w-4.5" aria-hidden /> Browse the directory
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {galleryPhotos.slice(0, 4).map((photo, index) => (
                <Link
                  key={photo.id}
                  href={`/directory?q=${encodeURIComponent(photo.title)}`}
                  className={`group relative overflow-hidden rounded-2xl border border-white/10 ${index % 2 === 1 ? "translate-y-5" : ""}`}
                >
                  <Photo photo={photo} className="aspect-[4/3] w-full" imgClassName="transition duration-500 group-hover:scale-105" sizes="(max-width: 1024px) 50vw, 280px" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-transparent to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3">
                    <p className="text-xs font-semibold text-white">{photo.title}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="container-page py-16 sm:py-20">
        <SectionHeading eyebrow="How it works" title="Three steps to anywhere on campus" align="center" />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="card relative p-6">
                <span className="font-display absolute top-5 right-6 text-4xl font-bold text-white/6">{item.step}</span>
                <span className="grid h-11 w-11 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="font-display mt-5 text-lg font-semibold text-white">{item.title}</h3>
                <p className="muted mt-2">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Gallery */}
      <section className="container-page py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow="Real places, real photographs"
            title="The campus you'll actually walk through"
            description="Every photo below was supplied for this project and is attached only to the place it clearly shows. No stock imagery, no invented rooms."
          />
          <Link href="/directory" className="btn-secondary shrink-0">
            View all places <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {galleryPhotos.map((photo) => (
            <figure key={photo.id} className="group relative overflow-hidden rounded-2xl border border-white/8 bg-ink-900">
              <Photo photo={photo} className="aspect-[4/3] w-full" imgClassName="transition duration-500 group-hover:scale-105" sizes="(max-width: 640px) 50vw, 300px" />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/95 via-ink-950/50 to-transparent px-3.5 pt-10 pb-3">
                <p className="text-xs font-semibold text-white">{photo.title}</p>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-mist-300">{photo.caption}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Honest by design */}
      <section className="container-page py-16 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="eyebrow">Honest by design</p>
            <h2 className="section-title mt-3">We show what we know — and what we don&apos;t.</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-mist-300">
              Campus maps are usually wrong in confident ways. CAMPUSLY labels every building, place and walkway with its
              evidence level. The campus boundary and main-entrance pin are real public data; schematic footprints,
              heights and walkways are clearly marked as estimated or demonstration until an administrator verifies them
              on site.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-mist-400">
              Unverified items like specific room numbers, A Block, B Block, washrooms and the Examination Office are never
              given made-up locations. They appear in the directory as “Not verified” with a plain explanation.
            </p>
            <Link href="/admin" className="btn-secondary mt-6">
              <ShieldCheck className="h-4 w-4" aria-hidden /> Open the Admin mapping console
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["verified", "estimated", "demonstration", "unverified"] as const).map((status) => {
              const meta = STATUS_META[status];
              const Icon = meta.icon;
              return (
                <div key={status} className="card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`grid h-10 w-10 place-items-center rounded-xl border ${meta.badgeClass}`}>
                      <Icon className="h-4.5 w-4.5" aria-hidden />
                    </span>
                    <StatusBadge status={status} />
                  </div>
                  <h3 className="font-display mt-4 text-base font-semibold text-white">{meta.label}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-mist-300">{meta.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-page py-10 pb-20">
        <div className="relative overflow-hidden rounded-[2rem] border border-sky-300/20 bg-[radial-gradient(ellipse_at_top_left,rgba(37,99,235,0.42),transparent_58%),radial-gradient(ellipse_at_bottom_right,rgba(34,211,238,0.26),transparent_55%),linear-gradient(150deg,#0a1830,#040a17)] px-6 py-12 text-center sm:px-12 sm:py-16">
          <p className="eyebrow justify-center">Your campus. Your direction. Your companion.</p>
          <h2 className="font-display mx-auto mt-4 max-w-2xl text-3xl leading-tight font-semibold text-white sm:text-5xl">
            Your first day starts <span className="text-gradient">right here.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-mist-300">
            Take the guided first-day tour, or ask the Campus Companion anything about finding your way around Cantt
            Campus.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/first-day" className="btn-primary px-6 py-3">
              <Compass className="h-4.5 w-4.5" aria-hidden /> Start First-Day Mode
            </Link>
            <Link href="/companion" className="btn-secondary px-6 py-3">
              <Bot className="h-4.5 w-4.5" aria-hidden /> Ask the Companion
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
