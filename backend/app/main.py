from datetime import datetime, timezone
from typing import Literal
import math
import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(
    title="NeuroGrid AI API",
    version="1.0.0",
    description="Demo smart-city digital twin and urban intelligence API."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

DISTRICTS = [
    {"id": "central", "name": "Central District", "traffic": 72, "aqi": 42, "energy_mw": 2.4, "water_capacity": 64, "risk": "moderate"},
    {"id": "north", "name": "North Quarter", "traffic": 48, "aqi": 31, "energy_mw": 1.8, "water_capacity": 73, "risk": "low"},
    {"id": "east", "name": "East Innovation", "traffic": 86, "aqi": 61, "energy_mw": 2.9, "water_capacity": 58, "risk": "elevated"},
    {"id": "west", "name": "West Residential", "traffic": 34, "aqi": 25, "energy_mw": 1.3, "water_capacity": 69, "risk": "low"},
]

class ScenarioRequest(BaseModel):
    district_id: str
    traffic_delta: float = Field(default=0, ge=-50, le=100)
    energy_delta: float = Field(default=0, ge=-50, le=100)
    horizon_hours: int = Field(default=24, ge=1, le=168)

@app.get("/")
def root():
    return {"service": "NeuroGrid AI", "status": "operational", "mode": "demonstration"}

@app.get("/health")
def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

@app.get("/api/city")
def city():
    return {
        "city_id": "metro-alpha",
        "name": "Metro City Alpha",
        "mode": "synthetic_demo",
        "districts": DISTRICTS,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

@app.get("/api/telemetry")
def telemetry(district_id: str | None = None, points: int = 24):
    points = max(1, min(points, 168))
    now = datetime.now(timezone.utc)
    result = []
    for i in range(points):
        hour = points - i - 1
        t = now.timestamp() - hour * 3600
        traffic = 48 + 18 * math.sin(i / 3.2) + (22 if i % 24 in range(7, 10) else 0)
        energy = 58 + 12 * math.cos(i / 4.1) + (14 if i % 24 >= 18 else 0)
        pollution = 30 + 8 * math.sin(i / 5.0) + (9 if i % 24 in range(8, 12) else 0)
        result.append({
            "timestamp": datetime.fromtimestamp(t, timezone.utc).isoformat(),
            "traffic_index": round(max(0, min(100, traffic)), 2),
            "energy_index": round(max(0, min(100, energy)), 2),
            "pollution_index": round(max(0, min(100, pollution)), 2),
            "district_id": district_id or "citywide",
            "data_mode": "synthetic_demo",
        })
    return {"count": len(result), "data": result}

@app.get("/api/analytics/summary")
def summary():
    return {
        "mobility_index": 68,
        "air_quality_index": 42,
        "energy_demand_mw": 8.42,
        "water_network_capacity_pct": 96.4,
        "districts_monitored": len(DISTRICTS),
        "data_mode": "synthetic_demo",
    }

@app.post("/api/simulate")
def simulate(request: ScenarioRequest):
    district = next((d for d in DISTRICTS if d["id"] == request.district_id), None)
    if district is None:
        return {"error": "Unknown district", "district_id": request.district_id}
    traffic = min(100, max(0, district["traffic"] + request.traffic_delta))
    energy = min(100, max(0, 60 + request.energy_delta))
    pressure = round((traffic + energy + district["aqi"]) / 3, 2)
    return {
        "district_id": request.district_id,
        "horizon_hours": request.horizon_hours,
        "baseline": {"traffic": district["traffic"], "energy": 60},
        "scenario": {"traffic": traffic, "energy": energy},
        "projected_pressure_score": pressure,
        "interpretation": "Elevated operating pressure" if pressure >= 65 else "Within demo operating envelope",
        "data_mode": "synthetic_demo",
    }

@app.get("/api/forecast/{metric}")
def forecast(metric: Literal["traffic", "energy", "pollution"], horizon: int = 24):
    horizon = max(1, min(horizon, 72))
    base = {"traffic": 52, "energy": 64, "pollution": 34}[metric]
    amplitude = {"traffic": 13, "energy": 9, "pollution": 7}[metric]
    values = [
        {"step": i + 1, "prediction": round(base + amplitude * math.sin((i + 3) / 5), 2)}
        for i in range(horizon)
    ]
    return {
        "metric": metric,
        "horizon": horizon,
        "model": "seasonal_baseline_demo",
        "predictions": values,
        "note": "Illustrative baseline forecast, not a model trained on verified municipal observations.",
    }

@app.get("/api/anomalies")
def anomalies(points: int = 48, threshold: float = 2.8):
    """Explainable robust outlier detection over the generated demo telemetry."""
    points = max(12, min(points, 168))
    threshold = max(1.5, min(threshold, 6.0))
    series = telemetry(points=points)["data"]
    metrics = {
        "traffic_index": [row["traffic_index"] for row in series],
        "energy_index": [row["energy_index"] for row in series],
        "pollution_index": [row["pollution_index"] for row in series],
    }
    findings = []
    for metric, values in metrics.items():
        center = float(np.median(values))
        deviations = [abs(value - center) for value in values]
        mad = float(np.median(deviations))
        scale = max(1.0, 1.4826 * mad)
        for row, value in zip(series, values):
            robust_z = (value - center) / scale
            if abs(robust_z) >= threshold:
                findings.append({
                    "timestamp": row["timestamp"],
                    "metric": metric,
                    "observed": round(value, 2),
                    "baseline_median": round(center, 2),
                    "robust_z_score": round(robust_z, 2),
                    "severity": "high" if abs(robust_z) >= threshold * 1.5 else "medium",
                    "method": "median_absolute_deviation",
                })
    findings.sort(key=lambda item: abs(item["robust_z_score"]), reverse=True)
    return {
        "count": len(findings),
        "threshold": threshold,
        "method": "robust_mad",
        "findings": findings[:30],
        "data_mode": "synthetic_demo",
        "note": "Anomaly scores are computed from illustrative generated telemetry, not verified city sensor feeds.",
    }


@app.get("/api/risk-score/{district_id}")
def district_risk_score(district_id: str):
    """Transparent weighted risk index with component-level contributions."""
    district = next((item for item in DISTRICTS if item["id"] == district_id), None)
    if district is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Unknown district")
    components = {
        "mobility": {"value": district["traffic"], "weight": 0.35},
        "air_quality": {"value": district["aqi"], "weight": 0.30},
        "energy": {"value": round(district["energy_mw"] / 3.5 * 100, 2), "weight": 0.20},
        "water_stress": {"value": 100 - district["water_capacity"], "weight": 0.15},
    }
    score = round(sum(part["value"] * part["weight"] for part in components.values()), 2)
    band = "critical" if score >= 75 else "high" if score >= 60 else "moderate" if score >= 40 else "low"
    ranked = sorted(
        ({"component": key, "weighted_contribution": round(value["value"] * value["weight"], 2)}
         for key, value in components.items()),
        key=lambda item: item["weighted_contribution"],
        reverse=True,
    )
    return {
        "district_id": district_id,
        "risk_score": score,
        "risk_band": band,
        "components": components,
        "top_pressure_drivers": ranked,
        "method": "explainable_weighted_index_v1",
        "data_mode": "synthetic_demo",
    }
