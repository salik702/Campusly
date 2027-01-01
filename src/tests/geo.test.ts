import { describe, expect, it } from "vitest";
import {
  bearingDegrees,
  compassDirection,
  formatDistance,
  formatMinutes,
  fromLocalMeters,
  haversineMeters,
  pointAlongPolyline,
  pointInPolygon,
  polylineLength,
  projectOnPolyline,
  toClosedRing,
  toLocalMeters,
  walkingMinutes,
} from "@/lib/geo";
import type { LngLat } from "@/lib/types";

const ORIGIN: LngLat = [74.37855, 31.53304];

describe("haversineMeters", () => {
  it("is zero for identical points", () => {
    expect(haversineMeters(ORIGIN, ORIGIN)).toBe(0);
  });

  it("matches roughly 111.2 km per degree of latitude", () => {
    const distance = haversineMeters([74.37855, 31.53304], [74.37855, 31.54304]);
    expect(distance).toBeGreaterThan(1105);
    expect(distance).toBeLessThan(1118);
  });

  it("is symmetric", () => {
    const a: LngLat = [74.378, 31.532];
    const b: LngLat = [74.381, 31.535];
    expect(haversineMeters(a, b)).toBeCloseTo(haversineMeters(b, a), 6);
  });
});

describe("local metre projection", () => {
  it("round-trips a point through toLocalMeters and fromLocalMeters", () => {
    const point: LngLat = [74.3795, 31.5337];
    const [x, y] = toLocalMeters(ORIGIN, point);
    const roundTrip = fromLocalMeters(ORIGIN, x, y);
    expect(roundTrip[0]).toBeCloseTo(point[0], 8);
    expect(roundTrip[1]).toBeCloseTo(point[1], 8);
    expect(toLocalMeters(ORIGIN, roundTrip)[0]).toBeCloseTo(x, 6);
    expect(toLocalMeters(ORIGIN, roundTrip)[1]).toBeCloseTo(y, 6);
    // The local tangent plane is an approximation, so allow sub-metre drift.
    expect(haversineMeters(ORIGIN, point)).toBeCloseTo(Math.hypot(x, y), 0);
  });
});

describe("bearings and compass directions", () => {
  it("computes cardinal bearings", () => {
    expect(bearingDegrees(ORIGIN, [ORIGIN[0], ORIGIN[1] + 0.001])).toBeCloseTo(0, 1);
    expect(bearingDegrees(ORIGIN, [ORIGIN[0], ORIGIN[1] - 0.001])).toBeCloseTo(180, 1);
    expect(bearingDegrees(ORIGIN, [ORIGIN[0] + 0.001, ORIGIN[1]])).toBeCloseTo(90, 1);
    expect(bearingDegrees(ORIGIN, [ORIGIN[0] - 0.001, ORIGIN[1]])).toBeCloseTo(270, 1);
  });

  it("maps bearings to compass names", () => {
    expect(compassDirection(0)).toBe("north");
    expect(compassDirection(45)).toBe("north-east");
    expect(compassDirection(90)).toBe("east");
    expect(compassDirection(135)).toBe("south-east");
    expect(compassDirection(180)).toBe("south");
    expect(compassDirection(225)).toBe("south-west");
    expect(compassDirection(270)).toBe("west");
    expect(compassDirection(315)).toBe("north-west");
    expect(compassDirection(359)).toBe("north");
  });
});

describe("formatting and walking time", () => {
  it("formats distances", () => {
    expect(formatDistance(12.4)).toBe("12 m");
    expect(formatDistance(140)).toBe("140 m");
    expect(formatDistance(1250)).toBe("1.3 km");
  });

  it("formats minutes", () => {
    expect(formatMinutes(0.2)).toBe("<1 min");
    expect(formatMinutes(3.2)).toBe("3 min");
    expect(formatMinutes(75)).toBe("1 h 15 min");
  });

  it("estimates walking minutes", () => {
    expect(walkingMinutes(76)).toBe(1);
    expect(walkingMinutes(0)).toBe(0);
  });
});

describe("polylines", () => {
  const points: LngLat[] = [
    [74.378, 31.533],
    [74.379, 31.533],
    [74.379, 31.534],
  ];

  it("measures length across segments", () => {
    const total = polylineLength(points);
    expect(total).toBeGreaterThan(190);
    expect(total).toBeLessThan(215);
  });

  it("projects a point onto the nearest segment", () => {
    const projection = projectOnPolyline([74.3785, 31.53305], points);
    expect(projection).not.toBeNull();
    expect(projection!.distance).toBeLessThan(10);
    expect(projection!.alongRoute).toBeGreaterThan(40);
    expect(projection!.point[1]).toBeCloseTo(31.533, 4);
  });

  it("returns null for an empty polyline", () => {
    expect(projectOnPolyline(ORIGIN, [])).toBeNull();
  });

  it("interpolates a point at a distance along the line", () => {
    const { point } = pointAlongPolyline(points, 0);
    expect(point[0]).toBeCloseTo(points[0][0], 6);
    const end = pointAlongPolyline(points, 100000).point;
    expect(end[0]).toBeCloseTo(points[2][0], 6);
    expect(end[1]).toBeCloseTo(points[2][1], 6);
  });
});

describe("polygons", () => {
  const square: LngLat[] = [
    [74.378, 31.532],
    [74.38, 31.532],
    [74.38, 31.534],
    [74.378, 31.534],
  ];

  it("closes rings for GeoJSON", () => {
    const ring = toClosedRing(square);
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
  });

  it("detects points inside and outside", () => {
    expect(pointInPolygon([74.379, 31.533], square)).toBe(true);
    expect(pointInPolygon([74.39, 31.533], square)).toBe(false);
  });
});
