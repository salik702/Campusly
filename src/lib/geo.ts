import type { LngLat } from "./types";

const EARTH_RADIUS_M = 6_371_008.8;

/** Great-circle distance in metres between two [lng, lat] points. */
export function haversineMeters(a: LngLat, b: LngLat): number {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Initial bearing (degrees, 0 = north, clockwise) from a to b. */
export function bearingDegrees(a: LngLat, b: LngLat): number {
  const toRad = Math.PI / 180;
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const y = Math.sin((lng2 - lng1) * toRad) * Math.cos(lat2 * toRad);
  const x =
    Math.cos(lat1 * toRad) * Math.sin(lat2 * toRad) -
    Math.sin(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos((lng2 - lng1) * toRad);
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

const COMPASS_16 = [
  "north",
  "north-north-east",
  "north-east",
  "east-north-east",
  "east",
  "east-south-east",
  "south-east",
  "south-south-east",
  "south",
  "south-south-west",
  "south-west",
  "west-south-west",
  "west",
  "west-north-west",
  "north-west",
  "north-north-west",
];

export function compassDirection(bearing: number): string {
  const normalised = ((bearing % 360) + 360) % 360;
  return COMPASS_16[Math.round(normalised / 22.5) % 16];
}

/**
 * Local tangent-plane projection to metres, good enough for a single campus.
 * x grows east, y grows north.
 */
export function toLocalMeters(origin: LngLat, point: LngLat): [number, number] {
  const latRad = (origin[1] * Math.PI) / 180;
  const mPerDegLat = 111_132.92;
  const mPerDegLng = 111_412.84 * Math.cos(latRad);
  return [(point[0] - origin[0]) * mPerDegLng, (point[1] - origin[1]) * mPerDegLat];
}

/** Converts local metres back to [lng, lat] for a given origin. */
export function fromLocalMeters(origin: LngLat, x: number, y: number): LngLat {
  const latRad = (origin[1] * Math.PI) / 180;
  const mPerDegLat = 111_132.92;
  const mPerDegLng = 111_412.84 * Math.cos(latRad);
  return [origin[0] + x / mPerDegLng, origin[1] + y / mPerDegLat];
}

/** Walking pace used for all time estimates (average student pace, m/min). */
export const WALKING_SPEED_M_PER_MIN = 76;

export function walkingMinutes(meters: number): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  return Math.max(1, Math.round(meters / WALKING_SPEED_M_PER_MIN));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes)) return "—";
  if (minutes < 1) return "<1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Clamps a point inside a bounding box with a small padding, used for GPS sanity checks. */
export function isWithinCampusRadius(point: LngLat, center: LngLat, radiusMeters: number): boolean {
  return haversineMeters(point, center) <= radiusMeters;
}

/** Projects a point onto segment a→b. Returns closest point, distance in metres and t (0..1). */
export function projectPointOnSegment(
  p: LngLat,
  a: LngLat,
  b: LngLat,
): { point: LngLat; distance: number; t: number } {
  // Work in local metres around a.
  const abx = toLocalMeters(a, b)[0];
  const aby = toLocalMeters(a, b)[1];
  const ap = toLocalMeters(a, p);
  const lenSq = abx * abx + aby * aby;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (ap[0] * abx + ap[1] * aby) / lenSq));
  const point: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { point, distance: haversineMeters(p, point), t };
}

/** Total length of a polyline in metres. */
export function polylineLength(points: LngLat[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += haversineMeters(points[i - 1], points[i]);
  return total;
}

export interface PolylineProjection {
  /** Closest point on the polyline. */
  point: LngLat;
  /** Perpendicular distance from the query point to the polyline (metres). */
  distance: number;
  /** Distance travelled along the polyline to the closest point (metres). */
  alongRoute: number;
  /** Index of the segment that owns the closest point. */
  segmentIndex: number;
}

/** Snaps a position to the closest point on a route polyline and measures progress. */
export function projectOnPolyline(p: LngLat, points: LngLat[]): PolylineProjection | null {
  if (points.length === 0) return null;
  if (points.length === 1) {
    return { point: points[0], distance: haversineMeters(p, points[0]), alongRoute: 0, segmentIndex: 0 };
  }
  let best: PolylineProjection | null = null;
  let travelled = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const segLen = haversineMeters(a, b);
    const proj = projectPointOnSegment(p, a, b);
    if (!best || proj.distance < best.distance) {
      best = {
        point: proj.point,
        distance: proj.distance,
        alongRoute: travelled + segLen * proj.t,
        segmentIndex: i - 1,
      };
    }
    travelled += segLen;
  }
  return best;
}

/** Interpolates a point at a given distance along a polyline (clamped to its ends). */
export function pointAlongPolyline(points: LngLat[], distance: number): { point: LngLat; index: number } {
  if (points.length === 0) return { point: [0, 0], index: 0 };
  if (points.length === 1) return { point: points[0], index: 0 };
  let remaining = Math.max(0, distance);
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const segLen = haversineMeters(a, b);
    if (remaining <= segLen || i === points.length - 1) {
      const t = segLen === 0 ? 0 : Math.min(1, remaining / segLen);
      return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], index: i };
    }
    remaining -= segLen;
  }
  return { point: points[points.length - 1], index: points.length - 1 };
}

/** GeoJSON polygon ring from [lng, lat] points (closed automatically). */
export function toClosedRing(points: LngLat[]): [number, number][] {
  const ring: [number, number][] = points.map(([lng, lat]) => [lng, lat]);
  if (ring.length > 0) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
  }
  return ring;
}

/** Point-in-polygon test used for campus boundary checks. */
export function pointInPolygon(point: LngLat, polygon: LngLat[]): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
