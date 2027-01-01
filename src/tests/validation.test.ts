import { describe, expect, it } from "vitest";
import { buildGraphReport, summariseIssues, validateCampusData } from "@/lib/validation";
import type { CampusData } from "@/lib/types";
import { loadTestCampus } from "./fixtures";

function withEdges(data: CampusData, edges: CampusData["edges"]): CampusData {
  return { ...structuredClone(data), edges };
}

describe("shipped campus dataset", () => {
  const data = loadTestCampus();
  const result = validateCampusData(data);

  it("parses against the Zod schema", () => {
    expect(result.data).not.toBeNull();
  });

  it("has zero validation errors", () => {
    const errors = result.issues.filter((i) => i.severity === "error");
    expect(errors).toEqual([]);
  });

  it("has a single connected walkway graph containing the gate", () => {
    const graph = buildGraphReport(data);
    expect(graph.componentCount).toBe(1);
    expect(graph.components[0].hasEntrance).toBe(true);
    expect(graph.isolatedNodeIds).toEqual([]);
    expect(graph.brokenEdgeIds).toEqual([]);
  });

  it("has no reachable-but-disconnected destinations", () => {
    expect(result.graph?.unreachableDestinationIds).toEqual([]);
  });

  it("keeps unverified places unmapped rather than inventing coordinates", () => {
    const unverified = data.destinations.filter((d) => d.status === "unverified");
    expect(unverified.length).toBeGreaterThan(0);
    for (const destination of unverified) {
      expect(destination.nodeId, `${destination.id} must not have a node`).toBeNull();
    }
  });

  it("includes a verified main entrance", () => {
    const gate = data.destinations.find((d) => d.id === "dest-main-entrance");
    expect(gate?.status).toBe("verified");
    expect(gate?.nodeId).toBe("gate");
  });

  it("summarises issue counts consistently", () => {
    const summary = summariseIssues(result.issues);
    expect(summary.errors + summary.warnings + summary.infos).toBe(result.issues.length);
    expect(summary.errors).toBe(0);
  });
});

describe("validation catches structural problems", () => {
  const base = loadTestCampus();

  it("flags duplicate ids", () => {
    const data = structuredClone(base);
    data.nodes.push({ ...data.nodes[0] });
    const result = validateCampusData(data);
    expect(result.issues.some((i) => i.code === "duplicate-id" && i.severity === "error")).toBe(true);
  });

  it("flags an edge that points at a missing node", () => {
    const data = withEdges(base, [
      ...base.edges,
      {
        id: "edge-broken",
        from: "gate",
        to: "does_not_exist",
        name: "Broken",
        pathType: "walkway",
        accessible: true,
        restricted: false,
        bidirectional: true,
        status: "unverified",
        notes: "",
      },
    ]);
    const result = validateCampusData(data);
    expect(result.issues.some((i) => i.code === "edge-to-missing" && i.entityId === "edge-broken")).toBe(true);
    expect(result.graph?.brokenEdgeIds).toContain("edge-broken");
  });

  it("detects a disconnected walkway component", () => {
    const data = withEdges(
      base,
      base.edges.filter((e) => e.id !== "edge-playground-walk"),
    );
    const result = validateCampusData(data);
    expect(result.graph!.componentCount).toBeGreaterThan(1);
    expect(result.issues.some((i) => i.code === "disconnected-component")).toBe(true);
    expect(result.graph!.unreachableDestinationIds).toContain("dest-playground");
  });

  it("detects an isolated node", () => {
    const data = withEdges(
      base,
      base.edges.filter((e) => e.from !== "service_yard" && e.to !== "service_yard"),
    );
    const result = validateCampusData(data);
    expect(result.graph!.isolatedNodeIds).toContain("service_yard");
    expect(result.issues.some((i) => i.code === "isolated-node" && i.entityId === "service_yard")).toBe(true);
  });

  it("flags steps marked accessible as a warning", () => {
    const data = withEdges(
      base,
      base.edges.map((e) => (e.id === "edge-playground-steps" ? { ...e, accessible: true } : e)),
    );
    const result = validateCampusData(data);
    expect(result.issues.some((i) => i.code === "steps-accessible" && i.entityId === "edge-playground-steps")).toBe(true);
  });

  it("flags a destination pointing at a missing building", () => {
    const data = structuredClone(base);
    data.destinations[0].buildingId = "bld-ghost";
    const result = validateCampusData(data);
    expect(result.issues.some((i) => i.code === "destination-building-missing" && i.entityId === data.destinations[0].id)).toBe(true);
  });

  it("flags a verified destination with no map location", () => {
    const data = structuredClone(base);
    const target = data.destinations.find((d) => d.id === "dest-washrooms")!;
    target.status = "verified";
    const result = validateCampusData(data);
    expect(result.issues.some((i) => i.code === "verified-without-node" && i.entityId === "dest-washrooms")).toBe(true);
  });

  it("reports schema errors for malformed input", () => {
    const result = validateCampusData({ meta: {}, buildings: [] });
    expect(result.data).toBeNull();
    expect(result.graph).toBeNull();
    expect(result.issues.length).toBeGreaterThan(0);
    expect(result.issues.every((i) => i.code === "schema" && i.severity === "error")).toBe(true);
  });

  it("flags a building outside the campus boundary", () => {
    const data = structuredClone(base);
    const building = data.buildings[0];
    building.footprint = [
      [74.4, 31.55],
      [74.401, 31.55],
      [74.401, 31.551],
      [74.4, 31.551],
    ];
    const result = validateCampusData(data);
    expect(result.issues.some((i) => i.code === "building-outside-boundary" && i.entityId === building.id)).toBe(true);
  });
});
