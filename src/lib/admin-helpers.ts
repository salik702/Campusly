import { fromLocalMeters } from "./geo";
import type { Building, CampusData, Destination, GraphEdge, GraphNode, LngLat, QrCheckpoint } from "./types";

export function squareAround(center: LngLat, halfMeters = 14): LngLat[] {
  const corners: [number, number][] = [
    [-halfMeters, halfMeters],
    [halfMeters, halfMeters],
    [halfMeters, -halfMeters],
    [-halfMeters, -halfMeters],
  ];
  return corners.map(([x, y]) => fromLocalMeters(center, x, y).map((value) => Number(value.toFixed(6))) as LngLat);
}

export function centroidOf(points: LngLat[]): LngLat {
  if (points.length === 0) return [0, 0];
  const sum = points.reduce((acc, [lng, lat]) => [acc[0] + lng, acc[1] + lat], [0, 0]);
  return [Number((sum[0] / points.length).toFixed(6)), Number((sum[1] / points.length).toFixed(6))];
}

export function uniqueId(prefix: string, existing: string[]): string {
  let n = 1;
  while (existing.includes(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

export function newBuilding(center: LngLat, existingIds: string[]): Building {
  const index = existingIds.length + 1;
  return {
    id: uniqueId("bld-new", existingIds),
    name: `New Building ${index}`,
    shortName: `New ${index}`,
    category: "academic",
    description: "",
    status: "unverified",
    footprint: squareAround(center, 14),
    center,
    heightMeters: 10,
    floors: 2,
    photoIds: [],
    facilities: [],
    tags: [],
    source: "Added in Admin — verify on site.",
    notes: "",
  };
}

export function newDestination(existingIds: string[]): Destination {
  const index = existingIds.length + 1;
  return {
    id: uniqueId("dest-new", existingIds),
    name: `New Destination ${index}`,
    category: "academic",
    buildingId: null,
    nodeId: null,
    floor: null,
    roomNumber: null,
    coordinates: null,
    description: "",
    status: "unverified",
    photoIds: [],
    keywords: [],
    verifiedFacts: [],
    source: "",
    notes: "",
  };
}

export function newNode(center: LngLat, existingIds: string[]): GraphNode {
  const index = existingIds.length + 1;
  return {
    id: uniqueId("node_new", existingIds).replace(/-/g, "_"),
    name: `New Node ${index}`,
    coordinates: center,
    type: "junction",
    accessible: true,
    status: "unverified",
    description: "",
  };
}

export function newEdge(nodes: GraphNode[], existingIds: string[]): GraphEdge {
  return {
    id: uniqueId("edge-new", existingIds),
    from: nodes[0]?.id ?? "",
    to: nodes[1]?.id ?? nodes[0]?.id ?? "",
    name: "New walkway",
    pathType: "walkway",
    accessible: true,
    restricted: false,
    bidirectional: true,
    status: "unverified",
    notes: "",
  };
}

export function newQrCheckpoint(existingIds: string[]): QrCheckpoint {
  const index = existingIds.length + 1;
  return {
    id: uniqueId("qr-new", existingIds),
    name: `New QR checkpoint ${index}`,
    code: `CHK-${String(index).padStart(3, "0")}`,
    buildingId: null,
    nodeId: null,
    floor: null,
    roomNumber: null,
    position: null,
    category: "academic",
    description: "",
    status: "active",
    instructions: "",
    floorPlanImageId: null,
  };
}

export function updateItem<T extends { id: string }>(items: T[], id: string, patch: Partial<T>): T[] {
  return items.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

export function upsertItem<T extends { id: string }>(items: T[], item: T): T[] {
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item];
}

export function removeItem<T extends { id: string }>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

export function renameId<T extends { id: string }>(items: T[], oldId: string, nextId: string): T[] {
  return items.map((item) => (item.id === oldId ? { ...item, id: nextId } : item));
}

/** Removes every reference to a deleted entity so the dataset stays internally consistent. */
export function cascadeDelete(data: CampusData, collection: keyof CampusData, id: string): CampusData {
  const next: CampusData = structuredClone(data);
  switch (collection) {
    case "buildings":
      next.buildings = next.buildings.filter((b) => b.id !== id);
      next.destinations = next.destinations.map((d) => (d.buildingId === id ? { ...d, buildingId: null } : d));
      next.qrCheckpoints = next.qrCheckpoints.map((c) => (c.buildingId === id ? { ...c, buildingId: null } : c));
      next.photos = next.photos.map((p) => (p.buildingId === id ? { ...p, buildingId: null } : p));
      break;
    case "destinations":
      next.destinations = next.destinations.filter((d) => d.id !== id);
      next.photos = next.photos.map((p) => (p.destinationId === id ? { ...p, destinationId: null } : p));
      break;
    case "nodes": {
      next.nodes = next.nodes.filter((n) => n.id !== id);
      next.edges = next.edges.filter((e) => e.from !== id && e.to !== id);
      next.destinations = next.destinations.map((d) => (d.nodeId === id ? { ...d, nodeId: null } : d));
      next.qrCheckpoints = next.qrCheckpoints.map((c) => (c.nodeId === id ? { ...c, nodeId: null } : c));
      next.photos = next.photos.map((p) => (p.landmarkNodeId === id ? { ...p, landmarkNodeId: null } : p));
      next.landmarks = next.landmarks.filter((l) => l.nodeId !== id);
      break;
    }
    case "edges":
      next.edges = next.edges.filter((e) => e.id !== id);
      break;
    case "photos":
      next.photos = next.photos.filter((p) => p.id !== id);
      next.buildings = next.buildings.map((b) => ({ ...b, photoIds: b.photoIds.filter((p) => p !== id) }));
      next.destinations = next.destinations.map((d) => ({ ...d, photoIds: d.photoIds.filter((p) => p !== id) }));
      next.landmarks = next.landmarks.filter((l) => l.photoId !== id);
      next.unassignedPhotoIds = next.unassignedPhotoIds.filter((p) => p !== id);
      break;
    case "landmarks":
      next.landmarks = next.landmarks.filter((l) => l.nodeId !== id);
      break;
    default:
      break;
  }
  return next;
}

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function parseList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function listToText(values: string[]): string {
  return values.join(", ");
}

export function linesToText(values: string[]): string {
  return values.join("\n");
}
