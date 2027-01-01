"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Crosshair,
  Flag,
  Footprints,
  Info,
  LocateFixed,
  MapPin,
  Navigation,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Ruler,
  Search,
  Square,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CampusMap2D from "@/components/map/CampusMap2D";
import CampusScene from "@/components/map/CampusScene";
import { PlaceDetail } from "@/components/place/PlaceDetail";
import { useCampus } from "@/components/providers/CampusProvider";
import { ErrorPanel, LoadingPanel, Photo, StatusBadge } from "@/components/ui/Primitives";
import { bearingDegrees, formatDistance, formatMinutes, haversineMeters, pointAlongPolyline, polylineLength } from "@/lib/geo";
import { DEFAULT_WALKING_SPEED_MPS, formatWalkingSpeed, updateMovementMetrics, type MovementFix, type MovementMetrics } from "@/lib/movement";
import { computeRoute, evaluateProgress, type RouteResult, type RouteStepKind } from "@/lib/routing";
import { searchDestinations } from "@/lib/search";
import { useAppStore } from "@/lib/store";
import type { CampusData, Destination, LngLat, RoutePreference } from "@/lib/types";

type Phase = "setup" | "active" | "arrived";
type StartMode = "gps" | "manual";
type GpsStatus = "idle" | "requesting" | "ready" | "error" | "unsupported";

interface LivePosition {
  point: LngLat;
  accuracy: number | null;
  source: "gps" | "demo";
}

const GPS_OUT_OF_RANGE_METERS = 600;

function mapGpsError(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Location permission was denied. Allow location access for this site in your browser settings, or pick a starting point manually.";
    case error.POSITION_UNAVAILABLE:
      return "Your location is unavailable right now. Check that location services are on and try again, or pick a manual starting point.";
    case error.TIMEOUT:
      return "Getting your location took too long. Move outdoors or near a window and retry, or pick a manual starting point.";
    default:
      return "Could not read your location. Please pick a manual starting point.";
  }
}

function accuracyLabel(accuracy: number | null): { label: string; tone: string } {
  if (accuracy === null) return { label: "Accuracy unknown", tone: "text-mist-300" };
  if (accuracy <= 15) return { label: "Excellent accuracy", tone: "text-emerald-300" };
  if (accuracy <= 35) return { label: "Good accuracy", tone: "text-sky-300" };
  if (accuracy <= 70) return { label: "Fair accuracy", tone: "text-amber-300" };
  return { label: "Low accuracy — move outdoors if you can", tone: "text-rose-300" };
}

function StepIcon({ kind, className = "h-4.5 w-4.5" }: { kind: RouteStepKind; className?: string }) {
  switch (kind) {
    case "depart":
      return <CircleDot className={className} aria-hidden />;
    case "steps":
      return <Footprints className={className} aria-hidden />;
    case "ramp":
      return <Accessibility className={className} aria-hidden />;
    case "landmark":
      return <Camera className={className} aria-hidden />;
    case "arrive":
      return <Flag className={className} aria-hidden />;
    default:
      return <Navigation className={className} aria-hidden />;
  }
}

function NavigationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data, loading, error, reload } = useCampus();
  const addRecent = useAppStore((s) => s.addRecent);

  const [phase, setPhase] = useState<Phase>("setup");
  const [destinationId, setDestinationId] = useState<string | null>(searchParams.get("to"));
  const [preference, setPreference] = useState<RoutePreference>(searchParams.get("pref") === "accessible" ? "accessible" : "shortest");
  const [startMode, setStartMode] = useState<StartMode>("gps");
  const [manualStartNodeId, setManualStartNodeId] = useState<string>(searchParams.get("from") ?? "gate");

  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("idle");
  const [gpsPosition, setGpsPosition] = useState<LngLat | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const [route, setRoute] = useState<RouteResult | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const [manualStepIndex, setManualStepIndex] = useState(0);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [livePosition, setLivePosition] = useState<LivePosition | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [demoRunning, setDemoRunning] = useState(false);
  const [activeMapMode, setActiveMapMode] = useState<"2d" | "3d">("2d");
  const [gpsHeading, setGpsHeading] = useState(0);
  const [movement, setMovement] = useState<MovementMetrics>({ distanceMeters: 0, currentSpeedMps: null, averageSpeedMps: null, reliableSamples: 0, elapsedSeconds: 0 });
  const [recalcNotice, setRecalcNotice] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

  const demoTickRef = useRef(0);
  const lastRecalcAtRef = useRef(0);
  const gpsRequestIdRef = useRef(0);
  const previousMovementFixRef = useRef<MovementFix | null>(null);
  const movementRef = useRef<MovementMetrics>({ distanceMeters: 0, currentSpeedMps: null, averageSpeedMps: null, reliableSamples: 0, elapsedSeconds: 0 });

  const graph = useMemo(() => ({ nodes: data?.nodes ?? [], edges: data?.edges ?? [] }), [data]);
  const destination: Destination | null = useMemo(
    () => (data && destinationId ? data.destinations.find((d) => d.id === destinationId) ?? null : null),
    [data, destinationId],
  );

  // ---- GPS in setup ------------------------------------------------------
  const requestGps = useCallback(() => {
    const requestId = gpsRequestIdRef.current + 1;
    gpsRequestIdRef.current = requestId;
    setGpsError(null);
    setGpsNotice(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unsupported");
      setGpsError("This browser does not support geolocation. Pick a starting point manually below.");
      return;
    }
    if (!window.isSecureContext) {
      setGpsStatus("unsupported");
      setGpsError("GPS only works over HTTPS or on localhost. Open the app securely or pick a manual starting point.");
      return;
    }
    setGpsStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (gpsRequestIdRef.current !== requestId) return;
        const point: LngLat = [position.coords.longitude, position.coords.latitude];
        setGpsPosition(point);
        setGpsAccuracy(position.coords.accuracy ?? null);
        setGpsStatus("ready");
      },
      (geoError) => {
        if (gpsRequestIdRef.current !== requestId) return;
        setGpsStatus("error");
        setGpsError(mapGpsError(geoError));
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 5_000 },
    );
  }, []);

  // Automatic GPS detection when the screen opens.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- automatic geolocation request on mount
    requestGps();
    return () => {
      gpsRequestIdRef.current += 1;
    };
  }, [requestGps]);

  const gpsDistanceToCampus = useMemo(() => {
    if (!data || !gpsPosition) return null;
    return haversineMeters(gpsPosition, data.meta.coordinates);
  }, [data, gpsPosition]);

  const gpsTooFar = gpsDistanceToCampus !== null && gpsDistanceToCampus > GPS_OUT_OF_RANGE_METERS;

  // If GPS is clearly outside Lahore Cantt, suggest manual start instead.
  useEffect(() => {
    if (!gpsTooFar || gpsDistanceToCampus === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to an out-of-range GPS fix
    setGpsNotice(
      `You appear to be about ${formatDistance(gpsDistanceToCampus)} from the Cantt Campus, so GPS start is disabled. Pick a starting point manually below.`,
    );
    setStartMode("manual");
  }, [gpsTooFar, gpsDistanceToCampus]);

  // ---- Live GPS watch while navigating -----------------------------------
  useEffect(() => {
    if (phase !== "active" || startMode !== "gps" || demoRunning) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const fix: MovementFix = {
          point: [position.coords.longitude, position.coords.latitude],
          timestamp: position.timestamp,
          accuracy: position.coords.accuracy ?? null,
        };
        const previousFix = previousMovementFixRef.current;
        const result = updateMovementMetrics(previousFix, fix, movementRef.current);
        if (result.accepted) {
          movementRef.current = result.metrics;
          setMovement(result.metrics);
          if (previousFix) setGpsHeading(bearingDegrees(previousFix.point, fix.point));
        }
        if (fix.accuracy !== null && fix.accuracy <= 40) previousMovementFixRef.current = fix;
        setLivePosition({
          point: fix.point,
          accuracy: fix.accuracy,
          source: "gps",
        });
        setWatchError(null);
      },
      (geoError) => setWatchError(mapGpsError(geoError)),
      { enableHighAccuracy: true, maximumAge: 2_000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [phase, startMode, demoRunning]);

  // ---- Demo walk (accelerated, for testing without GPS) ------------------
  useEffect(() => {
    if (!demoRunning || phase !== "active" || !route) return;
    const total = polylineLength(route.coordinates);
    const timer = window.setInterval(() => {
      const next = Math.min(total, demoTickRef.current + 5.5);
      demoTickRef.current = next;
      const { point } = pointAlongPolyline(route.coordinates, next);
      setLivePosition({ point, accuracy: 8, source: "demo" });
      if (next >= total) setDemoRunning(false);
    }, 350);
    return () => window.clearInterval(timer);
  }, [demoRunning, phase, route]);

  // Reset demo progress whenever the route changes.
  useEffect(() => {
    demoTickRef.current = 0;
  }, [route]);

  // ---- Progress, deviation and arrival -----------------------------------
  const progress = useMemo(() => {
    if (!route || !livePosition) return null;
    return evaluateProgress(route, livePosition.point, {
      accuracy: livePosition.source === "demo" ? 8 : livePosition.accuracy ?? undefined,
    });
  }, [route, livePosition]);

  const recalcFrom = useCallback(
    (point: LngLat, reason: "auto" | "manual") => {
      if (!destination || !route) return;
      const outcome = computeRoute({ graph, landmarks: data?.landmarks ?? [], from: point, destination, preference: route.preference });
      if (outcome.ok) {
        setRoute(outcome.route);
        setRecalcNotice(
          reason === "auto"
            ? "You left the mapped walkway, so the route was recalculated from your current position."
            : "Route recalculated from your current position.",
        );
        setNavError(null);
      } else {
        setNavError(outcome.message);
      }
    },
    [data?.landmarks, destination, graph, route],
  );

  // Auto-recalculation after a deviation (with a cooldown so GPS jitter cannot spam requests).
  useEffect(() => {
    if (phase !== "active" || !progress || !progress.deviated || !livePosition || !route) return;
    const now = Date.now();
    if (now - lastRecalcAtRef.current < 6_000) return;
    lastRecalcAtRef.current = now;
    recalcFrom(livePosition.point, "auto");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when deviation state or position changes
  }, [progress?.deviated, livePosition, phase, route]);

  // Arrival detection.
  useEffect(() => {
    if (phase !== "active" || !progress?.arrived) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- transition to arrival screen
    setPhase("arrived");
    setDemoRunning(false);
    setRecalcNotice(null);
  }, [phase, progress?.arrived]);

  // ---- Actions -----------------------------------------------------------
  const selectDestination = (id: string) => {
    setDestinationId(id);
    setSetupError(null);
    setPickerQuery("");
    const params = new URLSearchParams(searchParams.toString());
    params.set("to", id);
    if (preference === "accessible") params.set("pref", "accessible");
    else params.delete("pref");
    router.replace(`/navigate?${params.toString()}`, { scroll: false });
  };

  const startNavigation = () => {
    if (!destination) return;
    if (!destination.nodeId) {
      setSetupError("This place has no verified location on the campus map, so a route cannot be drawn.");
      return;
    }
    let from: LngLat | { nodeId: string };
    if (startMode === "gps") {
      if (!gpsPosition) {
        setSetupError(
          gpsStatus === "requesting"
            ? "Still detecting your location. Wait a moment, retry GPS, or pick a manual starting point."
            : "Your location is not available yet. Retry GPS or pick a manual starting point.",
        );
        return;
      }
      if (gpsTooFar) {
        setSetupError("You are too far from the Cantt Campus for GPS navigation. Pick a manual starting point instead.");
        return;
      }
      from = gpsPosition;
    } else {
      from = { nodeId: manualStartNodeId };
    }
    const outcome = computeRoute({ graph, landmarks: data?.landmarks ?? [], from, destination, preference });
    if (!outcome.ok) {
      setSetupError(outcome.message);
      return;
    }
    setSetupError(null);
    setNavError(null);
    setRecalcNotice(null);
    setWatchError(null);
    setRoute(outcome.route);
    setPhase("active");
    setManualStepIndex(0);
    setStepsOpen(false);
    setLivePosition(null);
    previousMovementFixRef.current = null;
    movementRef.current = { distanceMeters: 0, currentSpeedMps: null, averageSpeedMps: null, reliableSamples: 0, elapsedSeconds: 0 };
    setMovement(movementRef.current);
    setDemoRunning(false);
    lastRecalcAtRef.current = 0;
    addRecent(destination.id);
  };

  const resetNavigation = () => {
    setPhase("setup");
    setRoute(null);
    setLivePosition(null);
    setDemoRunning(false);
    setWatchError(null);
    setRecalcNotice(null);
    setNavError(null);
    setManualStepIndex(0);
    setStepsOpen(false);
    demoTickRef.current = 0;
  };

  const switchPreference = (next: RoutePreference) => {
    setPreference(next);
    if (phase === "active" && destination && route) {
      const from: LngLat | { nodeId: string } = livePosition ? livePosition.point : startMode === "gps" && gpsPosition ? gpsPosition : { nodeId: manualStartNodeId };
      const outcome = computeRoute({ graph, landmarks: data?.landmarks ?? [], from, destination, preference: next });
      if (outcome.ok) {
        setRoute(outcome.route);
        setRecalcNotice(next === "accessible" ? "Switched to the step-free route." : "Switched to the shortest route.");
      } else {
        setNavError(outcome.message);
        setPreference(route.preference);
      }
    }
  };

  const startDemoWalk = () => {
    if (!route) return;
    setWatchError(null);
    demoTickRef.current = 0;
    const { point } = pointAlongPolyline(route.coordinates, 0);
    setLivePosition({ point, accuracy: 8, source: "demo" });
    setDemoRunning(true);
  };

  const simulateDetour = () => {
    if (!route) return;
    const base = livePosition?.point ?? pointAlongPolyline(route.coordinates, 0).point;
    // Step roughly 45 m north of the route to trigger deviation detection.
    const offset: LngLat = [base[0] + 0.00004, base[1] + 0.00042];
    setLivePosition({ point: offset, accuracy: 8, source: "demo" });
    setDemoRunning(false);
  };

  // ---- Derived display values -------------------------------------------
  const stepIndex = progress ? progress.currentStepIndex : Math.min(manualStepIndex, (route?.steps.length ?? 1) - 1);
  const currentStep = route?.steps[stepIndex] ?? null;
  const totalSteps = route?.steps.length ?? 0;
  const isLastManualStep = Boolean(route && stepIndex >= totalSteps - 1);

  const displayedRemaining = progress
    ? progress.remainingMeters
    : route && currentStep
      ? Math.max(0, route.distanceMeters - currentStep.cumulativeMeters)
      : 0;
  const progressFraction = progress
    ? progress.fraction
    : route && route.distanceMeters > 0 && currentStep
      ? Math.min(1, currentStep.cumulativeMeters / route.distanceMeters)
      : 0;
  const measuredPaceReady = livePosition?.source === "gps" && movement.reliableSamples >= 3 && movement.averageSpeedMps !== null;
  const etaSpeedMps = measuredPaceReady ? movement.averageSpeedMps! : DEFAULT_WALKING_SPEED_MPS;
  const remainingMinutes = displayedRemaining / (etaSpeedMps * 60);

  const destinationPoint: LngLat | null = useMemo(() => {
    if (!data || !destination) return null;
    return destination.coordinates ?? data.nodes.find((n) => n.id === destination.nodeId)?.coordinates ?? null;
  }, [data, destination]);

  const pickerResults = useMemo(() => {
    if (!data) return [];
    if (!pickerQuery.trim()) return [];
    return searchDestinations(pickerQuery, data, { limit: 6 }).results;
  }, [data, pickerQuery]);

  const stepLandmarkPhoto = useMemo(() => {
    if (!data || !currentStep?.landmarkPhotoId) return null;
    return data.photos.find((p) => p.id === currentStep.landmarkPhotoId) ?? null;
  }, [data, currentStep]);

  const gpsAccuracyInfo = accuracyLabel(gpsAccuracy);

  // ---- Loading / error states -------------------------------------------
  if (loading && !data) {
    return (
      <div className="container-page py-10">
        <LoadingPanel label="Preparing navigation…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="container-page py-10">
        <ErrorPanel title="Navigation is unavailable" message={error ?? "Campus data could not be loaded."} onRetry={() => void reload()} />
      </div>
    );
  }

  const mappedDestinations = data.destinations.filter((d) => d.nodeId);
  const unmappedDestinations = data.destinations.filter((d) => !d.nodeId);
  const liveSource = livePosition?.source ?? null;

  return (
    <div className="container-page py-6 sm:py-8">
      {/* ============================== SETUP ============================== */}
      {phase === "setup" ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">
                <Navigation className="h-3.5 w-3.5" aria-hidden /> Walking navigation
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-white sm:text-4xl">Plan your walk</h1>
              <p className="muted mt-2 max-w-2xl">
                Pick a destination, let CAMPUSLY detect where you are, and choose the shortest or step-free route. Every
                step is drawn from the campus walkway graph — never guessed by AI.
              </p>
            </div>
            <Link href="/directory" className="btn-ghost shrink-0 text-xs">
              <Search className="h-3.5 w-3.5" aria-hidden /> Browse full directory
            </Link>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
            {/* Destination chooser */}
            <section className="panel p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-sky-400/15 text-xs font-bold text-sky-200">1</span>
                <h2 className="font-display text-lg font-semibold text-white">Where are you going?</h2>
              </div>

              {destination ? (
                <div className="mt-4 overflow-hidden rounded-2xl border border-sky-300/25 bg-sky-400/[0.06]">
                  <div className="flex flex-col gap-4 p-4 sm:flex-row">
                    {(() => {
                      const photo =
                        data.photos.find((p) => p.destinationId === destination.id) ??
                        data.photos.find((p) => destination.photoIds.includes(p.id));
                      return photo ? (
                        <Photo photo={photo} className="h-32 w-full shrink-0 rounded-xl sm:h-28 sm:w-40" sizes="160px" />
                      ) : (
                        <div className="flex h-28 w-full shrink-0 items-center justify-center rounded-xl border border-white/8 bg-ink-950/50 sm:w-40">
                          <MapPin className="h-7 w-7 text-sky-300/60" aria-hidden />
                        </div>
                      );
                    })()}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={destination.status} />
                        {!destination.nodeId ? (
                          <span className="badge border-amber-300/25 bg-amber-300/10 text-amber-200">Not mapped</span>
                        ) : null}
                      </div>
                      <h3 className="font-display mt-2 text-xl font-semibold text-white">{destination.name}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-mist-300">{destination.description}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setDetailOpen(true)} className="btn-ghost px-2.5 py-1.5 text-xs">
                          <Info className="h-3.5 w-3.5" aria-hidden /> Details
                        </button>
                        <button type="button" onClick={() => setDestinationId(null)} className="btn-secondary px-2.5 py-1.5 text-xs">
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Change destination
                        </button>
                      </div>
                    </div>
                  </div>
                  {!destination.nodeId ? (
                    <div className="flex items-start gap-2.5 border-t border-amber-300/15 bg-amber-300/8 px-4 py-3 text-xs leading-relaxed text-amber-100">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <p>
                        <strong>{destination.name}</strong> is listed for reference, but its location is not verified yet.
                        CAMPUSLY will not invent coordinates or draw a misleading route. Ask campus staff, or add the
                        confirmed spot in the Admin console.
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="relative mt-4">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-sky-300" aria-hidden />
                    <input
                      type="text"
                      value={pickerQuery}
                      onChange={(event) => setPickerQuery(event.target.value)}
                      placeholder="Search destinations — “cafeteria”, “HBS lab”, “library”…"
                      className="input pl-10"
                      aria-label="Search destinations"
                    />
                  </div>

                  {pickerQuery.trim() ? (
                    <div className="mt-3 space-y-2">
                      {pickerResults.length > 0 ? (
                        pickerResults.map((result) => (
                          <button
                            key={result.destination.id}
                            type="button"
                            onClick={() => selectDestination(result.destination.id)}
                            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-3 text-left transition hover:border-sky-300/30 hover:bg-sky-400/8"
                          >
                            <MapPin className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-mist-100">{result.destination.name}</span>
                              <span className="mt-0.5 block text-[11px] text-mist-400">
                                {result.mapped ? "Mapped · route available" : "Not mapped yet — no route"}
                              </span>
                            </span>
                            <ArrowRight className="h-4 w-4 text-mist-500" aria-hidden />
                          </button>
                        ))
                      ) : (
                        <p className="rounded-xl border border-dashed border-white/12 px-4 py-4 text-xs text-mist-400">
                          Nothing matched “{pickerQuery}”. Try “cafeteria”, “library”, “HBS”, “RC” or “playground”.
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <p className="label mt-5">Popular mapped destinations</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {mappedDestinations.slice(0, 8).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectDestination(item.id)}
                            className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-3 text-left transition hover:border-sky-300/30 hover:bg-sky-400/8"
                          >
                            <MapPin className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-mist-100 group-hover:text-white">{item.name}</span>
                              <span className="mt-0.5 block truncate text-[11px] text-mist-400">
                                {data.buildings.find((b) => b.id === item.buildingId)?.name ?? "Outdoor place"}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                      <p className="label mt-5">More places</p>
                      <div className="flex flex-wrap gap-1.5">
                        {mappedDestinations.slice(8).map((item) => (
                          <button key={item.id} type="button" onClick={() => selectDestination(item.id)} className="chip">
                            {item.name}
                          </button>
                        ))}
                      </div>
                      {unmappedDestinations.length > 0 ? (
                        <>
                          <p className="label mt-5">Not mapped yet — no route can be drawn</p>
                          <div className="flex flex-wrap gap-1.5">
                            {unmappedDestinations.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => selectDestination(item.id)}
                                className="chip border-dashed opacity-80"
                                title="Open to see why no route is available"
                              >
                                {item.name}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : null}
                    </>
                  )}
                </>
              )}
            </section>

            {/* Start + options */}
            <div className="space-y-4">
              <section className="panel p-5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-sky-400/15 text-xs font-bold text-sky-200">2</span>
                  <h2 className="font-display text-lg font-semibold text-white">Where are you starting?</h2>
                </div>

                <div className="mt-4 space-y-2.5">
                  {/* GPS option */}
                  <div
                    className={`rounded-2xl border p-3.5 transition ${
                      startMode === "gps" ? "border-sky-300/40 bg-sky-400/[0.07]" : "border-white/8 bg-white/[0.02]"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="radio"
                        name="start-mode"
                        className="mt-1 accent-sky-400"
                        checked={startMode === "gps"}
                        onChange={() => setStartMode("gps")}
                        disabled={gpsStatus === "unsupported" || !gpsPosition || gpsTooFar}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-mist-100">
                          <LocateFixed className="h-4 w-4 text-sky-300" aria-hidden /> Use my current location
                        </span>
                        {gpsStatus === "requesting" ? (
                          <span className="mt-1.5 flex items-center gap-2 text-xs text-sky-200">
                            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-sky-300" aria-hidden /> Detecting your location…
                          </span>
                        ) : null}
                        {gpsStatus === "ready" && gpsPosition ? (
                          <span className="mt-1.5 block text-xs text-mist-300">
                            <span className={`font-semibold ${gpsAccuracyInfo.tone}`}>
                              {gpsAccuracy !== null ? `±${Math.round(gpsAccuracy)} m` : "Located"}
                            </span>{" "}
                            · {gpsAccuracyInfo.label}
                            <br />
                            <span className="text-mist-400">
                              {gpsPosition[1].toFixed(5)}° N, {gpsPosition[0].toFixed(5)}° E
                              {gpsDistanceToCampus !== null ? ` · ${formatDistance(gpsDistanceToCampus)} from campus centre` : ""}
                            </span>
                          </span>
                        ) : null}
                        {gpsStatus === "idle" ? <span className="mt-1.5 block text-xs text-mist-400">Location not requested yet.</span> : null}
                      </span>
                    </label>

                    {gpsError ? (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-300/8 p-3 text-xs leading-relaxed text-amber-100" role="alert">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <div className="flex-1">
                          <p>{gpsError}</p>
                          <button type="button" onClick={requestGps} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-amber-50 underline underline-offset-2">
                            <RefreshCw className="h-3 w-3" aria-hidden /> Retry GPS
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {gpsNotice ? (
                      <p className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/8 p-3 text-xs leading-relaxed text-amber-100" role="status">
                        {gpsNotice}
                      </p>
                    ) : null}
                    {gpsStatus === "ready" && !gpsError && !gpsNotice ? (
                      <button type="button" onClick={requestGps} className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-sky-200 hover:text-white">
                        <RefreshCw className="h-3 w-3" aria-hidden /> Refresh location
                      </button>
                    ) : null}
                  </div>

                  {/* Manual option */}
                  <div
                    className={`rounded-2xl border p-3.5 transition ${
                      startMode === "manual" ? "border-sky-300/40 bg-sky-400/[0.07]" : "border-white/8 bg-white/[0.02]"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="radio"
                        name="start-mode"
                        className="mt-1 accent-sky-400"
                        checked={startMode === "manual"}
                        onChange={() => setStartMode("manual")}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-mist-100">
                          <MapPin className="h-4 w-4 text-sky-300" aria-hidden /> Pick a starting point manually
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-mist-400">
                          No GPS? No problem. Start from the Main Entrance, any junction or a building entrance.
                        </span>
                      </span>
                    </label>
                    {startMode === "manual" ? (
                      <select
                        value={manualStartNodeId}
                        onChange={(event) => setManualStartNodeId(event.target.value)}
                        className="input mt-3"
                        aria-label="Manual starting point"
                      >
                        {data.nodes
                          .filter((node) => node.type !== "service")
                          .map((node) => (
                            <option key={node.id} value={node.id}>
                              {node.name} — {node.type.replace("_", " ")}
                            </option>
                          ))}
                      </select>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="panel p-5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-sky-400/15 text-xs font-bold text-sky-200">3</span>
                  <h2 className="font-display text-lg font-semibold text-white">How should we route?</h2>
                </div>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => switchPreference("shortest")}
                    aria-pressed={preference === "shortest"}
                    className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                      preference === "shortest" ? "border-sky-300/50 bg-sky-400/10" : "border-white/8 bg-white/[0.02] hover:border-sky-300/25"
                    }`}
                  >
                    <Footprints className="h-4.5 w-4.5 text-sky-300" aria-hidden />
                    <span className="mt-2 block text-sm font-semibold text-white">Shortest walk</span>
                    <span className="mt-1 block text-[11px] leading-relaxed text-mist-400">Quickest path; may include steps or steep shortcuts.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPreference("accessible")}
                    aria-pressed={preference === "accessible"}
                    className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                      preference === "accessible" ? "border-sky-300/50 bg-sky-400/10" : "border-white/8 bg-white/[0.02] hover:border-sky-300/25"
                    }`}
                  >
                    <Accessibility className="h-4.5 w-4.5 text-sky-300" aria-hidden />
                    <span className="mt-2 block text-sm font-semibold text-white">Step-free route</span>
                    <span className="mt-1 block text-[11px] leading-relaxed text-mist-400">Avoids stairs and restricted lanes. May be a little longer.</span>
                  </button>
                </div>

                {destination?.status && destination.status !== "verified" ? (
                  <p className="mt-4 flex items-start gap-2 rounded-xl border border-white/8 bg-ink-950/50 p-3 text-[11px] leading-relaxed text-mist-300">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
                    <span>
                      {destination.name} is marked <strong className="text-mist-100">{destination.status}</strong>. The route
                      guides you to the nearest mapped point — confirm the exact entrance on site.
                    </span>
                  </p>
                ) : null}

                {setupError ? (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-100" role="alert">
                    <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <p>{setupError}</p>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={startNavigation}
                  disabled={!destination || !destination.nodeId}
                  className="btn-primary mt-4 w-full py-3.5 text-[15px]"
                >
                  <Navigation className="h-4.5 w-4.5" aria-hidden />
                  {!destination ? "Choose a destination first" : !destination.nodeId ? "No verified location — route unavailable" : "Start navigation"}
                </button>
                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-mist-400">
                  Works without GPS using manual steps. Walking time assumes about 76 m per minute.
                </p>
              </section>
            </div>
          </div>
        </>
      ) : null}

      {/* ============================== ACTIVE ============================== */}
      {phase === "active" && route && destination ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={resetNavigation}
                className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-white/10 bg-white/4 text-mist-200 transition hover:border-rose-400/30 hover:text-white"
                aria-label="End navigation and go back to setup"
              >
                <ArrowLeft className="h-4.5 w-4.5" aria-hidden />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-mist-400 uppercase">Walking to</p>
                <h1 className="font-display truncate text-xl font-semibold text-white sm:text-2xl">{destination.name}</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {liveSource === "gps" ? (
                <span className="badge border-emerald-400/30 bg-emerald-400/10 text-emerald-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" aria-hidden /> Live GPS
                  {livePosition?.accuracy ? ` · ±${Math.round(livePosition.accuracy)} m` : ""}
                </span>
              ) : liveSource === "demo" ? (
                <span className="badge border-sky-300/30 bg-sky-400/10 text-sky-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" aria-hidden /> Demo walk
                </span>
              ) : (
                <span className="badge border-white/12 bg-white/4 text-mist-200">
                  <CircleDot className="h-3 w-3" aria-hidden /> Manual steps
                </span>
              )}
              <span className="badge border-white/12 bg-white/4 text-mist-200">
                {route.preference === "accessible" ? (
                  <>
                    <Accessibility className="h-3 w-3" aria-hidden /> Step-free
                  </>
                ) : (
                  <>
                    <Footprints className="h-3 w-3" aria-hidden /> Shortest
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
            {/* Map */}
            <div className="panel relative h-[50vh] min-h-[360px] overflow-hidden lg:sticky lg:top-[84px] lg:h-[calc(100dvh-108px)] lg:max-h-[900px]">
              <>
              {activeMapMode === "3d" ? <CampusScene
                data={data}
                selectedDestinationId={destination.id}
                cameraView="navigation"
                autoRotate={false}
                routeCoordinates={route.coordinates}
                userPosition={livePosition?.point ?? (startMode === "gps" ? gpsPosition : null)}
                followPosition={livePosition?.point ?? (startMode === "gps" ? gpsPosition : route.coordinates[0] ?? null)}
                headingDegrees={gpsHeading}
                onUnsupported={() => setActiveMapMode("2d")}
              /> : <CampusMap2D
                data={data}
                className="h-full w-full"
                route={route}
                fitRoute
                userPosition={livePosition?.point ?? (startMode === "gps" ? gpsPosition : null)}
                userAccuracy={livePosition?.source === "gps" ? livePosition.accuracy : null}
                destinationPoint={destinationPoint}
                showBuildings
                showDestinations={false}
                showBoundary
                selectedDestinationId={destination.id}
              />}
              <div className="absolute top-3 right-3 z-[500] inline-flex rounded-xl border border-white/12 bg-ink-950/85 p-1 shadow-lg backdrop-blur">
                <button type="button" onClick={() => setActiveMapMode("2d")} aria-pressed={activeMapMode === "2d"} className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold ${activeMapMode === "2d" ? "bg-sky-300 text-ink-950" : "text-mist-200 hover:bg-white/8"}`}><MapPin className="h-3.5 w-3.5" aria-hidden /> 2D</button>
                <button type="button" onClick={() => setActiveMapMode("3d")} aria-pressed={activeMapMode === "3d"} className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold ${activeMapMode === "3d" ? "bg-sky-300 text-ink-950" : "text-mist-200 hover:bg-white/8"}`}><Box className="h-3.5 w-3.5" aria-hidden /> 3D</button>
              </div>
              <div className="pointer-events-none absolute top-3 left-3 z-[500] flex flex-wrap gap-2">
                {progress?.deviated ? (
                  <span className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-ink-950/85 px-3 py-1.5 text-[11px] font-semibold text-amber-100 backdrop-blur">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Off the route by {Math.round(progress.distanceFromRouteMeters)} m
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-ink-950/78 px-3 py-1.5 text-[11px] font-semibold text-mist-100 backdrop-blur">
                    <Ruler className="h-3.5 w-3.5 text-sky-300" aria-hidden /> {formatDistance(route.distanceMeters)} · {formatMinutes(route.durationMinutes)}
                  </span>
                )}
              </div>
              </>
            </div>

            {/* Panel */}
            <div className="space-y-4">
              {/* Progress */}
              <section className="panel p-4 sm:p-5" aria-label="Route progress">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-mist-400 uppercase">Remaining</p>
                    <p className="font-display mt-1 text-3xl font-semibold text-white">
                      {formatDistance(displayedRemaining)}
                      <span className="ml-2 text-base font-medium text-mist-300">· {formatMinutes(remainingMinutes)}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-mist-400 uppercase">Step</p>
                    <p className="font-display mt-1 text-lg font-semibold text-sky-200">
                      {Math.min(stepIndex + 1, totalSteps)} <span className="text-sm text-mist-400">/ {totalSteps}</span>
                    </p>
                  </div>
                </div>
                <div
                  className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/8"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progressFraction * 100)}
                  aria-label="Walk progress"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 via-sky-400 to-cyan-300 transition-[width] duration-500"
                    style={{ width: `${Math.max(4, Math.round(progressFraction * 100))}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-mist-400">
                  {liveSource === "gps"
                    ? progress
                      ? progress.distanceFromRouteMeters < 12
                        ? "You're right on the route. Keep going."
                        : `${Math.round(progress.distanceFromRouteMeters)} m from the route line.`
                      : "Waiting for a GPS fix along the route…"
                    : liveSource === "demo"
                      ? "Demo walk is simulating your position along the route."
                      : "Manual mode — read each step and tap Next as you walk."}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/8 pt-3">
                  <div className="rounded-xl bg-white/[0.035] px-2.5 py-2">
                    <p className="text-[10px] font-semibold tracking-wide text-mist-500 uppercase">Walking speed</p>
                    <p className="mt-1 text-sm font-bold text-white">{liveSource === "gps" ? formatWalkingSpeed(movement.currentSpeedMps) : "—"}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.035] px-2.5 py-2">
                    <p className="text-[10px] font-semibold tracking-wide text-mist-500 uppercase">Distance walked</p>
                    <p className="mt-1 text-sm font-bold text-white">{liveSource === "gps" ? formatDistance(movement.distanceMeters) : "—"}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.035] px-2.5 py-2">
                    <p className="text-[10px] font-semibold tracking-wide text-mist-500 uppercase">Arrival estimate</p>
                    <p className="mt-1 text-sm font-bold text-white">{formatMinutes(remainingMinutes)}</p>
                  </div>
                </div>
                {liveSource === "gps" ? <p className="mt-2 text-[10px] text-mist-500">{measuredPaceReady ? "ETA uses your measured average pace." : "ETA uses a 1.27 m/s walking estimate until enough reliable GPS movement is recorded."}</p> : null}
              </section>

              {/* Notices */}
              {watchError ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/25 bg-amber-300/8 p-3.5 text-xs leading-relaxed text-amber-100" role="alert">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <div className="flex-1">
                    <p className="font-semibold">Live location interrupted</p>
                    <p className="mt-0.5">{watchError}</p>
                    <button type="button" onClick={() => setWatchError(null)} className="mt-2 inline-flex cursor-pointer items-center gap-1.5 font-semibold text-amber-50 underline underline-offset-2">
                      Keep following the steps
                    </button>
                  </div>
                </div>
              ) : null}

              {progress?.deviated ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3.5 text-xs leading-relaxed text-amber-50" role="alert">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <div className="flex-1">
                    <p className="font-semibold">You&apos;ve wandered off the route</p>
                    <p className="mt-0.5 text-amber-100/90">
                      You are about {Math.round(progress.distanceFromRouteMeters)} m from the mapped walkway. Recalculating from
                      your current position…
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        lastRecalcAtRef.current = Date.now();
                        recalcFrom(livePosition!.point, "manual");
                      }}
                      className="btn-secondary mt-2 px-3 py-1.5 text-[11px]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Recalculate now
                    </button>
                  </div>
                </div>
              ) : null}

              {recalcNotice ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-sky-300/25 bg-sky-400/8 p-3.5 text-xs leading-relaxed text-sky-50" role="status">
                  <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                  <p className="flex-1">{recalcNotice}</p>
                  <button type="button" onClick={() => setRecalcNotice(null)} aria-label="Dismiss recalculation notice" className="cursor-pointer text-sky-200 hover:text-white">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              ) : null}

              {navError ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-100" role="alert">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <p>{navError}</p>
                </div>
              ) : null}

              {/* Current step */}
              <section className="panel overflow-hidden" aria-live="polite" aria-label="Current step">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${currentStep?.index ?? 0}-${route.steps.length}-${stepIndex}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22 }}
                    className="p-4 sm:p-5"
                  >
                    {currentStep ? (
                      <>
                        <div className="flex items-start gap-3.5">
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-sky-300/25 bg-gradient-to-br from-sky-400/25 to-cyan-400/10 text-sky-100">
                            <StepIcon kind={currentStep.kind} className="h-5.5 w-5.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold tracking-[0.16em] text-sky-300/90 uppercase">
                              Step {currentStep.index + 1} of {totalSteps}
                              {currentStep.distanceMeters > 0 ? ` · ${formatDistance(currentStep.distanceMeters)}` : ""}
                            </p>
                            <h2 className="font-display mt-1 text-lg leading-snug font-semibold text-white">{currentStep.title}</h2>
                            <p className="mt-1.5 text-sm leading-relaxed text-mist-200">{currentStep.instruction}</p>
                          </div>
                        </div>

                        {stepLandmarkPhoto ? (
                          <figure className="mt-4 overflow-hidden rounded-2xl border border-white/10">
                            <Photo photo={stepLandmarkPhoto} className="h-40 w-full sm:h-44" sizes="(max-width: 1024px) 100vw, 400px" />
                            <figcaption className="flex items-center gap-2 bg-ink-950/60 px-3.5 py-2.5 text-[11px] text-mist-300">
                              <Camera className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
                              <span>
                                <span className="font-semibold text-mist-100">Landmark: {stepLandmarkPhoto.title}. </span>
                                {stepLandmarkPhoto.caption}
                              </span>
                            </figcaption>
                          </figure>
                        ) : null}

                        {currentStep.kind === "arrive" && destination ? (
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <StatusBadge status={destination.status} />
                            <button type="button" onClick={() => setDetailOpen(true)} className="btn-ghost px-2.5 py-1.5 text-xs">
                              <Info className="h-3.5 w-3.5" aria-hidden /> Place details & photos
                            </button>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </motion.div>
                </AnimatePresence>

                {/* Controls */}
                <div className="border-t border-white/8 bg-ink-950/35 p-4 sm:p-5">
                  {!livePosition ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setManualStepIndex((index) => Math.max(0, index - 1))}
                        disabled={stepIndex <= 0}
                        className="btn-secondary"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden /> Previous
                      </button>
                      {isLastManualStep ? (
                        <button
                          type="button"
                          onClick={() => setPhase("arrived")}
                          className="btn-primary"
                        >
                          <Flag className="h-4 w-4" aria-hidden /> I&apos;ve arrived
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setManualStepIndex((index) => Math.min(totalSteps - 1, index + 1))}
                          className="btn-primary"
                        >
                          Next step <ArrowRight className="h-4 w-4" aria-hidden />
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="flex items-center gap-2 text-xs text-mist-300">
                      <Crosshair className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
                      Steps advance automatically as your position moves along the route.
                    </p>
                  )}

                  {/* Demo walk controls */}
                  <div className="mt-3 rounded-xl border border-white/8 bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold tracking-wider text-mist-300 uppercase">Test without GPS</p>
                      {liveSource === "gps" ? (
                        <span className="text-[10px] text-mist-400">Demo overrides live GPS until you end navigation</span>
                      ) : null}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {demoRunning ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDemoRunning(false);
                            setLivePosition(null);
                          }}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          <Pause className="h-3.5 w-3.5" aria-hidden /> Pause & reset to steps
                        </button>
                      ) : (
                        <button type="button" onClick={startDemoWalk} className="btn-secondary px-3 py-1.5 text-xs">
                          <Play className="h-3.5 w-3.5" aria-hidden /> {liveSource === "demo" ? "Restart demo walk" : "Start demo walk"}
                        </button>
                      )}
                      <button type="button" onClick={simulateDetour} className="btn-ghost px-3 py-1.5 text-xs">
                        <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Simulate off-route
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Warnings */}
              {route.warnings.length > 0 ? (
                <section className="rounded-2xl border border-white/8 bg-ink-950/40 p-4 text-xs leading-relaxed text-mist-300" aria-label="Route notes">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-mist-200 uppercase">
                    <Info className="h-3.5 w-3.5 text-sky-300" aria-hidden /> Good to know
                  </p>
                  <ul className="space-y-1.5">
                    {route.warnings.map((warning) => (
                      <li key={warning} className="flex gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-300" aria-hidden />
                        {warning}
                      </li>
                    ))}
                    {route.preference === "accessible" && route.alternativeDistanceMeters !== undefined && route.alternativeDistanceMeters < route.distanceMeters ? (
                      <li className="flex gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-300" aria-hidden />
                        Step-free route is {formatDistance(route.distanceMeters - route.alternativeDistanceMeters)} longer than the shortest walk.
                      </li>
                    ) : null}
                  </ul>
                </section>
              ) : null}

              {/* All steps (collapsible) */}
              <section className="panel overflow-hidden">
                <button
                  type="button"
                  onClick={() => setStepsOpen((open) => !open)}
                  aria-expanded={stepsOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/4 text-mist-200">
                      <Ruler className="h-4 w-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-white">All {totalSteps} steps</span>
                      <span className="block text-[11px] text-mist-400">Full turn-by-turn directions & landmarks</span>
                    </span>
                  </span>
                  {stepsOpen ? <ChevronUp className="h-4 w-4 text-mist-300" aria-hidden /> : <ChevronDown className="h-4 w-4 text-mist-300" aria-hidden />}
                </button>
                {stepsOpen ? (
                  <ol className="space-y-1 border-t border-white/8 p-3 sm:p-4">
                    {route.steps.map((step) => {
                      const active = step.index === stepIndex;
                      return (
                        <li key={step.index}>
                          <button
                            type="button"
                            onClick={() => {
                              if (!livePosition) setManualStepIndex(step.index);
                            }}
                            className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                              active ? "bg-sky-400/12" : livePosition ? "" : "hover:bg-white/4"
                            } ${livePosition ? "cursor-default" : "cursor-pointer"}`}
                          >
                            <span
                              className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border text-[11px] font-bold ${
                                active ? "border-sky-300/50 bg-sky-400/25 text-white" : "border-white/10 bg-white/4 text-mist-300"
                              }`}
                            >
                              {step.index + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={`block text-sm font-semibold ${active ? "text-white" : "text-mist-100"}`}>{step.title}</span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-mist-400">{step.instruction}</span>
                              {step.landmarkPhotoId ? (
                                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-sky-200">
                                  <Camera className="h-3 w-3" aria-hidden /> Photo landmark included
                                </span>
                              ) : null}
                            </span>
                            {step.distanceMeters > 0 ? (
                              <span className="mt-0.5 shrink-0 text-[11px] font-medium text-mist-400">{formatDistance(step.distanceMeters)}</span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                ) : null}
              </section>

              {/* Route options / actions */}
              <section className="panel p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => switchPreference("shortest")}
                    className={`chip ${route.preference === "shortest" ? "chip-active" : ""}`}
                    aria-pressed={route.preference === "shortest"}
                  >
                    <Footprints className="h-3.5 w-3.5" aria-hidden /> Shortest
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPreference("accessible")}
                    className={`chip ${route.preference === "accessible" ? "chip-active" : ""}`}
                    aria-pressed={route.preference === "accessible"}
                  >
                    <Accessibility className="h-3.5 w-3.5" aria-hidden /> Step-free
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (livePosition) recalcFrom(livePosition.point, "manual");
                      else setRecalcNotice("Recalculation uses your live position. Start a demo walk or share GPS first.");
                    }}
                    className="chip"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Recalculate
                  </button>
                </div>
                <button type="button" onClick={resetNavigation} className="btn-danger mt-3 w-full">
                  <Square className="h-3.5 w-3.5" aria-hidden /> End navigation
                </button>
              </section>
            </div>
          </div>
        </>
      ) : null}

      {/* ============================== ARRIVED ============================== */}
      {phase === "arrived" && destination ? (
        <div className="mx-auto max-w-2xl animate-rise">
          <div className="panel overflow-hidden">
            <div className="relative bg-[radial-gradient(ellipse_at_top,rgba(52,211,153,0.22),transparent_65%)] px-6 pt-10 pb-8 text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-emerald-300/40 bg-emerald-400/15 text-emerald-200">
                <CheckCircle2 className="h-8 w-8" aria-hidden />
              </span>
              <p className="eyebrow mt-5 justify-center text-emerald-200">Arrival</p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-white sm:text-4xl">You&apos;ve arrived at {destination.name}</h1>
              <div className="mt-3 flex justify-center">
                <StatusBadge status={destination.status} />
              </div>
              <p className="muted mx-auto mt-3 max-w-md">
                {destination.status === "verified"
                  ? "This is the verified map location for this place."
                  : destination.status === "estimated"
                    ? "This location is estimated from photos and public references. If the entrance is not here, check the nearest sign or ask a staff member."
                    : "This location is a demonstration placeholder and is not verified. Please confirm with campus staff."}
              </p>
            </div>
            <div className="space-y-4 p-5 sm:p-6">
              {(() => {
                const photos = data.photos.filter((p) => p.destinationId === destination.id || destination.photoIds.includes(p.id));
                return photos.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3">
                    {photos.slice(0, 4).map((photo) => (
                      <figure key={photo.id} className="overflow-hidden rounded-2xl border border-white/8">
                        <Photo photo={photo} className="aspect-[4/3] w-full" sizes="(max-width: 640px) 50vw, 280px" />
                        <figcaption className="bg-ink-950/50 px-3 py-2 text-[11px] text-mist-300">{photo.title}</figcaption>
                      </figure>
                    ))}
                  </div>
                ) : null;
              })()}

              <p className="text-sm leading-relaxed text-mist-200">{destination.description}</p>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button type="button" onClick={resetNavigation} className="btn-primary">
                  <Navigation className="h-4 w-4" aria-hidden /> Navigate somewhere else
                </button>
                <Link href="/first-day" className="btn-secondary">
                  <Flag className="h-4 w-4" aria-hidden /> First-Day Mode
                </Link>
              </div>
              <button type="button" onClick={() => setDetailOpen(true)} className="btn-ghost w-full text-xs">
                <Info className="h-3.5 w-3.5" aria-hidden /> View place details & sources
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <PlaceDetail
        data={data}
        destination={destination}
        open={detailOpen && Boolean(destination)}
        onClose={() => setDetailOpen(false)}
        onNavigate={() => setDetailOpen(false)}
      />
    </div>
  );
}

export default function NavigationExperience() {
  return <NavigationContent />;
}

export type { CampusData };
