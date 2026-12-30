import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Maximize2, Minimize2, RotateCcw, X } from "lucide-react";
import OSMContext from "./OSMContext";

type District = { id: string; name: string; risk: number; color: string; x: number; z: number; traffic?: number; air?: number; energy?: number; water?: number };
type AssetDetail = { id: string; name: string; category: string; district: string; status: string; description: string; metrics: [string, string, string][] };
type CitySceneProps = {
  districts: District[];
  selectedId: string;
  onSelect: (id: string) => void;
  heatmap?: boolean;
  onHeatmapChange?: (value: boolean) => void;
  layers?: Partial<{ buildings: boolean; roads: boolean; green: boolean; flood: boolean; air: boolean; sensors: boolean }>;
};

const roadMat = new THREE.MeshStandardMaterial({ color: "#263746", roughness: 0.96 });
const sidewalkMat = new THREE.MeshStandardMaterial({ color: "#8b9a9c", roughness: 0.92 });
const laneMat = new THREE.MeshBasicMaterial({ color: "#d5c9a7", transparent: true, opacity: 0.7 });
const glassMat = new THREE.MeshStandardMaterial({ color: "#9ac8d6", emissive: "#284e61", emissiveIntensity: 0.25, roughness: 0.28, metalness: 0.3 });
const trunkMat = new THREE.MeshStandardMaterial({ color: "#76513a", roughness: 1 });
const leafMat = new THREE.MeshStandardMaterial({ color: "#347b5a", roughness: 1 });
const pathMat = new THREE.MeshStandardMaterial({ color: "#c3c2aa", roughness: 1 });

function RoadNetwork() {
  const roads = [-18, -6, 6, 18];
  return <group>
    {roads.map((p) => <group key={p}>
      <mesh position={[0, 0.015, p]} material={roadMat}><boxGeometry args={[48, 0.08, 2.2]} /></mesh>
      <mesh position={[p, 0.017, 0]} material={roadMat}><boxGeometry args={[2.2, 0.08, 48]} /></mesh>
      <mesh position={[0, 0.07, p - 1.24]} material={sidewalkMat}><boxGeometry args={[48, 0.08, 0.24]} /></mesh>
      <mesh position={[0, 0.07, p + 1.24]} material={sidewalkMat}><boxGeometry args={[48, 0.08, 0.24]} /></mesh>
      <mesh position={[p - 1.24, 0.07, 0]} material={sidewalkMat}><boxGeometry args={[0.24, 0.08, 48]} /></mesh>
      <mesh position={[p + 1.24, 0.07, 0]} material={sidewalkMat}><boxGeometry args={[0.24, 0.08, 48]} /></mesh>
      {Array.from({ length: 18 }, (_, i) => <mesh key={i} position={[-21.5 + i * 2.55, 0.064, p]} material={laneMat}><boxGeometry args={[0.92, 0.012, 0.035]} /></mesh>)}
      {Array.from({ length: 18 }, (_, i) => <mesh key={"v" + i} position={[p, 0.064, -21.5 + i * 2.55]} material={laneMat}><boxGeometry args={[0.035, 0.012, 0.92]} /></mesh>)}
    </group>)}
    {[-18, -6, 6, 18].flatMap((x) => [-18, -6, 6, 18].map((z) => <group key={x + ":" + z} position={[x, 0.075, z]}>
      {Array.from({ length: 5 }, (_, i) => <mesh key={i} position={[-0.82 + i * 0.31, 0, -1.22]} material={laneMat}><boxGeometry args={[0.19, 0.014, 0.52]} /></mesh>)}
      {Array.from({ length: 5 }, (_, i) => <mesh key={"b" + i} position={[1.22, 0, -0.82 + i * 0.31]} material={laneMat}><boxGeometry args={[0.52, 0.014, 0.19]} /></mesh>)}
    </group>))}
  </group>;
}

function Tree({ x, z, size = 1 }: { x: number; z: number; size?: number }) {
  return <group position={[x, 0.08, z]} scale={size}>
    <mesh position={[0, 0.48, 0]} material={trunkMat}><cylinderGeometry args={[0.09, 0.13, 0.95, 7]} /></mesh>
    <mesh position={[0, 1.18, 0]} material={leafMat}><icosahedronGeometry args={[0.62, 1]} /></mesh>
    <mesh position={[-0.18, 1.02, 0.08]} material={leafMat}><icosahedronGeometry args={[0.39, 1]} /></mesh>
  </group>;
}

function Building({ x, z, w, d, h, name, district, category, selected, onInspect, roof = "#71848d", body = "#506a79" }: {
  x: number; z: number; w: number; d: number; h: number; name: string; district: string; category: string; selected: boolean;
  onInspect: (detail: AssetDetail) => void; roof?: string; body?: string;
}) {
  const detail: AssetDetail = {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, category, district, status: "Normal demo state",
    description: category + " asset in the planned city model. Selectable for a contextual demo dashboard.",
    metrics: [["Floors", String(Math.max(1, Math.round(h / 0.72)))], ["Footprint", Math.round(w * d) + " m²"], ["Condition", "Good"]]
  };
  const floors = Math.max(2, Math.floor(h / 0.72));
  return <group position={[x, 0.09, z]} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={selected ? "#987f54" : body} roughness={0.72} metalness={0.08} />
    </mesh>
    <mesh position={[0, h + 0.07, 0]}><boxGeometry args={[w + 0.16, 0.14, d + 0.16]} /><meshStandardMaterial color={selected ? "#d4b779" : roof} roughness={0.76} /></mesh>
    {Array.from({ length: Math.min(floors, 7) }, (_, floor) =>
      <group key={floor} position={[0, 0.38 + floor * 0.72, 0]}>
        {Array.from({ length: Math.max(2, Math.floor(w / 0.68)) }, (_, i) =>
          <mesh key={i} position={[-w / 2 + 0.38 + i * (w - 0.58) / Math.max(1, Math.floor(w / 0.68) - 1), 0, d / 2 + 0.009]}>
            <planeGeometry args={[0.22, 0.31]} /><primitive object={glassMat} attach="material" />
          </mesh>)}
        {Array.from({ length: Math.max(2, Math.floor(d / 0.68)) }, (_, i) =>
          <mesh key={"s" + i} position={[w / 2 + 0.009, 0, -d / 2 + 0.38 + i * (d - 0.58) / Math.max(1, Math.floor(d / 0.68) - 1)]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.22, 0.31]} /><primitive object={glassMat} attach="material" />
          </mesh>)}
      </group>)}
    {selected && <mesh position={[0, h + 0.18, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[Math.max(w, d) * 0.72, 0.035, 7, 28]} /><meshBasicMaterial color="#ffd27a" /></mesh>}
  </group>;
}

function House({ x, z, name, district, onInspect }: { x: number; z: number; name: string; district: string; onInspect: (detail: AssetDetail) => void }) {
  const detail: AssetDetail = { id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, category: "Residential home", district, status: "Occupied · demo profile", description: "Low-rise home with a private garden and pedestrian access.", metrics: [["Storeys", "2"], ["Garden", "Included"], ["Condition", "Good"]] };
  return <group position={[x, 0.08, z]} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh position={[0, 0.72, 0]} castShadow><boxGeometry args={[1.55, 1.38, 1.55]} /><meshStandardMaterial color="#c7bba1" roughness={0.88} /></mesh>
    <mesh position={[0, 1.55, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[1.18, 0.85, 4]} /><meshStandardMaterial color="#7a5b4c" roughness={0.9} /></mesh>
    <mesh position={[0, 0.45, 0.785]}><boxGeometry args={[0.32, 0.58, 0.035]} /><meshStandardMaterial color="#405866" /></mesh>
    <mesh position={[-0.46, 0.95, 0.79]}><planeGeometry args={[0.34, 0.32]} /><primitive object={glassMat} attach="material" /></mesh>
    <mesh position={[0.8, 0.12, 0]}><boxGeometry args={[0.34, 0.12, 0.5]} /><meshStandardMaterial color="#7b9290" /></mesh>
  </group>;
}

function Park({ x, z, name, district, onInspect, playground = false }: { x: number; z: number; name: string; district: string; onInspect: (detail: AssetDetail) => void; playground?: boolean }) {
  const detail: AssetDetail = { id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, category: "Public park", district, status: "Open · illustrative", description: "Landscaped public green space with walking paths, shade trees and recreation facilities.", metrics: [["Green cover", "78%"], ["Trees", "12"], ["Activity", playground ? "Family zone" : "Walking trails"]] };
  return <group position={[x, 0.085, z]} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} material={new THREE.MeshStandardMaterial({ color: "#315f4c", roughness: 1 })}><planeGeometry args={[8.7, 8.4]} /></mesh>
    <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} material={pathMat}><ringGeometry args={[2.25, 2.42, 40]} /></mesh>
    <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} material={pathMat}><planeGeometry args={[0.34, 7.6]} /></mesh>
    {[-3.1, 3.1].map((a, i) => <Tree key={i} x={a} z={i ? 2.7 : -2.7} size={0.78} />)}
    {[-2.7, 2.7].map((a, i) => <Tree key={"b" + i} x={i ? 2.5 : -2.5} z={a} size={0.7} />)}
    {playground && <group position={[1.2, 0.08, -1.3]}>
      <mesh position={[0, 0.6, 0]}><boxGeometry args={[1.3, 0.12, 0.14]} /><meshStandardMaterial color="#d29d51" /></mesh>
      {[-0.48, 0.48].map(a => <mesh key={a} position={[a, 0.31, 0]}><boxGeometry args={[0.08, 0.58, 0.08]} /><meshStandardMaterial color="#577c96" /></mesh>)}
      <mesh position={[0, 0.17, 0]}><boxGeometry args={[1.1, 0.09, 0.35]} /><meshStandardMaterial color="#c18a4c" /></mesh>
    </group>}
    <mesh position={[-1.8, 0.18, 0.2]}><boxGeometry args={[0.85, 0.12, 0.2]} /><meshStandardMaterial color="#8e9b9a" /></mesh>
    <mesh position={[1.8, 0.18, 0.2]}><boxGeometry args={[0.85, 0.12, 0.2]} /><meshStandardMaterial color="#8e9b9a" /></mesh>
  </group>;
}

function Pond({ x, z, onInspect }: { x: number; z: number; onInspect: (detail: AssetDetail) => void }) {
  const detail: AssetDetail = { id: "central-pond", name: "Willow Pond", category: "Urban water body", district: "West Residential", status: "Water level · demo", description: "Small landscaped pond with a planted edge, walking path and seating.", metrics: [["Water area", "410 m²"], ["Water level", "72%"], ["Edge quality", "Good"]] };
  return <group position={[x, 0.08, z]} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} material={new THREE.MeshStandardMaterial({ color: "#315f4c", roughness: 1 })}><planeGeometry args={[8.7, 8.4]} /></mesh>
    <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[2.65, 48]} /><meshStandardMaterial color="#337b91" roughness={0.2} metalness={0.16} /></mesh>
    <mesh position={[0, 0.062, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[2.68, 2.88, 48]} /><meshStandardMaterial color="#b2b39a" roughness={0.92} /></mesh>
    {[-3.3, 3.25].map((a, i) => <Tree key={i} x={a} z={i ? 2.3 : -2.1} size={0.72} />)}
    <mesh position={[0, 0.12, -3.35]}><boxGeometry args={[1.1, 0.13, 0.24]} /><meshStandardMaterial color="#9b7955" /></mesh>
  </group>;
}

function School({ x, z, onInspect }: { x: number; z: number; onInspect: (detail: AssetDetail) => void }) {
  const detail: AssetDetail = { id: "neurogrid-public-school", name: "Greenfield Public School", category: "Education campus", district: "North Quarter", status: "Campus active · demo", description: "Purpose-built school campus with classroom wing, courtyard and outdoor play area.", metrics: [["Classroom wing", "2 floors"], ["Campus area", "1,600 m²"], ["Open space", "42%"]] };
  return <group position={[x, 0.08, z]} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh position={[0, 0.95, 0]} castShadow><boxGeometry args={[4.8, 1.8, 2.8]} /><meshStandardMaterial color="#b5b9aa" roughness={0.9} /></mesh>
    <mesh position={[0, 1.93, 0]}><boxGeometry args={[5, 0.16, 3]} /><meshStandardMaterial color="#4e6c76" /></mesh>
    {[-1.7, -0.6, 0.6, 1.7].map((a) => <mesh key={a} position={[a, 1.08, 1.41]}><planeGeometry args={[0.43, 0.5]} /><primitive object={glassMat} attach="material" /></mesh>)}
    <mesh position={[0, 0.42, 1.43]}><boxGeometry args={[0.56, 0.78, 0.07]} /><meshStandardMaterial color="#526d78" /></mesh>
    <mesh position={[0, 2.42, -0.5]}><boxGeometry args={[1.85, 0.12, 0.08]} /><meshStandardMaterial color="#f0d99b" /></mesh>
    <mesh position={[-2.2, 0.07, -2.3]}><boxGeometry args={[1.1, 0.09, 1.1]} /><meshStandardMaterial color="#35735a" /></mesh>
    <Tree x={2.7} z={-1.9} size={0.65} />
  </group>;
}

function Vehicle({ route, offset, speed, kind, color, onInspect }: { route: number; offset: number; speed: number; kind: "car" | "truck"; color: string; onInspect: (detail: AssetDetail) => void }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = (clock.elapsedTime * speed + offset) % 42 - 21;
    const vertical = route % 2 === 1;
    const road = [-18, -6, 6, 18][Math.floor(route / 2) % 4];
    ref.current.position.set(vertical ? road + (route % 4 === 1 ? 0.48 : -0.48) : t, 0.18, vertical ? t : road + (route % 4 === 1 ? -0.48 : 0.48));
    ref.current.rotation.y = vertical ? Math.PI / 2 : 0;
  });
  const detail: AssetDetail = { id: kind + "-" + route + "-" + Math.round(offset), name: kind === "truck" ? "Urban delivery truck" : "City passenger car", category: kind === "truck" ? "Logistics vehicle" : "Road vehicle", district: "Central District", status: "Moving · simulation", description: "Animated traffic entity following the demo road network. Movement is simulated, not live fleet tracking.", metrics: [["Speed", kind === "truck" ? "28 km/h" : "36 km/h"], ["Route", "Primary grid"], ["Telemetry", "Simulated"]] };
  return <group ref={ref} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh castShadow><boxGeometry args={kind === "truck" ? [1.45, 0.42, 0.48] : [0.88, 0.28, 0.42]} /><meshStandardMaterial color={color} metalness={0.25} roughness={0.4} /></mesh>
    {kind === "truck" ? <>
      <mesh position={[-0.12, 0.3, 0]}><boxGeometry args={[0.82, 0.42, 0.45]} /><meshStandardMaterial color="#d0d9d8" roughness={0.6} /></mesh>
      <mesh position={[0.56, 0.29, 0]}><boxGeometry args={[0.32, 0.34, 0.4]} /><meshStandardMaterial color="#7ea6b5" roughness={0.34} /></mesh>
    </> : <mesh position={[-0.05, 0.22, 0]}><boxGeometry args={[0.45, 0.21, 0.34]} /><meshStandardMaterial color="#b8d9df" metalness={0.25} roughness={0.25} /></mesh>}
    {[-0.27, 0.27].map((side) => <mesh key={side} position={[0.28, -0.12, side]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.1, 0.1, 0.06, 10]} /><meshStandardMaterial color="#111820" /></mesh>)}
  </group>;
}

function Cyclist({ lane, offset, onInspect }: { lane: number; offset: number; onInspect: (detail: AssetDetail) => void }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = (clock.elapsedTime * 0.7 + offset) % 42 - 21;
    ref.current.position.set(t, 0.12, lane);
  });
  const detail: AssetDetail = { id: "cycle-" + lane + "-" + offset, name: "City commuter bicycle", category: "Cyclist", district: "Central District", status: "Moving · simulation", description: "A cyclist using the dedicated demo mobility lane.", metrics: [["Mode", "Active mobility"], ["Speed", "14 km/h"], ["Route", "Cycle corridor"]] };
  return <group ref={ref} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    {[-0.22, 0.22].map((x) => <mesh key={x} position={[x, 0, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.16, 0.025, 6, 14]} /><meshBasicMaterial color="#d8e4e8" /></mesh>)}
    <mesh position={[0, 0.2, 0]}><boxGeometry args={[0.52, 0.035, 0.04]} /><meshStandardMaterial color="#e6b35c" /></mesh>
    <mesh position={[0, 0.48, 0]}><capsuleGeometry args={[0.075, 0.28, 3, 6]} /><meshStandardMaterial color="#3c9fbe" /></mesh>
    <mesh position={[0, 0.73, 0]}><sphereGeometry args={[0.09, 8, 8]} /><meshStandardMaterial color="#d5a57c" /></mesh>
  </group>;
}

function Pedestrian({ lane, offset, color, onInspect }: { lane: number; offset: number; color: string; onInspect: (detail: AssetDetail) => void }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = (clock.elapsedTime * 0.32 + offset) % 40 - 20;
    ref.current.position.set(t, 0.08, lane);
    ref.current.rotation.y = 0;
  });
  const detail: AssetDetail = { id: "pedestrian-" + lane + "-" + offset, name: "Walking pedestrian", category: "Pedestrian", district: "West Residential", status: "Walking · simulation", description: "Animated pedestrian using a dedicated sidewalk. This is illustrative city activity, not person tracking.", metrics: [["Mobility", "Walking"], ["Speed", "4 km/h"], ["Privacy", "No identity data"]] };
  return <group ref={ref} onClick={(e) => { e.stopPropagation(); onInspect(detail); }}>
    <mesh position={[0, 0.47, 0]}><capsuleGeometry args={[0.095, 0.34, 3, 6]} /><meshStandardMaterial color={color} roughness={0.75} /></mesh>
    <mesh position={[0, 0.83, 0]}><sphereGeometry args={[0.1, 9, 8]} /><meshStandardMaterial color="#c99776" roughness={0.85} /></mesh>
    <mesh position={[-0.08, 0.17, 0]}><boxGeometry args={[0.07, 0.3, 0.08]} /><meshStandardMaterial color="#344b5a" /></mesh>
    <mesh position={[0.08, 0.17, 0]}><boxGeometry args={[0.07, 0.3, 0.08]} /><meshStandardMaterial color="#344b5a" /></mesh>
  </group>;
}

function StreetFurniture() {
  const posts = [-15, -9, -3, 3, 9, 15];
  return <group>
    {posts.map((p, i) => <group key={p} position={[p, 0.08, i % 2 ? -16.1 : 16.1]}>
      <mesh position={[0, 1.25, 0]}><cylinderGeometry args={[0.045, 0.06, 2.5, 7]} /><meshStandardMaterial color="#647d88" metalness={0.45} /></mesh>
      <mesh position={[0.22, 2.44, 0]}><boxGeometry args={[0.48, 0.09, 0.16]} /><meshStandardMaterial color="#e8d098" emissive="#c38b35" emissiveIntensity={0.55} /></mesh>
    </group>)}
    {[-18, -6, 6, 18].map((p) => <group key={"signal" + p} position={[p + 1.55, 0.08, p - 1.55]}>
      <mesh position={[0, 1.15, 0]}><cylinderGeometry args={[0.035, 0.045, 2.3, 7]} /><meshStandardMaterial color="#607782" /></mesh>
      <mesh position={[0, 2.05, 0]}><boxGeometry args={[0.22, 0.48, 0.18]} /><meshStandardMaterial color="#20313a" /></mesh>
      {[-0.13, 0, 0.13].map((y, i) => <mesh key={i} position={[0, 2.05 + y, 0.1]}><circleGeometry args={[0.045, 9]} /><meshBasicMaterial color={["#e45c55", "#e3be5b", "#52c695"][i]} /></mesh>)}
    </group>)}
  </group>;
}

function DistrictOverlay({ districts, selectedId, mode, onSelect }: { districts: District[]; selectedId: string; mode: "risk" | "air" | "water"; onSelect: (id: string) => void }) {
  return <>{districts.map((d) => {
    const value = mode === "air" ? (d.air ?? 0) : mode === "water" ? 100 - (d.water ?? 100) : d.risk * 20;
    const color = value > 65 ? "#e87561" : value > 40 ? "#dfb35c" : "#39c9bb";
    return <group key={d.id}>
      <mesh position={[d.x, 0.13, d.z]} rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); onSelect(d.id); }}><planeGeometry args={[6.6, 6.6]} /><meshBasicMaterial color={color} transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      <mesh position={[d.x, 0.15, d.z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[3.1, 3.16, 40]} /><meshBasicMaterial color={selectedId === d.id ? "#ffd27a" : d.color} transparent opacity={selectedId === d.id ? 0.92 : 0.28} /></mesh>
    </group>;
  })}</>;
}

function Terrain() {
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}><planeGeometry args={[52, 52]} /><meshStandardMaterial color="#314b43" roughness={1} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.045, 0]}><planeGeometry args={[48, 48]} /><meshStandardMaterial color="#52614f" roughness={1} /></mesh>
  </group>;
}

function CityAssets({ districts, selectedId, onSelect, onInspect, showBuildings, showGreen }: {
  districts: District[]; selectedId: string; onSelect: (id: string) => void; onInspect: (detail: AssetDetail) => void; showBuildings: boolean; showGreen: boolean;
}) {
  return <group>
    {showGreen && <>
      <Park x={12} z={-12} name="Riverside Community Park" district="North Quarter" onInspect={onInspect} playground />
      <Park x={-12} z={12} name="Civic Garden" district="West Residential" onInspect={onInspect} />
      <Pond x={-12} z={0} onInspect={onInspect} />
    </>}
    {showBuildings && <>
      <School x={-12} z={-12} onInspect={onInspect} />
      <Building x={0} z={-12} w={3.6} d={3.5} h={5.4} name="North Quarter Apartments" category="Residential apartment" district="North Quarter" selected={selectedId === "north"} onInspect={(v) => { onInspect(v); onSelect("north"); }} />
      <Building x={-2.5} z={-12.5} w={1.8} d={2.3} h={2.3} name="Community Library" category="Community facility" district="North Quarter" selected={false} onInspect={onInspect} body="#6b7b7a" />
      <Building x={0} z={0} w={4.4} d={4.2} h={8.8} name="Central Commerce Tower" category="Commercial building" district="Central District" selected={selectedId === "central"} onInspect={(v) => { onInspect(v); onSelect("central"); }} body="#3d6175" />
      <Building x={3.1} z={1.5} w={1.9} d={2.5} h={4.2} name="Innovation Office" category="Office building" district="Central District" selected={false} onInspect={onInspect} body="#617985" />
      <Building x={12} z={0} w={3.7} d={3.4} h={4.3} name="East Market Hall" category="Retail building" district="East Innovation" selected={selectedId === "east"} onInspect={(v) => { onInspect(v); onSelect("east"); }} body="#7b7669" />
      <Building x={-12} z={-0.5} w={3.2} d={2.8} h={3.6} name="West Community Centre" category="Community facility" district="West Residential" selected={selectedId === "west"} onInspect={(v) => { onInspect(v); onSelect("west"); }} body="#62736e" />
      <Building x={-12} z={-0.5} w={0.01} d={0.01} h={0.01} name=" " category=" " district=" " selected={false} onInspect={() => undefined} />
      <Building x={-12} z={18.2} w={3.6} d={2.7} h={4.7} name="Civic Services Building" category="Public facility" district="West Residential" selected={false} onInspect={onInspect} body="#647d7b" />
      <Building x={0} z={12} w={3.5} d={3.2} h={3.8} name="South Residential Block" category="Residential apartment" district="West Residential" selected={false} onInspect={onInspect} body="#647b82" />
      <Building x={12} z={12} w={2.8} d={2.8} h={3.2} name="East Residential Block" category="Residential apartment" district="East Innovation" selected={false} onInspect={onInspect} body="#687b7b" />
      <House x={9.8} z={14.4} name="Willow Lane Home 01" district="East Innovation" onInspect={onInspect} />
      <House x={14.2} z={9.8} name="Willow Lane Home 02" district="East Innovation" onInspect={onInspect} />
      <House x={-2.5} z={14.8} name="Garden Row Home 01" district="West Residential" onInspect={onInspect} />
      <House x={2.3} z={14.6} name="Garden Row Home 02" district="West Residential" onInspect={onInspect} />
      <House x={-15} z={-7.8} name="School Staff Residence" district="North Quarter" onInspect={onInspect} />
    </>}
    {districts.map((d) => <group key={d.id} position={[d.x, 0.12, d.z]}>
      <mesh><ringGeometry args={[0.22, 0.29, 18]} /><meshBasicMaterial color={d.color} /></mesh>
    </group>)}
  </group>;
}

export default function CityScene({ districts, selectedId, onSelect, heatmap: controlledHeatmap, onHeatmapChange, layers }: CitySceneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [localHeatmap, setLocalHeatmap] = useState(false);
  const [trafficVisible, setTrafficVisible] = useState(true);
  const [peopleVisible, setPeopleVisible] = useState(true);
  const [osmVisible, setOsmVisible] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<AssetDetail | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const heatmap = controlledHeatmap ?? localHeatmap;
  const setHeatmap = (value: boolean) => onHeatmapChange ? onHeatmapChange(value) : setLocalHeatmap(value);
  const showBuildings = layers?.buildings ?? true;
  const showRoads = layers?.roads ?? true;
  const showGreen = layers?.green ?? true;
  const showDistricts = heatmap || (layers?.flood ?? false) || (layers?.air ?? false);
  const showSensors = layers?.sensors ?? true;
  const overlayMode: "risk" | "air" | "water" = layers?.air ? "air" : layers?.flood ? "water" : "risk";
  const inspect = (detail: AssetDetail) => {
    setSelectedAsset(detail);
    const matching = districts.find((d) => d.name === detail.district);
    if (matching) onSelect(matching.id);
  };
  const toggleFullscreen = async () => {
    const node = rootRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (node.requestFullscreen) await node.requestFullscreen();
      else setIsFullscreen((v) => !v);
    } catch {
      setIsFullscreen((v) => !v);
    }
  };
  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  return <div ref={rootRef} className={"city-canvas city-scene-shell" + (isFullscreen ? " is-fullscreen" : "")}>
    <div className="twin-controls city-scene-controls">
      <button className={heatmap ? "twin-control active" : "twin-control"} onClick={() => setHeatmap(!heatmap)}>◈ Risk layer</button>
      <button className={trafficVisible ? "twin-control active" : "twin-control"} onClick={() => setTrafficVisible(v => !v)}>↗ Vehicles</button>
      <button className={peopleVisible ? "twin-control active" : "twin-control"} onClick={() => setPeopleVisible(v => !v)}>◎ People & cycles</button>
      <button className={osmVisible ? "twin-control active" : "twin-control"} onClick={() => setOsmVisible(v => !v)}>{osmVisible ? "⌖ GIS on" : "⌖ GIS context"}</button>
      <button className="twin-control fullscreen-toggle" onClick={toggleFullscreen} aria-label={isFullscreen ? "Exit full screen" : "View city full screen"} title={isFullscreen ? "Exit full screen" : "View city full screen"}>{isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}<span>{isFullscreen ? "Exit" : "Full screen"}</span></button>
    </div>
    <div className="city-scene-summary"><b>NEUROGRID CITY</b><span>15+ buildings</span><span>2 parks</span><span>1 pond</span><span>1 school</span></div>
    <Canvas camera={{ position: [28, 28, 31], fov: 40 }} dpr={[0.75, 1.2]} gl={{ antialias: false, powerPreference: "high-performance", alpha: false }} performance={{ min: 0.55 }}>
      <color attach="background" args={["#172a32"]} />
      <fog attach="fog" args={["#172a32", 46, 82]} />
      <ambientLight intensity={1.1} />
      <hemisphereLight args={["#d9e8ed", "#263c35", 1.0]} />
      <directionalLight position={[18, 28, 12]} intensity={1.7} />
      <Terrain />
      {showRoads && <RoadNetwork />}
      {showBuildings && <CityAssets districts={districts} selectedId={selectedId} onSelect={onSelect} onInspect={inspect} showBuildings={showBuildings} showGreen={showGreen} />}
      {!showBuildings && showGreen && <CityAssets districts={districts} selectedId={selectedId} onSelect={onSelect} onInspect={inspect} showBuildings={false} showGreen />}
      {showDistricts && <DistrictOverlay districts={districts} selectedId={selectedId} mode={overlayMode} onSelect={onSelect} />}
      {showSensors && districts.map((d, i) => <group key={d.id + "-sensor"} position={[d.x, 0.15, d.z]}>
        <mesh position={[0, 0.85, 0]}><cylinderGeometry args={[0.04, 0.06, 1.7, 7]} /><meshStandardMaterial color="#718c96" /></mesh>
        <mesh position={[0, 1.8, 0]}><sphereGeometry args={[0.13, 10, 8]} /><meshStandardMaterial color="#36c9d7" emissive="#1599aa" emissiveIntensity={1.1} /></mesh>
      </group>)}
      {trafficVisible && <>
        {Array.from({ length: 8 }, (_, i) => <Vehicle key={"car" + i} route={i % 8} offset={i * 5.1} speed={0.24 + (i % 3) * 0.055} kind="car" color={["#28afc8", "#d7ac65", "#dce4e5", "#b96c65"][i % 4]} onInspect={inspect} />)}
        <Vehicle route={1} offset={8} speed={0.18} kind="truck" color="#557d94" onInspect={inspect} />
        <Vehicle route={4} offset={25} speed={0.16} kind="truck" color="#b99a62" onInspect={inspect} />
      </>}
      {peopleVisible && <>
        {[-15.8, -9.8, -3.8, 8.2, 14.2].map((lane, i) => <Pedestrian key={"walk" + i} lane={lane} offset={i * 6.6} color={["#d29b68", "#4c9aaa", "#b7a06c", "#718fba", "#a76e71"][i]} onInspect={inspect} />)}
        <Cyclist lane={-16.3} offset={2} onInspect={inspect} />
        <Cyclist lane={8.2} offset={19} onInspect={inspect} />
        <Cyclist lane={14.2} offset={9} onInspect={inspect} />
      </>}
      {osmVisible && <OSMContext enabled={osmVisible} />}
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} rotateSpeed={0.55} zoomSpeed={0.8} minDistance={10} maxDistance={66} maxPolarAngle={Math.PI / 2.04} />
    </Canvas>
    <div className="city-scene-hint">Drag to orbit · Scroll to zoom · Click buildings, people, vehicles, parks or water for details</div>
    <div className="city-asset-details" aria-live="polite">
      {selectedAsset ? <>
        <div className="asset-detail-head"><div><span className="asset-detail-kicker">SELECTED CITY ASSET / DEMO PROFILE</span><h3>{selectedAsset.name}</h3><p>{selectedAsset.category} · {selectedAsset.district}</p></div><button onClick={() => setSelectedAsset(null)} aria-label="Close asset details"><X size={15} /></button></div>
        <div className="asset-detail-status"><i />{selectedAsset.status}</div>
        <p className="asset-detail-description">{selectedAsset.description}</p>
        <div className="asset-detail-metrics">{selectedAsset.metrics.map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div>
      </> : <div className="asset-empty-state"><span className="asset-pulse" /><div><b>City asset inspector</b><small>Select any building, home, school, park, pond, pedestrian, bicycle or vehicle to generate its detail panel.</small></div></div>}
    </div>
    <button className="city-reset-view" onClick={() => { setSelectedAsset(null); onSelect("central"); }} title="Clear selection"><RotateCcw size={13} /><span>Reset selection</span></button>
  </div>;
}
