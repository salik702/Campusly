"use client";

import {
  Bookmark,
  BookmarkCheck,
  Compass,
  ExternalLink,
  Info,
  MapPin,
  Navigation,
  Share2,
  ShieldQuestion,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Photo, StatusBadge } from "@/components/ui/Primitives";
import { CATEGORY_FALLBACK_ICON, CATEGORY_ICONS, STATUS_META } from "@/lib/categories";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";
import type { CampusData, Destination } from "@/lib/types";

export function photosForDestination(data: CampusData, destination: Destination) {
  const ids = new Set(destination.photoIds);
  return data.photos.filter((photo) => ids.has(photo.id) || photo.destinationId === destination.id);
}

export function PlaceDetail({
  data,
  destination,
  open,
  onClose,
  onNavigate,
}: {
  data: CampusData;
  destination: Destination | null;
  open: boolean;
  onClose: () => void;
  onNavigate?: (destination: Destination) => void;
}) {
  const mounted = useHasMounted();
  const saved = useAppStore((s) => s.saved);
  const toggleSaved = useAppStore((s) => s.toggleSaved);
  const addRecent = useAppStore((s) => s.addRecent);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const photos = useMemo(() => (destination ? photosForDestination(data, destination) : []), [data, destination]);
  const building = destination?.buildingId ? data.buildings.find((b) => b.id === destination.buildingId) : null;
  const category = destination ? data.categories.find((c) => c.id === destination.category) : null;
  const node = destination?.nodeId ? data.nodes.find((n) => n.id === destination.nodeId) : null;
  const isSaved = mounted && destination ? saved.includes(destination.id) : false;
  const isMapped = Boolean(destination?.nodeId);

  useEffect(() => {
    if (open && destination) {
      addRecent(destination.id);
    }
  }, [open, destination, addRecent]);

  if (!destination) return null;
  const Icon = CATEGORY_ICONS[category?.icon ?? "pin"] ?? CATEGORY_FALLBACK_ICON;
  const activePhoto = photos.find((p) => p.id === activePhotoId) ?? photos[0] ?? null;

  const share = async () => {
    const url = `${window.location.origin}/navigate?to=${destination.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${destination.name} · CAMPUSLY`, text: `Find ${destination.name} on CAMPUSLY.`, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // User dismissed the share sheet or clipboard is blocked — no-op.
    }
  };

  const statusMeta = STATUS_META[destination.status];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={destination.name}
      size="lg"
      footer={
        <>
          <button type="button" onClick={share} className="btn-ghost mr-auto">
            <Share2 className="h-4 w-4" aria-hidden /> {copied ? "Link copied" : "Share"}
          </button>
          <button
            type="button"
            onClick={() => toggleSaved(destination.id)}
            className={isSaved ? "btn-secondary" : "btn-secondary"}
            aria-pressed={isSaved}
          >
            {isSaved ? <BookmarkCheck className="h-4 w-4 text-sky-300" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
            {isSaved ? "Saved" : "Save place"}
          </button>
          {onNavigate ? (
            <button
              type="button"
              className="btn-primary"
              disabled={!isMapped}
              title={isMapped ? undefined : "This place has no verified map location yet."}
              onClick={() => onNavigate(destination)}
            >
              <Navigation className="h-4 w-4" aria-hidden /> Show route
            </button>
          ) : (
            <Link
              href={isMapped ? `/navigate?to=${destination.id}` : `/directory?q=${encodeURIComponent(destination.name)}`}
              className={isMapped ? "btn-primary" : "btn-secondary"}
              onClick={onClose}
              aria-disabled={!isMapped}
            >
              <Navigation className="h-4 w-4" aria-hidden /> {isMapped ? "Show route" : "Why no route?"}
            </Link>
          )}
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Gallery */}
        <div>
          <div className="relative overflow-hidden rounded-2xl border border-white/10">
            {activePhoto ? (
              <Photo photo={activePhoto} className="aspect-[4/3] w-full" sizes="(max-width: 1024px) 100vw, 460px" priority />
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.12),transparent_70%)] text-center">
                <Icon className="h-9 w-9 text-sky-300/70" aria-hidden />
                <p className="text-sm font-medium text-mist-200">No photograph available yet</p>
                <p className="max-w-[220px] text-xs text-mist-400">Ask an administrator to attach a real photo of this place.</p>
              </div>
            )}
            {activePhoto ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/90 to-transparent px-4 pt-10 pb-3">
                <p className="text-sm font-semibold text-white">{activePhoto.title}</p>
                <p className="text-xs text-mist-300">{activePhoto.caption}</p>
              </div>
            ) : null}
          </div>
          {photos.length > 1 ? (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setActivePhotoId(photo.id)}
                  className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    activePhoto?.id === photo.id ? "border-sky-300" : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                  aria-label={`View photo: ${photo.title}`}
                  aria-pressed={activePhoto?.id === photo.id}
                >
                  <Photo photo={photo} className="h-full w-full" sizes="80px" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Details */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={destination.status} />
            <span className="badge border-white/10 bg-white/4 text-mist-200">
              <Icon className="h-3 w-3" style={category ? { color: category.color } : undefined} aria-hidden />
              {category?.name ?? destination.category}
            </span>
            {isMapped ? (
              <span className="badge border-sky-300/25 bg-sky-400/10 text-sky-200">
                <MapPin className="h-3 w-3" aria-hidden /> On campus map
              </span>
            ) : (
              <span className="badge border-slate-400/25 bg-slate-400/10 text-slate-300">
                <ShieldQuestion className="h-3 w-3" aria-hidden /> Location not verified
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-mist-200">{destination.description}</p>

          <div className={`flex gap-2.5 rounded-2xl border p-3.5 text-xs leading-relaxed ${statusMeta.badgeClass}`}>
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">{statusMeta.label}</p>
              <p className="mt-0.5 opacity-90">{statusMeta.description}</p>
            </div>
          </div>

          {destination.verifiedFacts.length > 0 ? (
            <div>
              <p className="label">What we know</p>
              <ul className="space-y-1.5">
                {destination.verifiedFacts.map((fact) => (
                  <li key={fact} className="flex gap-2 text-sm text-mist-200">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-300" aria-hidden />
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <dt className="text-[11px] font-semibold tracking-wider text-mist-400 uppercase">Building</dt>
              <dd className="mt-1 font-medium text-mist-100">{building?.name ?? "Open / outdoor area"}</dd>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <dt className="text-[11px] font-semibold tracking-wider text-mist-400 uppercase">Room / floor</dt>
              <dd className="mt-1 font-medium text-mist-100">
                {destination.roomNumber || destination.floor
                  ? [destination.roomNumber, destination.floor].filter(Boolean).join(" · ")
                  : "Not verified"}
              </dd>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <dt className="text-[11px] font-semibold tracking-wider text-mist-400 uppercase">Nearest map node</dt>
              <dd className="mt-1 font-medium text-mist-100">{node?.name ?? "Not mapped"}</dd>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <dt className="text-[11px] font-semibold tracking-wider text-mist-400 uppercase">Entrance step-free</dt>
              <dd className="mt-1 font-medium text-mist-100">{node ? (node.accessible ? "Marked accessible" : "Not accessible") : "Unknown"}</dd>
            </div>
          </dl>

          {building && building.facilities.length > 0 ? (
            <div>
              <p className="label">Facilities in {building.shortName}</p>
              <div className="flex flex-wrap gap-1.5">
                {building.facilities.map((facility) => (
                  <span key={facility} className="rounded-lg border border-white/8 bg-white/4 px-2.5 py-1 text-xs text-mist-200">
                    {facility}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {destination.notes ? (
            <p className="rounded-xl border border-white/8 bg-ink-950/50 p-3 text-xs leading-relaxed text-mist-300">
              <span className="font-semibold text-mist-200">Data note: </span>
              {destination.notes}
            </p>
          ) : null}

          {destination.source ? (
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-mist-400">
              <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold text-mist-300">Source: </span>
                {destination.source}
              </span>
            </p>
          ) : null}

          {!isMapped ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/25 bg-amber-300/8 p-3.5 text-xs leading-relaxed text-amber-100">
              <Compass className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p>
                No verified location is mapped for this place, so CAMPUSLY will not draw a route or guess a room. Ask campus
                staff, or add the confirmed location in the{" "}
                <Link href="/admin" className="font-semibold underline underline-offset-2">
                  Admin console
                </Link>
                .
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
