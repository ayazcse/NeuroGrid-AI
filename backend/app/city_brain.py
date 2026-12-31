"""NEUROGRID City Brain: deterministic, auditable multi-agent simulation orchestration.

This module operates only on the platform's synthetic demonstration state. It does
not control real municipal infrastructure or dispatch real emergency services.
"""
from __future__ import annotations

from datetime import datetime, timezone
from threading import RLock
from typing import Any
import re
import uuid
from time import perf_counter

from app.storage import (load_city_brain_snapshot, save_city_brain_snapshot, storage_enabled, remote_city_brain_enabled, remote_city_brain_call)

AGENT_DEFINITIONS = [
    ("traffic", "Traffic Management Agent", "Detect congestion and coordinate signal plans", ["traffic_index"], ["signal_plan", "traffic_reroute"]),
    ("vehicle", "Vehicle Coordination Agent", "Coordinate simulated vehicle lanes and routes", ["traffic_plan", "road_status"], ["vehicle_routes", "lane_advisory"]),
    ("transit", "Public Transport Agent", "Adjust simulated public transport priority and headways", ["traffic_index", "incident_status"], ["transit_headway", "bus_priority"]),
    ("emergency", "Emergency Response Agent", "Coordinate simulated emergency corridors and response routes", ["incident_status", "road_status"], ["emergency_corridor", "response_route"]),
    ("safety", "Public Safety Agent", "Assess public safety exposure and evacuation readiness", ["incident_status", "crowd_density"], ["safety_alert", "evacuation_advisory"]),
    ("energy", "Energy Management Agent", "Balance simulated electricity demand and storage", ["energy_index"], ["energy_dispatch", "load_shift"]),
    ("water", "Water Management Agent", "Monitor simulated pressure, leakage and distribution", ["water_pressure", "water_level"], ["water_valve_plan", "leak_inspection"]),
    ("waste", "Waste Management Agent", "Optimise simulated collection routes and capacity", ["waste_capacity", "road_status"], ["collection_route"]),
    ("weather", "Weather Intelligence Agent", "Interpret weather observations and scenario forecasts", ["weather_observation"], ["weather_advisory"]),
    ("flood", "Flood Prevention Agent", "Assess rainfall accumulation and drainage risk", ["rainfall", "water_level"], ["drainage_pump_plan", "flood_zone_alert"]),
    ("environment", "Environmental Monitoring Agent", "Track synthetic air-quality and environmental indicators", ["aqi", "temperature"], ["air_quality_alert", "emission_advisory"]),
    ("lighting", "Street Lighting Agent", "Manage simulated public lighting schedules", ["daylight", "energy_budget"], ["lighting_schedule"]),
    ("building", "Building Management Agent", "Monitor simulated building systems and energy use", ["building_load", "building_health"], ["hvac_setpoint", "building_inspection"]),
    ("maintenance", "Infrastructure Maintenance Agent", "Prioritise simulated asset maintenance", ["asset_health", "road_status"], ["maintenance_work_order"]),
    ("aerial", "Aerial Monitoring Agent", "Coordinate simulated aerial observation tasks", ["incident_status", "weather_observation"], ["aerial_survey"]),
    ("healthcare", "Healthcare Coordination Agent", "Coordinate simulated hospital capacity and readiness", ["hospital_capacity", "incident_status"], ["hospital_readiness"]),
    ("logistics", "Logistics Agent", "Optimise simulated freight and warehouse movements", ["warehouse_load", "road_status"], ["freight_window", "logistics_route"]),
    ("planning", "Urban Planning Agent", "Evaluate synthetic land-use and service pressure", ["district_load", "asset_health"], ["planning_recommendation"]),
    ("network", "Network Infrastructure Agent", "Monitor simulated connectivity and service availability", ["network_health"], ["network_reroute", "capacity_alert"]),
    ("chief", "Chief AI City Brain Agent", "Prioritise cross-domain tasks and resolve agent coordination", ["all_agent_reports"], ["orchestration_plan", "conflict_resolution"]),
]

AGENT_COLLABORATORS = {
    "traffic": ["vehicle", "transit", "emergency"],
    "vehicle": ["traffic", "logistics"],
    "transit": ["traffic", "safety"],
    "emergency": ["safety", "healthcare", "traffic", "aerial"],
    "safety": ["emergency", "healthcare"],
    "energy": ["building", "lighting", "healthcare"],
    "water": ["flood", "maintenance"],
    "waste": ["logistics", "planning"],
    "weather": ["flood", "environment", "aerial"],
    "flood": ["water", "traffic", "emergency", "safety"],
    "environment": ["traffic", "energy", "planning"],
    "lighting": ["energy", "safety"],
    "building": ["energy", "maintenance"],
    "maintenance": ["planning", "traffic", "building"],
    "aerial": ["emergency", "flood", "safety"],
    "healthcare": ["emergency", "energy", "safety"],
    "logistics": ["vehicle", "transit", "waste"],
    "planning": ["maintenance", "environment", "network"],
    "network": ["energy", "healthcare", "building"],
    "chief": [],
}

SCENARIOS = {
    "normal": {"label": "Normal city operations", "agents": ["traffic", "vehicle", "transit", "energy", "water", "waste", "weather", "environment", "lighting", "building", "maintenance", "network", "chief"]},
    "peak_traffic": {"label": "Peak-hour traffic", "agents": ["traffic", "vehicle", "transit", "emergency", "safety", "logistics", "chief"]},
    "heavy_rain": {"label": "Heavy rainfall", "agents": ["weather", "flood", "water", "traffic", "vehicle", "safety", "maintenance", "chief"]},
    "urban_flood": {"label": "Urban flooding", "agents": ["flood", "water", "traffic", "vehicle", "emergency", "safety", "healthcare", "aerial", "chief"]},
    "power_shortage": {"label": "Electricity shortage", "agents": ["energy", "building", "lighting", "network", "healthcare", "logistics", "chief"]},
    "emergency": {"label": "Emergency response", "agents": ["emergency", "safety", "traffic", "vehicle", "transit", "healthcare", "aerial", "network", "chief"]},
    "road_accident": {"label": "Major road accident", "agents": ["emergency", "safety", "traffic", "vehicle", "transit", "healthcare", "aerial", "maintenance", "chief"]},
    "pollution": {"label": "Environmental pollution alert", "agents": ["environment", "traffic", "vehicle", "energy", "weather", "planning", "chief"]},
    "night": {"label": "Night-time operations", "agents": ["lighting", "energy", "safety", "traffic", "vehicle", "network", "chief"]},
    "full_optimisation": {"label": "Complete autonomous city optimisation", "agents": [x[0] for x in AGENT_DEFINITIONS]},
    "infrastructure_health": {"label": "Infrastructure health assessment", "agents": ["building", "maintenance", "planning", "network", "water", "energy", "aerial", "chief"]},
    "digital_twin_orchestration": {"label": "Cross-department digital twin orchestration", "agents": [x[0] for x in AGENT_DEFINITIONS]},
}

def _now() -> str:
    return datetime.now(timezone.utc).isoformat()

class CityBrain:
    def __init__(self) -> None:
        self._lock = RLock()
        self._state: dict[str, Any] = {
            "mode": "synthetic_simulation",
            "traffic_index": 68.0,
            "energy_index": 72.0,
            "aqi": 42.0,
            "water_pressure": 71.0,
            "rainfall_mm": 0.0,
            "flood_risk": 12.0,
            "network_health": 98.0,
            "hospital_capacity": 76.0,
            "road_blocked": False,
            "emergency_corridor": False,
            "signal_plan": "adaptive_normal",
            "vehicle_reroutes": 0,
            "vehicle_reroutes_active": False,
            "energy_shift_percent": 0.0,
            "water_leak_detected": False,
            "lighting_mode": "day",
            "active_scenario": "normal",
            "last_command": None,
            "revision": 0,
            "updated_at": _now(),
        }
        self._agents = {key: {"id": key, "name": name, "responsibility": role, "inputs": inputs, "capabilities": capabilities, "status": "idle", "tasks_completed": 0, "errors": 0, "last_action": None, "last_seen": _now(), "performance_ms": 0.0} for key, name, role, inputs, capabilities in AGENT_DEFINITIONS}
        self._events: list[dict[str, Any]] = []
        self._messages: list[dict[str, Any]] = []
        self._executed: set[str] = set()
        self._executed_order: list[str] = []
        self._persistence_status = "memory_only"
        try:
            if remote_city_brain_enabled():
                persisted = remote_city_brain_call("load_snapshot").get("snapshot")
                self._persistence_status = "supabase_postgresql"
                if persisted:
                    self._state = persisted.get("state", self._state)
                    restored_agents = persisted.get("agents", [])
                    if len(restored_agents) == 20:
                        self._agents = {agent["id"]: agent for agent in restored_agents}
                    self._events = persisted.get("events", [])[:120]
                    self._messages = persisted.get("messages", [])[:120]
                    self._executed_order = persisted.get("executed_commands", [])[-1000:]
                    self._executed = set(self._executed_order)
                else:
                    self._record("system", "City Brain initialised", "All 20 specialist agents registered; Supabase PostgreSQL persistence enabled; simulation mode only.", "success")
            elif storage_enabled():
                persisted = load_city_brain_snapshot()
                self._persistence_status = "postgresql"
                if persisted:
                    self._state = persisted.get("state", self._state)
                    restored_agents = persisted.get("agents", [])
                    if len(restored_agents) == 20:
                        self._agents = {agent["id"]: agent for agent in restored_agents}
                    self._events = persisted.get("events", [])[:120]
                    self._messages = persisted.get("messages", [])[:120]
                    self._executed_order = persisted.get("executed_commands", [])[-1000:]
                    self._executed = set(self._executed_order)
                else:
                    self._record("system", "City Brain initialised", "All 20 specialist agents registered; PostgreSQL persistence enabled; simulation mode only.", "success")
            else:
                self._record("system", "City Brain initialised", "All 20 specialist agents registered; memory-only simulation mode.", "info")
        except Exception:
            self._persistence_status = "memory_only_storage_error"
            self._record("system", "City Brain initialised", "Durable storage unavailable; using volatile in-memory simulation state.", "warning")

    def _record(self, source: str, title: str, detail: str, severity: str = "info", target: str | None = None) -> None:
        self._events.insert(0, {"id": str(uuid.uuid4()), "timestamp": _now(), "source": source, "target": target, "title": title, "detail": detail, "severity": severity, "data_mode": "synthetic_simulation"})
        del self._events[120:]

    def _message(self, source: str, target: str, kind: str, payload: dict[str, Any]) -> None:
        self._messages.insert(0, {"id": str(uuid.uuid4()), "timestamp": _now(), "from": source, "to": target, "type": kind, "payload": payload})
        del self._messages[120:]

    def _persist(self) -> None:
        try:
            if remote_city_brain_enabled():
                self._persistence_status = "supabase_postgresql"
                remote_city_brain_call("save_snapshot", snapshot=self.snapshot())
            elif storage_enabled():
                self._persistence_status = "postgresql"
                save_city_brain_snapshot(self.snapshot())
        except Exception:
            self._persistence_status = "memory_only_storage_error"

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            agents = list(self._agents.values())
            return {"platform": "NEUROGRID CITY BRAIN", "mode": "synthetic_simulation", "persistence": self._persistence_status, "updated_at": self._state["updated_at"], "revision": self._state["revision"], "city_health_score": round(max(0, min(100, 100 - self._state["traffic_index"]*.18 - self._state["aqi"]*.12 - self._state["flood_risk"]*.16 + self._state["network_health"]*.18)), 1), "state": dict(self._state), "agents": agents, "agent_count": len(agents), "active_agents": sum(a["status"] in ("thinking", "executing") for a in agents), "events": self._events[:30], "messages": self._messages[:30], "executed_commands": self._executed_order[-1000:], "scenarios": [{"id": k, "label": v["label"]} for k,v in SCENARIOS.items()]}

    def refresh_from_storage(self) -> bool:
        """Refresh this process from the latest durable snapshot before worker execution."""
        if remote_city_brain_enabled():
            persisted = remote_city_brain_call("load_snapshot").get("snapshot")
            persistence_label = "supabase_postgresql"
        elif storage_enabled():
            persisted = load_city_brain_snapshot()
            persistence_label = "postgresql"
        else:
            return False
        if not persisted:
            return False
        with self._lock:
            self._state = persisted.get("state", self._state)
            restored_agents = persisted.get("agents", [])
            if len(restored_agents) == 20:
                self._agents = {agent["id"]: agent for agent in restored_agents}
            self._events = persisted.get("events", [])[:120]
            self._messages = persisted.get("messages", [])[:120]
            self._executed_order = persisted.get("executed_commands", [])[-1000:]
            self._executed = set(self._executed_order)
            self._persistence_status = persistence_label
        return True

    def _execute_agent(self, key: str, command_id: str, context: str) -> dict[str, Any]:
        started = perf_counter()
        agent = self._agents[key]
        agent["status"] = "thinking"
        agent["last_seen"] = _now()
        state = self._state
        actions: list[str] = []
        detail = ""
        if key == "traffic":
            if "rain" in context or "flood" in context: state["signal_plan"] = "rain_safe_extended_clearance"; state["traffic_index"] = max(25, state["traffic_index"] - 7); detail = "Rain-safe signal clearance applied; high-risk links flagged."
            elif "peak" in context or "traffic" in context or "optim" in context: state["signal_plan"] = "adaptive_demand_balanced"; state["traffic_index"] = max(25, state["traffic_index"] - 12); detail = "Adaptive signal plan applied to simulated intersections."
            else: state["signal_plan"] = "adaptive_normal"; detail = "Normal adaptive signal cycle maintained."
            actions.append("signal_plan_updated")
        elif key == "vehicle":
            if "traffic" in context or "accident" in context or "flood" in context or "rain" in context: state["vehicle_reroutes"] += 8; state["traffic_index"] = max(20, state["traffic_index"] - 5); detail = "Eight simulated vehicles assigned alternate safe corridors."
            else: detail = "Lane-following and route consistency checked."
            actions.append("vehicle_routes_updated")
        elif key == "transit":
            detail = "Simulated bus headways adjusted and priority windows published."; actions.append("transit_headway_updated")
        elif key == "emergency":
            if any(w in context for w in ("emergency", "accident", "flood", "dispatch", "rain")):
                state["emergency_corridor"] = True; detail = "Protected simulated emergency corridor reserved; no real dispatch performed."
            else: detail = "Emergency route readiness verified."
            actions.append("emergency_corridor_updated")
        elif key == "safety":
            detail = "Public safety exposure reviewed; evacuation advisory refreshed."; actions.append("safety_advisory_updated")
        elif key == "energy":
            if "power" in context or "electric" in context or "consumption" in context or "optim" in context:
                state["energy_shift_percent"] = min(25, state["energy_shift_percent"] + 12); state["energy_index"] = max(25, state["energy_index"] - 9); detail = "Simulated flexible load shifted by 12%; demand index reduced."
            else: detail = "Demand and reserve balance checked."
            actions.append("energy_dispatch_updated")
        elif key == "water":
            state["water_leak_detected"] = False if "rain" not in context else state["water_leak_detected"]; detail = "Pressure zones balanced; leak inspection priority refreshed."; actions.append("water_distribution_updated")
        elif key == "waste":
            detail = "Collection route sequence optimised against simulated road status."; actions.append("waste_routes_updated")
        elif key == "weather":
            detail = "Weather observation context assessed; forecast risk advisory published."; actions.append("weather_advisory_updated")
        elif key == "flood":
            if "rain" in context or "flood" in context: state["rainfall_mm"] = max(state["rainfall_mm"], 42.0); state["flood_risk"] = min(95, state["flood_risk"] + 18); detail = "Synthetic rainfall scenario raised; drainage pumps and flood watch activated."
            else: detail = "Drainage capacity and water-level risk reviewed."
            actions.append("drainage_plan_updated")
        elif key == "environment":
            if "pollution" in context or "air" in context: state["aqi"] = max(10, state["aqi"] - 8); detail = "Emission-reduction advisory applied to simulated district profile."
            else: detail = "Air-quality and temperature indicators reviewed."
            actions.append("environmental_advisory_updated")
        elif key == "lighting":
            if "night" in context: state["lighting_mode"] = "night_adaptive"; detail = "Street-lighting schedule switched to night-adaptive mode."
            else: detail = "Street-lighting schedule and energy budget reconciled."
            actions.append("lighting_schedule_updated")
        elif key == "building":
            detail = "HVAC setpoints and building load profile optimised in simulation."; actions.append("building_controls_updated")
        elif key == "maintenance":
            detail = "Priority maintenance work orders ranked by simulated asset condition."; actions.append("maintenance_plan_updated")
        elif key == "aerial":
            detail = "Simulated aerial survey assigned to incident and flood-prone zones."; actions.append("aerial_survey_assigned")
        elif key == "healthcare":
            state["hospital_capacity"] = min(96, state["hospital_capacity"] + 5); detail = "Hospital readiness reserve increased in the simulated model."; actions.append("hospital_readiness_updated")
        elif key == "logistics":
            detail = "Warehouse dispatch windows and freight routes optimised."; actions.append("logistics_plan_updated")
        elif key == "planning":
            detail = "District service pressure reviewed; planning recommendation generated."; actions.append("planning_recommendation_created")
        elif key == "network":
            state["network_health"] = min(100, state["network_health"] + 1); detail = "Network capacity and alternate service path verified."; actions.append("network_health_updated")
        elif key == "chief":
            detail = "Cross-agent reports reconciled; priority order and shared-state revision committed."; actions.append("city_state_committed")
        agent["status"] = "executing"
        agent["tasks_completed"] += 1
        agent["last_action"] = {"command_id": command_id, "actions": actions, "detail": detail, "at": _now()}
        agent["performance_ms"] = round((perf_counter() - started) * 1000, 3)
        agent["status"] = "idle"
        self._record(agent["name"], actions[0], detail, "success")
        return {"agent_id": key, "agent": agent["name"], "status": "completed", "actions": actions, "detail": detail}

    def run(self, command: str, scenario: str | None = None, request_id: str | None = None) -> dict[str, Any]:
        clean = re.sub(r"\s+", " ", command.strip())[:500]
        if not clean:
            raise ValueError("Command cannot be empty")
        if scenario and scenario not in SCENARIOS:
            raise ValueError("Unsupported scenario")
        command_id = request_id or str(uuid.uuid4())
        with self._lock:
            if command_id in self._executed:
                return {"duplicate": True, "command_id": command_id, "message": "Duplicate request ignored; no actions repeated.", "snapshot": self.snapshot()}
            self._executed.add(command_id)
            self._executed_order.append(command_id)
            if len(self._executed_order) > 1000:
                expired = self._executed_order.pop(0)
                self._executed.discard(expired)
            lowered = clean.lower()
            chosen = scenario or ("full_optimisation" if any(x in lowered for x in ("complete autonomous", "full autonomous", "all agents")) else "peak_traffic" if "traffic" in lowered else "heavy_rain" if "rain" in lowered else "power_shortage" if any(x in lowered for x in ("electric", "power", "consumption")) else "emergency" if any(x in lowered for x in ("emergency", "dispatch", "accident")) else "pollution" if any(x in lowered for x in ("pollution", "aqi", "air quality")) else "infrastructure_health" if "infrastructure" in lowered else "normal")
            agent_ids = SCENARIOS[chosen]["agents"]
            self._state["active_scenario"] = chosen
            self._state["emergency_corridor"] = chosen in ("emergency", "road_accident", "urban_flood") or any(term in lowered for term in ("flood", "evacuation", "emergency", "accident"))
            self._state["vehicle_reroutes_active"] = chosen in ("peak_traffic", "heavy_rain", "urban_flood", "emergency", "road_accident") or any(term in lowered for term in ("traffic", "rain", "flood", "evacuation", "road failure"))
            if chosen == "digital_twin_orchestration" and "monsoon_flood" not in lowered:
                self._state["rainfall_mm"] = 0.0
                self._state["flood_risk"] = 12.0
            if chosen == "normal":
                self._state["lighting_mode"] = "day_adaptive"
            self._state["last_command"] = clean
            self._record("Chief AI City Brain Agent", "Command accepted", f"{clean} · scenario={chosen}", "info")
            results = []
            for key in agent_ids:
                if key != "chief":
                    self._message(key, "chief", "agent_report", {"scenario": chosen, "command_id": command_id})
                task_started = perf_counter()
                try:
                    results.append(self._execute_agent(key, command_id, lowered))
                    for target in AGENT_COLLABORATORS.get(key, []):
                        if target in agent_ids:
                            self._message(key, target, "shared_state_update", {"scenario": chosen, "command_id": command_id, "state_revision": self._state["revision"] + 1})
                    if key != "chief":
                        self._message("chief", key, "coordination_ack", {"command_id": command_id, "accepted": True})
                except Exception as exc:
                    agent = self._agents[key]
                    agent["status"] = "error"
                    agent["errors"] += 1
                    agent["performance_ms"] = round((perf_counter() - task_started) * 1000, 3) if "task_started" in locals() else 0.0
                    agent["last_seen"] = _now()
                    self._record(agent["name"], "Agent task failed", str(exc)[:240], "critical")
                    results.append({"agent_id": key, "agent": agent["name"], "status": "failed", "actions": [], "detail": "Task failed safely; orchestration continued."})
                    agent["status"] = "idle"
            self._state["revision"] += 1
            self._state["updated_at"] = _now()
            self._record("City Brain", "Orchestration completed", f"{len(results)} agents completed; shared state revision {self._state['revision']}.", "success")
            self._persist()
            return {"command_id": command_id, "command": clean, "scenario": {"id": chosen, "label": SCENARIOS[chosen]["label"]}, "status": "completed" if all(item["status"] == "completed" for item in results) else "completed_with_errors", "data_mode": "synthetic_simulation", "agents_invoked": len(results), "results": results, "scene_effects": dict(self._state), "snapshot": self.snapshot()}

brain = CityBrain()
