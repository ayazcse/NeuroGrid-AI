import { useEffect, useMemo, useRef, useState } from "react";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { CITY_CENTER, GEO_SCALE, MAP_RADIUS_METERS } from "./geoConfig";

type OSMElement = { type: string; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] };
type OSMResponse = { elements: OSMElement[] };
type OSMFeature = { kind: "building"; geometry: THREE.ExtrudeGeometry; color: string } | { kind: "road"; geometry: THREE.TubeGeometry; color: string };

function project(lat: number, lon: number): [number, number] {
  const x = (lon - CITY_CENTER.lon) * 111320 * Math.cos(CITY_CENTER.lat * Math.PI / 180);
  const z = -(lat - CITY_CENTER.lat) * 110540;
  return [x * GEO_SCALE, z * GEO_SCALE];
}

function OSMFeatures({ elements }: { elements: OSMElement[] }) {
  const features = useMemo<OSMFeature[]>(() => elements.flatMap((el, index): OSMFeature[] => {
    if (!el.geometry || el.geometry.length < 2) return [];
    const coords = el.geometry.map(p => project(p.lat, p.lon));
    if (el.tags?.building) {
      if (coords.length < 4) return [];
      const shape = new THREE.Shape();
      shape.moveTo(coords[0][0], -coords[0][1]);
      coords.slice(1).forEach(p => shape.lineTo(p[0], -p[1]));
      shape.closePath();
      const levels = Number(el.tags["building:levels"] || 3);
      const heightMeters = Math.max(3, Math.min(65, Number.parseFloat(el.tags.height || "") || levels * 3.2));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: heightMeters * GEO_SCALE, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      geometry.computeVertexNormals();
      return [{ kind: "building" as const, geometry, color: index % 5 === 0 ? "#3c7184" : "#29495c" }];
    }
    if (el.tags?.highway) {
      const points = coords.map(([x, z]) => new THREE.Vector3(x, 0.09, z));
      const curve = new THREE.CatmullRomCurve3(points);
      const highway = el.tags.highway;
      const radius = ["motorway", "trunk"].includes(highway) ? 0.13 : ["primary", "secondary"].includes(highway) ? 0.085 : 0.045;
      const geometry = new THREE.TubeGeometry(curve, Math.max(8, points.length * 4), radius, 5, false);
      return [{ kind: "road" as const, geometry, color: ["motorway", "trunk", "primary"].includes(highway) ? "#e2ba76" : "#6a8998" }];
    }
    return [];
  }), [elements]);

  useEffect(() => () => { features.forEach(feature => feature.geometry.dispose()); }, [features]);

  return <group>
    {features.map((feature, i) => feature.kind === "building"
      ? <mesh key={i} geometry={feature.geometry as THREE.ExtrudeGeometry} position={[0, 0.08, 0]} castShadow receiveShadow><meshStandardMaterial color={feature.color} metalness={0.28} roughness={0.46} /></mesh>
      : <mesh key={i} geometry={feature.geometry as THREE.TubeGeometry}><meshStandardMaterial color={feature.color} roughness={0.82} metalness={0.18} /></mesh>)}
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
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 40000);
    const latDelta = MAP_RADIUS_METERS / 110540;
    const lonDelta = MAP_RADIUS_METERS / (111320 * Math.cos(CITY_CENTER.lat * Math.PI / 180));
    const bbox = [CITY_CENTER.lat - latDelta, CITY_CENTER.lon - lonDelta, CITY_CENTER.lat + latDelta, CITY_CENTER.lon + lonDelta].join(",");
    const query = `[out:json][timeout:30];(way["building"](${bbox});way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|service)$"](${bbox}););out body geom;`;
    setStatus("loading");
    fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: "data=" + encodeURIComponent(query),
      signal: controller.signal
    })
      .then(response => { if (!response.ok) throw new Error("OpenStreetMap service unavailable"); return response.json() as Promise<OSMResponse>; })
      .then(data => { if (!cancelled) { const bounded = (data.elements || []).slice(0, 1800); setElements(bounded); setStatus(bounded.length ? "loaded" : "empty"); } })
      .catch(() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled = true; window.clearTimeout(timeoutId); controller.abort(); requested.current = false; };
  }, [enabled]);

  if (!enabled) return null;
  return <group>
    {elements.length > 0 && <OSMFeatures elements={elements} />}
    <Html position={[-14, 4.5, -14]} center distanceFactor={12} style={{ pointerEvents: "none" }}>
      <div className="scene-label">{status === "loading" ? "LOADING OPENSTREETMAP…" : status === "loaded" ? `OSM GIS · ${elements.length} FEATURES · © OSM CONTRIBUTORS` : status === "error" ? "OSM SERVICE UNAVAILABLE" : "NO MAP FEATURES"}</div>
    </Html>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
      <ringGeometry args={[MAP_RADIUS_METERS * GEO_SCALE, MAP_RADIUS_METERS * GEO_SCALE + 0.035, 96]} />
      <meshBasicMaterial color="#52d8e9" transparent opacity={0.6} />
    </mesh>
  </group>;
}
