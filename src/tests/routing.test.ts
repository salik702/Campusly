import { describe, expect, it } from "vitest";
import { fromLocalMeters } from "@/lib/geo";
import { computeRoute, evaluateProgress, findPath, isEdgeUsable, nearestNode, type RouteGraph } from "@/lib/routing";
import type { Destination, GraphEdge, GraphNode, LngLat } from "@/lib/types";
import { loadTestCampus } from "./fixtures";

const ORIGIN: LngLat = [74.379, 31.533];

function node(id: string, x: number, y: number, accessible = true): GraphNode {
  return {
    id,
    name: id,
    coordinates: fromLocalMeters(ORIGIN, x, y),
    type: "junction",
    accessible,
    status: "estimated",
    description: "",
  };
}

function edge(id: string, from: string, to: string, overrides: Partial<GraphEdge> = {}): GraphEdge {
  return {
    id,
    from,
    to,
    name: id,
    pathType: "walkway",
    accessible: true,
    restricted: false,
    bidirectional: true,
    status: "estimated",
    notes: "",
    ...overrides,
  };
}

function destination(overrides: Partial<Destination> = {}): Destination {
  return {
    id: "dest-test",
    name: "Test Place",
    category: "academic",
    buildingId: null,
    nodeId: "D",
    floor: null,
    roomNumber: null,
    coordinates: null,
    description: "",
    status: "estimated",
    photoIds: [],
    keywords: [],
    verifiedFacts: [],
    source: "",
    notes: "",
    ...overrides,
  };
}

// Diamond graph: A -> B -> D is 60 m; A -> C -> D is 100 m but C->D has steps.
const diamond: RouteGraph = {
  nodes: [node("A", 0, 0), node("B", 0, 30), node("D", 30, 30), node("C", -30, 0)],
  edges: [
    edge("ab", "A", "B", { distanceMeters: 30 }),
    edge("bd", "B", "D", { distanceMeters: 30 }),
    edge("ac", "A", "C", { distanceMeters: 30 }),
    edge("cd", "C", "D", { pathType: "steps", accessible: false, distanceMeters: 70 }),
    edge("blocked", "A", "D", { distanceMeters: 1, restricted: true }),
  ],
};

describe("isEdgeUsable", () => {
  it("rejects restricted edges for every preference", () => {
    const restricted = edge("r", "A", "B", { restricted: true });
    expect(isEdgeUsable(restricted, "shortest")).toBe(false);
    expect(isEdgeUsable(restricted, "accessible")).toBe(false);
  });

  it("rejects steps for accessible routing even if marked accessible", () => {
    const steps = edge("s", "A", "B", { pathType: "steps", accessible: true });
    expect(isEdgeUsable(steps, "shortest")).toBe(true);
    expect(isEdgeUsable(steps, "accessible")).toBe(false);
  });
});

describe("findPath (A*)", () => {
  it("finds the shortest path", () => {
    const path = findPath(diamond, "A", "D", "shortest");
    expect(path).not.toBeNull();
    expect(path!.nodeIds).toEqual(["A", "B", "D"]);
    expect(path!.distanceMeters).toBe(60);
  });

  it("returns a zero-length path when start equals end", () => {
    const path = findPath(diamond, "A", "A");
    expect(path).toEqual({ nodeIds: ["A"], edgeIds: [], distanceMeters: 0 });
  });

  it("returns null when no route exists", () => {
    expect(findPath(diamond, "A", "missing")).toBeNull();
    const disconnected: RouteGraph = { nodes: [node("A", 0, 0), node("B", 0, 10)], edges: [] };
    expect(findPath(disconnected, "A", "B")).toBeNull();
  });

  it("respects one-way edges", () => {
    const oneWay: RouteGraph = {
      nodes: [node("A", 0, 0), node("B", 0, 10)],
      edges: [edge("ab", "A", "B", { bidirectional: false })],
    };
    expect(findPath(oneWay, "A", "B")).not.toBeNull();
    expect(findPath(oneWay, "B", "A")).toBeNull();
  });
});

describe("computeRoute", () => {
  it("builds a route from a start node to a mapped destination", () => {
    const outcome = computeRoute({
      graph: diamond,
      from: { nodeId: "A" },
      destination: destination(),
      preference: "shortest",
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.nodeIds).toEqual(["A", "B", "D"]);
    expect(outcome.route.distanceMeters).toBe(60);
    expect(outcome.route.steps[0].kind).toBe("depart");
    expect(outcome.route.steps[outcome.route.steps.length - 1].kind).toBe("arrive");
    expect(outcome.route.coordinates).toHaveLength(3);
  });

  it("fails honestly for an unmapped destination", () => {
    const outcome = computeRoute({
      graph: diamond,
      from: { nodeId: "A" },
      destination: destination({ nodeId: null }),
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe("destination-unmapped");
  });

  it("fails when the start is not on the graph", () => {
    const outcome = computeRoute({ graph: diamond, from: { nodeId: "nope" }, destination: destination() });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe("no-start");
  });

  it("snaps a free coordinate to the nearest walkway node", () => {
    const start = fromLocalMeters(ORIGIN, 0, -20);
    const outcome = computeRoute({ graph: diamond, from: start, destination: destination() });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.startNodeId).toBe("A");
    expect(outcome.route.snappedStart).toBe(true);
    expect(outcome.route.snapDistanceMeters).toBeCloseTo(20, 0);
    // Drawn line starts at the real position and the snap walk is added to the total.
    expect(outcome.route.coordinates).toHaveLength(4);
    expect(outcome.route.distanceMeters).toBeCloseTo(80, 0);
  });

  it("keeps surveyed intermediate walkway points in the route and step distance", () => {
    const start = fromLocalMeters(ORIGIN, 0, 0);
    const bend = fromLocalMeters(ORIGIN, 0, 35);
    const end = fromLocalMeters(ORIGIN, 0, 60);
    const graph: RouteGraph = {
      nodes: [node("A", 0, 0), node("B", 0, 60)],
      edges: [edge("surveyed", "A", "B", { pathCoordinates: [start, bend, end] })],
    };
    const outcome = computeRoute({ graph, from: { nodeId: "A" }, destination: destination({ nodeId: "B" }) });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.coordinates).toHaveLength(3);
    expect(outcome.route.coordinates[1]).toEqual(bend);
    expect(outcome.route.distanceMeters).toBeCloseTo(60, 0);
    expect(outcome.route.steps[1].distanceMeters).toBeCloseTo(60, 0);
  });

  it("scales route progress consistently when a walkway has a measured length", () => {
    const graph: RouteGraph = {
      nodes: [node("A", 0, 0), node("B", 0, 60)],
      edges: [edge("measured", "A", "B", { distanceMeters: 80 })],
    };
    const outcome = computeRoute({ graph, from: { nodeId: "A" }, destination: destination({ nodeId: "B" }) });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.distanceMeters).toBe(80);
    expect(outcome.route.steps[1].distanceMeters).toBe(80);
    const progress = evaluateProgress(outcome.route, outcome.route.coordinates[1]);
    expect(progress?.fraction).toBe(1);
    expect(progress?.remainingMeters).toBe(0);
  });
});

describe("computeRoute on the real campus dataset", () => {
  const campus = loadTestCampus();

  it("routes from the main gate to the cafeteria", () => {
    const target = campus.destinations.find((d) => d.id === "dest-cafeteria")!;
    const outcome = computeRoute({
      graph: { nodes: campus.nodes, edges: campus.edges },
      landmarks: campus.landmarks,
      from: { nodeId: "gate" },
      destination: target,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.nodeIds[0]).toBe("gate");
    expect(outcome.route.nodeIds[outcome.route.nodeIds.length - 1]).toBe(target.nodeId);
    expect(outcome.route.distanceMeters).toBeGreaterThan(50);
    expect(outcome.route.steps.length).toBeGreaterThanOrEqual(3);
  });

  it("gives the playground a longer step-free route via the ramp", () => {
    const target = campus.destinations.find((d) => d.id === "dest-playground")!;
    const graph = { nodes: campus.nodes, edges: campus.edges };
    const shortest = computeRoute({ graph, landmarks: campus.landmarks, from: { nodeId: "lawn_junction" }, destination: target, preference: "shortest" });
    const accessible = computeRoute({ graph, landmarks: campus.landmarks, from: { nodeId: "lawn_junction" }, destination: target, preference: "accessible" });
    expect(shortest.ok).toBe(true);
    expect(accessible.ok).toBe(true);
    if (!shortest.ok || !accessible.ok) return;
    expect(shortest.route.usesSteps).toBe(true);
    expect(accessible.route.usesSteps).toBe(false);
    expect(accessible.route.nodeIds).toContain("playground_ramp");
    expect(accessible.route.distanceMeters).toBeGreaterThan(shortest.route.distanceMeters);
  });

  it("attaches a landmark photo to at least one step when landmarks are supplied", () => {
    const target = campus.destinations.find((d) => d.id === "dest-rc-building")!;
    const outcome = computeRoute({
      graph: { nodes: campus.nodes, edges: campus.edges },
      landmarks: campus.landmarks,
      from: { nodeId: "gate" },
      destination: target,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.steps.some((step) => Boolean(step.landmarkPhotoId))).toBe(true);
  });

  it("refuses to route to unverified, unmapped destinations", () => {
    const target = campus.destinations.find((d) => d.id === "dest-a-block")!;
    const outcome = computeRoute({
      graph: { nodes: campus.nodes, edges: campus.edges },
      from: { nodeId: "gate" },
      destination: target,
    });
    expect(outcome.ok).toBe(false);
  });

  it("never uses restricted or service edges in public routes", () => {
    const graph = { nodes: campus.nodes, edges: campus.edges };
    const target = campus.destinations.find((d) => d.id === "dest-hbs-lab-1")!;
    const outcome = computeRoute({ graph, from: { nodeId: "gate" }, destination: target });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.route.edgeIds).not.toContain("edge-service-lane");
  });
});

describe("nearestNode", () => {
  it("finds the closest node", () => {
    const found = nearestNode(diamond, fromLocalMeters(ORIGIN, 2, 27));
    expect(found?.node.id).toBe("B");
    expect(found?.distance).toBeLessThan(5);
  });

  it("returns null for an empty node list", () => {
    expect(nearestNode(diamond, ORIGIN)?.node.id).toBe("A");
  });

  it("returns null for an empty node list", () => {
    expect(nearestNode({ nodes: [], edges: [] }, ORIGIN)).toBeNull();
  });
});

describe("evaluateProgress", () => {
  const campus = loadTestCampus();
  const target = campus.destinations.find((d) => d.id === "dest-cafeteria")!;
  const outcome = computeRoute({
    graph: { nodes: campus.nodes, edges: campus.edges },
    from: { nodeId: "gate" },
    destination: target,
  });
  if (!outcome.ok) throw new Error("fixture route failed");
  const route = outcome.route;

  it("reports on-route progress near the start", () => {
    const progress = evaluateProgress(route, route.coordinates[0], { accuracy: 8 });
    expect(progress).not.toBeNull();
    expect(progress!.deviated).toBe(false);
    expect(progress!.arrived).toBe(false);
    expect(progress!.fraction).toBeLessThan(0.05);
    expect(progress!.currentStepIndex).toBe(0);
  });

  it("reports arrival at the destination", () => {
    const end = route.coordinates[route.coordinates.length - 1];
    const progress = evaluateProgress(route, end, { accuracy: 8 });
    expect(progress!.arrived).toBe(true);
    expect(progress!.deviated).toBe(false);
    expect(progress!.remainingMeters).toBeLessThan(25);
  });

  it("flags a deviation when far from the walkway", () => {
    const mid = route.coordinates[Math.floor(route.coordinates.length / 2)];
    const offRoute: LngLat = [mid[0] + 0.001, mid[1] + 0.001];
    const progress = evaluateProgress(route, offRoute, { accuracy: 8 });
    expect(progress!.deviated).toBe(true);
    expect(progress!.distanceFromRouteMeters).toBeGreaterThan(100);
  });

  it("returns null when the route has no coordinates", () => {
    expect(evaluateProgress({ coordinates: [], distanceMeters: 0, steps: [] }, ORIGIN)).toBeNull();
  });
});
