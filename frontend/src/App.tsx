import { useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, ChevronDown, CircleHelp, CloudSun, Command, Cpu, Droplets, Gauge, Layers3, MapPinned, Maximize2, Menu, Radio, Search, Settings2, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar } from "recharts";
import CityScene from "./CityScene";

const districts = [
  { id: "central", name: "Central District", risk: 3, color: "#29b9d5", x: -7, z: -5, traffic: 72, air: 38, energy: 81, water: 64 },
  { id: "north", name: "North Quarter", risk: 2, color: "#29b9d5", x: 5, z: -7, traffic: 48, air: 29, energy: 67, water: 73 },
  { id: "east", name: "East Innovation", risk: 4, color: "#e4ad55", x: 8, z: 5, traffic: 86, air: 61, energy: 92, water: 58 },
  { id: "west", name: "West Residential", risk: 1, color: "#29b9d5", x: -7, z: 7, traffic: 34, air: 25, energy: 54, water: 69 }
];
const trend = Array.from({ length: 24 }, (_, i) => ({ time: String(i).padStart(2, "0") + ":00", traffic: 34 + Math.sin(i / 3) * 18 + (i > 7 && i < 11 ? 27 : 0) + (i > 16 && i < 20 ? 22 : 0), energy: 48 + Math.cos(i / 4) * 12 + (i > 17 ? 16 : 0), pollution: 22 + Math.sin(i / 5) * 9 + (i > 7 && i < 12 ? 12 : 0) }));
const format = (n: number) => Math.round(n).toLocaleString("en-IN");

function Metric({ icon: Icon, label, value, unit, change, positive }: any) {
  return <div className="metric-card">
    <div className="metric-top"><span className="metric-icon"><Icon size={17} /></span><span className="metric-change">{positive ? <ArrowDownRight size={13}/> : <ArrowUpRight size={13}/>} {change}</span></div>
    <div className="metric-label">{label}</div><div className="metric-value">{value}<small>{unit}</small></div>
  </div>;
}

export default function App() {
  const [selected, setSelected] = useState("central");
  const [section, setSection] = useState("Overview");
  const [trafficBoost, setTrafficBoost] = useState(0);
  const [energyBoost, setEnergyBoost] = useState(0);
  const [simulation, setSimulation] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const district = useMemo(() => districts.find(d => d.id === selected)!, [selected]);
  const chartData = trend.map(d => ({ ...d, traffic: Math.min(100, d.traffic + trafficBoost), energy: Math.min(100, d.energy + energyBoost) }));

  return <div className="app-shell">
    <aside className={mobileNav ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark"><Layers3 size={21}/></div><div><b>NEUROGRID</b><small>URBAN INTELLIGENCE</small></div></div>
      <div className="workspace"><div className="workspace-icon"><Building2 size={17}/></div><div><b>Metro City Alpha</b><small>DEMO ENVIRONMENT</small></div><ChevronDown size={15}/></div>
      <div className="nav-caption">PLATFORM</div>
      {["Overview", "City Digital Twin", "Mobility", "Environment", "Energy & Water", "AI Forecasts", "Scenario Lab"].map((item, i) => {
        const Icon = [Gauge, Layers3, MapPinned, CloudSun, Zap, Sparkles, Cpu][i];
        return <button className={section === item ? "nav-item active" : "nav-item"} key={item} onClick={() => { setSection(item); setMobileNav(false); }}><Icon size={17}/><span>{item}</span>{item === "AI Forecasts" && <i className="nav-new">AI</i>}</button>;
      })}
      <div className="sidebar-bottom"><div className="system-status"><span className="pulse-dot"/> All demo services operational</div><div className="profile"><div className="avatar">NG</div><div><b>City Operations</b><small>Administrator</small></div><Settings2 size={17}/></div></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(!mobileNav)}><Menu size={19}/></button><div className="breadcrumb">Workspace <span>/</span> <b>{section}</b></div><div className="top-actions"><div className="live-indicator"><span className="pulse-dot"/> SIMULATION STREAM</div><button className="icon-btn"><Search size={18}/></button><button className="icon-btn notification"><Bell size={18}/><i/></button><div className="top-avatar">NG</div></div></header>

      <div className="page-content">
        <div className="page-heading"><div><div className="eyebrow"><span/> SMART CITY DIGITAL TWIN <span className="version">PLATFORM 1.0</span></div><h1>{section === "Overview" ? "City intelligence, in real time." : section}</h1><p>Unified operational visibility across mobility, environment and urban utilities.</p></div><button className="date-button"><Radio size={15}/> Live demo feed <ChevronDown size={14}/></button></div>

        <div className="metric-grid">
          <Metric icon={Activity} label="Mobility index" value={format(68 + trafficBoost * .25)} unit="/100" change="4.2%" positive />
          <Metric icon={CloudSun} label="Air quality index" value="42" unit=" AQI" change="2.1%" positive />
          <Metric icon={Zap} label="Energy demand" value={format(8.42 + energyBoost * .04)} unit=" MW" change="6.8%" positive={false}/>
          <Metric icon={Droplets} label="Water network" value="96.4" unit="%" change="1.3%" positive />
        </div>

        <div className="content-grid">
          <section className="panel twin-panel">
            <div className="panel-header"><div><div className="panel-kicker">SPATIAL OPERATIONS</div><h2>Interactive city twin</h2></div><div className="panel-tools"><span className="mini-live"><i/> DEMO STREAM</span><button className="icon-btn"><Maximize2 size={16}/></button></div></div>
            <CityScene districts={districts} selectedId={selected} onSelect={setSelected}/>
            <div className="district-strip">{districts.map(d => <button key={d.id} className={selected === d.id ? "district-chip selected" : "district-chip"} onClick={() => setSelected(d.id)}><span style={{ background: d.color }}/>{d.name}</button>)}</div>
          </section>

          <section className="panel district-panel">
            <div className="panel-header"><div><div className="panel-kicker">DISTRICT INTELLIGENCE</div><h2>{district.name}</h2></div><span className="risk-badge">{district.risk <= 2 ? "LOW RISK" : district.risk === 3 ? "MODERATE" : "ELEVATED"}</span></div>
            <div className="district-score"><div><span>Composite pressure score</span><strong>{format((district.traffic + district.energy + district.air) / 3)}</strong></div><div className="score-ring"><span>{district.risk}/5</span><small>risk</small></div></div>
            {[["Traffic load", district.traffic + trafficBoost, "#39c8e2"], ["Air quality pressure", district.air, "#d4a75f"], ["Energy utilization", district.energy + energyBoost, "#a88af2"], ["Water capacity", district.water, "#55b9a4"]].map(([label, value, color]: any) => <div className="bar-metric" key={label}><div><span>{label}</span><b>{format(value)}%</b></div><div className="bar-track"><i style={{ width: Math.min(100, value) + "%", background: color }}/></div></div>)}
            <div className="insight-box"><Sparkles size={16}/><div><b>AI operational insight</b><p>{district.risk >= 4 ? "Elevated mobility and energy pressure detected. Review peak-hour demand and dispatch options." : "District operating within expected demo thresholds. Continue monitoring peak-hour patterns."}</p></div></div>
          </section>
        </div>

        <div className="lower-grid">
          <section className="panel chart-panel"><div className="panel-header"><div><div className="panel-kicker">24-HOUR SIGNAL HISTORY</div><h2>Urban systems performance</h2></div><span className="chart-unit">INDEXED VALUES</span></div><div className="chart-legend"><span><i className="legend-line cyan"/> Mobility</span><span><i className="legend-line purple"/> Energy</span><span><i className="legend-line amber"/> Pollution</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="traffic" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#36c8e3" stopOpacity={0.25}/><stop offset="100%" stopColor="#36c8e3" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#1c3445" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{ fill: "#7890a2", fontSize: 10 }} interval={3}/><YAxis tick={{ fill: "#7890a2", fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: "#102234", border: "1px solid #254256", borderRadius: 10, color: "#e6f3fa" }}/><Area type="monotone" dataKey="traffic" stroke="#36c8e3" fill="url(#traffic)" strokeWidth={2} name="Mobility"/><Area type="monotone" dataKey="energy" stroke="#a88af2" fill="transparent" strokeWidth={2} name="Energy"/><Area type="monotone" dataKey="pollution" stroke="#d4a75f" fill="transparent" strokeWidth={2} name="Pollution"/></AreaChart></ResponsiveContainer></div></section>
          <section className="panel scenario-panel"><div className="panel-header"><div><div className="panel-kicker">DECISION SUPPORT</div><h2>Scenario lab</h2></div><span className="beta-tag">WHAT-IF</span></div><p className="scenario-copy">Adjust demand assumptions to explore their effect on district operating pressure.</p><div className="scenario-control"><div><label>Traffic demand shift</label><b>{trafficBoost > 0 ? "+" : ""}{trafficBoost}%</b></div><input type="range" min="-20" max="30" value={trafficBoost} onChange={e => { setTrafficBoost(Number(e.target.value)); setSimulation(true); }}/></div><div className="scenario-control"><div><label>Energy demand shift</label><b>{energyBoost > 0 ? "+" : ""}{energyBoost}%</b></div><input type="range" min="-20" max="30" value={energyBoost} onChange={e => { setEnergyBoost(Number(e.target.value)); setSimulation(true); }}/></div><div className="scenario-result"><div><span>Projected district pressure</span><strong>{format(Math.min(100, (district.traffic + trafficBoost + district.energy + energyBoost + district.air) / 3))}<small>/100</small></strong></div><span className={simulation ? "simulation-tag active" : "simulation-tag"}>{simulation ? "SCENARIO ACTIVE" : "BASELINE"}</span></div><button className="reset-button" onClick={() => { setTrafficBoost(0); setEnergyBoost(0); setSimulation(false); }}>Reset to baseline</button></section>
        </div>

        <footer className="footer"><span><ShieldCheck size={14}/> DEMONSTRATION ENVIRONMENT · NOT A LIVE MUNICIPAL CONTROL SYSTEM</span><span>NEUROGRID AI <b>•</b> URBAN INTELLIGENCE</span></footer>
      </div>
    </main>
  </div>;
}