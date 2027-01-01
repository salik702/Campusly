import { haversineMeters, pointInPolygon, toLocalMeters } from "./geo";
import { CampusDataSchema, type CampusData } from "./types";

export type IssueSeverity = "error" | "warning" | "info";

export interface ValidationIssue {
  severity: IssueSeverity;
  code: string;
  message: string;
  entityId?: string;
  collection?: string;
}

export interface GraphReport {
  nodeCount: number;
  edgeCount: number;
  componentCount: number;
  components: { nodeIds: string[]; size: number; hasEntrance: boolean }[];
  isolatedNodeIds: string[];
  unreachableDestinationIds: string[];
  brokenEdgeIds: string[];
  unmappedDestinations: number;
  restrictedEdgeCount: number;
  inaccessibleEdgeCount: number;
}

export interface ValidationReport {
  valid: boolean;
  issues: ValidationIssue[];
  graph: GraphReport;
}

function isDuplicate(values: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) dupes.add(value);
    seen.add(value);
  }
  return [...dupes];
}

/** Connectivity, broken references and accessibility summary for a campus dataset. */
export function buildGraphReport(data: CampusData): GraphReport {
  const nodeIds = new Set(data.nodes.map((n) => n.id));
  const brokenEdgeIds: string[] = [];
  const neighbours = new Map<string, Set<string>>();
  for (const node of data.nodes) neighbours.set(node.id, new Set());
  for (const edge of data.edges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
      brokenEdgeIds.push(edge.id);
      continue;
    }
    neighbours.get(edge.from)!.add(edge.to);
    neighbours.get(edge.to)!.add(edge.from);
  }

  const visited = new Set<string>();
  const components: GraphReport["components"] = [];
  for (const node of data.nodes) {
    if (visited.has(node.id)) continue;
    const stack = [node.id];
    const members: string[] = [];
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      members.push(current);
      for (const next of neighbours.get(current) ?? []) {
        if (!visited.has(next)) stack.push(next);
      }
    }
    components.push({
      nodeIds: members.sort(),
      size: members.length,
      hasEntrance: members.some((id) => data.nodes.find((n) => n.id === id)?.type === "gate"),
    });
  }
  components.sort((a, b) => b.size - a.size);

  const isolatedNodeIds = data.nodes
    .filter((n) => (neighbours.get(n.id)?.size ?? 0) === 0)
    .map((n) => n.id);

  const main = new Set(components[0]?.nodeIds ?? []);
  const unreachableDestinationIds = data.destinations
    .filter((d) => d.nodeId && !main.has(d.nodeId))
    .map((d) => d.id);

  return {
    nodeCount: data.nodes.length,
    edgeCount: data.edges.length,
    componentCount: components.length,
    components,
    isolatedNodeIds,
    unreachableDestinationIds,
    brokenEdgeIds,
    unmappedDestinations: data.destinations.filter((d) => !d.nodeId).length,
    restrictedEdgeCount: data.edges.filter((e) => e.restricted).length,
    inaccessibleEdgeCount: data.edges.filter((e) => !e.accessible).length,
  };
}

/**
 * Full structural validation: Zod schema first, then referential and graph checks.
 * Used by the Admin panel before saving/importing and by API routes.
 */
export function validateCampusData(input: unknown): { data: CampusData | null; issues: ValidationIssue[]; graph: GraphReport | null } {
  const parsed = CampusDataSchema.safeParse(input);
  const issues: ValidationIssue[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      issues.push({
        severity: "error",
        code: "schema",
        message: `${issue.path.join(".") || "dataset"}: ${issue.message}`,
        collection: String(issue.path[0] ?? ""),
      });
    }
    return { data: null, issues, graph: null };
  }
  const data = parsed.data;

  const checkDuplicates = (collection: string, ids: string[]) => {
    for (const id of isDuplicate(ids)) {
      issues.push({ severity: "error", code: "duplicate-id", message: `Duplicate ${collection} id “${id}”.`, entityId: id, collection });
    }
  };
  checkDuplicates("building", data.buildings.map((b) => b.id));
  checkDuplicates("destination", data.destinations.map((d) => d.id));
  checkDuplicates("node", data.nodes.map((n) => n.id));
  checkDuplicates("edge", data.edges.map((e) => e.id));
  checkDuplicates("photo", data.photos.map((p) => p.id));
  checkDuplicates("landmark node", data.landmarks.map((l) => l.nodeId));
  checkDuplicates("category", data.categories.map((c) => c.id));

  const buildingIds = new Set(data.buildings.map((b) => b.id));
  const nodeIds = new Set(data.nodes.map((n) => n.id));
  const photoIds = new Set(data.photos.map((p) => p.id));
  const destinationIds = new Set(data.destinations.map((d) => d.id));
  const nodesById = new Map(data.nodes.map((n) => [n.id, n]));

  for (const edge of data.edges) {
    if (!nodeIds.has(edge.from)) {
      issues.push({ severity: "error", code: "edge-from-missing", message: `Edge “${edge.id}” starts at unknown node “${edge.from}”.`, entityId: edge.id, collection: "edges" });
    }
    if (!nodeIds.has(edge.to)) {
      issues.push({ severity: "error", code: "edge-to-missing", message: `Edge “${edge.id}” ends at unknown node “${edge.to}”.`, entityId: edge.id, collection: "edges" });
    }
    if (edge.from === edge.to) {
      issues.push({ severity: "warning", code: "edge-self-loop", message: `Edge “${edge.id}” connects a node to itself.`, entityId: edge.id, collection: "edges" });
    }
    if (edge.pathType === "steps" && edge.accessible) {
      issues.push({ severity: "warning", code: "steps-accessible", message: `Edge “${edge.id}” is marked as steps but also accessible. Accessible routing skips steps regardless.`, entityId: edge.id, collection: "edges" });
    }
    const a = nodesById.get(edge.from);
    const b = nodesById.get(edge.to);
    if (edge.pathCoordinates?.length && a && b) {
      const first = edge.pathCoordinates[0];
      const last = edge.pathCoordinates[edge.pathCoordinates.length - 1];
      if (haversineMeters(first, a.coordinates) > 8 || haversineMeters(last, b.coordinates) > 8) {
        issues.push({ severity: "warning", code: "edge-geometry-endpoint-mismatch", message: `Walkway “${edge.name}” geometry should begin at its From node and end at its To node (within 8 m).`, entityId: edge.id, collection: "edges" });
      }
      if (edge.pathCoordinates.some((point) => !pointInPolygon(point, data.meta.boundary))) {
        issues.push({ severity: "warning", code: "edge-geometry-outside-boundary", message: `Walkway “${edge.name}” has geometry outside the campus boundary.`, entityId: edge.id, collection: "edges" });
      }
    }
    if (a && b && haversineMeters(a.coordinates, b.coordinates) < 0.5) {
      issues.push({ severity: "warning", code: "edge-zero-length", message: `Edge “${edge.id}” has almost zero length.`, entityId: edge.id, collection: "edges" });
    }
  }

  for (const destination of data.destinations) {
    if (destination.buildingId && !buildingIds.has(destination.buildingId)) {
      issues.push({ severity: "error", code: "destination-building-missing", message: `Destination “${destination.name}” points to unknown building “${destination.buildingId}”.`, entityId: destination.id, collection: "destinations" });
    }
    if (destination.nodeId && !nodeIds.has(destination.nodeId)) {
      issues.push({ severity: "error", code: "destination-node-missing", message: `Destination “${destination.name}” points to unknown node “${destination.nodeId}”.`, entityId: destination.id, collection: "destinations" });
    }
    if (!destination.nodeId && destination.status === "verified") {
      issues.push({ severity: "warning", code: "verified-without-node", message: `“${destination.name}” is marked verified but has no map location.`, entityId: destination.id, collection: "destinations" });
    }
    if (destination.nodeId && !destination.coordinates) {
      issues.push({ severity: "info", code: "destination-no-coordinates", message: `“${destination.name}” has a node but no cached coordinates (coordinates are optional when a node is set).`, entityId: destination.id, collection: "destinations" });
    }
    for (const photoId of destination.photoIds) {
      if (!photoIds.has(photoId)) {
        issues.push({ severity: "error", code: "destination-photo-missing", message: `Destination “${destination.name}” references unknown photo “${photoId}”.`, entityId: destination.id, collection: "destinations" });
      }
    }
  }

  for (const building of data.buildings) {
    for (const photoId of building.photoIds) {
      if (!photoIds.has(photoId)) {
        issues.push({ severity: "error", code: "building-photo-missing", message: `Building “${building.name}” references unknown photo “${photoId}”.`, entityId: building.id, collection: "buildings" });
      }
    }
    const insideBoundary = building.footprint.filter((point) => pointInPolygon(point, data.meta.boundary));
    if (insideBoundary.length === 0) {
      issues.push({ severity: "warning", code: "building-outside-boundary", message: `Building “${building.name}” lies outside the mapped campus boundary.`, entityId: building.id, collection: "buildings" });
    }
  }

  for (const photo of data.photos) {
    if (photo.buildingId && !buildingIds.has(photo.buildingId)) {
      issues.push({ severity: "error", code: "photo-building-missing", message: `Photo “${photo.title}” points to unknown building “${photo.buildingId}”.`, entityId: photo.id, collection: "photos" });
    }
    if (photo.destinationId && !destinationIds.has(photo.destinationId)) {
      issues.push({ severity: "error", code: "photo-destination-missing", message: `Photo “${photo.title}” points to unknown destination “${photo.destinationId}”.`, entityId: photo.id, collection: "photos" });
    }
    if (photo.landmarkNodeId && !nodeIds.has(photo.landmarkNodeId)) {
      issues.push({ severity: "error", code: "photo-node-missing", message: `Photo “${photo.title}” points to unknown node “${photo.landmarkNodeId}”.`, entityId: photo.id, collection: "photos" });
    }
  }

  for (const landmark of data.landmarks) {
    if (!nodeIds.has(landmark.nodeId)) {
      issues.push({ severity: "error", code: "landmark-node-missing", message: `Landmark “${landmark.title}” points to unknown node “${landmark.nodeId}”.`, entityId: landmark.nodeId, collection: "landmarks" });
    }
    if (!photoIds.has(landmark.photoId)) {
      issues.push({ severity: "error", code: "landmark-photo-missing", message: `Landmark “${landmark.title}” points to unknown photo “${landmark.photoId}”.`, entityId: landmark.nodeId, collection: "landmarks" });
    }
  }

  const graph = buildGraphReport(data);

  for (const id of graph.brokenEdgeIds) {
    issues.push({ severity: "error", code: "broken-edge", message: `Edge “${id}” cannot be used because one of its nodes is missing.`, entityId: id, collection: "edges" });
  }
  for (const id of graph.isolatedNodeIds) {
    const node = nodesById.get(id);
    issues.push({ severity: "warning", code: "isolated-node", message: `Node “${node?.name ?? id}” has no walkways connected to it.`, entityId: id, collection: "nodes" });
  }
  if (graph.componentCount > 1) {
    for (const component of graph.components.slice(1)) {
      const names = component.nodeIds.map((id) => nodesById.get(id)?.name ?? id).slice(0, 4).join(", ");
      issues.push({
        severity: "warning",
        code: "disconnected-component",
        message: `Disconnected walkway group (${component.size} node${component.size === 1 ? "" : "s"}): ${names}${component.size > 4 ? "…" : ""}. Students cannot walk between groups.`,
        collection: "edges",
      });
    }
  }
  if (graph.components.length > 0 && !graph.components[0].hasEntrance) {
    issues.push({ severity: "warning", code: "no-entrance-in-main", message: "The main walkway group has no gate/entrance node. Add or reconnect an entrance.", collection: "nodes" });
  }
  for (const id of graph.unreachableDestinationIds) {
    const destination = data.destinations.find((d) => d.id === id);
    issues.push({ severity: "warning", code: "destination-unreachable", message: `“${destination?.name ?? id}” sits on a walkway group that is cut off from the main campus network.`, entityId: id, collection: "destinations" });
  }
  for (const destination of data.destinations.filter((d) => !d.nodeId)) {
    issues.push({ severity: "info", code: "destination-unmapped", message: `“${destination.name}” is listed in the directory but has no map location yet.`, entityId: destination.id, collection: "destinations" });
  }
  for (const id of data.unassignedPhotoIds) {
    if (!photoIds.has(id)) {
      issues.push({ severity: "warning", code: "unassigned-photo-missing", message: `Unassigned photo list references unknown photo “${id}”.`, entityId: id, collection: "photos" });
    }
  }

  return { data, issues, graph };
}

/** Small helper used in the UI to summarise validation. */
export function summariseIssues(issues: ValidationIssue[]) {
  return {
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
    infos: issues.filter((i) => i.severity === "info").length,
  };
}

export { toLocalMeters };
