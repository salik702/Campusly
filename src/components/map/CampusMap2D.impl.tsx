"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";
import type { CampusData, LngLat } from "@/lib/types";

export interface CampusMap2DProps {
  data: CampusData;
  className?: string;
  /** Extra CSS classes for height; the container must have a height. */
  selectedBuildingId?: string | null;
  selectedDestinationId?: string | null;
  onSelectBuilding?: (buildingId: string) => void;
  onSelectDestination?: (destinationId: string) => void;
  route?: { coordinates: LngLat[] } | null;
  userPosition?: LngLat | null;
  userAccuracy?: number | null;
  destinationPoint?: LngLat | null;
  /** When true, clicking the map reports the clicked coordinate (admin capture). */
  pickMode?: boolean;
  onPick?: (point: LngLat) => void;
  showGraph?: boolean;
  showBoundary?: boolean;
  showBuildings?: boolean;
  showDestinations?: boolean;
  showNodes?: boolean;
  fitRoute?: boolean;
  /** Pans/zooms to a point whenever its identity changes. */
  focusPoint?: LngLat | null;
  zoom?: number;
  attribution?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// OpenStreetMap's standard tiles are free and need no API key. They are
// darkened with a CSS filter (see .campusly-tiles in globals.css) so they sit
// comfortably inside the dark CAMPUSLY interface.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

/**
 * Leaflet map with dark-themed OpenStreetMap tiles. Used for the 2D campus
 * view, the live navigation map and the admin preview. All markers use inline
 * DivIcons so no external sprite images are needed.
 */
export default function CampusMap2D(props: CampusMap2DProps) {
  const {
    data,
    className = "",
    selectedBuildingId = null,
    selectedDestinationId = null,
    onSelectBuilding,
    onSelectDestination,
    route = null,
    userPosition = null,
    userAccuracy = null,
    destinationPoint = null,
    pickMode = false,
    onPick,
    showGraph = false,
    showBoundary = true,
    showBuildings = true,
    showDestinations = true,
    showNodes = false,
    fitRoute = true,
    focusPoint = null,
    zoom = 18,
    attribution = true,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const callbacksRef = useRef({ onSelectBuilding, onSelectDestination, onPick, pickMode });
  const fittedRef = useRef(false);
  const lastFocusRef = useRef<string>("");

  // Keep callbacks fresh without re-creating the map.
  useEffect(() => {
    callbacksRef.current = { onSelectBuilding, onSelectDestination, onPick, pickMode };
  }, [onSelectBuilding, onSelectDestination, onPick, pickMode]);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [data.meta.mapCenter[1], data.meta.mapCenter[0]],
      zoom,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: attribution,
      zoomAnimation: true,
    });
    mapRef.current = map;
    tileRef.current = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: TILE_ATTRIBUTION,
      className: "campusly-tiles",
    }).addTo(map);
    overlayRef.current = L.layerGroup().addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      if (callbacksRef.current.pickMode && callbacksRef.current.onPick) {
        callbacksRef.current.onPick([Number(event.latlng.lng.toFixed(6)), Number(event.latlng.lat.toFixed(6))]);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      overlayRef.current = null;
      fittedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- map is created once per mount
  }, []);

  // Cursor feedback for pick mode.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.style.cursor = pickMode ? "crosshair" : "";
  }, [pickMode]);

  // Initial fit to the campus boundary.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fittedRef.current) return;
    const bounds = L.latLngBounds(data.meta.boundary.map(([lng, lat]) => [lat, lng] as [number, number]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [28, 28] });
      fittedRef.current = true;
    }
  }, [data.meta.boundary]);

  // Re-draw all overlays whenever data or view options change.
  useEffect(() => {
    const map = mapRef.current;
    const layer = overlayRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const nodeById = new Map(data.nodes.map((n) => [n.id, n]));
    const categoryById = new Map(data.categories.map((c) => [c.id, c]));

    if (showBoundary && data.meta.boundary.length >= 3) {
      L.polygon(
        data.meta.boundary.map(([lng, lat]) => [lat, lng] as [number, number]),
        {
          color: "#38bdf8",
          weight: 1.5,
          opacity: 0.7,
          dashArray: "6 8",
          fillColor: "#0ea5e9",
          fillOpacity: 0.04,
          interactive: false,
        },
      ).addTo(layer);
    }

    if (showBuildings) {
      for (const building of data.buildings) {
        const category = categoryById.get(building.category);
        const selected = building.id === selectedBuildingId;
        const polygon = L.polygon(
          building.footprint.map(([lng, lat]) => [lat, lng] as [number, number]),
          {
            color: selected ? "#7dd3fc" : category?.color ?? "#38bdf8",
            weight: selected ? 2.5 : 1.5,
            opacity: selected ? 1 : 0.85,
            fillColor: category?.color ?? "#38bdf8",
            fillOpacity: selected ? 0.42 : 0.22,
          },
        ).addTo(layer);
        polygon.bindTooltip(
          `<strong>${escapeHtml(building.name)}</strong><br/><span style="opacity:.75">${escapeHtml(building.status)} · click to explore</span>`,
          { className: "campusly-tip", sticky: true, direction: "top" },
        );
        polygon.on("click", () => callbacksRef.current.onSelectBuilding?.(building.id));
      }
    }

    if (showGraph) {
      for (const edge of data.edges) {
        const a = nodeById.get(edge.from);
        const b = nodeById.get(edge.to);
        if (!a || !b) continue;
        const path = edge.pathCoordinates ?? [a.coordinates, b.coordinates];
        L.polyline(
          path.map(([lng, lat]) => [lat, lng] as [number, number]),
          {
            color: edge.restricted ? "#fb7185" : edge.accessible ? "#38bdf8" : "#fbbf24",
            weight: edge.pathType === "steps" ? 2 : 2.5,
            opacity: 0.55,
            dashArray: edge.accessible ? undefined : "4 6",
            interactive: false,
          },
        ).addTo(layer);
      }
    }

    if (showNodes) {
      for (const node of data.nodes) {
        const kind = node.type === "gate" ? "gate" : node.type === "building_entrance" ? "entrance" : node.type === "service" ? "service" : "";
        const marker = L.marker([node.coordinates[1], node.coordinates[0]], {
          icon: L.divIcon({
            className: "c-map-marker",
            html: `<div class="c-map-node ${kind ? `c-map-node--${kind}` : ""}"></div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          }),
          interactive: false,
        });
        marker.bindTooltip(escapeHtml(node.name), { className: "campusly-tip", direction: "top" });
        marker.addTo(layer);
      }
    }

    if (showDestinations) {
      for (const destination of data.destinations) {
        if (!destination.nodeId) continue;
        const node = nodeById.get(destination.nodeId);
        const point = node?.coordinates ?? destination.coordinates;
        if (!point) continue;
        const category = categoryById.get(destination.category);
        const selected = destination.id === selectedDestinationId;
        const initials = destination.name
          .replace(/[^A-Za-z0-9 ]/g, "")
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((word) => word[0]?.toUpperCase())
          .join("");
        const marker = L.marker([point[1], point[0]], {
          icon: L.divIcon({
            className: "c-map-marker",
            html: `<div class="c-map-pin ${selected ? "c-map-pin--selected" : ""}" style="--pin:${category?.color ?? "#38bdf8"}">${escapeHtml(initials)}</div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
          zIndexOffset: selected ? 600 : 300,
        });
        marker.bindTooltip(escapeHtml(destination.name), { className: "campusly-tip", direction: "top", offset: [0, -14] });
        marker.on("click", () => callbacksRef.current.onSelectDestination?.(destination.id));
        marker.addTo(layer);
      }
    }

    // User location + accuracy circle.
    if (userPosition) {
      if (userAccuracy && userAccuracy > 0) {
        L.circle([userPosition[1], userPosition[0]], {
          radius: Math.min(userAccuracy, 250),
          color: "#facc15",
          weight: 1,
          opacity: 0.5,
          fillColor: "#facc15",
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(layer);
      }
      L.marker([userPosition[1], userPosition[0]], {
        icon: L.divIcon({
          className: "c-map-marker",
          html: '<div style="position:relative"><div class="c-map-pulse"></div><div class="c-map-dot c-map-dot--user"></div></div>',
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
        interactive: false,
        zIndexOffset: 800,
      }).addTo(layer);
    }

    if (destinationPoint) {
      L.marker([destinationPoint[1], destinationPoint[0]], {
        icon: L.divIcon({
          className: "c-map-marker",
          html: '<div class="c-map-dot c-map-dot--dest"></div>',
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
        interactive: false,
        zIndexOffset: 700,
      }).addTo(layer);
    }

    if (route && route.coordinates.length >= 2) {
      const latlngs = route.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
      L.polyline(latlngs, { color: "#22d3ee", weight: 14, opacity: 0.16, lineCap: "round", lineJoin: "round", interactive: false }).addTo(layer);
      L.polyline(latlngs, { color: "#0ea5e9", weight: 7, opacity: 0.55, lineCap: "round", lineJoin: "round", interactive: false }).addTo(layer);
      L.polyline(latlngs, { color: "#e0f2fe", weight: 3, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false }).addTo(layer);
      if (fitRoute) {
        map.fitBounds(L.latLngBounds(latlngs), { padding: [46, 46], maxZoom: 19.5 });
      }
    }
  }, [
    data,
    selectedBuildingId,
    selectedDestinationId,
    route,
    userPosition,
    userAccuracy,
    destinationPoint,
    showGraph,
    showBoundary,
    showBuildings,
    showDestinations,
    showNodes,
    fitRoute,
  ]);

  // Optional focus on a specific point (only when the point actually changes).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusPoint) return;
    const key = `${focusPoint[0].toFixed(6)},${focusPoint[1].toFixed(6)}`;
    if (key === lastFocusRef.current) return;
    lastFocusRef.current = key;
    map.flyTo([focusPoint[1], focusPoint[0]], Math.max(map.getZoom(), 19), { duration: 0.7 });
  }, [focusPoint]);

  return <div ref={containerRef} className={`h-full w-full ${className}`} aria-label="Interactive 2D campus map" role="application" />;
}
