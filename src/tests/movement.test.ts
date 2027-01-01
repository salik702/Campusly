import { describe, expect, it } from "vitest";
import { formatWalkingSpeed, updateMovementMetrics, type MovementFix, type MovementMetrics } from "@/lib/movement";
import { fromLocalMeters } from "@/lib/geo";

const ORIGIN: [number, number] = [74.37855, 31.53304];
const empty: MovementMetrics = { distanceMeters: 0, currentSpeedMps: null, averageSpeedMps: null, reliableSamples: 0, elapsedSeconds: 0 };
const fix = (east: number, timestamp: number, accuracy = 8): MovementFix => ({ point: fromLocalMeters(ORIGIN, east, 0), timestamp, accuracy });

describe("GPS movement metrics", () => {
  it("measures plausible walking and accumulates distance", () => {
    const first = updateMovementMetrics(fix(0, 1_000), fix(6, 6_000), empty);
    expect(first.accepted).toBe(true);
    expect(first.metrics.currentSpeedMps).toBeCloseTo(1.2, 1);
    const second = updateMovementMetrics(fix(6, 6_000), fix(12, 11_000), first.metrics);
    expect(second.metrics.distanceMeters).toBeCloseTo(12, 0);
    expect(second.metrics.averageSpeedMps).toBeCloseTo(1.2, 1);
  });

  it("rejects inaccurate fixes, stationary jitter, and impossible jumps", () => {
    expect(updateMovementMetrics(fix(0, 1_000), fix(8, 6_000, 65), empty).accepted).toBe(false);
    expect(updateMovementMetrics(fix(0, 1_000), fix(1, 6_000), empty).accepted).toBe(false);
    expect(updateMovementMetrics(fix(0, 1_000), fix(30, 6_000), empty).accepted).toBe(false);
  });

  it("rejects stale and out-of-order timestamps", () => {
    expect(updateMovementMetrics(fix(0, 5_000), fix(8, 5_500), empty).accepted).toBe(false);
    expect(updateMovementMetrics(fix(0, 5_000), fix(8, 40_000), empty).accepted).toBe(false);
  });

  it("formats measured walking speed", () => {
    expect(formatWalkingSpeed(null)).toBe("—");
    expect(formatWalkingSpeed(1.2)).toBe("4.3 km/h");
  });
});
