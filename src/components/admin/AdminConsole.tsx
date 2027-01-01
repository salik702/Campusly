"use client";

import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Crosshair,
  Download,
  FileJson,
  GitBranch,
  ImageIcon,
  Info,
  Layers,
  Map as MapIcon,
  MapPin,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
  Waypoints,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BuildingsEditor, DestinationsEditor, EdgesEditor, NodesEditor, PhotosEditor, QrCheckpointsEditor, type EditorContext, type GpsCaptureState } from "@/components/admin/editors";
import CampusMap2D from "@/components/map/CampusMap2D";
import { useCampus } from "@/components/providers/CampusProvider";
import { ErrorPanel, LoadingPanel, StatusBadge, Toggle } from "@/components/ui/Primitives";
import { downloadFile, updateItem } from "@/lib/admin-helpers";
import { formatDistance } from "@/lib/geo";
import { exportCampusGeoJSON, geojsonTemplate, importCampusGeoJSON, type ImportSummary } from "@/lib/geojson";
import { STATUS_META, STATUS_ORDER } from "@/lib/categories";
import { buildGraphReport, summariseIssues, validateCampusData, type ValidationIssue } from "@/lib/validation";
import type { CampusData, Destination, GraphNode, LngLat } from "@/lib/types";

type TabId = "overview" | "buildings" | "destinations" | "nodes" | "edges" | "photos" | "qrCheckpoints" | "map" | "geojson";

const TABS: { id: TabId; label: string; icon: typeof Layers }[] = [
  { id: "overview", label: "Overview", icon: ClipboardCheck },
  { id: "buildings", label: "Buildings", icon: Building2 },
  { id: "destinations", label: "Destinations", icon: MapPin },
  { id: "nodes", label: "Nodes", icon: Waypoints },
  { id: "edges", label: "Walkways", icon: GitBranch },
  { id: "photos", label: "Photos", icon: ImageIcon },
  { id: "qrCheckpoints", label: "QR checkpoints", icon: QrCode },
  { id: "map", label: "Map preview", icon: MapIcon },
  { id: "geojson", label: "GeoJSON", icon: FileJson },
];

type MapTarget =
  | { kind: "node"; id: string }
  | { kind: "destination"; id: string }
  | { kind: "building"; id: string }
  | null;

function normalise(data: CampusData): string {
  return JSON.stringify(data);
}

export default function AdminConsole() {
  const { data, loading, error, reload, applyData } = useCampus();
  const [draft, setDraftState] = useState<CampusData | null>(null);
  const [baseline, setBaseline] = useState<string>("");
  const [tab, setTab] = useState<TabId>("overview");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [gps, setGps] = useState<GpsCaptureState>({ status: "idle", message: null, accuracy: null });
  const [mapTarget, setMapTarget] = useState<MapTarget>(null);
  const [mapPickEnabled, setMapPickEnabled] = useState(true);
  const [lastPick, setLastPick] = useState<LngLat | null>(null);
  const [showNodes, setShowNodes] = useState(true);
  const [showGraph, setShowGraph] = useState(true);
  const [showDestinations, setShowDestinations] = useState(true);
  const [importText, setImportText] = useState("");
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const initialisedRef = useRef(false);
  const gpsRequestRef = useRef(0);

  // Initialise the draft once the provider has data.
  useEffect(() => {
    if (data && !initialisedRef.current) {
      initialisedRef.current = true;
      setDraftState(data);
      setBaseline(normalise(data));
    }
  }, [data]);

  const dirty = draft !== null && normalise(draft) !== baseline;

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const setDraft = useCallback((updater: (current: CampusData) => CampusData) => {
    setDraftState((current) => (current ? updater(current) : current));
    setSaveSuccess(null);
    setSaveError(null);
  }, []);

  const captureGps = useCallback((onPoint: (lng: number, lat: number, accuracy: number) => void) => {
    setGps({ status: "requesting", message: "Requesting a GPS fix…", accuracy: null });
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGps({ status: "error", message: "This browser does not support geolocation. Enter coordinates manually instead.", accuracy: null });
      return;
    }
    if (!window.isSecureContext) {
      setGps({ status: "error", message: "GPS capture requires HTTPS or localhost. Enter coordinates manually instead.", accuracy: null });
      return;
    }
    const requestId = gpsRequestRef.current + 1;
    gpsRequestRef.current = requestId;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (gpsRequestRef.current !== requestId) return;
        const accuracy = position.coords.accuracy ?? 0;
        onPoint(position.coords.longitude, position.coords.latitude, accuracy);
        setGps({
          status: "ok",
          accuracy,
          message:
            accuracy > 50
              ? `GPS fix captured but accuracy is only ±${Math.round(accuracy)} m. Stand outdoors and retry for a better fix.`
              : `GPS fix captured with ±${Math.round(accuracy)} m accuracy.`,
        });
      },
      (geoError) => {
        if (gpsRequestRef.current !== requestId) return;
        const message =
          geoError.code === geoError.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access for this site or enter coordinates manually."
            : geoError.code === geoError.TIMEOUT
              ? "GPS timed out. Move outdoors or near a window and try again."
              : "Your location is unavailable right now. Check location services or enter coordinates manually.";
        setGps({ status: "error", message, accuracy: null });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }, []);

  // Validation of the current draft.
  const validation = useMemo(() => (draft ? validateCampusData(draft) : null), [draft]);
  const issues: ValidationIssue[] = useMemo(() => validation?.issues ?? [], [validation]);
  const summary = useMemo(() => summariseIssues(issues), [issues]);
  const graph = useMemo(() => (draft ? validation?.graph ?? buildGraphReport(draft) : null), [draft, validation]);
  const errorCount = summary.errors;

  const handleSave = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const response = await fetch("/api/campus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: draft }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        errors?: string[];
        data?: CampusData;
      };
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(
          payload.errors && payload.errors.length > 0
            ? `${payload.message ?? "Save failed."} ${payload.errors.slice(0, 4).join(" ")}`
            : (payload.message ?? `Save failed (HTTP ${response.status}).`),
        );
      }
      const saved = payload.data;
      setDraftState(saved);
      setBaseline(normalise(saved));
      applyData(saved);
      setSaveSuccess(payload.message ?? "Campus data saved.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "The campus data could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!data) return;
    setDraftState(structuredClone(data));
    setBaseline(normalise(data));
    setSaveError(null);
    setSaveSuccess("Reverted to the last saved dataset.");
    setImportSummary(null);
    setImportError(null);
  };

  // ---- GeoJSON handlers ---------------------------------------------------
  const handleExport = () => {
    if (!draft) return;
    const collection = exportCampusGeoJSON(draft);
    downloadFile(`campusly-${new Date().toISOString().slice(0, 10)}.geojson`, JSON.stringify(collection, null, 2), "application/geo+json");
  };

  const handleCopy = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportCampusGeoJSON(draft), null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setImportError("Clipboard access was blocked by the browser. Use “Download GeoJSON” instead.");
    }
  };

  const handleImportText = (raw: string) => {
    if (!draft) return;
    setImportError(null);
    setImportSummary(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      setImportError("That is not valid JSON. Paste a GeoJSON FeatureCollection or choose a .geojson file.");
      return;
    }
    const result = importCampusGeoJSON(draft, parsed);
    if (result.summary.added + result.summary.updated === 0) {
      setImportSummary(result.summary);
      setImportError("No features were imported. Make sure each feature has a campuslyType of building, node, edge, destination or boundary.");
      return;
    }
    setDraft(() => result.data);
    setImportSummary(result.summary);
    setImportText("");
  };

  const handleImportFile = (file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setImportError("That file is larger than 5 MB. Split it into smaller GeoJSON files.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => handleImportText(String(reader.result ?? ""));
    reader.onerror = () => setImportError("The file could not be read. Try again.");
    reader.readAsText(file);
  };

  // ---- Map preview helpers ------------------------------------------------
  const previewData = draft;

  const mapFocus: LngLat | null = useMemo(() => {
    if (!previewData || !mapTarget) return lastPick;
    if (mapTarget.kind === "node") return previewData.nodes.find((n) => n.id === mapTarget.id)?.coordinates ?? lastPick;
    if (mapTarget.kind === "destination") {
      const d = previewData.destinations.find((item) => item.id === mapTarget.id);
      if (!d) return lastPick;
      return d.coordinates ?? previewData.nodes.find((n) => n.id === d.nodeId)?.coordinates ?? lastPick;
    }
    if (mapTarget.kind === "building") return previewData.buildings.find((b) => b.id === mapTarget.id)?.center ?? lastPick;
    return lastPick;
  }, [previewData, mapTarget, lastPick]);

  const applyPickToTarget = useCallback(
    (point: LngLat) => {
      if (!draft) return;
      setLastPick(point);
      if (!mapTarget) return;
      const rounded: LngLat = [Number(point[0].toFixed(6)), Number(point[1].toFixed(6))];
      if (mapTarget.kind === "node") {
        setDraft((current) => ({
          ...current,
          nodes: updateItem(current.nodes, mapTarget.id, { coordinates: rounded } as Partial<GraphNode>),
        }));
      } else if (mapTarget.kind === "destination") {
        setDraft((current) => ({
          ...current,
          destinations: updateItem(current.destinations, mapTarget.id, { coordinates: rounded } as Partial<Destination>),
        }));
      } else if (mapTarget.kind === "building") {
        const building = draft.buildings.find((b) => b.id === mapTarget.id);
        if (!building) return;
        const old = building.center;
        const dx = rounded[0] - old[0];
        const dy = rounded[1] - old[1];
        setDraft((current) => ({
          ...current,
          buildings: updateItem(current.buildings, mapTarget.id, {
            center: rounded,
            footprint: building.footprint.map(([lng, lat]) => [Number((lng + dx).toFixed(6)), Number((lat + dy).toFixed(6))] as LngLat),
          }),
        }));
      }
    },
    [draft, mapTarget, setDraft],
  );

  const targetLabel = useMemo(() => {
    if (!draft || !mapTarget) return "No target selected — clicks only record a coordinate.";
    if (mapTarget.kind === "node") return `Node: ${draft.nodes.find((n) => n.id === mapTarget.id)?.name ?? mapTarget.id}`;
    if (mapTarget.kind === "destination") return `Destination: ${draft.destinations.find((d) => d.id === mapTarget.id)?.name ?? mapTarget.id}`;
    return `Building: ${draft.buildings.find((b) => b.id === mapTarget.id)?.name ?? mapTarget.id}`;
  }, [draft, mapTarget]);

  // ---- Loading / error ----------------------------------------------------
  if (loading && !draft) {
    return (
      <div className="container-page py-10">
        <LoadingPanel label="Loading the mapping console…" />
      </div>
    );
  }
  if ((error && !draft) || !draft) {
    return (
      <div className="container-page py-10">
        <ErrorPanel title="Admin console unavailable" message={error ?? "Campus data could not be loaded."} onRetry={() => void reload()} />
      </div>
    );
  }

  const ctxValue: EditorContext = { draft, setDraft, issues, captureGps, gps };

  const statusCounts = STATUS_ORDER.map((status) => ({
    status,
    count: draft.buildings.filter((b) => b.status === status).length + draft.destinations.filter((d) => d.status === status).length,
  }));

  const unmappedDestinations = draft.destinations.filter((d) => !d.nodeId);
  const unassignedPhotos = draft.photos.filter((p) => p.status === "unassigned");

  return (
    <div className="container-page py-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Admin mapping console
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-white sm:text-4xl">Campus data studio</h1>
          <p className="muted mt-2 max-w-2xl">
            Map buildings, destinations, classrooms, walkway nodes and edges with honest evidence status. Changes are
            validated, backed up and saved to <code className="rounded bg-white/6 px-1 text-[12px]">data/campus.json</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty ? (
            <span className="badge border-amber-300/30 bg-amber-300/10 text-amber-200">
              <AlertTriangle className="h-3 w-3" aria-hidden /> Unsaved changes
            </span>
          ) : (
            <span className="badge border-emerald-400/25 bg-emerald-400/10 text-emerald-200">
              <CheckCircle2 className="h-3 w-3" aria-hidden /> All changes saved
            </span>
          )}
          <button type="button" onClick={handleReset} disabled={!dirty || saving} className="btn-secondary px-3.5 py-2 text-xs">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !dirty || errorCount > 0}
            className="btn-primary px-4 py-2 text-xs"
            title={errorCount > 0 ? "Fix validation errors before saving" : undefined}
          >
            <Save className="h-3.5 w-3.5" aria-hidden /> {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>

      {saveError ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="flex-1">{saveError}</p>
        </div>
      ) : null}
      {saveSuccess ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="flex-1">
            {saveSuccess} A backup of the previous dataset was kept in <code className="rounded bg-white/8 px-1">data/backups/</code>.
          </p>
        </div>
      ) : null}
      {errorCount > 0 ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="flex-1">
            {errorCount} validation error{errorCount === 1 ? "" : "s"} must be fixed before saving. Open{" "}
            <button type="button" onClick={() => setTab("overview")} className="cursor-pointer font-semibold underline underline-offset-2">
              Overview
            </button>{" "}
            to see them.
          </p>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="mt-6 flex gap-1.5 overflow-x-auto border-b border-white/8 pb-px no-scrollbar" role="tablist" aria-label="Admin sections">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          const badge =
            item.id === "overview" && summary.errors + summary.warnings > 0
              ? summary.errors + summary.warnings
              : item.id === "destinations" && unmappedDestinations.length > 0
                ? unmappedDestinations.length
                : item.id === "photos" && unassignedPhotos.length > 0
                  ? unassignedPhotos.length
                  : null;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-t-xl border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                active ? "border-sky-400 bg-sky-400/8 text-white" : "border-transparent text-mist-300 hover:bg-white/4 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {item.label}
              {badge !== null ? (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${item.id === "overview" && summary.errors > 0 ? "bg-rose-500/25 text-rose-100" : "bg-white/10 text-mist-200"}`}>
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-5" role="tabpanel">
        {/* ============================== OVERVIEW ============================== */}
        {tab === "overview" ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Buildings", value: draft.buildings.length, icon: Building2, note: `${draft.buildings.filter((b) => b.status === "verified").length} verified` },
                { label: "Destinations", value: draft.destinations.length, icon: MapPin, note: `${unmappedDestinations.length} not mapped` },
                { label: "Walkway nodes", value: draft.nodes.length, icon: Waypoints, note: `${draft.edges.length} edges` },
                { label: "Photos", value: draft.photos.length, icon: ImageIcon, note: `${unassignedPhotos.length} unassigned` },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="card flex items-center gap-3.5 p-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <p className="font-display text-2xl leading-none font-semibold text-white">{stat.value}</p>
                      <p className="mt-1 text-xs font-medium text-mist-200">{stat.label}</p>
                      <p className="text-[11px] text-mist-400">{stat.note}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="space-y-5">
                {/* Validation */}
                <section className="panel overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                        <ClipboardCheck className="h-4 w-4" aria-hidden />
                      </span>
                      <div>
                        <h2 className="font-display text-base font-semibold text-white">Validation</h2>
                        <p className="text-[11px] text-mist-400">Schema, references, connectivity and evidence checks</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="badge border-rose-400/30 bg-rose-500/10 text-rose-200">{summary.errors} error{summary.errors === 1 ? "" : "s"}</span>
                      <span className="badge border-amber-300/30 bg-amber-300/10 text-amber-200">{summary.warnings} warning{summary.warnings === 1 ? "" : "s"}</span>
                      <span className="badge border-white/12 bg-white/4 text-mist-200">{summary.infos} info</span>
                    </div>
                  </div>
                  {issues.length === 0 ? (
                    <div className="flex items-center gap-3 px-5 py-6 text-sm text-emerald-200">
                      <CheckCircle2 className="h-5 w-5" aria-hidden /> No issues found — the dataset is structurally clean.
                    </div>
                  ) : (
                    <ul className="max-h-[420px] divide-y divide-white/6 overflow-y-auto">
                      {issues.map((issue, index) => (
                        <li key={`${issue.code}-${issue.entityId ?? index}-${index}`} className="flex items-start gap-3 px-5 py-3 text-xs leading-relaxed">
                          <span
                            className={`mt-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                              issue.severity === "error"
                                ? "border-rose-400/30 bg-rose-500/15 text-rose-200"
                                : issue.severity === "warning"
                                  ? "border-amber-300/30 bg-amber-300/12 text-amber-200"
                                  : "border-white/10 bg-white/5 text-mist-300"
                            }`}
                          >
                            {issue.severity}
                          </span>
                          <span className="flex-1 text-mist-200">
                            {issue.message}
                            {issue.collection ? <span className="ml-1.5 font-mono text-[10px] text-mist-500">[{issue.collection}]</span> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Graph report */}
                {graph ? (
                  <section className="panel overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                          <GitBranch className="h-4 w-4" aria-hidden />
                        </span>
                        <div>
                          <h2 className="font-display text-base font-semibold text-white">Walkway graph & disconnected detection</h2>
                          <p className="text-[11px] text-mist-400">Nodes, edges, components and reachability</p>
                        </div>
                      </div>
                    </div>
                    <div className="grid gap-3 p-5 sm:grid-cols-3">
                      {[
                        { label: "Nodes", value: graph.nodeCount },
                        { label: "Edges", value: graph.edgeCount },
                        { label: "Connected groups", value: graph.componentCount, tone: graph.componentCount > 1 ? "text-amber-200" : "text-emerald-200" },
                        { label: "Isolated nodes", value: graph.isolatedNodeIds.length, tone: graph.isolatedNodeIds.length > 0 ? "text-amber-200" : "text-emerald-200" },
                        { label: "Broken edges", value: graph.brokenEdgeIds.length, tone: graph.brokenEdgeIds.length > 0 ? "text-rose-200" : "text-emerald-200" },
                        { label: "Unreachable places", value: graph.unreachableDestinationIds.length, tone: graph.unreachableDestinationIds.length > 0 ? "text-amber-200" : "text-emerald-200" },
                      ].map((item) => (
                        <div key={item.label} className="rounded-xl border border-white/8 bg-ink-950/40 px-3.5 py-3">
                          <p className={`font-display text-xl font-semibold ${item.tone ?? "text-white"}`}>{item.value}</p>
                          <p className="mt-0.5 text-[11px] text-mist-400">{item.label}</p>
                        </div>
                      ))}
                    </div>
                    {graph.components.length > 0 ? (
                      <div className="border-t border-white/8 px-5 py-4">
                        <p className="label">Connected components</p>
                        <ul className="space-y-2">
                          {graph.components.map((component, index) => (
                            <li key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2 text-xs">
                              <span className={`badge ${component.hasEntrance ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200" : "border-amber-300/25 bg-amber-300/10 text-amber-200"}`}>
                                Group {index + 1} · {component.size} node{component.size === 1 ? "" : "s"}
                              </span>
                              {component.hasEntrance ? <span className="text-mist-300">Includes a gate/entrance</span> : <span className="text-amber-200">No gate — students can&apos;t reach this group from the entrance</span>}
                              <span className="font-mono text-[10px] text-mist-500">{component.nodeIds.slice(0, 8).join(", ")}{component.size > 8 ? "…" : ""}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    <div className="flex flex-wrap gap-2 border-t border-white/8 px-5 py-3.5 text-[11px] text-mist-400">
                      <span>Restricted edges: {graph.restrictedEdgeCount}</span>
                      <span>·</span>
                      <span>Not step-free: {graph.inaccessibleEdgeCount}</span>
                      <span>·</span>
                      <span>Unmapped destinations: {graph.unmappedDestinations}</span>
                    </div>
                  </section>
                ) : null}

                {/* Quick links to unmapped / unassigned */}
                {unmappedDestinations.length > 0 ? (
                  <section className="panel p-5">
                    <h2 className="font-display flex items-center gap-2 text-base font-semibold text-white">
                      <MapPin className="h-4 w-4 text-amber-200" aria-hidden /> Destinations still waiting for a verified location
                    </h2>
                    <p className="muted mt-1.5 text-xs">
                      These places are visible to students with a “Not mapped” badge. Add a confirmed node and coordinates when you verify them on site.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {unmappedDestinations.map((destination) => (
                        <button
                          key={destination.id}
                          type="button"
                          onClick={() => setTab("destinations")}
                          className="chip"
                          title={`Open destinations tab to map ${destination.name}`}
                        >
                          {destination.name}
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>

              <aside className="space-y-4">
                <div className="panel p-5">
                  <h2 className="font-display text-base font-semibold text-white">Evidence status mix</h2>
                  <p className="mt-1 text-xs text-mist-400">Buildings + destinations by confidence level.</p>
                  <ul className="mt-4 space-y-2.5">
                    {statusCounts.map((item) => {
                      const meta = STATUS_META[item.status];
                      const Icon = meta.icon;
                      return (
                        <li key={item.status} className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2.5">
                          <span className={`grid h-8 w-8 place-items-center rounded-lg border ${meta.badgeClass}`}>
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-mist-100">{meta.label}</p>
                            <p className="mt-0.5 line-clamp-1 text-[10px] text-mist-400">{meta.description}</p>
                          </div>
                          <span className="font-display text-lg font-semibold text-white">{item.count}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="card p-4 text-xs leading-relaxed text-mist-300">
                  <p className="flex items-start gap-2">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                    <span>
                      <span className="font-semibold text-mist-100">Honesty rule: </span>
                      only mark something <StatusBadge status="verified" className="mx-0.5 align-middle" /> when it has been confirmed from a reliable source or on site.
                      Never guess room numbers, floors or building locations — leave them blank and unverified instead.
                    </span>
                  </p>
                </div>

                <div className="card p-4 text-xs leading-relaxed text-mist-300">
                  <p className="font-semibold text-mist-100">Dataset</p>
                  <dl className="mt-2 space-y-1.5">
                    <div className="flex justify-between gap-3">
                      <dt className="text-mist-400">Campus</dt>
                      <dd className="text-right text-mist-200">{draft.meta.campusName}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-mist-400">Last updated</dt>
                      <dd className="text-mist-200">{draft.meta.lastUpdated}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-mist-400">Landmarks</dt>
                      <dd className="text-mist-200">{draft.landmarks.length}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-mist-400">Categories</dt>
                      <dd className="text-mist-200">{draft.categories.length}</dd>
                    </div>
                  </dl>
                </div>
              </aside>
            </div>
          </div>
        ) : null}

        {tab === "buildings" ? <BuildingsEditor ctx={ctxValue} /> : null}
        {tab === "destinations" ? <DestinationsEditor ctx={ctxValue} /> : null}
        {tab === "nodes" ? <NodesEditor ctx={ctxValue} /> : null}
        {tab === "edges" ? <EdgesEditor ctx={ctxValue} /> : null}
        {tab === "photos" ? <PhotosEditor ctx={ctxValue} /> : null}
        {tab === "qrCheckpoints" ? <QrCheckpointsEditor ctx={ctxValue} /> : null}

        {/* ============================== MAP PREVIEW ============================== */}
        {tab === "map" ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 py-3 sm:px-5">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">Live map preview & coordinate picker</h2>
                  <p className="text-[11px] text-mist-400">{targetLabel}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => setMapPickEnabled((value) => !value)} className={`chip ${mapPickEnabled ? "chip-active" : ""}`} aria-pressed={mapPickEnabled}>
                    <Crosshair className="h-3.5 w-3.5" aria-hidden /> Click-to-place {mapPickEnabled ? "on" : "off"}
                  </button>
                </div>
              </div>
              <div className="relative h-[440px] w-full sm:h-[560px] lg:h-[640px]">
                <CampusMap2D
                  data={draft}
                  className="h-full w-full"
                  selectedBuildingId={mapTarget?.kind === "building" ? mapTarget.id : null}
                  selectedDestinationId={mapTarget?.kind === "destination" ? mapTarget.id : null}
                  pickMode={mapPickEnabled}
                  onPick={applyPickToTarget}
                  showGraph={showGraph}
                  showNodes={showNodes}
                  showDestinations={showDestinations}
                  focusPoint={mapFocus}
                  userPosition={lastPick}
                />
                {lastPick ? (
                  <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-xl border border-white/12 bg-ink-950/85 px-3 py-2 text-[11px] text-mist-200 backdrop-blur">
                    Last picked: <span className="font-mono text-sky-200">{lastPick[0].toFixed(6)}, {lastPick[1].toFixed(6)}</span>
                  </div>
                ) : null}
              </div>
            </section>

            <aside className="space-y-4">
              <div className="panel p-5">
                <h3 className="font-display text-sm font-semibold text-white">Place a coordinate</h3>
                <p className="mt-1 text-xs leading-relaxed text-mist-400">
                  Pick a target, then click the map to move it there. Or use “Use my GPS” inside the editors to capture the
                  exact spot where you are standing.
                </p>

                <label className="label mt-4" htmlFor="admin-map-target">
                  Coordinate target
                </label>
                <select
                  id="admin-map-target"
                  className="input"
                  value={mapTarget ? `${mapTarget.kind}:${mapTarget.id}` : ""}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (!raw) {
                      setMapTarget(null);
                      return;
                    }
                    const [kind, ...rest] = raw.split(":");
                    setMapTarget({ kind: kind as "node" | "destination" | "building", id: rest.join(":") });
                  }}
                >
                  <option value="">— No target (just pick coordinates) —</option>
                  <optgroup label="Nodes">
                    {draft.nodes.map((node) => (
                      <option key={node.id} value={`node:${node.id}`}>
                        {node.name} ({node.status})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Destinations">
                    {draft.destinations.map((destination) => (
                      <option key={destination.id} value={`destination:${destination.id}`}>
                        {destination.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Buildings (moves centre + footprint)">
                    {draft.buildings.map((building) => (
                      <option key={building.id} value={`building:${building.id}`}>
                        {building.name}
                      </option>
                    ))}
                  </optgroup>
                </select>

                <div className="mt-4 space-y-2.5">
                  <Toggle checked={showGraph} onChange={setShowGraph} label="Show walkway graph" description="Edges drawn between nodes." />
                  <Toggle checked={showNodes} onChange={setShowNodes} label="Show walkway nodes" description="Junctions, gates and entrances." />
                  <Toggle checked={showDestinations} onChange={setShowDestinations} label="Show destination pins" description="Mapped and unmapped places." />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    captureGps((lng, lat) => {
                      applyPickToTarget([lng, lat]);
                    })
                  }
                  disabled={gps.status === "requesting"}
                  className="btn-primary mt-4 w-full py-2.5 text-xs"
                >
                  <Crosshair className="h-3.5 w-3.5" aria-hidden /> {gps.status === "requesting" ? "Locating…" : "Capture my GPS as picked point"}
                </button>
                {gps.message ? (
                  <p className={`mt-2 text-[11px] leading-relaxed ${gps.status === "error" ? "text-amber-200" : gps.status === "ok" ? "text-emerald-300" : "text-mist-300"}`} role={gps.status === "error" ? "alert" : "status"}>
                    {gps.message}
                  </p>
                ) : null}
              </div>

              {mapTarget?.kind === "node" ? (
                <div className="card p-4 text-xs leading-relaxed text-mist-300">
                  <p className="font-semibold text-mist-100">Moving a node</p>
                  <p className="mt-1">
                    {(() => {
                      const node = draft.nodes.find((n) => n.id === mapTarget.id);
                      if (!node) return "Node not found.";
                      const linked = draft.destinations.filter((d) => d.nodeId === node.id).map((d) => d.name);
                      return (
                        <>
                          Coordinates: <span className="font-mono text-sky-200">{node.coordinates[0].toFixed(6)}, {node.coordinates[1].toFixed(6)}</span>.
                          {linked.length > 0 ? ` Used by ${linked.join(", ")}.` : " Not used by any destination yet."}
                        </>
                      );
                    })()}
                  </p>
                </div>
              ) : null}

              {mapTarget?.kind === "destination" ? (
                <div className="card p-4 text-xs leading-relaxed text-mist-300">
                  <p className="font-semibold text-mist-100">Moving a destination pin</p>
                  <p className="mt-1">
                    This sets the destination&apos;s own coordinates. Routing still uses its linked node — update the node too if the
                    entrance moved.
                  </p>
                </div>
              ) : null}

              <div className="card p-4 text-xs leading-relaxed text-mist-300">
                <p className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                  <span>
                    The dashed outline is the campus boundary from OpenStreetMap way {draft.meta.osmWayId}. Buildings with estimated
                    footprints are still approximate until surveyed on site.
                  </span>
                </p>
              </div>
            </aside>
          </div>
        ) : null}

        {/* ============================== GEOJSON ============================== */}
        {tab === "geojson" ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="panel p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                  <Download className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-white">Export GeoJSON</h2>
                  <p className="text-[11px] text-mist-400">EPSG:4326 · boundary, buildings, nodes, edges and destinations</p>
                </div>
              </div>
              <p className="muted mt-4 text-xs leading-relaxed">
                Download the current draft as a standard GeoJSON FeatureCollection. Every feature carries a{" "}
                <code className="rounded bg-white/6 px-1">campuslyType</code> property so it can be imported back later or opened
                in QGIS, geojson.io or ArcGIS.
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={handleExport} className="btn-primary py-2.5 text-xs">
                  <Download className="h-4 w-4" aria-hidden /> Download GeoJSON
                </button>
                <button type="button" onClick={() => void handleCopy()} className="btn-secondary py-2.5 text-xs">
                  <FileJson className="h-4 w-4" aria-hidden /> {copied ? "Copied!" : "Copy to clipboard"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => downloadFile("campusly-geojson-template.geojson", JSON.stringify(geojsonTemplate(), null, 2), "application/geo+json")}
                className="btn-ghost mt-2 w-full py-2 text-xs"
              >
                <Download className="h-3.5 w-3.5" aria-hidden /> Download starter template
              </button>

              <div className="mt-5 rounded-2xl border border-white/8 bg-ink-950/50 p-4">
                <p className="label">Feature counts in this draft</p>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    ["Boundary", 1],
                    ["Buildings", draft.buildings.length],
                    ["Nodes", draft.nodes.length],
                    ["Edges", draft.edges.filter((edge) => draft.nodes.some((n) => n.id === edge.from) && draft.nodes.some((n) => n.id === edge.to)).length],
                    ["Destinations", draft.destinations.length],
                  ].map(([label, count]) => (
                    <div key={String(label)} className="flex items-center justify-between gap-2 rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2">
                      <dt className="text-mist-400">{label}</dt>
                      <dd className="font-semibold text-mist-100">{count}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            <section className="panel p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                  <Upload className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-white">Import GeoJSON</h2>
                  <p className="text-[11px] text-mist-400">Merges into the current draft — nothing is saved until you press Save</p>
                </div>
              </div>
              <p className="muted mt-4 text-xs leading-relaxed">
                Features with a matching <code className="rounded bg-white/6 px-1">id</code> update the existing item; new IDs are
                added. Invalid features are skipped and reported. The whole import is validated before you save.
              </p>

              <label className="btn-secondary mt-4 w-full cursor-pointer py-2.5 text-xs">
                <Upload className="h-4 w-4" aria-hidden /> Choose a .geojson / .json file
                <input
                  type="file"
                  accept=".geojson,.json,application/geo+json,application/json"
                  className="sr-only"
                  onChange={(event) => {
                    handleImportFile(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </label>

              <label className="label mt-4" htmlFor="admin-geojson-paste">
                Or paste GeoJSON
              </label>
              <textarea
                id="admin-geojson-paste"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                placeholder='{"type":"FeatureCollection","features":[…]}'
                className="input min-h-36 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={() => handleImportText(importText)}
                disabled={!importText.trim()}
                className="btn-primary mt-3 w-full py-2.5 text-xs"
              >
                <Upload className="h-4 w-4" aria-hidden /> Import pasted GeoJSON
              </button>

              {importError ? (
                <p className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-xs leading-relaxed text-rose-100" role="alert">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {importError}
                </p>
              ) : null}
              {importSummary ? (
                <div className="mt-3 rounded-xl border border-sky-300/20 bg-sky-400/[0.06] p-3.5 text-xs" role="status">
                  <p className="font-semibold text-sky-100">
                    Import result: {importSummary.added} added · {importSummary.updated} updated · {importSummary.skipped} skipped
                  </p>
                  {importSummary.messages.length > 0 ? (
                    <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-[11px] leading-relaxed text-mist-300">
                      {importSummary.messages.map((message, index) => (
                        <li key={index}>• {message}</li>
                      ))}
                    </ul>
                  ) : null}
                  {importSummary.added + importSummary.updated > 0 ? (
                    <p className="mt-2 text-[11px] text-mist-300">Review the changes, then press “Save changes” in the header to persist them.</p>
                  ) : null}
                </div>
              ) : null}
            </section>

            <section className="panel p-5 lg:col-span-2">
              <h2 className="font-display text-base font-semibold text-white">How the import/export works</h2>
              <div className="mt-4 grid gap-4 text-xs leading-relaxed text-mist-300 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                  <p className="font-semibold text-mist-100">1 · Export a backup first</p>
                  <p className="mt-1.5">Download the current dataset so you can always compare or restore it. Saving in Admin also keeps a timestamped backup in data/backups/.</p>
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                  <p className="font-semibold text-mist-100">2 · Edit in your GIS tool</p>
                  <p className="mt-1.5">Open the file in QGIS or geojson.io, adjust building footprints or node points, and keep the campuslyType and id properties intact.</p>
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                  <p className="font-semibold text-mist-100">3 · Import, validate, save</p>
                  <p className="mt-1.5">Import the edited file. Check the Overview tab for errors or disconnected walkways, then save. Students see the update on their next page load.</p>
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </div>

      {/* Sticky footer on small screens */}
      <div className="mt-8 flex flex-col gap-2 rounded-2xl border border-white/8 bg-ink-950/60 p-4 text-xs text-mist-400 sm:flex-row sm:items-center sm:justify-between">
        <p>
          {draft.buildings.length} buildings · {draft.destinations.length} destinations · {draft.nodes.length} nodes · {draft.edges.length} walkways · {draft.photos.length} photos
          {lastPick ? ` · last picked ${lastPick[0].toFixed(5)}, ${lastPick[1].toFixed(5)}` : ""}
        </p>
        <p className="text-mist-500">
          Longest edge check: {(() => {
            const nodeMap = new Map(draft.nodes.map((n) => [n.id, n]));
            const longest = draft.edges.reduce((max, edge) => {
              const a = nodeMap.get(edge.from);
              const b = nodeMap.get(edge.to);
              if (!a || !b) return max;
              const distance = edge.distanceMeters ?? 0;
              return Math.max(max, distance);
            }, 0);
            return longest > 0 ? `${formatDistance(longest)} recorded` : "auto-computed from coordinates";
          })()}
        </p>
      </div>
    </div>
  );
}
