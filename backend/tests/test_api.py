from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"

def test_city_has_districts():
    response = client.get("/api/city")
    assert response.status_code == 200
    assert len(response.json()["districts"]) >= 4

def test_telemetry_is_bounded():
    response = client.get("/api/telemetry?points=500")
    assert response.status_code == 200
    assert response.json()["count"] == 168

def test_forecast():
    response = client.get("/api/forecast/traffic?horizon=6")
    assert response.status_code == 200
    assert len(response.json()["predictions"]) == 6

def test_simulation():
    response = client.post("/api/simulate", json={
        "district_id": "central",
        "traffic_delta": 10,
        "energy_delta": 5,
        "horizon_hours": 24
    })
    assert response.status_code == 200
    assert response.json()["projected_pressure_score"] > 0

def test_robust_anomaly_endpoint_is_bounded_and_explainable():
    response = client.get("/api/anomalies?points=500")
    assert response.status_code == 200
    payload = response.json()
    assert payload["method"] == "robust_mad"
    assert payload["data_mode"] == "synthetic_demo"
    assert payload["count"] <= 30
    if payload["findings"]:
        assert "robust_z_score" in payload["findings"][0]


def test_district_risk_score_has_weighted_drivers():
    response = client.get("/api/risk-score/east")
    assert response.status_code == 200
    payload = response.json()
    assert 0 <= payload["risk_score"] <= 100
    assert payload["risk_band"] in {"low", "moderate", "high", "critical"}
    assert payload["top_pressure_drivers"][0]["weighted_contribution"] >= payload["top_pressure_drivers"][-1]["weighted_contribution"]


def test_unknown_district_risk_returns_404():
    response = client.get("/api/risk-score/unknown")
    assert response.status_code == 404


def test_forecast_uses_evaluated_model_and_bounded_intervals():
    response = client.get("/api/forecast/traffic?horizon=12")
    assert response.status_code == 200
    payload = response.json()
    assert payload["model"] == "random_forest_synthetic_demo"
    assert payload["evaluation"]["mae"] >= 0
    assert payload["evaluation"]["rmse"] >= 0
    assert -1 <= payload["evaluation"]["r2"] <= 1
    assert payload["evaluation"]["baseline_mae"] >= 0
    assert "skill_vs_seasonal_baseline_pct" in payload["evaluation"]
    assert len(payload["predictions"]) == 12
    for point in payload["predictions"]:
        assert 0 <= point["lower"] <= point["prediction"] <= point["upper"] <= 100


def test_model_health_reports_synthetic_training_provenance():
    response = client.get("/api/model/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["training_data"] == "synthetic_demo"
    assert payload["production_ready"] is False
    assert set(payload["metrics"]) == {"traffic", "energy", "pollution"}
    for metric in payload["metrics"].values():
        assert metric["rmse"] >= 0
        assert metric["baseline_mae"] >= 0
        assert "skill_vs_seasonal_baseline_pct" in metric


def test_unknown_district_telemetry_returns_404():
    response = client.get("/api/telemetry?district_id=unknown")
    assert response.status_code == 404


def test_unknown_district_simulation_returns_404():
    response = client.post("/api/simulate", json={"district_id": "unknown"})
    assert response.status_code == 404



def test_telemetry_ingest_accepts_customer_site_id(monkeypatch):
    import app.main as main
    monkeypatch.setenv("TENANT_API_KEYS", '{"test-secret-012345678901234567890123456789":"acme"}')
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    captured = {}
    monkeypatch.setattr(main, "insert_telemetry", lambda **kwargs: captured.update(kwargs) or 41)
    monkeypatch.setattr(main, "evaluate_stored_rules", lambda **kwargs: [])
    response = client.post("/api/telemetry/ingest", json={
        "district_id": "warehouse_7",
        "event_id": "sensor-event-0001",
        "metric": "temperature",
        "value": 27.5
    }, headers={"X-API-Key": "test-secret-012345678901234567890123456789"})
    assert response.status_code == 201
    assert response.json()["tenant_id"] == "acme"
    assert captured["event_id"] == "sensor-event-0001"


def test_telemetry_ingest_rejects_invalid_metric(monkeypatch):
    monkeypatch.setenv("TENANT_API_KEYS", '{"test-secret-012345678901234567890123456789":"acme"}')
    response = client.post("/api/telemetry/ingest", json={
        "district_id": "central",
        "metric": "imaginary_metric",
        "value": 27.5
    }, headers={"X-API-Key": "test-secret-012345678901234567890123456789"})
    assert response.status_code == 422


def test_telemetry_history_is_tenant_scoped(monkeypatch):
    import app.main as main
    monkeypatch.setenv("TENANT_API_KEYS", '{"test-secret-012345678901234567890123456789":"acme"}')
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    captured = {}
    monkeypatch.setattr(main, "read_telemetry", lambda **kwargs: captured.update(kwargs) or [])
    response = client.get("/api/telemetry/history?district_id=warehouse_7&start_at=2026-12-01T00:00:00Z&end_at=2026-12-31T00:00:00Z", headers={"X-API-Key": "test-secret-012345678901234567890123456789"})
    assert response.status_code == 200
    assert captured["tenant_id"] == "acme"
    assert captured["district_id"] == "warehouse_7"
    assert captured["start_at"].isoformat() == "2026-12-01T00:00:00+00:00"
    assert captured["end_at"].isoformat() == "2026-12-31T00:00:00+00:00"


def test_customer_telemetry_requires_configured_ingest_key(monkeypatch):
    monkeypatch.delenv("API_INGEST_KEY", raising=False)
    response = client.post("/api/telemetry/ingest", json={
        "district_id": "central", "metric": "temperature", "value": 27.5
    })
    assert response.status_code == 503


def test_customer_telemetry_rejects_invalid_ingest_key(monkeypatch):
    monkeypatch.setenv("TENANT_API_KEYS", '{"test-secret-012345678901234567890123456789":"acme"}')
    response = client.get("/api/telemetry/history", headers={"X-API-Key": "wrong-invalid-key"})
    assert response.status_code == 401


def test_customer_telemetry_requires_key_for_history(monkeypatch):
    monkeypatch.setenv("API_INGEST_KEY", "test-secret-012345678901234567890123456789")
    response = client.get("/api/telemetry/history")
    assert response.status_code == 401

def test_tenant_key_configuration_rejects_short_credentials(monkeypatch):
    monkeypatch.setenv("TENANT_API_KEYS", '{"tiny":"acme"}')
    response = client.get("/api/telemetry/history")
    assert response.status_code == 503


def test_invalid_customer_site_identifier_is_rejected(monkeypatch):
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", '{"' + key + '":"acme"}')
    response = client.post("/api/telemetry/ingest", json={
        "district_id": "../other-tenant",
        "metric": "temperature",
        "value": 27.5
    }, headers={"X-API-Key": key})
    assert response.status_code == 422


def test_tenant_key_authentication_selects_correct_tenant(monkeypatch):
    import app.main as main
    key_a = "tenant-a-secret-0123456789012345678901234"
    key_b = "tenant-b-secret-0123456789012345678901234"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key_a: "acme", key_b: "contoso"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    captured = {}
    monkeypatch.setattr(main, "read_telemetry", lambda **kwargs: captured.update(kwargs) or [])
    response = client.get("/api/telemetry/history", headers={"X-API-Key": key_b})
    assert response.status_code == 200
    assert captured["tenant_id"] == "contoso"

def test_batch_telemetry_ingest_is_tenant_scoped_and_bounded(monkeypatch):
    import app.main as main
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    captured = {}
    monkeypatch.setattr(main, "insert_telemetry_batch", lambda **kwargs: captured.update(kwargs) or [51, 52])
    monkeypatch.setattr(main, "evaluate_stored_rules", lambda **kwargs: [])
    response = client.post("/api/telemetry/ingest/batch", json={"records": [
        {"district_id": "plant_a", "metric": "temperature", "value": 25.4, "observed_at": "2026-12-30T10:00:00Z"},
        {"district_id": "plant_a", "metric": "vibration", "value": 0.12, "unit": "mm/s", "observed_at": "2026-12-30T10:00:01Z"}
    ]}, headers={"X-API-Key": key})
    assert response.status_code == 201
    assert response.json()["count"] == 2
    assert captured["tenant_id"] == "acme"
    assert len(captured["records"]) == 2


def test_batch_telemetry_rejects_empty_payload(monkeypatch):
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    response = client.post("/api/telemetry/ingest/batch", json={"records": []}, headers={"X-API-Key": key})
    assert response.status_code == 422


def test_telemetry_requires_timezone_aware_timestamps(monkeypatch):
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    response = client.post("/api/telemetry/ingest", json={
        "district_id": "plant_a", "metric": "temperature", "value": 25.4,
        "observed_at": "2026-12-30T10:00:00"
    }, headers={"X-API-Key": key})
    assert response.status_code == 422

def test_history_rejects_naive_or_reversed_time_windows(monkeypatch):
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    naive = client.get("/api/telemetry/history?start_at=2026-12-01T00:00:00", headers={"X-API-Key": key})
    reversed_window = client.get("/api/telemetry/history?start_at=2026-12-31T00:00:00Z&end_at=2026-12-01T00:00:00Z", headers={"X-API-Key": key})
    assert naive.status_code == 422
    assert reversed_window.status_code == 422

def test_batch_ingest_rejects_duplicate_event_ids(monkeypatch):
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    event = {
        "district_id": "plant_a",
        "event_id": "duplicate-event-01",
        "metric": "temperature",
        "value": 25.4,
        "observed_at": "2026-12-30T10:00:00Z"
    }
    response = client.post("/api/telemetry/ingest/batch", json={"records": [event, event]}, headers={"X-API-Key": key})
    assert response.status_code == 422

def test_tenant_profile_returns_only_authenticated_tenant_metadata(monkeypatch):
    import app.main as main
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: False)
    response = client.get("/api/tenant/profile", headers={"X-API-Key": key})
    assert response.status_code == 200
    payload = response.json()
    assert payload["tenant_id"] == "acme"
    assert payload["storage_configured"] is False
    assert payload["capabilities"]["max_batch_records"] == 250
    assert {item["name"] for item in payload["supported_metrics"]} == {
        "traffic_index", "energy_index", "pollution_index", "temperature",
        "humidity", "water_pressure", "vibration"
    }


def test_tenant_profile_requires_authentication(monkeypatch):
    monkeypatch.setenv("TENANT_API_KEYS", '{"test-secret-012345678901234567890123456789":"acme"}')
    response = client.get("/api/tenant/profile")
    assert response.status_code == 401

def test_telemetry_rejects_non_finite_sensor_values(monkeypatch):
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    for invalid_value in ["NaN", "Infinity", "-Infinity"]:
        response = client.post("/api/telemetry/ingest", json={
            "district_id": "plant_a",
            "metric": "temperature",
            "value": invalid_value
        }, headers={"X-API-Key": key})
        assert response.status_code == 422


def test_cors_preflight_allows_dashboard_and_required_api_headers():
    response = client.options(
        "/api/telemetry/ingest",
        headers={
            "Origin": "https://neurogrid-ai.onrender.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-api-key",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://neurogrid-ai.onrender.com"
    assert "POST" in response.headers["access-control-allow-methods"]
    assert "x-api-key" in response.headers["access-control-allow-headers"].lower()


def test_cors_preflight_rejects_unlisted_origins():
    response = client.options(
        "/api/telemetry/ingest",
        headers={
            "Origin": "https://untrusted.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_security_headers_are_applied_to_api_responses():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert "geolocation=()" in response.headers["permissions-policy"]



def test_analytics_insights_returns_descriptive_statistics():
    response = client.get("/api/analytics/insights?points=24")
    assert response.status_code == 200
    payload = response.json()
    assert payload["sample_count"] == 24
    assert payload["data_mode"] == "synthetic_demo"
    traffic = payload["metrics"]["traffic_index"]
    assert traffic["count"] == 24
    assert traffic["minimum"] <= traffic["median"] <= traffic["maximum"]
    assert traffic["std_dev"] >= 0
    assert traffic["trend"] in {"rising", "falling", "stable"}


def test_analytics_csv_export_has_download_headers_and_demo_label():
    response = client.get("/api/analytics/export.csv?points=12")
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert "attachment;" in response.headers["content-disposition"]
    lines = response.text.strip().splitlines()
    assert len(lines) == 13
    assert "data_mode" in lines[0]
    assert all("synthetic_demo" in line for line in lines[1:])


def test_automation_evaluates_configurable_rules_and_returns_triggered_alerts():
    response = client.post("/api/automation/evaluate", json={
        "rules": [
            {"rule_id": "traffic-high", "name": "High traffic", "metric": "traffic_index", "operator": ">=", "threshold": 70, "severity": "critical"},
            {"rule_id": "energy-watch", "name": "Energy watch", "metric": "energy_index", "operator": ">", "threshold": 80, "severity": "warning"},
            {"rule_id": "disabled-rule", "name": "Disabled", "metric": "traffic_index", "operator": ">", "threshold": 1, "enabled": False}
        ],
        "observations": [
            {"district_id": "central", "metric": "traffic_index", "value": 82, "observed_at": "2026-12-30T10:00:00Z"},
            {"district_id": "central", "metric": "energy_index", "value": 85, "observed_at": "2026-12-30T10:00:00Z"},
            {"district_id": "central", "metric": "pollution_index", "value": 30, "observed_at": "2026-12-30T10:00:00Z"}
        ]
    })
    assert response.status_code == 200
    payload = response.json()
    assert payload["rules_received"] == 3
    assert payload["rules_enabled"] == 2
    assert payload["observations_evaluated"] == 3
    assert payload["triggered_count"] == 2
    assert payload["triggered_alerts"][0]["severity"] == "critical"
    assert payload["external_notifications_sent"] is False
    assert payload["execution_mode"] == "evaluation_only"


def test_automation_rejects_duplicate_rule_ids_and_non_finite_thresholds():
    duplicate = client.post("/api/automation/evaluate", json={
        "rules": [
            {"rule_id": "same", "name": "One", "metric": "traffic_index", "operator": ">", "threshold": 1},
            {"rule_id": "same", "name": "Two", "metric": "traffic_index", "operator": ">", "threshold": 2}
        ],
        "observations": [{"metric": "traffic_index", "value": 50}]
    })
    invalid_number = client.post("/api/automation/evaluate", json={
        "rules": [{"rule_id": "bad", "name": "Bad", "metric": "traffic_index", "operator": ">", "threshold": "NaN"}],
        "observations": [{"metric": "traffic_index", "value": 50}]
    })
    assert duplicate.status_code == 422
    assert invalid_number.status_code == 422


def test_automation_requires_timezone_aware_observation_timestamps():
    response = client.post("/api/automation/evaluate", json={
        "rules": [{"rule_id": "traffic-high", "name": "High traffic", "metric": "traffic_index", "operator": ">", "threshold": 70}],
        "observations": [{"metric": "traffic_index", "value": 80, "observed_at": "2026-12-30T10:00:00"}]
    })
    assert response.status_code == 422



def test_persistent_automation_rules_are_tenant_scoped(monkeypatch):
    import app.main as main
    key_a = "tenant-a-secret-0123456789012345678901234"
    key_b = "tenant-b-secret-0123456789012345678901234"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key_a: "acme", key_b: "contoso"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    captured = {}
    monkeypatch.setattr(main, "upsert_automation_rule", lambda **kwargs: captured.update(kwargs) or kwargs["rule"])
    monkeypatch.setattr(main, "list_automation_rules", lambda **kwargs: captured.update(kwargs) or [])
    saved = client.post("/api/automation/rules", json={
        "rule_id": "plant-temp-high", "name": "Plant temperature high",
        "metric": "temperature", "operator": ">=", "threshold": 65, "severity": "critical"
    }, headers={"X-API-Key": key_a})
    listed = client.get("/api/automation/rules", headers={"X-API-Key": key_b})
    assert saved.status_code == 201
    assert saved.json()["tenant_id"] == "acme"
    assert listed.status_code == 200
    assert captured["tenant_id"] == "contoso"


def test_persistent_automation_rules_require_database_and_tenant_auth(monkeypatch):
    import app.main as main
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: False)
    no_database = client.get("/api/automation/rules", headers={"X-API-Key": key})
    no_key = client.get("/api/automation/alerts")
    assert no_database.status_code == 503
    assert no_key.status_code == 401


def test_telemetry_ingest_evaluates_persisted_rules(monkeypatch):
    import app.main as main
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    monkeypatch.setattr(main, "insert_telemetry", lambda **kwargs: 901)
    captured = {}
    def evaluate(**kwargs):
        captured.update(kwargs)
        return [{"alert_id": 12, "rule_id": "vibration-high", "severity": "critical"}]
    monkeypatch.setattr(main, "evaluate_stored_rules", evaluate)
    response = client.post("/api/telemetry/ingest", json={
        "district_id": "plant_a", "event_id": "sensor-event-001",
        "metric": "vibration", "value": 4.7, "unit": "mm/s",
        "observed_at": "2026-12-30T10:00:00Z"
    }, headers={"X-API-Key": key})
    assert response.status_code == 201
    assert response.json()["alerts_matched"] == 1
    assert captured["tenant_id"] == "acme"
    assert captured["telemetry_record_id"] == 901
    assert captured["metric"] == "vibration"


def test_alert_acknowledgement_is_tenant_scoped(monkeypatch):
    import app.main as main
    key = "test-secret-012345678901234567890123456789"
    monkeypatch.setenv("TENANT_API_KEYS", __import__("json").dumps({key: "acme"}))
    monkeypatch.setattr(main, "storage_enabled", lambda: True)
    captured = {}
    monkeypatch.setattr(main, "acknowledge_automation_alert", lambda **kwargs: captured.update(kwargs) or True)
    response = client.post("/api/automation/alerts/15/acknowledge", headers={"X-API-Key": key})
    assert response.status_code == 200
    assert captured == {"tenant_id": "acme", "alert_id": 15}



def test_uploaded_csv_returns_data_quality_and_numeric_analysis():
    csv_text = "district,traffic,energy\nCentral,10,60\nCentral,10,60\nNorth,11,62\nSouth,12,64\nWest,13,66\nEast,100,90\n"
    response = client.post(
        "/api/analytics/analyze-csv",
        content=csv_text.encode("utf-8"),
        headers={"Content-Type": "text/csv"},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["file_analysis"]["row_count"] == 6
    assert payload["file_analysis"]["column_count"] == 3
    assert payload["file_analysis"]["duplicate_row_count"] == 1
    assert payload["file_analysis"]["data_mode"] == "user_uploaded_csv"
    traffic = next(column for column in payload["columns"] if column["name"] == "traffic")
    assert traffic["statistics"]["mean"] == 26.0
    assert traffic["statistics"]["outlier_count_iqr"] >= 1
    assert payload["pearson_correlation"]["traffic"]["energy"] > 0
    assert payload["privacy"]["stored"] is False


def test_uploaded_csv_rejects_missing_numeric_columns_and_bad_media_type():
    no_numeric = client.post(
        "/api/analytics/analyze-csv",
        content=b"district,zone\nCentral,A\nNorth,B\n",
        headers={"Content-Type": "text/csv"},
    )
    wrong_type = client.post(
        "/api/analytics/analyze-csv",
        content=b"a,b\n1,2\n",
        headers={"Content-Type": "application/json"},
    )
    assert no_numeric.status_code == 422
    assert wrong_type.status_code == 415


def test_uploaded_csv_enforces_size_and_row_limits():
    too_large = client.post(
        "/api/analytics/analyze-csv",
        content=(b"a,b\n" + b"1,2\n" * (1024 * 1024)),
        headers={"Content-Type": "text/csv"},
    )
    too_many_rows = client.post(
        "/api/analytics/analyze-csv",
        content=("a,b\n" + "1,2\n" * 20001).encode(),
        headers={"Content-Type": "text/csv"},
    )
    assert too_large.status_code == 413
    assert too_many_rows.status_code == 413


def test_uploaded_csv_rejects_non_utf8_content_and_empty_rows():
    invalid_encoding = client.post(
        "/api/analytics/analyze-csv",
        content=b"a,b\n\xff,2\n",
        headers={"Content-Type": "text/csv"},
    )
    empty = client.post(
        "/api/analytics/analyze-csv",
        content=b"a,b\n",
        headers={"Content-Type": "text/csv"},
    )
    assert invalid_encoding.status_code == 422
    assert empty.status_code == 422


def test_city_brain_exposes_twenty_agents_and_simulation_mode():
    response = client.get("/api/city-brain")
    assert response.status_code == 200
    payload = response.json()
    assert payload["agent_count"] == 20
    assert payload["mode"] == "synthetic_simulation"
    assert len(payload["agents"]) == 20


def test_city_brain_command_endpoint_executes_and_is_idempotent():
    command = {"command": "Optimise city traffic", "request_id": "api-traffic-test-001"}
    first = client.post("/api/city-brain/command", json=command)
    assert first.status_code == 200
    payload = first.json()
    assert payload["status"] == "completed"
    assert payload["scenario"]["id"] == "peak_traffic"
    assert payload["scene_effects"]["vehicle_reroutes_active"] is True
    duplicate = client.post("/api/city-brain/command", json=command)
    assert duplicate.status_code == 200
    assert duplicate.json()["duplicate"] is True


def test_city_brain_rejects_unknown_scenario():
    response = client.post("/api/city-brain/command", json={
        "command": "unsupported",
        "scenario": "not-a-real-scenario",
        "request_id": "api-invalid-test-001"
    })
    assert response.status_code == 422


def test_durable_city_brain_queue_is_explicitly_unavailable_without_database():
    from app.storage import storage_enabled
    if not storage_enabled():
        response = client.post("/api/city-brain/jobs", json={
            "command": "Optimise city traffic",
            "request_id": "queue-no-db-test-001"
        })
        assert response.status_code == 503
        assert "not configured" in response.json()["detail"].lower()


def test_expansion_snapshot_exposes_fifteen_simulated_systems():
    response = client.get("/api/digital-twin/expansion")
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "synthetic_simulation"
    assert len(payload["systems"]) == 15
    assert payload["underground_model"]["water_km"] > 0
    assert payload["building_model"]["rooms"] > 0


def test_expansion_simulation_returns_measurable_outcomes_and_timeline():
    response = client.post("/api/digital-twin/simulate", json={
        "scenario": "monsoon_flood", "intensity": 1.0, "horizon_years": 0
    })
    assert response.status_code == 200
    payload = response.json()
    assert payload["data_mode"] == "synthetic_simulation"
    assert payload["simulation"]["deltas"]["flood_exposure_pct"] > 0
    assert payload["simulation"]["affected_systems"]
    assert payload["simulation"]["agents_coordinated"] == 20
    assert payload["city_brain"]["agent_count"] == 20
    assert all(agent["tasks_completed"] >= 1 for agent in payload["city_brain"]["agents"])
    assert payload["snapshot"]["timeline"]


def test_expansion_supports_extended_city_scenarios():
    scenarios = [
        "highway_closure", "road_accident", "industrial_fire", "hospital_emergency",
        "network_outage", "infrastructure_damage", "public_gathering",
        "extreme_pollution", "water_shortage", "city_optimisation",
    ]
    for index, scenario in enumerate(scenarios):
        response = client.post("/api/digital-twin/simulate", json={
            "scenario": scenario, "intensity": 1.0, "horizon_years": 0
        })
        assert response.status_code == 200, scenario
        payload = response.json()
        assert payload["simulation"]["scenario"] == scenario
        assert payload["simulation"]["affected_systems"]
        assert payload["data_mode"] == "synthetic_simulation"


def test_expansion_rejects_unknown_scenario():
    response = client.post("/api/digital-twin/simulate", json={"scenario": "unknown"})
    assert response.status_code == 422
