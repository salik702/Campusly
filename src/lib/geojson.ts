import { toClosedRing } from "./geo";
import { BuildingSchema, DestinationSchema, GraphEdgeSchema, GraphNodeSchema, type CampusData } from "./types";

type Feature = {
  type: "Feature";
  id?: string;
  geometry: { type: string; coordinates: unknown } | null;
  properties: Record<string, unknown>;
};

export type FeatureCollection = {
  type: "FeatureCollection";
  name: string;
  features: Feature[];
};

/** Exports the full campus dataset as GeoJSON (EPSG:4326). */
export function exportCampusGeoJSON(data: CampusData): FeatureCollection {
  const features: Feature[] = [];
  const nodeById = new Map(data.nodes.map((n) => [n.id, n]));

  features.push({
    type: "Feature",
    id: "boundary",
    geometry: { type: "Polygon", coordinates: [toClosedRing(data.meta.boundary)] },
    properties: { campuslyType: "boundary", name: data.meta.campusName, osmWayId: data.meta.osmWayId },
  });

  for (const building of data.buildings) {
    const { footprint, ...rest } = building;
    features.push({
      type: "Feature",
      id: building.id,
      geometry: { type: "Polygon", coordinates: [toClosedRing(footprint)] },
      properties: { campuslyType: "building", ...rest },
    });
  }

  for (const node of data.nodes) {
    const { coordinates, ...rest } = node;
    features.push({
      type: "Feature",
      id: node.id,
      geometry: { type: "Point", coordinates },
      properties: { campuslyType: "node", ...rest },
    });
  }

  for (const edge of data.edges) {
    const a = nodeById.get(edge.from);
    const b = nodeById.get(edge.to);
    if (!a || !b) continue;
    features.push({
      type: "Feature",
      id: edge.id,
      geometry: { type: "LineString", coordinates: edge.pathCoordinates ?? [a.coordinates, b.coordinates] },
      properties: { campuslyType: "edge", ...edge },
    });
  }

  for (const destination of data.destinations) {
    const coordinates =
      destination.coordinates ??
      (destination.nodeId ? nodeById.get(destination.nodeId)?.coordinates ?? null : null);
    features.push({
      type: "Feature",
      id: destination.id,
      geometry: coordinates ? { type: "Point", coordinates } : null,
      properties: { campuslyType: "destination", ...destination },
    });
  }

  return { type: "FeatureCollection", name: "CAMPUSLY campus data", features };
}

export interface ImportSummary {
  added: number;
  updated: number;
  skipped: number;
  messages: string[];
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function pointFromGeometry(geometry: Feature["geometry"]): [number, number] | null {
  if (!geometry) return null;
  if (geometry.type === "Point" && Array.isArray(geometry.coordinates)) {
    const [lng, lat] = geometry.coordinates as number[];
    if (typeof lng === "number" && typeof lat === "number") return [lng, lat];
  }
  return null;
}

function polygonFromGeometry(geometry: Feature["geometry"]): [number, number][] | null {
  if (!geometry) return null;
  if (geometry.type === "Polygon" && Array.isArray(geometry.coordinates)) {
    const ring = (geometry.coordinates as unknown[])[0];
    if (!Array.isArray(ring)) return null;
    const points = (ring as unknown[])
      .map((pair) => (Array.isArray(pair) ? [Number(pair[0]), Number(pair[1])] : null))
      .filter((p): p is [number, number] => p !== null && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    // Drop the closing duplicate that GeoJSON polygons carry.
    if (points.length > 1) {
      const first = points[0];
      const last = points[points.length - 1];
      if (first[0] === last[0] && first[1] === last[1]) points.pop();
    }
    return points.length >= 3 ? points : null;
  }
  return null;
}

/**
 * Imports CAMPUSLY-tagged GeoJSON features (as produced by exportCampusGeoJSON)
 * and merges them into the current dataset. Unknown features are skipped and reported.
 */
export function importCampusGeoJSON(
  data: CampusData,
  geojson: unknown,
): { data: CampusData; summary: ImportSummary } {
  const summary: ImportSummary = { added: 0, updated: 0, skipped: 0, messages: [] };
  const next: CampusData = structuredClone(data);
  const root = asRecord(geojson);
  if (root.type !== "FeatureCollection" || !Array.isArray(root.features)) {
    summary.messages.push("File is not a GeoJSON FeatureCollection.");
    return { data: next, summary };
  }

  for (const rawFeature of root.features as unknown[]) {
    const feature = asRecord(rawFeature) as unknown as Feature;
    const props = asRecord(feature.properties);
    const kind = String(props.campuslyType ?? "");
    const label = String(props.name ?? feature.id ?? "feature");

    try {
      if (kind === "boundary") {
        const ring = polygonFromGeometry(feature.geometry);
        if (!ring) throw new Error("Boundary polygon is missing or invalid.");
        next.meta.boundary = ring;
        summary.updated += 1;
        continue;
      }

      if (kind === "building") {
        const footprint = polygonFromGeometry(feature.geometry);
        if (!footprint) throw new Error("Building footprint polygon is missing.");
        const centre = (props.center as [number, number] | undefined) ?? centroid(footprint);
        const candidate = BuildingSchema.safeParse({
          ...props,
          id: props.id ?? feature.id,
          footprint,
          center: centre,
          heightMeters: Number(props.heightMeters ?? 10),
          floors: Number(props.floors ?? 2),
        });
        if (!candidate.success) throw new Error(candidate.error.issues.map((i) => i.message).join("; "));
        const index = next.buildings.findIndex((b) => b.id === candidate.data.id);
        if (index >= 0) {
          next.buildings[index] = candidate.data;
          summary.updated += 1;
        } else {
          next.buildings.push(candidate.data);
          summary.added += 1;
        }
        continue;
      }

      if (kind === "node") {
        const point = pointFromGeometry(feature.geometry);
        const candidate = GraphNodeSchema.safeParse({
          ...props,
          id: props.id ?? feature.id,
          coordinates: point ?? props.coordinates,
        });
        if (!candidate.success) throw new Error(candidate.error.issues.map((i) => i.message).join("; "));
        const index = next.nodes.findIndex((n) => n.id === candidate.data.id);
        if (index >= 0) {
          next.nodes[index] = candidate.data;
          summary.updated += 1;
        } else {
          next.nodes.push(candidate.data);
          summary.added += 1;
        }
        continue;
      }

      if (kind === "edge") {
        const geometryPoints = feature.geometry?.type === "LineString" && Array.isArray(feature.geometry.coordinates)
          ? (feature.geometry.coordinates as unknown[]).map((pair) => Array.isArray(pair) ? [Number(pair[0]), Number(pair[1])] : null)
              .filter((point): point is [number, number] => point !== null && Number.isFinite(point[0]) && Number.isFinite(point[1]))
          : null;
        const candidate = GraphEdgeSchema.safeParse({ ...props, ...(geometryPoints && geometryPoints.length > 2 ? { pathCoordinates: geometryPoints } : {}), id: props.id ?? feature.id });
        if (!candidate.success) throw new Error(candidate.error.issues.map((i) => i.message).join("; "));
        const index = next.edges.findIndex((e) => e.id === candidate.data.id);
        if (index >= 0) {
          next.edges[index] = candidate.data;
          summary.updated += 1;
        } else {
          next.edges.push(candidate.data);
          summary.added += 1;
        }
        continue;
      }

      if (kind === "destination") {
        const point = pointFromGeometry(feature.geometry);
        const candidate = DestinationSchema.safeParse({
          ...props,
          id: props.id ?? feature.id,
          coordinates: point ?? props.coordinates ?? null,
        });
        if (!candidate.success) throw new Error(candidate.error.issues.map((i) => i.message).join("; "));
        const index = next.destinations.findIndex((d) => d.id === candidate.data.id);
        if (index >= 0) {
          next.destinations[index] = candidate.data;
          summary.updated += 1;
        } else {
          next.destinations.push(candidate.data);
          summary.added += 1;
        }
        continue;
      }

      summary.skipped += 1;
      summary.messages.push(`Skipped “${label}”: unknown or missing campuslyType.`);
    } catch (error) {
      summary.skipped += 1;
      summary.messages.push(`Skipped “${label}”: ${error instanceof Error ? error.message : "invalid feature"}.`);
    }
  }

  next.unassignedPhotoIds = next.unassignedPhotoIds.filter((id) => next.photos.some((p) => p.id === id));
  return { data: next, summary };
}

function centroid(points: [number, number][]): [number, number] {
  const sum = points.reduce((acc, [lng, lat]) => [acc[0] + lng, acc[1] + lat], [0, 0]);
  return [sum[0] / points.length, sum[1] / points.length];
}

/** A small starter GeoJSON template users can download from the Admin import dialog. */
export function geojsonTemplate(): FeatureCollection {
  return {
    type: "FeatureCollection",
    name: "CAMPUSLY import template",
    features: [
      {
        type: "Feature",
        id: "example-building",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [74.3784, 31.533],
              [74.3785, 31.533],
              [74.3785, 31.53294],
              [74.3784, 31.53294],
              [74.3784, 31.533],
            ],
          ],
        },
        properties: {
          campuslyType: "building",
          id: "bld-example",
          name: "Example Building",
          shortName: "Example",
          category: "academic",
          status: "unverified",
          heightMeters: 10,
          floors: 2,
          description: "Replace or delete this example.",
          tags: [],
          facilities: [],
          photoIds: [],
        },
      },
      {
        type: "Feature",
        id: "example-node",
        geometry: { type: "Point", coordinates: [74.37845, 31.53298] },
        properties: {
          campuslyType: "node",
          id: "example_node",
          name: "Example Node",
          type: "junction",
          accessible: true,
          status: "unverified",
        },
      },
    ],
  };
}
