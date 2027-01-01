"use client";

import { Bookmark, BookmarkCheck, MapPinOff, Navigation } from "lucide-react";
import Link from "next/link";
import { CategoryIconBubble, Photo, StatusBadge } from "@/components/ui/Primitives";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";
import type { CampusData, Destination } from "@/lib/types";

export function PlaceCard({
  data,
  destination,
  onOpen,
  highlight = false,
}: {
  data: CampusData;
  destination: Destination;
  onOpen: (destination: Destination) => void;
  highlight?: boolean;
}) {
  const mounted = useHasMounted();
  const saved = useAppStore((s) => s.saved);
  const toggleSaved = useAppStore((s) => s.toggleSaved);
  const category = data.categories.find((c) => c.id === destination.category);
  const building = destination.buildingId ? data.buildings.find((b) => b.id === destination.buildingId) : null;
  const photo =
    data.photos.find((p) => p.destinationId === destination.id) ??
    data.photos.find((p) => destination.photoIds.includes(p.id)) ??
    null;
  const isSaved = mounted && saved.includes(destination.id);
  const mapped = Boolean(destination.nodeId);

  return (
    <article
      className={`card card-hover group relative flex flex-col overflow-hidden ${
        highlight ? "border-sky-300/50 bg-sky-400/[0.06]" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(destination)}
        className="relative block w-full cursor-pointer text-left"
        aria-label={`View details for ${destination.name}`}
      >
        {photo ? (
          <Photo photo={photo} className="h-40 w-full sm:h-44" imgClassName="transition duration-500 group-hover:scale-[1.04]" />
        ) : (
          <div className="flex h-40 w-full items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.14),transparent_70%)] sm:h-44">
            <CategoryIconBubble icon={category?.icon ?? "pin"} color={category?.color} size="lg" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-950/90 to-transparent" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <StatusBadge status={destination.status} />
        </div>
      </button>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <CategoryIconBubble icon={category?.icon ?? "pin"} color={category?.color} />
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => onOpen(destination)} className="block w-full cursor-pointer text-left">
              <h3 className="font-display truncate text-[15px] font-semibold text-white transition group-hover:text-sky-100">
                {destination.name}
              </h3>
            </button>
            <p className="mt-0.5 truncate text-xs text-mist-400">
              {category?.name ?? destination.category}
              {building ? ` · ${building.shortName}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleSaved(destination.id)}
            aria-label={isSaved ? `Remove ${destination.name} from saved places` : `Save ${destination.name}`}
            aria-pressed={isSaved}
            className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg border transition ${
              isSaved
                ? "border-sky-300/40 bg-sky-400/15 text-sky-200"
                : "border-white/10 text-mist-400 hover:border-sky-300/30 hover:text-white"
            }`}
          >
            {isSaved ? <BookmarkCheck className="h-4 w-4" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
          </button>
        </div>

        <p className="line-clamp-2 text-xs leading-relaxed text-mist-300">{destination.description}</p>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          {mapped ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-200/90">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300" aria-hidden /> Route available
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-mist-400">
              <MapPinOff className="h-3 w-3" aria-hidden /> Not mapped yet
            </span>
          )}
          {mapped ? (
            <Link
              href={`/navigate?to=${destination.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300/20 bg-sky-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-100 transition hover:border-sky-300/50 hover:bg-sky-400/20"
            >
              <Navigation className="h-3 w-3" aria-hidden /> Route
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => onOpen(destination)}
              className="text-[11px] font-semibold text-mist-300 underline-offset-2 hover:text-white hover:underline"
            >
              Why not mapped?
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
