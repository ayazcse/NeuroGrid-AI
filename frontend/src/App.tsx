import { lazy, Suspense, useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, ChevronDown, CircleHelp, CloudSun, Command, Cpu, Droplets, Gauge, Layers3, MapPinned, Maximize2, Menu, Radio, Search, Settings2, ShieldCheck, Sparkles, Zap, Car, Leaf, Thermometer, Train, Waves, CheckCircle2, BrainCircuit } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart, BarChart, Bar } from "recharts";
const CityScene = lazy(() => import("./CityScene"));
const CityBrainWorkspace = lazy(() => import("./CityBrainWorkspace"));
const TwinExpansionWorkspace = lazy(() => import("./TwinExpansionWorkspace"));

const districts = [
  { id: "central", name: "Central Business District", risk: 3, color: "#29b9d5", x: 0, z: 0, traffic: 72, air: 38, energy: 81, water: 64 },
  { id: "north", name: "North Residential Quarter", risk: 2, color: "#29b9d5", x: 0, z: -52, traffic: 48, air: 29, energy: 67, water: 73 },
  { id: "east", name: "East Innovation & Technology", risk: 4, color: "#e4ad55", x: 52, z: 0, traffic: 86, air: 61, energy: 92, water: 58 },
  { id: "west", name: "West Residential Quarter", risk: 1, color: "#29b9d5", x: -52, z: 0, traffic: 34, air: 25, energy: 54, water: 69 },
  { id: "south", name: "South Commercial District", risk: 3, color: "#d4a75f", x: 0, z: 52, traffic: 67, air: 42, energy: 76, water: 62 },
  { id: "civic", name: "Civic & Government District", risk: 2, color: "#29b9d5", x: -38, z: -38, traffic: 41, air: 31, energy: 63, water: 71 },
  { id: "health", name: "Healthcare District", risk: 2, color: "#29b9d5", x: 44, z: 38, traffic: 59, air: 34, energy: 88, water: 79 },
  { id: "education", name: "Education & Research District", risk: 1, color: "#29b9d5", x: -44, z: 42, traffic: 38, air: 24, energy: 61, water: 74 },
  { id: "industrial", name: "Industrial & Logistics District", risk: 4, color: "#e4ad55", x: 68, z: -34, traffic: 81, air: 68, energy: 94, water: 49 },
  { id: "green", name: "Green & Recreation District", risk: 1, color: "#29b9d5", x: 38, z: -68, traffic: 26, air: 18, energy: 39, water: 86 }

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


function OperationalWorkspace({ section, districts, selected, onSelect, heatmap, handleHeatmapChange, layers, setLayer, trafficBoost, energyBoost, setTrafficBoost, setEnergyBoost, apiStatus, storageStatus, liveFeedStatus }: any) {
  const [metric, setMetric] = useState("traffic");
  const [horizon, setHorizon] = useState(24);
  const [forecast, setForecast] = useState<any[]>([]);
  const [forecastNote, setForecastNote] = useState("");
  const [forecastEvaluation, setForecastEvaluation] = useState<any>(null);
  const [forecastModel, setForecastModel] = useState("");
  const [insights, setInsights] = useState<any>(null);
  const [uploadedAnalysis, setUploadedAnalysis] = useState<any>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [telemetryRows, setTelemetryRows] = useState<any[]>([]);
  const [simulationResult, setSimulationResult] = useState<any>(null);
  const [automationThresholds, setAutomationThresholds] = useState({ traffic: 70, energy: 75, pollution: 50 });
  const [automationResult, setAutomationResult] = useState<any>(null);
  const [automationBusy, setAutomationBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const district = districts.find((d: any) => d.id === selected) || districts[0];
  useEffect(() => {
    let active = true;
    if (section === "AI Forecasts") {
      apiGet<any>(`/api/forecast/${metric}?horizon=${horizon}`).then(data => { if (active) { setForecast(data.predictions || []); setForecastNote(data.note || ""); setForecastEvaluation(data.evaluation || null); setForecastModel(data.model || ""); setError(""); } }).catch(() => { if (active) setForecast([]); setForecastEvaluation(null); setError("Forecast API is unavailable. Please retry when the backend is online."); });
    }
    if (section === "Data Analytics") {
      apiGet<any>("/api/analytics/insights?points=48").then(data => { if (active) { setInsights(data); setError(""); } }).catch(() => { if (active) setError("Analytics API unavailable. Please retry when the backend is online."); });
    }
    if (["Mobility", "Environment", "Energy & Water", "Alerts", "Data Analytics"].includes(section)) {
      const id = section === "Mobility" ? "traffic" : section === "Environment" ? "pollution" : "energy";
      apiGet<any>(`/api/telemetry?points=48&district_id=${selected}`).then(data => { if (active) setTelemetryRows(data.data || []); }).catch(() => { if (active) setError("Telemetry API unavailable. Showing the district reference profile."); });
    }
    return () => { active = false; };
  }, [section, metric, horizon, selected]);
  const handleCsvUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploadError("");
    setUploadedAnalysis(null);
    if (!file.name.toLowerCase().endsWith(".csv")) { setUploadError("Select a .csv file."); input.value = ""; return; }
    if (file.size > 2 * 1024 * 1024) { setUploadError("CSV upload limit is 2 MB."); input.value = ""; return; }
    setUploadBusy(true);
    try {
      const content = await file.text();
      const response = await fetch(`${API_BASE}/api/analytics/analyze-csv`, {
        method: "POST",
        headers: { "Content-Type": "text/csv", Accept: "application/json" },
        body: content
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || `Analysis API returned ${response.status}`);
      setUploadedAnalysis({ ...result, fileName: file.name });
    } catch (e: any) {
      setUploadError(e.message || "Could not analyze this CSV file.");
    } finally {
      setUploadBusy(false);
      input.value = "";
    }
  };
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
  const runAutomation = async () => {
    if (!telemetryRows.length) { setError("Telemetry is still loading. Please retry."); return; }
    setAutomationBusy(true); setError("");
    const rules = [
      { rule_id: "traffic-threshold", name: "Traffic demand threshold", metric: "traffic_index", operator: ">=", threshold: automationThresholds.traffic, severity: "critical" },
      { rule_id: "energy-threshold", name: "Energy utilization threshold", metric: "energy_index", operator: ">=", threshold: automationThresholds.energy, severity: "warning" },
      { rule_id: "pollution-threshold", name: "Pollution index threshold", metric: "pollution_index", operator: ">=", threshold: automationThresholds.pollution, severity: "warning" }
    ];
    const observations = telemetryRows.flatMap((row: any) => [
      { district_id: selected, metric: "traffic_index", value: row.traffic_index, observed_at: row.timestamp },
      { district_id: selected, metric: "energy_index", value: row.energy_index, observed_at: row.timestamp },
      { district_id: selected, metric: "pollution_index", value: row.pollution_index, observed_at: row.timestamp }
    ]);
    try {
      const response = await fetch(`${API_BASE}/api/automation/evaluate`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ rules, observations }) });
      if (!response.ok) throw new Error(`Automation API returned ${response.status}`);
      setAutomationResult(await response.json());
    } catch (e: any) { setError(e.message || "Could not evaluate automation rules."); }
    finally { setAutomationBusy(false); }
  };
  const values = telemetryRows.map((p: any, i: number) => ({ time: new Date(p.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }), traffic: p.traffic_index, energy: p.energy_index, pollution: p.pollution_index, sequence: i + 1 }));
  const titleMap: Record<string,string> = { "City Digital Twin": "Spatial command view", "Data Analytics": "Statistical intelligence workspace", "Mobility": "Movement & network performance", "Environment": "Environmental conditions", "Energy & Water": "Utility network operations", "AI Forecasts": "Predictive outlook", "Scenario Lab": "What-if planning workspace", "Alerts": "Illustrative event feed", "Settings": "Platform configuration", "AI Control Room": "Autonomous multi-agent orchestration", "Twin Expansion": "Unified city systems laboratory" };
  const introMap: Record<string,string> = { "City Digital Twin": "Explore the urban fabric, select districts and inspect spatial layers.", "Data Analytics": "Inspect descriptive statistics, distribution, variability and signal direction across sampled metrics.", "Mobility": "Review generated mobility signals for the selected district.", "Environment": "Track air-quality pressure and environmental telemetry.", "Energy & Water": "Monitor utility demand and network capacity indicators.", "AI Forecasts": "Explore evaluated model projections across a configurable planning horizon.", "Scenario Lab": "Change demand assumptions and submit them to the simulation API.", "Alerts": "Review sample events generated for the demonstration environment; these are not live municipal alerts.", "Settings": "Inspect API connectivity, persistence configuration and deployment requirements.", "AI Control Room": "Coordinate 20 specialist agents through one shared City Brain. All operational actions run in the synthetic digital twin.", "Twin Expansion": "Explore underground utilities, BIM operations, mobility, energy, disaster response, future growth and replayable what-if simulations in one shared model." };
  return <section className="workspace-view">
    <div className="workspace-intro"><div><div className="panel-kicker">OPERATIONS WORKSPACE / {section.toUpperCase()}</div><h2>{titleMap[section]}</h2><p>{introMap[section]}</p></div><span className="data-source-tag">SYNTHETIC DEMO DATA</span></div>
    {error && <div className="api-notice">{error}</div>}
    {section === "AI Control Room" && <Suspense fallback={<div className="panel">Loading City Brain…</div>}><CityBrainWorkspace/></Suspense>}
    {section === "Twin Expansion" && <Suspense fallback={<div className="panel">Loading unified digital twin…</div>}><TwinExpansionWorkspace/></Suspense>}
    {section === "City Digital Twin" && <div className="city-experience-panel"><Suspense fallback={<div className="city-canvas city-scene-shell">Loading NEUROGRID 3D city…</div>}><CityScene districts={districts} selectedId={selected} onSelect={onSelect} heatmap={heatmap} onHeatmapChange={handleHeatmapChange} layers={layers} onLayerToggle={setLayer}/></Suspense></div>}
    {section === "Data Analytics" && <><div className="panel csv-analysis-panel"><div className="panel-header"><div><div className="panel-kicker">PRACTICAL DATA ANALYSIS</div><h2>Analyze your own CSV dataset</h2><p className="automation-description">Upload a UTF-8 CSV (up to 2 MB / 20,000 rows). The file is analyzed in memory and not stored.</p></div><span className="data-source-tag">USER DATA</span></div><div className="csv-upload-row"><label className="csv-file-label">Choose CSV file<input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} disabled={uploadBusy}/></label><span>{uploadBusy ? "Analyzing dataset…" : "Numeric fields · quality checks · correlation · outliers"}</span></div>{uploadError && <div className="api-notice">{uploadError}</div>}{uploadedAnalysis && <div className="uploaded-analysis"><div className="uploaded-file-title"><b>{uploadedAnalysis.fileName}</b><span>Analysis complete · not saved</span></div><div className="analytics-kpi-grid"><div className="analytics-kpi"><span>Rows analyzed</span><strong>{uploadedAnalysis.file_analysis.row_count.toLocaleString("en-IN")}</strong><small>{uploadedAnalysis.file_analysis.column_count} columns</small></div><div className="analytics-kpi"><span>Missing cells</span><strong>{uploadedAnalysis.file_analysis.missing_cell_count.toLocaleString("en-IN")}</strong><small>{uploadedAnalysis.file_analysis.missing_cell_pct}% of all cells</small></div><div className="analytics-kpi"><span>Duplicate rows</span><strong>{uploadedAnalysis.file_analysis.duplicate_row_count.toLocaleString("en-IN")}</strong><small>{uploadedAnalysis.file_analysis.numeric_column_count} numeric fields</small></div></div><div className="uploaded-column-grid">{uploadedAnalysis.columns.filter((column:any)=>column.statistics).map((column:any)=><div className="analytics-kpi" key={column.name}><span>{column.name}</span><strong>{column.statistics.mean}</strong><small>Mean · Median {column.statistics.median}</small><div className="analytics-stat-row"><span>Std dev <b>{column.statistics.std_dev}</b></span><span>P95 <b>{column.statistics.p95}</b></span></div><div className="analytics-stat-row"><span>IQR outliers <b>{column.statistics.outlier_count_iqr}</b></span><span>Missing <b>{column.missing_pct}%</b></span></div><em className={column.statistics.trend}>{column.statistics.trend} trend</em></div>)}</div><div className="correlation-table-wrap"><h3>Pearson correlation matrix</h3><table className="correlation-table"><thead><tr><th>Metric</th>{Object.keys(uploadedAnalysis.pearson_correlation).map((name:string)=><th key={name}>{name}</th>)}</tr></thead><tbody>{Object.entries(uploadedAnalysis.pearson_correlation).map(([row, matrix]:any)=><tr key={row}><th>{row}</th>{Object.keys(uploadedAnalysis.pearson_correlation).map((column:string)=><td key={column}>{Number(matrix[column]).toFixed(2)}</td>)}</tr>)}</tbody></table></div><p className="forecast-note">Methods: descriptive statistics, IQR outlier detection, row-order linear trend and Pearson correlation. Correlation does not imply causation.</p></div>}</div><div className="panel"><div className="panel-header"><div><div className="panel-kicker">DEMO BASELINE</div><h2>Built-in illustrative telemetry</h2></div><span className="data-source-tag">SYNTHETIC DEMO</span></div><div className="panel-header"><div><div className="panel-kicker">DESCRIPTIVE STATISTICS · 48 SAMPLES</div><h2>Metric distribution & variability</h2></div><a className="reset-button" href={`${API_BASE || "https://neurogrid-ai-api.onrender.com"}/api/analytics/export.csv?points=168`}>Export CSV ↗</a></div>{!insights ? <div className="automation-empty">Loading statistical profile…</div> : <><div className="analytics-kpi-grid">{Object.entries(insights.metrics || {}).map(([metric, stats]: any)=><div className="analytics-kpi" key={metric}><span>{metric.replace(/_/g," ")}</span><strong>{stats.mean}</strong><small>Mean · Median {stats.median}</small><div className="analytics-stat-row"><span>Std dev <b>{stats.std_dev}</b></span><span>P95 <b>{stats.p95}</b></span></div><em className={stats.trend}>{stats.trend} trend</em></div>)}</div><p className="forecast-note">{insights.note}</p><div className="workspace-kpis"><div className="panel"><span>Peak traffic sample</span><strong>{insights.peak_traffic_sample?.traffic_index ?? "—"}</strong><small>{insights.peak_traffic_sample?.timestamp ? new Date(insights.peak_traffic_sample.timestamp).toLocaleString("en-IN") : "Awaiting API"}</small></div><div className="panel"><span>Detected anomalies</span><strong>{insights.anomaly_events?.length ?? 0}</strong><small>MAD robust z-score &gt; 3.5</small></div><div className="panel"><span>High traffic samples</span><strong>{insights.metrics?.traffic_index?.high_load_samples ?? 0}</strong><small>Traffic index ≥ 75</small></div></div><div className="panel"><div className="panel-kicker">DECISION SUPPORT</div><h3>Operational findings & recommended actions</h3><div className="analytics-kpi-grid">{(insights.recommendations || []).map((item:any,i:number)=><div className="analytics-kpi" key={i}><span>{item.priority.toUpperCase()} PRIORITY · {item.area}</span><strong>{item.finding}</strong><small>{item.action}</small></div>)}</div></div>{insights.correlation_matrix && <div className="correlation-table-wrap"><h3>City signal correlation · Pearson r</h3><table className="correlation-table"><thead><tr><th>Metric</th>{Object.keys(insights.correlation_matrix).map((name:string)=><th key={name}>{name.replace(/_index/g,"")}</th>)}</tr></thead><tbody>{Object.entries(insights.correlation_matrix).map(([row,matrix]:any)=><tr key={row}><th>{row.replace(/_index/g,"")}</th>{Object.keys(insights.correlation_matrix).map((column:string)=><td key={column}>{Number(matrix[column]).toFixed(2)}</td>)}</tr>)}</tbody></table><p className="forecast-note">Correlation describes co-movement only; it does not establish cause and effect.</p></div>}</>}</div><div className="panel"><div className="panel-kicker">DISTRICT BENCHMARK</div><h2>Ten-district operational comparison</h2><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={districts.map((item:any)=>({district:item.name.replace(" District","").replace(" Quarter",""),traffic:item.traffic,energy:item.energy,pollution:item.air}))}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="district" tick={{fill:"#8298a6",fontSize:9}} interval={0} angle={-18} textAnchor="end" height={58}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Bar dataKey="traffic" name="Traffic" fill="#51bfd0" radius={[3,3,0,0]}/><Bar dataKey="energy" name="Energy" fill="#a88af2" radius={[3,3,0,0]}/><Bar dataKey="pollution" name="Air pollution" fill="#d4a75f" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div><p className="forecast-note">District comparison uses the platform's illustrative reference profiles, not live telemetry.</p></div><div className="panel"><div className="panel-kicker">SIGNAL COMPARISON</div><h2>Traffic, energy and pollution · sampled series</h2><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval={7}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Line dataKey="traffic" name="Traffic" stroke="#51bfd0" strokeWidth={2} dot={false}/><Line dataKey="energy" name="Energy" stroke="#a88af2" strokeWidth={2} dot={false}/><Line dataKey="pollution" name="Pollution" stroke="#d4a75f" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></div><p className="forecast-note">Trend chart uses the selected district's generated demonstration samples; it is not a live sensor feed.</p></div></>}
    {section === "Mobility" && <><div className="workspace-kpis"><div className="panel"><span>District traffic load</span><strong>{district.traffic}%</strong><small>Reference demand index</small></div><div className="panel"><span>Mobility index</span><strong>{Math.max(0, Math.min(100, 100 - district.traffic + 22))}</strong><small>Higher indicates smoother movement</small></div><div className="panel"><span>Scenario adjustment</span><strong>{trafficBoost > 0 ? "+" : ""}{trafficBoost}%</strong><small>Current what-if input</small></div></div><div className="panel"><div className="panel-header"><div><div className="panel-kicker">TELEMETRY SERIES</div><h2>Traffic intensity · last 48 samples</h2></div></div><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval={7}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Area dataKey="traffic" name="Traffic index" stroke="#51bfd0" fill="#51bfd0" fillOpacity={0.13}/></AreaChart></ResponsiveContainer></div></div></>}
    {section === "Environment" && <><div className="workspace-kpis"><div className="panel"><span>Air quality pressure</span><strong>{district.air}</strong><small>Illustrative index / 100</small></div><div className="panel"><span>Pollution signal</span><strong>{values.length ? Math.round(values.reduce((a:number,b:any)=>a+b.pollution,0)/values.length) : 34}</strong><small>48-point telemetry mean</small></div><div className="panel"><span>District</span><strong className="kpi-text">{district.name}</strong><small>Selected monitoring area</small></div></div><div className="panel"><div className="panel-kicker">ENVIRONMENTAL TELEMETRY</div><h2>Pollution signal history</h2><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval={7}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Line dataKey="pollution" name="Pollution index" stroke="#d4a75f" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></div></div></>}
    {section === "Energy & Water" && <><div className="workspace-kpis"><div className="panel"><span>Energy utilization</span><strong>{district.energy}%</strong><small>District reference load</small></div><div className="panel"><span>Water network capacity</span><strong>{district.water}%</strong><small>Available capacity</small></div><div className="panel"><span>Energy demand shift</span><strong>{energyBoost > 0 ? "+" : ""}{energyBoost}%</strong><small>Scenario input</small></div></div><div className="panel"><div className="panel-kicker">UTILITY TELEMETRY</div><h2>Energy demand signal</h2><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={values}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="time" tick={{fill:"#8298a6",fontSize:10}} interval={7}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Area dataKey="energy" name="Energy index" stroke="#a88af2" fill="#a88af2" fillOpacity={0.13}/></AreaChart></ResponsiveContainer></div></div></>}
    {section === "AI Forecasts" && <><div className="panel forecast-toolbar"><label>Forecast metric <select value={metric} onChange={e=>setMetric(e.target.value)}><option value="traffic">Traffic</option><option value="energy">Energy</option><option value="pollution">Pollution</option></select></label><label>Horizon <select value={horizon} onChange={e=>setHorizon(Number(e.target.value))}><option value={12}>12 hours</option><option value={24}>24 hours</option><option value={48}>48 hours</option><option value={72}>72 hours</option></select></label></div><div className="panel"><div className="panel-header"><div><div className="panel-kicker">MACHINE LEARNING FORECAST</div><h2>{metric[0].toUpperCase()+metric.slice(1)} forecast · {horizon} steps</h2></div><span className="data-source-tag">MODEL: {forecastModel || "LOADING"}</span></div><div className="workspace-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={forecast}><CartesianGrid stroke="#233b49" strokeDasharray="3 5"/><XAxis dataKey="step" tick={{fill:"#8298a6",fontSize:10}}/><YAxis domain={[0,100]} tick={{fill:"#8298a6",fontSize:10}}/><Tooltip contentStyle={{background:"#102333",border:"1px solid #355263",borderRadius:8}}/><Line dataKey="prediction" name="Predicted index" stroke="#6ac8d4" strokeWidth={2.5} dot={false}/></LineChart></ResponsiveContainer></div><div className="forecast-evaluation"><span>Holdout MAE <b>{forecastEvaluation ? forecastEvaluation.mae : "—"}</b></span><span>RMSE <b>{forecastEvaluation ? forecastEvaluation.rmse : "—"}</b></span><span>Seasonal baseline MAE <b>{forecastEvaluation ? forecastEvaluation.baseline_mae : "—"}</b></span><span>R² <b>{forecastEvaluation ? forecastEvaluation.r2 : "—"}</b></span><span>Holdout rows <b>{forecastEvaluation ? forecastEvaluation.holdout_rows : "—"}</b></span></div><p className="forecast-note">{forecastNote}</p></div></>}
    {section === "Alerts" && <div className="panel automation-panel">
      <div className="panel-header"><div><div className="panel-kicker">RULE-BASED AUTOMATION</div><h2>Configurable threshold evaluation</h2><p className="automation-description">Adjust thresholds and evaluate the latest selected-district telemetry samples.</p></div><span className="data-source-tag">DEMO DATA</span></div>
      <div className="automation-rule-grid">
        <label className="automation-rule"><span>Traffic index threshold</span><b>{automationThresholds.traffic}</b><input type="range" min="20" max="100" step="1" value={automationThresholds.traffic} onChange={e=>{setAutomationThresholds(v=>({...v,traffic:Number(e.target.value)}));setAutomationResult(null);}}/></label>
        <label className="automation-rule"><span>Energy index threshold</span><b>{automationThresholds.energy}</b><input type="range" min="20" max="100" step="1" value={automationThresholds.energy} onChange={e=>{setAutomationThresholds(v=>({...v,energy:Number(e.target.value)}));setAutomationResult(null);}}/></label>
        <label className="automation-rule"><span>Pollution index threshold</span><b>{automationThresholds.pollution}</b><input type="range" min="10" max="100" step="1" value={automationThresholds.pollution} onChange={e=>{setAutomationThresholds(v=>({...v,pollution:Number(e.target.value)}));setAutomationResult(null);}}/></label>
      </div>
      <div className="forecast-toolbar"><button className="primary-action" disabled={automationBusy || !telemetryRows.length} onClick={runAutomation}>{automationBusy ? "Evaluating rules…" : "Evaluate latest telemetry"}</button><a className="reset-button" href={`${API_BASE || "https://neurogrid-ai-api.onrender.com"}/api/analytics/export.csv?points=168`}>Download sample CSV ↗</a></div>
      {automationResult && <div className="automation-results"><div className="automation-summary"><div><span>Rules enabled</span><b>{automationResult.rules_enabled}</b></div><div><span>Samples evaluated</span><b>{automationResult.observations_evaluated}</b></div><div><span>Triggered alerts</span><b>{automationResult.triggered_count}</b></div></div>
        {automationResult.triggered_alerts.length ? automationResult.triggered_alerts.map((alert:any,index:number)=><div className="automation-alert" key={`${alert.rule_id}-${alert.observed_at}-${index}`}><i className={alert.severity}/><div><b>{alert.rule_name}</b><span>{alert.metric.replace(/_/g," ")} · {alert.observed_value} {alert.operator} {alert.threshold} · {alert.district_id}</span><small>{new Date(alert.observed_at).toLocaleString("en-IN")}</small></div><em>{alert.severity.toUpperCase()}</em></div>) : <div className="automation-empty">No configured thresholds were crossed in the evaluated samples.</div>}
        <p className="forecast-note">Evaluation only: no email, SMS or external operational action is sent. Rules apply to this request and are not persisted.</p>
      </div>}
    </div>}
    {section === "Settings" && <div className="panel"><div className="panel-kicker">CONNECTIVITY & STORAGE</div><h2>Platform status</h2><div className="workspace-kpis"><div className="panel"><span>Backend API</span><strong className="kpi-text">{apiStatus === "online" ? "Connected" : apiStatus === "checking" ? "Checking" : "Unavailable"}</strong><small>FastAPI service health and analytics routes</small></div><div className="panel"><span>PostgreSQL</span><strong className="kpi-text">{storageStatus === "connected" ? "Connected" : storageStatus === "checking" ? "Checking" : storageStatus === "disabled" ? "Not configured" : "Unavailable"}</strong><small>Durable customer telemetry status</small></div><div className="panel"><span>Current data mode</span><strong className="kpi-text">Demo</strong><small>Generated signals are clearly separated from customer records</small></div></div><div className="panel-kicker" style={{marginTop:24}}>LIVE CONNECTOR READINESS</div><div className="feed-status-list">{Object.entries(liveFeedStatus?.feeds || {}).map(([key, feed]: [string, any])=><div className="feed-status-row" key={key}><span>{key.replace(/_/g," ")}</span><b className={feed.mode === "provider_live_observations" || feed.mode === "configured" ? "feed-ready" : "feed-pending"}>{feed.mode === "provider_live_observations" ? "LIVE PROVIDER" : feed.mode === "configured" ? "CONFIGURED · VERIFYING" : feed.mode?.replace(/_/g," ").toUpperCase() || "STATUS UNAVAILABLE"}</b><small>{feed.provider || "Integration"}</small></div>)}</div><div className="forecast-note">Only Open-Meteo weather is currently provider-backed. Traffic, GPS, crowd cameras, water sensors and ambulance dispatch require authorized provider credentials or customer devices. The 3D traffic and city telemetry remain simulation data until those feeds are connected. To enable persistence, provision a dedicated NeuroGrid PostgreSQL database and configure DATABASE_URL and TENANT_API_KEYS as server secrets.</div><div className="forecast-toolbar"><a className="primary-action" href="https://github.com/ayazcse/NeuroGrid-AI" target="_blank" rel="noreferrer">Open project repository ↗</a><a className="reset-button" href={`${API_BASE || "https://neurogrid-ai-api.onrender.com"}/docs`} target="_blank" rel="noreferrer">API documentation ↗</a></div></div>}
    {section === "Scenario Lab" && <div className="panel scenario-workspace"><div className="panel-kicker">SCENARIO INPUTS</div><h2>{district.name}</h2><p className="scenario-copy">Adjust demand and run the backend simulation. Values are bounded by the API.</p><div className="scenario-control"><div><label>Traffic demand shift</label><b>{trafficBoost > 0 ? "+" : ""}{trafficBoost}%</b></div><input type="range" min="-50" max="100" value={trafficBoost} onChange={e=>{setTrafficBoost(Number(e.target.value));setSimulationResult(null);}}/></div><div className="scenario-control"><div><label>Energy demand shift</label><b>{energyBoost > 0 ? "+" : ""}{energyBoost}%</b></div><input type="range" min="-50" max="100" value={energyBoost} onChange={e=>{setEnergyBoost(Number(e.target.value));setSimulationResult(null);}}/></div><div className="forecast-toolbar"><button className="primary-action" disabled={busy} onClick={runScenario}>{busy ? "Running simulation…" : "Run scenario simulation"}</button><button className="reset-button" onClick={()=>{setTrafficBoost(0);setEnergyBoost(0);setSimulationResult(null);}}>Reset inputs</button></div>{simulationResult && <div className="scenario-result"><div><span>Projected district pressure</span><strong>{simulationResult.projected_pressure_score}<small>/100</small></strong><p>{simulationResult.interpretation}</p></div><span className="simulation-tag active">API RESULT · {simulationResult.horizon_hours}H</span></div>}</div>}
  </section>;
}

export default function App() {
  const [selected, setSelected] = useState("central");
  const [section, setSection] = useState("City Digital Twin");
  const [trafficBoost, setTrafficBoost] = useState(0);
  const [energyBoost, setEnergyBoost] = useState(0);
  const [simulation, setSimulation] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [storageStatus, setStorageStatus] = useState<"checking" | "connected" | "disabled" | "error">("checking");
  const [liveWeather, setLiveWeather] = useState<any>(null);
  const [liveFeedStatus, setLiveFeedStatus] = useState<any>(null);
  const [period, setPeriod] = useState("24h");
  const [apiSummary, setApiSummary] = useState<any>(null);
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [riskData, setRiskData] = useState<any>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const district = useMemo(() => districts.find(d => d.id === selected)!, [selected]);
  const periodPoints = period === "1h" ? 1 : period === "6h" ? 6 : period === "7d" ? 168 : 24;
  useEffect(() => {
    let active = true;
    Promise.all([apiGet<any>("/api/analytics/summary"), apiGet<{ data: TelemetryPoint[] }>(`/api/telemetry?points=${periodPoints}`), apiGet<{ findings: Anomaly[] }>("/api/anomalies?points=48")])
      .then(([summary, signals, anomalyResult]) => { if (!active) return; setApiSummary(summary); setTelemetry(signals.data || []); setAnomalies(anomalyResult.findings || []); setApiStatus("online"); })
      .catch(() => { if (active) setApiStatus("offline"); });
    return () => { active = false; };
  }, [periodPoints]);
  useEffect(() => {
    let active = true;
    apiGet<{ status: "connected" | "disabled" | "error" }>("/api/storage/status").then(data => { if (active) setStorageStatus(data.status); }).catch(() => { if (active) setStorageStatus("error"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    const refreshFeeds = () => apiGet<any>("/api/live/status").then(data => { if (active) setLiveFeedStatus(data); }).catch(() => { if (active) setLiveFeedStatus(null); });
    refreshFeeds();
    const timer = window.setInterval(refreshFeeds, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    let active = true;
    const refreshWeather = () => apiGet<any>("/api/live/weather").then(data => { if (active) setLiveWeather(data); }).catch(() => { if (active) setLiveWeather({ status: "OFFLINE" }); });
    refreshWeather();
    const timer = window.setInterval(refreshWeather, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    let active = true; setRiskLoading(true);
    apiGet<any>(`/api/risk-score/${selected}`).then(data => { if (active) setRiskData(data); }).catch(() => { if (active) setRiskData(null); }).finally(() => { if (active) setRiskLoading(false); });
    return () => { active = false; };
  }, [selected]);
  const chartData = (telemetry.length ? telemetry.map(point => ({ time: new Date(point.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }), traffic: point.traffic_index, energy: point.energy_index, pollution: point.pollution_index })) : trend).map(d => ({ ...d, traffic: Math.min(100, d.traffic + trafficBoost), energy: Math.min(100, d.energy + energyBoost) }));

  const [zone, setZone] = useState("All");
  const [heatmap, setHeatmap] = useState(false);
  const [layers, setLayers] = useState({ buildings: true, roads: true, green: true, flood: false, air: false, sensors: true });
  const zoneDistrict = zone === "All" ? district : districts.find(d => d.id === zone.toLowerCase()) || district;
  const alerts = [
    { time: "14:30", text: "Traffic intensity elevated on primary corridor", level: "high" },
    { time: "14:28", text: "Air quality index trending down", level: "good" },
    { time: "14:26", text: "Water capacity watch · East Innovation", level: "warn" },
    { time: "14:24", text: "Metro network operating on schedule", level: "good" },
    { time: "14:20", text: "Energy demand above district baseline", level: "warn" }
  ];
  const setLayer = (key: keyof typeof layers) => {
    const nextValue = !layers[key];
    setLayers(prev => ({
      ...prev,
      [key]: nextValue,
      ...(key === "air" && nextValue ? { flood: false } : {}),
      ...(key === "flood" && nextValue ? { air: false } : {})
    }));
    if ((key === "air" || key === "flood") && nextValue) setHeatmap(false);
  };
  const handleHeatmapChange = (value: boolean) => {
    setHeatmap(value);
    if (value) setLayers(prev => ({ ...prev, air: false, flood: false }));
  };

  return <div className="app-shell command-shell">
    <aside className={mobileNav ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark"><Layers3 size={24}/></div><div><b>NEUROGRID AI</b><small>URBAN INTELLIGENCE</small></div></div>
      <nav className="nav-groups" aria-label="NEUROGRID workspaces">
        <details className="nav-group" open={section==="City Digital Twin"||section==="Overview"}><summary className="nav-caption">CITY EXPERIENCE</summary>
          {[["City Digital Twin",Layers3],["Overview",Gauge]].map(([item,Icon]:any)=><button className={section===item?"nav-item active":"nav-item"} key={item} onClick={()=>{setSection(item);setMobileNav(false);}}><Icon size={17}/><span>{item}</span></button>)}
        </details>
        <details className="nav-group" open={["AI Control Room","Twin Expansion","AI Forecasts","Data Analytics"].includes(section)}><summary className="nav-caption">AI INTELLIGENCE</summary>
          {[["AI Control Room",BrainCircuit],["Twin Expansion",Layers3],["AI Forecasts",Activity],["Data Analytics",Activity]].map(([item,Icon]:any)=><button className={section===item?"nav-item active":"nav-item"} key={item} onClick={()=>{setSection(item);setMobileNav(false);}}><Icon size={17}/><span>{item}</span></button>)}
        </details>
        <details className="nav-group" open={["Mobility","Environment","Energy & Water","Scenario Lab","Alerts"].includes(section)}><summary className="nav-caption">CITY OPERATIONS</summary>
          {[["Mobility",Car],["Environment",Leaf],["Energy & Water",Zap],["Scenario Lab",Cpu],["Alerts",Bell]].map(([item,Icon]:any)=><button className={section===item?"nav-item active":"nav-item"} key={item} onClick={()=>{setSection(item);setMobileNav(false);}}><Icon size={17}/><span>{item}</span>{item==="Alerts"&&<i className="nav-count">7</i>}</button>)}
        </details>
        <details className="nav-group" open={section==="Settings"}><summary className="nav-caption">PLATFORM</summary>
          <button className={section==="Settings"?"nav-item active":"nav-item"} onClick={()=>{setSection("Settings");setMobileNav(false);}}><Settings2 size={17}/><span>Settings</span></button>
        </details>
      </nav>
      <div className="sidebar-bottom"><div className="command-status"><span className="pulse-dot"/> Demo environment<small>API · {apiStatus === "online" ? "Connected" : apiStatus}</small></div><div className="profile"><div className="avatar">NG</div><div><b>City Operations</b><small>Administrator</small></div><Settings2 size={17}/></div></div>
    </aside>
    <main className="main-area command-main">
      <header className="command-topbar">
        <button className="icon-btn mobile-menu" aria-label={mobileNav ? "Close navigation" : "Open navigation"} aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}><Menu size={19}/></button>
        <div className="command-brand-mini"><MapPinned size={16}/> <b>Alpha II, Greater Noida</b> <ChevronDown size={13}/></div>
        {section !== "City Digital Twin" && <div className="command-top-metrics">
          <div className="top-metric"><span className="top-metric-icon"><Building2/></span><div><b>{String(districts.length).padStart(2,"0")}</b><small>Demo districts <em>Sample</em></small></div></div>
          <div className="top-metric"><span className="top-metric-icon"><Car/></span><div><b>{format(apiSummary?.mobility_index ?? 68)}%</b><small>Traffic flow <em>DEMO DATA</em></small></div></div>
          <div className="top-metric"><span className="top-metric-icon"><Leaf/></span><div><b>{Math.max(0,100-(apiSummary?.air_quality_index ?? 42))}%</b><small>Air quality <em>DEMO DATA</em></small></div></div>
          <div className="top-metric"><span className="top-metric-icon amber"><Zap/></span><div><b>{format(100-(apiSummary?.energy_demand_mw ?? 8))}%</b><small>Energy efficiency <em>DEMO DATA</em></small></div></div>
        </div>}
        <div className="weather-pill" title={liveWeather?.status === "LIVE" ? `Open-Meteo · observed ${liveWeather.observed_at} · Alpha II, Greater Noida` : "Live weather feed unavailable"}><Radio/><b>{liveWeather?.status === "LIVE" ? "LIVE WEATHER" : "WEATHER OFFLINE"}</b><small>{liveWeather?.status === "LIVE" ? `${liveWeather.current?.temperature_2m ?? "—"}°C · Rain ${liveWeather.current?.rain ?? 0} mm` : "Provider feed unavailable"}</small></div>
        <button className="admin-pill" aria-label="Open platform settings" onClick={() => setSection("Settings")}><span className="avatar">NG</span><span><b>Demo user</b><small>Preview workspace</small></span><ChevronDown size={14}/></button>
      </header>
      <div className="command-content">
        {section !== "Overview" ? <><div className="breadcrumb command-breadcrumb">Workspace <span>/</span> <b>{section}</b></div><OperationalWorkspace section={section} districts={districts} selected={selected} onSelect={setSelected} trafficBoost={trafficBoost} energyBoost={energyBoost} setTrafficBoost={setTrafficBoost} setEnergyBoost={setEnergyBoost} apiStatus={apiStatus} storageStatus={storageStatus} liveFeedStatus={liveFeedStatus} heatmap={heatmap} handleHeatmapChange={handleHeatmapChange} layers={layers} setLayer={setLayer}/></> :
        <>
          <nav className="command-view-tabs" aria-label="Command views">
            {[["Overview","3D City View"],["Mobility","Traffic Control"],["Data Analytics","Analytics"],["Scenario Lab","Simulation"],["AI Forecasts","Reports"]].map(([target,label])=><button key={target} className={section===target?"selected":""} onClick={()=>setSection(target)}>{label}</button>)}
          </nav>
          <section className="command-hero">
            <div className="command-heading"><div><div className="eyebrow"><span/> NEUROGRID AI <i>•</i> CITY DIGITAL TWIN</div><h1>Smart City Command Center</h1><p>Demonstration telemetry, intelligent insights and planning tools for urban systems.</p></div>
              <div className="period-switch">{["1h","6h","24h","7d"].map(p=><button key={p} className={period===p?"selected":""} onClick={()=>setPeriod(p)}>{p}</button>)}</div>
            </div>
            <div className="city-stage">
              <Suspense fallback={<div className="city-canvas">Loading 3D city scene…</div>}><CityScene districts={districts} selectedId={selected} onSelect={setSelected} heatmap={heatmap} onHeatmapChange={handleHeatmapChange} layers={layers}/></Suspense>
              <div className="zone-filter"><span>City zones</span>{["All","Central","North","East","West"].map((z,i)=><button key={z} className={zone===z?"selected":""} onClick={()=>{setZone(z);if(i>0)setSelected(districts[i-1].id);}}>{z}</button>)}</div>
              <div className="stage-traffic-card"><b>Traffic flow</b><div className="mini-spark"><svg viewBox="0 0 160 42" preserveAspectRatio="none"><path d="M0 32 C18 29 17 17 33 24 S52 34 67 19 S86 26 103 12 S125 22 140 7 S153 14 160 3" fill="none" stroke="#20d7ed" strokeWidth="2.5"/></svg></div><strong>{format(apiSummary?.mobility_index ?? 68)}% <em>▲ 3.5%</em></strong></div>
              <div className="stage-district-tag tag-central"><CheckCircle2/><span><b>{zoneDistrict.name}</b><small>{Math.max(0,100-zoneDistrict.risk*2)}% <em>Healthy</em></small></span></div>
              <div className="stage-heatmap"><div><b>Risk heatmap</b><button className={heatmap?"toggle-on":"toggle-off"} onClick={()=>setHeatmap(v=>!v)}><i/></button></div><div className="heatmap-art"><span/><span/><span/><span/><span/><span/><span/><span/><span/></div></div>
              <div className="stage-layers"><b>GIS layers</b>{([["buildings","Buildings"],["roads","Road network"],["green","Green spaces"],["flood","Water-stress proxy"],["air","Air-quality proxy"],["sensors","Sensor network"]] as const).map(([key,label])=><button key={key} onClick={()=>setLayer(key)}><i className={layers[key]?"checked":""}>{layers[key]?"✓":""}</i>{label}</button>)}</div>
            </div>
          </section>
          <section className="command-bottom-grid">
            <div className="command-card environment-card"><div className="command-card-title">Environmental index</div><div className="gauge-row">
              {[{icon:Leaf,value:92,label:"Air quality",color:"green"},{icon:Droplets,value:95,label:"Water quality",color:"blue"},{icon:Thermometer,value:34,label:"Temperature",color:"amber"}].map(item=><div className="gauge-item" key={item.label}><div className={"gauge-ring "+item.color}><item.icon/><b>{item.value}{item.label==="Temperature"?"°C":"%"}</b></div><small>{item.label}</small></div>)}
            </div><div className="bottom-spark"><svg viewBox="0 0 300 42" preserveAspectRatio="none"><path d="M0 31 Q20 19 38 27 T75 20 T110 24 T148 11 T183 18 T221 8 T260 15 T300 5" fill="none" stroke="#16d8a0" strokeWidth="2.4"/></svg></div></div>
            <div className="command-card forecast-card"><div className="command-card-head"><b>Illustrative outlook (demo)</b><button onClick={()=>setSection("AI Forecasts")}>Show details →</button></div>{[{icon:Car,label:"Traffic congestion",status:"↑ High",tone:"red"},{icon:Leaf,label:"Air quality",status:"↓ Good",tone:"green"},{icon:CloudSun,label:"Heatwave risk",status:"↑ Moderate",tone:"amber"},{icon:Waves,label:"Water stress",status:"↓ Low",tone:"blue"}].map(row=><div className="forecast-line" key={row.label}><row.icon/><span>{row.label}</span><b className={row.tone}>{row.status}</b></div>)}</div>
            <div className="command-card alerts-card"><div className="command-card-head"><b>Demo alerts <i>{alerts.length}</i></b><button onClick={()=>setSection("Alerts")}>View all →</button></div>{alerts.slice(0,5).map(alert=><div className="alert-line" key={alert.time}><i className={alert.level}/><time>{alert.time}</time><span>{alert.text}</span></div>)}</div>
            <div className="command-card systems-card"><div className="command-card-head"><b>Quick actions</b><span className="live-indicator"><i/> READY</span></div><div className="quick-action-list"><button onClick={()=>setSection("Scenario Lab")}><Cpu/> Run simulation <span>→</span></button><button onClick={()=>setSection("Data Analytics")}><Activity/> Open analytics <span>→</span></button><button onClick={()=>setSection("City Digital Twin")}><MapPinned/> Inspect 3D map <span>→</span></button><button onClick={()=>setSection("Settings")}><Settings2/> Platform settings <span>→</span></button></div><p className="quick-action-note">Simulation and telemetry use the configured demo environment.</p></div>
          </section>
          <footer className="command-footer"><span>DEMONSTRATION ENVIRONMENT · SYNTHETIC TELEMETRY · NOT A LIVE MUNICIPAL CONTROL SYSTEM</span><span className={apiStatus==="online"?"api-good":"api-demo"}><i/> {apiStatus==="online"?"API CONNECTED":"DEMO DATA"} · NEUROGRID AI</span></footer>
        </>}
      </div>
    </main>
  </div>;
}