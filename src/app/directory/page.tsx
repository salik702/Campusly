"use client";

import {
  Bookmark,
  Clock,
  Compass,
  History,
  ListFilter,
  SearchX,
  ShieldQuestion,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { PlaceCard } from "@/components/place/PlaceCard";
import { PlaceDetail } from "@/components/place/PlaceDetail";
import { useCampus } from "@/components/providers/CampusProvider";
import { SmartSearch } from "@/components/search/SmartSearch";
import { EmptyState, ErrorPanel, LoadingPanel } from "@/components/ui/Primitives";
import { searchDestinations } from "@/lib/search";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";
import type { Destination } from "@/lib/types";

function DirectoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data, loading, error, reload } = useCampus();
  const mounted = useHasMounted();
  const saved = useAppStore((s) => s.saved);
  const recent = useAppStore((s) => s.recent);
  const clearRecent = useAppStore((s) => s.clearRecent);

  const initialQuery = searchParams.get("q") ?? "";
  const [input, setInput] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const [category, setCategory] = useState<string>("all");
  const [openDestination, setOpenDestination] = useState<Destination | null>(null);

  // Keep in sync when navigating here from another page's link (?q=...).
  useEffect(() => {
    const q = searchParams.get("q") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from the URL
    setInput(q);
    setSubmitted(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react only to URL query changes
  }, [searchParams.get("q")]);

  const outcome = useMemo(() => {
    if (!data) return null;
    if (!submitted.trim()) return null;
    return searchDestinations(submitted, data, { limit: 20 });
  }, [data, submitted]);

  const categoriesWithCounts = useMemo(() => {
    if (!data) return [];
    return data.categories
      .map((categoryItem) => ({
        ...categoryItem,
        count: data.destinations.filter((d) => d.category === categoryItem.id).length,
      }))
      .filter((c) => c.count > 0);
  }, [data]);

  const byId = useMemo(() => new Map((data?.destinations ?? []).map((d) => [d.id, d])), [data]);

  const savedDestinations = useMemo(
    () => (mounted ? saved.map((id) => byId.get(id)).filter((d): d is Destination => Boolean(d)) : []),
    [mounted, saved, byId],
  );
  const recentDestinations = useMemo(
    () => (mounted ? recent.map((id) => byId.get(id)).filter((d): d is Destination => Boolean(d)) : []),
    [mounted, recent, byId],
  );

  const runSearch = (value: string) => {
    const cleaned = value.trim();
    setSubmitted(cleaned);
    setInput(cleaned);
    router.replace(cleaned ? `/directory?q=${encodeURIComponent(cleaned)}` : "/directory", { scroll: false });
  };

  if (loading && !data) {
    return (
      <div className="container-page py-10">
        <LoadingPanel label="Loading the campus directory…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container-page py-10">
        <ErrorPanel title="Directory unavailable" message={error ?? "Campus data could not be loaded."} onRetry={() => void reload()} />
      </div>
    );
  }

  const isSearching = submitted.trim().length > 0;
  const rawResults = outcome?.results ?? [];
  const results = category === "all" ? rawResults : rawResults.filter((r) => r.destination.category === category);
  const mappedCount = results.filter((r) => r.mapped).length;

  const browseList = data.destinations
    .filter((d) => category === "all" || d.category === category)
    .sort((a, b) => Number(Boolean(b.nodeId)) - Number(Boolean(a.nodeId)));
  const mappedBrowse = browseList.filter((d) => d.nodeId);
  const unmappedBrowse = browseList.filter((d) => !d.nodeId);

  const quickRetry = ["cafeteria", "HBS computer lab", "classroom block", "library", "RC Building", "playground"];

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="mx-auto max-w-3xl text-center">
        <p className="eyebrow justify-center">
          <Compass className="h-3.5 w-3.5" aria-hidden /> Campus directory
        </p>
        <h1 className="font-display mt-3 text-3xl font-semibold text-white sm:text-5xl">
          Find any place, <span className="text-gradient">in your own words.</span>
        </h1>
        <p className="muted mx-auto mt-3 max-w-xl">
          Ask like you would ask a senior: “where is the cafeteria?”, “I need the computer lab”, “nearest washroom” or “I
          have class in A Block”. CAMPUSLY understands synonyms, typos and categories — and tells you honestly when a
          place is not mapped yet.
        </p>
        <div className="mt-7 text-left">
          <SmartSearch
            data={data}
            value={input}
            onChange={setInput}
            onSubmit={runSearch}
            placeholder="Search places or ask a question…"
            autoFocus={false}
          />
        </div>
      </div>

      {/* Category filters */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-mist-400 uppercase">
          <ListFilter className="h-3.5 w-3.5" aria-hidden /> Filter
        </span>
        <button type="button" onClick={() => setCategory("all")} className={`chip ${category === "all" ? "chip-active" : ""}`}>
          All places
        </button>
        {categoriesWithCounts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.id)}
            className={`chip ${category === item.id ? "chip-active" : ""}`}
            style={category === item.id ? { borderColor: `${item.color}80`, background: `${item.color}22` } : undefined}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.color }} aria-hidden />
            {item.name}
            <span className="text-mist-400">{item.count}</span>
          </button>
        ))}
      </div>

      {/* SEARCH MODE */}
      {isSearching ? (
        <section className="mt-8" aria-live="polite">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-white sm:text-2xl">
                Results for <span className="text-sky-200">“{submitted}”</span>
              </h2>
              <p className="mt-1 text-xs text-mist-400">
                {outcome?.cleaned ? (
                  <>
                    Interpreted as <span className="font-medium text-mist-200">“{outcome.cleaned}”</span>
                    {outcome.category ? ` · category: ${data.categories.find((c) => c.id === outcome.category)?.name}` : ""}
                    {outcome.wantsNearest ? " · nearest options first" : ""}
                    {" · "}
                  </>
                ) : null}
                {results.length} match{results.length === 1 ? "" : "es"} ({mappedCount} mapped)
              </p>
            </div>
            <button type="button" onClick={() => runSearch("")} className="btn-ghost text-xs">
              Clear search
            </button>
          </div>

          {outcome?.note ? (
            <p className="mt-4 rounded-xl border border-sky-300/15 bg-sky-400/6 px-4 py-3 text-xs leading-relaxed text-mist-200">
              {outcome.note}
            </p>
          ) : null}

          {results.length > 0 ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {results.map((result, index) => (
                <PlaceCard key={result.destination.id} data={data} destination={result.destination} onOpen={setOpenDestination} highlight={index === 0} />
              ))}
            </div>
          ) : (
            <div className="mt-6">
              <EmptyState
                icon={<SearchX className="h-5 w-5" aria-hidden />}
                title={`No place matches “${submitted}”`}
                message="Check the spelling, try a simpler word, or ask the Campus Companion. If this place exists but isn't listed, an administrator can add it in the Admin console."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {quickRetry.map((term) => (
                      <button key={term} type="button" onClick={() => runSearch(term)} className="chip">
                        {term}
                      </button>
                    ))}
                  </div>
                }
              />
              <div className="mt-4 flex justify-center">
                <Link href="/companion" className="btn-secondary">
                  <Sparkles className="h-4 w-4" aria-hidden /> Ask the Campus Companion instead
                </Link>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* BROWSE MODE */
        <div className="mt-8 space-y-12">
          {mounted && savedDestinations.length > 0 ? (
            <section aria-labelledby="saved-heading">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                  <Bookmark className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 id="saved-heading" className="font-display text-xl font-semibold text-white">
                    Saved places
                  </h2>
                  <p className="text-xs text-mist-400">Your bookmarked spots, kept on this device.</p>
                </div>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {savedDestinations.map((destination) => (
                  <PlaceCard key={destination.id} data={data} destination={destination} onOpen={setOpenDestination} />
                ))}
              </div>
            </section>
          ) : null}

          {mounted && recentDestinations.length > 0 ? (
            <section aria-labelledby="recent-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/4 text-mist-200">
                    <History className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <h2 id="recent-heading" className="font-display text-xl font-semibold text-white">
                      Recently viewed
                    </h2>
                    <p className="text-xs text-mist-400">Pick up where you left off.</p>
                  </div>
                </div>
                <button type="button" onClick={clearRecent} className="btn-ghost text-xs">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear history
                </button>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {recentDestinations.slice(0, 4).map((destination) => (
                  <PlaceCard key={destination.id} data={data} destination={destination} onOpen={setOpenDestination} />
                ))}
              </div>
            </section>
          ) : null}

          <section aria-labelledby="all-heading">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="all-heading" className="font-display text-xl font-semibold text-white sm:text-2xl">
                  {category === "all" ? "Browse all places" : categoriesWithCounts.find((c) => c.id === category)?.name}
                </h2>
                <p className="mt-1 text-xs text-mist-400">
                  {mappedBrowse.length} mapped on the campus walkway graph
                  {unmappedBrowse.length > 0 ? ` · ${unmappedBrowse.length} listed but not mapped yet` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-mist-400">
                <Clock className="h-3.5 w-3.5" aria-hidden /> Recently viewed places appear here automatically
              </div>
            </div>

            {mappedBrowse.length > 0 ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {mappedBrowse.map((destination) => (
                  <PlaceCard key={destination.id} data={data} destination={destination} onOpen={setOpenDestination} />
                ))}
              </div>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="No mapped places in this category yet"
                  message="Places in this category exist in the directory, but their locations still need to be verified. Scroll down to see them."
                />
              </div>
            )}

            {unmappedBrowse.length > 0 ? (
              <div className="mt-10">
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-4">
                  <ShieldQuestion className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-200" aria-hidden />
                  <div>
                    <h3 className="font-display text-sm font-semibold text-amber-50">Listed, but not mapped yet</h3>
                    <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                      These places were requested or referenced, but no verified location exists in public sources or the
                      supplied photographs. CAMPUSLY will not invent coordinates, room numbers or routes for them. Open a
                      card to see what is known, or add a confirmed location in the{" "}
                      <Link href="/admin" className="font-semibold underline underline-offset-2">
                        Admin console
                      </Link>
                      .
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {unmappedBrowse.map((destination) => (
                    <PlaceCard key={destination.id} data={data} destination={destination} onOpen={setOpenDestination} />
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      )}

      <PlaceDetail
        data={data}
        destination={openDestination}
        open={Boolean(openDestination)}
        onClose={() => setOpenDestination(null)}
        onNavigate={(destination) => router.push(`/navigate?to=${destination.id}`)}
      />
    </div>
  );
}

export default function DirectoryPage() {
  return (
    <Suspense fallback={<div className="container-page py-10"><LoadingPanel label="Loading the campus directory…" /></div>}>
      <DirectoryContent />
    </Suspense>
  );
}
