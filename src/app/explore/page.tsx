"use client";

import {
  ArrowLeft,
  ArrowRight,
  Box,
  Compass,
  Info,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Navigation,
  RotateCw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import CampusMap2D from "@/components/map/CampusMap2D";
import CampusScene from "@/components/map/CampusScene";
import { PlaceDetail } from "@/components/place/PlaceDetail";
import { useCampus } from "@/components/providers/CampusProvider";
import { SmartSearch } from "@/components/search/SmartSearch";
import { ErrorPanel, LoadingPanel, Photo, StatusBadge } from "@/components/ui/Primitives";
import { STATUS_META } from "@/lib/categories";
import type { Building, Destination, LngLat } from "@/lib/types";

type ViewMode = "2d" | "top" | "isometric" | "navigation";

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data, loading, error, reload } = useCampus();
  const requestedView = searchParams.get("view");
  const initialView: ViewMode = requestedView === "2d" || requestedView === "top" || requestedView === "navigation" ? requestedView : "isometric";
  const initialBuilding = searchParams.get("building");
  const initialPlace = searchParams.get("place");
  const [viewMode, setViewMode] = useState<ViewMode>(initialView);
  const [expanded, setExpanded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(initialBuilding);
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | null>(initialPlace);
  const [detailDestinationId, setDetailDestinationId] = useState<string | null>(initialPlace);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  useEffect(() => {
    if (searchParams.has("view")) return;
    const remembered = sessionStorage.getItem("campusly-map-view");
    if (remembered === "2d" || remembered === "top" || remembered === "navigation" || remembered === "isometric") {
      // Restore a user preference from the browser session after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setViewMode(remembered);
    }
  }, [searchParams]);

  useEffect(() => {
    sessionStorage.setItem("campusly-map-view", viewMode);
  }, [viewMode]);

  const handleSceneUnsupported = useCallback(() => {
    setViewMode("2d");
    setFallbackNotice("The 3D view is not available on this device, so CAMPUSLY switched to the 2D campus map.");
  }, []);

  const selectedBuilding: Building | null = useMemo(
    () => (data && selectedBuildingId ? data.buildings.find((b) => b.id === selectedBuildingId) ?? null : null),
    [data, selectedBuildingId],
  );

  const detailDestination: Destination | null = useMemo(
    () => (data && detailDestinationId ? data.destinations.find((d) => d.id === detailDestinationId) ?? null : null),
    [data, detailDestinationId],
  );

  const buildingDestinations = useMemo(
    () => (data && selectedBuilding ? data.destinations.filter((d) => d.buildingId === selectedBuilding.id) : []),
    [data, selectedBuilding],
  );

  const buildingPhotos = useMemo(() => {
    if (!data || !selectedBuilding) return [];
    return data.photos.filter((p) => selectedBuilding.photoIds.includes(p.id) || p.buildingId === selectedBuilding.id);
  }, [data, selectedBuilding]);

  const selectedDestinationPoint: LngLat | null = useMemo(() => {
    if (!data || !selectedDestinationId) return null;
    const destination = data.destinations.find((d) => d.id === selectedDestinationId);
    if (!destination) return null;
    return destination.coordinates ?? data.nodes.find((n) => n.id === destination.nodeId)?.coordinates ?? null;
  }, [data, selectedDestinationId]);

  const buildingCategories = useMemo(() => {
    if (!data) return [];
    const ids = new Set(data.buildings.map((b) => b.category));
    return data.categories.filter((c) => ids.has(c.id as never));
  }, [data]);

  const filteredBuildings = useMemo(() => {
    if (!data) return [];
    return categoryFilter === "all" ? data.buildings : data.buildings.filter((b) => b.category === categoryFilter);
  }, [data, categoryFilter]);

  const selectBuilding = (id: string | null) => {
    setSelectedBuildingId(id);
    if (id) setSelectedDestinationId(null);
  };

  const openDestination = (destination: Destination) => {
    setDetailDestinationId(destination.id);
    setSelectedDestinationId(destination.id);
    if (destination.buildingId) setSelectedBuildingId(destination.buildingId);
  };

  if (loading && !data) {
    return (
      <div className="container-page py-10">
        <LoadingPanel label="Loading the campus model…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container-page py-10">
        <ErrorPanel
          title="Campus data could not be loaded"
          message={error ?? "The campus dataset is unavailable."}
          onRetry={() => void reload()}
        />
      </div>
    );
  }

  const outdoorPlaces = data.destinations.filter((d) => d.nodeId && !d.buildingId);

  return (
    <div className="container-page py-7 sm:py-9">
      {/* Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow">
            <Layers className="h-3.5 w-3.5" aria-hidden /> 3D campus explorer
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-white sm:text-4xl">Explore the Cantt Campus</h1>
          <p className="muted mt-2 max-w-2xl">
            Drag to orbit, scroll to zoom, and select any building to see its photos and places. Everything is labelled
            with its evidence level — estimated and demo shapes are not survey data.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-[360px]">
          <SmartSearch
            data={data}
            value={query}
            onChange={setQuery}
            onSubmit={(value) => router.push(`/directory?q=${encodeURIComponent(value)}`)}
            placeholder="Search places or ask naturally…"
            size="md"
            showPopular={false}
          />
        </div>
      </div>

      {fallbackNotice ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-300/25 bg-amber-300/8 px-4 py-3 text-sm text-amber-100" role="status">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="flex-1">{fallbackNotice}</p>
          <button type="button" onClick={() => setFallbackNotice(null)} className="text-xs font-semibold underline underline-offset-2">
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Map area */}
        <section className={`panel relative overflow-hidden ${expanded ? "fixed inset-2 z-[100] flex flex-col rounded-2xl shadow-2xl sm:inset-4" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border border-white/10 bg-ink-950/60 p-1" role="tablist" aria-label="Map view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "isometric"}
                  onClick={() => setViewMode("isometric")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewMode === "isometric" ? "bg-sky-400/20 text-white shadow-sm" : "text-mist-300 hover:text-white"
                  }`}
                >
                  <Box className="h-3.5 w-3.5" aria-hidden /> Iso
                </button>
                <button type="button" role="tab" aria-selected={viewMode === "top"} onClick={() => setViewMode("top")} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${viewMode === "top" ? "bg-sky-400/20 text-white shadow-sm" : "text-mist-300 hover:text-white"}`}>
                  <Layers className="h-3.5 w-3.5" aria-hidden /> Top
                </button>
                <button type="button" role="tab" aria-selected={viewMode === "navigation"} onClick={() => setViewMode("navigation")} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${viewMode === "navigation" ? "bg-sky-400/20 text-white shadow-sm" : "text-mist-300 hover:text-white"}`}>
                  <Compass className="h-3.5 w-3.5" aria-hidden /> Walk
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "2d"}
                  onClick={() => setViewMode("2d")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewMode === "2d" ? "bg-sky-400/20 text-white shadow-sm" : "text-mist-300 hover:text-white"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" aria-hidden /> 2D map
                </button>
              </div>
              <span className="hidden items-center gap-1.5 text-[11px] text-mist-400 sm:inline-flex">
                <Info className="h-3.5 w-3.5" aria-hidden />
                {viewMode === "2d" ? "Scroll to zoom · tap pins and buildings" : "Drag to orbit · pinch or scroll to zoom"}
              </span>
            </div>
            {viewMode !== "2d" ? (
              <button
                type="button"
                onClick={() => setAutoRotate((value) => !value)}
                className={`chip ${autoRotate ? "chip-active" : ""}`}
                aria-pressed={autoRotate}
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden /> Auto-rotate {autoRotate ? "on" : "off"}
              </button>
            ) : null}
          </div>

          <div className={`relative w-full ${expanded ? "min-h-0 flex-1" : "h-[440px] sm:h-[540px] lg:h-[620px]"}`}>
            {viewMode !== "2d" ? (
              <>
                <CampusScene
                  data={data}
                  selectedBuildingId={selectedBuildingId}
                  selectedDestinationId={selectedDestinationId}
                  onSelectBuilding={(id) => selectBuilding(id)}
                  onSelectDestination={(id) => {
                    if (id) {
                      const destination = data.destinations.find((d) => d.id === id);
                      if (destination) openDestination(destination);
                    } else {
                      setSelectedDestinationId(null);
                    }
                  }}
                  autoRotate={autoRotate}
                  cameraView={viewMode}
                  onUnsupported={handleSceneUnsupported}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 bg-gradient-to-t from-ink-950/90 via-ink-950/30 to-transparent p-4">
                  <div className="flex flex-wrap gap-2">
                    {(["verified", "estimated", "demonstration"] as const).map((status) => (
                      <span key={status} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-ink-950/70 px-2.5 py-1 text-[10px] font-semibold text-mist-200 backdrop-blur">
                        <span className={`h-1.5 w-1.5 rounded-full ${STATUS_META[status].dotClass}`} aria-hidden />
                        {STATUS_META[status].label}
                      </span>
                    ))}
                  </div>
                  <span className="rounded-full border border-white/10 bg-ink-950/70 px-2.5 py-1 text-[10px] font-medium text-mist-300 backdrop-blur">
                    Schematic model · not to survey scale
                  </span>
                </div>
              </>
            ) : (
              <CampusMap2D
                data={data}
                className="h-full w-full"
                selectedBuildingId={selectedBuildingId}
                selectedDestinationId={selectedDestinationId}
                onSelectBuilding={(id) => selectBuilding(id)}
                onSelectDestination={(id) => {
                  const destination = data.destinations.find((d) => d.id === id);
                  if (destination) openDestination(destination);
                }}
                destinationPoint={selectedDestinationPoint}
                showGraph
                showBuildings
                showDestinations
                focusPoint={selectedDestinationPoint}
              />
            )}
          </div>
          <button type="button" onClick={() => setExpanded((value) => !value)} className="absolute top-[58px] right-3 z-10 inline-flex h-9 items-center gap-2 rounded-xl border border-white/12 bg-ink-950/80 px-3 text-xs font-semibold text-mist-100 shadow-lg backdrop-blur hover:bg-ink-850" aria-label={expanded ? "Exit full-screen map" : "Expand map"}>
            {expanded ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
            <span className="hidden sm:inline">{expanded ? "Exit full screen" : "Full screen"}</span>
          </button>
        </section>

        {/* Side panel */}
        <aside className="flex flex-col gap-4">
          {selectedBuilding ? (
            <div className="panel animate-rise overflow-hidden">
              <div className="relative">
                {buildingPhotos[0] ? (
                  <Photo photo={buildingPhotos[0]} className="h-44 w-full" sizes="360px" />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.16),transparent_70%)]">
                    <Compass className="h-8 w-8 text-sky-300/60" aria-hidden />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-ink-950/95 via-ink-950/20 to-transparent" />
                <button
                  type="button"
                  onClick={() => selectBuilding(null)}
                  className="absolute top-3 left-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/75 px-3 py-1.5 text-[11px] font-semibold text-mist-100 backdrop-blur transition hover:border-sky-300/40 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All buildings
                </button>
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedBuilding.status} />
                    <span className="badge border-white/12 bg-ink-950/60 text-mist-200">{selectedBuilding.floors} floor{selectedBuilding.floors > 1 ? "s" : ""}</span>
                  </div>
                  <h2 className="font-display mt-2 text-2xl font-semibold text-white">{selectedBuilding.name}</h2>
                </div>
              </div>
              <div className="space-y-4 p-5">
                <p className="muted text-sm">{selectedBuilding.description}</p>

                {buildingPhotos.length > 1 ? (
                  <div className="grid grid-cols-4 gap-2">
                    {buildingPhotos.slice(0, 4).map((photo) => (
                      <div key={photo.id} className="overflow-hidden rounded-xl border border-white/8">
                        <Photo photo={photo} className="aspect-square w-full" sizes="90px" />
                      </div>
                    ))}
                  </div>
                ) : null}

                {selectedBuilding.facilities.length > 0 ? (
                  <div>
                    <p className="label">Inside & around</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedBuilding.facilities.map((facility) => (
                        <span key={facility} className="rounded-lg border border-white/8 bg-white/4 px-2.5 py-1 text-xs text-mist-200">
                          {facility}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {buildingDestinations.length > 0 ? (
                  <div>
                    <p className="label">Places in this building</p>
                    <div className="space-y-2">
                      {buildingDestinations.map((destination) => (
                        <div key={destination.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => openDestination(destination)}
                            className="min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <span className="block truncate text-sm font-semibold text-mist-100 hover:text-white">{destination.name}</span>
                            <span className="mt-0.5 block text-[11px] text-mist-400">
                              {STATUS_META[destination.status].label} · {destination.photoIds.length} photo{destination.photoIds.length === 1 ? "" : "s"}
                            </span>
                          </button>
                          {destination.nodeId ? (
                            <Link
                              href={`/navigate?to=${destination.id}`}
                              className="btn-secondary shrink-0 px-2.5 py-1.5 text-[11px]"
                              aria-label={`Navigate to ${destination.name}`}
                            >
                              <Navigation className="h-3 w-3" aria-hidden /> Route
                            </Link>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="rounded-xl border border-white/8 bg-ink-950/50 p-3 text-[11px] leading-relaxed text-mist-400">
                  <span className="font-semibold text-mist-200">Source: </span>
                  {selectedBuilding.source || "No source recorded."}
                  {selectedBuilding.notes ? (
                    <>
                      <br />
                      <span className="font-semibold text-mist-200">Note: </span>
                      {selectedBuilding.notes}
                    </>
                  ) : null}
                </div>

                {buildingDestinations.some((d) => d.nodeId) ? (
                  <Link href={`/navigate?to=${(buildingDestinations.find((d) => d.nodeId) as Destination).id}`} className="btn-primary w-full">
                    <Navigation className="h-4 w-4" aria-hidden /> Show route to {selectedBuilding.shortName}
                  </Link>
                ) : (
                  <p className="rounded-xl border border-amber-300/20 bg-amber-300/8 p-3 text-xs text-amber-100">
                    This building is a demonstration placeholder with no verified entrance yet, so no route is drawn.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="panel p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-white">Pick a building</h2>
                  <p className="text-xs text-mist-400">Tap a shape in the model or choose below.</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setCategoryFilter("all")} className={`chip ${categoryFilter === "all" ? "chip-active" : ""}`}>
                  All
                </button>
                {buildingCategories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setCategoryFilter(category.id)}
                    className={`chip ${categoryFilter === category.id ? "chip-active" : ""}`}
                  >
                    {category.name.replace(" Buildings", "").replace(" & Dining", "").replace(" & Recreation", "")}
                  </button>
                ))}
              </div>

              <ul className="mt-4 space-y-2">
                {filteredBuildings.map((building) => {
                  const meta = STATUS_META[building.status];
                  return (
                    <li key={building.id}>
                      <button
                        type="button"
                        onClick={() => selectBuilding(building.id)}
                        className="group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5 text-left transition hover:border-sky-300/30 hover:bg-sky-400/8"
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-mist-100 group-hover:text-white">{building.name}</span>
                          <span className="mt-0.5 block text-[11px] text-mist-400">
                            {meta.label} · {building.floors} floor{building.floors > 1 ? "s" : ""} · {building.photoIds.length} photo{building.photoIds.length === 1 ? "" : "s"}
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-mist-500 transition group-hover:translate-x-0.5 group-hover:text-sky-300" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-5">
                <p className="label">Outdoor places & entrances</p>
                <div className="flex flex-wrap gap-1.5">
                  {outdoorPlaces.map((destination) => (
                    <button key={destination.id} type="button" onClick={() => openDestination(destination)} className="chip">
                      {destination.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="card p-4 text-xs leading-relaxed text-mist-300">
            <p className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
              <span>
                <span className="font-semibold text-mist-100">About this model: </span>
                The boundary and main gate are public map data. Building shapes, heights and walkways are schematic
                placeholders marked <span className="text-amber-200">estimated</span> or{" "}
                <span className="text-fuchsia-200">demo</span> until verified in Admin.
              </span>
            </p>
          </div>
        </aside>
      </div>

      <PlaceDetail
        data={data}
        destination={detailDestination}
        open={Boolean(detailDestination)}
        onClose={() => {
          setDetailDestinationId(null);
          setSelectedDestinationId(null);
        }}
        onNavigate={(destination) => router.push(`/navigate?to=${destination.id}`)}
      />
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="container-page py-10"><LoadingPanel label="Loading the campus model…" /></div>}>
      <ExploreContent />
    </Suspense>
  );
}
