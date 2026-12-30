import { useEffect, useMemo, useRef, useState } from "react";
import { Html } from "@react-three/drei";
import * as THREE from "three";\nimport { CITY_CENTER, GEO_SCALE, MAP_MAP_RADIUS_METERS_METERS } from "./geoConfig";

type OSMElement = { type: string; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] };
type OSMResponse = { elements: OSMElement[] };

const CENTER = { lat: 28.6139, lon: 77.2090 }; // Configurable New Delhi sample area
const RADIUS = 850;\nconst GEO_SCALE = 0.018;

function project(lat: number, lon: number): [number, number] {
  const x = (lon - CITY_CENTER.lon) * 111320 * Math.cos(CITY_CENTER.lat * Math.PI / 180);
  const z = -(lat - CENTER.lat) * 110540;
  return [x * WORLD_SCALE, z * WORLD_SCALE];
}

function OSMFeatures({ elements }: { elements: OSMElement[] }) {
  const features = useMemo(() => elements.flatMap((el, index) => {
    if (!el.geometry || el.geometry.length < 2) return [];
    const coords = el.geometry.map(p => project(p.lat, p.lon));
    if (el.tags?.building) {
      if (coords.length < 4) return [];
      const shape = new THREE.Shape();
      shape.moveTo(coords[0][0], -coords[0][1]);
      coords.slice(1).forEach(p => shape.lineTo(p[0], -p[1]));
      shape.closePath();
      const levels = Number(el.tags["building:levels"] || 3);
      const height = Math.max(3, Math.min(65, Number(el.tags.height) || levels * 3.2));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      geometry.computeVertexNormals();
      return [{ kind: "building" as const, geometry, color: index % 5 === 0 ? "#3c7184" : "#29495c", height }];
    }
    if (el.tags?.highway) {
      const points = coords.map(([x, z]) => new THREE.Vector3(x, 0.12, z));
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      return [{ kind: "road" as const, geometry, color: ["motorway", "trunk", "primary"].includes(el.tags.highway) ? "#e2ba76" : "#6a8998" }];
    }
    return [];
  }), [elements]);
  return <group>
    {features.map((f, i) => f.kind === "building"
      ? <mesh key={i} geometry={f.geometry as THREE.ExtrudeGeometry} position={[0, 0.08, 0]} castShadow receiveShadow><meshStandardMaterial color={f.color} metalness={0.28} roughness={0.46} /></mesh>
      : <mesh key={i} geometry={f.geometry as THREE.TubeGeometry}><meshStandardMaterial color={f.color} roughness={0.82} metalness={0.18} /></mesh>)}
  </group>;
}

export default function OSMContext({ enabled }: { enabled: boolean }) {
  const [elements, setElements] = useState<OSMElement[]>([]);
  const [status, setStatus] = useState("idle");
  const requested = useRef(false);
  useEffect(() => {
    if (!enabled || elements.length || requested.current) return;
    requested.current = true;
    let cancelled = false;
    const latDelta = RADIUS / 110540;
    const lonDelta = RADIUS / (111320 * Math.cos(CENTER.lat * Math.PI / 180));
    const bbox = [CENTER.lat - latDelta, CENTER.lon - lonDelta, CENTER.lat + latDelta, CENTER.lon + lonDelta].join(",");
    const query = `[out:json][timeout:35];(way["building"](${bbox});way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|service)$"](${bbox}););out geom;`;
    setStatus("loading");
    fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body: "data=" + encodeURIComponent(query) })
      .then(r => { if (!r.ok) throw new Error("OpenStreetMap service unavailable"); return r.json() as Promise<OSMResponse>; })
      .then(data => { if (!cancelled) { setElements(data.elements || []); setStatus(data.elements?.length ? "loaded" : "empty"); } })
      .catch(() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled = true; requested.current = false; };
  }, [enabled]);
  if (!enabled) return null;
  return <group>
    {elements.length > 0 && <OSMFeatures elements={elements} />}
    <Html position={[-14, 4.5, -14]} center distanceFactor={12} style={{ pointerEvents: "none" }}><div className="scene-label">{status === "loading" ? "LOADING OPENSTREETMAP…" : status === "loaded" ? `OSM GIS · ${elements.length} FEATURES` : status === "error" ? "OSM SERVICE UNAVAILABLE" : "NO MAP FEATURES"}</div></Html>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
      <ringGeometry args={[RADIUS * WORLD_SCALE, RADIUS * WORLD_SCALE + 0.035, 96]} />
      <meshBasicMaterial color="#52d8e9" transparent opacity={0.6} />
    </mesh>
  </group>;
}
