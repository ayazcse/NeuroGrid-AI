"""Shared, deterministic next-generation NEUROGRID digital-twin simulation engine.

All outputs are synthetic scenario results, never represented as live municipal telemetry.
"""
from __future__ import annotations
from datetime import datetime, timezone
from threading import RLock
from typing import Any
import copy
import uuid

SYSTEMS = {
    "underground": {"name":"Underground utilities", "assets": ["potable-water", "sewer", "storm-drain", "electric-cable", "fibre", "service-tunnel"], "unit":"km"},
    "bim": {"name":"BIM building operations", "assets":["floors", "rooms", "HVAC", "lifts", "fire-zones", "occupancy"], "unit":"buildings"},
    "mobility": {"name":"Mobility network", "assets":["metro", "rail", "bus", "parking", "EV-charging"], "unit":"nodes"},
    "population": {"name":"Population mobility", "assets":["residents", "commuters", "pedestrians", "accessibility"], "unit":"people"},
    "aerial": {"name":"Drone and satellite", "assets":["drone-patrol", "orthomosaic", "change-detection", "inspection"], "unit":"missions"},
    "weather": {"name":"Weather and daylight", "assets":["cloud-cover", "rainfall", "wind", "solar-position"], "unit":"conditions"},
    "disaster": {"name":"Disaster command", "assets":["flood", "fire", "evacuation", "shelters", "response-corridors"], "unit":"zones"},
    "power": {"name":"Electricity network", "assets":["generation", "substations", "feeders", "battery-storage", "solar"], "unit":"MW"},
    "development": {"name":"City evolution", "assets":["land-use", "zoning", "construction", "population-growth"], "unit":"parcels"},
    "economy": {"name":"Economic intelligence", "assets":["jobs", "accessibility", "utility-cost", "infrastructure-capex"], "unit":"indices"},
    "maintenance": {"name":"Predictive maintenance", "assets":["asset-health", "failure-risk", "inspection-priority"], "unit":"assets"},
    "coordination": {"name":"Cross-department coordination", "assets":["traffic", "utilities", "emergency", "environment", "transit"], "unit":"agents"},
    "time": {"name":"Digital Time Machine", "assets":["history", "replay", "forecast", "scenario-branch"], "unit":"frames"},
    "voice": {"name":"Voice command interface", "assets":["speech-input", "intent-routing", "command-confirmation"], "unit":"intents"},
    "simulation": {"name":"What-if simulation", "assets":["traffic", "weather", "disaster", "infrastructure-failure"], "unit":"scenarios"},
}

SCENARIOS = {
    "baseline": {"label":"Baseline operations", "traffic":0, "rain":0, "failure":0, "population":0},
    "peak_traffic": {"label":"Peak-hour congestion", "traffic":28, "rain":0, "failure":0, "population":12},
    "monsoon_flood": {"label":"Monsoon cloudburst", "traffic":12, "rain":75, "failure":8, "population":-5},
    "power_failure": {"label":"Substation outage", "traffic":8, "rain":0, "failure":35, "population":0},
    "evacuation": {"label":"District evacuation", "traffic":22, "rain":15, "failure":5, "population":-32},
    "utility_leak": {"label":"Underground water main leak", "traffic":4, "rain":0, "failure":22, "population":0},
    "future_2035": {"label":"2035 growth scenario", "traffic":18, "rain":5, "failure":0, "population":38},
    "highway_closure": {"label":"Highway closure", "traffic":42, "rain":0, "failure":4, "population":-2},
    "road_accident": {"label":"Major road accident", "traffic":32, "rain":0, "failure":12, "population":-3},
    "industrial_fire": {"label":"Industrial fire response", "traffic":16, "rain":0, "failure":28, "population":-12},
    "hospital_emergency": {"label":"Hospital emergency surge", "traffic":18, "rain":0, "failure":8, "population":-8},
    "network_outage": {"label":"Communication network outage", "traffic":8, "rain":0, "failure":24, "population":-1},
    "infrastructure_damage": {"label":"Critical infrastructure damage", "traffic":14, "rain":0, "failure":38, "population":-4},
    "public_gathering": {"label":"Large public gathering", "traffic":24, "rain":0, "failure":0, "population":28},
    "extreme_pollution": {"label":"Extreme pollution event", "traffic":10, "rain":0, "failure":6, "population":-5},
    "water_shortage": {"label":"Water supply shortage", "traffic":2, "rain":0, "failure":18, "population":-2},
    "city_optimisation": {"label":"Complete city optimisation", "traffic":-18, "rain":0, "failure":-12, "population":5},
}

def now() -> str:
    return datetime.now(timezone.utc).isoformat()

def clamp(value: float, low: float=0, high: float=100) -> float:
    return round(max(low, min(high, value)), 1)

class TwinExpansionEngine:
    def __init__(self, brain: Any):
        self.brain = brain
        self.lock = RLock()
        saved = brain.snapshot().get("state", {}).get("expansion_state")
        self.state = saved if isinstance(saved, dict) else self._initial_state()

    def _initial_state(self) -> dict[str, Any]:
        return {
            "revision":0, "updated_at":now(), "active_scenario":"baseline",
            "systems": {key:{"name":value["name"],"status":"SIMULATED","assets":value["assets"],"health":clamp(78 + (i%5)*3),"coverage_pct":clamp(62+(i%6)*5)} for i,(key,value) in enumerate(SYSTEMS.items())},
            "metrics":{"traffic_delay_min":18.4,"utility_reliability_pct":96.2,"flood_exposure_pct":8.5,"evacuation_time_min":22.0,"pedestrian_flow_per_min":740,"renewable_share_pct":24.0,"asset_failure_risk_pct":12.5,"accessibility_index":71.0,"economic_productivity_index":100.0,"carbon_intensity_kg_mwh":512.0},
            "scenario_history":[], "timeline":[], "last_outcome":None,
            "building_model":{"buildings":12,"floors":58,"rooms":246,"systems":["HVAC","lifts","fire safety","water","electricity"]},
            "underground_model":{"water_km":4.8,"sewer_km":3.6,"storm_drain_km":2.9,"electric_km":5.2,"fibre_km":3.1,"tunnel_km":1.2},
            "energy_model":{"generation_mw":3.8,"solar_generation_mw":2.1,"grid_import_mw":1.7,"peak_demand_mw":5.4,"battery_mwh":8.0,"battery_soc_pct":72.0,"distribution_loss_pct":6.8,"substations":3,"feeders":12,"outage_feeders":0},
            "mobility_model":{"metro_stations":2,"rail_nodes":1,"metro_headway_min":7.5,"bus_stops":14,"active_bus_fleet":18,"parking_bays":420,"parking_occupancy_pct":64.0,"ev_chargers":36,"available_ev_chargers":29},
            "population_model":{"residents":18500,"peak_commuters":6200,"pedestrians_active":740,"model":"agent-based synthetic flows"},
            "provenance":"synthetic_simulation"
        }

    def snapshot(self) -> dict[str, Any]:
        with self.lock:
            systems = copy.deepcopy(self.state["systems"])
            risk_base = self.state["metrics"]["asset_failure_risk_pct"]
            maintenance = [{"asset": item["name"], "system_id": key, "risk_pct": clamp(risk_base + (100-item["health"])*.32), "health_pct": item["health"], "priority": "HIGH" if risk_base + (100-item["health"])*.32 >= 35 else "WATCH" if risk_base + (100-item["health"])*.32 >= 20 else "ROUTINE"} for key,item in systems.items()]
            maintenance.sort(key=lambda item:item["risk_pct"], reverse=True)
            return {"platform":"NEUROGRID EXPANSION ENGINE","mode":"synthetic_simulation","provenance":"synthetic_simulation","revision":self.state["revision"],"updated_at":self.state["updated_at"],"systems":systems,"metrics":copy.deepcopy(self.state["metrics"]),"maintenance_forecast":maintenance[:8],"scenario_history":copy.deepcopy(self.state["scenario_history"][-20:]),"timeline":copy.deepcopy(self.state["timeline"][-48:]),"last_outcome":copy.deepcopy(self.state["last_outcome"]),"building_model":copy.deepcopy(self.state["building_model"]),"underground_model":copy.deepcopy(self.state["underground_model"]),"energy_model":copy.deepcopy(self.state["energy_model"]),"mobility_model":copy.deepcopy(self.state["mobility_model"]),"population_model":copy.deepcopy(self.state["population_model"]),"scenarios":[{"id":key,"label":value["label"]} for key,value in SCENARIOS.items()]}

    def simulate(self, scenario: str, intensity: float=1.0, horizon_years: int=0) -> dict[str, Any]:
        if scenario not in SCENARIOS:
            raise ValueError(f"Unsupported scenario: {scenario}")
        if not 0.1 <= intensity <= 2.0:
            raise ValueError("intensity must be between 0.1 and 2.0")
        if not 0 <= horizon_years <= 30:
            raise ValueError("horizon_years must be between 0 and 30")
        with self.lock:
            base=SCENARIOS[scenario]
            m=self.state["metrics"]
            traffic=base["traffic"]*intensity
            rain=base["rain"]*intensity
            failure=base["failure"]*intensity
            growth=max(0,horizon_years)*1.8 + base["population"]*intensity
            before=copy.deepcopy(m)
            # Transparent deterministic response functions: scenario inputs -> measurable deltas.
            m["traffic_delay_min"]=clamp(m["traffic_delay_min"] + traffic*.22 + rain*.035 - (12 if scenario=="evacuation" else 0),0,180)
            m["utility_reliability_pct"]=clamp(m["utility_reliability_pct"] - failure*.20 - rain*.025 + (2.5 if scenario=="baseline" else 0) + (4 if scenario=="city_optimisation" else 0))
            m["flood_exposure_pct"]=clamp(m["flood_exposure_pct"] + rain*.42 - (7 if scenario=="utility_leak" else 0))
            m["evacuation_time_min"]=clamp(m["evacuation_time_min"] + traffic*.12 + rain*.06 + failure*.08 - (8 if scenario=="evacuation" else 0),4,180)
            m["pedestrian_flow_per_min"]=clamp(m["pedestrian_flow_per_min"] + growth*4 - traffic*2,0,12000)
            m["renewable_share_pct"]=clamp(m["renewable_share_pct"] + (3 if scenario=="future_2035" else 0) - failure*.05)
            m["asset_failure_risk_pct"]=clamp(m["asset_failure_risk_pct"] + failure*.34 + rain*.08 - (5 if scenario=="utility_leak" else 0) - (4 if scenario=="city_optimisation" else 0))
            m["accessibility_index"]=clamp(m["accessibility_index"] + (4 if scenario=="baseline" else -traffic*.04-rain*.03) + (6 if scenario=="city_optimisation" else 0))
            m["economic_productivity_index"]=clamp(m["economic_productivity_index"] + growth*.12 - traffic*.10 - failure*.08)
            m["carbon_intensity_kg_mwh"]=clamp(m["carbon_intensity_kg_mwh"] - (18 if scenario=="future_2035" else 0) + failure*.15,0,1200)
            energy=self.state["energy_model"]
            energy["outage_feeders"] = min(energy["feeders"], round(failure/12)) if scenario=="power_failure" else 0
            energy["battery_soc_pct"] = clamp(energy["battery_soc_pct"] - failure*.55 + (4 if scenario=="baseline" else 0))
            energy["distribution_loss_pct"] = clamp(energy["distribution_loss_pct"] + failure*.035 - (0.4 if scenario=="baseline" else 0),0,25)
            energy["solar_generation_mw"] = round(2.1 + (0.08*horizon_years if scenario=="future_2035" else 0),2)
            energy["grid_import_mw"] = round(max(0,energy["peak_demand_mw"]-energy["solar_generation_mw"]-energy["battery_mwh"]*energy["battery_soc_pct"]/1000),2)
            mobility=self.state["mobility_model"]
            mobility["parking_occupancy_pct"] = clamp(mobility["parking_occupancy_pct"] + traffic*.22 - (10 if scenario=="evacuation" else 0))
            mobility["available_ev_chargers"] = max(0,mobility["ev_chargers"]-round(failure/8))
            affected=["simulation","coordination","time"]
            if traffic: affected += ["mobility","population"]
            if rain: affected += ["underground","weather","disaster"]
            if failure: affected += ["power","maintenance","bim"]
            if scenario=="future_2035": affected += ["development","economy"]
            if scenario in ("industrial_fire","hospital_emergency"): affected += ["disaster","bim","mobility","population"]
            if scenario=="network_outage": affected += ["coordination","power","bim"]
            if scenario=="public_gathering": affected += ["population","mobility","disaster"]
            if scenario=="extreme_pollution": affected += ["weather","population","economy"]
            if scenario=="water_shortage": affected += ["underground","disaster","maintenance"]
            if scenario=="city_optimisation": affected += list(SYSTEMS.keys())
            if scenario=="evacuation": affected += ["disaster","mobility","population"]
            affected=list(dict.fromkeys(affected))
            for key in affected:
                self.state["systems"][key]["health"]=clamp(self.state["systems"][key]["health"] - failure*.08 - rain*.025 + (1.5 if scenario=="baseline" else 0))
                self.state["systems"][key]["last_scenario"]=scenario
            self.state["revision"]+=1
            self.state["active_scenario"]=scenario
            self.state["updated_at"]=now()
            deltas={key:round(m[key]-before[key],1) for key in m}
            outcome={"id":str(uuid.uuid4()),"scenario":scenario,"label":base["label"],"intensity":intensity,"horizon_years":horizon_years,"timestamp":self.state["updated_at"],"affected_systems":affected,"agents_coordinated":20,"before":before,"after":copy.deepcopy(m),"deltas":deltas,"data_mode":"synthetic_simulation","explanation":"Deterministic what-if model; coefficients are illustrative and not calibrated against municipal sensor history."}
            self.state["last_outcome"]=outcome
            self.state["scenario_history"].append(outcome)
            self.state["timeline"].append({"revision":self.state["revision"],"timestamp":self.state["updated_at"],"scenario":scenario,"metrics":copy.deepcopy(m)})
            self.state["timeline"]=self.state["timeline"][-48:]
            with self.brain._lock:
                self.brain._state["expansion_state"]=copy.deepcopy(self.state)
                self.brain._state["updated_at"]=self.state["updated_at"]
                self.brain._state["revision"]+=1
                self.brain._persist()
            return copy.deepcopy(outcome)

    def replay(self, revision: int) -> dict[str, Any]:
        with self.lock:
            frame=next((x for x in self.state["timeline"] if x["revision"]==revision),None)
            if frame is None:
                raise ValueError("Revision not present in retained timeline")
            return copy.deepcopy(frame)
