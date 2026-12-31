import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, Stars, ContactShadows } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import OSMContext from "./OSMContext";

type District = { id: string; name: string; risk: number; color: string; x: number; z: number; traffic?: number; air?: number; energy?: number; water?: number };
type TwinScene = "overview" | "street" | "bim" | "traffic" | "emergency" | "environment" | "industrial" | "aviation";
const SCENE_PRESETS: Record<TwinScene, { position: [number,number,number]; target: [number,number,number]; label: string }> = {
  overview: { position:[100,110,100], target:[0,0,0], label:"Metropolitan overview" },
  street: { position:[2.5,4.2,8.5], target:[0,0,0], label:"Street level" },
  bim: { position:[25,19,24], target:[20,4,10], label:"BIM explorer" },
  traffic: { position:[0,52,66], target:[8,0,-8], label:"Traffic operations" },
  emergency: { position:[54,48,54], target:[8,0,-8], label:"Emergency response" },
  environment: { position:[82,92,82], target:[8,0,-8], label:"Environment" },
  industrial: { position:[96,55,-62], target:[75,2,-41], label:"Industrial zone" },
  aviation: { position:[0,39,36], target:[0,0,0], label:"Aviation" }
};
function SceneCamera({ scene, focusAsset, controlsRef }: { scene: TwinScene; focusAsset: BIMAsset | null; controlsRef: React.RefObject<any> }) {
  const { camera } = useThree();
  useEffect(() => {
    const preset = SCENE_PRESETS[scene];
    const target: [number,number,number] = focusAsset ? [focusAsset.x,Math.max(1,focusAsset.h*.48),focusAsset.z] : preset.target;
    const position: [number,number,number] = focusAsset ? [focusAsset.x+Math.max(10,focusAsset.w*2.2),focusAsset.h+Math.max(9,focusAsset.h*.8),focusAsset.z+Math.max(12,focusAsset.d*2.3)] : preset.position;
    camera.position.set(...position);
    camera.lookAt(...target);
    if (controlsRef.current) { controlsRef.current.target.set(...target); controlsRef.current.update(); }
  }, [camera, scene, focusAsset, controlsRef]);
  return null;
}
function IndustrialZone() {
  return <group position={[75,.08,-41]} scale={0.62}>
    <mesh position={[0,.08,0]}><boxGeometry args={[17,.16,12]}/><meshStandardMaterial color="#56666a"/></mesh>
    <mesh position={[-4,2.2,0]} castShadow receiveShadow><boxGeometry args={[7,4.2,7]}/><meshStandardMaterial color="#75858a" metalness={.22} roughness={.65}/></mesh>
    <mesh position={[-4,4.35,0]}><boxGeometry args={[7.3,.22,7.3]}/><meshStandardMaterial color="#3e5058"/></mesh>
    {Array.from({length:4},(_,i)=><mesh key={"window"+i} position={[-6.55+i*1.7,2.65,3.53]}><boxGeometry args={[.95,1.15,.04]}/><meshPhysicalMaterial color="#67b8c7" transparent opacity={.62} roughness={.18}/></mesh>)}
    <mesh position={[4,1.55,-2.5]} castShadow><boxGeometry args={[5,3.1,5]}/><meshStandardMaterial color="#9a7957" roughness={.8}/></mesh>
    <mesh position={[4,3.15,-2.5]}><boxGeometry args={[5.2,.2,5.2]}/><meshStandardMaterial color="#455b65"/></mesh>
    {[-1.5,0,1.5].map((x,i)=><group key={"machine"+i} position={[-4+x,0,4.1]}>
      <mesh position={[0,.65,0]} castShadow><boxGeometry args={[.9,1.3,.8]}/><meshStandardMaterial color="#d39a4e" metalness={.3}/></mesh>
      <mesh position={[0,1.38,0]}><cylinderGeometry args={[.22,.22,.18,12]}/><meshStandardMaterial color="#263b45" metalness={.65}/></mesh>
      <mesh position={[0,.15,0]}><boxGeometry args={[1.1,.18,1]}/><meshStandardMaterial color="#344b55"/></mesh>
    </group>)}
    <mesh position={[0,1.1,-5.4]}><boxGeometry args={[13,2.2,.18]}/><meshStandardMaterial color="#d4b36e"/></mesh>
    <Html position={[0,5.1,0]} center distanceFactor={22}><div className="scene-label">NEUROGRID · INDUSTRIAL & LOGISTICS PARK</div></Html>
    <Html position={[-4,3.4,3.7]} center distanceFactor={18}><div className="scene-label">ASSEMBLY LINE · SIMULATED</div></Html>
  </group>;
}
function BIMInterior({ asset }: { asset: BIMAsset }) {
  const floors = Math.max(2,Math.min(5,Math.round(asset.h/3.2)));
  return <group position={[asset.x,asset.h+.45,asset.z]}>
    {Array.from({length:floors},(_,i)=><group key={i} position={[0,i*.82,0]}>
      <mesh><boxGeometry args={[asset.w*.95,.055,asset.d*.95]}/><meshStandardMaterial color="#55c6d5" transparent opacity={.48} metalness={.2}/></mesh>
      <mesh position={[0,.25,0]}><boxGeometry args={[asset.w*.42,.5,.055]}/><meshStandardMaterial color="#e1d4b8"/></mesh>
      <mesh position={[-asset.w*.22,.25,0]}><boxGeometry args={[.055,.5,asset.d*.82]}/><meshStandardMaterial color="#d8e4e6"/></mesh>
      <mesh position={[asset.w*.28,.25,-asset.d*.25]}><boxGeometry args={[.22,.5,.22]}/><meshStandardMaterial color="#d4a45e" metalness={.4}/></mesh>
    </group>)}
    <mesh position={[0,floors*.41,0]}><boxGeometry args={[.5,floors*.82,.5]}/><meshBasicMaterial color="#2aaac0" wireframe/></mesh>
    <Html position={[0,floors*.82+.45,0]} center distanceFactor={17}><div className="scene-label">BIM CUTAWAY · {floors} LEVELS · ROOMS & CORE</div></Html>
  </group>;
}

const roadMaterial = new THREE.MeshStandardMaterial({ color: "#263541", roughness: 0.94 });
const sidewalkMaterial = new THREE.MeshStandardMaterial({ color: "#82939a", roughness: 0.92 });
const windowMaterial = new THREE.MeshBasicMaterial({ color: "#8bdcf0", transparent: true, opacity: 0.78 });
const roofMaterial = new THREE.MeshStandardMaterial({ color: "#657783", roughness: 0.78 });

function RoadNetwork({onSelectRoad}:{onSelectRoad:(road:{name:string;direction:string})=>void}) {
  const roads = [-20,-10,0,10,20];
  const width = (p:number) => p===0 ? 2.65 : Math.abs(p)===20 ? 1.9 : 1.48;
  return <group>{roads.map(p=>{const w=width(p),edge=w/2+0.12;return <group key={p}>
    <mesh position={[0,.025,p]} material={roadMaterial} receiveShadow><boxGeometry args={[48,.08,w]}/></mesh>
    <mesh position={[0,.09,p]} onClick={e=>{e.stopPropagation();onSelectRoad({name:p===0?"Central Avenue":p<0?"West Corridor "+Math.abs(p):"East Corridor "+p,direction:"East–West"});}}><boxGeometry args={[48,.014,w]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
    <mesh position={[p,.027,0]} material={roadMaterial} receiveShadow><boxGeometry args={[w,.08,48]}/></mesh>
    <mesh position={[p,.09,0]} onClick={e=>{e.stopPropagation();onSelectRoad({name:p===0?"Central Boulevard":p<0?"North Corridor "+Math.abs(p):"South Corridor "+p,direction:"North–South"});}}><boxGeometry args={[w,.014,48]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
    {[-1,1].map(side=><group key={side}>
      <mesh position={[0,.078,p+side*edge]} material={sidewalkMaterial}><boxGeometry args={[48,.045,.24]}/></mesh>
      <mesh position={[p+side*edge,.078,0]} material={sidewalkMaterial}><boxGeometry args={[.24,.045,48]}/></mesh>
    </group>)}
    {Array.from({length:22},(_,i)=><mesh key={"h"+i} position={[-21+i*2,.078,p]}><boxGeometry args={[p===0?.95:.58,.012,.035]}/><meshBasicMaterial color={p===0?"#e4c77c":"#e7e0c9"}/></mesh>)}
    {Array.from({length:22},(_,i)=><mesh key={"v"+i} position={[p,.078,-21+i*2]}><boxGeometry args={[.035,.012,p===0?.95:.58]}/><meshBasicMaterial color={p===0?"#e4c77c":"#e7e0c9"}/></mesh>)}
    {p===0&&<><mesh position={[0,.078,0]}><boxGeometry args={[48,.012,.035]}/><meshBasicMaterial color="#e4c77c"/></mesh><mesh position={[0,.078,0]}><boxGeometry args={[.035,.012,48]}/><meshBasicMaterial color="#e4c77c"/></mesh></>}
  </group>})}
  {roads.flatMap(x=>roads.map(z=><group key={x+":"+z} position={[x,.088,z]}>
    {/* Horizontal-road crossings: bars span the carriageway and repeat along traffic direction. */}
    {[-1,1].flatMap(side=>Array.from({length:9},(_,i)=><mesh key={"h"+side+"-"+i} position={[side*1.82,0,-1.12+i*.28]}><boxGeometry args={[.72,.018,.17]}/><meshBasicMaterial color="#f7f5ec"/></mesh>))}
    {/* Vertical-road crossings. */}
    {[-1,1].flatMap(side=>Array.from({length:9},(_,i)=><mesh key={"v"+side+"-"+i} position={[-1.12+i*.28,0,side*1.82]}><boxGeometry args={[.17,.018,.72]}/><meshBasicMaterial color="#f7f5ec"/></mesh>))}
    {[-1,1].map(side=><mesh key={"stop-h"+side} position={[side*2.28,0,0]}><boxGeometry args={[.12,.02,2.5]}/><meshBasicMaterial color="#f4f0df"/></mesh>)}
    {[-1,1].map(side=><mesh key={"stop-v"+side} position={[0,0,side*2.28]}><boxGeometry args={[2.5,.02,.12]}/><meshBasicMaterial color="#f4f0df"/></mesh>)}
  </group>))}
  </group>;
}
function MetropolitanDistrictNetwork({districts,showRoads,showGreen}:{districts:District[];showRoads:boolean;showGreen:boolean}) {
  const radius=100, ringNodes=32;
  const roadMat=useMemo(()=>new THREE.MeshStandardMaterial({color:"#263640",roughness:.94}),[]);
  const shoulderMat=useMemo(()=>new THREE.MeshStandardMaterial({color:"#71858a",roughness:.9}),[]);
  const roadSegment=(a:[number,number],b:[number,number],width:number,key:string,color?:string)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(!showRoads||length<.1)return null;
    return <group key={key} position={[(a[0]+b[0])/2,.035,(a[1]+b[1])/2]} rotation={[0,-Math.atan2(dz,dx),0]}>
      <mesh material={roadMat} receiveShadow><boxGeometry args={[length,.11,width]}/></mesh>
      <mesh position={[0,.061,0]}><boxGeometry args={[length,.014,.055]}/><meshBasicMaterial color={color||"#d9c99b"}/></mesh>
      {[-1,1].map(side=><mesh key={side} position={[0,.045,side*(width/2-.12)]} material={shoulderMat}><boxGeometry args={[length,.045,.16]}/></mesh>)}
    </group>;
  };
  const ringPoint=(index:number):[number,number]=>[Math.cos(index/ringNodes*Math.PI*2)*radius,Math.sin(index/ringNodes*Math.PI*2)*radius];
  const gates=[0,16];
  const palette=["#8b9ca1","#b5a58e","#788e91","#c3b69f","#6e858e","#a28e7c"];
  return <group>
    {/* Continuous 32-node metropolitan ring road. */}
    {Array.from({length:ringNodes},(_,i)=>roadSegment(ringPoint(i),ringPoint((i+1)%ringNodes),7.2,"ring-"+i,"#f0d18b"))}
    {/* Exactly one main entrance and one separate exit connect the ring to the external highway. */}
    {gates.map((gate,i)=>{
      if(!showRoads)return null;
      const inner=ringPoint(gate),outer:[number,number]=[inner[0]*1.42,inner[1]*1.42];
      return <group key={"highway-gate-"+i}>
        {roadSegment(inner,outer,10,"highway-"+i,"#f5d58d")}
        <mesh position={[outer[0],.12,outer[1]]} rotation={[0,-Math.atan2(inner[1]-outer[1],inner[0]-outer[0]),0]}>
          <boxGeometry args={[7,.16,1.1]}/><meshStandardMaterial color="#263b45"/>
        </mesh>
        <Html position={[outer[0],3.1,outer[1]]} center distanceFactor={42}><div className="scene-label">{i===0?"MAIN CITY ENTRANCE · ENTRY GATE":"CITY EXIT · EXIT GATE"} · {i===0?"INBOUND":"OUTBOUND"} HIGHWAY</div></Html>
        {showRoads&&<mesh position={[inner[0],.11,inner[1]]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[4.2,4.45,32]}/><meshBasicMaterial color="#e4b65e"/></mesh>}
      </group>;
    })}
    {/* Primary radial arterials tie the existing central street grid into the ring. */}
    {[0,16].map((gate)=>roadSegment([ringPoint(gate)[0]*20/100,ringPoint(gate)[1]*20/100],ringPoint(gate),6.4,"radial-"+gate,"#f0d18b"))}
    {roadSegment(ringPoint(28),[56,-54],4.2,"stadium-access")}
    {roadSegment([-74,22],[-72,30],3.2,"west-lake-access")}
    {roadSegment([24,-82],[22,-82],3.2,"green-lake-access")}
    {roadSegment([74,22],[78,34],3.2,"east-pond-access")}
    {districts.map((d,index)=>{
      const angle=Math.atan2(d.z,d.x);
      const ringIndex=((Math.round(angle/(Math.PI*2)*ringNodes)%ringNodes)+ringNodes)%ringNodes;
      const anchor=ringPoint(ringIndex),elbow:[number,number]=[d.x,anchor[1]];
      const offsets:[number,number][]=[];
      const industrial=d.id==="industrial",green=d.id==="green",health=d.id==="health",education=d.id==="education",commercial=d.id==="south"||d.id==="central";
      const base=industrial?["#87949a","#697a80","#a18d75","#64777d"]:green?["#4f8065","#668e72","#8aa17a","#527c65"]:health?["#d8e1df","#a9c1c3","#e6e9df","#8ba6ad"]:education?["#b9b19a","#829ba0","#c4c4ae","#718b93"]:commercial?["#6c8793","#9a8c7c","#7d9ba1","#b5a58e"]:palette;
      return <group key={d.id}>
        {roadSegment(anchor,elbow,5.2,d.id+"-district-arterial-a")}
        {roadSegment(elbow,[d.x,d.z],5.2,d.id+"-district-arterial-b")}
        {roadSegment([d.x-22,d.z],[d.x+22,d.z],3.2,d.id+"-local-ew")}
        {roadSegment([d.x,d.z-22],[d.x,d.z+22],3.2,d.id+"-local-ns")}
        {roadSegment([d.x-22,d.z-14],[d.x+22,d.z-14],2.8,d.id+"-local-grid-n")}
        {roadSegment([d.x-22,d.z+14],[d.x+22,d.z+14],2.8,d.id+"-local-grid-s")}
        {roadSegment([d.x-14,d.z-22],[d.x-14,d.z+22],2.8,d.id+"-local-grid-w")}
        {roadSegment([d.x+14,d.z-22],[d.x+14,d.z+22],2.8,d.id+"-local-grid-e")}
        {d.id==="health"&&<>{roadSegment([d.x+8,d.z+14],[d.x+8,d.z+10],2.6,"health-hospital-access")}{roadSegment([d.x-8,d.z],[d.x-8,d.z-4],2.6,"health-diagnostics-access")}</>}
        {d.id==="industrial"&&roadSegment([d.x+14,d.z-7],[d.x+12.2,d.z-7],2.6,"industrial-service-access")}
        {showRoads&&<mesh position={[d.x,.085,d.z]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[16.1,16.22,48]}/><meshBasicMaterial color={d.color} transparent opacity={.62}/></mesh>}
        {showGreen&&d.id==="green"&&<group position={[d.x+8,.12,d.z+8]}>
          <mesh position={[0,.02,0]}><boxGeometry args={[11,.16,11]}/><meshStandardMaterial color="#397956" roughness={1}/></mesh>
          <mesh position={[0,.12,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[3.7,3.9,48]}/><meshStandardMaterial color="#c9b88f"/></mesh>
          {Array.from({length:8},(_,i)=><group key={i} position={[Math.cos(i*Math.PI/4)*4.3,0,Math.sin(i*Math.PI/4)*4.3]}>
            <mesh position={[0,.55,0]}><cylinderGeometry args={[.09,.13,1.1,7]}/><meshStandardMaterial color="#76533a"/></mesh>
            <mesh position={[0,1.35,0]}><icosahedronGeometry args={[.95,1]}/><meshStandardMaterial color="#367d59"/></mesh>
          </group>)}
          <Html position={[0,2.8,0]} center distanceFactor={32}><div className="scene-label">GREEN DISTRICT · PUBLIC PARK</div></Html>
        </group>}
        {offsets.map(([ox,oz],i)=>{
          const h=industrial?5+(i%2)*2:green?4+(i%2)*2:health?8+(i%2)*5:education?6+(i%2)*4:commercial?12+(i%2)*7:7+(i%3)*3;
          const w=industrial?7:green?5.5:health?6:education?6.5:5.4,depth=industrial?6:green?5:health?5.5:5.2;
          return <group key={i} position={[d.x+ox,.08,d.z+oz]}>
            {green?<><mesh position={[0,.08,0]}><boxGeometry args={[w,.14,depth]}/><meshStandardMaterial color="#397956"/></mesh>{[[-1,-1],[1,1]].map(([tx,tz],j)=><group key={j} position={[tx*1.3,.1,tz*1.1]}><mesh position={[0,.55,0]}><cylinderGeometry args={[.08,.12,1.1,7]}/><meshStandardMaterial color="#76533a"/></mesh><mesh position={[0,1.25,0]}><icosahedronGeometry args={[.85,1]}/><meshStandardMaterial color="#367d59"/></mesh></group>)}</>:<><mesh position={[0,h/2,0]} castShadow receiveShadow><boxGeometry args={[w,h,depth]}/><meshStandardMaterial color={base[i]} roughness={.68}/></mesh>{Array.from({length:Math.max(2,Math.floor(h/2.6))},(_,floor)=><group key={floor} position={[0,.9+floor*2.55,0]}><mesh position={[0,0,depth/2+.01]}><planeGeometry args={[w*.7,.85]}/><meshBasicMaterial color="#9edbe2" transparent opacity={.72}/></mesh></group>)}<mesh position={[0,h+.14,0]}><boxGeometry args={[w+.18,.2,depth+.18]}/><meshStandardMaterial color="#536873"/></mesh></>}
          </group>;
        })}
        <Html position={[d.x,22,d.z]} center distanceFactor={48} style={{pointerEvents:"none"}}><div className="scene-label">{d.name.toUpperCase()} · ZONED DISTRICT</div></Html>
      </group>;
    })}
    <Html position={[0,4,0]} center distanceFactor={62}><div className="scene-label">NEUROGRID METROPOLITAN ROAD SYSTEM · 5-LEVEL HIERARCHY</div></Html>
  </group>;
}

type CityRoadGraph = { nodes: Map<string,[number,number]>; edges: Map<string,string[]> };
function buildCityRoadGraph(districts:District[]):CityRoadGraph {
  const nodes=new Map<string,[number,number]>(),edges=new Map<string,string[]>();
  const add=(id:string,p:[number,number])=>{nodes.set(id,p);if(!edges.has(id))edges.set(id,[]);};
  const link=(a:string,b:string)=>{if(!nodes.has(a)||!nodes.has(b))return;edges.get(a)!.push(b);edges.get(b)!.push(a);};
  const radius=100,count=32,ring=(i:number):[number,number]=>[Math.cos(i/count*Math.PI*2)*radius,Math.sin(i/count*Math.PI*2)*radius];
  for(let i=0;i<count;i++){add("ring:"+i,ring(i));link("ring:"+i,"ring:"+((i+1)%count));}
  add("ENTRY",[ring(0)[0]*1.42,ring(0)[1]*1.42]);add("EXIT",[ring(16)[0]*1.42,ring(16)[1]*1.42]);
  link("ENTRY","ring:0");link("EXIT","ring:16");
  districts.forEach(d=>{
    const angle=Math.atan2(d.z,d.x),target=((Math.round(angle/(Math.PI*2)*count)%count)+count)%count;
    const anchor=ring(target),elbow=[d.x,anchor[1]] as [number,number],center="district:"+d.id,elbowId="elbow:"+d.id;
    add(center,[d.x,d.z]);add(elbowId,elbow);link("ring:"+target,elbowId);link(elbowId,center);
    const offsets=[-14,0,14];
    offsets.forEach((ox,ix)=>offsets.forEach((oz,iz)=>{
      const id=ix===1&&iz===1?center:"local:"+d.id+":"+ix+":"+iz;
      add(id,[d.x+ox,d.z+oz]);
    }));
    offsets.forEach((_,ix)=>offsets.forEach((__,iz)=>{
      const id=ix===1&&iz===1?center:"local:"+d.id+":"+ix+":"+iz;
      if(ix<2){const next=ix+1===1&&iz===1?center:"local:"+d.id+":"+(ix+1)+":"+iz;link(id,next);}
      if(iz<2){const next=ix===1&&iz+1===1?center:"local:"+d.id+":"+ix+":"+(iz+1);link(id,next);}
    }));
  });
  return {nodes,edges};
}
function shortestCityRoadPath(graph:CityRoadGraph,start:string,end:string):[number,number][] {
  if(!graph.nodes.has(start)||!graph.nodes.has(end))return [];
  const distances=new Map<string,number>([[start,0]]),previous=new Map<string,string>(),open=new Set(graph.nodes.keys()),visited=new Set<string>();
  while(open.size){
    let current:string|undefined,best=Infinity;
    open.forEach(id=>{const value=distances.get(id)??Infinity;if(value<best){best=value;current=id;}});
    if(!current||best===Infinity)break;
    const currentId=current;
    open.delete(currentId);if(currentId===end)break;visited.add(currentId);
    const here=graph.nodes.get(currentId)!;
    (graph.edges.get(currentId)||[]).forEach(next=>{
      if(visited.has(next))return;
      const there=graph.nodes.get(next)!,cost=Math.hypot(there[0]-here[0],there[1]-here[1]),candidate=best+cost;
      if(candidate<(distances.get(next)??Infinity)){distances.set(next,candidate);previous.set(next,currentId);}
    });
  }
  if(!distances.has(end))return [];
  const ids=[end];let cursor=end;
  while(cursor!==start){const parent=previous.get(cursor);if(!parent)return [];ids.unshift(parent);cursor=parent;}
  return ids.map(id=>graph.nodes.get(id)!);
}
function districtLocalLoop(graph:CityRoadGraph,district:District):[number,number][] {
  const ids=["district:"+district.id,"local:"+district.id+":2:1","local:"+district.id+":2:2","local:"+district.id+":1:2","district:"+district.id];
  return ids.map(id=>graph.nodes.get(id)!).filter(Boolean);
}

function MetropolitanTraffic({districts,density}:{districts:District[];density:number}) {
  const graph=useMemo(()=>buildCityRoadGraph(districts),[districts]);
  const routes=useMemo(()=>districts.map(d=>{
    const inbound=shortestCityRoadPath(graph,"ENTRY","district:"+d.id);
    const local=districtLocalLoop(graph,d).slice(1);
    const outbound=shortestCityRoadPath(graph,"district:"+d.id,"EXIT").slice(1);
    const points=[...inbound,...local,...outbound].filter((p,i,all)=>i===0||Math.hypot(p[0]-all[i-1][0],p[1]-all[i-1][1])>.1);
    const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
    const angle=Math.atan2(d.z,d.x),target=((Math.round(angle/(Math.PI*2)*32)%32)+32)%32,anchor:[number,number]=[Math.cos(target/32*Math.PI*2)*100,Math.sin(target/32*Math.PI*2)*100];
    const stopPoints:number[]=[];let travelled=0;
    points.forEach((p,i)=>{if(i>0)travelled+=lengths[i-1];if(Math.hypot(p[0]-anchor[0],p[1]-anchor[1])<.05)stopPoints.push(Math.max(0,travelled-3));});
    return {district:d,anchor,points,lengths,total:lengths.reduce((sum,value)=>sum+value,0),stopPoints,valid:points.length>4&&lengths.every(length=>length>.1)};
  }),[districts,graph]);
  const cars=useRef<(THREE.Group|null)[]>([]);
  const signals=useRef<(THREE.MeshBasicMaterial|null)[]>([]);
  useFrame((state,delta)=>{
    routes.forEach((route,index)=>{
      const green=(state.clock.elapsedTime+index*2.1)%16<10;
      const signal=signals.current[index];if(signal)signal.color.set(green?"#35d49b":"#f0444b");
      [0,1].forEach(lane=>{
        const car=cars.current[index*2+lane];if(!car)return;
        const prior=(car.userData.distance as number|undefined)??lane*2.4;
        const advance=5.2*(1-density*.42)*Math.min(delta,.05);
        const crossing=route.stopPoints.find(stop=>prior<=stop&&prior+advance>=stop);
        let next=green?prior+advance:crossing!==undefined?crossing:route.stopPoints.some(stop=>Math.abs(prior-stop)<.25)?prior:prior+advance;
        if(next>=route.total)next=0;
        car.userData.distance=next;
        let remaining=next,segment=0;
        while(segment<route.lengths.length-1&&remaining>route.lengths[segment]){remaining-=route.lengths[segment];segment++;}
        const a=route.points[segment],b=route.points[segment+1]||a,length=route.lengths[segment]||1,t=Math.min(1,remaining/length);
        const dx=b[0]-a[0],dz=b[1]-a[1],x=a[0]+dx*t,z=a[1]+dz*t,normal=Math.hypot(dx,dz)||1,laneOffset=lane===0?.62:-.62;
        car.position.set(x-(dz/normal)*laneOffset,.23,z+(dx/normal)*laneOffset);car.rotation.y=-Math.atan2(dz,dx);
      });
    });
  });
  return <group>
    {routes.map((route,index)=><group key={route.district.id}>
      <group position={[route.anchor[0],.08,route.anchor[1]]}>
        <mesh position={[0,1.2,0]}><cylinderGeometry args={[.06,.075,2.4,8]}/><meshStandardMaterial color="#354b55"/></mesh>
        <mesh position={[.18,2.18,.02]}><boxGeometry args={[.42,.72,.28]}/><meshStandardMaterial color="#202f38"/></mesh>
        <mesh position={[.18,2.18,.171]}><circleGeometry args={[.105,12]}/><meshBasicMaterial ref={el=>{signals.current[index]=el;}} color="#35d49b"/></mesh>
      </group>
      {[0,1].map(lane=><group key={lane} ref={el=>{cars.current[index*2+lane]=el;}}>
        <mesh castShadow><boxGeometry args={[1.05,.34,.54]}/><meshStandardMaterial color={lane===0?"#27bdd4":"#e3ad5d"} metalness={.28} roughness={.34}/></mesh>
        <mesh position={[.06,.2,0]}><boxGeometry args={[.48,.18,.43]}/><meshPhysicalMaterial color="#a8d9e2" roughness={.2}/></mesh>
      </group>)}
    </group>)}
    <Html position={[0,5,0]} center distanceFactor={70}><div className="scene-label">SHARED ROAD GRAPH · ENTRY → 10 DISTRICTS → EXIT · {routes.filter(r=>r.valid).length}/{districts.length} ROUTES VALID</div></Html>
  </group>;
}
function CityBusFleet({districts,density}:{districts:District[];density:number}) {
  const graph=useMemo(()=>buildCityRoadGraph(districts),[districts]);
  const routes=useMemo(()=>districts.map(d=>{
    const points=districtLocalLoop(graph,d),lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
    return {points,lengths,total:lengths.reduce((sum,value)=>sum+value,0)};
  }),[districts,graph]);
  const buses=useRef<(THREE.Group|null)[]>([]);
  useFrame(({clock})=>routes.forEach((route,i)=>{
    const bus=buses.current[i];if(!bus||!route.total)return;
    let remaining=(clock.elapsedTime*(2.5+1.8*(1-density*.45))+i*13)%route.total,segment=0;
    while(segment<route.lengths.length-1&&remaining>route.lengths[segment]){remaining-=route.lengths[segment];segment++;}
    const a=route.points[segment],b=route.points[segment+1],length=route.lengths[segment]||1,t=remaining/length,dx=b[0]-a[0],dz=b[1]-a[1];
    bus.position.set(a[0]+dx*t,.78,a[1]+dz*t);bus.rotation.y=-Math.atan2(dz,dx);
  }));
  return <group>{districts.map((d,i)=><group key={d.id} ref={el=>{buses.current[i]=el;}}>
    <mesh castShadow><boxGeometry args={[2.5,.78,1.05]}/><meshStandardMaterial color={i%2?"#e3b44f":"#249ab7"} metalness={.18} roughness={.4}/></mesh>
    <mesh position={[.1,.18,.54]}><boxGeometry args={[1.7,.38,.025]}/><meshPhysicalMaterial color="#b7dfe5" roughness={.2}/></mesh>
    <mesh position={[-.85,.18,.54]}><boxGeometry args={[.35,.38,.025]}/><meshPhysicalMaterial color="#b7dfe5" roughness={.2}/></mesh>
    <mesh position={[0,.43,0]}><boxGeometry args={[2.2,.05,.9]}/><meshStandardMaterial color="#f0d28b"/></mesh>
  </group>)}</group>;
}
function CityJunctionSignals({districts}:{districts:District[]}) {
  const lamps=useRef<(THREE.MeshBasicMaterial|null)[]>([]);
  useFrame(({clock})=>districts.forEach((_,i)=>{const lamp=lamps.current[i];if(lamp)lamp.color.set((clock.elapsedTime+i*1.7)%12<7?"#35d49b":"#f0444b");}));
  return <group>{districts.map((d,i)=><group key={d.id} position={[d.x+2.4,.08,d.z+2.4]}>
    <mesh position={[0,1.35,0]}><cylinderGeometry args={[.055,.07,2.7,8]}/><meshStandardMaterial color="#344a52"/></mesh>
    <mesh position={[0,2.48,0]}><boxGeometry args={[.28,.58,.22]}/><meshStandardMaterial color="#182b32"/></mesh>
    <mesh position={[0,2.48,.116]}><circleGeometry args={[.075,10]}/><meshBasicMaterial ref={el=>{lamps.current[i]=el;}} color="#35d49b"/></mesh>
  </group>)}</group>;
}

function CitywideMetroTransit({districts}:{districts:District[]}) {
  const lines=useMemo(()=>[
    {id:"BLUE",color:"#39bde0",a:[0,-112] as [number,number],b:[0,112] as [number,number]},
    {id:"GOLD",color:"#e8b85c",a:[-112,0] as [number,number],b:[112,0] as [number,number]},
    {id:"GREEN",color:"#62c58b",a:[-78,-78] as [number,number],b:[78,78] as [number,number]},
    {id:"PURPLE",color:"#a78be5",a:[-78,78] as [number,number],b:[78,-78] as [number,number]}
  ],[]);
  const trains=useRef<(THREE.Group|null)[]>([]);
  useFrame(({clock})=>lines.forEach((line,i)=>{
    const train=trains.current[i];if(!train)return;
    const length=Math.hypot(line.b[0]-line.a[0],line.b[1]-line.a[1]),t=((clock.elapsedTime*5.2+i*31)%(length+18))/(length+18);
    const progress=Math.min(1,t),x=line.a[0]+(line.b[0]-line.a[0])*progress,z=line.a[1]+(line.b[1]-line.a[1])*progress;
    train.position.set(x,3.35,z);train.rotation.y=-Math.atan2(line.b[1]-line.a[1],line.b[0]-line.a[0]);
  }));
  const stationPositions=useMemo(()=>districts.map(d=>{
    const x=d.x+(d.x>=0?-24:24),z=d.z;
    let nearest:{x:number;z:number;distance:number}={x:0,z:0,distance:Infinity};
    lines.forEach(line=>{
      const vx=line.b[0]-line.a[0],vz=line.b[1]-line.a[1],den=vx*vx+vz*vz;
      const t=Math.max(0,Math.min(1,((x-line.a[0])*vx+(z-line.a[1])*vz)/den));
      const px=line.a[0]+vx*t,pz=line.a[1]+vz*t,dist=Math.hypot(px-x,pz-z);
      if(dist<nearest.distance)nearest={x:px,z:pz,distance:dist};
    });
    return {district:d,x,z,connect:[nearest.x,nearest.z] as [number,number]};
  }),[districts,lines]);
  return <group>
    {lines.map((line,i)=>{
      const dx=line.b[0]-line.a[0],dz=line.b[1]-line.a[1],length=Math.hypot(dx,dz),angle=-Math.atan2(dz,dx),mx=(line.a[0]+line.b[0])/2,mz=(line.a[1]+line.b[1])/2;
      return <group key={line.id}>
        <group position={[mx,2.35,mz]} rotation={[0,angle,0]}>
          <mesh><boxGeometry args={[length,.34,3.5]}/><meshStandardMaterial color="#536873" metalness={.35} roughness={.55}/></mesh>
          {[-.78,.78].map(z=><mesh key={z} position={[0,.22,z]}><boxGeometry args={[length,.09,.12]}/><meshStandardMaterial color="#c1cbd0" metalness={.7} roughness={.25}/></mesh>)}
          {Array.from({length:Math.floor(length/3)},(_,k)=><mesh key={k} position={[-length/2+1.5+k*3,.2,0]}><boxGeometry args={[.18,.1,2.3]}/><meshStandardMaterial color="#9aadb2"/></mesh>)}
        </group>
        {Array.from({length:Math.floor(length/18)},(_,k)=>{
          const t=(k+.5)/Math.floor(length/18),x=line.a[0]+(line.b[0]-line.a[0])*t,z=line.a[1]+(line.b[1]-line.a[1])*t;
          return <mesh key={k} position={[x,1.05,z]}><cylinderGeometry args={[.22,.3,2.1,8]}/><meshStandardMaterial color="#6d858e"/></mesh>;
        })}
        <group ref={el=>{trains.current[i]=el;}}>
          {[0,1,2].map(k=><group key={k} position={[-k*2.6,0,0]}>
            <mesh castShadow><boxGeometry args={[2.45,.78,1.48]}/><meshStandardMaterial color="#e8eceb" metalness={.18} roughness={.32}/></mesh>
            <mesh position={[0,.08,.76]}><boxGeometry args={[1.92,.38,.025]}/><meshPhysicalMaterial color={line.color} emissive={line.color} emissiveIntensity={.12} roughness={.2}/></mesh>
            <mesh position={[0,.43,0]}><boxGeometry args={[2.32,.06,1.4]}/><meshStandardMaterial color="#d5b36c"/></mesh>
          </group>)}
        </group>
      </group>;
    })}
    {stationPositions.map(({district:d,x,z,connect})=>{
      const dx=connect[0]-x,dz=connect[1]-z,length=Math.hypot(dx,dz),angle=-Math.atan2(dz,dx);
      return <group key={d.id}>
        <group position={[(x+connect[0])/2,2.35,(z+connect[1])/2]} rotation={[0,angle,0]}>
          <mesh><boxGeometry args={[length,.22,2.2]}/><meshStandardMaterial color="#657b83"/></mesh>
          {[-.62,.62].map(offset=><mesh key={offset} position={[0,.17,offset]}><boxGeometry args={[length,.08,.1]}/><meshStandardMaterial color="#c1cbd0" metalness={.7}/></mesh>)}
        </group>
        <group position={[x,2.75,z]}>
      <mesh position={[0,.12,0]}><boxGeometry args={[9,.24,4.8]}/><meshStandardMaterial color="#425b68" metalness={.28}/></mesh>
      <mesh position={[0,.75,0]}><boxGeometry args={[7.8,1.05,3.8]}/><meshPhysicalMaterial color="#7db6c0" transparent opacity={.45} roughness={.2}/></mesh>
      <mesh position={[0,1.32,0]}><boxGeometry args={[8,.14,4.2]}/><meshStandardMaterial color="#d5b36c"/></mesh>
      <Html position={[0,1.65,0]} center distanceFactor={24}><div className="scene-label">{d.name.replace(" Quarter","").replace(" District","").toUpperCase()} METRO</div></Html>
        </group>
      </group>;
    })}
    <Html position={[0,6,0]} center distanceFactor={85}><div className="scene-label">NEUROGRID METRO · 4 CITYWIDE LINES · 10 DISTRICT STATIONS · SIMULATED SERVICE</div></Html>
  </group>;
}

function MetropolitanAmenities() {
  const lakes=[{id:"west-lake",x:-72,z:30,rx:12,rz:8,label:"WEST LAKE"},{id:"green-pond",x:22,z:-82,rx:8,rz:6,label:"GREEN DISTRICT LAKE"},{id:"east-pond",x:78,z:34,rx:7,rz:5,label:"EAST RETENTION POND"}];
  return <group>
    {lakes.map(lake=><group key={lake.id} position={[lake.x,.08,lake.z]}>
      <mesh rotation={[-Math.PI/2,0,0]} scale={[lake.rx,1,lake.rz]}><circleGeometry args={[1,48]}/><meshStandardMaterial color="#347f9a" metalness={.18} roughness={.2} transparent opacity={.92}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} scale={[lake.rx+1,1,lake.rz+1]}><ringGeometry args={[.94,1,48]}/><meshStandardMaterial color="#a8b38d" roughness={.9}/></mesh>
      <Html position={[0,1.1,0]} center distanceFactor={38}><div className="scene-label">{lake.label} · WATERBODY</div></Html>
    </group>)}
    <group position={[56,.1,-54]}>
      <mesh position={[0,.12,0]} scale={[1.45,1,.95]}><cylinderGeometry args={[12,12,.25,48]}/><meshStandardMaterial color="#6b777b"/></mesh>
      <mesh position={[0,.28,0]} scale={[1.35,1,.82]}><cylinderGeometry args={[10.8,10.8,.12,48]}/><meshStandardMaterial color="#b9b6a2"/></mesh>
      <mesh position={[0,.38,0]} scale={[1.2,1,.68]}><cylinderGeometry args={[9.8,9.8,.12,48]}/><meshStandardMaterial color="#347d55"/></mesh>
      <mesh position={[0,.48,0]}><boxGeometry args={[14,.12,7]}/><meshStandardMaterial color="#7fb18b"/></mesh>
      <mesh position={[0,.9,0]}><boxGeometry args={[1.4,.8,1.1]}/><meshStandardMaterial color="#e2e8e3"/></mesh>
      <Html position={[0,2,0]} center distanceFactor={38}><div className="scene-label">NEUROGRID METROPOLITAN STADIUM</div></Html>
    </group>
  </group>;
}
function SmartSceneLabel({position,children,forceVisible=false,maxDistance=18}:{position:[number,number,number];children:React.ReactNode;forceVisible?:boolean;maxDistance?:number}) {
  const ref=useRef<THREE.Group>(null);
  const {camera}=useThree();
  const world=useMemo(()=>new THREE.Vector3(),[]);
  useFrame(()=>{
    if(!ref.current)return;
    ref.current.getWorldPosition(world);
    ref.current.visible=forceVisible||camera.position.distanceTo(world)<=maxDistance;
  });
  return <group ref={ref} position={position}><Html center distanceFactor={18} style={{pointerEvents:"none"}}><div className="scene-label">{children}</div></Html></group>;
}
function Building({ x, z, h, w, d, seed, selected, label, showLabel, forceLabel, onClick }: { x: number; z: number; h: number; w: number; d: number; seed: number; selected: boolean; label:string; showLabel:boolean; forceLabel:boolean; onClick: () => void }) {
  const style=Math.abs(seed)%6;
  const floors=Math.max(1,Math.floor(h/.62));
  const tones=["#b8a18a","#879da4","#c5b79d","#627f89","#a58d78","#718b85"];
  const tone=selected?"#c49a55":tones[style];
  const roof=["#5a6670","#344d5b","#8a5f4e","#566b68","#6e777e","#987d62"][style];
  const windows=Array.from({length:Math.min(floors,12)},(_,i)=>i);
  const count=Math.max(2,Math.floor(w/.38));
  return <group position={[x,.09,z]} onClick={e=>{e.stopPropagation();onClick();}}>
    <mesh position={[0,h/2,0]} castShadow receiveShadow><boxGeometry args={[w,h,d]}/><meshStandardMaterial color={tone} roughness={style===3?.28:.72} metalness={style===3?.32:.04}/></mesh>
    {windows.map(floor=><group key={floor} position={[0,.34+floor*.62,0]}>
      {Array.from({length:count},(_,i)=><mesh key={i} position={[-w/2+.18+i*(w-.3)/Math.max(1,count-1),0,d/2+.008]}><planeGeometry args={[style===2?.2:.15,style===1?.28:.22]}/><meshBasicMaterial color={style===3?"#6fc5d4":"#a8d6dd"} transparent opacity={.8}/></mesh>)}
      {Array.from({length:Math.max(2,Math.floor(d/.4))},(_,i)=><mesh key={"s"+i} position={[w/2+.008,0,-d/2+.2+i*(d-.3)/Math.max(1,Math.floor(d/.4)-1)]} rotation={[0,Math.PI/2,0]}><planeGeometry args={[.15,.22]}/><meshBasicMaterial color="#a8d6dd" transparent opacity={.78}/></mesh>)}
    </group>)}
    {(style===0||style===4)&&windows.slice(1).map(floor=><group key={"balcony"+floor} position={[0,.28+floor*.62,d/2+.1]}>
      <mesh><boxGeometry args={[w*.82,.055,.28]}/><meshStandardMaterial color="#d1d4ce"/></mesh>
      <mesh position={[0,.12,-.1]}><boxGeometry args={[w*.82,.22,.035]}/><meshStandardMaterial color="#9daeb0" transparent opacity={.72}/></mesh>
    </group>)}
    {style===1&&<><mesh position={[0,.48,d/2+.045]}><boxGeometry args={[w*.82,.55,.08]}/><meshPhysicalMaterial color="#4a8391" roughness={.18}/></mesh><mesh position={[0,.88,d/2+.13]}><boxGeometry args={[w*.9,.12,.34]}/><meshStandardMaterial color="#d6a96d"/></mesh><mesh position={[0,1.18,d/2+.13]}><boxGeometry args={[w*.68,.035,.035]}/><meshBasicMaterial color="#f2e4c5"/></mesh></>}
    {style===2&&<mesh position={[0,h+.18,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[Math.max(w,d)*.78,.62,4]}/><meshStandardMaterial color={roof}/></mesh>}
    {style===5&&<><mesh position={[0,h+.1,0]}><boxGeometry args={[w+.12,.18,d+.12]}/><meshStandardMaterial color={roof}/></mesh><mesh position={[0,h+.32,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[Math.max(w,d)*.74,.55,4]}/><meshStandardMaterial color="#58666c"/></mesh></>}
    {(style===0||style===3||style===4)&&<mesh position={[0,h+.08,0]}><boxGeometry args={[w+.12,.16,d+.12]}/><meshStandardMaterial color={roof}/></mesh>}
    {style===3&&<mesh position={[0,h+.72,0]} castShadow><boxGeometry args={[w*.72,1.2,d*.72]}/><meshStandardMaterial color="#547b89" metalness={.28} roughness={.3}/></mesh>}
    {style===0&&<mesh position={[w*.2,h+.3,-d*.2]}><cylinderGeometry args={[.12,.14,.42,10]}/><meshStandardMaterial color="#d3d8d4"/></mesh>}
    {/* Architectural base, recessed glazed entry and clear street-facing threshold. */}
    <mesh position={[0,.12,0]} receiveShadow><boxGeometry args={[w+.18,.2,d+.18]}/><meshStandardMaterial color={style===3?"#405761":"#879398"} roughness={.82}/></mesh>
    <mesh position={[0,.78,d/2+.014]}><boxGeometry args={[Math.min(1.05,w*.34),1.18,.035]}/><meshPhysicalMaterial color="#397b8b" roughness={.2} metalness={.18}/></mesh>
    <mesh position={[0,1.42,d/2+.045]}><boxGeometry args={[Math.min(1.5,w*.5),.12,.34]}/><meshStandardMaterial color={style===3?"#8ed7e3":"#c4b99e"} metalness={.18}/></mesh>
    {/* Vertical fins vary the facade rhythm between building families. */}
    {(style===1||style===3||style===5)&&[-1,1].map(side=><mesh key={"fin"+side} position={[side*(w/2-.09),h*.52,d/2+.035]}><boxGeometry args={[.12,h*.94,.12]}/><meshStandardMaterial color={style===3?"#4d7180":"#d0d4ce"} metalness={.22} roughness={.38}/></mesh>)}
    {/* Rooftop plant room and HVAC units give the roof an operational profile. */}
    <mesh position={[w*.23,h+.28,-d*.2]} castShadow><boxGeometry args={[Math.max(.48,w*.3),.48,Math.max(.42,d*.28)]}/><meshStandardMaterial color="#647781" roughness={.8}/></mesh>
    {[-1,1].map(side=><group key={"hvac"+side} position={[side*w*.23,h+.56,-d*.2]}><mesh><boxGeometry args={[.24,.12,.24]}/><meshStandardMaterial color="#b5c2c3" metalness={.35}/></mesh><mesh position={[0,.075,0]}><cylinderGeometry args={[.065,.065,.025,10]}/><meshStandardMaterial color="#263c46"/></mesh></group>)}
    {style===4&&[-1,1].map(side=><mesh key={"solar"+side} position={[side*w*.22,h+.19,d*.16]} rotation={[-.12,0,0]}><boxGeometry args={[w*.28,.035,d*.34]}/><meshStandardMaterial color="#235b75" metalness={.52} roughness={.26}/></mesh>)}
    {selected&&<mesh position={[0,h+.13,0]}><torusGeometry args={[Math.max(w,d)*.72,.025,8,32]}/><meshBasicMaterial color="#ffd27a"/></mesh>}
    {showLabel&&<SmartSceneLabel position={[0,h+.85,0]} forceVisible={forceLabel} maxDistance={18}>{label.toUpperCase()}</SmartSceneLabel>}
  </group>;
}

type BIMAsset = { id: string; name: string; category: string; x: number; z: number; w: number; d: number; h: number };
const BIM_ASSETS: BIMAsset[] = (() => {
  const items: BIMAsset[] = [];
  const zones=[
    {id:"central",name:"CBD",x:0,z:0,category:"Commercial"},
    {id:"north",name:"North Residential",x:0,z:-52,category:"Residential"},
    {id:"east",name:"East Technology",x:52,z:0,category:"Commercial"},
    {id:"west",name:"West Residential",x:-52,z:0,category:"Residential"},
    {id:"south",name:"South Commercial",x:0,z:52,category:"Commercial"},
    {id:"civic",name:"Civic Government",x:-38,z:-38,category:"Public"},
    {id:"health",name:"Healthcare Campus",x:44,z:38,category:"Healthcare"},
    {id:"education",name:"Education Campus",x:-44,z:42,category:"Education"},
    {id:"industrial",name:"Industrial Logistics",x:68,z:-34,category:"Industrial"},
    {id:"green",name:"Green Recreation",x:38,z:-68,category:"Recreation"}
  ];
  zones.forEach((zone,zoneIndex)=>{
    if(zone.id==="industrial"||zone.id==="green") return; // Dedicated industrial and recreation parcels are modelled separately.
    [[-8,-8],[8,-8],[-8,8],[8,8]].forEach(([ox,oz],i)=>{
      if(zone.id==="health"&&i===0)return; // Reserved for the community hospital.
      const industrial=zone.id==="industrial";
      const green=zone.id==="green";
      const h=industrial?5.5+(i%2)*1.5:green?4.5+(i%2):zone.id==="central"||zone.id==="east"?16+(i%3)*5:7.5+(i%3)*2.5;
      items.push({id:`zone-${zone.id}-${i}`,name:`${zone.name} Block ${i+1}`,category:zone.category,x:zone.x+ox,z:zone.z+oz,w:industrial?6:green?5:4.2+(i%2)*.5,d:industrial?5.5:green?4.8:4.2,h});
    });
  });
  [-12,-8,-4,4,8,12].forEach((x,i)=>items.push({id:`shop-${i}`,name:`South Commercial Retail ${i+1}`,category:"Commercial",x,z:62,w:2.2,d:1.7,h:4.2}));
  zones.filter(zone=>zone.id==="north"||zone.id==="west").forEach(zone=>{
    [[-19,-19],[19,-19],[-19,19],[19,19]].forEach(([ox,oz],i)=>items.push({id:"home-"+zone.id+"-"+i,name:zone.name+" Family Home "+(i+1),category:"Residential",x:zone.x+ox,z:zone.z+oz,w:3.1,d:3.4,h:3.2+(i%2)*.5}));
  });
  zones.filter(zone=>zone.id==="central"||zone.id==="east"||zone.id==="south").forEach(zone=>{
    [[-19,-19],[19,-19],[-19,19],[19,19]].forEach(([ox,oz],i)=>items.push({id:"retail-"+zone.id+"-"+i,name:zone.name+" Neighbourhood Shop "+(i+1),category:"Commercial",x:zone.x+ox,z:zone.z+oz,w:3.5,d:3.1,h:4.2+(i%2)}));
  });
  items.push(
    {id:"hospital",name:"Healthcare Research & Diagnostics Centre",category:"Healthcare",x:36,z:30,w:7,d:6,h:10},
    {id:"school",name:"NEUROGRID University & Research Campus",category:"Education",x:-44,z:42,w:8,d:7,h:9},
    {id:"mosque",name:"Community Mosque",category:"Religious",x:-52,z:0,w:4,d:4,h:7},
    {id:"community",name:"Civic Government Centre",category:"Public",x:-38,z:-38,w:5,d:4.5,h:8},
    {id:"bus",name:"Central Transit Interchange",category:"Transport",x:0,z:18,w:5,d:2.5,h:3.2},
    {id:"water",name:"Industrial Utility & Water Plant",category:"Utilities",x:68,z:-48,w:4,d:4,h:6},
    {id:"fire",name:"Healthcare Emergency Station",category:"Emergency",x:34,z:38,w:5,d:4,h:5.5},
    {id:"ops",name:"Metropolitan Operations Hub",category:"Operations",x:0,z:-18,w:4.5,d:4,h:7},
    {id:"monument-arch",name:"Central Memorial Arch",category:"Monument",x:-5,z:5,w:5.4,d:5.1,h:4.2},
    {id:"monument-dome",name:"Civic Heritage Pavilion",category:"Monument",x:5,z:5,w:5.4,d:5.1,h:4.2},
    {id:"monument-clock",name:"Central Clock Tower",category:"Monument",x:-5,z:-5,w:5.4,d:5.1,h:4.2},
    {id:"monument-plaza",name:"Grand Fountain Plaza",category:"Monument",x:5,z:-5,w:5.4,d:5.1,h:4.2}
  );
  return items;
})();
function CivicMonument({ asset, selected, showLabel, forceLabel, onClick }: { asset: BIMAsset & { seed: number; district: District }; selected: boolean; showLabel: boolean; forceLabel:boolean; onClick: () => void }) {
 const style=asset.seed%3, stone=style===0?"#d7c39b":style===1?"#b8c9c7":"#c6a77d";
 return <group position={[asset.x,.1,asset.z]} onClick={e=>{e.stopPropagation();onClick();}}>
  <mesh position={[0,.12,0]}><boxGeometry args={[5.4,.22,5.1]}/><meshStandardMaterial color="#647d7d"/></mesh>
  <mesh position={[0,.27,0]}><boxGeometry args={[4.8,.12,4.5]}/><meshStandardMaterial color="#d5c9aa"/></mesh>
  {style===0?<group>
   <mesh position={[0,1.35,0]} castShadow><boxGeometry args={[2.35,2.1,1.15]}/><meshStandardMaterial color={stone}/></mesh>
   {[-1,1].map(x=><group key={x} position={[x*1.55,0,0]}><mesh position={[0,1.15,0]}><cylinderGeometry args={[.22,.3,2.1,12]}/><meshStandardMaterial color={stone}/></mesh><mesh position={[0,2.28,0]}><boxGeometry args={[.55,.16,.55]}/><meshStandardMaterial color="#a88b5d"/></mesh></group>)}
   <mesh position={[0,2.65,0]}><boxGeometry args={[3.9,.28,1.8]}/><meshStandardMaterial color="#9c7952"/></mesh><mesh position={[0,3.15,0]}><coneGeometry args={[.85,.8,4]}/><meshStandardMaterial color="#b78d55"/></mesh>
  </group>:style===1?<group>
   <mesh position={[0,1.35,0]}><cylinderGeometry args={[.95,1.15,2.1,12]}/><meshStandardMaterial color={stone}/></mesh>
   <mesh position={[0,2.55,0]}><sphereGeometry args={[.98,24,14,0,Math.PI*2,0,Math.PI/2]}/><meshStandardMaterial color="#4f8d91" metalness={.18}/></mesh>
   <mesh position={[0,3.55,0]}><cylinderGeometry args={[.07,.1,.45,10]}/><meshStandardMaterial color="#d8b66e"/></mesh>
  </group>:<group>
   <mesh position={[0,1.1,0]}><boxGeometry args={[2.8,1.7,1.15]}/><meshStandardMaterial color={stone}/></mesh>
   {[-1,1].map(x=><group key={x} position={[x*1.25,0,0]}><mesh position={[0,1.55,0]}><boxGeometry args={[.3,2.6,.3]}/><meshStandardMaterial color={stone}/></mesh><mesh position={[0,2.9,0]}><coneGeometry args={[.34,.65,4]}/><meshStandardMaterial color="#9c7952"/></mesh></group>)}
   <mesh position={[0,2.45,0]}><boxGeometry args={[3.1,.22,1.35]}/><meshStandardMaterial color="#9c7952"/></mesh>
  </group>}
  {selected&&<mesh position={[0,.03,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[2.75,2.9,48]}/><meshBasicMaterial color="#ffd27a"/></mesh>}
  {showLabel && <SmartSceneLabel position={[0,4.25,0]} forceVisible={forceLabel}>{asset.name.toUpperCase()}</SmartSceneLabel>}
 </group>;
}
function MosqueCampus({ asset, showLabel, forceLabel, onClick }: { asset: BIMAsset; showLabel: boolean; forceLabel:boolean; onClick: () => void }) {
  return <group position={[asset.x,.1,asset.z]} onClick={e=>{e.stopPropagation();onClick();}}>
    <mesh position={[0,.08,0]}><boxGeometry args={[7.2,.16,7.2]}/><meshStandardMaterial color="#b7b4a5"/></mesh>
    <mesh position={[0,.18,0]}><boxGeometry args={[5.8,.12,5.8]}/><meshStandardMaterial color="#d8d1bd"/></mesh>
    <mesh position={[0,1.45,0]} castShadow><boxGeometry args={[4.1,2.5,3.8]}/><meshStandardMaterial color="#e4dfcf" roughness={0.72}/></mesh>
    <mesh position={[0,2.8,0]}><sphereGeometry args={[1.55,28,16,0,Math.PI*2,0,Math.PI/2]}/><meshStandardMaterial color="#398b91" metalness={0.18} roughness={0.3}/></mesh>
    <mesh position={[0,4.15,0]}><cylinderGeometry args={[.055,.075,.42,10]}/><meshStandardMaterial color="#d7b66e" metalness={.55}/></mesh>
    {[-1,1].flatMap(x=>[-1,1].map(z=><group key={x+":"+z} position={[x*2.65,0,z*2.65]}>
      <mesh position={[0,2.05,0]} castShadow><cylinderGeometry args={[.18,.25,3.9,12]}/><meshStandardMaterial color="#ded8c7"/></mesh>
      <mesh position={[0,4.1,0]}><coneGeometry args={[.3,.65,12]}/><meshStandardMaterial color="#3d858b"/></mesh>
      <mesh position={[0,4.55,0]}><sphereGeometry args={[.1,10,8]}/><meshStandardMaterial color="#d8b86d" metalness={.6}/></mesh>
    </group>))}
    <mesh position={[0,1.15,1.94]}><boxGeometry args={[1.05,1.7,.12]}/><meshStandardMaterial color="#34767e"/></mesh>
    {[-2.7,2.7].map(x=><mesh key={x} position={[x,.22,0]}><boxGeometry args={[.1,.3,6.7]}/><meshStandardMaterial color="#8d9c91"/></mesh>)}
    <mesh position={[0,.22,-3.35]}><boxGeometry args={[6.7,.3,.1]}/><meshStandardMaterial color="#8d9c91"/></mesh>
    {showLabel && <SmartSceneLabel position={[0,5.05,0]} forceVisible={forceLabel}>{"COMMUNITY MOSQUE · DEDICATED PLOT"}</SmartSceneLabel>}
  </group>;
}

function BIMPortfolio({ districts, selectedId, onSelect, onInspect, showAllLabels, selectedAssetId }: { districts: District[]; selectedId: string; onSelect: (id: string) => void; onInspect: (asset: BIMAsset) => void; showAllLabels: boolean; selectedAssetId: string }) {
  const models = useMemo(() => BIM_ASSETS.map((asset,index) => {
    const district = districts.reduce((best,d) => Math.hypot(d.x-asset.x,d.z-asset.z)<Math.hypot(best.x-asset.x,best.z-asset.z)?d:best,districts[0]);
    return {...asset, seed: index+401, district};
  }), [districts]);
  return <group>{models.map(asset => asset.category === "Religious" ? <MosqueCampus key={asset.id} asset={asset} showLabel={showAllLabels || selectedAssetId===asset.id} forceLabel={selectedAssetId===asset.id} onClick={() => {onSelect(asset.district.id);onInspect(asset);}} /> : asset.category === "Monument" ? <CivicMonument key={asset.id} asset={asset} selected={selectedAssetId===asset.id || (!selectedAssetId && selectedId===asset.district.id)} showLabel={showAllLabels || selectedAssetId===asset.id} forceLabel={selectedAssetId===asset.id} onClick={() => {onSelect(asset.district.id);onInspect(asset);}} /> : <Building key={asset.id} x={asset.x} z={asset.z} h={asset.h} w={asset.w*1.08} d={asset.d*1.08} seed={asset.seed} label={asset.name} showLabel={showAllLabels || selectedAssetId===asset.id} forceLabel={selectedAssetId===asset.id} selected={selectedAssetId===asset.id || (!selectedAssetId && selectedId===asset.district.id)} onClick={() => {onSelect(asset.district.id);onInspect(asset);}} />)}{models.filter(asset=>asset.category!=="Monument").map(asset => <mesh key={asset.id+"-bim-footprint"} position={[asset.x,.012,asset.z]}><boxGeometry args={[asset.w*1.2,.025,asset.d*1.2]}/><meshBasicMaterial color="#48c6d7" transparent opacity={.18}/></mesh>)}</group>;
}

type EmergencyMode = "off" | "fire" | "flood" | "evacuation" | "crowd" | "road";

type GridPoint = [number, number];

function findSafeRoute(mode: EmergencyMode, predictedTraffic: number): GridPoint[] {
  const nodes = [-20, -10, 0, 10, 20];
  const key = (p: GridPoint) => `${p[0]},${p[1]}`;
  const start: GridPoint = [-20, 0];
  const goal: GridPoint = [20, 10];
  const blocked = new Set<string>();
  if (mode === "fire") blocked.add("0,0");
  if (mode === "crowd" || mode === "flood" || mode === "road") {
    blocked.add("10,10");
    if (mode === "crowd") {
      blocked.add("10,0");
      blocked.add("0,10");
    }
  }
  const open: GridPoint[] = [start];
  const cameFrom = new Map<string, string>();
  const pointByKey = new Map<string, GridPoint>([[key(start), start]]);
  const costs = new Map<string, number>([[key(start), 0]]);
  const closed = new Set<string>();
  while (open.length) {
    open.sort((a,b) => (costs.get(key(a)) ?? Infinity) - (costs.get(key(b)) ?? Infinity));
    const current = open.shift()!;
    const currentKey = key(current);
    if (currentKey === key(goal)) {
      const result: GridPoint[] = [goal];
      let cursor = currentKey;
      while (cameFrom.has(cursor)) {
        cursor = cameFrom.get(cursor)!;
        result.unshift(pointByKey.get(cursor)!);
      }
      return result;
    }
    if (closed.has(currentKey)) continue;
    closed.add(currentKey);
    const neighbours: GridPoint[] = [
      [current[0] + 10, current[1]], [current[0] - 10, current[1]],
      [current[0], current[1] + 10], [current[0], current[1] - 10],
    ].filter(([x,z]) => nodes.includes(x) && nodes.includes(z)) as GridPoint[];
    for (const next of neighbours) {
      const nextKey = key(next);
      if (blocked.has(nextKey) || closed.has(nextKey)) continue;
      // Combine the ML traffic forecast with a stable, synthetic per-corridor load profile.
      // The forecast is district-wide demo telemetry, not a live street-level sensor feed.
      const corridorLoad = 0.55 + ((Math.abs(next[0] * 7 + next[1] * 11) % 17) / 25);
      const congestion = 1 + (Math.max(0, Math.min(100, predictedTraffic)) / 100) * corridorLoad * 0.85;
      const candidate = (costs.get(currentKey) ?? Infinity) + 10 * congestion;
      if (candidate < (costs.get(nextKey) ?? Infinity)) {
        costs.set(nextKey, candidate);
        cameFrom.set(nextKey, currentKey);
        pointByKey.set(nextKey, next);
        open.push(next);
      }
    }
  }
  return [start, goal];
}

function getDetourRoad(road: number, route: number, mode: EmergencyMode): number {
  if (mode === "off") return road;
  const vertical = route % 2 === 1;
  // Divert BOTH approaches to the incident intersection, not just one road axis.
  // The paired horizontal/vertical corridors are moved to parallel streets.
  if (mode === "fire") return road === 0 ? 10 : road;
  if (mode === "flood" || mode === "evacuation") return road === 10 ? 0 : road;
  if (mode === "road") {
    if (road === -10) return -20; // damaged north-south approach
    if (road === 10) return 0;    // damaged east-west approach
    return road;
  }
  if (mode === "crowd" && road === 10) return vertical ? 0 : 20;
  return road;
}

function EmergencyRouteLine({ path }: { path: GridPoint[] }) {
  return <group>{path.slice(0,-1).map((p,i) => {
    const q = path[i+1], dx=q[0]-p[0], dz=q[1]-p[1], length=Math.hypot(dx,dz);
    return <mesh key={i} position={[(p[0]+q[0])/2,.29,(p[1]+q[1])/2]} rotation={[0,-Math.atan2(dz,dx),0]}>
      <boxGeometry args={[length,.07,.2]}/>
      <meshBasicMaterial color="#57e6b4" transparent opacity={.95}/>
    </mesh>;
  })}</group>;
}

function EmergencyPlannerPanel({ mode, path, predictedTraffic, forecastStatus }: { mode: EmergencyMode; path: GridPoint[]; predictedTraffic: number | null; forecastStatus: "loading" | "ready" | "unavailable" }) {
  if (mode === "off") return null;
  const distance = path.slice(1).reduce((sum,p,i) => sum + Math.hypot(p[0]-path[i][0],p[1]-path[i][1]),0);
  const eta = Math.max(1, Math.round(distance / 5.2));
  return <div className="city-emergency-planner" style={{position:"absolute",right:14,bottom:54,zIndex:5,width:260,background:"rgba(12,25,34,.94)",border:"1px solid rgba(87,230,180,.55)",borderRadius:10,padding:"12px 14px",color:"#eaf7f7",boxShadow:"0 8px 28px #0005",fontFamily:"Arial,sans-serif"}}>
    <div style={{fontSize:10,letterSpacing:1.1,color:"#72dfba",fontWeight:800}}>NEUROGRID · ROUTE ENGINE</div>
    <div style={{fontSize:14,fontWeight:800,marginTop:6}}>{mode === "crowd" ? "Crowd-safe vehicle diversion" : mode === "evacuation" ? "Emergency evacuation corridor" : "Safest ambulance corridor"}</div>
    <div style={{fontSize:11,color:"#b5c8ce",marginTop:5}}>Weighted Dijkstra routing · forecast-aware corridor costs</div>
    <div style={{display:"flex",justifyContent:"space-between",marginTop:9,fontSize:11}}><span>Predicted traffic</span><b>{forecastStatus === "ready" ? `${predictedTraffic?.toFixed(1)} / 100` : forecastStatus === "loading" ? "Loading model…" : "Forecast unavailable"}</b></div>
    <div style={{display:"flex",justifyContent:"space-between",marginTop:12,fontSize:11}}><span>Route length</span><b>{distance.toFixed(0)} city units</b></div>
    <div style={{display:"flex",justifyContent:"space-between",marginTop:5,fontSize:11}}><span>Estimated travel</span><b>{eta} sec · simulated</b></div>
    {mode === "crowd" && <div style={{display:"flex",justifyContent:"space-between",marginTop:8,fontSize:11}}><span>Simulated crowd</span><b>22 people · high-density zone</b></div>}
    {mode === "crowd" && <div style={{display:"flex",justifyContent:"space-between",marginTop:5,fontSize:11}}><span>Vehicle diversion</span><b>2 corridors rerouted</b></div>}
    <div style={{display:"flex",justifyContent:"space-between",marginTop:8,fontSize:11}}><span>Traffic response</span><b>{mode === "fire" ? "2 approaches diverted" : mode === "flood" ? "Flooded junction bypass" : mode === "road" ? "Damaged roads bypassed" : mode === "crowd" ? "Crowd perimeter bypass" : "Evacuation access managed"}</b></div>
    <div style={{display:"flex",justifyContent:"space-between",marginTop:5,fontSize:11}}><span>Active closure</span><b>{mode === "fire" ? "Central / 0,0" : mode === "road" ? "NW–SE / −10,10" : "SE / 10,10"}</b></div>
    <div style={{marginTop:9,fontSize:10,color:"#70ddb7"}}>Incident-aware vehicle rerouting · {path.length-1} response-route segments · simulation</div>
  </div>;
}


function EmergencyOverlay({ mode }: { mode: EmergencyMode }) {
  const pulse = useRef<THREE.Mesh>(null);
  useFrame(state => {
    if (pulse.current) {
      const scale = 1 + Math.sin(state.clock.elapsedTime * 3.2) * .12;
      pulse.current.scale.setScalar(scale);
    }
  });
  if (mode === "off") return null;
  const incident: [number, number, number] = mode === "fire" ? [0, .2, 0] : mode === "road" ? [-10, .2, 10] : [10, .2, 10];
  const routePoints: [number, number, number][] = mode === "fire"
    ? [[0,.18,0],[5,.18,0],[10,.18,0],[15,.18,0],[20,.18,0],[20,.18,10]]
    : mode === "road" ? [[-10,.18,10],[-10,.18,5],[-10,.18,0],[-5,.18,0],[0,.18,0]]
    : [[10,.18,10],[10,.18,5],[5,.18,0],[0,.18,-5],[-5,.18,-10],[-16,.18,-16]];
  return <group>
    <mesh ref={pulse} position={incident} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[1.05,1.28,48]}/>
      <meshBasicMaterial color={mode === "flood" ? "#39b9e8" : "#ff624f"} transparent opacity={.9}/>
    </mesh>
    <mesh position={incident}>
      <cylinderGeometry args={[.52,.52,.08,32]}/>
      <meshBasicMaterial color={mode === "flood" ? "#238fc0" : "#d94e42"} transparent opacity={.7}/>
    </mesh>
    <Html position={[incident[0],1.45,incident[2]]} center distanceFactor={16}>
      <div style={{background:"#172631",border:"1px solid #ff806c",borderRadius:6,padding:"5px 8px",color:"#fff",font:"700 10px Arial",whiteSpace:"nowrap",letterSpacing:".5px"}}>{mode === "fire" ? "FIRE INCIDENT · SIMULATED" : mode === "flood" ? "WATERLOGGING · SIMULATED" : mode === "crowd" ? "CROWD BUILD-UP · SIMULATED" : mode === "road" ? "ROAD DAMAGE · SIMULATED" : "EVACUATION ACTIVE"}</div>
    </Html>
    {routePoints.slice(0,-1).map((p,i)=>{
      const q=routePoints[i+1], dx=q[0]-p[0], dz=q[2]-p[2], length=Math.hypot(dx,dz);
      return <mesh key={i} position={[(p[0]+q[0])/2,.23,(p[2]+q[2])/2]} rotation={[0,-Math.atan2(dz,dx),0]}>
        <boxGeometry args={[length,.055,.13]}/>
        <meshBasicMaterial color="#51e0b0"/>
      </mesh>;
    })}
    <mesh position={[-16,.2,-16]} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[1.05,1.35,40]}/>
      <meshBasicMaterial color="#51e0b0"/>
    </mesh>
    <Html position={[-16,1.25,-16]} center distanceFactor={17}>
      <div style={{background:"#12352f",border:"1px solid #51e0b0",borderRadius:6,padding:"5px 8px",color:"#caffea",font:"700 10px Arial",whiteSpace:"nowrap"}}>SAFE ASSEMBLY ZONE</div>
    </Html>
  </group>;
}

type TrafficMode = "adaptive" | "east-west" | "north-south";

function signalGreens(x: number, z: number, mode: TrafficMode, elapsed: number, density: number) {
  const corridorBias = (((Math.abs(x * 3 + z * 7) % 9) - 4) * 0.035);
  const eastWestDemand = Math.max(0.2, Math.min(0.8, 0.5 + (density - 0.5) * 0.7 + corridorBias));
  const eastWestGreenSeconds = 6 + eastWestDemand * 3;
  const amberSeconds = 1.5;
  const allRedSeconds = 3.5;
  const cycleSeconds = 2 * (eastWestGreenSeconds + amberSeconds) + allRedSeconds;
  const phase = (elapsed + Math.abs(x) * 0.19 + Math.abs(z) * 0.11) % cycleSeconds;
  const ewAmberStart = eastWestGreenSeconds;
  const nsGreenStart = ewAmberStart + amberSeconds;
  const nsAmberStart = nsGreenStart + eastWestGreenSeconds;
  const allRedStart = nsAmberStart + amberSeconds;
  const forcedEW = mode === "east-west";
  const forcedNS = mode === "north-south";
  return {
    eastWest: forcedEW || (mode === "adaptive" && phase < ewAmberStart),
    northSouth: forcedNS || (mode === "adaptive" && phase >= nsGreenStart && phase < nsAmberStart),
    eastWestAmber: mode === "adaptive" && phase >= ewAmberStart && phase < nsGreenStart,
    northSouthAmber: mode === "adaptive" && phase >= nsAmberStart && phase < allRedStart,
    pedestrianWalk: mode === "adaptive" && phase >= allRedStart,
    pedestrianProgress: mode === "adaptive" && phase >= allRedStart ? (phase - allRedStart) / allRedSeconds : 0,
    eastWestGreenSeconds,
    northSouthGreenSeconds: eastWestGreenSeconds,
  };
}

const vehicleProgress = new Map<number, Map<number, number>>();

function Vehicle({ vehicleId, route, offset, speed, color, mode, density, incidentMode }: { vehicleId: number; route: number; offset: number; speed: number; color: string; mode: TrafficMode; density: number; incidentMode: EmergencyMode }) {
  const ref = useRef<THREE.Group>(null);
  const progress = useRef((((offset % 44) + 44) % 44) - 22);
  useEffect(() => () => { vehicleProgress.get(route)?.delete(vehicleId); }, [route, vehicleId]);
  useFrame((state, delta) => {
    if (!ref.current) return;
    const vertical = route % 2 === 1;
    const baseRoad = [-20, -10, 0, 10, 20][Math.floor(route / 2) % 5];
    const road = getDetourRoad(baseRoad, route, incidentMode);
    const velocity = speed * (1.45 - density * 0.55) * 5.2;
    const current = progress.current;
    const nextJunction = Math.ceil((current + 0.0001) / 10) * 10;
    const hasJunctionAhead = nextJunction > -20 && nextJunction <= 20;
    const stopLine = nextJunction - 1.9;
    const greens = hasJunctionAhead ? signalGreens(vertical ? road : nextJunction, vertical ? nextJunction : road, mode, state.clock.elapsedTime, density) : null;
    const green = vertical ? greens?.northSouth : greens?.eastWest;
    let targetSpeed = velocity;
    // Red means stop before the junction; the signal and vehicle share one phase calculation.
    if (hasJunctionAhead && !green && current <= stopLine + 0.03) {
      const distanceToLine = Math.max(0, stopLine - current);
      targetSpeed = Math.min(targetSpeed, Math.sqrt(Math.max(0, 2 * 5.5 * distanceToLine)));
    }

    // Follow the vehicle ahead on this lane; loop-aware gap prevents rear-end overlap.
    const lane = vehicleProgress.get(route);
    if (lane) {
      let nearestGap = Infinity;
      lane.forEach((otherProgress, otherId) => {
        if (otherId === vehicleId) return;
        const gap = (otherProgress - current + 44) % 44;
        if (gap > 0.001 && gap < nearestGap) nearestGap = gap;
      });
      if (nearestGap < 1.55) targetSpeed = Math.min(targetSpeed, Math.max(0, (nearestGap - 0.82) * 3.2));
    }

    const proposed = current + targetSpeed * Math.min(delta, 0.05);
    let next = proposed;
    if (hasJunctionAhead && !green && current <= stopLine && proposed >= stopLine) next = stopLine;
    progress.current = next > 22 ? -22 + (next - 22) : next;
    if (!vehicleProgress.has(route)) vehicleProgress.set(route, new Map());
    vehicleProgress.get(route)!.set(vehicleId, progress.current);
    const t = progress.current;
    ref.current.position.set(vertical ? road + (route % 4 === 1 ? 0.35 : -0.35) : t, 0.2, vertical ? t : road + (route % 4 === 1 ? -0.35 : 0.35));
    // Local vehicle nose points along +X; rotate toward +Z on northbound lanes.
    ref.current.rotation.y = vertical ? -Math.PI / 2 : 0;
  });
  return <group ref={ref}>
    <mesh castShadow><boxGeometry args={[0.78, 0.25, 0.38]} /><meshStandardMaterial color={color} metalness={0.36} roughness={0.3} /></mesh>
    <mesh position={[-0.04, 0.16, 0]}><boxGeometry args={[0.4, 0.16, 0.31]} /><meshPhysicalMaterial color="#b7dbe2" metalness={0.38} roughness={0.18} /></mesh>
    {[-0.25, 0.25].map((z) => <mesh key={z} position={[0.39, 0.03, z]}><boxGeometry args={[0.025, 0.07, 0.06]} /><meshBasicMaterial color="#fff2c8" /></mesh>)}
    {[-0.27, 0.27].map((z) => <mesh key={"wheel" + z} position={[-0.18, -0.12, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.09, 0.09, 0.055, 10]} /><meshStandardMaterial color="#111820" /></mesh>)}
  </group>;
}

function TrafficSignal({ x, z, mode, density }: { x: number; z: number; mode: TrafficMode; density: number }) {
  const ewRed = useRef<THREE.MeshBasicMaterial>(null), ewAmber = useRef<THREE.MeshBasicMaterial>(null), ewGreen = useRef<THREE.MeshBasicMaterial>(null);
  const nsRed = useRef<THREE.MeshBasicMaterial>(null), nsAmber = useRef<THREE.MeshBasicMaterial>(null), nsGreen = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(state => {
    const phase = signalGreens(x, z, mode, state.clock.elapsedTime, density);
    const set = (ref: React.RefObject<THREE.MeshBasicMaterial>, on: boolean, color: string) => { if (ref.current) { ref.current.color.set(on ? color : "#26323a"); ref.current.opacity = on ? 1 : .32; } };
    set(ewRed, !phase.eastWest && !phase.eastWestAmber, "#f0444b"); set(ewAmber, phase.eastWestAmber, "#ffc34d"); set(ewGreen, phase.eastWest, "#35d49b");
    set(nsRed, !phase.northSouth && !phase.northSouthAmber, "#f0444b"); set(nsAmber, phase.northSouthAmber, "#ffc34d"); set(nsGreen, phase.northSouth, "#35d49b");
  });
  const head = (rotation: number, refs: [React.RefObject<THREE.MeshBasicMaterial>,React.RefObject<THREE.MeshBasicMaterial>,React.RefObject<THREE.MeshBasicMaterial>], key: string) => <group key={key} rotation={[0,rotation,0]}>
    <mesh position={[0,1.55,.12]}><boxGeometry args={[.27,.78,.2]}/><meshStandardMaterial color="#111b22" metalness={.25}/></mesh>
    {[0,1,2].map((i)=><mesh key={i} position={[0,1.8-i*.25,.23]}><circleGeometry args={[.073,16]}/><meshBasicMaterial ref={refs[i]} color="#26323a"/></mesh>)}
  </group>;
  return <group>
    {[[x+1.9,z+1.9,0],[x-1.9,z-1.9,Math.PI],[x+1.9,z-1.9,Math.PI/2],[x-1.9,z+1.9,-Math.PI/2]].map(([px,pz,rot],i)=><group key={i} position={[px,.12,pz]}>
      <mesh position={[0,.78,0]}><cylinderGeometry args={[.055,.07,1.56,8]}/><meshStandardMaterial color="#71828a"/></mesh>
      {head(rot as number,i<2?[ewRed,ewAmber,ewGreen]:[nsRed,nsAmber,nsGreen],"head")}
    </group>)}
  </group>;
}

function TrafficSignals({ mode, emergencyPriority, density }: { mode: TrafficMode; emergencyPriority: boolean; density: number }) {
  const signals = [-20, -10, 0, 10, 20];
  return <group>{signals.flatMap(x => signals.map(z => {
    // Priority follows the ambulance corridor: eastbound on z=0,
    // then northbound on x=20 toward the hospital.
    const onEastboundLeg = z === 0 && x >= 0 && x <= 20;
    const onHospitalApproach = x === 20 && z >= 0 && z <= 10;
    const priorityMode: TrafficMode | null = emergencyPriority
      ? onEastboundLeg ? "east-west" : onHospitalApproach ? "north-south" : null
      : null;
    return <TrafficSignal key={x + ":" + z} x={x} z={z} mode={priorityMode ?? mode} density={density} />;
  }))}</group>;
}

function PedestrianCrossings({ density }: { density: number }) {
  const people = useRef<(THREE.Group|null)[]>([]);
  useFrame(state => {
    const phase = signalGreens(0, 0, "adaptive", state.clock.elapsedTime, density);
    people.current.forEach((person, i) => {
      if (!person) return;
      person.visible = phase.pedestrianWalk;
      if (phase.pedestrianWalk) {
        const direction = i < 4 ? 1 : -1;
        const laneIndex = i % 4;
        const progress = Math.max(0, Math.min(1, phase.pedestrianProgress));
        person.position.set(direction * (-1.55 + progress * 3.1), .14, i < 4 ? 1.82 + (laneIndex-1.5)*.16 : -1.82 + (laneIndex-1.5)*.16);
        person.rotation.y = direction > 0 ? Math.PI/2 : -Math.PI/2;
      }
    });
  });
  return <group>{Array.from({length:8},(_,i)=><group key={i} ref={el=>{people.current[i]=el;}} visible={false}>
    <mesh position={[0,.38,0]} castShadow><capsuleGeometry args={[.105,.34,4,8]}/><meshStandardMaterial color={["#d7a16d","#4e8394","#c7c9c2","#a85c4e"][i%4]}/></mesh>
    <mesh position={[0,.73,0]}><sphereGeometry args={[.105,12,10]}/><meshStandardMaterial color="#bd896a"/></mesh>
  </group>)}</group>;
}

function EmergencyAmbulance({ active, path }: { active: boolean; path: GridPoint[] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(state => {
    if (!ref.current || !active || path.length < 2) return;
    const lengths = path.slice(1).map((p,i) => Math.hypot(p[0]-path[i][0],p[1]-path[i][1]));
    const total = lengths.reduce((a,b)=>a+b,0);
    let distance = (state.clock.elapsedTime * 7.5) % total;
    let segment = 0;
    while (segment < lengths.length - 1 && distance > lengths[segment]) { distance -= lengths[segment]; segment++; }
    const a = path[segment], b = path[segment+1], ratio = distance / lengths[segment];
    const x = a[0] + (b[0]-a[0])*ratio, z = a[1] + (b[1]-a[1])*ratio;
    ref.current.position.set(x, .22, z);
    ref.current.rotation.y = -Math.atan2(b[1]-a[1],b[0]-a[0]);
  });
  return <group ref={ref} position={[-21,.22,0]}>
    <mesh castShadow><boxGeometry args={[1.18,.42,.56]}/><meshStandardMaterial color="#f0f2ef" roughness={.38}/></mesh>
    <mesh position={[.08,.27,0]}><boxGeometry args={[.48,.2,.5]}/><meshPhysicalMaterial color="#8bd4e7" roughness={.2} metalness={.1}/></mesh>
    <mesh position={[0,.25,0]}><boxGeometry args={[.22,.08,.18]}/><meshStandardMaterial color="#d83f42" emissive="#d83f42" emissiveIntensity={.8}/></mesh>
    <mesh position={[-.25,.25,0]}><boxGeometry args={[.16,.07,.16]}/><meshStandardMaterial color="#d83f42" emissive="#d83f42" emissiveIntensity={.8}/></mesh>
    {[-.35,.35].map(x=>[-.24,.24].map(z=><mesh key={x+":"+z} position={[x,-.2,z]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.1,.1,.06,12]}/><meshStandardMaterial color="#17232b"/></mesh>))}
  </group>;
}

function TrafficFleet({ mode, density, incidentMode }: { mode: TrafficMode; density: number; incidentMode: EmergencyMode }) {
  const fleet = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    vehicleId: i,
    route: i % 10,
    // Four evenly spaced vehicles per lane; avoids duplicated starting positions.
    offset: -16.5 + Math.floor(i / 10) * 11,
    speed: 0.34,
    color: ["#25bdd4", "#e3ad5d", "#d9e1e4", "#d65f58", "#668db4"][i % 5],
  })), []);
  return <>{fleet.slice(0, Math.round(18 + density * 22)).map(car => <Vehicle key={car.vehicleId} {...car} mode={mode} density={density} incidentMode={incidentMode} />)}</>;
}


function HelicopterAndHelipad() {
 const heli=useRef<THREE.Group>(null);
 useFrame(state=>{if(!heli.current)return;const t=state.clock.elapsedTime*.16;heli.current.position.set(Math.cos(t)*13,8.5+Math.sin(state.clock.elapsedTime*2)*.2,Math.sin(t)*13);heli.current.rotation.y=-t+Math.PI/2;});
 return <group>
  <group position={[0,.08,-16]}>
   <mesh rotation={[-Math.PI/2,0,0]}><circleGeometry args={[3.1,48]}/><meshStandardMaterial color="#40585e"/></mesh>
   <mesh rotation={[-Math.PI/2,0,0]}><ringGeometry args={[2.75,2.95,48]}/><meshBasicMaterial color="#f0ca68"/></mesh>
   <mesh rotation={[-Math.PI/2,0,0]} position={[0,.02,0]}><circleGeometry args={[2.35,48]}/><meshBasicMaterial color="#536f72"/></mesh>
   <mesh position={[0,.05,0]}><boxGeometry args={[.35,.025,3.7]}/><meshBasicMaterial color="#f4d36f"/></mesh>
   <mesh position={[0,.05,0]}><boxGeometry args={[3.7,.025,.35]}/><meshBasicMaterial color="#f4d36f"/></mesh>
   <Html position={[0,1,0]} center distanceFactor={17}><div className="scene-label">EMERGENCY HELIPAD · H1</div></Html>
  </group>
  <group ref={heli}>
   <mesh castShadow><boxGeometry args={[1.35,.45,.58]}/><meshStandardMaterial color="#e8ece6" metalness={.25}/></mesh>
   <mesh position={[.12,.12,.3]}><boxGeometry args={[.55,.22,.025]}/><meshPhysicalMaterial color="#4b9eae" roughness={.16}/></mesh>
   <mesh position={[-.82,-.03,0]}><boxGeometry args={[.85,.09,.12]}/><meshStandardMaterial color="#d5dfe0"/></mesh>
   <mesh position={[-1.22,.03,0]}><boxGeometry args={[.12,.3,.5]}/><meshStandardMaterial color="#e8ece6"/></mesh>
   <mesh position={[0,.3,0]}><cylinderGeometry args={[.04,.04,.12,8]}/><meshStandardMaterial color="#303b42"/></mesh>
   <mesh position={[0,.38,0]}><boxGeometry args={[2.3,.035,.12]}/><meshStandardMaterial color="#202c34"/></mesh>
   <mesh position={[0,-.27,0]}><boxGeometry args={[.08,.06,.72]}/><meshStandardMaterial color="#343f45"/></mesh>
  </group>
 </group>;
}

function HospitalNode() {
  return <group position={[52,.08,46]}>
    <mesh position={[0,.95,0]} castShadow><boxGeometry args={[4.2,1.9,3.2]}/><meshStandardMaterial color="#e4e9e8" roughness={.72}/></mesh>
    <mesh position={[0,2.02,0]}><boxGeometry args={[4.35,.18,3.35]}/><meshStandardMaterial color="#66818b"/></mesh>
    <mesh position={[0,1.15,1.62]}><boxGeometry args={[.72,.9,.06]}/><meshStandardMaterial color="#b9dce1"/></mesh>
    <mesh position={[0,1.72,1.68]}><boxGeometry args={[.16,.55,.04]}/><meshBasicMaterial color="#d64e4b"/></mesh>
    <mesh position={[0,1.72,1.7]}><boxGeometry args={[.55,.16,.04]}/><meshBasicMaterial color="#d64e4b"/></mesh>
    <Html position={[0,2.55,0]} center distanceFactor={15}><div style={{background:"#17333c",border:"1px solid #73d7e6",padding:"5px 9px",borderRadius:5,color:"#e9fbff",font:"700 11px Arial",whiteSpace:"nowrap"}}>NEUROGRID COMMUNITY HOSPITAL</div></Html>
  </group>;
}
function CrowdIncident({ active }: { active: boolean }) {
  const people = useRef<(THREE.Group|null)[]>([]);
  const boundary = useRef<THREE.Mesh>(null);
  useFrame(state => {
    people.current.forEach((g,i) => {
      if (!g) return;
      const a = i * 2.399 + state.clock.elapsedTime * .12;
      const r = 1.1 + (i % 5) * .23;
      g.position.set(10 + Math.cos(a)*r,.12,10 + Math.sin(a)*r);
    });
    if (boundary.current) boundary.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 2.4) * .035);
  });
  if (!active) return null;
  return <group>
    <mesh ref={boundary} position={[10,.095,10]} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[2.15,2.32,56]}/><meshBasicMaterial color="#ff9b55" transparent opacity={.92}/>
    </mesh>
    <Html position={[10,1.75,10]} center distanceFactor={15}>
      <div style={{background:"#39251b",border:"1px solid #ffad6e",borderRadius:6,padding:"5px 8px",color:"#fff0e4",font:"700 10px Arial",whiteSpace:"nowrap"}}>CROWD HOTSPOT · 22 SIMULATED</div>
    </Html>
    {Array.from({length:22},(_,i)=><group key={i} ref={el=>{people.current[i]=el;}}>
      <mesh position={[0,.35,0]}><capsuleGeometry args={[.11,.32,4,8]}/><meshStandardMaterial color={["#d7a16d","#4e8394","#c7c9c2","#a85c4e"][i%4]}/></mesh>
      <mesh position={[0,.69,0]}><sphereGeometry args={[.105,10,8]}/><meshStandardMaterial color="#bd896a"/></mesh>
    </group>)}
  </group>;
}
function WaterloggingOverlay({ active }: { active: boolean }) {
  const ripple = useRef<THREE.Mesh>(null);
  useFrame(state => {
    if (ripple.current) {
      const s = 1 + (Math.sin(state.clock.elapsedTime * 1.7) + 1) * .07;
      ripple.current.scale.set(s, 1, s);
    }
  });
  if (!active) return null;
  return <group position={[10,.035,10]}>
    <mesh rotation={[-Math.PI/2,0,0]} scale={[2.5,1.25,1]}><circleGeometry args={[1,48]}/><meshStandardMaterial color="#278fc4" transparent opacity={.42} roughness={.18} metalness={.18} depthWrite={false}/></mesh>
    <mesh position={[-1.15,.012,.45]} rotation={[-Math.PI/2,0,0]} scale={[.85,.55,1]}><circleGeometry args={[1,32]}/><meshBasicMaterial color="#4cc7ec" transparent opacity={.28} depthWrite={false}/></mesh>
    <mesh ref={ripple} position={[0,.025,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[1.35,1.43,48]}/><meshBasicMaterial color="#8de7ff" transparent opacity={.65}/></mesh>
    <Html position={[0,1.35,0]} center distanceFactor={15}><div style={{background:"#12364b",border:"1px solid #55c8ef",padding:"4px 7px",borderRadius:5,color:"#fff",font:"700 10px Arial",whiteSpace:"nowrap"}}>WATERLOGGING · FLOOD ZONE</div></Html>
  </group>;
}
function RoadDamageOverlay({ active }: { active: boolean }) {
  if (!active) return null;
  return <group position={[-10,.13,10]}>
    <mesh rotation={[-Math.PI/2,0,0]}><circleGeometry args={[1.45,9]}/><meshBasicMaterial color="#e85c50" transparent opacity={.58}/></mesh>
    {Array.from({length:5},(_,i)=><mesh key={i} position={[(i-2)*.35,.035,Math.sin(i*1.7)*.3]} rotation={[0,i*.55,0]}><boxGeometry args={[.12,.04,.9]}/><meshStandardMaterial color="#242b30"/></mesh>)}
    <Html position={[0,1.3,0]} center distanceFactor={15}><div style={{background:"#402522",border:"1px solid #f07865",padding:"4px 7px",borderRadius:5,color:"#fff",font:"700 10px Arial",whiteSpace:"nowrap"}}>POTHOLE · ROAD BLOCK</div></Html>
  </group>;
}
function AlphaTwoStreetCharacter(){
 return <group>
  {/* Alpha II sector-entry marker */}
  <group position={[0,.08,-22.65]}>
   <mesh position={[-3.1,1.65,0]} castShadow><boxGeometry args={[.42,3.3,.48]}/><meshStandardMaterial color="#d7c6a2"/></mesh>
   <mesh position={[3.1,1.65,0]} castShadow><boxGeometry args={[.42,3.3,.48]}/><meshStandardMaterial color="#d7c6a2"/></mesh>
   <mesh position={[0,3.05,0]} castShadow><boxGeometry args={[6.6,.62,.58]}/><meshStandardMaterial color="#315b65" roughness={.62}/></mesh>
   <Html position={[0,3.08,.32]} center distanceFactor={12} style={{pointerEvents:"none"}}>
    <div style={{fontFamily:"Arial,sans-serif",fontWeight:800,letterSpacing:"2px",fontSize:"13px",whiteSpace:"nowrap",color:"#f4ead4",textShadow:"0 1px 4px #17232b"}}>ALPHA II · GREATER NOIDA</div>
   </Html>
   <mesh position={[0,.22,.02]}><boxGeometry args={[7.2,.22,1.1]}/><meshStandardMaterial color="#a6a89a"/></mesh>
  </group>
  {/* Compact neighbourhood market: low-rise shops, awnings and signboards */}
  {[-1,1].map((side)=> <group key={side} position={[side*14.1,.08,21.1]} rotation={[0,side===1?Math.PI:0,0]}>
   {[0,1,2].map((i)=><group key={i} position={[(i-1)*2.05,0,0]}>
    <mesh position={[0,1.05,0]} castShadow><boxGeometry args={[1.82,2.1,1.5]}/><meshStandardMaterial color={["#c8b59a","#b8c4b8","#d3ad86"][i]}/></mesh>
    <mesh position={[0,.72,.77]}><boxGeometry args={[1.28,.95,.045]}/><meshStandardMaterial color="#263b45"/></mesh>
    <mesh position={[0,1.72,.79]}><boxGeometry args={[1.72,.28,.12]}/><meshStandardMaterial color={["#a44f3e","#3c7880","#a67b39"][i]}/></mesh>
    <mesh position={[0,2.18,.05]}><boxGeometry args={[1.95,.12,1.7]}/><meshStandardMaterial color="#667a7d"/></mesh>
   </group>)}
  </group>)}
  {/* Indian neighbourhood cues: rooftop water tanks and shaded bus-stop shelter */}
  {[-15,-5,5,15].map((x,i)=><group key={"tank"+i} position={[x,3.2, i%2===0?-14:14]}>
   <mesh position={[0,.2,0]}><cylinderGeometry args={[.3,.32,.4,14]}/><meshStandardMaterial color="#4c8291" roughness={.5}/></mesh>
   <mesh position={[0,.43,0]}><cylinderGeometry args={[.27,.27,.08,14]}/><meshStandardMaterial color="#9bb7ba"/></mesh>
  </group>)}
  <group position={[9,.08,2.2]}>
   <mesh position={[0,.9,0]}><boxGeometry args={[2.6,.12,1.15]}/><meshStandardMaterial color="#4f6872"/></mesh>
   {[-1.1,1.1].map(x=><mesh key={x} position={[x,.48,0]}><boxGeometry args={[.1,.9,.1]}/><meshStandardMaterial color="#647b82"/></mesh>)}
   <mesh position={[0,1.55,0]}><boxGeometry args={[2.8,.1,1.3]}/><meshStandardMaterial color="#bd8e58"/></mesh>
  </group>
 </group>;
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
  const streetTrees = useMemo(() => {
    const points: [number,number][] = [];
    [-20,0,20].forEach((road,ri)=>[-15,-5,5,15].forEach((along,i)=>{
      const side=(ri+i)%2===0?1:-1;
      points.push([along,road+side*1.2]);
      points.push([road-side*1.2,along]);
    }));
    return points;
  },[]);
  return <group>{streetTrees.map(([x,z],i)=><TreeModel key={i} position={[x,.08,z]} scale={.48}/>)}</group>;
}

function CentralPark() {
  const trees = useMemo<Array<[number, number]>>(() => Array.from({length:24},(_,i) => {
    const a = (i/24)*Math.PI*2, r = i%2===0 ? 3.6 : 4.25;
    return [Math.cos(a)*r, Math.sin(a)*r];
  }),[]);
  return <group position={[0,.1,0]}>
    <mesh position={[0,.02,0]}><boxGeometry args={[9.2,.12,9.2]}/><meshStandardMaterial color="#426f55" roughness={1}/></mesh>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.09,0]}><ringGeometry args={[2.65,2.95,64]}/><meshStandardMaterial color="#d5c9a9" roughness={.9}/></mesh>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.1,0]}><circleGeometry args={[2.55,64]}/><meshStandardMaterial color="#347d91" roughness={.24} metalness={0.12}/></mesh>
    <mesh position={[0,.42,0]}><cylinderGeometry args={[.48,.62,.7,24]}/><meshStandardMaterial color="#d8d1bd"/></mesh>
    <mesh position={[0,.82,0]}><sphereGeometry args={[.36,20,14]}/><meshStandardMaterial color="#a8d9e1" emissive="#347c8a" emissiveIntensity={0.25}/></mesh>
    {trees.map(([x,z],i)=><TreeModel key={i} position={[x,.12,z]} scale={.8+(i%3)*.12}/>)}
    {[-1,1].map(side=><group key={side} position={[side*3.1,.13,0]}><mesh><boxGeometry args={[1.05,.18,.32]}/><meshStandardMaterial color="#8c7557"/></mesh><mesh position={[0,.28,-.12]}><boxGeometry args={[1.05,.07,.07]}/><meshStandardMaterial color="#d3c7a8"/></mesh></group>)}
  </group>;
}

function MetroTransit() {
  const train = useRef<THREE.Group>(null);
  useFrame(state => { if (train.current) train.current.position.x = -23 + ((state.clock.elapsedTime*2.1)%46); });
  return <group>
    <mesh position={[0,2.9,-10]} castShadow receiveShadow><boxGeometry args={[50,.34,2.1]}/><meshStandardMaterial color="#536875" metalness={0.42} roughness={0.48}/></mesh>
    {[-.72,.72].map(z=><mesh key={z} position={[0,3.1,-10+z]}><boxGeometry args={[50,.08,.12]}/><meshStandardMaterial color="#b8c6c9" metalness={0.75} roughness={0.25}/></mesh>)}
    {Array.from({length:17},(_,i)=><group key={i} position={[-23+i*2.85,0,-10]}><mesh position={[0,1.43,0]}><cylinderGeometry args={[.22,.32,2.85,10]}/><meshStandardMaterial color="#6f858e" roughness={0.7}/></mesh><mesh position={[0,2.88,0]}><boxGeometry args={[.85,.12,2.5]}/><meshStandardMaterial color="#778d93"/></mesh></group>)}
    <group position={[0,3.12,-10]}>
      <mesh><boxGeometry args={[8,.2,4.2]}/><meshStandardMaterial color="#526b78" metalness={0.3}/></mesh>
      <mesh position={[0,.52,0]}><boxGeometry args={[7.5,.82,3.7]}/><meshPhysicalMaterial color="#6c9ca8" transparent opacity={0.52} roughness={0.18} metalness={0.2}/></mesh>
      <mesh position={[0,1.02,0]}><boxGeometry args={[8,.12,4.2]}/><meshStandardMaterial color="#c1c9c8"/></mesh>
      <Html position={[0,1.2,0]} center distanceFactor={16}><div className="scene-label">NEUROGRID METRO STATION</div></Html>
    </group>
    <group ref={train} position={[-23,3.62,-10]}>
      {[0,1,2,3].map(i=><group key={i} position={[i*2.45,0,0]}>
        <mesh castShadow><boxGeometry args={[2.3,.82,1.35]}/><meshStandardMaterial color="#e5e9e7" metalness={0.22} roughness={0.28}/></mesh>
        <mesh position={[0,.08,.69]}><boxGeometry args={[1.82,.38,.025]}/><meshPhysicalMaterial color="#397e91" roughness={0.16} metalness={0.28}/></mesh>
        <mesh position={[0,-.43,0]}><boxGeometry args={[1.7,.08,1.1]}/><meshStandardMaterial color="#293840"/></mesh>
        <mesh position={[0,.43,0]}><boxGeometry args={[2.18,.06,1.28]}/><meshStandardMaterial color="#d3a85f"/></mesh>
      </group>)}
    </group>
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
  {id:"school-east",name:"Riverside Public School",category:"Education campus",status:"Demo operational",description:"Visible school campus with classroom wings, courtyard, playground and planted perimeter.",metrics:[["Campus blocks","3"],["Playground","Included"],["Occupancy","Demo data"]],position:[16,.08,-16],color:"#d9b36f"},
  {id:"park-east",name:"Riverside Central Park",category:"Public green space",status:"Demo operational",description:"Neighbourhood park with lawn, loop paths, trees, benches, lights and children's play zone.",metrics:[["Tree clusters","12"],["Walking loop","420 m"],["Area","Demo model"]],position:[16,.08,16],color:"#46a77d"},
  {id:"pond-west",name:"Community Lake Gardens",category:"Urban lake and promenade",status:"Demo monitored",description:"Landscaped water body with curved promenade, planted edges and seating.",metrics:[["Water level","Demo"],["Quality index","92 / 100"],["Monitoring","2 demo nodes"]],position:[-16,.08,16],color:"#55b9d0"},
  {id:"homes-west",name:"Garden Homes Estate",category:"Residential neighbourhood",status:"Demo occupied",description:"Residential street with detached homes, driveways, boundary walls and front gardens.",metrics:[["Homes","3 visible"],["Building types","Detached"],["Occupancy","Demo data"]],position:[-16,.08,-16],color:"#d1a16e"},
  {id:"mosque-central",name:"Community Mosque",category:"Place of worship",status:"Civic landmark · demo model",description:"A neighbourhood mosque with a central dome, minaret, courtyard and accessible pedestrian approach.",metrics:[["Landmark type","Mosque"],["Public access","Illustrative"],["Occupancy","Not monitored"]],position:[0,.08,16],color:"#69a9b8"},
  {id:"temple-north",name:"Neighbourhood Temple",category:"Place of worship",status:"Civic landmark · demo model",description:"A neighbourhood temple with a stepped shikhara tower, entrance porch and landscaped forecourt.",metrics:[["Landmark type","Hindu temple"],["Public access","Illustrative"],["Occupancy","Not monitored"]],position:[0,.08,-16],color:"#d6a15d"},
  {id:"church-east",name:"Community Church",category:"Place of worship",status:"Civic landmark · demo model",description:"A community church with a pitched roof, bell tower, stained-glass style windows and an open forecourt.",metrics:[["Landmark type","Church"],["Public access","Illustrative"],["Occupancy","Not monitored"]],position:[16,.08,0],color:"#9aabc0"}
];

function TreeModel({position,scale=1}:{position:[number,number,number];scale?:number}){
  return <group position={position} scale={scale}><mesh position={[0,.42,0]} castShadow><cylinderGeometry args={[.055,.085,.84,7]}/><meshStandardMaterial color="#76533a"/></mesh><mesh position={[0,1.12,0]} castShadow><icosahedronGeometry args={[.62,1]}/><meshStandardMaterial color="#367d59" roughness={.95}/></mesh><mesh position={[-.22,1,.12]}><icosahedronGeometry args={[.38,1]}/><meshStandardMaterial color="#438d62"/></mesh></group>;
}
function SelectableCityAssets({onInspect,selectedId}:{onInspect:(asset:CityAsset)=>void;selectedId:string}){
 return <group>{extraAssets.map(asset=><group key={asset.id} position={asset.position} onClick={e=>{e.stopPropagation();onInspect(asset);}}>
  {asset.id==="school-east"&&<group>
   <mesh position={[0,.12,0]}><boxGeometry args={[5,.22,4.5]}/><meshStandardMaterial color="#77917d"/></mesh>
   {[-1.35,1.35].map((x,i)=><group key={x} position={[x,.18,-.45]}><mesh position={[0,.72,0]} castShadow><boxGeometry args={[1.35,1.35,2.6]}/><meshStandardMaterial color={i?"#d1b68e":"#b9c4b5"}/></mesh><mesh position={[0,1.43,0]}><boxGeometry args={[1.48,.12,2.72]}/><meshStandardMaterial color={i?"#a45f4d":"#536f7b"}/></mesh>{[-.72,0,.72].map(wx=><mesh key={wx} position={[wx,.78,1.31]}><boxGeometry args={[.22,.34,.025]}/><meshBasicMaterial color="#8bd2df"/></mesh>)}</group>)}
   <mesh position={[0,.48,1.48]}><boxGeometry args={[1.15,.62,.12]}/><meshStandardMaterial color="#d6c8a8"/></mesh><mesh position={[0,.98,1.55]}><boxGeometry args={[1.42,.08,.18]}/><meshStandardMaterial color="#d7a65f"/></mesh>
   <mesh position={[0,.18,-1.72]}><boxGeometry args={[2,.12,.82]}/><meshStandardMaterial color="#3b875d"/></mesh>
   {[-1.8,0,1.8].map(x=><TreeModel key={x} position={[x,.16,2]} scale={.62}/>)}
  </group>}
  {asset.id==="park-east"&&<group>
   <mesh position={[0,.08,0]}><boxGeometry args={[5.2,.16,4.8]}/><meshStandardMaterial color="#397956" roughness={1}/></mesh>
   <mesh position={[0,.18,0]}><boxGeometry args={[4.25,.035,.62]}/><meshStandardMaterial color="#c4b99b"/></mesh><mesh position={[0,.19,0]}><boxGeometry args={[.62,.035,3.9]}/><meshStandardMaterial color="#c4b99b"/></mesh>
   {[-2,-.8,.8,2].map((x,i)=><TreeModel key={x} position={[x,.16,i%2?1.55:-1.55]} scale={.78}/>)}
   {[-1.35,1.35].map(x=><group key={x} position={[x,.18,.85]}><mesh position={[0,.22,0]}><boxGeometry args={[.72,.08,.22]}/><meshStandardMaterial color="#8b6545"/></mesh><mesh position={[0,.38,-.08]}><boxGeometry args={[.72,.06,.06]}/><meshStandardMaterial color="#b48b5d"/></mesh></group>)}
   <mesh position={[0,.32,-.7]}><boxGeometry args={[1,.1,.58]}/><meshStandardMaterial color="#d2a85f"/></mesh>
  </group>}
  {asset.id==="pond-west"&&<group>
   <mesh position={[0,.08,0]}><boxGeometry args={[5,.15,4.6]}/><meshStandardMaterial color="#4b765d"/></mesh>
   <mesh position={[0,.18,0]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[1.72,48]}/><meshPhysicalMaterial color="#2686a0" roughness={.16} metalness={.18} clearcoat={.9}/></mesh>
   <mesh position={[0,.2,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[1.78,2,48]}/><meshStandardMaterial color="#c6b68d"/></mesh>
   {[-2,2].map(x=><TreeModel key={x} position={[x,.16,-1.5]} scale={.72}/>)}{Array.from({length:8},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/4)*1.9,.35,Math.sin(i*Math.PI/4)*1.9]}><cylinderGeometry args={[.025,.04,.35,5]}/><meshStandardMaterial color="#8d9c60"/></mesh>)}
  </group>}
  {asset.id==="mosque-central"&&<group>
   <mesh position={[0,.12,0]}><boxGeometry args={[4.8,.22,4.2]}/><meshStandardMaterial color="#b9c7bd"/></mesh>
   <mesh position={[0,1.02,0]} castShadow><boxGeometry args={[3.55,1.65,3.1]}/><meshStandardMaterial color="#d8d9c9"/></mesh>
   <mesh position={[0,1.95,0]}><sphereGeometry args={[1.05,24,12,0,Math.PI*2,0,Math.PI/2]}/><meshStandardMaterial color="#4b9b9a" metalness={.12} roughness={.4}/></mesh>
   <mesh position={[0,2.93,0]}><sphereGeometry args={[.12,12,8]}/><meshStandardMaterial color="#d9b66e" metalness={.35}/></mesh>
   {[-1,1].map(x=><group key={x} position={[x*1.95,.15,-1.45]}><mesh position={[0,1.45,0]} castShadow><cylinderGeometry args={[.22,.3,2.9,12]}/><meshStandardMaterial color="#d6d8c9"/></mesh><mesh position={[0,3.05,0]}><coneGeometry args={[.3,.55,12]}/><meshStandardMaterial color="#4b9b9a"/></mesh><mesh position={[0,3.42,0]}><sphereGeometry args={[.08,10,8]}/><meshStandardMaterial color="#d9b66e"/></mesh></group>)}
   <mesh position={[0,.62,1.57]}><boxGeometry args={[.9,1.05,.08]}/><meshStandardMaterial color="#6a8f91"/></mesh>
   <Html position={[0,4.15,0]} center distanceFactor={15} style={{pointerEvents:"none"}}><div className="scene-label">COMMUNITY MOSQUE</div></Html>
  </group>}
  {asset.id==="temple-north"&&<group>
   <mesh position={[0,.12,0]}><boxGeometry args={[4.8,.22,4.2]}/><meshStandardMaterial color="#c5b79f"/></mesh>
   <mesh position={[0,.95,0]} castShadow><boxGeometry args={[3.45,1.45,3.05]}/><meshStandardMaterial color="#d7b27f"/></mesh>
   <mesh position={[0,2.15,0]}><cylinderGeometry args={[.22,1.45,2.5,8]}/><meshStandardMaterial color="#bd7954"/></mesh>
   <mesh position={[0,3.48,0]}><coneGeometry args={[.32,.58,8]}/><meshStandardMaterial color="#d5ad63" metalness={.25}/></mesh>
   <mesh position={[0,1.02,1.56]}><boxGeometry args={[.82,1.15,.08]}/><meshStandardMaterial color="#9b6049"/></mesh>
   {[-1,1].map(x=><mesh key={x} position={[x*1.12,.85,1.58]}><cylinderGeometry args={[.11,.11,1.35,10]}/><meshStandardMaterial color="#c18d5e"/></mesh>)}
  </group>}
  {asset.id==="church-east"&&<group>
   <mesh position={[0,.12,0]}><boxGeometry args={[4.8,.22,4.2]}/><meshStandardMaterial color="#b9c2c8"/></mesh>
   <mesh position={[0,1.02,0]} castShadow><boxGeometry args={[3.55,1.8,3.1]}/><meshStandardMaterial color="#c6cbd0"/></mesh>
   <mesh position={[0,2.12,0]}><coneGeometry args={[2.55,1.15,4]}/><meshStandardMaterial color="#536c7b"/></mesh>
   <mesh position={[0,2.35,-1.12]}><boxGeometry args={[.85,2.6,.85]}/><meshStandardMaterial color="#bfc8ce"/></mesh>
   <mesh position={[0,3.78,-1.12]}><coneGeometry args={[.68,.9,4]}/><meshStandardMaterial color="#536c7b"/></mesh>
   <mesh position={[0,4.32,-1.12]}><boxGeometry args={[.08,.5,.08]}/><meshStandardMaterial color="#d6b36f"/></mesh>
   {[-1,1].map(x=><mesh key={x} position={[x*1.1,1.05,1.57]}><boxGeometry args={[.42,.78,.05]}/><meshBasicMaterial color={x<0?"#6b9db1":"#c68e67"}/></mesh>)}
  </group>}
  {asset.id==="homes-west"&&<group>
   <mesh position={[0,.08,0]}><boxGeometry args={[5.2,.16,4.8]}/><meshStandardMaterial color="#8a9a79"/></mesh>
   {[-1.7,0,1.7].map((x,i)=><group key={x} position={[x,.17,i===1?.35:-.55]}>
    <mesh position={[0,.52,0]} castShadow><boxGeometry args={[1.28,.95,1.35]}/><meshStandardMaterial color={["#c9b08d","#b7c0b0","#d2a17e"][i]}/></mesh>
    <mesh position={[0,1.08,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[.98,.62,4]}/><meshStandardMaterial color={["#8b5548","#526d78","#6b5149"][i]}/></mesh>
    <mesh position={[0,.45,.69]}><boxGeometry args={[.3,.42,.035]}/><meshStandardMaterial color="#52798a"/></mesh><mesh position={[.38,.52,.7]}><boxGeometry args={[.28,.26,.035]}/><meshBasicMaterial color="#a8d9df"/></mesh>
    <mesh position={[0,.12,1]}><boxGeometry args={[1.2,.08,.55]}/><meshStandardMaterial color="#b9b4a2"/></mesh>
   </group>)}{[-2.3,2.3].map(x=><TreeModel key={x} position={[x,.16,1.65]} scale={.58}/>)}
  </group>}
  {selectedId===asset.id&&<mesh position={[0,2.5,0]}><torusGeometry args={[2.5,.035,8,48]}/><meshBasicMaterial color="#ffd27a"/></mesh>}
  <Html position={[0,3.2,0]} center distanceFactor={20} style={{pointerEvents:"none"}}><div className="scene-label">{asset.name.toUpperCase()}</div></Html>
 </group>)}</group>;
}

function AnimatedPeopleAndCycles(){
 const walkers=useRef<(THREE.Group|null)[]>([]),riders=useRef<(THREE.Group|null)[]>([]);
 useFrame(state=>{
  const t=state.clock.elapsedTime;
  walkers.current.forEach((g,i)=>{if(!g)return;const lane=Math.floor(i/2),dir=i%2?-1:1;
   if(lane<5){const x=(((t*.72+lane*5.7)%42)-21)*dir;g.position.set(x,.13,-20+lane*10+(dir>0?1.08:-1.08));g.rotation.y=dir>0?Math.PI/2:-Math.PI/2;}
   else{const z=(((t*.68+(lane-5)*7)%42)-21)*dir;g.position.set(-20+(lane-5)*10+(dir>0?1.08:-1.08),.13,z);g.rotation.y=dir>0?0:Math.PI;}
   const swing=Math.sin(t*5+i)*.22;if(g.children[1])g.children[1].rotation.z=swing;if(g.children[2])g.children[2].rotation.z=-swing;
  });
  riders.current.forEach((g,i)=>{if(g){g.position.set(((t*1.05+i*13)%44)-22,.13,i%2?-11.08:11.08);g.rotation.y=i%2?Math.PI:0;}});
 });
 return <group>
  {Array.from({length:20},(_,i)=><group key={"walker"+i} ref={el=>{walkers.current[i]=el;}} scale={i%7===0?.88:1}>
   <mesh position={[0,.38,0]} castShadow><capsuleGeometry args={[.105,.34,4,8]}/><meshStandardMaterial color={["#d7e4e7","#d4a06d","#4d8fa1","#c8c6b8","#b66c5d","#294b68","#e2c4a8"][i%7]}/></mesh>
   <mesh position={[0,.72,0]}><sphereGeometry args={[.105,12,10]}/><meshStandardMaterial color={["#c99575","#9b674e","#e0b08b","#ad795b","#d39b76"][i%5]}/></mesh>
   <mesh position={[-.13,.38,0]}><capsuleGeometry args={[.035,.24,3,6]}/><meshStandardMaterial color={["#c99575","#9b674e","#e0b08b"][i%3]}/></mesh>
   <mesh position={[.13,.38,0]}><capsuleGeometry args={[.035,.24,3,6]}/><meshStandardMaterial color={["#c99575","#9b674e","#e0b08b"][i%3]}/></mesh>
   {i%6===1&&<mesh position={[0,.81,-.015]}><sphereGeometry args={[.115,12,8]}/><meshStandardMaterial color="#29323a"/></mesh>}
   {i%6===3&&<mesh position={[0,.81,0]}><sphereGeometry args={[.12,12,8]}/><meshStandardMaterial color="#e6e1d6"/></mesh>}
   {i%5===2&&<mesh position={[0,.58,-.13]}><boxGeometry args={[.2,.28,.08]}/><meshStandardMaterial color="#8b5d4a"/></mesh>}
  </group>)}
  {Array.from({length:3},(_,i)=><group key={"cycle"+i} ref={el=>{riders.current[i]=el;}}>
   {[-.28,.28].map(x=><mesh key={x} position={[x,.2,0]} rotation={[0,Math.PI/2,0]}><torusGeometry args={[.19,.025,6,18]}/><meshStandardMaterial color="#c5d5d8"/></mesh>)}
   <mesh position={[0,.34,0]}><boxGeometry args={[.58,.035,.035]}/><meshStandardMaterial color="#e0ad5d"/></mesh>
   <mesh position={[0,.48,0]}><capsuleGeometry args={[.055,.2,3,6]}/><meshStandardMaterial color="#39b9ca"/></mesh><mesh position={[0,.64,0]}><sphereGeometry args={[.075,10,8]}/><meshStandardMaterial color="#c99575"/></mesh>
  </group>)}
 </group>;
}
function DeliveryTrucks(){
 const trucks=useRef<(THREE.Group|null)[]>([]);
 useFrame(state=>trucks.current.forEach((g,i)=>{if(g){g.position.set(((state.clock.elapsedTime*.48+i*23)%44)-22,.22,i===0?1:-1);g.rotation.y=i===0?0:Math.PI;}}));
 return <group>{[0,1].map(i=><group key={i} ref={el=>{trucks.current[i]=el;}}>
  <mesh castShadow><boxGeometry args={[1.35,.48,.58]}/><meshStandardMaterial color={i?"#e0e4dc":"#d4e0e2"}/></mesh>
  <mesh position={[.57,.04,0]}><boxGeometry args={[.38,.38,.55]}/><meshStandardMaterial color={i?"#d49c56":"#399db5"}/></mesh>
  {[-.42,.42].map(x=>[-.25,.25].map(z=><mesh key={x+":"+z} position={[x,-.24,z]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.11,.11,.07,12]}/><meshStandardMaterial color="#151d23"/></mesh>))}
 </group>)}</group>;
}

function SchoolStudents(){
 const group=useRef<THREE.Group>(null);
 useFrame(state=>{if(group.current){group.current.children.forEach((student,i)=>{student.position.x=14.1+((i%4)*.62)+Math.sin(state.clock.elapsedTime*.55+i)*.12;student.position.z=-17.1+Math.floor(i/4)*.72+Math.cos(state.clock.elapsedTime*.6+i)*.1;});}});
 const skin=["#b97855","#d39a72","#9b654a","#e0b18b"];
 return <group ref={group}>{Array.from({length:8},(_,i)=><group key={i} position={[14.1+(i%4)*.62,.18,-17.1+Math.floor(i/4)*.72]} scale={.78}>
  <mesh position={[0,.43,0]} castShadow><capsuleGeometry args={[.105,.32,4,8]}/><meshStandardMaterial color={i%2?"#f0eee5":"#e8edf0"}/></mesh>
  <mesh position={[0,.74,0]}><sphereGeometry args={[.105,12,10]}/><meshStandardMaterial color={skin[i%4]}/></mesh>
  <mesh position={[0,.22,0]}><boxGeometry args={[.2,.22,.14]}/><meshStandardMaterial color="#263d59"/></mesh>
  <mesh position={[0,.44,-.13]}><boxGeometry args={[.2,.25,.08]}/><meshStandardMaterial color={i%2?"#243f62":"#a33e3e"}/></mesh>
  <mesh position={[.16,.43,-.02]}><boxGeometry args={[.09,.25,.1]}/><meshStandardMaterial color="#b97845"/></mesh>
  <mesh position={[0,.86,-.02]}><sphereGeometry args={[.11,10,8]}/><meshStandardMaterial color={i%3===0?"#25272b":"#49372d"}/></mesh>
 </group>)}</group>;
}

function Terrain() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(340, 340, 96, 96);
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
  onLayerToggle?: (key: "buildings" | "roads" | "green" | "flood" | "air" | "sensors") => void;
  heatmap?: boolean;
  onHeatmapChange?: (value: boolean) => void;
  layers?: Partial<LayerVisibility>;
  expansionLayers?: string[];
};

function ExpansionInfrastructure({layers,brainState}:{layers:string[];brainState:any}) {
  const drone = useRef<THREE.Group>(null);
  const satellite = useRef<THREE.Group>(null);
  const rain = useRef<THREE.Group>(null);
  useFrame(({clock}) => {
    if (drone.current) {
      drone.current.position.set(17 + Math.sin(clock.elapsedTime*.3)*5, 7 + Math.sin(clock.elapsedTime)*.35, -12 + Math.cos(clock.elapsedTime*.3)*4);
      drone.current.rotation.y = clock.elapsedTime*.3;
    }
    if (satellite.current) {
      satellite.current.position.set(Math.cos(clock.elapsedTime*.12)*24, 13 + Math.sin(clock.elapsedTime*.12)*2, Math.sin(clock.elapsedTime*.12)*24);
      satellite.current.rotation.y = -clock.elapsedTime*.12;
    }
    if (rain.current) rain.current.position.y = -((clock.elapsedTime*3)%4);
  });
  return <group>
    {layers.includes("underground") && <group>
      <mesh position={[0,-.72,-8]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.16,.16,35,12]}/><meshStandardMaterial color="#278fc3" metalness={.5} roughness={.3}/></mesh>
      <mesh position={[0,-.92,-4]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.12,.12,29,12]}/><meshStandardMaterial color="#475d6b" metalness={.35}/></mesh>
      <mesh position={[0,-1.12,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.055,.055,33,10]}/><meshStandardMaterial color="#e2b55b" emissive="#8c5715" emissiveIntensity={.3}/></mesh>
      <mesh position={[0,-1.32,2]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.035,.035,31,8]}/><meshStandardMaterial color="#5aa56c" emissive="#225b34" emissiveIntensity={.22}/></mesh>
      <mesh position={[0,-.98,-1.5]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.105,.105,27,10]}/><meshStandardMaterial color="#376d91" metalness={.3}/></mesh>
      <mesh position={[0,-.8,5]}><boxGeometry args={[29,.12,.85]}/><meshStandardMaterial color="#1d3544" transparent opacity={.85}/></mesh>
      <Html position={[0,-.35,-9]} center distanceFactor={24}><div className="scene-label">WATER · SEWER · POWER · FIBRE · TUNNEL / CONCEPTUAL</div></Html>
    </group>}
    {layers.includes("power") && <group position={[23,.1,-15]}>
      <mesh><boxGeometry args={[3,.75,2.5]}/><meshStandardMaterial color="#9baeb8" metalness={.45}/></mesh>
      {[ -0.8,0,.8 ].map(x=><mesh key={x} position={[x,1.1,0]}><cylinderGeometry args={[.06,.06,1.5,8]}/><meshStandardMaterial color="#e2b65b"/></mesh>)}
      <mesh position={[-8,.25,8]} rotation={[-.45,0,0]}><boxGeometry args={[4,.12,2.4]}/><meshStandardMaterial color="#247b9a" metalness={.6}/></mesh>
      <Html position={[0,2.2,0]} center distanceFactor={22}><div className="scene-label">SUBSTATION · SOLAR · BATTERY / SIMULATED</div></Html>
    </group>}
    {layers.includes("mobility") && <group>
      {[-1,1].map((x,i)=><group key={i} position={[22+i*3,.1,15]}><mesh><boxGeometry args={[1.4,.7,2.2]}/><meshStandardMaterial color="#2b9db3"/></mesh><mesh position={[0,.42,0]}><boxGeometry args={[1.55,.12,2.35]}/><meshStandardMaterial color="#a6b8c2"/></mesh></group>)}
      {[-8,-5,-2,1,4].map(x=><mesh key={x} position={[x,.55,22]}><boxGeometry args={[1.6,1.1,.09]}/><meshStandardMaterial color="#29485b"/></mesh>)}
      <Html position={[15,2,18]} center distanceFactor={24}><div className="scene-label">BUS · PARKING · EV CHARGING</div></Html>
    </group>}
    {layers.includes("aerial") && <group ref={drone}><mesh><boxGeometry args={[.9,.2,.55]}/><meshStandardMaterial color="#e9f5f7" metalness={.4}/></mesh>{[-.55,.55].flatMap(x=>[-.32,.32].map(z=><mesh key={x+":"+z} position={[x,.02,z]}><cylinderGeometry args={[.045,.045,.06,8]}/><meshStandardMaterial color="#4bd6e9" emissive="#1d9eaf"/></mesh>))}</group>}
    {layers.includes("aerial") && <group ref={satellite}><mesh><boxGeometry args={[1.1,.35,.7]}/><meshStandardMaterial color="#d6e1e8" metalness={.55}/></mesh><mesh position={[-1.05,0,0]}><boxGeometry args={[1,.08,.65]}/><meshStandardMaterial color="#287a9a" metalness={.5}/></mesh><mesh position={[1.05,0,0]}><boxGeometry args={[1,.08,.65]}/><meshStandardMaterial color="#287a9a" metalness={.5}/></mesh></group>}
    {layers.includes("disaster") && (Number(brainState?.state?.flood_risk||0)>=30 || Boolean(brainState?.state?.emergency_corridor)) && <mesh position={[-16,.035,12]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[5,32]}/><meshBasicMaterial color="#e15c55" transparent opacity={.19}/></mesh>}
    {layers.includes("weather") && Number(brainState?.state?.rainfall_mm||0)>0 && <group ref={rain} position={[0,6,0]}>{Array.from({length:55},(_,i)=><mesh key={i} position={[(i*7%29)-14,((i*13)%9)*.55,((i*11)%29)-14]}><cylinderGeometry args={[.012,.012,.42,5]}/><meshBasicMaterial color="#73cde9" transparent opacity={.62}/></mesh>)}</group>}
    {layers.includes("development") && String(brainState?.state?.last_command||"").includes("future_2035") && <group position={[-22,.1,-19]}><mesh><boxGeometry args={[6,4,5]}/><meshStandardMaterial color="#3e7080" wireframe/></mesh><mesh position={[3.5,3,0]}><cylinderGeometry args={[.07,.07,7,8]}/><meshStandardMaterial color="#e5b55e"/></mesh><mesh position={[5.5,6.5,0]} rotation={[0,0,Math.PI/2]}><boxGeometry args={[4,.1,.1]}/><meshStandardMaterial color="#e5b55e"/></mesh><Html position={[0,5,0]} center distanceFactor={22}><div className="scene-label">FUTURE DEVELOPMENT · SCENARIO</div></Html></group>}
  </group>;
}

export default function CityScene({ districts, selectedId, onSelect, onLayerToggle, heatmap: controlledHeatmap, onHeatmapChange, layers, expansionLayers = [] }: CitySceneProps) {
  const [localHeatmap, setLocalHeatmap] = useState(false);
  const heatmap = controlledHeatmap ?? localHeatmap;
  const setHeatmap = (value: boolean) => onHeatmapChange ? onHeatmapChange(value) : setLocalHeatmap(value);
  const [localLayers,setLocalLayers] = useState({buildings:true,roads:true,green:true,flood:false,air:false,sensors:true});
  const activeLayers = layers ?? localLayers;
  const [gisOpen,setGisOpen] = useState(false);
  const [toolsOpen,setToolsOpen] = useState(false);
  const [controlsHidden,setControlsHidden] = useState(false);
  const [showAllLabels,setShowAllLabels] = useState(false);
  const [searchQuery,setSearchQuery] = useState("");
  const [extraLayerState,setExtraLayerState] = useState<string[]>(expansionLayers);
  const [cameraReset,setCameraReset] = useState(0);
  const showBuildings = activeLayers.buildings ?? true;
  const showRoads = activeLayers.roads ?? true;
  const showGreen = activeLayers.green ?? true;
  const showDistricts = heatmap || (activeLayers.flood ?? false) || (activeLayers.air ?? false);
  const showSensors = activeLayers.sensors ?? true;
  const overlayMode: "risk" | "air" | "water" = activeLayers.air ? "air" : activeLayers.flood ? "water" : "risk";
  const toggleLayer = (key:string) => {
    if (["buildings","roads","green","flood","air","sensors"].includes(key)) {
      if (onLayerToggle) onLayerToggle(key as "buildings" | "roads" | "green" | "flood" | "air" | "sensors");
      else setLocalLayers(prev=>({...prev,[key]:!prev[key as keyof typeof prev]}));
    } else if (key === "traffic") setTrafficVisible(v=>!v);
    else setExtraLayerState(prev=>prev.includes(key)?prev.filter(v=>v!==key):[...prev,key]);
  };
  const [trafficVisible, setTrafficVisible] = useState(true);
  const [brainState, setBrainState] = useState<any>(null);
  const brainRevisionRef = useRef<number | null>(null);
  useEffect(() => {
    let mounted = true;
    const refreshBrain = async () => {
      try {
        const response = await fetch("https://neurogrid-ai-api.onrender.com/api/city-brain", { headers: { Accept: "application/json" } });
        if (!response.ok) return;
        const payload = await response.json();
        if (!mounted) return;
        const state = payload?.state;
        if (!state) return;
        setBrainState(payload);
        if (brainRevisionRef.current !== Number(payload.revision)) {
          brainRevisionRef.current = Number(payload.revision);
          setTrafficDensity(Math.max(.2, Math.min(.95, Number(state.traffic_index || 50) / 100)));
          setTrafficMode("adaptive");
          setEmergencyMode(Number(state.flood_risk || 0) >= 30 ? "flood" : state.emergency_corridor ? "fire" : "off");
          setNightMode(state.lighting_mode === "night_adaptive");
        }
      } catch { /* Keep the local 3D controls usable while the API is unavailable. */ }
    };
    refreshBrain();
    const interval = window.setInterval(refreshBrain, 5000);
    return () => { mounted = false; window.clearInterval(interval); };
  }, []);

  const [scene, setScene] = useState<TwinScene>("overview");
  const [nightMode, setNightMode] = useState(false);
  const [autoDayNight, setAutoDayNight] = useState(false);
  useEffect(() => { if (!autoDayNight) return; const cycle = window.setInterval(() => setNightMode(value => !value), 30000); return () => window.clearInterval(cycle); }, [autoDayNight]);
  const [trafficMode, setTrafficMode] = useState<TrafficMode>("adaptive");
  const [trafficDensity, setTrafficDensity] = useState(0.55);
  const [emergencyMode, setEmergencyMode] = useState<EmergencyMode>("off");
  const emergencyPriority = emergencyMode !== "off";
  const vehicleIncidentMode: EmergencyMode = emergencyMode === "off" && Boolean(brainState?.state?.vehicle_reroutes_active) ? "road" : emergencyMode;
  const [predictedTraffic, setPredictedTraffic] = useState<number | null>(null);
  const [forecastStatus, setForecastStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    let mounted = true;
    const loadTrafficForecast = async () => {
      try {
        const response = await fetch("https://neurogrid-ai-api.onrender.com/api/forecast/traffic?horizon=1", { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Forecast API ${response.status}`);
        const data = await response.json();
        const value = Number(data?.predictions?.[0]?.prediction);
        if (!Number.isFinite(value)) throw new Error("Forecast response is invalid");
        if (mounted) { setPredictedTraffic(value); setForecastStatus("ready"); }
      } catch {
        if (mounted) setForecastStatus("unavailable");
      }
    };
    loadTrafficForecast();
    const interval = window.setInterval(loadTrafficForecast, 60000);
    return () => { mounted = false; window.clearInterval(interval); };
  }, []);
  const emergencyRoute = useMemo(() => findSafeRoute(emergencyMode, predictedTraffic ?? 50), [emergencyMode, predictedTraffic]);
  const [osmVisible, setOsmVisible] = useState(false);
  const [asset, setAsset] = useState<CityAsset | null>(null);
  const [selectedRoad,setSelectedRoad] = useState<{name:string;direction:string}|null>(null);
  const [selectedBimAsset, setSelectedBimAsset] = useState<BIMAsset | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<any>(null);
  useEffect(() => { const sync = () => setFullScreen(Boolean(document.fullscreenElement)); document.addEventListener("fullscreenchange", sync); return () => document.removeEventListener("fullscreenchange", sync); }, []);
  const toggleFullScreen = async () => { try { if (!document.fullscreenElement) await shellRef.current?.requestFullscreen?.(); else await document.exitFullscreen?.(); } catch { setFullScreen(false); } };
  const chooseScene=(next:TwinScene)=>{setScene(next);if(next!=="bim")setSelectedBimAsset(null);if(next==="emergency"&&emergencyMode==="off")setEmergencyMode("fire");if(next==="traffic")setTrafficVisible(true);};
  const availableBuildings=BIM_ASSETS.filter(item=>item.name.toLowerCase().includes(searchQuery.trim().toLowerCase())).slice(0,7);
  const selectBuilding=(building:BIMAsset)=>{const nearest=districts.reduce((best,d)=>Math.hypot(d.x-building.x,d.z-building.z)<Math.hypot(best.x-building.x,best.z-building.z)?d:best,districts[0]);onSelect(nearest.id);setAsset(null);setSelectedRoad(null);setToolsOpen(false);setGisOpen(false);setSelectedBimAsset(building);setScene("bim");setSearchQuery(building.name);};
  const district=districts.find(item=>item.id===selectedId)||districts[0];
  const layerRows=[["buildings","Buildings"],["roads","Roads"],["green","Green spaces"],["flood","Water"],["underground","Underground"],["sensors","Sensors"],["power","Energy"],["traffic","Traffic"]];
  const layerEnabled=(key:string)=>key==="traffic"?trafficVisible:["buildings","roads","green","flood","air","sensors"].includes(key)?Boolean(activeLayers[key as keyof typeof activeLayers]):extraLayerState.includes(key);
  return <div ref={shellRef} className={"city-canvas city-scene-shell "+(controlsHidden?"controls-hidden":"")}>
    {!controlsHidden && <div className="city-primary-toolbar">
      <div className="city-mode-tabs" role="tablist" aria-label="City view modes">
        {[["overview","City Overview"],["traffic","Traffic"],["industrial","Infrastructure"],["bim","BIM"],["environment","Environment"],["emergency","Emergency"]].map(([key,label])=><button key={key} role="tab" aria-selected={scene===key} className={scene===key?"active":""} onClick={()=>chooseScene(key as TwinScene)}>{label}</button>)}
      </div>
      <div className="city-toolbar-actions">
        <button className={gisOpen?"active":""} onClick={()=>{setGisOpen(v=>!v);setToolsOpen(false);}}>Layers</button>
        <button className={toolsOpen?"active":""} onClick={()=>{setToolsOpen(v=>!v);setGisOpen(false);}}>Tools</button>
        <button onClick={()=>setShowAllLabels(v=>!v)} className={showAllLabels?"active":""}>Labels</button>
        <button onClick={()=>setCameraReset(v=>v+1)}>Reset view</button>
        <button onClick={toggleFullScreen}>{fullScreen?"Exit full screen":"Full screen"}</button>
        <button onClick={()=>setControlsHidden(true)} aria-label="Hide interface controls">Hide UI</button>
      </div>
    </div>}
    {controlsHidden && <button className="city-ui-reveal" onClick={()=>setControlsHidden(false)}>Show controls</button>}
    {!controlsHidden && gisOpen && <section className="city-flyout city-gis-panel" aria-label="GIS layers"><header><b>GIS layers</b><button onClick={()=>setGisOpen(false)}>×</button></header>{layerRows.map(([key,label])=><label key={key}><span>{label}</span><input type="checkbox" checked={layerEnabled(key)} onChange={()=>toggleLayer(key)}/></label>)}<p>Toggle spatial layers without leaving the 3D view.</p></section>}
    {!controlsHidden && toolsOpen && <section className="city-flyout city-tools-panel" aria-label="City tools"><header><b>City tools</b><button onClick={()=>setToolsOpen(false)}>×</button></header>
      <label className="city-search-label">Search building<input value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder="Name or asset…" /></label>
      {searchQuery.trim()&&<div className="city-search-results">{availableBuildings.map(item=><button key={item.id} onClick={()=>selectBuilding(item)}>{item.name}<small>{item.category}</small></button>)}{!availableBuildings.length&&<small>No matching BIM asset found.</small>}</div>}
      <label className="city-select-label">District<select value={selectedId} onChange={e=>onSelect(e.target.value)}>{districts.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="city-tool-toggle"><span>Risk heatmap</span><input type="checkbox" checked={heatmap} onChange={e=>setHeatmap(e.target.checked)}/></label>
      <label className="city-tool-toggle"><span>Night lighting</span><input type="checkbox" checked={nightMode} onChange={e=>setNightMode(e.target.checked)}/></label>
      <label className="city-tool-toggle"><span>Auto day / night</span><input type="checkbox" checked={autoDayNight} onChange={e=>setAutoDayNight(e.target.checked)}/></label>
      <label className="city-select-label">Traffic signals<select value={trafficMode} onChange={e=>setTrafficMode(e.target.value as TrafficMode)}><option value="adaptive">Adaptive AUTO</option><option value="east-west">East–west green</option><option value="north-south">North–south green</option></select></label>
      <label className="city-select-label">Traffic density<select value={trafficDensity.toFixed(2)} onChange={e=>setTrafficDensity(Number(e.target.value))}><option value=".2">Low</option><option value=".55">Medium</option><option value=".9">High</option></select></label>
      <label className="city-select-label">Incident mode<select value={emergencyMode} onChange={e=>setEmergencyMode(e.target.value as EmergencyMode)}><option value="off">No incident</option><option value="fire">Fire</option><option value="flood">Flood</option><option value="evacuation">Evacuation</option><option value="crowd">Crowd</option><option value="road">Road damage</option></select></label>
      <label className="city-tool-toggle"><span>OpenStreetMap context</span><input type="checkbox" checked={osmVisible} onChange={e=>setOsmVisible(e.target.checked)}/></label>
    </section>}
    <Canvas key={cameraReset} camera={{ position: [82, 92, 82], fov: 42 }} shadows dpr={[1, 1.75]} gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}>
      <SceneCamera scene={scene} focusAsset={scene==="bim"?selectedBimAsset:null} controlsRef={controlsRef} />
      {brainState && <Html position={[0,7.2,0]} center distanceFactor={34}><div className="scene-label">CITY BRAIN · REV {brainState.revision} · {brainState.state.active_scenario?.replace(/_/g," ").toUpperCase()}</div></Html>}
      {brainState && <>
        <Html position={[28,5.2,-16]} center distanceFactor={19}><div className="scene-label">ENERGY · {Math.round(brainState.state.energy_index)}% LOAD</div></Html>
        <Html position={[10,2.1,10]} center distanceFactor={18}><div className="scene-label">WATER · {Math.round(brainState.state.water_pressure)}% PRESSURE</div></Html>
        <Html position={[-20,4,20]} center distanceFactor={19}><div className="scene-label">NETWORK · {Math.round(brainState.state.network_health)}% HEALTH</div></Html>
      </>}


      <color attach="background" args={[nightMode ? "#07111e" : "#101a22"]} />
      <fog attach="fog" args={[nightMode ? "#07111e" : "#101a22", 105, 235]} />
      <ambientLight intensity={nightMode ? 0.28 : 0.85} />
      <hemisphereLight args={nightMode ? ["#263c62", "#101b22", .62] : ["#d5e7ed", "#24352f", 1.1]} />
      <directionalLight position={[18, 28, 12]} intensity={nightMode ? .42 : 2.15} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.00015} />
      <pointLight position={[-14, 12, -12]} intensity={nightMode ? 20 : 48} color="#5bbbd2" distance={48} />
      <Terrain />
      <MetropolitanDistrictNetwork districts={districts} showRoads={showRoads} showGreen={showGreen} />
      {expansionLayers.length > 0 && <ExpansionInfrastructure layers={Array.from(new Set([...expansionLayers,...extraLayerState]))} brainState={brainState} />}
      {showRoads && <RoadNetwork onSelectRoad={road=>{setSelectedBimAsset(null);setAsset(null);setToolsOpen(false);setGisOpen(false);setSelectedRoad(road);}} />}\n      <HospitalNode />
      <MetropolitanAmenities />
      <IndustrialZone />\n      <HelicopterAndHelipad />\n      <CrowdIncident active={emergencyMode === "crowd"} />\n      <RoadDamageOverlay active={emergencyMode === "road"} />\n      <WaterloggingOverlay active={emergencyMode === "flood"} />
      {showRoads && <WaterwayAndBridge />}\n      {/* Central park is rendered in the dedicated park parcel, not over the central road junction. */}\n      {showRoads && <CitywideMetroTransit districts={districts} />}
      <AlphaTwoStreetCharacter />
      {showRoads && <StreetFurniture />}
      {showGreen && <GreenSpaces />}
      {showBuildings && <BIMPortfolio districts={districts} selectedId={selectedId} onSelect={onSelect} onInspect={value=>{setAsset(null);setSelectedRoad(null);setToolsOpen(false);setGisOpen(false);setSelectedBimAsset(value);}} showAllLabels={showAllLabels} selectedAssetId={selectedBimAsset?.id||""} />}
      {scene === "bim" && selectedBimAsset && <BIMInterior asset={selectedBimAsset} />}
      {scene === "environment" && <group>{[-15,-5,5,15].map((x,i)=><mesh key={i} position={[x,4.5,8]}><sphereGeometry args={[1.2+i*.22,16,12]}/><meshBasicMaterial color={i%2?"#d6a75d":"#58a9bd"} transparent opacity={.12} depthWrite={false}/></mesh>)}<Html position={[0,8,8]} center distanceFactor={22}><div className="scene-label">AQI {brainState ? Math.round(brainState.state.aqi) : "--"} · FLOOD RISK {brainState ? Math.round(brainState.state.flood_risk) : "--"} · SIMULATED</div></Html></group>}

      {showDistricts && <DistrictOverlays districts={districts} selectedId={selectedId} onSelect={onSelect} mode={overlayMode} />}
      {showSensors && <SensorNetwork districts={districts} />}
      {trafficVisible && showRoads && <><MetropolitanTraffic districts={districts} density={trafficDensity} /><CityBusFleet districts={districts} density={trafficDensity} /><CityJunctionSignals districts={districts} /><TrafficSignals mode={trafficMode} emergencyPriority={emergencyPriority} density={trafficDensity} /><PedestrianCrossings density={trafficDensity} /><EmergencyAmbulance active={emergencyPriority} path={emergencyRoute} /></>}
      <EmergencyOverlay mode={emergencyMode} />
      {emergencyPriority && <EmergencyRouteLine path={emergencyRoute} />}
      <SelectableCityAssets onInspect={value=>{setSelectedBimAsset(null);setSelectedRoad(null);setToolsOpen(false);setGisOpen(false);setAsset(value);}} selectedId={asset?.id ?? ""} />
      {trafficVisible && <><AnimatedPeopleAndCycles /><DeliveryTrucks /><SchoolStudents /></>}
      {osmVisible && <OSMContext enabled={osmVisible} />}
      {nightMode && <Stars radius={75} depth={35} count={900} factor={3} saturation={0} fade speed={.25} />}
      <ContactShadows position={[8, -0.08, -8]} opacity={nightMode ? .2 : .32} scale={145} blur={2.5} far={35} />
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.075} minDistance={8} maxDistance={190} maxPolarAngle={Math.PI / 2.04} />
    </Canvas>
    {!controlsHidden && !toolsOpen && !gisOpen && <EmergencyPlannerPanel mode={emergencyMode} path={emergencyRoute} predictedTraffic={predictedTraffic} forecastStatus={forecastStatus} />}
    {!controlsHidden && selectedRoad && <div className="city-asset-details"><div className="asset-detail-head"><div><span className="asset-detail-kicker">ROAD NETWORK / {selectedRoad.direction.toUpperCase()}</span><h3>{selectedRoad.name}</h3><p>SPATIAL ASSET · SELECTED ROAD SEGMENT</p></div><button aria-label="Close road details" onClick={()=>setSelectedRoad(null)}>×</button></div><div className="asset-detail-status"><i /> TRAFFIC SIMULATION</div><p className="asset-detail-description">Traffic values are generated by the local digital-twin simulation and are not live vehicle telemetry.</p><div className="asset-detail-metrics"><div><span>Traffic load</span><b>{Math.round(trafficDensity*100)}%</b></div><div><span>Signal mode</span><b>{trafficMode.toUpperCase()}</b></div><div><span>Fleet</span><b>{Math.round(18+trafficDensity*22)} vehicles</b></div></div></div>}
    {!controlsHidden && selectedBimAsset && <div className="city-asset-details"><div className="asset-detail-head"><div><span className="asset-detail-kicker">IFC4 BIM · {selectedBimAsset.category.toUpperCase()}</span><h3>{selectedBimAsset.name}</h3><p>MODEL ELEMENT · {selectedBimAsset.id.toUpperCase()}</p></div><button aria-label="Close BIM details" onClick={() => setSelectedBimAsset(null)}>×</button></div><div className="asset-detail-status"><i /> BIM MASSING MODEL</div><div className="asset-detail-metrics"><div><span>Height</span><b>{selectedBimAsset.h.toFixed(1)} m</b></div><div><span>Footprint</span><b>{(selectedBimAsset.w*selectedBimAsset.d).toFixed(1)} m²</b></div><div><span>Floors (est.)</span><b>{Math.max(1,Math.round(selectedBimAsset.h/3.2))}</b></div></div></div>}{!controlsHidden && asset && <div className="city-asset-details"><div className="asset-detail-head"><div><span className="asset-detail-kicker">{asset.category.toUpperCase()}</span><h3>{asset.name}</h3><p>URBAN ASSET · {asset.id.toUpperCase()}</p></div><button aria-label="Close asset details" onClick={() => setAsset(null)}>×</button></div><div className="asset-detail-status"><i />{asset.status}</div><p className="asset-detail-description">{asset.description}</p><div className="asset-detail-metrics">{asset.metrics.map(([label,value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div></div>}
    {!controlsHidden && <div className="scene-legend"><span><i className="dot cyan" /> {SCENE_PRESETS[scene].label}</span><span>{nightMode ? "Night lighting" : "Day lighting"}</span><span><i className="dot cyan" /> Buildings & roads</span><span><i className="dot amber" /> Selected district</span><span><i className="dot" style={{ background: "#53d4a7" }} /> Animated traffic</span><span>Drag to orbit · Scroll to zoom · Select an asset</span></div>}
  </div>;
}
