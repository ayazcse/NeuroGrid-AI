import { Canvas } from "@react-three/fiber";
import { OrbitControls, Float, Html } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";

type District = { id: string; name: string; risk: number; color: string; x: number; z: number };

function Building({ x, z, h, color, onClick }: { x: number; z: number; h: number; color: string; onClick: () => void }) {
  return (
    <mesh position={[x, h / 2, z]} castShadow receiveShadow onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <boxGeometry args={[0.72, h, 0.72]} />
      <meshStandardMaterial color={color} metalness={0.28} roughness={0.48} emissive={color} emissiveIntensity={0.12} />
      <mesh position={[0, 0, 0.366]}>
        <planeGeometry args={[0.48, h * 0.78]} />
        <meshBasicMaterial color="#8cecff" transparent opacity={0.16} />
      </mesh>
    </mesh>
  );
}

function DistrictGroup({ district, selected, onSelect }: { district: District; selected: boolean; onSelect: () => void }) {
  const buildings = useMemo(() => Array.from({ length: 13 }, (_, i) => ({
    x: district.x + ((i % 4) - 1.5) * 1.05,
    z: district.z + (Math.floor(i / 4) - 1) * 1.12,
    h: 0.8 + ((i * 7 + district.risk * 3) % 13) / 5
  })), [district]);
  const glow = selected ? "#f4c76b" : district.color;
  return <group>
    <mesh position={[district.x, 0.025, district.z]} rotation={[-Math.PI / 2, 0, 0]} onClick={onSelect}>
      <planeGeometry args={[5.3, 5.3]} />
      <meshBasicMaterial color={glow} transparent opacity={selected ? 0.16 : 0.055} side={THREE.DoubleSide} />
    </mesh>
    {buildings.map((b, i) => <Building key={i} {...b} color={selected ? "#8bdff0" : district.color} onClick={onSelect} />)}
    <Html position={[district.x, 4.6, district.z]} center distanceFactor={13} style={{ pointerEvents: "none" }}>
      <div className="scene-label">{district.name.toUpperCase()}</div>
    </Html>
    <mesh position={[district.x, 0.07, district.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[2.9, 3.02, 64]} />
      <meshBasicMaterial color={glow} transparent opacity={0.75} />
    </mesh>
  </group>;
}

export default function CityScene({ districts, selectedId, onSelect }: { districts: District[]; selectedId: string; onSelect: (id: string) => void }) {
  return <div className="city-canvas">
    <Canvas camera={{ position: [15, 17, 19], fov: 42 }} shadows dpr={[1, 1.7]}>
      <color attach="background" args={["#071321"]} />
      <fog attach="fog" args={["#071321", 24, 48]} />
      <ambientLight intensity={1.05} />
      <directionalLight position={[10, 18, 8]} intensity={2.1} castShadow />
      <pointLight position={[-12, 8, -10]} intensity={90} color="#18bde0" distance={30} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow>
        <planeGeometry args={[42, 42]} />
        <meshStandardMaterial color="#0b1d2b" roughness={0.92} />
      </mesh>
      {Array.from({ length: 17 }, (_, i) => <group key={i}>
        <mesh position={[-16 + i * 2, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.035, 36]} />
          <meshBasicMaterial color="#1d5060" transparent opacity={0.4} />
        </mesh>
        <mesh position={[0, 0.016, -16 + i * 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[36, 0.035]} />
          <meshBasicMaterial color="#1d5060" transparent opacity={0.4} />
        </mesh>
      </group>)}
      {districts.map(d => <DistrictGroup key={d.id} district={d} selected={selectedId === d.id} onSelect={() => onSelect(d.id)} />)}
      <Float speed={1.2} rotationIntensity={0.08} floatIntensity={0.12}>
        <mesh position={[0, 0.35, 0]}>
          <torusGeometry args={[0.55, 0.035, 8, 48]} />
          <meshBasicMaterial color="#44e5f5" />
        </mesh>
      </Float>
      <OrbitControls enableDamping minDistance={10} maxDistance={34} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
    <div className="scene-legend"><span><i className="dot cyan" /> Operational zone</span><span><i className="dot amber" /> Selected district</span><span>Drag to orbit · Scroll to zoom</span></div>
  </div>;
}