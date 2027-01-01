"use client";

import {
  AlertTriangle,
  Check,
  Crosshair,
  ImageOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Photo, StatusBadge, Toggle } from "@/components/ui/Primitives";
import {
  cascadeDelete,
  centroidOf,
  listToText,
  linesToText,
  newBuilding,
  newDestination,
  newEdge,
  newNode,
  newQrCheckpoint,
  parseList,
  squareAround,
  updateItem,
} from "@/lib/admin-helpers";
import { formatDistance, haversineMeters, polylineLength } from "@/lib/geo";
import { STATUS_ORDER, STATUS_META } from "@/lib/categories";
import type {
  Building,
  CampusData,
  CampusPhoto,
  CategoryId,
  Destination,
  GraphEdge,
  GraphNode,
  LngLat,
  PathType,
  QrCheckpoint,
  VerificationStatus,
} from "@/lib/types";
import type { ValidationIssue } from "@/lib/validation";

export interface GpsCaptureState {
  status: "idle" | "requesting" | "ok" | "error";
  message: string | null;
  accuracy: number | null;
}

export interface EditorContext {
  draft: CampusData;
  setDraft: (updater: (draft: CampusData) => CampusData) => void;
  issues: ValidationIssue[];
  captureGps: (onPoint: (lng: number, lat: number, accuracy: number) => void) => void;
  gps: GpsCaptureState;
}

// ---------- Shared field primitives ----------

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] leading-relaxed text-mist-500">{hint}</span> : null}
    </label>
  );
}

export function EntityIssues({ issues, entityId }: { issues: ValidationIssue[]; entityId: string }) {
  const own = issues.filter((issue) => issue.entityId === entityId);
  if (own.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {own.map((issue, index) => (
        <li
          key={`${issue.code}-${index}`}
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
            issue.severity === "error"
              ? "border-rose-400/30 bg-rose-500/10 text-rose-100"
              : issue.severity === "warning"
                ? "border-amber-300/25 bg-amber-300/8 text-amber-100"
                : "border-white/8 bg-white/[0.03] text-mist-300"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}

function LngLatInputs({
  value,
  onChange,
  ctx,
  allowEmpty = false,
  onGpsLabel = "Use my GPS",
}: {
  value: LngLat | null;
  onChange: (next: LngLat | null) => void;
  ctx: EditorContext;
  allowEmpty?: boolean;
  onGpsLabel?: string;
}) {
  const lng = value?.[0] ?? "";
  const lat = value?.[1] ?? "";
  const setLng = (raw: string) => {
    const next = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(next)) {
      if (allowEmpty) onChange(null);
      return;
    }
    onChange([next, typeof lat === "number" && Number.isFinite(lat) ? lat : ctx.draft.meta.mapCenter[1]]);
  };
  const setLat = (raw: string) => {
    const next = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(next)) {
      if (allowEmpty) onChange(null);
      return;
    }
    onChange([typeof lng === "number" && Number.isFinite(lng) ? lng : ctx.draft.meta.mapCenter[0], next]);
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Longitude">
          <input
            type="number"
            step="0.000001"
            className="input"
            value={lng}
            placeholder={allowEmpty ? "Not set" : "74.37855"}
            onChange={(event) => setLng(event.target.value)}
          />
        </Field>
        <Field label="Latitude">
          <input
            type="number"
            step="0.000001"
            className="input"
            value={lat}
            placeholder={allowEmpty ? "Not set" : "31.53304"}
            onChange={(event) => setLat(event.target.value)}
          />
        </Field>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            ctx.captureGps((nextLng, nextLat) => onChange([Number(nextLng.toFixed(6)), Number(nextLat.toFixed(6))]))
          }
          disabled={ctx.gps.status === "requesting"}
          className="btn-secondary px-3 py-1.5 text-xs"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden />
          {ctx.gps.status === "requesting" ? "Locating…" : onGpsLabel}
        </button>
        {allowEmpty && value ? (
          <button type="button" onClick={() => onChange(null)} className="btn-ghost px-3 py-1.5 text-xs">
            Clear coordinates
          </button>
        ) : null}
        {ctx.gps.status === "ok" && ctx.gps.accuracy !== null ? (
          <span className="text-[11px] text-emerald-300">GPS fix ±{Math.round(ctx.gps.accuracy)} m</span>
        ) : null}
      </div>
      {ctx.gps.status === "error" && ctx.gps.message ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200" role="alert">
          {ctx.gps.message}
        </p>
      ) : null}
    </div>
  );
}

function StatusSelect({ value, onChange }: { value: VerificationStatus; onChange: (next: VerificationStatus) => void }) {
  return (
    <select className="input" value={value} onChange={(event) => onChange(event.target.value as VerificationStatus)}>
      {STATUS_ORDER.map((status) => (
        <option key={status} value={status}>
          {STATUS_META[status].label} — {STATUS_META[status].description}
        </option>
      ))}
    </select>
  );
}

function PhotoChecklist({
  photos,
  selected,
  onChange,
}: {
  photos: CampusPhoto[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-white/8 bg-ink-950/40 p-2 sm:grid-cols-2">
      {photos.map((photo) => {
        const checked = selected.includes(photo.id);
        return (
          <label key={photo.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-mist-200 hover:bg-white/5">
            <input
              type="checkbox"
              className="accent-sky-400"
              checked={checked}
              onChange={() => onChange(checked ? selected.filter((id) => id !== photo.id) : [...selected, photo.id])}
            />
            <span className="truncate">{photo.title}</span>
          </label>
        );
      })}
    </div>
  );
}

function ListPane({
  title,
  count,
  search,
  onSearch,
  onAdd,
  addLabel,
  children,
}: {
  title: string;
  count: number;
  search: string;
  onSearch: (value: string) => void;
  onAdd: () => void;
  addLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="panel flex max-h-[760px] flex-col overflow-hidden">
      <div className="border-b border-white/8 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-white">
            {title} <span className="text-mist-400">({count})</span>
          </h3>
          <button type="button" onClick={onAdd} className="btn-primary px-3 py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" aria-hidden /> {addLabel}
          </button>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-mist-400" aria-hidden />
          <input
            type="text"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={`Filter ${title.toLowerCase()}…`}
            className="input py-2 pl-8 text-xs"
            aria-label={`Filter ${title}`}
          />
        </div>
      </div>
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">{children}</div>
    </div>
  );
}

function ListRow({
  active,
  onClick,
  title,
  subtitle,
  status,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  subtitle: string;
  status: VerificationStatus;
}) {
  const meta = STATUS_META[status];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
        active ? "border-sky-300/45 bg-sky-400/12" : "border-transparent hover:border-white/10 hover:bg-white/4"
      }`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-xs font-semibold ${active ? "text-white" : "text-mist-100"}`}>{title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-mist-400">{subtitle}</span>
      </span>
    </button>
  );
}

function DeleteButton({ onDelete, label }: { onDelete: () => void; label: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="btn-danger px-3 py-1.5 text-xs">
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-100">
      {label}
      <button type="button" onClick={onDelete} className="cursor-pointer font-bold text-rose-200 underline underline-offset-2">
        Yes, delete
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="cursor-pointer text-mist-300 underline underline-offset-2">
        Cancel
      </button>
    </span>
  );
}

// =================== BUILDINGS ===================

export function BuildingsEditor({ ctx }: { ctx: EditorContext }) {
  const { draft, setDraft, issues } = ctx;
  const [selectedId, setSelectedId] = useState<string | null>(draft.buildings[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const building = draft.buildings.find((b) => b.id === selectedId) ?? null;
  const filtered = draft.buildings.filter((b) =>
    `${b.name} ${b.shortName} ${b.id} ${b.status}`.toLowerCase().includes(search.toLowerCase()),
  );

  const patch = (changes: Partial<Building>) => {
    if (!building) return;
    setDraft((current) => ({ ...current, buildings: updateItem(current.buildings, building.id, changes) }));
  };

  const add = () => {
    const created = newBuilding(draft.meta.mapCenter, draft.buildings.map((b) => b.id));
    setDraft((current) => ({ ...current, buildings: [...current.buildings, created] }));
    setSelectedId(created.id);
  };

  const remove = () => {
    if (!building) return;
    setDraft((current) => cascadeDelete(current, "buildings", building.id));
    setSelectedId(null);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ListPane title="Buildings" count={draft.buildings.length} search={search} onSearch={setSearch} onAdd={add} addLabel="Add">
        {filtered.map((item) => (
          <ListRow
            key={item.id}
            active={item.id === selectedId}
            onClick={() => setSelectedId(item.id)}
            title={item.name}
            subtitle={`${item.shortName} · ${item.floors} floor${item.floors > 1 ? "s" : ""} · ${item.id}`}
            status={item.status}
          />
        ))}
        {filtered.length === 0 ? <p className="px-3 py-6 text-center text-xs text-mist-400">No buildings match.</p> : null}
      </ListPane>

      {building ? (
        <div className="panel space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">{building.name}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-mist-400">id: {building.id} · 3D height {building.heightMeters} m</p>
            </div>
            <DeleteButton onDelete={remove} label="Delete this building? Linked destinations and photos will be unlinked." />
          </div>

          <EntityIssues issues={issues} entityId={building.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input className="input" value={building.name} onChange={(event) => patch({ name: event.target.value })} />
            </Field>
            <Field label="Short name (shown on the 3D model)">
              <input className="input" value={building.shortName} onChange={(event) => patch({ shortName: event.target.value })} />
            </Field>
            <Field label="Category">
              <select className="input" value={building.category} onChange={(event) => patch({ category: event.target.value as CategoryId })}>
                {draft.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Evidence status">
              <StatusSelect value={building.status} onChange={(status) => patch({ status })} />
            </Field>
            <Field label="Height (metres, 3D model)" hint="Schematic — not a measured height.">
              <input
                type="number"
                min={3}
                max={60}
                className="input"
                value={building.heightMeters}
                onChange={(event) => patch({ heightMeters: Number(event.target.value) || 0 })}
              />
            </Field>
            <Field label="Floors">
              <input
                type="number"
                min={1}
                max={20}
                className="input"
                value={building.floors}
                onChange={(event) => patch({ floors: Math.round(Number(event.target.value) || 1) })}
              />
            </Field>
          </div>

          <Field label="Description">
            <textarea className="input min-h-20" value={building.description} onChange={(event) => patch({ description: event.target.value })} />
          </Field>

          <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
            <p className="label">Map position (building centre)</p>
            <LngLatInputs value={building.center} onChange={(center) => center && patch({ center })} ctx={ctx} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => patch({ center: centroidOf(building.footprint) })}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                Centre from footprint
              </button>
              <button
                type="button"
                onClick={() => {
                  const dx = building.center[0] - centroidOf(building.footprint)[0];
                  const dy = building.center[1] - centroidOf(building.footprint)[1];
                  patch({
                    footprint: building.footprint.map(([lng, lat]) => [Number((lng + dx).toFixed(6)), Number((lat + dy).toFixed(6))] as LngLat),
                  });
                }}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                Move footprint to centre
              </button>
              <button
                type="button"
                onClick={() => patch({ footprint: squareAround(building.center, 14) })}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                Reset footprint to 28 m square
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="label mb-0">Footprint vertices ({building.footprint.length})</p>
              <button
                type="button"
                onClick={() => {
                  const last = building.footprint[building.footprint.length - 1] ?? building.center;
                  patch({ footprint: [...building.footprint, [Number((last[0] + 0.00012).toFixed(6)), Number((last[1] + 0.00005).toFixed(6))]] });
                }}
                className="btn-secondary px-2.5 py-1 text-[11px]"
              >
                <Plus className="h-3 w-3" aria-hidden /> Add vertex
              </button>
            </div>
            <p className="mt-1 mb-3 text-[11px] text-mist-500">
              Vertices form the extruded 3D shape. Keep them in order around the building outline (clockwise or counter-clockwise).
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {building.footprint.map((point, index) => (
                <div key={index} className="flex items-end gap-2 rounded-xl border border-white/8 bg-ink-950/40 p-2.5">
                  <div className="grid flex-1 grid-cols-2 gap-1.5">
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-semibold tracking-wider text-mist-500 uppercase">Lng {index + 1}</span>
                      <input
                        type="number"
                        step="0.000001"
                        className="input px-2 py-1.5 text-xs"
                        value={point[0]}
                        onChange={(event) => {
                          const next = building.footprint.map((p, i) => (i === index ? ([Number(event.target.value), p[1]] as LngLat) : p));
                          patch({ footprint: next });
                        }}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-semibold tracking-wider text-mist-500 uppercase">Lat {index + 1}</span>
                      <input
                        type="number"
                        step="0.000001"
                        className="input px-2 py-1.5 text-xs"
                        value={point[1]}
                        onChange={(event) => {
                          const next = building.footprint.map((p, i) => (i === index ? ([p[0], Number(event.target.value)] as LngLat) : p));
                          patch({ footprint: next });
                        }}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => patch({ footprint: building.footprint.filter((_, i) => i !== index) })}
                    disabled={building.footprint.length <= 3}
                    className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-white/10 text-mist-400 transition hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-30"
                    aria-label={`Remove vertex ${index + 1}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Facilities (one per line or comma-separated)">
              <textarea
                className="input min-h-24"
                value={linesToText(building.facilities)}
                onChange={(event) => patch({ facilities: parseList(event.target.value) })}
              />
            </Field>
            <Field label="Search tags / keywords (comma-separated)">
              <textarea
                className="input min-h-24"
                value={listToText(building.tags)}
                onChange={(event) => patch({ tags: parseList(event.target.value) })}
              />
            </Field>
          </div>

          <div>
            <p className="label">Photos shown for this building</p>
            <PhotoChecklist photos={draft.photos} selected={building.photoIds} onChange={(photoIds) => patch({ photoIds })} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source / evidence">
              <textarea className="input min-h-20" value={building.source} onChange={(event) => patch({ source: event.target.value })} />
            </Field>
            <Field label="Internal note">
              <textarea className="input min-h-20" value={building.notes} onChange={(event) => patch({ notes: event.target.value })} />
            </Field>
          </div>
        </div>
      ) : (
        <div className="panel grid min-h-[240px] place-items-center p-8 text-center text-sm text-mist-400">
          Select a building on the left, or add a new one.
        </div>
      )}
    </div>
  );
}

// =================== DESTINATIONS ===================

export function DestinationsEditor({ ctx }: { ctx: EditorContext }) {
  const { draft, setDraft, issues } = ctx;
  const [selectedId, setSelectedId] = useState<string | null>(draft.destinations[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [onlyUnmapped, setOnlyUnmapped] = useState(false);
  const destination = draft.destinations.find((d) => d.id === selectedId) ?? null;
  const filtered = draft.destinations.filter((d) => {
    if (onlyUnmapped && d.nodeId) return false;
    return `${d.name} ${d.category} ${d.id} ${d.roomNumber ?? ""} ${d.status}`.toLowerCase().includes(search.toLowerCase());
  });

  const patch = (changes: Partial<Destination>) => {
    if (!destination) return;
    setDraft((current) => ({ ...current, destinations: updateItem(current.destinations, destination.id, changes) }));
  };

  const add = () => {
    const created = newDestination(draft.destinations.map((d) => d.id));
    setDraft((current) => ({ ...current, destinations: [...current.destinations, created] }));
    setSelectedId(created.id);
  };

  const remove = () => {
    if (!destination) return;
    setDraft((current) => cascadeDelete(current, "destinations", destination.id));
    setSelectedId(null);
  };

  const node = destination?.nodeId ? draft.nodes.find((n) => n.id === destination.nodeId) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ListPane title="Destinations" count={draft.destinations.length} search={search} onSearch={setSearch} onAdd={add} addLabel="Add">
        <label className="mb-2 flex cursor-pointer items-center gap-2 px-2 text-[11px] text-mist-300">
          <input type="checkbox" className="accent-sky-400" checked={onlyUnmapped} onChange={(event) => setOnlyUnmapped(event.target.checked)} />
          Show only unmapped destinations
        </label>
        {filtered.map((item) => (
          <ListRow
            key={item.id}
            active={item.id === selectedId}
            onClick={() => setSelectedId(item.id)}
            title={item.name}
            subtitle={`${item.nodeId ? "Mapped" : "Not mapped"} · ${item.category}${item.roomNumber ? ` · Room ${item.roomNumber}` : ""}`}
            status={item.status}
          />
        ))}
        {filtered.length === 0 ? <p className="px-3 py-6 text-center text-xs text-mist-400">No destinations match.</p> : null}
      </ListPane>

      {destination ? (
        <div className="panel space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">{destination.name}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-mist-400">id: {destination.id}</p>
            </div>
            <DeleteButton onDelete={remove} label="Delete this destination? Photos will be unlinked." />
          </div>

          <EntityIssues issues={issues} entityId={destination.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input className="input" value={destination.name} onChange={(event) => patch({ name: event.target.value })} />
            </Field>
            <Field label="Category">
              <select className="input" value={destination.category} onChange={(event) => patch({ category: event.target.value as CategoryId })}>
                {draft.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Evidence status">
              <StatusSelect value={destination.status} onChange={(status) => patch({ status })} />
            </Field>
            <Field label="Building (optional)">
              <select
                className="input"
                value={destination.buildingId ?? ""}
                onChange={(event) => patch({ buildingId: event.target.value || null })}
              >
                <option value="">— None (outdoor / standalone) —</option>
                {draft.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Classroom / room number" hint="Leave blank unless verified. Never guess a room number.">
              <input
                className="input"
                value={destination.roomNumber ?? ""}
                placeholder="e.g. 204 (only if verified)"
                onChange={(event) => patch({ roomNumber: event.target.value || null })}
              />
            </Field>
            <Field label="Floor" hint="Free text, e.g. “Ground floor” or “2nd floor”.">
              <input
                className="input"
                value={destination.floor ?? ""}
                placeholder="Only if verified"
                onChange={(event) => patch({ floor: event.target.value || null })}
              />
            </Field>
          </div>

          <Field label="Description">
            <textarea className="input min-h-20" value={destination.description} onChange={(event) => patch({ description: event.target.value })} />
          </Field>

          <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
            <p className="label">Map location</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Route target node" hint="The router walks to this node. Leave as “Not mapped” to keep the place non-navigable.">
                <select
                  className="input"
                  value={destination.nodeId ?? ""}
                  onChange={(event) => patch({ nodeId: event.target.value || null })}
                >
                  <option value="">— Not mapped (no route) —</option>
                  {draft.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.type.replace("_", " ")}, {n.status})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Linked node status">
                <div className="rounded-xl border border-white/8 bg-ink-950/50 px-3.5 py-2.5 text-xs text-mist-300">
                  {node ? (
                    <>
                      <span className="font-semibold text-mist-100">{node.name}</span> · {STATUS_META[node.status].label} ·{" "}
                      {node.accessible ? "accessible" : "not accessible"} · {node.coordinates[1].toFixed(5)}° N, {node.coordinates[0].toFixed(5)}° E
                    </>
                  ) : (
                    "No node linked — students will see “not mapped” and no route button."
                  )}
                </div>
              </Field>
            </div>
            <div className="mt-4">
              <LngLatInputs
                value={destination.coordinates}
                onChange={(coordinates) => patch({ coordinates })}
                ctx={ctx}
                allowEmpty
                onGpsLabel="Capture location with GPS"
              />
              <p className="mt-1.5 text-[11px] text-mist-500">
                Coordinates are optional when a node is linked (the node is used for routing and map pins). GPS capture is
                handy for recording a real entrance on site — keep status honest.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Search keywords (comma-separated)" hint="Include abbreviations students might type, e.g. “hbs, cs lab, computer”.">
              <textarea
                className="input min-h-24"
                value={listToText(destination.keywords)}
                onChange={(event) => patch({ keywords: parseList(event.target.value) })}
              />
            </Field>
            <Field label="Verified facts (one per line)" hint="Only facts backed by a source or photo.">
              <textarea
                className="input min-h-24"
                value={linesToText(destination.verifiedFacts)}
                onChange={(event) => patch({ verifiedFacts: parseList(event.target.value) })}
              />
            </Field>
          </div>

          <div>
            <p className="label">Photos shown for this destination</p>
            <PhotoChecklist photos={draft.photos} selected={destination.photoIds} onChange={(photoIds) => patch({ photoIds })} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source / evidence">
              <textarea className="input min-h-20" value={destination.source} onChange={(event) => patch({ source: event.target.value })} />
            </Field>
            <Field label="Internal note">
              <textarea className="input min-h-20" value={destination.notes} onChange={(event) => patch({ notes: event.target.value })} />
            </Field>
          </div>
        </div>
      ) : (
        <div className="panel grid min-h-[240px] place-items-center p-8 text-center text-sm text-mist-400">
          Select a destination on the left, or add a new one.
        </div>
      )}
    </div>
  );
}

// =================== NODES ===================

export function NodesEditor({ ctx }: { ctx: EditorContext }) {
  const { draft, setDraft, issues } = ctx;
  const [selectedId, setSelectedId] = useState<string | null>(draft.nodes[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const node = draft.nodes.find((n) => n.id === selectedId) ?? null;
  const filtered = draft.nodes.filter((n) => `${n.name} ${n.type} ${n.id} ${n.status}`.toLowerCase().includes(search.toLowerCase()));

  const patch = (changes: Partial<GraphNode>) => {
    if (!node) return;
    setDraft((current) => ({ ...current, nodes: updateItem(current.nodes, node.id, changes) }));
  };

  const add = () => {
    const created = newNode(draft.meta.mapCenter, draft.nodes.map((n) => n.id));
    setDraft((current) => ({ ...current, nodes: [...current.nodes, created] }));
    setSelectedId(created.id);
  };

  const remove = () => {
    if (!node) return;
    setDraft((current) => cascadeDelete(current, "nodes", node.id));
    setSelectedId(null);
  };

  const connectedEdges = node ? draft.edges.filter((e) => e.from === node.id || e.to === node.id) : [];
  const linkedDestinations = node ? draft.destinations.filter((d) => d.nodeId === node.id) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ListPane title="Walkway nodes" count={draft.nodes.length} search={search} onSearch={setSearch} onAdd={add} addLabel="Add">
        {filtered.map((item) => (
          <ListRow
            key={item.id}
            active={item.id === selectedId}
            onClick={() => setSelectedId(item.id)}
            title={item.name}
            subtitle={`${item.type.replace("_", " ")} · ${item.accessible ? "accessible" : "not accessible"} · ${item.id}`}
            status={item.status}
          />
        ))}
        {filtered.length === 0 ? <p className="px-3 py-6 text-center text-xs text-mist-400">No nodes match.</p> : null}
      </ListPane>

      {node ? (
        <div className="panel space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">{node.name}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-mist-400">
                id: {node.id} · {connectedEdges.length} walkway{connectedEdges.length === 1 ? "" : "s"} · {linkedDestinations.length} destination
                {linkedDestinations.length === 1 ? "" : "s"}
              </p>
            </div>
            <DeleteButton onDelete={remove} label="Delete this node? Its walkways will be removed and destinations unmapped." />
          </div>

          <EntityIssues issues={issues} entityId={node.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input className="input" value={node.name} onChange={(event) => patch({ name: event.target.value })} />
            </Field>
            <Field label="Node type">
              <select className="input" value={node.type} onChange={(event) => patch({ type: event.target.value as GraphNode["type"] })}>
                {(["gate", "junction", "building_entrance", "landmark", "destination", "service"] as const).map((type) => (
                  <option key={type} value={type}>
                    {type.replace("_", " ")}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Evidence status">
              <StatusSelect value={node.status} onChange={(status) => patch({ status })} />
            </Field>
            <div className="flex items-end pb-1">
              <Toggle
                checked={node.accessible}
                onChange={(accessible) => patch({ accessible })}
                label="Step-free access at this node"
                description="Accessible routing only uses nodes flagged accessible."
              />
            </div>
          </div>

          <Field label="Description">
            <textarea className="input min-h-16" value={node.description} onChange={(event) => patch({ description: event.target.value })} />
          </Field>

          <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
            <p className="label">Coordinates (capture on site with GPS, or type them)</p>
            <LngLatInputs value={node.coordinates} onChange={(coordinates) => coordinates && patch({ coordinates })} ctx={ctx} />
          </div>

          {linkedDestinations.length > 0 ? (
            <p className="text-xs text-mist-300">
              <span className="font-semibold text-mist-100">Used by: </span>
              {linkedDestinations.map((d) => d.name).join(", ")}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="panel grid min-h-[240px] place-items-center p-8 text-center text-sm text-mist-400">
          Select a node on the left, or add a new one.
        </div>
      )}
    </div>
  );
}

// =================== EDGES ===================

export function EdgesEditor({ ctx }: { ctx: EditorContext }) {
  const { draft, setDraft, issues } = ctx;
  const [selectedId, setSelectedId] = useState<string | null>(draft.edges[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [pathText, setPathText] = useState("");
  const [pathTextError, setPathTextError] = useState<string | null>(null);
  const edge = draft.edges.find((e) => e.id === selectedId) ?? null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronize the editable textarea when selecting a walkway
    setPathText(edge?.pathCoordinates ? JSON.stringify(edge.pathCoordinates) : "");
    setPathTextError(null);
  }, [edge?.id, edge?.pathCoordinates]);
  const nodeById = useMemo(() => new Map(draft.nodes.map((n) => [n.id, n])), [draft.nodes]);
  const filtered = draft.edges.filter((e) =>
    `${e.name} ${e.id} ${e.from} ${e.to} ${e.pathType} ${e.status}`.toLowerCase().includes(search.toLowerCase()),
  );

  const patch = (changes: Partial<GraphEdge>) => {
    if (!edge) return;
    setDraft((current) => ({ ...current, edges: updateItem(current.edges, edge.id, changes) }));
  };

  const add = () => {
    if (draft.nodes.length < 2) return;
    const created = newEdge(draft.nodes, draft.edges.map((e) => e.id));
    setDraft((current) => ({ ...current, edges: [...current.edges, created] }));
    setSelectedId(created.id);
  };

  const remove = () => {
    if (!edge) return;
    setDraft((current) => cascadeDelete(current, "edges", edge.id));
    setSelectedId(null);
  };

  const a = edge ? nodeById.get(edge.from) : null;
  const b = edge ? nodeById.get(edge.to) : null;
  const length = edge?.pathCoordinates ? polylineLength(edge.pathCoordinates) : a && b ? haversineMeters(a.coordinates, b.coordinates) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ListPane title="Walkways" count={draft.edges.length} search={search} onSearch={setSearch} onAdd={add} addLabel="Add">
        {filtered.map((item) => (
          <ListRow
            key={item.id}
            active={item.id === selectedId}
            onClick={() => setSelectedId(item.id)}
            title={item.name || "Campus walkway"}
            subtitle={`${nodeById.get(item.from)?.name ?? item.from} → ${nodeById.get(item.to)?.name ?? item.to}`}
            status={item.status}
          />
        ))}
        {filtered.length === 0 ? <p className="px-3 py-6 text-center text-xs text-mist-400">No walkways match.</p> : null}
      </ListPane>

      {edge ? (
        <div className="panel space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">{edge.name || "Campus walkway"}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-mist-400">
                id: {edge.id}
                {length !== null ? ` · ${formatDistance(length)} straight-line` : ""}
              </p>
            </div>
            <DeleteButton onDelete={remove} label="Delete this walkway?" />
          </div>

          <EntityIssues issues={issues} entityId={edge.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From node">
              <select className="input" value={edge.from} onChange={(event) => patch({ from: event.target.value })}>
                {!nodeById.has(edge.from) ? <option value={edge.from}>Missing node: {edge.from}</option> : null}
                {draft.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.id})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="To node">
              <select className="input" value={edge.to} onChange={(event) => patch({ to: event.target.value })}>
                {!nodeById.has(edge.to) ? <option value={edge.to}>Missing node: {edge.to}</option> : null}
                {draft.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.id})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Walkway name (used in directions)">
              <input className="input" value={edge.name} onChange={(event) => patch({ name: event.target.value })} />
            </Field>
            <Field label="Path type">
              <select className="input" value={edge.pathType} onChange={(event) => patch({ pathType: event.target.value as PathType })}>
                {(["walkway", "steps", "ramp", "road", "indoor", "service"] as const).map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Evidence status">
              <StatusSelect value={edge.status} onChange={(status) => patch({ status })} />
            </Field>
            <Field label="Measured distance (optional, metres)" hint="Leave blank to compute from node coordinates.">
              <input
                type="number"
                min={0}
                step="0.1"
                className="input"
                value={edge.distanceMeters ?? ""}
                placeholder="Auto"
                onChange={(event) => {
                  const raw = event.target.value;
                  patch({ distanceMeters: raw === "" ? undefined : Math.max(0.1, Number(raw)) });
                }}
              />
            </Field>
          </div>

          <div className="grid gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-4 sm:grid-cols-3">
            <Toggle
              checked={edge.accessible}
              onChange={(accessible) => patch({ accessible })}
              label="Step-free"
              description="Usable by accessible routing."
            />
            <Toggle
              checked={edge.restricted}
              onChange={(restricted) => patch({ restricted })}
              label="Restricted"
              description="Never used by public routes."
            />
            <Toggle
              checked={edge.bidirectional}
              onChange={(bidirectional) => patch({ bidirectional })}
              label="Two-way"
              description="Walkable in both directions."
            />
          </div>

          {edge.pathType === "steps" && edge.accessible ? (
            <p className="flex items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-300/8 px-3 py-2.5 text-xs text-amber-100">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              Stairs are never used by accessible routing, even if “Step-free” is on. Turn “Step-free” off to keep data clean.
            </p>
          ) : null}

          <Field label="Notes">
            <textarea className="input min-h-16" value={edge.notes} onChange={(event) => patch({ notes: event.target.value })} />
          </Field>
          <Field label="Surveyed path geometry (GeoJSON coordinate order)" hint="Optional JSON array of [longitude, latitude] points from the From node to the To node. Example: [[74.378,31.533],[74.3782,31.5331],[74.3784,31.533]]. Leave blank for a direct node-to-node segment.">
            <textarea className="input min-h-24 font-mono text-xs" value={pathText} onChange={(event) => {
              const value = event.target.value;
              setPathText(value);
              if (!value.trim()) { patch({ pathCoordinates: undefined }); setPathTextError(null); return; }
              try {
                const parsed: unknown = JSON.parse(value);
                if (!Array.isArray(parsed) || parsed.length < 2 || parsed.length > 1000 || parsed.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every((n) => typeof n === "number" && Number.isFinite(n)))) throw new Error();
                patch({ pathCoordinates: parsed as LngLat[] });
                setPathTextError(null);
              } catch { setPathTextError("Enter a JSON array of at least two [longitude, latitude] pairs."); }
            }} placeholder="Leave blank for endpoint geometry" />
          </Field>
          {pathTextError ? <p className="-mt-3 text-xs text-amber-200" role="status">{pathTextError}</p> : null}
        </div>
      ) : (
        <div className="panel grid min-h-[240px] place-items-center p-8 text-center text-sm text-mist-400">
          Select a walkway on the left, or add a new one.
        </div>
      )}
    </div>
  );
}

// =================== PHOTOS ===================

export function PhotosEditor({ ctx }: { ctx: EditorContext }) {
  const { draft, setDraft } = ctx;
  const [selectedId, setSelectedId] = useState<string | null>(draft.photos[0]?.id ?? null);
  const [filter, setFilter] = useState<"all" | "verified" | "estimated" | "unassigned">("all");
  const photo = draft.photos.find((p) => p.id === selectedId) ?? null;

  const filtered = draft.photos.filter((p) => filter === "all" || p.status === filter);

  const patch = (changes: Partial<CampusPhoto>) => {
    if (!photo) return;
    setDraft((current) => {
      const photos = updateItem(current.photos, photo.id, changes);
      const unassignedPhotoIds = photos.filter((p) => p.status === "unassigned").map((p) => p.id);
      return { ...current, photos, unassignedPhotoIds };
    });
  };

  const markUnassigned = () => {
    if (!photo) return;
    patch({
      status: "unassigned",
      buildingId: null,
      destinationId: null,
      landmarkNodeId: null,
    });
  };

  const linkedNode = photo?.landmarkNodeId ? draft.nodes.find((n) => n.id === photo.landmarkNodeId) : null;

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">Photo library ({draft.photos.length})</h3>
          <p className="mt-0.5 text-[11px] text-mist-400">
            Originals in <code className="rounded bg-white/6 px-1">/Images</code> are never modified. Attach a photo only when the place is reliably identifiable; otherwise keep it unassigned for review.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "verified", "estimated", "unassigned"] as const).map((option) => (
            <button key={option} type="button" onClick={() => setFilter(option)} className={`chip ${filter === option ? "chip-active" : ""}`}>
              {option === "all" ? "All" : option === "unassigned" ? `Unassigned (${draft.photos.filter((p) => p.status === "unassigned").length})` : option}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => {
            const active = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`group cursor-pointer overflow-hidden rounded-2xl border text-left transition ${
                  active ? "border-sky-300/70 ring-2 ring-sky-400/25" : "border-white/8 hover:border-sky-300/30"
                }`}
              >
                <div className="relative">
                  <Photo photo={item} className="aspect-[4/3] w-full" sizes="(max-width: 640px) 50vw, 220px" />
                  {item.status === "unassigned" ? (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-ink-950/85 px-2 py-0.5 text-[10px] font-semibold text-amber-200 backdrop-blur">
                      <ImageOff className="h-3 w-3" aria-hidden /> Unassigned
                    </span>
                  ) : null}
                </div>
                <div className="p-2.5">
                  <p className="truncate text-xs font-semibold text-mist-100">{item.title}</p>
                  <p className="mt-0.5 truncate text-[10px] text-mist-400">
                    {draft.buildings.find((b) => b.id === item.buildingId)?.shortName ??
                      draft.destinations.find((d) => d.id === item.destinationId)?.name ??
                      "No location linked"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {photo ? (
          <div className="panel h-fit space-y-4 p-5 lg:sticky lg:top-[88px]">
            <Photo photo={photo} className="aspect-[4/3] w-full rounded-xl" sizes="340px" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-white">{photo.title}</h3>
              <StatusBadge status={photo.status === "unassigned" ? "unverified" : photo.status} />
            </div>
            <p className="font-mono text-[10px] text-mist-500">
              {photo.id} · {photo.width}×{photo.height} · {photo.originalFile || "no original recorded"}
            </p>
            <EntityIssues issues={ctx.issues} entityId={photo.id} />

            <Field label="Title">
              <input className="input" value={photo.title} onChange={(event) => patch({ title: event.target.value })} />
            </Field>
            <Field label="Caption">
              <textarea className="input min-h-16" value={photo.caption} onChange={(event) => patch({ caption: event.target.value })} />
            </Field>
            <Field label="Photo status">
              <select className="input" value={photo.status} onChange={(event) => patch({ status: event.target.value as CampusPhoto["status"] })}>
                <option value="verified">Verified — clearly shows this place</option>
                <option value="estimated">Estimated — likely this place, needs review</option>
                <option value="unassigned">Unassigned — do not show against a place yet</option>
              </select>
            </Field>
            <Field label="Linked building">
              <select className="input" value={photo.buildingId ?? ""} onChange={(event) => patch({ buildingId: event.target.value || null })}>
                <option value="">— None —</option>
                {draft.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Linked destination">
              <select className="input" value={photo.destinationId ?? ""} onChange={(event) => patch({ destinationId: event.target.value || null })}>
                <option value="">— None —</option>
                {draft.destinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Landmark node (shows this photo in directions)" hint="Only nodes with a landmark photo are shown while walking.">
              <select
                className="input"
                value={photo.landmarkNodeId ?? ""}
                onChange={(event) => {
                  const landmarkNodeId = event.target.value || null;
                  patch({ landmarkNodeId });
                  setDraft((current) => {
                    const exists = current.landmarks.some((l) => l.nodeId === landmarkNodeId);
                    let landmarks = current.landmarks;
                    if (landmarkNodeId && !exists) {
                      landmarks = [
                        ...current.landmarks,
                        {
                          nodeId: landmarkNodeId,
                          photoId: photo.id,
                          title: current.nodes.find((n) => n.id === landmarkNodeId)?.name ?? photo.title,
                          instruction: `Look for ${photo.title}. ${photo.caption}`,
                          status: photo.status === "verified" ? "verified" : "estimated",
                        },
                      ];
                    } else if (!landmarkNodeId) {
                      landmarks = current.landmarks.filter((l) => l.photoId !== photo.id);
                    } else {
                      landmarks = current.landmarks.map((l) =>
                        l.nodeId === landmarkNodeId ? { ...l, photoId: photo.id, title: current.nodes.find((n) => n.id === landmarkNodeId)?.name ?? l.title } : l,
                      );
                    }
                    return { ...current, landmarks };
                  });
                }}
              >
                <option value="">— Not used as a landmark —</option>
                {draft.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </Field>
            {linkedNode ? (
              <p className="rounded-xl border border-white/8 bg-ink-950/50 px-3 py-2 text-[11px] leading-relaxed text-mist-300">
                Shown as a landmark at <span className="font-semibold text-mist-100">{linkedNode.name}</span> during navigation.
              </p>
            ) : null}
            <Field label="Tags (comma-separated)">
              <input className="input" value={listToText(photo.tags)} onChange={(event) => patch({ tags: parseList(event.target.value) })} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={markUnassigned} className="btn-secondary px-3 py-1.5 text-xs">
                <ImageOff className="h-3.5 w-3.5" aria-hidden /> Clear links & mark unassigned
              </button>
              {photo.status === "unassigned" ? (
                <button
                  type="button"
                  onClick={() => patch({ status: photo.buildingId || photo.destinationId ? "estimated" : "verified" })}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden /> Mark reviewed
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="panel grid min-h-[200px] place-items-center p-6 text-center text-sm text-mist-400">Select a photo to review it.</div>
        )}
      </div>
    </div>
  );
}

export type { CategoryId };

// ============================================================================
// QR Checkpoints editor
// ============================================================================

export function QrCheckpointsEditor({ ctx }: { ctx: EditorContext }) {
  const { draft, setDraft } = ctx;
  const [selectedId, setSelectedId] = useState<string | null>(draft.qrCheckpoints[0]?.id ?? null);
  const [filter, setFilter] = useState<"all" | "active" | "inactive" | "maintenance">("all");
  const checkpoint = draft.qrCheckpoints.find((c) => c.id === selectedId) ?? null;

  const filtered = draft.qrCheckpoints.filter(
    (c) => filter === "all" || c.status === filter,
  );

  const patch = (changes: Partial<QrCheckpoint>) => {
    if (!checkpoint) return;
    setDraft((current) => ({
      ...current,
      qrCheckpoints: updateItem(current.qrCheckpoints, checkpoint.id, changes),
    }));
  };

  const linkedBuilding = checkpoint?.buildingId ? draft.buildings.find((b) => b.id === checkpoint.buildingId) : null;
  const linkedNode = checkpoint?.nodeId ? draft.nodes.find((n) => n.id === checkpoint.nodeId) : null;

  const createCheckpoint = () => {
    const next = newQrCheckpoint(draft.qrCheckpoints.map((c) => c.id));
    setDraft((current) => ({
      ...current,
      qrCheckpoints: [...current.qrCheckpoints, next],
    }));
    setSelectedId(next.id);
  };

  const deleteCheckpoint = () => {
    if (!checkpoint) return;
    if (!window.confirm(`Delete QR checkpoint “${checkpoint.name}”?`)) return;
    setDraft((current) => ({
      ...current,
      qrCheckpoints: current.qrCheckpoints.filter((c) => c.id !== checkpoint.id),
    }));
    setSelectedId(draft.qrCheckpoints.find((c) => c.id !== checkpoint.id)?.id ?? null);
  };

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">QR checkpoints ({draft.qrCheckpoints.length})</h3>
          <p className="mt-0.5 text-[11px] text-mist-400">
            Register QR codes at indoor locations so students can scan them for floor, room and wayfinding instructions.
            Codes are short and case-insensitive (for example HBS-LAB-01).
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "active", "inactive", "maintenance"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              className={`chip ${filter === option ? "chip-active" : ""}`}
            >
              {option === "all" ? "All" : option}
            </button>
          ))}
          <button type="button" onClick={createCheckpoint} className="btn-secondary px-3 py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add checkpoint
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-2">
          {filtered.map((item) => {
            const active = item.id === selectedId;
            const itemBuilding = item.buildingId ? draft.buildings.find((b) => b.id === item.buildingId) : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`group cursor-pointer flex items-center justify-between gap-3 rounded-xl border text-left transition ${
                  active ? "border-sky-300/70 ring-2 ring-sky-400/25 bg-sky-400/8" : "border-white/8 hover:border-sky-300/30 hover:bg-white/4"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-mist-100 group-hover:text-white">{item.name}</p>
                  <p className="mt-0.5 text-[10px] text-mist-400 truncate">
                    {item.code}{itemBuilding ? ` · ${itemBuilding.name}` : ""}
                  </p>
                </div>
                <span
                  className={`badge ${item.status === "active" ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200" : item.status === "inactive" ? "border-amber-300/25 bg-amber-300/10 text-amber-200" : "border-white/8 bg-white/5 text-mist-300"}`}
                >
                  {item.status}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 ? (
            <div className="panel grid min-h-[200px] place-items-center p-6 text-center text-sm text-mist-400">No checkpoints match this filter.</div>
          ) : null}
        </div>

        {checkpoint ? (
          <div className="panel h-fit space-y-4 p-5 lg:sticky lg:top-[88px]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">{checkpoint.name}</h3>
                <p className="font-mono text-[10px] text-mist-500">{checkpoint.code} · {checkpoint.id}</p>
              </div>
              <button
                type="button"
                onClick={deleteCheckpoint}
                className="text-xs font-semibold text-rose-400 transition hover:text-rose-200"
              >
                Delete checkpoint
              </button>
            </div>
            <EntityIssues issues={ctx.issues} entityId={checkpoint.id} />

            <Field label="Name">
              <input className="input" value={checkpoint.name} onChange={(event) => patch({ name: event.target.value })} />
            </Field>
            <Field label="QR code (case-insensitive)">
              <input
                className="input font-mono text-sm uppercase"
                value={checkpoint.code}
                onChange={(event) => patch({ code: event.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Category">
              <select className="input" value={checkpoint.category} onChange={(event) => patch({ category: event.target.value as CategoryId })}>
                {draft.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Building">
              <select className="input" value={checkpoint.buildingId ?? ""} onChange={(event) => patch({ buildingId: event.target.value || null })}>
                <option value="">— No building (outdoor / plaza) —</option>
                {draft.buildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Walkway node">
              <select className="input" value={checkpoint.nodeId ?? ""} onChange={(event) => patch({ nodeId: event.target.value || null })}>
                <option value="">— No node linked —</option>
                {draft.nodes.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Floor">
              <input className="input" value={checkpoint.floor ?? ""} onChange={(event) => patch({ floor: event.target.value || null })} />
            </Field>
            <Field label="Room number">
              <input className="input" value={checkpoint.roomNumber ?? ""} onChange={(event) => patch({ roomNumber: event.target.value || null })} />
            </Field>
            <Field label="Position (longitude, latitude)">
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  className="input"
                  value={checkpoint.position?.[0]?.toFixed(6) ?? ""}
                  onChange={(event) => {
                    const raw = event.target.value;
                    const next = checkpoint.position ? [...checkpoint.position] : [0, 0];
                    next[0] = Number(raw);
                    patch({ position: next as LngLat });
                  }}
                  placeholder="lng"
                />
                <input
                  className="input"
                  value={checkpoint.position?.[1]?.toFixed(6) ?? ""}
                  onChange={(event) => {
                    const raw = event.target.value;
                    const next = checkpoint.position ? [...checkpoint.position] : [0, 0];
                    next[1] = Number(raw);
                    patch({ position: next as LngLat });
                  }}
                  placeholder="lat"
                />
              </div>
            </Field>
            <Field label="Status">
              <select className="input" value={checkpoint.status} onChange={(event) => patch({ status: event.target.value as QrCheckpoint["status"] })}>
                <option value="active">Active — shown to students</option>
                <option value="inactive">Inactive — hidden from scanners</option>
                <option value="maintenance">Maintenance — temporarily out of service</option>
              </select>
            </Field>
            <Field label="Instructions (shown after scan)">
              <textarea
                className="input min-h-24"
                value={checkpoint.instructions}
                onChange={(event) => patch({ instructions: event.target.value })}
              />
            </Field>
            <Field label="Floor plan photo ID (optional)">
              <input
                className="input"
                value={checkpoint.floorPlanImageId ?? ""}
                onChange={(event) => patch({ floorPlanImageId: event.target.value || null })}
              />
            </Field>
            <Field label="Description">
              <textarea
                className="input min-h-16"
                value={checkpoint.description}
                onChange={(event) => patch({ description: event.target.value })}
              />
            </Field>
            {linkedBuilding ? (
              <p className="rounded-xl border border-white/8 bg-ink-950/50 px-3 py-2 text-[11px] leading-relaxed text-mist-300">
                Linked to building <span className="font-semibold text-mist-100">{linkedBuilding.name}</span>{" "}
                ({linkedBuilding.shortName}).
              </p>
            ) : null}
            {linkedNode ? (
              <p className="rounded-xl border border-white/8 bg-ink-950/50 px-3 py-2 text-[11px] leading-relaxed text-mist-300">
                Linked to walkway node <span className="font-semibold text-mist-100">{linkedNode.name}</span> at{" "}
                <span className="font-mono text-sky-200">{linkedNode.coordinates[0].toFixed(6)}, {linkedNode.coordinates[1].toFixed(6)}</span>.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="panel grid min-h-[200px] place-items-center p-6 text-center text-sm text-mist-400">Select a checkpoint to edit it.</div>
        )}
      </div>
    </div>
  );
}
