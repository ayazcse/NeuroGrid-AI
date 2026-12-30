import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, ChevronDown, CircleHelp, CloudSun, Command, Cpu, Droplets, Gauge, Layers3, MapPinned, Maximize2, Menu, Radio, Search, Settings2, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart, BarChart, Bar } from "recharts";
import CityScene from "./CityScene";

const districts = [
  { id: "central", name: "Central District", risk: 3, color: "#29b9d5", x: -7, z: -5, traffic: 72, air: 38, energy: 81, water: 64 },
  { id: "north", name: "North Quarter", risk: 2, color: "#29b9d5", x: 5, z: -7, traffic: 48, air: 29, energy: 67, water: 73 },
  { id: "east", name: "East Innovation", risk: 4, color: "#e4ad55", x: 8, z: 5, traffic: 86, air: 61, energy: 92, water: 58 },
  { id: "west", name: "West Residential", risk: 1, color: "#29b9d5", x: -7, z: 7, traffic: 34, air: 25, energy: 54, water: 69 }
];
const trend = Array.from({ length: 24 }, (_, i) => ({ time: String(i).padStart(2, "0") + ":00", traffic: 34 + Math.sin(i / 3) * 18 + (i > 7 && i < 11 ? 27 : 0) + (i > 16 && i < 20 ? 22 : 0), energy: 48 + Math.cos(i / 4) * 12 + (i > 17 ? 16 : 0), pollution: 22 + Math.sin(i / 5) * 9 + (i > 7 && i < 12 ? 12 : 0) }));
const format = (n: number) => Math.round(n).toLocaleString("en-IN");
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
type TelemetryPoint = { timestamp: string; traffic_index: number; energy_index: number; pollution_index: number };
type Anomaly = { timestamp: string; metric: string; observed: number; baseline_median: number; robust_z_score: number; severity: string };
async function apiGet<T,>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json() as Promise<T>;
}

function Metric({ icon: Icon, label, value, unit, change, positive }: any) {
  return <div className="metric-card">
    <div className="metric-top"><span className="metric-icon"><Icon size={17} /></span><span className="metric-change">{positive ? <ArrowDownRight size={13}/> : <ArrowUpRight size={13}/>} {change}</span></div>
    <div className="metric-label">{label}</div><div className="metric-value">{value}<small>{unit}</small></div>
  </div>;
}


function OperationalWorkspace({ section, districts, selected, onSelect, trafficBoost, energyBoost, setTrafficBoost, setEnergyBoost }: any) {
  const [metric, setMetric] = useState("traffic");
  const [horizon, setHorizon] = useState(24);
  const [forecast, setForecast] = useState<any[]>([]);
  const [forecastNote, setForecastNote] = useState("");
  const [telemetryRows, setTelemetryRows] = useState<any[]>([]);
  const [simulationResult, setSimulationResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const district = districts.find((d: any) => d.id === selected) || districts[0];
  useEffect(() => {
    let active = true;
    if (section === "AI Forecasts") {
      apiGet<any>(`/api/forecast/${metric}?horizon=${horizon}`).then(data => { if (active) { setForecast(data.predictions || []); setForecastNote(data.note || ""); setError(""); } }).catch(() => { if (active) setError("Forecast API is unavailable. Please retry when the backend is online."); });
    }
    if (["Mobility", "Environment", "Energy & Water"].includes(section)) {
      const id = section === "Mobility" ? "traffic" : section === "Environment" ? "pollution" : "energy";
      apiGet<any>(`/api/telemetry?points=48&district_id=${selected}`).then(data => { if (active) setTelemetryRows(data.data || []); }).catch(() => { if (active) setError("Telemetry API unavailable. Showing the district reference profile."); });
    }
    return () => { active = false; };
  }, [section, metric, horizon, selected]);
  const runScenario = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_BASE}/api/simulate`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ district_id: selected, traffic_delta: trafficBoost, energy_delta: energyBoost, horizon_hours: 24 }) });
      if (!response.ok) throw new Error("Simulation request failed");
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      setSimulationResult(data);
    } catch (e: any) { setError(e.message || "Could not run scenario."); }
    finally { setBusy(false); }
  };
  const values = telemetryRows.map((p: any, i: number) => ({ time: new Date(p.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }), traffic: p.traffic_index, energy: p.energy_index, pollution: p.pollution_index, sequence: i + 1 }));
  const titleMap: Record<string,string> = { "City Digital Twin": "Spatial command view", "Mobility": "Movement & network performance", "Environment": "Environmental conditions", "Energy & Water": "Utility network operations", "AI Forecasts": "Predictive outlook", "Scenario Lab": "What-if planning workspace" };
  const introMap: Record<string,string> = { "City Digital Twin": "Explore the urban fabric, select districts and inspect spatial layers.", "Mobility": "Review generated mobility signals for the selected district.", "Environment": "Track air-quality pressure and environmental telemetry.", "Energy & Water": "Monitor utility demand and network capacity indicators.", "AI Forecasts": "Explore baseline projections across a configurable planning horizon.", "Scenario Lab": "Change demand assumptions and submit them to the simulation API." };
  return <section className="workspace-view">
    <div className="workspace-intro"><div><div className="panel-kicker">OPERATIONS WORKSPACE / {section.toUpperCase()}</div><h2>{titleMap[section]}</h2><p>{introMap[section]}</p></div><span className="data-source-tag">SYNTHETIC DEMO DATA</span></div>
    {error && <div className="api-notice">{error}</div>}
    {section === "City Digital Twin" && <div className="panel"><div className="panel-header"><div><div className="panel-kicker">GEOSPATIAL VIEWPORT</div><h2>Interactive 3D city model</h2></div><span className="data-source-tag">GIS LAYERS AVAILABLE</span></div><CityScene districts={districts} selectedId={selected} onSelect={onSelect}/><div className="district-strip">{districts.map((d: any) => <button key={d.id} className={selected === d.id ? "district-chip selected" : "district-chip"} onClick={() => onSelect(d.id)}>{d.name}</button>)}</div></div>}
    {section === "Mobility" && <><div className="workspace-kpis"><div className="panel"><span>District traffic load</span><strong>{district.traffic}%</strong><small>Reference demand index</small></div><div className="panel"><span>Mobility index</span><strong>{Math.max(0, Math.min(100, 100 - district.traffic + 22))}</strong><small>Higher indicates smoother movement</small></div><div className="panel"><span>Scenario adjustment</span><strong>{trafficBoost > 0 ? "+" : ""}{trafficBoost}%</strong><small>Current what-if input</small></div></div><div className="panel"><div className="panel-header"><div><div className="panel-kicker">TELEMETRY SERIES</div><h2>Traffic intensity · last 48 samples</h2></div></div><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval="7"/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Area dataKey="traffic" name="Traffic index" stroke="#51bfd0" fill="#51bfd0" fillOpacity={0.13}/></AreaChart></ResponsiveContainer></div></div></>}
    {section === "Environment" && <><div className="workspace-kpis"><div className="panel"><span>Air quality pressure</span><strong>{district.air}</strong><small>Illustrative index / 100</small></div><div className="panel"><span>Pollution signal</span><strong>{values.length ? Math.round(values.reduce((a:number,b:any)=>a+b.pollution,0)/values.length) : 34}</strong><small>48-point telemetry mean</small></div><div className="panel"><span>District</span><strong className="kpi-text">{district.name}</strong><small>Selected monitoring area</small></div></div><div className="panel"><div className="panel-kicker">ENVIRONMENTAL TELEMETRY</div><h2>Pollution signal history</h2><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval="7"/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Line dataKey="pollution" name="Pollution index" stroke="#d4a75f" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></div></div></>}
    {section === "Energy & Water" && <><div className="workspace-kpis"><div className="panel"><span>Energy utilization</span><strong>{district.energy}%</strong><small>District reference load</small></div><div className="panel"><span>Water network capacity</span><strong>{district.water}%</strong><small>Available capacity</small></div><div className="panel"><span>Energy demand shift</span><strong>{energyBoost > 0 ? "+" : ""}{energyBoost}%</strong><small>Scenario input</small></div></div><div className="panel"><div className="panel-kicker">UTILITY TELEMETRY</div><h2>Energy demand signal</h2><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval="7"/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Area dataKey="energy" name="Energy index" stroke="#a88af2" fill="#a88af2" fillOpacity={0.13}/></AreaChart></ResponsiveContainer></div></div></>}
    {section === "AI Forecasts" && <><div className="panel forecast-toolbar"><label>Forecast metric <select value={metric} onChange={e=>setMetric(e.target.value)}><option value="traffic">Traffic</option><option value="energy">Energy</option><option value="pollution">Pollution</option></select></label><label>Horizon <select value={horizon} onChange={e=>setHorizon(Number(e.target.value))}><option value={12}>12 hours</option><option value={24}>24 hours</option><option value={48}>48 hours</option><option value={72}>72 hours</option></select></label></div><div className="panel"><div className="panel-header"><div><div className="panel-kicker">SEASONAL BASELINE MODEL</div><h2>{metric[0].toUpperCase()+metric.slice(1)} forecast · {horizon} steps</h2></div><span className="data-source-tag">MODEL: DEMO BASELINE</span></div><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={forecast}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="step" tick={{fill:"#8298a6",fontSize:10}}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Line dataKey="prediction" name="Predicted index" stroke="#6ac8d4" strokeWidth={2.5} dot={false}/></LineChart></ResponsiveContainer></div><p className="forecast-note">{forecastNote}</p></div></>}
    {section === "Scenario Lab" && <div className="panel scenario-workspace"><div className="panel-kicker">SCENARIO INPUTS</div><h2>{district.name}</h2><p className="scenario-copy">Adjust demand and run the backend simulation. Values are bounded by the API.</p><div className="scenario-control"><div><label>Traffic demand shift</label><b>{trafficBoost > 0 ? "+" : ""}{trafficBoost}%</b></div><input type="range" min="-50" max="100" value={trafficBoost} onChange={e=>{setTrafficBoost(Number(e.target.value));setSimulationResult(null);}}/></div><div className="scenario-control"><div><label>Energy demand shift</label><b>{energyBoost > 0 ? "+" : ""}{energyBoost}%</b></div><input type="range" min="-50" max="100" value={energyBoost} onChange={e=>{setEnergyBoost(Number(e.target.value));setSimulationResult(null);}}/></div><div className="forecast-toolbar"><button className="primary-action" disabled={busy} onClick={runScenario}>{busy ? "Running simulation…" : "Run scenario simulation"}</button><button className="reset-button" onClick={()=>{setTrafficBoost(0);setEnergyBoost(0);setSimulationResult(null);}}>Reset inputs</button></div>{simulationResult && <div className="scenario-result"><div><span>Projected district pressure</span><strong>{simulationResult.projected_pressure_score}<small>/100</small></strong><p>{simulationResult.interpretation}</p></div><span className="simulation-tag active">API RESULT · {simulationResult.horizon_hours}H</span></div>}</div>}
  </section>;
}

export default function App() {
  const [selected, setSelected] = useState("central");
  const [section, setSection] = useState("Overview");
  const [trafficBoost, setTrafficBoost] = useState(0);
  const [energyBoost, setEnergyBoost] = useState(0);
  const [simulation, setSimulation] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [apiSummary, setApiSummary] = useState<any>(null);
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [riskData, setRiskData] = useState<any>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const district = useMemo(() => districts.find(d => d.id === selected)!, [selected]);
  useEffect(() => {
    let active = true;
    Promise.all([apiGet<any>("/api/analytics/summary"), apiGet<{ data: TelemetryPoint[] }>("/api/telemetry?points=24"), apiGet<{ findings: Anomaly[] }>("/api/anomalies?points=48")])
      .then(([summary, signals, anomalyResult]) => { if (!active) return; setApiSummary(summary); setTelemetry(signals.data || []); setAnomalies(anomalyResult.findings || []); setApiStatus("online"); })
      .catch(() => { if (active) setApiStatus("offline"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true; setRiskLoading(true);
    apiGet<any>(`/api/risk-score/${selected}`).then(data => { if (active) setRiskData(data); }).catch(() => { if (active) setRiskData(null); }).finally(() => { if (active) setRiskLoading(false); });
    return () => { active = false; };
  }, [selected]);
  const chartData = (telemetry.length ? telemetry.map(point => ({ time: new Date(point.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }), traffic: point.traffic_index, energy: point.energy_index, pollution: point.pollution_index })) : trend).map(d => ({ ...d, traffic: Math.min(100, d.traffic + trafficBoost), energy: Math.min(100, d.energy + energyBoost) }));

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
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(!mobileNav)}><Menu size={19}/></button><div className="breadcrumb">Workspace <span>/</span> <b>{section}</b></div><div className="top-actions"><div className="live-indicator"><span className="pulse-dot"/> {apiStatus === "online" ? "API CONNECTED" : apiStatus === "checking" ? "CONNECTING API" : "DEMO FALLBACK"}</div><button className="icon-btn"><Search size={18}/></button><button className="icon-btn notification"><Bell size={18}/><i/></button><div className="top-avatar">NG</div></div></header>

      <div className="page-content">
        <div className="page-heading"><div><div className="eyebrow"><span/> SMART CITY DIGITAL TWIN <span className="version">PLATFORM 1.0</span></div><h1>{section === "Overview" ? "City intelligence, in real time." : section}</h1><p>Unified operational visibility across mobility, environment and urban utilities.</p></div><button className="date-button"><Radio size={15}/> Live demo feed <ChevronDown size={14}/></button></div>

        {section !== "Overview" && <OperationalWorkspace section={section} districts={districts} selected={selected} onSelect={setSelected} trafficBoost={trafficBoost} energyBoost={energyBoost} setTrafficBoost={setTrafficBoost} setEnergyBoost={setEnergyBoost} />}\n        {section === "Overview" && <>\n        <div className="metric-grid">
          <Metric icon={Activity} label="Mobility index" value={format((apiSummary?.mobility_index ?? 68) + trafficBoost * .25)} unit="/100" change="API" positive />
          <Metric icon={CloudSun} label="Air quality index" value={format(apiSummary?.air_quality_index ?? 42)} unit=" AQI" change="API" positive />
          <Metric icon={Zap} label="Energy demand" value={format((apiSummary?.energy_demand_mw ?? 8.42) + energyBoost * .04)} unit=" MW" change="API" positive={false}/>
          <Metric icon={Droplets} label="Water network" value={format(apiSummary?.water_network_capacity_pct ?? 96.4)} unit="%" change="API" positive />
        </div>

        <div className="content-grid">
          <section className="panel twin-panel">
            <div className="panel-header"><div><div className="panel-kicker">SPATIAL OPERATIONS</div><h2>Interactive city twin</h2></div><div className="panel-tools"><span className="mini-live"><i/> DEMO STREAM</span><button className="icon-btn"><Maximize2 size={16}/></button></div></div>
            <CityScene districts={districts} selectedId={selected} onSelect={setSelected}/>
            <div className="district-strip">{districts.map(d => <button key={d.id} className={selected === d.id ? "district-chip selected" : "district-chip"} onClick={() => setSelected(d.id)}><span style={{ background: d.color }}/>{d.name}</button>)}</div>
          </section>

          <section className="panel district-panel">
            <div className="panel-header"><div><div className="panel-kicker">DISTRICT INTELLIGENCE</div><h2>{district.name}</h2></div><span className="risk-badge">{riskLoading ? "SCORING…" : (riskData?.risk_band || (district.risk <= 2 ? "LOW" : district.risk === 3 ? "MODERATE" : "HIGH")).toUpperCase()}</span></div>
            <div className="district-score"><div><span>Composite pressure score</span><strong>{riskData ? format(riskData.risk_score) : format((district.traffic + district.energy + district.air) / 3)}</strong></div><div className="score-ring"><span>{riskData ? format(riskData.risk_score) : `${district.risk}/5`}</span><small>risk score</small></div></div>
            {[["Traffic load", district.traffic + trafficBoost, "#39c8e2"], ["Air quality pressure", district.air, "#d4a75f"], ["Energy utilization", district.energy + energyBoost, "#a88af2"], ["Water capacity", district.water, "#55b9a4"]].map(([label, value, color]: any) => <div className="bar-metric" key={label}><div><span>{label}</span><b>{format(value)}%</b></div><div className="bar-track"><i style={{ width: Math.min(100, value) + "%", background: color }}/></div></div>)}
            <div className="insight-box"><Sparkles size={16}/><div><b>AI operational insight</b><p>{district.risk >= 4 ? "Elevated mobility and energy pressure detected. Review peak-hour demand and dispatch options." : "District operating within expected demo thresholds. Continue monitoring peak-hour patterns."}</p></div></div>
          </section>
        </div>

        <div className="lower-grid">
          <section className="panel chart-panel"><div className="panel-header"><div><div className="panel-kicker">24-HOUR SIGNAL HISTORY</div><h2>Urban systems performance</h2></div><span className="chart-unit">INDEXED VALUES</span></div><div className="chart-legend"><span><i className="legend-line cyan"/> Mobility</span><span><i className="legend-line purple"/> Energy</span><span><i className="legend-line amber"/> Pollution</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="traffic" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#36c8e3" stopOpacity={0.25}/><stop offset="100%" stopColor="#36c8e3" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#1c3445" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{ fill: "#7890a2", fontSize: 10 }} interval={3}/><YAxis tick={{ fill: "#7890a2", fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: "#102234", border: "1px solid #254256", borderRadius: 10, color: "#e6f3fa" }}/><Area type="monotone" dataKey="traffic" stroke="#36c8e3" fill="url(#traffic)" strokeWidth={2} name="Mobility"/><Area type="monotone" dataKey="energy" stroke="#a88af2" fill="transparent" strokeWidth={2} name="Energy"/><Area type="monotone" dataKey="pollution" stroke="#d4a75f" fill="transparent" strokeWidth={2} name="Pollution"/></AreaChart></ResponsiveContainer></div></section>
          <section className="panel scenario-panel"><div className="panel-header"><div><div className="panel-kicker">DECISION SUPPORT</div><h2>Scenario lab</h2></div><span className="beta-tag">WHAT-IF</span></div><p className="scenario-copy">Adjust demand assumptions to explore their effect on district operating pressure.</p><div className="scenario-control"><div><label>Traffic demand shift</label><b>{trafficBoost > 0 ? "+" : ""}{trafficBoost}%</b></div><input type="range" min="-20" max="30" value={trafficBoost} onChange={e => { setTrafficBoost(Number(e.target.value)); setSimulation(true); }}/></div><div className="scenario-control"><div><label>Energy demand shift</label><b>{energyBoost > 0 ? "+" : ""}{energyBoost}%</b></div><input type="range" min="-20" max="30" value={energyBoost} onChange={e => { setEnergyBoost(Number(e.target.value)); setSimulation(true); }}/></div><div className="scenario-result"><div><span>Projected district pressure</span><strong>{format(Math.min(100, (district.traffic + trafficBoost + district.energy + energyBoost + district.air) / 3))}<small>/100</small></strong></div><span className={simulation ? "simulation-tag active" : "simulation-tag"}>{simulation ? "SCENARIO ACTIVE" : "BASELINE"}</span></div><button className="reset-button" onClick={() => { setTrafficBoost(0); setEnergyBoost(0); setSimulation(false); }}>Reset to baseline</button></section>
        </div>

        <div className="insights-grid">
          <section className="panel anomaly-panel">
            <div className="panel-header"><div><div className="panel-kicker">MACHINE-ASSISTED MONITORING</div><h2>AI anomaly detection</h2></div><span className="beta-tag">{apiStatus === "online" ? `${anomalies.length} FINDINGS` : "DEMO MODE"}</span></div>
            <p className="scenario-copy">Robust median-absolute-deviation screening across generated city telemetry. Findings are illustrative, not verified sensor incidents.</p>
            {apiStatus === "offline" && <div className="api-notice">Backend unavailable. Showing built-in demonstration data. Start FastAPI or configure VITE_API_URL to enable API insights.</div>}
            {apiStatus === "online" && anomalies.length === 0 && <div className="empty-insight">No observations crossed the current anomaly threshold.</div>}
            {anomalies.slice(0, 5).map((item, index) => <div className="anomaly-row" key={`${item.timestamp}-${item.metric}-${index}`}>
              <span className={item.severity === "high" ? "anomaly-severity high" : "anomaly-severity"}>{item.severity.toUpperCase()}</span>
              <div className="anomaly-main"><b>{item.metric.replace("_index", "").replace("_", " ")}</b><small>{new Date(item.timestamp).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small></div>
              <div className="anomaly-value"><b>{item.observed.toFixed(1)}</b><small>Z {item.robust_z_score.toFixed(2)}</small></div>
            </div>)}
          </section>
          <section className="panel risk-drivers-panel">
            <div className="panel-header"><div><div className="panel-kicker">EXPLAINABLE AI</div><h2>District risk drivers</h2></div><span className="beta-tag">WEIGHTED INDEX</span></div>
            <p className="scenario-copy">{district.name} · Transparent component contribution to the district risk score.</p>
            {riskData?.top_pressure_drivers?.map((driver: any) => <div className="bar-metric" key={driver.component}><div><span>{driver.component.replace("_", " ")}</span><b>{driver.weighted_contribution.toFixed(1)} pts</b></div><div className="bar-track"><i style={{ width: `${Math.min(100, driver.weighted_contribution * 2.5)}%`, background: "#55c8dc" }}/></div></div>)}
            {!riskData && <div className="empty-insight">{riskLoading ? "Calculating district risk…" : "Risk API unavailable; using local demo profile."}</div>}
            <div className="api-footnote">Method: explainable_weighted_index_v1 · Synthetic demo data</div>
          </section>
        </div>
        <footer className="footer"><span><ShieldCheck size={14}/> DEMONSTRATION ENVIRONMENT · NOT A LIVE MUNICIPAL CONTROL SYSTEM</span><span>NEUROGRID AI <b>•</b> URBAN INTELLIGENCE</span></footer>\n        </>}
      </div>
    </main>
  </div>;
}