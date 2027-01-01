"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Line, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";
import { toLocalMeters } from "@/lib/geo";
import type { CampusData, LngLat } from "@/lib/types";

export interface CampusSceneProps {
  data: CampusData;
  selectedBuildingId?: string | null;
  selectedDestinationId?: string | null;
  onSelectBuilding?: (buildingId: string) => void;
  onSelectDestination?: (destinationId: string | null) => void;
  autoRotate?: boolean;
  cameraView?: "top" | "isometric" | "navigation";
  routeCoordinates?: LngLat[];
  userPosition?: LngLat | null;
  followPosition?: LngLat | null;
  headingDegrees?: number;
  className?: string;
}

interface BuildingMeshProps {
  building: CampusData["buildings"][number];
  color: string;
  selected: boolean;
  dimmed: boolean;
  origin: LngLat;
  onSelect: (id: string) => void;
}

function footprintToShape(footprint: LngLat[], origin: LngLat): THREE.Shape {
  const shape = new THREE.Shape();
  footprint.forEach((point, index) => {
    const [x, north] = toLocalMeters(origin, point);
    if (index === 0) shape.moveTo(x, north);
    else shape.lineTo(x, north);
  });
  shape.closePath();
  return shape;
}

function BuildingMesh({ building, color, selected, dimmed, origin, onSelect }: BuildingMeshProps) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);

  const geometry = useMemo(() => {
    const shape = footprintToShape(building.footprint, origin);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: building.heightMeters,
      bevelEnabled: true,
      bevelThickness: 0.5,
      bevelSize: 0.5,
      bevelSegments: 2,
      curveSegments: 4,
    });
    // Extrusion is along +Z; rotate so it rises along +Y and north maps to -Z.
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, [building.footprint, building.heightMeters, origin]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const roofGeometry = useMemo(() => {
    const shape = footprintToShape(building.footprint, origin);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [building.footprint, origin]);
  useEffect(() => () => roofGeometry.dispose(), [roofGeometry]);

  // Gentle lift when selected; keeps motion subtle and respects reduced-motion users.
  const targetLift = selected ? 2.2 : hovered ? 0.9 : 0;
  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const next = THREE.MathUtils.damp(group.position.y, targetLift, 6, Math.min(delta, 0.05));
    group.position.y = next;
  });

  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const emissive = selected ? "#38bdf8" : hovered ? "#1d4ed8" : "#0b2545";

  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      <mesh
        geometry={geometry}
        position={[0, 0, 0]}
        castShadow={false}
        receiveShadow={false}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(building.id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
        <meshStandardMaterial
          color={baseColor}
          emissive={emissive}
          emissiveIntensity={selected ? 0.5 : hovered ? 0.3 : 0.12}
          roughness={0.42}
          metalness={0.35}
          transparent
          opacity={dimmed ? 0.35 : 1}
        />
        <Edges threshold={20} color={selected ? "#bae6fd" : hovered ? "#7dd3fc" : "#5aa9e6"} />
      </mesh>

      {/* Glowing roof inlay */}
      <mesh geometry={roofGeometry} position={[0, building.heightMeters + 0.6, 0]} scale={[0.86, 1, 0.86]}>
        <meshBasicMaterial
          color={selected ? "#e0f2fe" : color}
          transparent
          opacity={selected ? 0.75 : hovered ? 0.45 : 0.22}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Roof label is rendered as a DOM overlay by the parent scene. */}
    </group>
  );
}

/** DOM overlay label anchored to a 3D position. */
interface SceneLabel {
  key: string;
  position: [number, number, number];
  text: string;
  ariaLabel: string;
  kind: "building" | "destination";
  buildingId?: string;
  destinationId?: string;
}

/**
 * Projects 3D label anchors to screen pixels every frame and moves plain DOM
 * buttons accordingly. Keeping labels in the normal React tree avoids portal
 * cleanup races when the Canvas unmounts.
 */
function LabelProjector({
  labels,
  labelRefs,
}: {
  labels: SceneLabel[];
  labelRefs: RefObject<Map<string, HTMLButtonElement>>;
}) {
  const size = useThree((state) => state.size);
  const camera = useThree((state) => state.camera);
  const vec = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const refs = labelRefs.current;
    if (!refs) return;
    for (const label of labels) {
      const element = refs.get(label.key);
      if (!element) continue;
      vec.set(label.position[0], label.position[1], label.position[2]).project(camera);
      const x = (vec.x * 0.5 + 0.5) * size.width;
      const y = (-vec.y * 0.5 + 0.5) * size.height;
      const visible =
        vec.z > -1 && vec.z < 1 && x > -140 && x < size.width + 140 && y > -60 && y < size.height + 80;
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      element.style.opacity = visible ? "1" : "0";
      element.style.visibility = visible ? "visible" : "hidden";
    }
  });

  return null;
}

function SceneContents({
  data,
  selectedBuildingId,
  selectedDestinationId,
  onSelectBuilding,
  autoRotate,
  cameraView,
  routeCoordinates,
  userPosition,
  followPosition,
  headingDegrees,
  labels,
  labelRefs,
}: Required<Pick<CampusSceneProps, "data" | "selectedBuildingId" | "selectedDestinationId" | "onSelectBuilding" | "onSelectDestination">> & {
  autoRotate: boolean;
  cameraView: "top" | "isometric" | "navigation";
  routeCoordinates: LngLat[];
  userPosition: LngLat | null;
  followPosition: LngLat | null;
  headingDegrees: number;
  labels: SceneLabel[];
  labelRefs: RefObject<Map<string, HTMLButtonElement>>;
}) {
  const origin = data.meta.mapCenter;
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();

  const target = useMemo<[number, number, number]>(() => {
    const xs = data.meta.boundary.map((p) => toLocalMeters(origin, p)[0]);
    const ns = data.meta.boundary.map((p) => toLocalMeters(origin, p)[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const north = (Math.min(...ns) + Math.max(...ns)) / 2;
    return [cx, 0, -north];
  }, [data.meta.boundary, origin]);

  useEffect(() => {
    if (cameraView === "top") camera.position.set(target[0], 220, target[2] + 0.1);
    else if (cameraView === "navigation") camera.position.set(target[0] + 34, 42, target[2] + 58);
    else camera.position.set(target[0] + 92, 118, target[2] + 118);
    camera.lookAt(target[0], 0, target[2]);
    camera.updateProjectionMatrix();
    if (controlsRef.current) {
      controlsRef.current.target.set(target[0], 0, target[2]);
      controlsRef.current.update();
    }
  }, [camera, cameraView, target]);

  useFrame((_, delta) => {
    if (cameraView !== "navigation" || !followPosition || !controlsRef.current) return;
    const [x, north] = toLocalMeters(origin, followPosition);
    const z = -north;
    const heading = THREE.MathUtils.degToRad(headingDegrees);
    const desiredTarget = new THREE.Vector3(x, 2, z);
    const desiredCamera = new THREE.Vector3(x - Math.sin(heading) * 42, 34, z + Math.cos(heading) * 42);
    const alpha = 1 - Math.exp(-Math.min(delta, 0.08) * 4.5);
    controlsRef.current.target.lerp(desiredTarget, alpha);
    camera.position.lerp(desiredCamera, alpha);
    camera.lookAt(controlsRef.current.target);
    controlsRef.current.update();
  });

  // Pause rotation while a building is selected.
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate && !selectedBuildingId;
  }, [autoRotate, selectedBuildingId]);

  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const nodeById = useMemo(() => new Map(data.nodes.map((n) => [n.id, n])), [data.nodes]);

  const groundShape = useMemo(() => {
    const shape = new THREE.Shape();
    data.meta.boundary.forEach((point, index) => {
      const [x, north] = toLocalMeters(origin, point);
      if (index === 0) shape.moveTo(x, north);
      else shape.lineTo(x, north);
    });
    shape.closePath();
    return shape;
  }, [data.meta.boundary, origin]);

  const groundGeometry = useMemo(() => {
    const geo = new THREE.ShapeGeometry(groundShape);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [groundShape]);
  useEffect(() => () => groundGeometry.dispose(), [groundGeometry]);

  const boundaryPoints = useMemo(
    () =>
      data.meta.boundary.map((point) => {
        const [x, north] = toLocalMeters(origin, point);
        return [x, 0.35, -north] as [number, number, number];
      }),
    [data.meta.boundary, origin],
  );

  const treePositions = useMemo(() => {
    const spots: LngLat[] = [
      [74.3783, 31.53324],
      [74.37846, 31.5332],
      [74.3782, 31.53319],
      [74.37858, 31.53313],
      [74.37795, 31.53311],
      [74.37902, 31.53325],
      [74.37892, 31.53272],
      [74.37875, 31.53333],
      [74.3781, 31.53258],
    ];
    return spots.map((spot) => {
      const [x, north] = toLocalMeters(origin, spot);
      return [x, -north] as [number, number];
    });
  }, [origin]);

  return (
    <>
      <ambientLight intensity={0.75} color="#bcd8ff" />
      <hemisphereLight args={["#8fd4ff", "#071021", 0.9]} />
      <directionalLight position={[80, 140, 60]} intensity={1.9} color="#e6f4ff" />
      <directionalLight position={[-90, 70, -80]} intensity={0.9} color="#3b82f6" />
      <pointLight position={[0, 34, 0]} intensity={140} distance={180} color="#22d3ee" />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={target}
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        minPolarAngle={cameraView === "navigation" ? 0.72 : 0.08}
        maxPolarAngle={cameraView === "navigation" ? 1.25 : 1.56}
        minZoom={2.2}
        maxZoom={9}
        autoRotate={autoRotate}
        autoRotateSpeed={0.45}
      />

      {/* Base plate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]}>
        <circleGeometry args={[260, 64]} />
        <meshStandardMaterial color="#040b19" roughness={1} metalness={0} />
      </mesh>

      {/* Soft blue halo under the campus */}
      <mesh geometry={groundGeometry} position={[0, -0.25, 0]}>
        <meshBasicMaterial color="#0b2c55" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={groundGeometry} position={[0, -0.15, 0]} scale={[1.07, 1, 1.07]}>
        <meshBasicMaterial color="#0ea5e9" transparent opacity={0.08} side={THREE.DoubleSide} />
      </mesh>

      <gridHelper args={[300, 60, "#16406f", "#0c2340"]} position={[0, -0.45, 0]} />

      {/* Campus boundary outline */}
      <Line points={[...boundaryPoints, boundaryPoints[0]]} color="#38bdf8" lineWidth={1.6} transparent opacity={0.8} />

      {/* Walkway graph */}
      {data.edges.map((edge) => {
        const a = nodeById.get(edge.from);
        const b = nodeById.get(edge.to);
        if (!a || !b) return null;
        const path = edge.pathCoordinates ?? [a.coordinates, b.coordinates];
        const points = path.map(([lng, lat]) => {
          const [x, north] = toLocalMeters(origin, [lng, lat]);
          return [x, 0.12, -north] as [number, number, number];
        });
        const color = edge.restricted ? "#fb7185" : edge.pathType === "steps" ? "#fbbf24" : edge.accessible ? "#38bdf8" : "#94a3b8";
        return (
          <Line
            key={edge.id}
            points={points}
            color={color}
            lineWidth={edge.accessible ? 2.4 : 1.6}
            dashed={!edge.accessible}
            dashSize={1.2}
            gapSize={0.9}
            transparent
            opacity={0.55}
          />
        );
      })}

      {/* Buildings */}
      {data.buildings.map((building) => {
        const category = categoryById.get(building.category);
        return (
          <BuildingMesh
            key={building.id}
            building={building}
            color={category?.color ?? "#3b82f6"}
            selected={building.id === selectedBuildingId}
            dimmed={Boolean(selectedBuildingId) && building.id !== selectedBuildingId}
            origin={origin}
            onSelect={(id) => onSelectBuilding?.(id)}
          />
        );
      })}

      {routeCoordinates.length > 1 ? (() => {
        const points = routeCoordinates.map(([lng, lat]) => {
          const [x, north] = toLocalMeters(origin, [lng, lat]);
          return [x, 1.7, -north] as [number, number, number];
        });
        return <>
          <Line points={points} color="#22d3ee" lineWidth={13} transparent opacity={0.22} />
          <Line points={points} color="#38bdf8" lineWidth={6} transparent opacity={0.8} />
          <Line points={points} color="#e0f2fe" lineWidth={2} />
        </>;
      })() : null}

      {userPosition ? (() => {
        const [x, north] = toLocalMeters(origin, userPosition);
        return <group position={[x, 5, -north]}>
          <mesh><sphereGeometry args={[2.1, 16, 12]} /><meshBasicMaterial color="#facc15" /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -3.8, 0]}><ringGeometry args={[2.8, 4.2, 32]} /><meshBasicMaterial color="#fde68a" transparent opacity={0.85} side={THREE.DoubleSide} /></mesh>
        </group>;
      })() : null}

      {/* Destination beacons (places without their own building) */}
      {data.destinations
        .filter((destination) => destination.nodeId && !destination.buildingId)
        .map((destination) => {
          const node = nodeById.get(destination.nodeId!);
          if (!node) return null;
          const [x, north] = toLocalMeters(origin, node.coordinates);
          const category = categoryById.get(destination.category);
          const color = category?.color ?? "#38bdf8";
          const selected = destination.id === selectedDestinationId;
          return (
            <group key={destination.id} position={[x, 0, -north]}>
              <mesh position={[0, 1.6, 0]}>
                <cylinderGeometry args={[0.35, 0.7, 3.2, 16]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 1.4 : 0.6} roughness={0.3} />
              </mesh>
              <mesh position={[0, 4.6, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[1.1, 2.2, 4]} />
                <meshStandardMaterial color={selected ? "#e0f2fe" : color} emissive={color} emissiveIntensity={selected ? 1.5 : 0.7} roughness={0.25} />
              </mesh>
              <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[2.4, 3.2, 32]} />
                <meshBasicMaterial color={color} transparent opacity={selected ? 0.7 : 0.3} side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        })}

      {/* Stylised low-poly trees for orientation */}
      {treePositions.map(([x, z], index) => (
        <group key={index} position={[x, 0, z]} scale={0.9 + (index % 3) * 0.14}>
          <mesh position={[0, 2.1, 0]}>
            <cylinderGeometry args={[0.32, 0.48, 4.2, 8]} />
            <meshStandardMaterial color="#1d3b5c" roughness={0.9} />
          </mesh>
          <mesh position={[0, 6.4, 0]}>
            <icosahedronGeometry args={[2.5, 0]} />
            <meshStandardMaterial color="#0f5f73" emissive="#0e7490" emissiveIntensity={0.25} roughness={0.55} flatShading />
          </mesh>
          <mesh position={[1.2, 5.2, 0.6]}>
            <icosahedronGeometry args={[1.4, 0]} />
            <meshStandardMaterial color="#137a8c" emissive="#22d3ee" emissiveIntensity={0.18} roughness={0.55} flatShading />
          </mesh>
        </group>
      ))}

      {/* Entrance pin */}
      {(() => {
        const gate = nodeById.get("gate");
        if (!gate) return null;
        const [x, north] = toLocalMeters(origin, gate.coordinates);
        return (
          <group position={[x, 0, -north]}>
            <mesh position={[0, 4.5, 0]}>
              <octahedronGeometry args={[1.9, 0]} />
              <meshStandardMaterial color="#fde68a" emissive="#facc15" emissiveIntensity={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.6, 4.2, 40]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.4} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })()}

      <LabelProjector labels={labels} labelRefs={labelRefs} />
    </>
  );
}

export default function CampusSceneImpl({
  data,
  selectedBuildingId = null,
  selectedDestinationId = null,
  onSelectBuilding,
  onSelectDestination,
  autoRotate = true,
  cameraView = "isometric",
  routeCoordinates = [],
  userPosition = null,
  followPosition = null,
  headingDegrees = 0,
}: CampusSceneProps) {
  const prefersReducedMotion = useReducedMotion();
  const noopBuilding = useMemo(() => onSelectBuilding ?? (() => undefined), [onSelectBuilding]);
  const noopDestination = useMemo(() => onSelectDestination ?? (() => undefined), [onSelectDestination]);
  const labelRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const labels = useMemo<SceneLabel[]>(() => {
    const origin = data.meta.mapCenter;
    const nodeById = new Map(data.nodes.map((n) => [n.id, n]));
    const list: SceneLabel[] = [];
    for (const building of data.buildings) {
      const [x, north] = toLocalMeters(origin, building.center);
      list.push({
        key: `building-${building.id}`,
        position: [x, building.heightMeters + 5, -north],
        text: building.shortName,
        ariaLabel: `Select ${building.name}`,
        kind: "building",
        buildingId: building.id,
      });
    }
    for (const destination of data.destinations) {
      if (!destination.nodeId || destination.buildingId) continue;
      const node = nodeById.get(destination.nodeId);
      if (!node) continue;
      const [x, north] = toLocalMeters(origin, node.coordinates);
      list.push({
        key: `destination-${destination.id}`,
        position: [x, 8.2, -north],
        text: destination.name,
        ariaLabel: `View ${destination.name}`,
        kind: "destination",
        destinationId: destination.id,
      });
    }
    return list;
  }, [data.buildings, data.destinations, data.nodes, data.meta.mapCenter]);

  return (
    <div className="relative h-full w-full">
      <Canvas
        orthographic
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        camera={{ position: [90, 120, 120], zoom: 4.1, near: -600, far: 1400 }}
        onPointerMissed={() => onSelectDestination?.(null)}
        aria-label="Interactive 3D campus model"
      >
        <SceneContents
          data={data}
          selectedBuildingId={selectedBuildingId}
          selectedDestinationId={selectedDestinationId}
          onSelectBuilding={noopBuilding}
          onSelectDestination={noopDestination}
          autoRotate={autoRotate && !prefersReducedMotion}
          cameraView={cameraView ?? "isometric"}
          routeCoordinates={routeCoordinates}
          userPosition={userPosition}
          followPosition={followPosition}
          headingDegrees={headingDegrees}
          labels={labels}
          labelRefs={labelRefs}
        />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((label) => {
          const selected =
            label.kind === "building"
              ? label.buildingId === selectedBuildingId
              : label.destinationId === selectedDestinationId;
          return (
            <button
              key={label.key}
              type="button"
              ref={(element) => {
                if (element) labelRefs.current.set(label.key, element);
                else labelRefs.current.delete(label.key);
              }}
              onClick={(event) => {
                event.stopPropagation();
                if (label.kind === "building" && label.buildingId) noopBuilding(label.buildingId);
                else if (label.destinationId) noopDestination(label.destinationId);
              }}
              aria-label={label.ariaLabel}
              aria-pressed={label.kind === "building" ? selected : undefined}
              style={{ position: "absolute", top: 0, left: 0, opacity: 0, visibility: "hidden", pointerEvents: "auto" }}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 font-sans text-[11px] font-semibold whitespace-nowrap shadow-lg backdrop-blur-md transition-colors ${
                selected
                  ? "border-sky-200/80 bg-sky-300 text-ink-950"
                  : label.kind === "building"
                    ? "border-sky-300/25 bg-ink-950/80 text-mist-100 hover:border-sky-300/60 hover:bg-ink-900"
                    : "border-white/15 bg-ink-950/75 text-mist-100 hover:border-sky-300/50"
              }`}
            >
              {label.kind === "building" ? (
                <span className={`h-1.5 w-1.5 rounded-full ${selected ? "bg-ink-950" : "bg-sky-300"}`} aria-hidden />
              ) : null}
              {label.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Small helper so other components can check WebGL availability before mounting the scene. */
export function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
}

export { toLocalMeters };
export type { LngLat };
