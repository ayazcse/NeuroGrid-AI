import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html, Float, Stars, ContactShadows } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import OSMContext from "./OSMContext";
import { CITY_CENTER, GEO_SCALE } from "./geoConfig";

type District = { id: string; name: string; risk: number; color: string; x: number; z: number; traffic?: number; air?: number; energy?: number; water?: number };

const roadMat = new THREE.MeshStandardMaterial({ color: "#172b38", roughness: 0.92 });

function Road({ x, z, length, horizontal = true, width = 1.15 }: { x: number; z: number; length: number; horizontal?: boolean; width?: number }) {
  return <group position={[x, 0.025, z]} rotation={[0, horizontal ? 0 : Math.PI / 2, 0]}>
    <mesh material={roadMat} receiveShadow><boxGeometry args={[length, 0.055, width]} /></mesh>
    <mesh position={[0, 0.031, 0]}><boxGeometry args={[length, 0.012, 0.025]} /><meshBasicMaterial color="#8ba9ad" transparent opacity={0.48} /></mesh>
    {Array.from({ length: Math.floor(length / 1.5) }, (_, i) => <mesh key={i} position={[-length / 2 + 0.65 + i * 1.5, 0.036, width * 0.31]}><boxGeometry args={[0.55, 0.012, 0.025]} /><meshBasicMaterial color="#d7c991" /></mesh>)}
    {Array.from({ length: Math.floor(length / 1.5) }, (_, i) => <mesh key={i} position={[-length / 2 + 0.65 + i * 1.5, 0.036, -width * 0.31]}><boxGeometry args={[0.55, 0.012, 0.025]} /><meshBasicMaterial color="#d7c991" /></mesh>)}
  </group>;
}

function Building({ x, z, h, w, d, selected, onClick, seed }: { x: number; z: number; h: number; w: number; d: number; selected: boolean; onClick: () => void; seed: number }) {
  const floors = Math.max(2, Math.floor(h / 0.42));
  const windows = useMemo(() => Array.from({ length: floors * 2 }, (_, i) => ({
    y: 0.35 + Math.floor(i / 2) * 0.4,
    side: i % 2,
    lit: (i * 7 + seed) % 5 !== 0
  })), [floors, seed]);
  return <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshPhysicalMaterial color={selected ? "#277d91" : seed % 3 === 0 ? "#29495a" : "#203c4d"} metalness={0.45} roughness={0.3} clearcoat={0.65} />
    </mesh>
    <mesh position={[0, h + 0.035, 0]} castShadow><boxGeometry args={[w + 0.12, 0.08, d + 0.12]} /><meshStandardMaterial color="#426579" metalness={0.5} roughness={0.35} /></mesh>
    {windows.map((win, i) => <mesh key={i} position={[win.side === 0 ? w / 2 + 0.006 : -w / 2 - 0.006, win.y, 0]}><planeGeometry args={[d * 0.67, 0.19]} /><meshBasicMaterial color={win.lit ? "#75d9ed" : "#183e52"} transparent opacity={win.lit ? 0.72 : 0.38} /></mesh>)}
    <mesh position={[0, h + 0.2, 0]}><cylinderGeometry args={[0.025, 0.025, 0.3, 8]} /><meshBasicMaterial color={selected ? "#f2c56c" : "#45cce0"} /></mesh>
    {selected && <mesh position={[0, h + 0.08, 0]}><torusGeometry args={[Math.max(w, d) * 0.7, 0.025, 8, 32]} /><meshBasicMaterial color="#f2c56c" /></mesh>}
  </group>;
}

function Tree({ x, z, scale = 1 }: { x: number; z: number; scale?: number }) {
  return <group position={[x, 0, z]} scale={scale}>
    <mesh position={[0, 0.28, 0]} castShadow><cylinderGeometry args={[0.055, 0.09, 0.56, 7]} /><meshStandardMaterial color="#70533e" /></mesh>
    <mesh position={[0, 0.82, 0]} castShadow><icosahedronGeometry args={[0.48, 1]} /><meshStandardMaterial color="#1d806e" roughness={0.9} /></mesh>
    <mesh position={[0.18, 1.02, 0.08]}><icosahedronGeometry args={[0.27, 1]} /><meshStandardMaterial color="#2a9a7a" roughness={0.9} /></mesh>
  </group>;
}

function StreetLight({ x, z }: { x: number; z: number }) {
  return <group position={[x, 0, z]}>
    <mesh position={[0, 1.05, 0]}><cylinderGeometry args={[0.025, 0.045, 2.1, 7]} /><meshStandardMaterial color="#718b98" metalness={0.75} /></mesh>
    <mesh position={[0.13, 2.08, 0]} rotation={[0, 0, -0.2]}><boxGeometry args={[0.34, 0.06, 0.09]} /><meshBasicMaterial color="#f5d99b" /></mesh>
    <pointLight position={[0.13, 2.02, 0]} color="#f2d8a2" intensity={0.32} distance={3} />
  </group>;
}

function Vehicle({ lane, offset, speed, color, horizontal = true }: { lane: number; offset: number; speed: number; color: string; horizontal?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    if (!ref.current) return;
    const t = (state.clock.elapsedTime * speed + offset) % 32 - 16;
    ref.current.position.set(horizontal ? t : lane, 0.19, horizontal ? lane : t);
    ref.current.rotation.y = horizontal ? 0 : Math.PI / 2;
  });
  return <group ref={ref}>
    <mesh castShadow><boxGeometry args={[0.62, 0.2, 0.31]} /><meshStandardMaterial color={color} metalness={0.5} roughness={0.28} /></mesh>
    <mesh position={[0, 0.13, 0]}><boxGeometry args={[0.32, 0.12, 0.27]} /><meshPhysicalMaterial color="#a7dce5" metalness={0.45} roughness={0.16} /></mesh>
    <mesh position={[0.29, 0.015, 0.1]}><boxGeometry args={[0.025, 0.06, 0.05]} /><meshBasicMaterial color="#fff0c3" /></mesh>
    <mesh position={[0.29, 0.015, -0.1]}><boxGeometry args={[0.025, 0.06, 0.05]} /><meshBasicMaterial color="#fff0c3" /></mesh>
  </group>;
}

function TrafficFleet() {
  const cars = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    lane: (i % 3 - 1) * 0.28 + (Math.floor(i / 3) % 2 ? 4 : -4),
    offset: i * 1.8,
    speed: 0.32 + (i % 4) * 0.07,
    color: ["#37b8d0", "#d9a75d", "#a6bac6", "#5b83b4"][i % 4],
    horizontal: Math.floor(i / 3) % 2 === 0
  })), []);
  return <>{cars.map((car, i) => <Vehicle key={i} {...car} />)}</>;
}

function District({ district, selected, onSelect, heatmap, showBuildings }: { district: District; selected: boolean; onSelect: () => void; heatmap: boolean; showBuildings: boolean }) {
  const buildings = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    x: district.x + ((i % 5) - 2) * 0.88,
    z: district.z + (Math.floor(i / 5) - 2) * 0.9,
    h: 0.9 + ((i * 13 + district.risk * 5) % 17) / 4,
    w: 0.48 + (i % 3) * 0.1,
    d: 0.48 + ((i + 1) % 3) * 0.1
  })), [district]);
  const accent = selected ? "#f3c36a" : district.color;
  return <group>
    <mesh position={[district.x, 0.014, district.z]} rotation={[-Math.PI / 2, 0, 0]} onClick={onSelect}>
      <planeGeometry args={[5.7, 5.7]} />
      <meshBasicMaterial color={heatmap ? district.risk >= 4 ? "#ef775f" : "#32c5d9" : accent} transparent opacity={heatmap ? 0.19 : selected ? 0.14 : 0.035} side={THREE.DoubleSide} />
    </mesh>
    {showBuildings && buildings.map((b, i) => <Building key={i} {...b} selected={selected} seed={i + district.risk} onClick={onSelect} />)}
    <mesh position={[district.x, 0.065, district.z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[3.05, 3.11, 72]} /><meshBasicMaterial color={accent} transparent opacity={selected ? 0.95 : 0.4} /></mesh>
    <Html position={[district.x, 5.1, district.z]} center distanceFactor={13} style={{ pointerEvents: "none" }}>
      <div className="scene-label">{district.name.toUpperCase()} · {district.risk}/5</div>
    </Html>
  </group>;
}

function Terrain() {
  const [dem, setDem] = useState<number[] | null>(null);
  const [demStatus, setDemStatus] = useState<"loading" | "loaded" | "fallback">("loading");
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(48, 48, 72, 72);
    const p = g.attributes.position as THREE.BufferAttribute;
    const gridSize = 10;
    const values = dem && dem.length === gridSize * gridSize ? dem : null;
    const base = values ? Math.min(...values) : 0;
    const sample = (gx: number, gy: number) => {
      if (!values) {
        const x = gx / 72 * 48 - 24;
        const y = gy / 72 * 48 - 24;
        return Math.sin(x * 0.18) * Math.cos(y * 0.14) * 0.16 + Math.exp(-((x + 9) ** 2 + (y - 7) ** 2) / 100) * 0.32;
      }
      const fx = gx / 72 * (gridSize - 1), fy = gy / 72 * (gridSize - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const x1 = Math.min(gridSize - 1, x0 + 1), y1 = Math.min(gridSize - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const a = values[y0 * gridSize + x0] * (1 - tx) + values[y0 * gridSize + x1] * tx;
      const b = values[y1 * gridSize + x0] * (1 - tx) + values[y1 * gridSize + x1] * tx;
      return ((a * (1 - ty) + b * ty) - base) * 0.04;
    };
    const colors: number[] = [];
    const low = new THREE.Color("#102b3a"), middle = new THREE.Color("#245b58"), high = new THREE.Color("#8b9870");
    const minHeight = values ? Math.min(...values) : -0.16;
    const maxHeight = values ? Math.max(...values) : 0.32;
    for (let i = 0; i < p.count; i++) {
      const gx = (p.getX(i) + 24) / 48 * 72;
      const gy = (p.getY(i) + 24) / 48 * 72;
      const elevation = sample(gx, gy);
      p.setZ(i, elevation);
      const normalized = THREE.MathUtils.clamp((elevation - (values ? 0 : minHeight)) / Math.max(0.001, values ? (maxHeight - minHeight) * 0.04 : maxHeight - minHeight), 0, 1);
      const color = normalized < 0.65 ? low.clone().lerp(middle, normalized / 0.65) : middle.clone().lerp(high, (normalized - 0.65) / 0.35);
      colors.push(color.r, color.g, color.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [dem]);
  useEffect(() => {
    let cancelled = false;
    const size = 10, lats: string[] = [], lons: string[] = [];
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const worldX = -24 + col / (size - 1) * 48;
        const worldZ = 24 - row / (size - 1) * 48;
        lats.push((CITY_CENTER.lat - worldZ / (110540 * GEO_SCALE)).toFixed(6));
        lons.push((CITY_CENTER.lon + worldX / (111320 * Math.cos(CITY_CENTER.lat * Math.PI / 180) * GEO_SCALE)).toFixed(6));
      }
    }
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats.join(",")}&longitude=${lons.join(",")}`;
    fetch(url).then(r => { if (!r.ok) throw new Error("Elevation service unavailable"); return r.json(); })
      .then(data => { if (!cancelled && Array.isArray(data.elevation) && data.elevation.length === size * size) { setDem(data.elevation); setDemStatus("loaded"); } else if (!cancelled) setDemStatus("fallback"); })
      .catch(() => { if (!cancelled) setDemStatus("fallback"); });
    return () => { cancelled = true; };
  }, []);
  return <>
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.11, 0]} receiveShadow><meshStandardMaterial vertexColors roughness={0.96} metalness={0.04} /></mesh>
    <Html position={[-15, 0.8, 15]} center distanceFactor={18} style={{ pointerEvents: "none" }}>
      <div className="scene-label">{demStatus === "loading" ? "TERRAIN · FETCHING COPERNICUS DEM" : demStatus === "loaded" ? "TERRAIN · COPERNICUS GLO-90 · OPEN-METEO" : "TERRAIN · PROCEDURAL FALLBACK"}</div>
    </Html>
  </>;
}

function CityAssets() {
  const trees = useMemo(() => Array.from({ length: 34 }, (_, i) => ({
    x: ((i * 7) % 30) - 15,
    z: ((i * 11) % 30) - 15
  })).filter(p => Math.abs(p.x) > 6 && Math.abs(p.z) > 6), []);
  return <>
    {trees.map((p, i) => <Tree key={i} x={p.x} z={p.z} scale={0.72 + (i % 4) * 0.12} />)}
    {Array.from({ length: 10 }, (_, i) => <StreetLight key={i} x={-13 + i * 2.8} z={-1.05} />)}
    <group position={[-13, 0.04, 11]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[5.2, 3.8]} /><meshStandardMaterial color="#164b4b" roughness={0.2} metalness={0.2} /></mesh>
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[4.8, 3.4]} /><meshPhysicalMaterial color="#167b9a" roughness={0.12} metalness={0.55} transparent opacity={0.8} /></mesh>
      {Array.from({ length: 8 }, (_, i) => <Tree key={i} x={-2.2 + (i % 4) * 1.45} z={-1.6 + Math.floor(i / 4) * 3.1} scale={0.8} />)}
    </group>
    <group position={[13, 0.12, -11]}>
      <mesh position={[0, 0.3, 0]}><boxGeometry args={[8, 0.45, 1.5]} /><meshStandardMaterial color="#526b7b" metalness={0.65} roughness={0.4} /></mesh>
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[-3.5 + i * 0.88, 0.05, 0]}><cylinderGeometry args={[0.07, 0.07, 0.6, 8]} /><meshStandardMaterial color="#708997" /></mesh>)}
    </group>
  </>;
}

export default function CityScene({ districts, selectedId, onSelect }: { districts: District[]; selectedId: string; onSelect: (id: string) => void }) {
  const [heatmap, setHeatmap] = useState(false);
  const [trafficVisible, setTrafficVisible] = useState(true);
  const [osmVisible, setOsmVisible] = useState(true);
  return <div className="city-canvas">
    <div className="twin-controls"><button className={heatmap ? "twin-control active" : "twin-control"} onClick={() => setHeatmap(v => !v)}>◈ Risk heatmap</button><button className={trafficVisible ? "twin-control active" : "twin-control"} onClick={() => setTrafficVisible(v => !v)}>↗ Traffic flow</button><button className={osmVisible ? "twin-control active" : "twin-control"} onClick={() => setOsmVisible(v => !v)}>{osmVisible ? "⌖ OSM GIS · ON" : "⌖ OSM GIS"}</button><span className="twin-quality">{osmVisible ? "OPENSTREETMAP · GIS LAYER" : "3D SPATIAL ENGINE · INTERACTIVE"}</span></div>
    <Canvas camera={{ position: [20, 22, 23], fov: 39 }} shadows dpr={[1, 1.7]} gl={{ antialias: true, powerPreference: "high-performance" }}>
      <color attach="background" args={["#06111d"]} />
      <fog attach="fog" args={["#06111d", 32, 66]} />
      <ambientLight intensity={0.65} />
      <hemisphereLight args={["#9ed9ed", "#14212a", 1.05]} />
      <directionalLight position={[12, 22, 9]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} />
      <pointLight position={[-13, 8, -13]} intensity={65} color="#18bde0" distance={34} />
      <pointLight position={[13, 6, 12]} intensity={42} color="#e0a85c" distance={25} />
      <Stars radius={85} depth={35} count={900} factor={3} saturation={0.15} fade speed={0.25} />
      <Terrain />
      {Array.from({ length: 19 }, (_, i) => <group key={i}>
        <mesh position={[-18 + i * 2, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.025, 42]} /><meshBasicMaterial color="#1b4654" transparent opacity={0.3} /></mesh>
        <mesh position={[0, 0.007, -18 + i * 2]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[42, 0.025]} /><meshBasicMaterial color="#1b4654" transparent opacity={0.3} /></mesh>
      </group>)}
      {!osmVisible && <>
      <Road x={0} z={0} length={40} horizontal />
      <Road x={0} z={0} length={40} horizontal={false} />
      <Road x={0} z={-8} length={38} horizontal />
      <Road x={0} z={8} length={38} horizontal />
      <Road x={-8} z={0} length={38} horizontal={false} />
      <Road x={8} z={0} length={38} horizontal={false} />
      </>}
      {!osmVisible && <CityAssets />}
      <OSMContext enabled={osmVisible} />
      {districts.map(d => <District key={d.id} district={d} selected={selectedId === d.id} onSelect={() => onSelect(d.id)} heatmap={heatmap} showBuildings={!osmVisible} />)}
      {trafficVisible && <TrafficFleet />}
      <Float speed={0.8} rotationIntensity={0.04} floatIntensity={0.08}>
        <mesh position={[0, 0.55, 0]}><torusGeometry args={[0.7, 0.025, 8, 64]} /><meshBasicMaterial color="#48d8e8" /></mesh>
      </Float>
      <ContactShadows position={[0, -0.06, 0]} opacity={0.28} scale={48} blur={2.8} far={12} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.07} minDistance={9} maxDistance={48} maxPolarAngle={Math.PI / 2.08} />
    </Canvas>
    <div className="scene-legend"><span><i className="dot cyan" /> City infrastructure</span><span><i className="dot amber" /> Selected district</span><span><i className="dot" style={{ background: "#53d4a7" }} /> Animated traffic</span><span>Drag to orbit · Scroll to zoom · Select a building</span></div>
  </div>;
}
