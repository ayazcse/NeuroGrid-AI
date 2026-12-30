import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html, Stars, ContactShadows } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import OSMContext from "./OSMContext";

type District = { id: string; name: string; risk: number; color: string; x: number; z: number; traffic?: number; air?: number; energy?: number; water?: number };

const roadMaterial = new THREE.MeshStandardMaterial({ color: "#263541", roughness: 0.94 });
const sidewalkMaterial = new THREE.MeshStandardMaterial({ color: "#82939a", roughness: 0.92 });
const windowMaterial = new THREE.MeshBasicMaterial({ color: "#8bdcf0", transparent: true, opacity: 0.78 });
const roofMaterial = new THREE.MeshStandardMaterial({ color: "#657783", roughness: 0.78 });

function RoadNetwork() {
  const roads = [-20, -10, 0, 10, 20];
  return <group>
    {roads.map((p) => <group key={p}>
      <mesh position={[0, 0.025, p]} material={roadMaterial} receiveShadow><boxGeometry args={[48, 0.08, 1.75]} /></mesh>
      <mesh position={[p, 0.027, 0]} material={roadMaterial} receiveShadow><boxGeometry args={[1.75, 0.08, 48]} /></mesh>
      <mesh position={[0, 0.072, p - 0.91]} material={sidewalkMaterial}><boxGeometry args={[48, 0.035, 0.13]} /></mesh>
      <mesh position={[0, 0.072, p + 0.91]} material={sidewalkMaterial}><boxGeometry args={[48, 0.035, 0.13]} /></mesh>
      <mesh position={[p - 0.91, 0.072, 0]} material={sidewalkMaterial}><boxGeometry args={[0.13, 0.035, 48]} /></mesh>
      <mesh position={[p + 0.91, 0.072, 0]} material={sidewalkMaterial}><boxGeometry args={[0.13, 0.035, 48]} /></mesh>
      {Array.from({ length: 24 }, (_, i) => <mesh key={i} position={[-23 + i * 2, 0.078, p]}><boxGeometry args={[0.82, 0.012, 0.035]} /><meshBasicMaterial color="#e7e0c9" /></mesh>)}
      {Array.from({ length: 24 }, (_, i) => <mesh key={i} position={[p, 0.078, -23 + i * 2]}><boxGeometry args={[0.035, 0.012, 0.82]} /><meshBasicMaterial color="#e7e0c9" /></mesh>)}
    </group>)}
    {roads.flatMap((x) => roads.map((z) => <group key={x + ":" + z} position={[x, 0.083, z]}>
      {Array.from({ length: 5 }, (_, i) => <mesh key={i} position={[-0.68 + i * 0.34, 0, 0]}><boxGeometry args={[0.18, 0.012, 0.055]} /><meshBasicMaterial color="#f4e7c2" /></mesh>)}
      {Array.from({ length: 5 }, (_, i) => <mesh key={"v" + i} position={[0, 0, -0.68 + i * 0.34]}><boxGeometry args={[0.055, 0.012, 0.18]} /><meshBasicMaterial color="#f4e7c2" /></mesh>)}
    </group>))}
  </group>;
}

function Building({ x, z, h, w, d, seed, selected, onClick }: { x: number; z: number; h: number; w: number; d: number; seed: number; selected: boolean; onClick: () => void }) {
  const floors = Math.max(2, Math.floor(h / 0.58));
  const tone = ["#536c7a", "#3e596b", "#71818a", "#425d70", "#647783"][seed % 5];
  const windows = useMemo(() => Array.from({ length: Math.min(floors, 12) }, (_, i) => i), [floors]);
  return <group position={[x, 0.09, z]} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <mesh position={[0, h / 2, 0]} castShadow receiveShadow><boxGeometry args={[w, h, d]} /><meshStandardMaterial color={selected ? "#c49a55" : tone} roughness={0.58} metalness={0.12} /></mesh>
    <mesh position={[0, h + 0.055, 0]} castShadow><boxGeometry args={[w + 0.13, 0.11, d + 0.13]} /><meshStandardMaterial color="#8b9aa0" roughness={0.72} /></mesh>
    {windows.map((floor) => <group key={floor} position={[0, 0.34 + floor * 0.58, 0]}>
      {Array.from({ length: Math.max(2, Math.floor(w / 0.38)) }, (_, i) => <mesh key={i} position={[-w / 2 + 0.22 + i * (w - 0.25) / Math.max(1, Math.floor(w / 0.38) - 1), 0, d / 2 + 0.006]}><planeGeometry args={[0.13, 0.22]} /><primitive object={windowMaterial} attach="material" /></mesh>)}
      {Array.from({ length: Math.max(2, Math.floor(d / 0.38)) }, (_, i) => <mesh key={"s" + i} position={[w / 2 + 0.006, 0, -d / 2 + 0.22 + i * (d - 0.25) / Math.max(1, Math.floor(d / 0.38) - 1)]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.13, 0.22]} /><primitive object={windowMaterial} attach="material" /></mesh>)}
    </group>)}
    <mesh position={[0, h + 0.18, 0]} material={roofMaterial}><boxGeometry args={[w * 0.42, 0.18, d * 0.42]} /></mesh>
    {seed % 4 === 0 && <mesh position={[w * 0.22, h + 0.24, -d * 0.18]}><boxGeometry args={[0.24, 0.24, 0.24]} /><meshStandardMaterial color="#a8b5b9" /></mesh>}
    {selected && <mesh position={[0, h + 0.13, 0]}><torusGeometry args={[Math.max(w, d) * 0.72, 0.025, 8, 32]} /><meshBasicMaterial color="#ffd27a" /></mesh>}
  </group>;
}

function CityBuildings({ districts, selectedId, onSelect }: { districts: District[]; selectedId: string; onSelect: (id: string) => void }) {
  const blocks = useMemo(() => {
    const items: { x: number; z: number; h: number; w: number; d: number; seed: number; district: District }[] = [];
    const centers = [-15, -5, 5, 15];
    centers.forEach((bx, blockX) => centers.forEach((bz, blockZ) => {
      for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
        const seed = blockX * 137 + blockZ * 41 + row * 13 + col * 7 + 29;
        const x = bx + (col - 1) * 2.35 + Math.sin(seed) * 0.24;
        const z = bz + (row - 1) * 2.35 + Math.cos(seed) * 0.24;
        const district = districts.reduce((best, d) => Math.hypot(d.x - x, d.z - z) < Math.hypot(best.x - x, best.z - z) ? d : best, districts[0]);
        const centrality = Math.max(0, 1 - Math.hypot(x, z) / 30);
        const h = 2.4 + ((seed * 17) % 29) / 5 + centrality * 3.8;
        items.push({ x, z, h, w: 1.25 + (seed % 4) * 0.16, d: 1.25 + ((seed * 3) % 4) * 0.15, seed, district });
      }
    }));
    return items;
  }, [districts]);
  return <>{blocks.map((b) => <Building key={b.seed} {...b} selected={selectedId === b.district.id} onClick={() => onSelect(b.district.id)} />)}</>;
}

function Vehicle({ route, offset, speed, color }: { route: number; offset: number; speed: number; color: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = (state.clock.elapsedTime * speed + offset) % 44 - 22;
    const vertical = route % 2 === 1;
    const road = [-20, -10, 0, 10, 20][Math.floor(route / 2) % 5];
    ref.current.position.set(vertical ? road + (route % 4 === 1 ? 0.35 : -0.35) : t, 0.2, vertical ? t : road + (route % 4 === 1 ? -0.35 : 0.35));
    ref.current.rotation.y = vertical ? Math.PI / 2 : 0;
  });
  return <group ref={ref}>
    <mesh castShadow><boxGeometry args={[0.78, 0.25, 0.38]} /><meshStandardMaterial color={color} metalness={0.36} roughness={0.3} /></mesh>
    <mesh position={[-0.04, 0.16, 0]}><boxGeometry args={[0.4, 0.16, 0.31]} /><meshPhysicalMaterial color="#b7dbe2" metalness={0.38} roughness={0.18} /></mesh>
    {[-0.25, 0.25].map((z) => <mesh key={z} position={[0.39, 0.03, z]}><boxGeometry args={[0.025, 0.07, 0.06]} /><meshBasicMaterial color="#fff2c8" /></mesh>)}
    {[-0.27, 0.27].map((z) => <mesh key={"wheel" + z} position={[-0.18, -0.12, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.09, 0.09, 0.055, 10]} /><meshStandardMaterial color="#111820" /></mesh>)}
  </group>;
}

function TrafficFleet() {
  const fleet = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ route: i % 10, offset: i * 3.2, speed: 0.28 + (i % 5) * 0.055, color: ["#25bdd4", "#e3ad5d", "#d9e1e4", "#d65f58", "#668db4"][i % 5] })), []);
  return <>{fleet.map((car, i) => <Vehicle key={i} {...car} />)}</>;
}

function WaterwayAndBridge() {
  const lampMat = new THREE.MeshStandardMaterial({ color: "#e8c887", emissive: "#db9e42", emissiveIntensity: 1.4 });
  return <group>
    <mesh position={[22.7, -0.005, 0]} receiveShadow>
      <boxGeometry args={[2.6, 0.035, 48]} />
      <meshPhysicalMaterial color="#164c61" roughness={0.22} metalness={0.24} clearcoat={0.85} clearcoatRoughness={0.12} />
    </mesh>
    {[-24.1, -21.3].map(x => <mesh key={x} position={[x, 0.06, 0]} receiveShadow>
      <boxGeometry args={[0.18, 0.12, 48]} />
      <meshStandardMaterial color="#637d7d" roughness={0.88} />
    </mesh>)}
    {Array.from({ length: 24 }, (_, i) => <mesh key={i} position={[22.7 + Math.sin(i * 0.9) * 0.72, 0.018, -22 + i * 1.9]} rotation={[0, Math.sin(i * 0.8) * 0.18, 0]}>
      <boxGeometry args={[0.65, 0.008, 0.025]} />
      <meshBasicMaterial color="#63c7d8" transparent opacity={0.3} />
    </mesh>)}
    <mesh position={[22.7, 0.17, 0]} castShadow receiveShadow>
      <boxGeometry args={[5.7, 0.24, 3.15]} />
      <meshStandardMaterial color="#4a5e69" roughness={0.82} />
    </mesh>
    {[-1.55, 1.55].map(z => <group key={z} position={[22.7, 0.53, z]}>
      <mesh><boxGeometry args={[5.7, 0.09, 0.12]} /><meshStandardMaterial color="#9aa8ac" metalness={0.45} roughness={0.48} /></mesh>
      {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[-2.7 + i * 0.49, 0.34, 0]}>
        <boxGeometry args={[0.065, 0.62, 0.065]} /><meshStandardMaterial color="#94a6ac" metalness={0.5} roughness={0.42} />
      </mesh>)}
    </group>)}
    {[-2.4, 2.4].map(x => <group key={x} position={[22.7 + x, 0.34, 0]}>
      {[-1.1, 1.1].map(z => <mesh key={z} position={[0, -0.08, z]}><boxGeometry args={[0.24, 0.65, 0.24]} /><meshStandardMaterial color="#7f9298" roughness={0.82} /></mesh>)}
    </group>)}
    {[-2.15, 2.15].map(x => <group key={x} position={[22.7 + x, 0.7, 0]}>
      <mesh position={[0, 0.22, 0]}><cylinderGeometry args={[0.045, 0.07, 0.5, 8]} /><meshStandardMaterial color="#9ba9aa" /></mesh>
      <mesh position={[0, 0.5, 0]}><sphereGeometry args={[0.11, 10, 10]} /><primitive object={lampMat} attach="material" /></mesh>
    </group>)}
  </group>;
}

function StreetFurniture() {
  const lights = useMemo(() => {
    const positions: [number, number][] = [];
    [-20, -10, 0, 10, 20].forEach((road, index) => {
      [-15, -5, 5, 15].forEach((along, i) => {
        if ((index + i) % 2 === 0) positions.push([road + (index % 2 ? 1.12 : -1.12), along]);
      });
    });
    return positions;
  }, []);
  return <group>
    {lights.map(([x, z], index) => <group key={index} position={[x, 0.08, z]}>
      <mesh position={[0, 1.55, 0]}><cylinderGeometry args={[0.045, 0.07, 3.1, 8]} /><meshStandardMaterial color="#647985" metalness={0.62} roughness={0.4} /></mesh>
      <mesh position={[0.28, 3.03, 0]} rotation={[0, 0, -0.22]}><boxGeometry args={[0.68, 0.055, 0.07]} /><meshStandardMaterial color="#71858d" metalness={0.55} /></mesh>
      <mesh position={[0.56, 2.94, 0]}><boxGeometry args={[0.3, 0.1, 0.18]} /><meshStandardMaterial color="#d8c08a" emissive="#d8a24c" emissiveIntensity={0.9} /></mesh>
      {index % 4 === 0 && <pointLight position={[0.56, 2.8, 0]} color="#f0c879" intensity={1.1} distance={5} decay={2} />}
    </group>)}
    {[-10, 10].map((x) => [-10, 10].map((z) => <group key={x + ":" + z} position={[x + 1.05, 0.08, z + 1.05]}>
      <mesh position={[0, 1.05, 0]}><cylinderGeometry args={[0.045, 0.06, 2.1, 8]} /><meshStandardMaterial color="#5f747e" metalness={0.48} /></mesh>
      <mesh position={[0, 1.98, 0]}><boxGeometry args={[0.28, 0.55, 0.23]} /><meshStandardMaterial color="#283e4b" /></mesh>
      {[0.18, 0, -0.18].map((y, i) => <mesh key={i} position={[0, 1.98 + y, 0.12]}><circleGeometry args={[0.055, 12]} /><meshBasicMaterial color={i === 0 ? "#e65e55" : i === 1 ? "#e6c45d" : "#4dc69a"} /></mesh>)}
    </group>))}
  </group>;
}

function GreenSpaces() {
  return <group>
    {[-15, 15].map((x) => [-15, 15].map((z) => <group key={x + ":" + z} position={[x, 0.08, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.25, 24]} /><meshStandardMaterial color="#245d4d" roughness={0.95} /></mesh>
      {Array.from({ length: 5 }, (_, i) => <group key={i} position={[Math.cos(i * 1.25) * 0.7, 0, Math.sin(i * 1.25) * 0.7]}>
        <mesh position={[0, 0.32, 0]}><cylinderGeometry args={[0.035, 0.05, 0.64, 6]} /><meshStandardMaterial color="#76563e" /></mesh>
        <mesh position={[0, 0.78, 0]}><icosahedronGeometry args={[0.34, 1]} /><meshStandardMaterial color="#2f916d" roughness={0.92} /></mesh>
      </group>)}
    </group>))}
  </group>;
}

function SensorNetwork({ districts }: { districts: District[] }) {
  return <group>
    {districts.map((district, index) => <group key={district.id} position={[district.x, 0.14, district.z]}>
      <mesh position={[0, 1.05, 0]}><cylinderGeometry args={[0.045, 0.07, 2.1, 8]} /><meshStandardMaterial color="#607987" metalness={0.55} roughness={0.42} /></mesh>
      <mesh position={[0, 2.18, 0]}><sphereGeometry args={[0.18, 16, 12]} /><meshStandardMaterial color="#39c9d8" emissive="#1a9eb1" emissiveIntensity={1.8} /></mesh>
      <mesh position={[0, 2.18, 0]}><torusGeometry args={[0.34, 0.018, 8, 32]} /><meshBasicMaterial color="#39c9d8" transparent opacity={0.7} /></mesh>
      <Html position={[0, 2.75, 0]} center distanceFactor={16} style={{ pointerEvents: "none" }}>
        <div className="scene-label">SENSOR NODE · {district.id.toUpperCase()}</div>
      </Html>
      {index % 2 === 0 && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.52, 0.56, 32]} /><meshBasicMaterial color="#39c9d8" transparent opacity={0.5} />
      </mesh>}
    </group>)}
  </group>;
}

function DistrictOverlays({ districts, selectedId, onSelect, mode }: { districts: District[]; selectedId: string; onSelect: (id: string) => void; mode: "risk" | "air" | "water" }) {
  const scoreFor = (d: District) => mode === "air" ? (d.air ?? 0) : mode === "water" ? 100 - (d.water ?? 100) : d.risk * 20;
  const colorFor = (d: District) => {
    const score = scoreFor(d);
    return score >= 70 ? "#e45c51" : score >= 40 ? "#e4ad55" : "#2ec5d7";
  };
  return <>{districts.map((d) => <group key={d.id}>
    <mesh position={[d.x, 0.12, d.z]} rotation={[-Math.PI / 2, 0, 0]} onClick={() => onSelect(d.id)}><planeGeometry args={[7.6, 7.6]} /><meshBasicMaterial color={colorFor(d)} transparent opacity={mode === "risk" ? 0.15 : 0.20} side={THREE.DoubleSide} depthWrite={false} /></mesh>
    <mesh position={[d.x, 0.14, d.z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[4.0, 4.08, 64]} /><meshBasicMaterial color={selectedId === d.id ? "#ffd27a" : d.color} transparent opacity={selectedId === d.id ? 0.95 : 0.35} /></mesh>
    <Html position={[d.x, 7.8, d.z]} center distanceFactor={17} style={{ pointerEvents: "none" }}><div className="scene-label">{d.name.toUpperCase()} · {d.risk}/5</div></Html>
  </group>)}</>;
}


type CityAsset = { id: string; name: string; category: string; status: string; description: string; metrics: [string, string][]; position: [number, number, number]; color: string };

const extraAssets: CityAsset[] = [
  { id: "school-east", name: "Riverside Public School", category: "Education campus", status: "Demo operational", description: "Illustrative school campus with academic block, courtyard and green perimeter.", metrics: [["Buildings", "3 blocks"], ["Campus", "1.8 ha"], ["Occupancy", "Demo data"]], position: [17.7, 0.08, -15.7], color: "#d9b36f" },
  { id: "park-east", name: "Riverside Park", category: "Public green space", status: "Demo operational", description: "Neighbourhood park with walking paths, planted trees and seating.", metrics: [["Trees", "18"], ["Paths", "420 m"], ["Area", "0.9 ha"]], position: [17.6, 0.08, 14.9], color: "#46a77d" },
  { id: "pond-west", name: "Community Pond", category: "Water feature", status: "Demo monitored", description: "Illustrative pond with planted edge and a short pedestrian path.", metrics: [["Water level", "1.4 m"], ["Quality index", "92 / 100"], ["Sensors", "2 demo"]], position: [-17.6, 0.08, 15.1], color: "#55b9d0" },
  { id: "homes-west", name: "Garden Homes", category: "Residential cluster", status: "Demo occupied", description: "Low-rise residential homes with shared courtyard and planted frontage.", metrics: [["Homes", "6"], ["Floors", "2"], ["Occupancy", "Demo data"]], position: [-17.7, 0.08, -15.3], color: "#d1a16e" }
];

function SelectableCityAssets({ onInspect, selectedId }: { onInspect: (asset: CityAsset) => void; selectedId: string }) {
  return <group>
    {extraAssets.map((asset) => <group key={asset.id} position={asset.position} onClick={(e) => { e.stopPropagation(); onInspect(asset); }}>
      <mesh position={[0, 0.16, 0]}><boxGeometry args={asset.id === "school-east" ? [2.9, 0.32, 2.4] : asset.id === "park-east" ? [3.0, 0.12, 2.7] : [2.7, 0.12, 2.4]} /><meshStandardMaterial color={asset.id === "pond-west" ? "#2e8296" : asset.id === "park-east" ? "#347454" : "#647b82"} roughness={0.82} /></mesh>
      {asset.id === "school-east" && <group position={[0, 0.25, 0]}><mesh position={[0, 0.62, 0]} castShadow><boxGeometry args={[1.65, 1.15, 1.25]} /><meshStandardMaterial color="#b4a17c" /></mesh><mesh position={[0, 1.22, 0]}><boxGeometry args={[1.78, 0.12, 1.38]} /><meshStandardMaterial color="#536d7c" /></mesh></group>}
      {asset.id === "homes-west" && [-0.65, 0.65].map((x) => <group key={x} position={[x, 0.24, 0]}><mesh position={[0, 0.48, 0]} castShadow><boxGeometry args={[0.78, 0.88, 1.05]} /><meshStandardMaterial color="#b68f70" /></mesh><mesh position={[0, 0.96, 0]}><coneGeometry args={[0.64, 0.42, 4]} /><meshStandardMaterial color="#526b70" /></mesh></group>)}
      {asset.id === "park-east" && [-0.8, 0, 0.8].map((x, i) => <group key={x} position={[x, 0.18, i % 2 ? 0.6 : -0.6]}><mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.055, 0.075, 0.7, 7]} /><meshStandardMaterial color="#75563c" /></mesh><mesh position={[0, 0.82, 0]}><icosahedronGeometry args={[0.38, 1]} /><meshStandardMaterial color="#36966b" /></mesh></group>)}
      {asset.id === "pond-west" && <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.92, 32]} /><meshPhysicalMaterial color="#45a8c0" roughness={0.18} metalness={0.18} clearcoat={0.8} /></mesh>}
      {selectedId === asset.id && <mesh position={[0, 1.7, 0]}><torusGeometry args={[1.1, 0.035, 8, 32]} /><meshBasicMaterial color="#ffd27a" /></mesh>}
      <Html position={[0, 2.0, 0]} center distanceFactor={18} style={{ pointerEvents: "none" }}><div className="scene-label">{asset.name.toUpperCase()}</div></Html>
    </group>)}
  </group>;
}

function AnimatedPeopleAndCycles() {
  const walkers = useRef<(THREE.Group | null)[]>([]);
  const riders = useRef<(THREE.Group | null)[]>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    walkers.current.forEach((g, i) => { if (g) { const a = t * 0.22 + i * 2.1; g.position.set(-16 + Math.sin(a) * 1.1, 0.13, 14 + Math.cos(a) * 0.8); g.rotation.y = a; } });
    riders.current.forEach((g, i) => { if (g) { const x = ((t * 1.3 + i * 5) % 42) - 21; g.position.set(x, 0.16, i % 2 ? -10.35 : 10.35); g.rotation.y = 0; } });
  });
  return <group>
    {[0,1,2,3].map(i => <group key={"walker"+i} ref={el => { walkers.current[i] = el; }}><mesh position={[0,0.2,0]}><capsuleGeometry args={[0.07,0.27,3,6]} /><meshStandardMaterial color={i%2 ? "#e4b27b" : "#d5e6ed"} /></mesh><mesh position={[0,0.43,0]}><sphereGeometry args={[0.085,8,8]} /><meshStandardMaterial color="#c99b79" /></mesh></group>)}
    {[0,1].map(i => <group key={"rider"+i} ref={el => { riders.current[i] = el; }}><mesh position={[0,0.22,0]}><torusGeometry args={[0.19,0.025,6,16]} /><meshStandardMaterial color="#b8cbd2" /></mesh><mesh position={[0,0.42,0]}><capsuleGeometry args={[0.055,0.2,3,6]} /><meshStandardMaterial color="#4bc0d0" /></mesh></group>)}
  </group>;
}

function DeliveryTrucks() {
  return <group>{[0,1].map((i) => <group key={i} position={[-18 + i * 36, 0.22, i ? -10.35 : 10.35]} rotation={[0, i ? Math.PI : 0, 0]}>
    <mesh><boxGeometry args={[1.25,0.42,0.52]} /><meshStandardMaterial color="#d6e0e2" metalness={0.2} roughness={0.45} /></mesh>
    <mesh position={[0.52,0.02,0]}><boxGeometry args={[0.36,0.34,0.5]} /><meshStandardMaterial color="#399db5" /></mesh>
    {[-0.38,0.38].map(x=>[-0.22,0.22].map(z=><mesh key={x+":"+z} position={[x,-0.23,z]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[0.1,0.1,0.06,10]} /><meshStandardMaterial color="#151d23" /></mesh>))}
  </group>)}</group>;
}

function Terrain() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(50, 50, 32, 32);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getY(i);
      p.setZ(i, Math.sin(x * 0.09) * Math.cos(z * 0.08) * 0.045);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow><meshStandardMaterial color="#263f43" roughness={0.98} /></mesh>;
}

type LayerVisibility = { buildings: boolean; roads: boolean; green: boolean; flood: boolean; air: boolean; sensors: boolean };
type CitySceneProps = {
  districts: District[];
  selectedId: string;
  onSelect: (id: string) => void;
  heatmap?: boolean;
  onHeatmapChange?: (value: boolean) => void;
  layers?: Partial<LayerVisibility>;
};

export default function CityScene({ districts, selectedId, onSelect, heatmap: controlledHeatmap, onHeatmapChange, layers }: CitySceneProps) {
  const [localHeatmap, setLocalHeatmap] = useState(false);
  const heatmap = controlledHeatmap ?? localHeatmap;
  const setHeatmap = (value: boolean) => onHeatmapChange ? onHeatmapChange(value) : setLocalHeatmap(value);
  const showBuildings = layers?.buildings ?? true;
  const showRoads = layers?.roads ?? true;
  const showGreen = layers?.green ?? true;
  const showDistricts = heatmap || (layers?.flood ?? false) || (layers?.air ?? false);
  const showSensors = layers?.sensors ?? true;
  const overlayMode: "risk" | "air" | "water" = layers?.air ? "air" : layers?.flood ? "water" : "risk";
  const [trafficVisible, setTrafficVisible] = useState(true);
  const [osmVisible, setOsmVisible] = useState(false);
  const [asset, setAsset] = useState<CityAsset | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const sync = () => setFullScreen(Boolean(document.fullscreenElement)); document.addEventListener("fullscreenchange", sync); return () => document.removeEventListener("fullscreenchange", sync); }, []);
  const toggleFullScreen = async () => { try { if (!document.fullscreenElement) await shellRef.current?.requestFullscreen?.(); else await document.exitFullscreen?.(); } catch { setFullScreen(false); } };
  return <div ref={shellRef} className="city-canvas city-scene-shell">
    <div className="twin-controls">
      <button className={heatmap ? "twin-control active" : "twin-control"} onClick={() => setHeatmap(!heatmap)}>◈ Risk heatmap</button>
      <button className={trafficVisible ? "twin-control active" : "twin-control"} onClick={() => setTrafficVisible(v => !v)}>↗ Traffic flow</button>
      <button className={osmVisible ? "twin-control active" : "twin-control"} onClick={() => setOsmVisible(v => !v)}>{osmVisible ? "⌖ OSM GIS · ON" : "⌖ OSM GIS"}</button>
      <span className="twin-quality">3D URBAN MODEL · 144 BUILDINGS · 28 VEHICLES · GIS OVERLAY</span>
      <button className="twin-control fullscreen-toggle" onClick={toggleFullScreen}>{fullScreen ? "↙ Exit full screen" : "⛶ Full screen"}</button>
    </div>
    <Canvas camera={{ position: [25, 27, 28], fov: 38 }} shadows dpr={[1, 1.35]} gl={{ antialias: true, powerPreference: "high-performance" }}>
      <color attach="background" args={["#101a22"]} />
      <fog attach="fog" args={["#101a22", 48, 88]} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={["#d5e7ed", "#24352f", 1.1]} />
      <directionalLight position={[18, 28, 12]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-14, 12, -12]} intensity={48} color="#5bbbd2" distance={48} />
      <Stars radius={100} depth={45} count={500} factor={2.5} saturation={0.1} fade speed={0.12} />
      <Terrain />
      {showRoads && <RoadNetwork />}
      {showRoads && <WaterwayAndBridge />}
      {showRoads && <StreetFurniture />}
      {showGreen && <GreenSpaces />}
      {showBuildings && <CityBuildings districts={districts} selectedId={selectedId} onSelect={onSelect} />}
      {showDistricts && <DistrictOverlays districts={districts} selectedId={selectedId} onSelect={onSelect} mode={overlayMode} />}
      {showSensors && <SensorNetwork districts={districts} />}
      {trafficVisible && <TrafficFleet />}
      <SelectableCityAssets onInspect={setAsset} selectedId={asset?.id ?? ""} />
      {trafficVisible && <><AnimatedPeopleAndCycles /><DeliveryTrucks /></>}
      {osmVisible && <OSMContext enabled={osmVisible} />}
      <ContactShadows position={[0, -0.08, 0]} opacity={0.32} scale={55} blur={2.5} far={15} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.075} minDistance={8} maxDistance={62} maxPolarAngle={Math.PI / 2.04} />
    </Canvas>
    {asset && <div className="city-asset-details"><div className="asset-detail-head"><div><span className="asset-detail-kicker">{asset.category.toUpperCase()}</span><h3>{asset.name}</h3><p>URBAN ASSET · {asset.id.toUpperCase()}</p></div><button aria-label="Close asset details" onClick={() => setAsset(null)}>×</button></div><div className="asset-detail-status"><i />{asset.status}</div><p className="asset-detail-description">{asset.description}</p><div className="asset-detail-metrics">{asset.metrics.map(([label,value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div></div>}
    <div className="scene-legend"><span><i className="dot cyan" /> Buildings & roads</span><span><i className="dot amber" /> Selected district</span><span><i className="dot" style={{ background: "#53d4a7" }} /> Animated traffic</span><span>Drag to orbit · Scroll to zoom · Select an asset</span></div>
  </div>;
}
