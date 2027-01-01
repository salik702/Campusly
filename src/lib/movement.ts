import { haversineMeters } from "./geo";
import type { LngLat } from "./types";

export interface MovementFix {
  point: LngLat;
  timestamp: number;
  accuracy: number | null;
}

export interface MovementMetrics {
  distanceMeters: number;
  currentSpeedMps: number | null;
  averageSpeedMps: number | null;
  reliableSamples: number;
  elapsedSeconds: number;
}

export const DEFAULT_WALKING_SPEED_MPS = 1.27;

/** Accepts only plausible, reasonably accurate GPS movement; stationary jitter is ignored. */
export function updateMovementMetrics(
  previous: MovementFix | null,
  current: MovementFix,
  metrics: MovementMetrics,
): { metrics: MovementMetrics; accepted: boolean } {
  if (current.accuracy !== null && current.accuracy > 40) return { metrics, accepted: false };
  if (!previous) return { metrics, accepted: false };
  const elapsedSeconds = (current.timestamp - previous.timestamp) / 1000;
  if (elapsedSeconds < 1 || elapsedSeconds > 30) return { metrics, accepted: false };

  const distanceMeters = haversineMeters(previous.point, current.point);
  const speed = distanceMeters / elapsedSeconds;
  // Ignore stationary GPS noise and physically implausible jumps.
  if (distanceMeters < 3 || speed < 0.45 || speed > 2.8) return { metrics, accepted: false };

  const distance = metrics.distanceMeters + distanceMeters;
  const elapsed = metrics.elapsedSeconds + elapsedSeconds;
  const samples = metrics.reliableSamples + 1;
  return {
    accepted: true,
    metrics: {
      distanceMeters: distance,
      currentSpeedMps: speed,
      averageSpeedMps: distance / elapsed,
      reliableSamples: samples,
      elapsedSeconds: elapsed,
    },
  };
}

export function formatWalkingSpeed(metersPerSecond: number | null): string {
  return metersPerSecond === null ? "—" : `${(metersPerSecond * 3.6).toFixed(1)} km/h`;
}
