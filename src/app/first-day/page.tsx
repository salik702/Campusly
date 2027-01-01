"use client";

import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Bot,
  Check,
  CheckCircle2,
  Compass,
  Flag,
  Footprints,
  Navigation,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useCampus } from "@/components/providers/CampusProvider";
import { ErrorPanel, LoadingPanel, Photo, StatusBadge } from "@/components/ui/Primitives";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";

interface TourStop {
  id: string;
  destinationId: string;
  title: string;
  why: string;
  tip: string;
}

const STOPS: TourStop[] = [
  {
    id: "gate",
    destinationId: "dest-main-entrance",
    title: "Arrive at the Main Entrance",
    why: "Start at the verified campus pin on Tufail Road. The east-side access point is the reference for every route.",
    tip: "Keep your student card or admission letter handy. The gate structure itself hasn't been photographed, so look for the University of South Asia entrance sign.",
  },
  {
    id: "classroom",
    destinationId: "dest-classroom-block",
    title: "Find your Classroom Block",
    why: "See the kind of classrooms on campus: movable-desk rooms and a tiered lecture room, shown in real photos.",
    tip: "Room numbers and floors are not verified yet. Confirm your timetable room with the campus office, then save it for quick access.",
  },
  {
    id: "hbs",
    destinationId: "dest-hbs-lab-1",
    title: "Visit the HBS Computer Labs",
    why: "Two computer labs are documented in the supplied photos — HBS Computer Lab 1 and Lab 2, with rows of desktop workstations.",
    tip: "The official facilities page lists computer labs as open from morning to evening. Ask lab staff before using a workstation.",
  },
  {
    id: "cafeteria",
    destinationId: "dest-cafeteria",
    title: "Take a break at the Cafeteria",
    why: "The dining hall is shown in real photos: black ceiling, hexagon wall panels and red, white and orange seating.",
    tip: "The cafeteria's mapped position is a demonstration placeholder, so confirm on site before relying on the pin.",
  },
  {
    id: "library",
    destinationId: "dest-library",
    title: "Discover the Library",
    why: "The official website lists a library with study areas, book bank and photocopy services.",
    tip: "No library photo or verified location was found, so its pin is a demonstration placeholder. Ask staff for the reading hall.",
  },
  {
    id: "garden",
    destinationId: "dest-love-garden",
    title: "Relax at Love Garden",
    why: "A landscaped lawn with palm trees and a covered canopy — a calm spot between classes.",
    tip: "The pin is estimated from public satellite imagery. It's an open outdoor area, so you'll spot the lawn easily.",
  },
  {
    id: "playground",
    destinationId: "dest-playground",
    title: "Explore the Playground",
    why: "A large open ground for sports and cricket practice, with a covered walkway along its edge.",
    tip: "The direct path from the garden includes steps. Turn on the step-free route for the longer ramp approach.",
  },
];

const KIT_IDS = ["dest-cafeteria", "dest-hbs-lab-1", "dest-classroom-block", "dest-main-entrance"];

export default function FirstDayPage() {
  const { data, loading, error, reload } = useCampus();
  const mounted = useHasMounted();
  const firstDayDone = useAppStore((s) => s.firstDayDone);
  const toggleFirstDayStep = useAppStore((s) => s.toggleFirstDayStep);
  const resetFirstDay = useAppStore((s) => s.resetFirstDay);
  const saved = useAppStore((s) => s.saved);
  const toggleSaved = useAppStore((s) => s.toggleSaved);

  const completedCount = useMemo(
    () => (mounted ? STOPS.filter((stop) => firstDayDone[stop.id]).length : 0),
    [mounted, firstDayDone],
  );
  const allDone = completedCount === STOPS.length;

  if (loading && !data) {
    return (
      <div className="container-page py-10">
        <LoadingPanel label="Preparing your first-day tour…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container-page py-10">
        <ErrorPanel title="First-Day Mode unavailable" message={error ?? "Campus data could not be loaded."} onRetry={() => void reload()} />
      </div>
    );
  }

  const nextStop = STOPS.find((stop) => !(mounted && firstDayDone[stop.id])) ?? null;

  return (
    <div className="container-page py-8 sm:py-10">
      {/* Header */}
      <div className="panel relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">
              <Compass className="h-3.5 w-3.5" aria-hidden /> First-Day Mode
            </p>
            <h1 className="font-display mt-3 text-3xl font-semibold text-white sm:text-4xl">
              Your first day, <span className="text-gradient">step by step.</span>
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-mist-300">
              Seven gentle stops from the main gate to the playground. Walk them in order, or tick off the places you&apos;ve
              already found. Your progress is saved on this device.
            </p>
            {nextStop ? (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link href={`/navigate?to=${nextStop.destinationId}`} className="btn-primary px-5 py-3">
                  <Navigation className="h-4.5 w-4.5" aria-hidden /> Continue with: {nextStop.title.replace(/^Arrive at the |^Find your |^Visit the |^Take a break at the |^Discover the |^Relax at |^Explore the /, "")}
                </Link>
                <span className="text-xs text-mist-400">
                  {completedCount} of {STOPS.length} stops done
                </span>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <span className="badge border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-emerald-200">
                  <Trophy className="h-3.5 w-3.5" aria-hidden /> Tour complete — welcome to campus!
                </span>
                <button type="button" onClick={resetFirstDay} className="btn-secondary px-4 py-2 text-xs">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Restart tour
                </button>
              </div>
            )}
          </div>

          {/* Progress ring */}
          <div className="flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 120 120" className="h-28 w-28 -rotate-90" role="img" aria-label={`${completedCount} of ${STOPS.length} stops completed`}>
                <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="url(#firstday-gradient)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${(completedCount / STOPS.length) * 314.16} 314.16`}
                  className="transition-all duration-700"
                />
                <defs>
                  <linearGradient id="firstday-gradient" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#38bdf8" />
                    <stop offset="1" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <p className="font-display text-2xl font-semibold text-white">
                    {completedCount}
                    <span className="text-base text-mist-400">/{STOPS.length}</span>
                  </p>
                  <p className="text-[10px] font-semibold tracking-wider text-mist-400 uppercase">Stops done</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
        {/* Stops */}
        <ol className="space-y-4">
          {STOPS.map((stop, index) => {
            const destination = data.destinations.find((d) => d.id === stop.destinationId);
            if (!destination) return null;
            const done = mounted && Boolean(firstDayDone[stop.id]);
            const photo =
              data.photos.find((p) => p.destinationId === destination.id) ??
              data.photos.find((p) => destination.photoIds.includes(p.id));
            const isNext = nextStop?.id === stop.id;
            return (
              <li
                key={stop.id}
                className={`panel relative overflow-hidden p-4 transition sm:p-5 ${
                  isNext ? "border-sky-300/40 shadow-[0_24px_80px_-40px_rgba(56,189,248,0.6)]" : ""
                } ${done ? "opacity-80" : ""}`}
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  {/* Photo / number */}
                  <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-2xl border border-white/8 sm:h-32 sm:w-44">
                    {photo ? (
                      <Photo photo={photo} className="h-full w-full" sizes="(max-width: 640px) 100vw, 176px" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.16),transparent_70%)]">
                        <Flag className="h-7 w-7 text-sky-300/60" aria-hidden />
                      </div>
                    )}
                    <span className="absolute top-2.5 left-2.5 grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-ink-950/80 font-display text-sm font-bold text-white backdrop-blur">
                      {index + 1}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={destination.status} />
                      {isNext ? <span className="badge border-sky-300/35 bg-sky-400/12 text-sky-200">Up next</span> : null}
                      {done ? (
                        <span className="badge border-emerald-400/30 bg-emerald-400/10 text-emerald-200">
                          <Check className="h-3 w-3" aria-hidden /> Done
                        </span>
                      ) : null}
                    </div>
                    <h2 className="font-display mt-2 text-lg font-semibold text-white">{stop.title}</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-mist-200">{stop.why}</p>
                    <p className="mt-2 flex items-start gap-2 rounded-xl border border-white/8 bg-ink-950/45 px-3 py-2 text-xs leading-relaxed text-mist-300">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
                      <span>
                        <span className="font-semibold text-mist-100">Tip: </span>
                        {stop.tip}
                      </span>
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-2">
                      <Link href={`/navigate?to=${destination.id}`} className="btn-primary px-3.5 py-2 text-xs">
                        <Navigation className="h-3.5 w-3.5" aria-hidden /> Navigate here
                      </Link>
                      <Link href={`/directory?q=${encodeURIComponent(destination.name)}`} className="btn-secondary px-3.5 py-2 text-xs">
                        Details <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleFirstDayStep(stop.id)}
                        aria-pressed={done}
                        className={done ? "btn-secondary px-3.5 py-2 text-xs" : "btn-ghost px-3.5 py-2 text-xs"}
                      >
                        {done ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
                        {done ? "Completed" : "Mark as done"}
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Side kit */}
        <aside className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
          <div className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Your first-day kit</h2>
            <p className="mt-1 text-xs text-mist-400">Save these places now so they are one tap away later.</p>
            <ul className="mt-4 space-y-2">
              {KIT_IDS.map((id) => {
                const destination = data.destinations.find((d) => d.id === id);
                if (!destination) return null;
                const isSaved = mounted && saved.includes(id);
                return (
                  <li key={id} className="flex items-center gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-mist-100">{destination.name}</span>
                    <button
                      type="button"
                      onClick={() => toggleSaved(id)}
                      aria-pressed={isSaved}
                      aria-label={isSaved ? `Remove ${destination.name} from saved` : `Save ${destination.name}`}
                      className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg border transition ${
                        isSaved ? "border-sky-300/40 bg-sky-400/15 text-sky-200" : "border-white/10 text-mist-400 hover:text-white"
                      }`}
                    >
                      {isSaved ? <BookmarkCheck className="h-4 w-4" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <Link href="/directory" className="btn-secondary mt-4 w-full text-xs">
              Browse the full directory <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>

          <div className="card p-5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
              <Bot className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="font-display mt-3 text-base font-semibold text-white">Feeling lost already?</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-mist-300">
              Ask the Campus Companion anything — from where to eat to what to expect in your first week. It answers
              honestly and never invents a route.
            </p>
            <Link href="/companion" className="btn-secondary mt-4 w-full text-xs">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Ask the Companion
            </Link>
          </div>

          <div className="card p-5 text-xs leading-relaxed text-mist-300">
            <p className="flex items-start gap-2">
              <Footprints className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
              <span>
                <span className="font-semibold text-mist-100">Prefer step-free? </span>
                Open <Link href="/navigate?pref=accessible" className="font-semibold text-sky-200 underline underline-offset-2">Navigate</Link> and keep
                “Step-free route” selected. Stairs and restricted lanes are avoided automatically.
              </span>
            </p>
          </div>

          {mounted && completedCount > 0 ? (
            <button type="button" onClick={resetFirstDay} className="btn-ghost w-full text-xs">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset tour progress
            </button>
          ) : null}
        </aside>
      </div>

      {allDone ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-3xl border border-emerald-400/25 bg-emerald-400/[0.07] px-6 py-8 text-center">
          <Trophy className="h-8 w-8 text-emerald-300" aria-hidden />
          <h2 className="font-display text-2xl font-semibold text-white">That&apos;s the whole tour — you&apos;re officially oriented.</h2>
          <p className="max-w-lg text-sm text-mist-300">
            Remember: the campus is still being mapped. If something looks different on the ground, let an administrator
            know so the map can be corrected for the next student.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link href="/explore" className="btn-primary px-5 py-2.5">
              <Compass className="h-4 w-4" aria-hidden /> Explore the 3D campus
            </Link>
            <Link href="/directory" className="btn-secondary px-5 py-2.5">
              Browse places
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
