from datetime import datetime, timezone
import asyncio
import logging
from typing import Literal
import json
import math
import re
import io
import pandas as pd
import numpy as np
from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from functools import lru_cache
import os
import hmac
import uuid
from fastapi import Header
from app.storage import (
    storage_enabled, initialize_storage, insert_telemetry, insert_telemetry_batch, read_telemetry,
    upsert_automation_rule, list_automation_rules, evaluate_stored_rules,
    list_automation_alerts, acknowledge_automation_alert,
    enqueue_city_brain_job, get_city_brain_job,
    remote_city_brain_enabled, remote_city_brain_call,
)

app = FastAPI(
    title="NeuroGrid AI API",
    version="1.0.0",
    description="Demo smart-city digital twin and urban intelligence API."
)

# Keep the browser API surface restricted to the published dashboard and
# explicitly configured customer frontends. A wildcard is never accepted.
DEFAULT_CORS_ORIGIN = "https://neurogrid-ai.onrender.com"
configured_cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip() and origin.strip() != "*"
]
CORS_ORIGINS = list(dict.fromkeys([DEFAULT_CORS_ORIGIN, *configured_cors_origins]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Accept", "Content-Type", "X-API-Key"],
)

@app.middleware("http")
async def apply_security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.scheme == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response

DISTRICTS = [
    {"id": "central", "name": "Central District", "traffic": 72, "aqi": 42, "energy_mw": 2.4, "water_capacity": 64, "risk": "moderate"},
    {"id": "north", "name": "North Quarter", "traffic": 48, "aqi": 31, "energy_mw": 1.8, "water_capacity": 73, "risk": "low"},
    {"id": "east", "name": "East Innovation", "traffic": 86, "aqi": 61, "energy_mw": 2.9, "water_capacity": 58, "risk": "elevated"},
    {"id": "west", "name": "West Residential", "traffic": 34, "aqi": 25, "energy_mw": 1.3, "water_capacity": 69, "risk": "low"},
]

class TelemetryIngestRequest(BaseModel):
    district_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$")
    event_id: str | None = Field(default=None, min_length=1, max_length=128, pattern=r"^[A-Za-z0-9._:-]+$")
    metric: Literal["traffic_index", "energy_index", "pollution_index", "temperature", "humidity", "water_pressure", "vibration"]
    value: float = Field(ge=-100000, le=100000, allow_inf_nan=False)
    unit: str = Field(default="index", min_length=1, max_length=24)
    observed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    source: str = Field(default="customer_api", min_length=1, max_length=120)

    @field_validator("observed_at")
    @classmethod
    def observed_at_must_include_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("observed_at must include a timezone offset")
        return value


class BatchTelemetryIngestRequest(BaseModel):
    records: list[TelemetryIngestRequest] = Field(min_length=1, max_length=250)

    @field_validator("records")
    @classmethod
    def event_ids_must_be_unique_within_batch(cls, records: list[TelemetryIngestRequest]):
        event_ids = [record.event_id for record in records if record.event_id]
        if len(event_ids) != len(set(event_ids)):
            raise ValueError("event_id values must be unique within a batch")
        return records


def _configured_tenant_keys() -> list[tuple[str, str]]:
    """Load customer credentials from secrets; keys are never exposed in API responses."""
    raw = os.getenv("TENANT_API_KEYS", "").strip()
    if raw:
        try:
            mapping = json.loads(raw)
        except json.JSONDecodeError:
            raise HTTPException(status_code=503, detail="Tenant API key configuration is invalid")
        if not isinstance(mapping, dict) or not mapping:
            raise HTTPException(status_code=503, detail="Tenant API key configuration is invalid")
        credentials = [(str(key), str(tenant)) for key, tenant in mapping.items()]
    else:
        # Backward-compatible single-tenant mode. Use TENANT_API_KEYS for customer isolation.
        legacy = os.getenv("API_INGEST_KEY", "").strip()
        credentials = [(legacy, "default")] if legacy else []
    if not credentials:
        raise HTTPException(status_code=503, detail="Secure telemetry ingestion is not configured")
    for key, tenant in credentials:
        if len(key) < 32 or len(key) > 256 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", tenant):
            raise HTTPException(status_code=503, detail="Tenant API key configuration is invalid")
    return credentials


def require_ingest_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> str:
    """Authenticate the request and resolve its isolated tenant identifier."""
    credentials = _configured_tenant_keys()
    if not x_api_key:
        raise HTTPException(status_code=401, detail="Missing API key")
    if len(x_api_key) > 256:
        raise HTTPException(status_code=401, detail="Invalid API key")
    matched_tenant = None
    for candidate, tenant_id in credentials:
        if hmac.compare_digest(x_api_key, candidate):
            matched_tenant = tenant_id
    if matched_tenant is None:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return matched_tenant


class ScenarioRequest(BaseModel):
    district_id: str
    traffic_delta: float = Field(default=0, ge=-50, le=100)
    energy_delta: float = Field(default=0, ge=-50, le=100)
    horizon_hours: int = Field(default=24, ge=1, le=168)


class AutomationRule(BaseModel):
    rule_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$")
    name: str = Field(min_length=1, max_length=100)
    metric: Literal["traffic_index", "energy_index", "pollution_index", "temperature", "humidity", "water_pressure", "vibration"]
    operator: Literal[">", ">=", "<", "<=", "=="]
    threshold: float = Field(allow_inf_nan=False, ge=-100000, le=100000)
    severity: Literal["info", "warning", "critical"] = "warning"
    enabled: bool = True


class AutomationObservation(BaseModel):
    district_id: str = Field(default="demo", min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$")
    metric: Literal["traffic_index", "energy_index", "pollution_index", "temperature", "humidity", "water_pressure", "vibration"]
    value: float = Field(allow_inf_nan=False, ge=-100000, le=100000)
    observed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @field_validator("observed_at")
    @classmethod
    def automation_timestamp_must_be_aware(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("observed_at must include a timezone offset")
        return value


class AutomationEvaluateRequest(BaseModel):
    rules: list[AutomationRule] = Field(min_length=1, max_length=30)
    observations: list[AutomationObservation] = Field(min_length=1, max_length=250)

    @field_validator("rules")
    @classmethod
    def rule_ids_must_be_unique(cls, rules: list[AutomationRule]):
        identifiers = [rule.rule_id for rule in rules]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("rule_id values must be unique")
        return rules

@app.get("/")
def root():
    return {"service": "NeuroGrid AI", "status": "operational", "mode": "demonstration"}




# A zero-cost worker runs inside the existing Render web service. Jobs remain
# durable in Supabase while the free web instance is asleep or restarting.
_city_brain_worker_task: asyncio.Task | None = None
_city_brain_worker_log = logging.getLogger("neurogrid.city_brain.worker")


async def _city_brain_worker_loop() -> None:
    _city_brain_worker_log.info("Supabase-backed City Brain queue consumer started.")
    while True:
        try:
            claimed = await asyncio.to_thread(remote_city_brain_call, "claim")
            job = claimed.get("job")
            if not job:
                await asyncio.sleep(3)
                continue
            request_id = job["request_id"]
            _city_brain_worker_log.info("Claimed job %s (attempt %s).", request_id, job.get("attempts"))
            try:
                await asyncio.to_thread(city_brain.refresh_from_storage)
                result = await asyncio.to_thread(
                    city_brain.run, job["command"], job.get("scenario"), request_id
                )
                await asyncio.to_thread(
                    remote_city_brain_call, "finish", job_id=job["id"],
                    status="completed", result=result
                )
            except Exception as exc:
                attempts = int(job.get("attempts") or 1)
                status = "failed" if attempts >= 3 else "retry"
                await asyncio.to_thread(
                    remote_city_brain_call, "finish", job_id=job["id"],
                    status=status, error=f"{type(exc).__name__}: {exc}",
                    retry_delay_seconds=min(60, 2 ** attempts)
                )
                _city_brain_worker_log.exception("City Brain job %s failed (%s).", request_id, status)
        except asyncio.CancelledError:
            _city_brain_worker_log.info("City Brain queue consumer stopping.")
            raise
        except Exception:
            _city_brain_worker_log.exception("City Brain queue polling failed; retrying.")
            await asyncio.sleep(8)


@app.on_event("startup")
async def start_city_brain_worker() -> None:
    global _city_brain_worker_task
    if remote_city_brain_enabled() and (_city_brain_worker_task is None or _city_brain_worker_task.done()):
        _city_brain_worker_task = asyncio.create_task(_city_brain_worker_loop())


@app.on_event("shutdown")
async def stop_city_brain_worker() -> None:
    global _city_brain_worker_task
    if _city_brain_worker_task and not _city_brain_worker_task.done():
        _city_brain_worker_task.cancel()
        try:
            await _city_brain_worker_task
        except asyncio.CancelledError:
            pass
    _city_brain_worker_task = None

@app.get("/health")
def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}


# Provider-backed live weather feed. This is real external observation data,
# kept separate from the synthetic city simulation and never used as a fallback.
_LIVE_WEATHER_CACHE = {"expires_at": 0.0, "payload": None}

@app.get("/api/live/weather")
async def live_weather():
    """Return current provider observations for Alpha II, Greater Noida."""
    import time
    now = time.time()
    cached = _LIVE_WEATHER_CACHE.get("payload")
    if cached and now < _LIVE_WEATHER_CACHE.get("expires_at", 0):
        return {**cached, "cache": "hit"}

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=4.0)) as client:
            geo = await client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": "Alpha II, Greater Noida", "count": 10, "language": "en", "format": "json"},
            )
            geo.raise_for_status()
            results = geo.json().get("results") or []
            # Prefer a Greater Noida / Gautam Buddha Nagar result, never silently
            # substitute a different city if the requested locality is unresolved.
            match = next(
                (item for item in results
                 if "greater noida" in (item.get("name", "") + " " + item.get("admin2", "") + " " + item.get("admin1", "")).lower()),
                None,
            )
            if match is None:
                raise RuntimeError("Alpha II / Greater Noida could not be resolved by the geocoding provider")
            weather = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": match["latitude"],
                    "longitude": match["longitude"],
                    "current": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m",
                    "timezone": "Asia/Kolkata",
                },
            )
            weather.raise_for_status()
            body = weather.json()
            current = body.get("current")
            if not current or not current.get("time"):
                raise RuntimeError("Weather provider returned no current observation")
            payload = {
                "status": "LIVE",
                "provider": "Open-Meteo",
                "data_mode": "provider_live_observations",
                "location": {
                    "requested": "Alpha II, Greater Noida, India",
                    "resolved_name": match.get("name"),
                    "admin1": match.get("admin1"),
                    "admin2": match.get("admin2"),
                    "latitude": match["latitude"],
                    "longitude": match["longitude"],
                },
                "observed_at": current["time"],
                "timezone": body.get("timezone", "Asia/Kolkata"),
                "current": current,
                "units": body.get("current_units", {}),
                "attribution": "Weather data by Open-Meteo",
                "cache_seconds": 60,
            }
            _LIVE_WEATHER_CACHE["payload"] = payload
            _LIVE_WEATHER_CACHE["expires_at"] = now + 60
            return {**payload, "cache": "miss"}
    except Exception as exc:
        # No synthetic fallback: unavailable means unavailable.
        return {
            "status": "OFFLINE",
            "provider": "Open-Meteo",
            "data_mode": "unavailable",
            "location": "Alpha II, Greater Noida, India",
            "observed_at": None,
            "error": str(exc)[:240],
        }


@app.get("/api/live/status")
def live_status():
    """Expose feed readiness without disclosing credentials or secret values."""
    tomtom_configured = bool(os.getenv("TOMTOM_API_KEY", "").strip())
    return {
        "platform": "NeuroGrid AI",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "feeds": {
            "weather": {"provider": "Open-Meteo", "mode": "provider_live_observations", "endpoint": "/api/live/weather"},
            "traffic": {"provider": "TomTom", "mode": "configured" if tomtom_configured else "awaiting_api_key", "credential_present": tomtom_configured},
            "vehicle_gps": {"mode": "awaiting_authorized_device_telemetry", "endpoint": "/api/telemetry/ingest"},
            "crowd_cameras": {"mode": "awaiting_authorized_camera_feed"},
            "water_sensors": {"mode": "awaiting_sensor_telemetry"},
            "ambulance_dispatch": {"mode": "awaiting_authorized_dispatch_integration"},
        },
        "storage": {"provider": "PostgreSQL", "configured": storage_enabled()},
        "simulation": {"mode": "synthetic_demo", "kept_separate_from_live_feeds": True},
    }


@app.get("/api/storage/status")
def storage_status():
    if not storage_enabled():
        return {"status": "disabled", "provider": "postgresql", "configured": False}
    try:
        initialize_storage()
        return {"status": "connected", "provider": "postgresql", "configured": True}
    except Exception:
        return {"status": "error", "provider": "postgresql", "configured": True}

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
    if district_id and district_id not in {d["id"] for d in DISTRICTS}:
        raise HTTPException(status_code=404, detail="Unknown district")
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
        raise HTTPException(status_code=404, detail="Unknown district")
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

@lru_cache(maxsize=3)
def _trained_demo_model(metric: str):
    """Train and evaluate a reproducible model on generated demo signals."""
    rng = np.random.default_rng(2026)
    hours = np.arange(24 * 120, dtype=float)
    daily = np.sin(2 * np.pi * hours / 24)
    weekly = np.sin(2 * np.pi * hours / (24 * 7))
    base, day_amp, week_amp, trend_amp = {
        "traffic": (51, 15, 8, 5),
        "energy": (63, 10, 12, 4),
        "pollution": (33, 7, 4, 3),
    }[metric]
    values = np.clip(base + day_amp * daily + week_amp * weekly + trend_amp * (hours / len(hours)) + rng.normal(0, 2.2, len(hours)), 0, 100)
    features = np.column_stack([hours % 24, hours % (24 * 7), daily, weekly, hours / len(hours)])
    X_train, X_test, y_train, y_test = train_test_split(features, values, test_size=0.2, shuffle=False)
    model = RandomForestRegressor(n_estimators=100, max_depth=8, min_samples_leaf=3, random_state=42, n_jobs=-1)
    model.fit(X_train, y_train)
    holdout_predictions = model.predict(X_test)
    holdout_residuals = y_test - holdout_predictions
    residual_std = float(np.std(holdout_residuals, ddof=1))

    # Compare with a simple hour-of-week seasonal mean using training rows only.
    train_hours = hours[:len(X_train)]
    seasonal_profile = np.full(168, float(np.mean(y_train)))
    for hour_bucket in range(168):
        bucket_values = y_train[(train_hours.astype(int) % 168) == hour_bucket]
        if len(bucket_values):
            seasonal_profile[hour_bucket] = float(np.mean(bucket_values))
    seasonal_baseline = np.asarray([seasonal_profile[int(v) % 168] for v in X_test[:, 1]])
    model_mae = float(mean_absolute_error(y_test, holdout_predictions))
    baseline_mae = float(mean_absolute_error(y_test, seasonal_baseline))
    evaluation = {
        "mae": round(model_mae, 3),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, holdout_predictions))), 3),
        "r2": round(float(r2_score(y_test, holdout_predictions)), 4),
        "baseline_mae": round(baseline_mae, 3),
        "skill_vs_seasonal_baseline_pct": round((1 - model_mae / baseline_mae) * 100, 2) if baseline_mae > 0 else 0.0,
    }
    return model, evaluation, len(X_train), len(X_test), residual_std


@app.get("/api/forecast/{metric}")
def forecast(metric: Literal["traffic", "energy", "pollution"], horizon: int = 24):
    horizon = max(1, min(horizon, 72))
    model, evaluation, training_rows, test_rows, residual_std = _trained_demo_model(metric)
    future_hours = np.arange(24 * 120, 24 * 120 + horizon, dtype=float)
    features = np.column_stack([future_hours % 24, future_hours % (24 * 7), np.sin(2 * np.pi * future_hours / 24), np.sin(2 * np.pi * future_hours / (24 * 7)), future_hours / (24 * 120)])
    predictions = np.clip(model.predict(features), 0, 100)
    values = [{"step": i + 1, "prediction": round(float(v), 2), "lower": round(float(max(0, v - 1.96 * residual_std)), 2), "upper": round(float(min(100, v + 1.96 * residual_std)), 2)} for i, v in enumerate(predictions)]
    return {"metric": metric, "horizon": horizon, "model": "random_forest_synthetic_demo", "evaluation": {**evaluation, "holdout_rows": test_rows, "training_rows": training_rows}, "predictions": values, "data_mode": "synthetic_demo", "note": "Random Forest trained and evaluated on reproducible synthetic telemetry. Replace with validated customer sensor history before operational use."}


@app.get("/api/model/health")
def model_health():
    metrics = {}
    for metric in ("traffic", "energy", "pollution"):
        _, evaluation, train_rows, test_rows, _ = _trained_demo_model(metric)
        metrics[metric] = {"model": "random_forest_synthetic_demo", **evaluation, "training_rows": train_rows, "holdout_rows": test_rows}
    return {"status": "ready", "training_data": "synthetic_demo", "metrics": metrics, "production_ready": False}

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


@app.get("/api/analytics/insights")
def analytics_insights(points: int = 48):
    """Explainable descriptive analytics over clearly labelled synthetic city telemetry."""
    points = max(1, min(points, 168))
    rows = telemetry(points=points)["data"]
    metric_rows = {
        "traffic_index": [row["traffic_index"] for row in rows],
        "energy_index": [row["energy_index"] for row in rows],
        "pollution_index": [row["pollution_index"] for row in rows],
    }
    profiles = {}
    for name, raw_values in metric_rows.items():
        values = np.asarray(raw_values, dtype=float)
        slope = float(np.polyfit(np.arange(len(values)), values, 1)[0]) if len(values) > 1 else 0.0
        median = float(np.median(values))
        mad = float(np.median(np.abs(values - median)))
        robust_z = np.abs(0.6745 * (values - median) / mad) if mad > 1e-9 else np.zeros_like(values)
        profiles[name] = {
            "count": int(values.size),
            "mean": round(float(np.mean(values)), 2),
            "median": round(median, 2),
            "std_dev": round(float(np.std(values)), 2),
            "minimum": round(float(np.min(values)), 2),
            "q1": round(float(np.percentile(values, 25)), 2),
            "q3": round(float(np.percentile(values, 75)), 2),
            "p95": round(float(np.percentile(values, 95)), 2),
            "maximum": round(float(np.max(values)), 2),
            "latest": round(float(values[-1]), 2),
            "change": round(float(values[-1] - values[0]), 2),
            "trend_slope_per_sample": round(slope, 4),
            "trend": "rising" if slope > 0.05 else "falling" if slope < -0.05 else "stable",
            "outlier_count_mad": int(np.sum(robust_z > 3.5)),
            "high_load_samples": int(np.sum(values >= 75)),
        }
    matrix = np.corrcoef(np.column_stack(list(metric_rows.values())), rowvar=False) if len(rows) > 1 else np.zeros((3, 3))
    metric_names = list(metric_rows.keys())
    correlations = {
        name: {other: round(float(matrix[i, j]), 3) if np.isfinite(matrix[i, j]) else 0.0 for j, other in enumerate(metric_names)}
        for i, name in enumerate(metric_names)
    }
    peak_index = int(np.argmax(metric_rows["traffic_index"]))
    peak_row = rows[peak_index]
    anomaly_events = []
    for name, raw_values in metric_rows.items():
        values = np.asarray(raw_values, dtype=float)
        median = float(np.median(values))
        mad = float(np.median(np.abs(values - median)))
        if mad <= 1e-9:
            continue
        for i, value in enumerate(values):
            score = abs(0.6745 * (float(value) - median) / mad)
            if score > 3.5:
                anomaly_events.append({
                    "metric": name, "timestamp": rows[i]["timestamp"],
                    "observed": round(float(value), 2), "baseline_median": round(median, 2),
                    "robust_z_score": round(score, 2),
                    "severity": "high" if score >= 5 else "medium",
                })
    recommendations = []
    if profiles["traffic_index"]["p95"] >= 75:
        recommendations.append({"priority": "high", "area": "Mobility", "finding": "Traffic reaches a high-load tail at the 95th percentile.", "action": "Review arterial signal coordination and bus priority on the busiest corridors."})
    if profiles["energy_index"]["trend"] == "rising":
        recommendations.append({"priority": "medium", "area": "Energy", "finding": "Energy demand has a rising sample trend.", "action": "Shift flexible loads and inspect peak-hour demand before adding capacity."})
    if profiles["pollution_index"]["mean"] >= 40:
        recommendations.append({"priority": "medium", "area": "Environment", "finding": "Average pollution index is elevated in this demonstration series.", "action": "Compare traffic hotspots with air-quality monitoring coverage and investigate source attribution."})
    if not recommendations:
        recommendations.append({"priority": "low", "area": "Citywide", "finding": "No threshold-based issue was triggered in this sample window.", "action": "Continue monitoring; validate against authorised live sensors before operational decisions."})
    return {
        "sample_count": len(rows),
        "metrics": profiles,
        "correlation_matrix": correlations,
        "peak_traffic_sample": {"timestamp": peak_row["timestamp"], "traffic_index": peak_row["traffic_index"]},
        "anomaly_events": sorted(anomaly_events, key=lambda item: item["robust_z_score"], reverse=True)[:10],
        "recommendations": recommendations,
        "statistical_methods": ["mean", "median", "standard_deviation", "quartiles", "95th_percentile", "linear_trend", "MAD_outlier_detection", "Pearson_correlation"],
        "data_mode": "synthetic_demo",
        "note": "All built-in values are generated demonstration telemetry. Insights are descriptive, not evidence of live city conditions or causal relationships.",
    }


@app.post("/api/analytics/analyze-csv")
async def analyze_uploaded_csv(request: Request):
    """Analyze an uploaded CSV in memory; never persist or echo the submitted data."""
    content_type = request.headers.get("content-type", "").lower()
    if "text/csv" not in content_type and "application/csv" not in content_type:
        raise HTTPException(status_code=415, detail="Send the file as text/csv")
    max_upload_bytes = 2 * 1024 * 1024
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_upload_bytes:
                raise HTTPException(status_code=413, detail="CSV upload limit is 2 MB")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid Content-Length header")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > max_upload_bytes:
            raise HTTPException(status_code=413, detail="CSV upload limit is 2 MB")
        raw.extend(chunk)
    if not raw:
        raise HTTPException(status_code=400, detail="CSV file is empty")
    try:
        csv_text = bytes(raw).decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=422, detail="CSV must use UTF-8 encoding")
    try:
        frame = pd.read_csv(io.StringIO(csv_text), nrows=20001)
    except (pd.errors.ParserError, pd.errors.EmptyDataError, ValueError):
        raise HTTPException(status_code=422, detail="CSV could not be parsed; check its headers, delimiters and quoting")
    if frame.empty:
        raise HTTPException(status_code=422, detail="CSV must contain at least one data row")
    frame = frame.replace([np.inf, -np.inf], np.nan)
    if len(frame) > 20000:
        raise HTTPException(status_code=413, detail="CSV row limit is 20,000")
    if len(frame.columns) > 40:
        raise HTTPException(status_code=413, detail="CSV column limit is 40")
    if len(frame.columns) < 2:
        raise HTTPException(status_code=422, detail="CSV must contain at least two columns")
    if frame.columns.duplicated().any():
        raise HTTPException(status_code=422, detail="CSV column names must be unique")
    frame.columns = [str(column).strip()[:120] for column in frame.columns]
    if any(not column for column in frame.columns) or len(set(frame.columns)) != len(frame.columns):
        raise HTTPException(status_code=422, detail="CSV headers must be non-empty and unique after trimming")

    numeric = frame.select_dtypes(include=[np.number]).replace([np.inf, -np.inf], np.nan)
    if numeric.empty:
        raise HTTPException(status_code=422, detail="No numeric columns found; include at least one numeric field")
    if len(numeric.columns) > 20:
        raise HTTPException(status_code=413, detail="CSV can contain at most 20 numeric columns for analysis")

    column_profiles = []
    for name in frame.columns:
        series = frame[name]
        missing = int(series.isna().sum())
        profile = {
            "name": str(name),
            "dtype": str(series.dtype),
            "missing_count": missing,
            "missing_pct": round(missing / len(frame) * 100, 2),
            "unique_count": int(series.nunique(dropna=True)),
        }
        if name in numeric.columns:
            values = numeric[name].dropna().to_numpy(dtype=float)
            if values.size:
                q1, q3 = np.percentile(values, [25, 75])
                iqr = float(q3 - q1)
                lower, upper = float(q1 - 1.5 * iqr), float(q3 + 1.5 * iqr)
                outliers = int(np.sum((values < lower) | (values > upper)))
                slope = float(np.polyfit(np.arange(values.size), values, 1)[0]) if values.size > 1 else 0.0
                mean_value = float(np.mean(values))
                profile["statistics"] = {
                    "valid_count": int(values.size),
                    "mean": round(mean_value, 4),
                    "median": round(float(np.median(values)), 4),
                    "std_dev": round(float(np.std(values, ddof=1)), 4) if values.size > 1 else 0.0,
                    "minimum": round(float(np.min(values)), 4),
                    "q1": round(float(q1), 4),
                    "q3": round(float(q3), 4),
                    "p95": round(float(np.percentile(values, 95)), 4),
                    "maximum": round(float(np.max(values)), 4),
                    "outlier_count_iqr": outliers,
                    "trend_slope_per_valid_row": round(slope, 6),
                    "trend": "rising" if slope > 1e-6 else "falling" if slope < -1e-6 else "stable",
                }
            profile["kind"] = "numeric"
        elif series.dtype == object:
            profile["kind"] = "categorical"
            profile["top_category_counts"] = [
                int(count) for count in series.value_counts(dropna=True).head(5).tolist()
            ]
        else:
            profile["kind"] = "other"
        column_profiles.append(profile)

    correlation = {}
    corr = numeric.corr(method="pearson", min_periods=3).fillna(0)
    for column in corr.columns:
        correlation[str(column)] = {
            str(other): round(float(corr.loc[column, other]), 4)
            for other in corr.columns
        }

    total_cells = int(frame.shape[0] * frame.shape[1])
    missing_cells = int(frame.isna().sum().sum())
    return {
        "file_analysis": {
            "row_count": int(len(frame)),
            "column_count": int(len(frame.columns)),
            "numeric_column_count": int(len(numeric.columns)),
            "categorical_column_count": int(sum(1 for item in column_profiles if item["kind"] == "categorical")),
            "duplicate_row_count": int(frame.duplicated().sum()),
            "missing_cell_count": missing_cells,
            "missing_cell_pct": round(missing_cells / total_cells * 100, 2) if total_cells else 0.0,
            "data_mode": "user_uploaded_csv",
        },
        "columns": column_profiles,
        "pearson_correlation": correlation,
        "methods": ["descriptive_statistics", "IQR_outlier_detection", "linear_trend", "pearson_correlation", "data_quality_profile"],
        "privacy": {
            "stored": False,
            "note": "The uploaded CSV is analyzed in memory for this request only and is not saved by this API.",
        },
    }


@app.get("/api/analytics/export.csv")
def export_analytics_csv(points: int = 168):
    """Download a bounded CSV sample; the response explicitly identifies demo data."""
    points = max(1, min(points, 168))
    rows = telemetry(points=points)["data"]
    header = "timestamp,district_id,traffic_index,energy_index,pollution_index,data_mode"
    lines = [header]
    for row in rows:
        lines.append(",".join([
            row["timestamp"],
            row["district_id"],
            str(row["traffic_index"]),
            str(row["energy_index"]),
            str(row["pollution_index"]),
            row["data_mode"],
        ]))
    return Response(
        content=chr(10).join(lines) + chr(10),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="neurogrid-demo-telemetry.csv"'},
    )


@app.get("/api/automation/rules")
def get_automation_rules(tenant_id: str = Depends(require_ingest_key)):
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    try:
        rules = list_automation_rules(tenant_id=tenant_id)
    except Exception:
        raise HTTPException(status_code=503, detail="Automation rules are temporarily unavailable")
    return {"tenant_id": tenant_id, "count": len(rules), "rules": rules, "data_mode": "persisted"}


@app.post("/api/automation/rules", status_code=201)
def save_automation_rule(request: AutomationRule, tenant_id: str = Depends(require_ingest_key)):
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    try:
        rule = upsert_automation_rule(tenant_id=tenant_id, rule=request.model_dump())
    except Exception:
        raise HTTPException(status_code=503, detail="Automation rule could not be saved")
    return {"tenant_id": tenant_id, "status": "saved", "rule": rule, "data_mode": "persisted"}


@app.get("/api/automation/alerts")
def get_automation_alerts(
    status: Literal["open", "acknowledged", "all"] = "open",
    limit: int = 100,
    tenant_id: str = Depends(require_ingest_key),
):
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    limit = max(1, min(limit, 500))
    try:
        alerts = list_automation_alerts(tenant_id=tenant_id, status=status, limit=limit)
    except Exception:
        raise HTTPException(status_code=503, detail="Automation alert history is temporarily unavailable")
    return {"tenant_id": tenant_id, "count": len(alerts), "alerts": alerts, "data_mode": "persisted"}


@app.post("/api/automation/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, tenant_id: str = Depends(require_ingest_key)):
    if alert_id < 1:
        raise HTTPException(status_code=422, detail="alert_id must be positive")
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    try:
        updated = acknowledge_automation_alert(tenant_id=tenant_id, alert_id=alert_id)
    except Exception:
        raise HTTPException(status_code=503, detail="Automation alert could not be updated")
    if not updated:
        raise HTTPException(status_code=404, detail="Open alert not found for this tenant")
    return {"tenant_id": tenant_id, "alert_id": alert_id, "status": "acknowledged"}


@app.post("/api/automation/evaluate")
def evaluate_automation(request: AutomationEvaluateRequest):
    """Evaluate caller-configured threshold rules; no external action is executed."""
    triggered = []
    enabled_rules = [rule for rule in request.rules if rule.enabled]
    for observation in request.observations:
        for rule in enabled_rules:
            if rule.metric != observation.metric:
                continue
            matched = {
                ">": observation.value > rule.threshold,
                ">=": observation.value >= rule.threshold,
                "<": observation.value < rule.threshold,
                "<=": observation.value <= rule.threshold,
                "==": observation.value == rule.threshold,
            }[rule.operator]
            if matched:
                triggered.append({
                    "rule_id": rule.rule_id,
                    "rule_name": rule.name,
                    "metric": observation.metric,
                    "observed_value": observation.value,
                    "operator": rule.operator,
                    "threshold": rule.threshold,
                    "severity": rule.severity,
                    "district_id": observation.district_id,
                    "observed_at": observation.observed_at.isoformat(),
                    "recommended_action": "Review the signal and follow the site's approved operating procedure.",
                })
    triggered.sort(key=lambda item: {"critical": 0, "warning": 1, "info": 2}[item["severity"]])
    return {
        "rules_received": len(request.rules),
        "rules_enabled": len(enabled_rules),
        "observations_evaluated": len(request.observations),
        "triggered_count": len(triggered),
        "triggered_alerts": triggered[:100],
        "execution_mode": "evaluation_only",
        "external_notifications_sent": False,
        "data_mode": "caller_supplied_observations",
        "note": "Rules are evaluated for this request only. Persistent rule storage, scheduled evaluation and external notifications require customer infrastructure and integration.",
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



@app.get("/api/tenant/profile")
def tenant_profile(tenant_id: str = Depends(require_ingest_key)):
    """Return non-secret integration capabilities for the authenticated tenant."""
    return {
        "tenant_id": tenant_id,
        "status": "authenticated",
        "storage_configured": storage_enabled(),
        "capabilities": {
            "single_event_ingest": True,
            "batch_ingest": True,
            "max_batch_records": 250,
            "event_id_idempotency": True,
            "time_window_history": True,
            "persistent_automation_rules": storage_enabled(),
            "ingest_triggered_alert_history": storage_enabled(),
            "alert_acknowledgement": storage_enabled(),
        },
        "supported_metrics": [
            {"name": "traffic_index", "suggested_unit": "index"},
            {"name": "energy_index", "suggested_unit": "index"},
            {"name": "pollution_index", "suggested_unit": "index"},
            {"name": "temperature", "suggested_unit": "celsius"},
            {"name": "humidity", "suggested_unit": "percent"},
            {"name": "water_pressure", "suggested_unit": "kPa"},
            {"name": "vibration", "suggested_unit": "mm/s"},
        ],
    }


@app.post("/api/telemetry/ingest", status_code=201)
def ingest_telemetry(request: TelemetryIngestRequest, tenant_id: str = Depends(require_ingest_key)):
    """Persist a customer or simulator measurement in PostgreSQL; requires X-API-Key."""
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    try:
        record_id = insert_telemetry(
            tenant_id=tenant_id,
            event_id=request.event_id,
            district_id=request.district_id,
            metric=request.metric,
            value=request.value,
            unit=request.unit,
            observed_at=request.observed_at,
            source=request.source,
        )
        triggered_alerts = evaluate_stored_rules(
            tenant_id=tenant_id, telemetry_record_id=record_id, district_id=request.district_id,
            metric=request.metric, value=request.value, observed_at=request.observed_at,
        )
    except Exception:
        raise HTTPException(status_code=503, detail="Telemetry storage is temporarily unavailable")
    return {"id": record_id, "status": "stored", "tenant_id": tenant_id, "alerts_matched": len(triggered_alerts), "alerts": triggered_alerts, "data_mode": "persisted_customer_or_simulator_input"}


@app.post("/api/telemetry/ingest/batch", status_code=201)
def ingest_telemetry_batch(request: BatchTelemetryIngestRequest, tenant_id: str = Depends(require_ingest_key)):
    """Atomically persist a bounded batch of measurements for one authenticated tenant."""
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    records = [
        {
            "event_id": item.event_id,
            "district_id": item.district_id,
            "metric": item.metric,
            "value": item.value,
            "unit": item.unit,
            "observed_at": item.observed_at,
            "source": item.source,
        }
        for item in request.records
    ]
    try:
        record_ids = insert_telemetry_batch(tenant_id=tenant_id, records=records)
        triggered_alerts = []
        for record_id, item in zip(record_ids, request.records):
            triggered_alerts.extend(evaluate_stored_rules(
                tenant_id=tenant_id, telemetry_record_id=record_id, district_id=item.district_id,
                metric=item.metric, value=item.value, observed_at=item.observed_at,
            ))
    except Exception:
        raise HTTPException(status_code=503, detail="Telemetry batch stored or alert evaluation failed; retry with stable event_id values")
    return {
        "count": len(record_ids),
        "ids": record_ids,
        "status": "stored",
        "tenant_id": tenant_id,
        "alerts_matched": len(triggered_alerts),
        "alerts": triggered_alerts[:100],
        "data_mode": "persisted_customer_or_simulator_input",
    }


@app.get("/api/telemetry/history")
def telemetry_history(
    district_id: str | None = None,
    metric: Literal["traffic_index", "energy_index", "pollution_index", "temperature", "humidity", "water_pressure", "vibration"] | None = None,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    limit: int = 100,
    tenant_id: str = Depends(require_ingest_key),
):
    """Read persisted measurements; requires X-API-Key and never mixes synthetic demo series."""
    if start_at and (start_at.tzinfo is None or start_at.utcoffset() is None):
        raise HTTPException(status_code=422, detail="start_at must include a timezone offset")
    if end_at and (end_at.tzinfo is None or end_at.utcoffset() is None):
        raise HTTPException(status_code=422, detail="end_at must include a timezone offset")
    if start_at and end_at and start_at >= end_at:
        raise HTTPException(status_code=422, detail="start_at must be earlier than end_at")
    if not storage_enabled():
        raise HTTPException(status_code=503, detail="Durable storage is not configured")
    limit = max(1, min(limit, 1000))
    try:
        rows = read_telemetry(tenant_id=tenant_id, district_id=district_id, metric=metric, start_at=start_at, end_at=end_at, limit=limit)
    except Exception:
        raise HTTPException(status_code=503, detail="Telemetry storage is temporarily unavailable")
    for row in rows:
        row["observed_at"] = row["observed_at"].isoformat()
    return {"count": len(rows), "data": rows, "tenant_id": tenant_id, "data_mode": "persisted"}


# NEUROGRID City Brain: auditable multi-agent simulation orchestration.
from app.city_brain import brain as city_brain
from app.twin_expansion import TwinExpansionEngine
from pydantic import BaseModel, Field

class TwinSimulationRequest(BaseModel):
    scenario: str = Field(min_length=1, max_length=64)
    intensity: float = Field(default=1.0, ge=0.1, le=2.0)
    horizon_years: int = Field(default=0, ge=0, le=30)


twin_expansion = TwinExpansionEngine(city_brain)


@app.get("/api/digital-twin/expansion")
def get_twin_expansion():
    """Return the unified synthetic expansion state and measurable model metrics."""
    try:
        city_brain.refresh_from_storage()
        persisted = city_brain.snapshot().get("state", {}).get("expansion_state")
        if isinstance(persisted, dict):
            twin_expansion.state = persisted
    except Exception:
        pass
    return twin_expansion.snapshot()


@app.post("/api/digital-twin/simulate")
def simulate_twin_expansion(payload: TwinSimulationRequest):
    """Run a measurable what-if scenario and coordinate relevant City Brain departments."""
    brain_scenarios = {key: "digital_twin_orchestration" for key in ("baseline", "peak_traffic", "monsoon_flood", "power_failure", "evacuation", "utility_leak", "future_2035")}
    try:
        try:
            city_brain.refresh_from_storage()
            persisted = city_brain.snapshot().get("state", {}).get("expansion_state")
            if isinstance(persisted, dict):
                twin_expansion.state = persisted
        except Exception:
            pass
        city_brain.run(
            f"Coordinate cross-department digital twin simulation: {payload.scenario}",
            brain_scenarios.get(payload.scenario, "full_optimisation"),
        )
        return {"simulation": twin_expansion.simulate(payload.scenario, payload.intensity, payload.horizon_years),
                "snapshot": twin_expansion.snapshot(), "city_brain": city_brain.snapshot(),
                "data_mode":"synthetic_simulation"}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/digital-twin/replay/{revision}")
def replay_twin_expansion(revision: int):
    try:
        return twin_expansion.replay(revision)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


class CityBrainCommandRequest(BaseModel):
    command: str = Field(min_length=1, max_length=500)
    scenario: str | None = Field(default=None, max_length=64)
    request_id: str | None = Field(default=None, min_length=8, max_length=128)

@app.get("/api/city-brain")
def get_city_brain():
    """Return the shared simulation state, refreshing the durable Supabase snapshot."""
    try:
        city_brain.refresh_from_storage()
    except Exception:
        pass
    return city_brain.snapshot()


@app.post("/api/city-brain/command")
def run_city_brain_command(payload: CityBrainCommandRequest):
    """Execute a deterministic, auditable multi-agent simulation command."""
    try:
        return city_brain.run(payload.command, payload.scenario, payload.request_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/city-brain/jobs", status_code=202)
def enqueue_city_brain_command(payload: CityBrainCommandRequest):
    """Persist a City Brain job in Supabase Free and let the in-service worker execute it."""
    if not remote_city_brain_enabled():
        raise HTTPException(status_code=503, detail="Supabase durable City Brain queue is not configured")
    request_id = payload.request_id or str(uuid.uuid4())
    try:
        job = remote_city_brain_call(
            "enqueue", request_id=request_id, command=payload.command, scenario=payload.scenario
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Supabase City Brain queue is temporarily unavailable") from exc
    return {
        "job_id": job["id"],
        "request_id": job["request_id"],
        "status": job["status"],
        "created_at": job["created_at"],
        "status_url": f"/api/city-brain/jobs/{job['request_id']}",
        "data_mode": "synthetic_simulation",
        "persistence": "supabase_postgresql",
    }


@app.get("/api/city-brain/jobs/{request_id}")
def read_city_brain_job(request_id: str):
    """Read durable queue status and completed simulation result."""
    if not remote_city_brain_enabled():
        raise HTTPException(status_code=503, detail="Supabase durable City Brain queue is not configured")
    try:
        job = remote_city_brain_call("get_job", request_id=request_id).get("job")
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Supabase City Brain queue is temporarily unavailable") from exc
    if not job:
        raise HTTPException(status_code=404, detail="City Brain job not found")
    return job


@app.get("/api/city-brain/events")
def get_city_brain_events(limit: int = 30):
    try:
        city_brain.refresh_from_storage()
    except Exception:
        pass
    snapshot = city_brain.snapshot()
    limit = max(1, min(limit, 120))
    return {"events": snapshot["events"][:limit], "messages": snapshot["messages"][:limit], "revision": snapshot["revision"], "data_mode": "synthetic_simulation"}
