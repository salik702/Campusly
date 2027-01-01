import { describe, expect, it } from "vitest";
import { exportCampusGeoJSON, geojsonTemplate, importCampusGeoJSON } from "@/lib/geojson";
import { validateCampusData } from "@/lib/validation";
import { loadTestCampus } from "./fixtures";

describe("exportCampusGeoJSON", () => {
  const data = loadTestCampus();
  const collection = exportCampusGeoJSON(data);

  it("produces a FeatureCollection", () => {
    expect(collection.type).toBe("FeatureCollection");
    expect(Array.isArray(collection.features)).toBe(true);
  });

  it("includes the boundary, every building, node, usable edge and destination", () => {
    const kinds = collection.features.map((f) => f.properties.campuslyType);
    expect(kinds.filter((k) => k === "boundary")).toHaveLength(1);
    expect(kinds.filter((k) => k === "building")).toHaveLength(data.buildings.length);
    expect(kinds.filter((k) => k === "node")).toHaveLength(data.nodes.length);
    expect(kinds.filter((k) => k === "destination")).toHaveLength(data.destinations.length);
    const usableEdges = data.edges.filter(
      (e) => data.nodes.some((n) => n.id === e.from) && data.nodes.some((n) => n.id === e.to),
    );
    expect(kinds.filter((k) => k === "edge")).toHaveLength(usableEdges.length);
  });

  it("closes polygon rings", () => {
    const boundary = collection.features.find((f) => f.properties.campuslyType === "boundary")!;
    const ring = (boundary.geometry!.coordinates as number[][][])[0];
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });

  it("stores coordinates as [lng, lat] points for nodes", () => {
    const node = collection.features.find((f) => f.properties.campuslyType === "node" && f.id === "gate")!;
    expect(node.geometry?.type).toBe("Point");
    expect(node.geometry?.coordinates).toEqual(data.nodes.find((n) => n.id === "gate")!.coordinates);
  });

  it("is JSON-serialisable", () => {
    expect(() => JSON.stringify(collection)).not.toThrow();
  });

  it("exports surveyed walkway bends as LineString geometry", () => {
    const first = data.nodes[0];
    const second = data.nodes.find((node) => node.id !== first.id)!;
    const bent = structuredClone(data);
    const middle: [number, number] = [(first.coordinates[0] + second.coordinates[0]) / 2, (first.coordinates[1] + second.coordinates[1]) / 2 + 0.00003];
    bent.edges[0].from = first.id;
    bent.edges[0].to = second.id;
    bent.edges[0].pathCoordinates = [first.coordinates, middle, second.coordinates];
    const exported = exportCampusGeoJSON(bent);
    const feature = exported.features.find((item) => item.id === bent.edges[0].id)!;
    expect(feature.geometry?.type).toBe("LineString");
    expect(feature.geometry?.coordinates).toEqual(bent.edges[0].pathCoordinates);
    const imported = importCampusGeoJSON(bent, exported).data;
    expect(imported.edges.find((item) => item.id === bent.edges[0].id)?.pathCoordinates).toEqual(bent.edges[0].pathCoordinates);
  });
});

describe("importCampusGeoJSON", () => {
  const data = loadTestCampus();

  it("round-trips an export without changing counts or introducing errors", () => {
    const exported = exportCampusGeoJSON(data);
    const { data: imported, summary } = importCampusGeoJSON(data, exported);
    expect(summary.added).toBe(0);
    expect(summary.skipped).toBe(0);
    expect(summary.updated).toBeGreaterThan(0);
    expect(imported.buildings).toHaveLength(data.buildings.length);
    expect(imported.destinations).toHaveLength(data.destinations.length);
    expect(imported.nodes).toHaveLength(data.nodes.length);
    expect(imported.edges).toHaveLength(data.edges.length);
    const validation = validateCampusData(imported);
    expect(validation.issues.filter((i) => i.severity === "error")).toEqual([]);
  });

  it("adds a new building feature from the template", () => {
    const { data: imported, summary } = importCampusGeoJSON(data, geojsonTemplate());
    expect(summary.added).toBeGreaterThanOrEqual(1);
    expect(imported.buildings.some((b) => b.id === "bld-example")).toBe(true);
    expect(imported.nodes.some((n) => n.id === "example_node")).toBe(true);
    expect(imported.buildings.some((b) => b.id === "bld-example" && b.status === "unverified")).toBe(true);
  });

  it("skips unknown feature types with a message", () => {
    const { summary } = importCampusGeoJSON(data, {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: "x",
          geometry: { type: "Point", coordinates: [74.379, 31.533] },
          properties: { name: "Mystery" },
        },
      ],
    });
    expect(summary.skipped).toBe(1);
    expect(summary.messages[0]).toContain("Mystery");
  });

  it("rejects non-FeatureCollection input without modifying data", () => {
    const { data: imported, summary } = importCampusGeoJSON(data, { hello: "world" });
    expect(summary.messages[0]).toContain("FeatureCollection");
    expect(imported.buildings).toHaveLength(data.buildings.length);
  });

  it("skips invalid building features without corrupting the dataset", () => {
    const { summary } = importCampusGeoJSON(data, {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: "bad-building",
          geometry: { type: "Polygon", coordinates: [[[74.378, 31.533], [74.3781, 31.533], [74.3781, 31.5331], [74.378, 31.533]]] },
          properties: { campuslyType: "building", name: "" },
        },
      ],
    });
    expect(summary.skipped).toBe(1);
    expect(summary.added).toBe(0);
  });
});
