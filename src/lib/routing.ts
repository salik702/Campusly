import {
  bearingDegrees,
  compassDirection,
  formatDistance,
  haversineMeters,
  polylineLength,
  projectOnPolyline,
  WALKING_SPEED_M_PER_MIN,
} from "./geo";
import type {
  Destination,
  GraphEdge,
  GraphNode,
  Landmark,
  LngLat,
  RoutePreference,
  VerificationStatus,
} from "./types";

export interface RouteGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type RouteStepKind =
  | "depart"
  | "walk"
  | "steps"
  | "ramp"
  | "service"
  | "landmark"
  | "arrive";

export interface RouteStep {
  index: number;
  kind: RouteStepKind;
  nodeId: string;
  title: string;
  instruction: string;
  edgeName: string;
  distanceMeters: number;
  cumulativeMeters: number;
  pathType: GraphEdge["pathType"] | null;
  landmarkPhotoId?: string;
  landmarkTitle?: string;
  status: VerificationStatus;
}

export interface RouteResult {
  nodeIds: string[];
  edgeIds: string[];
  coordinates: LngLat[];
  /** Displayed geometry length used to align progress with measured walkway lengths. */
  geometryDistanceMeters: number;
  distanceMeters: number;
  durationMinutes: number;
  steps: RouteStep[];
  preference: RoutePreference;
  accessible: boolean;
  usesSteps: boolean;
  snappedStart: boolean;
  snapDistanceMeters: number;
  startNodeId: string;
  endNodeId: string;
  destinationId: string | null;
  destinationName: string;
  warnings: string[];
  alternativeDistanceMeters?: number;
}

export type RouteErrorCode =
  | "destination-unmapped"
  | "no-start"
  | "no-path"
  | "no-accessible-path"
  | "invalid-graph";

export type RouteOutcome =
  | { ok: true; route: RouteResult }
  | { ok: false; code: RouteErrorCode; message: string };

export interface ComputeRouteInput {
  graph: RouteGraph;
  landmarks?: Landmark[];
  from: LngLat | { nodeId: string };
  destination: Destination;
  preference?: RoutePreference;
}

/** Great-circle lower bound used as the A* heuristic. */
function heuristic(a: LngLat, b: LngLat): number {
  return haversineMeters(a, b);
}

function edgeLength(edge: GraphEdge, nodesById: Map<string, GraphNode>): number {
  if (edge.pathCoordinates && edge.pathCoordinates.length >= 2) return polylineLength(edge.pathCoordinates);
  if (typeof edge.distanceMeters === "number" && edge.distanceMeters > 0) return edge.distanceMeters;
  const a = nodesById.get(edge.from);
  const b = nodesById.get(edge.to);
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return haversineMeters(a.coordinates, b.coordinates);
}

export function isEdgeUsable(edge: GraphEdge, preference: RoutePreference): boolean {
  if (edge.restricted) return false;
  if (preference === "accessible") {
    if (!edge.accessible) return false;
    if (edge.pathType === "steps" || edge.pathType === "service") return false;
  }
  return true;
}

/** Returns adjacency list honouring one-way edges. */
function buildAdjacency(
  graph: RouteGraph,
  preference: RoutePreference,
): Map<string, { edge: GraphEdge; next: string; length: number }[]> {
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));
  const adjacency = new Map<string, { edge: GraphEdge; next: string; length: number }[]>();
  for (const node of graph.nodes) adjacency.set(node.id, []);
  for (const edge of graph.edges) {
    if (!isEdgeUsable(edge, preference)) continue;
    const length = edgeLength(edge, nodesById);
    if (!Number.isFinite(length)) continue;
    if (!adjacency.has(edge.from) || !adjacency.has(edge.to)) continue;
    adjacency.get(edge.from)!.push({ edge, next: edge.to, length });
    if (edge.bidirectional) {
      adjacency.get(edge.to)!.push({ edge, next: edge.from, length });
    }
  }
  return adjacency;
}

/** A* shortest path between two graph nodes. Returns null when unreachable. */
export function findPath(
  graph: RouteGraph,
  startNodeId: string,
  endNodeId: string,
  preference: RoutePreference = "shortest",
): { nodeIds: string[]; edgeIds: string[]; distanceMeters: number } | null {
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));
  const start = nodesById.get(startNodeId);
  const end = nodesById.get(endNodeId);
  if (!start || !end) return null;
  if (startNodeId === endNodeId) {
    return { nodeIds: [startNodeId], edgeIds: [], distanceMeters: 0 };
  }

  const adjacency = buildAdjacency(graph, preference);
  const gScore = new Map<string, number>([[startNodeId, 0]]);
  const cameFrom = new Map<string, { previous: string; edgeId: string }>();
  const open = new Set<string>([startNodeId]);
  const fScore = new Map<string, number>([[startNodeId, heuristic(start.coordinates, end.coordinates)]]);
  const closed = new Set<string>();

  while (open.size > 0) {
    // Small graphs (tens of nodes) — a linear scan is faster and simpler than a heap.
    let current = "";
    let bestF = Number.POSITIVE_INFINITY;
    for (const id of open) {
      const f = fScore.get(id) ?? Number.POSITIVE_INFINITY;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }
    if (current === endNodeId) {
      const nodeIds: string[] = [current];
      const edgeIds: string[] = [];
      let cursor = current;
      while (cameFrom.has(cursor)) {
        const link = cameFrom.get(cursor)!;
        edgeIds.unshift(link.edgeId);
        nodeIds.unshift(link.previous);
        cursor = link.previous;
      }
      return { nodeIds, edgeIds, distanceMeters: gScore.get(endNodeId) ?? 0 };
    }
    open.delete(current);
    closed.add(current);
    const currentG = gScore.get(current) ?? Number.POSITIVE_INFINITY;
    for (const neighbour of adjacency.get(current) ?? []) {
      if (closed.has(neighbour.next)) continue;
      const tentative = currentG + neighbour.length;
      if (tentative < (gScore.get(neighbour.next) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(neighbour.next, { previous: current, edgeId: neighbour.edge.id });
        gScore.set(neighbour.next, tentative);
        fScore.set(
          neighbour.next,
          tentative + heuristic(nodesById.get(neighbour.next)!.coordinates, end.coordinates),
        );
        open.add(neighbour.next);
      }
    }
  }
  return null;
}

/** All graph nodes connected to a given node (ignoring direction and restrictions). */
export function connectedComponent(graph: RouteGraph, startNodeId: string): Set<string> {
  const neighbours = new Map<string, Set<string>>();
  for (const node of graph.nodes) neighbours.set(node.id, new Set());
  for (const edge of graph.edges) {
    if (!neighbours.has(edge.from) || !neighbours.has(edge.to)) continue;
    neighbours.get(edge.from)!.add(edge.to);
    neighbours.get(edge.to)!.add(edge.from);
  }
  const seen = new Set<string>([startNodeId]);
  const queue = [startNodeId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const next of neighbours.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** Nearest graph node to a position, optionally restricted to accessible nodes. */
export function nearestNode(
  graph: RouteGraph,
  point: LngLat,
  options: { accessibleOnly?: boolean; excludeService?: boolean } = {},
): { node: GraphNode; distance: number } | null {
  let best: { node: GraphNode; distance: number } | null = null;
  for (const node of graph.nodes) {
    if (options.accessibleOnly && !node.accessible) continue;
    if (options.excludeService && node.type === "service") continue;
    const distance = haversineMeters(point, node.coordinates);
    if (!best || distance < best.distance) best = { node, distance };
  }
  return best;
}

function buildSteps(
  nodeIds: string[],
  edgeIds: string[],
  nodesById: Map<string, GraphNode>,
  edgesById: Map<string, GraphEdge>,
  landmarksByNode: Map<string, Landmark>,
  destination: Destination,
): RouteStep[] {
  const steps: RouteStep[] = [];
  let cumulative = 0;

  const firstNode = nodesById.get(nodeIds[0])!;
  steps.push({
    index: 0,
    kind: "depart",
    nodeId: firstNode.id,
    title: "Start",
    instruction: `Start from ${firstNode.name}.`,
    edgeName: "",
    distanceMeters: 0,
    cumulativeMeters: 0,
    pathType: null,
    status: firstNode.status,
  });

  for (let i = 0; i < edgeIds.length; i += 1) {
    const from = nodesById.get(nodeIds[i])!;
    const to = nodesById.get(nodeIds[i + 1])!;
    const edge = edgesById.get(edgeIds[i])!;
    const traversed = edge.pathCoordinates
      ? edge.from === from.id ? edge.pathCoordinates : [...edge.pathCoordinates].reverse()
      : [from.coordinates, to.coordinates];
    const length = edge.pathCoordinates ? polylineLength(traversed) : edgeLength(edge, nodesById);
    cumulative += length;
    const firstDifferent = traversed.findIndex((point, index) => index > 0 && haversineMeters(traversed[0], point) > 0.5);
    const direction = compassDirection(bearingDegrees(traversed[0], traversed[firstDifferent > 0 ? firstDifferent : traversed.length - 1]));
    const isLast = i === edgeIds.length - 1;

    let kind: RouteStepKind = "walk";
    let title = `Walk ${direction}`;
    let instruction = "";

    if (edge.pathType === "steps") {
      kind = "steps";
      title = `Take the steps ${direction}`;
      instruction = `Take the steps ${direction} toward ${to.name}.`;
    } else if (edge.pathType === "ramp") {
      kind = "ramp";
      title = `Follow the ramp ${direction}`;
      instruction = `Follow the step-free ramp ${direction} toward ${to.name}.`;
    } else if (edge.pathType === "service") {
      kind = "service";
      title = `Continue ${direction}`;
      instruction = `Continue ${direction} toward ${to.name}.`;
    } else if (edge.name && edge.name !== "Campus walkway") {
      title = `Head ${direction} along ${edge.name}`;
      instruction = `Head ${direction} along ${edge.name} toward ${to.name}.`;
    } else {
      instruction = `Head ${direction} toward ${to.name}.`;
    }

    const landmark = landmarksByNode.get(to.id);
    if (landmark) {
      kind = landmark && !isLast ? "landmark" : kind;
      title = `${title} — look for ${landmark.title}`;
      instruction = `${instruction} ${landmark.instruction}`.trim();
    }

    if (isLast) {
      instruction = `${instruction} ${destination.name} will be on this side.`.trim();
    }

    steps.push({
      index: steps.length,
      kind,
      nodeId: to.id,
      title,
      instruction,
      edgeName: edge.name,
      distanceMeters: length,
      cumulativeMeters: cumulative,
      pathType: edge.pathType,
      landmarkPhotoId: landmark?.photoId,
      landmarkTitle: landmark?.title,
      status: edge.status,
    });
  }

  steps.push({
    index: steps.length,
    kind: "arrive",
    nodeId: nodeIds[nodeIds.length - 1],
    title: `Arrive at ${destination.name}`,
    instruction:
      destination.status === "verified"
        ? `You have arrived at ${destination.name}.`
        : `You should now be at ${destination.name}. This location is marked “${destination.status}” — confirm on site.`,
    edgeName: "",
    distanceMeters: 0,
    cumulativeMeters: cumulative,
    pathType: null,
    status: destination.status,
  });

  return steps;
}

const STATUS_MESSAGES: Record<VerificationStatus, string> = {
  verified: "",
  estimated:
    "This location is estimated from photos and public references. Confirm the exact entrance on site.",
  demonstration:
    "This location is a demonstration placeholder and is not yet verified. Confirm with campus staff.",
  unverified: "This location has not been verified yet.",
};

export function statusNotice(status: VerificationStatus, name: string): string | null {
  if (status === "verified") return null;
  return `${name}: ${STATUS_MESSAGES[status]}`;
}

/** Main routing entry point: snaps start, runs A* and builds turn-by-turn steps. */
export function computeRoute(input: ComputeRouteInput): RouteOutcome {
  const { graph, landmarks = [], from, destination } = input;
  const preference = input.preference ?? "shortest";
  const warnings: string[] = [];

  if (!destination.nodeId) {
    return {
      ok: false,
      code: "destination-unmapped",
      message: `${destination.name} has no verified location on the campus map yet, so a route cannot be drawn. Ask campus staff or add a confirmed location in Admin.`,
    };
  }
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));
  const edgesById = new Map(graph.edges.map((e) => [e.id, e]));
  const landmarksByNode = new Map(landmarks.map((l) => [l.nodeId, l]));
  const targetNode = nodesById.get(destination.nodeId);
  if (!targetNode) {
    return {
      ok: false,
      code: "destination-unmapped",
      message: `${destination.name} points to a map node that no longer exists. Fix it in Admin.`,
    };
  }

  // Resolve the start node.
  let startNodeId: string;
  let snapDistance = 0;
  let snapped = false;
  if ("nodeId" in from) {
    if (!nodesById.has(from.nodeId)) {
      return { ok: false, code: "no-start", message: "The selected starting point no longer exists." };
    }
    startNodeId = from.nodeId;
  } else {
    const nearest = nearestNode(graph, from, {
      accessibleOnly: preference === "accessible",
      excludeService: true,
    });
    if (!nearest) {
      return {
        ok: false,
        code: "no-start",
        message: "There are no usable walkways near your location.",
      };
    }
    startNodeId = nearest.node.id;
    snapDistance = nearest.distance;
    snapped = snapDistance > 15;
    if (snapDistance > 400) {
      return {
        ok: false,
        code: "no-start",
        message:
          "You appear to be far from the mapped campus walkways. Move closer to campus or pick a starting point manually.",
      };
    }
    if (snapped) {
      warnings.push(
        `Your position was connected to ${nearest.node.name}, about ${formatDistance(snapDistance)} away.`,
      );
    }
  }

  let endNodeId = targetNode.id;
  if (preference === "accessible" && !targetNode.accessible) {
    const alternative = nearestNode(
      { nodes: graph.nodes.filter((n) => n.accessible && n.type !== "service"), edges: [] },
      targetNode.coordinates,
    );
    if (!alternative) {
      return {
        ok: false,
        code: "no-accessible-path",
        message: `${destination.name} does not have a step-free entrance mapped yet.`,
      };
    }
    endNodeId = alternative.node.id;
    warnings.push(
      `The entrance for ${destination.name} is not marked step-free, so the route ends at ${alternative.node.name}, about ${formatDistance(alternative.distance)} away.`,
    );
  }

  const path = findPath(graph, startNodeId, endNodeId, preference);
  if (!path && preference === "accessible") {
    return {
      ok: false,
      code: "no-accessible-path",
      message: `No step-free route to ${destination.name} is mapped yet. Try the shortest route or contact campus staff for assistance.`,
    };
  }
  if (!path) {
    return {
      ok: false,
      code: "no-path",
      message: `No walking route to ${destination.name} could be found. The walkways may be disconnected — check the graph in Admin.`,
    };
  }

  let alternativeDistanceMeters: number | undefined;
  if (preference === "accessible") {
    const shortest = findPath(graph, startNodeId, endNodeId, "shortest");
    if (shortest) alternativeDistanceMeters = shortest.distanceMeters;
  }

  const nodeIds = path.nodeIds;
  const coordinates: LngLat[] = [];
  if (nodeIds.length === 1) coordinates.push(nodesById.get(nodeIds[0])!.coordinates);
  else for (let index = 0; index < path.edgeIds.length; index += 1) {
    const edge = edgesById.get(path.edgeIds[index])!;
    const from = nodesById.get(nodeIds[index])!;
    const to = nodesById.get(nodeIds[index + 1])!;
    const segment = edge.pathCoordinates
      ? edge.from === from.id ? edge.pathCoordinates : [...edge.pathCoordinates].reverse()
      : [from.coordinates, to.coordinates];
    coordinates.push(...(coordinates.length ? segment.slice(1) : segment));
  }
  const usesSteps = path.edgeIds.some((id) => edgesById.get(id)?.pathType === "steps");
  const steps = buildSteps(nodeIds, path.edgeIds, nodesById, edgesById, landmarksByNode, destination);

  const destinationNotice = statusNotice(destination.status, destination.name);
  if (destinationNotice) warnings.push(destinationNotice);
  if (snapped) {
    // Slightly inflate the distance for the walk from the real position to the snapped node.
    warnings.push("Turn-by-turn steps begin at the nearest mapped walkway.");
  }

  // Prepend the real start point so the drawn line begins where the user is.
  const startCoordinate = "nodeId" in from ? coordinates[0] : (from as LngLat);
  const drawnCoordinates: LngLat[] =
    "nodeId" in from ? coordinates : [startCoordinate, ...coordinates];
  const distanceMeters = path.distanceMeters + ("nodeId" in from ? 0 : snapDistance);

  return {
    ok: true,
    route: {
      nodeIds,
      edgeIds: path.edgeIds,
      coordinates: drawnCoordinates,
      geometryDistanceMeters: polylineLength(drawnCoordinates),
      distanceMeters,
      durationMinutes: Math.max(1, Math.ceil(distanceMeters / WALKING_SPEED_M_PER_MIN)),
      steps,
      preference,
      accessible: preference === "accessible",
      usesSteps,
      snappedStart: snapped,
      snapDistanceMeters: snapDistance,
      startNodeId,
      endNodeId,
      destinationId: destination.id,
      destinationName: destination.name,
      warnings,
      alternativeDistanceMeters,
    },
  };
}

export interface ProgressEvaluation {
  /** Closest point on the route to the user. */
  snappedPoint: LngLat;
  distanceFromRouteMeters: number;
  alongRouteMeters: number;
  remainingMeters: number;
  remainingMinutes: number;
  fraction: number;
  /** Index into route.steps for the step the user is currently walking. */
  currentStepIndex: number;
  deviated: boolean;
  arrived: boolean;
}

/** Tracks walking progress and flags when the user leaves the route corridor. */
export function evaluateProgress(
  route: Pick<RouteResult, "coordinates" | "distanceMeters" | "steps"> & Partial<Pick<RouteResult, "geometryDistanceMeters">>,
  position: LngLat,
  options: { accuracy?: number; deviationThreshold?: number; arrivalRadius?: number } = {},
): ProgressEvaluation | null {
  const projection = projectOnPolyline(position, route.coordinates);
  if (!projection) return null;
  const accuracy = Math.max(0, options.accuracy ?? 0);
  // GPS noise grows with reported accuracy; never let a noisy fix trigger an instant recalculation.
  const threshold = options.deviationThreshold ?? Math.max(28, accuracy * 1.6);
  const arrivalRadius = options.arrivalRadius ?? 22;
  const geometryDistance = route.geometryDistanceMeters ?? polylineLength(route.coordinates);
  const alongRouteMeters = geometryDistance > 0 ? projection.alongRoute * (route.distanceMeters / geometryDistance) : 0;
  const remainingMeters = Math.max(0, route.distanceMeters - alongRouteMeters);
  const arrived =
    remainingMeters <= arrivalRadius || haversineMeters(position, route.coordinates[route.coordinates.length - 1]) <= arrivalRadius;

  let currentStepIndex = 0;
  for (let i = 0; i < route.steps.length; i += 1) {
    if (route.steps[i].cumulativeMeters <= alongRouteMeters + 1) currentStepIndex = i;
  }

  return {
    snappedPoint: projection.point,
    distanceFromRouteMeters: projection.distance,
    alongRouteMeters,
    remainingMeters,
    remainingMinutes: remainingMeters / WALKING_SPEED_M_PER_MIN,
    fraction: route.distanceMeters > 0 ? Math.min(1, alongRouteMeters / route.distanceMeters) : 1,
    currentStepIndex,
    deviated: !arrived && projection.distance > threshold,
    arrived,
  };
}
