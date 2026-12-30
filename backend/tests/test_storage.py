from contextlib import contextmanager

import pytest

from app import storage


class FakeResult:
    def __iter__(self):
        return iter([(101,), (102,)])


class FakeConnection:
    def __init__(self):
        self.statement = None
        self.parameters = None

    def execute(self, statement, parameters):
        self.statement = str(statement)
        self.parameters = parameters
        return FakeResult()


class FakeEngine:
    def __init__(self):
        self.connection = FakeConnection()
        self.transaction_count = 0

    @contextmanager
    def begin(self):
        self.transaction_count += 1
        yield self.connection


def test_batch_insert_uses_one_tenant_scoped_transaction(monkeypatch):
    engine = FakeEngine()
    monkeypatch.setattr(storage, "initialize_storage", lambda: True)
    monkeypatch.setattr(storage, "_engine", lambda: engine)

    records = [
        {
            "event_id": "event-a-0001",
            "district_id": "plant_a",
            "metric": "temperature",
            "value": 25.4,
            "unit": "celsius",
            "observed_at": "2026-12-30T10:00:00+00:00",
            "source": "sensor_01",
        },
        {
            "event_id": "event-b-0002",
            "district_id": "plant_b",
            "metric": "vibration",
            "value": 0.12,
            "unit": "mm/s",
            "observed_at": "2026-12-30T10:00:01+00:00",
            "source": "sensor_02",
        },
    ]

    record_ids = storage.insert_telemetry_batch(tenant_id="acme", records=records)

    assert record_ids == [101, 102]
    assert engine.transaction_count == 1
    assert "INSERT INTO telemetry_records" in engine.connection.statement
    assert "RETURNING id" in engine.connection.statement
    assert "ON CONFLICT" in engine.connection.statement
    assert engine.connection.parameters["event_id_0"] == "event-a-0001"
    assert engine.connection.parameters["tenant_id_0"] == "acme"
    assert engine.connection.parameters["tenant_id_1"] == "acme"
    assert engine.connection.parameters["district_id_1"] == "plant_b"


def test_batch_insert_rejects_more_than_250_records(monkeypatch):
    monkeypatch.setattr(storage, "initialize_storage", lambda: pytest.fail("database should not be touched"))
    with pytest.raises(ValueError, match="250"):
        storage.insert_telemetry_batch(tenant_id="acme", records=[{}] * 251)


def test_empty_batch_is_a_noop(monkeypatch):
    monkeypatch.setattr(storage, "initialize_storage", lambda: pytest.fail("database should not be touched"))
    assert storage.insert_telemetry_batch(tenant_id="acme", records=[]) == []


class FakeReadConnection:
    def __init__(self):
        self.statement = None
        self.parameters = None

    def execute(self, statement, parameters):
        self.statement = str(statement)
        self.parameters = parameters
        return []


class FakeReadEngine:
    def __init__(self):
        self.connection = FakeReadConnection()

    @contextmanager
    def connect(self):
        yield self.connection


def test_history_query_always_scopes_to_authenticated_tenant(monkeypatch):
    engine = FakeReadEngine()
    monkeypatch.setattr(storage, "initialize_storage", lambda: True)
    monkeypatch.setattr(storage, "_engine", lambda: engine)

    rows = storage.read_telemetry(
        tenant_id="acme",
        district_id="plant_a",
        metric="temperature",
        start_at="2026-12-01T00:00:00+00:00",
        end_at="2026-12-31T00:00:00+00:00",
        limit=75,
    )

    assert rows == []
    sql = engine.connection.statement
    params = engine.connection.parameters
    assert "tenant_id = :tenant_id" in sql
    assert "district_id = :district_id" in sql
    assert "metric = :metric" in sql
    assert "observed_at >= :start_at" in sql
    assert "observed_at <= :end_at" in sql
    assert "ORDER BY observed_at DESC LIMIT :limit" in sql
    assert params["tenant_id"] == "acme"
    assert params["district_id"] == "plant_a"
    assert params["metric"] == "temperature"
    assert params["limit"] == 75



class AutomationMappingResult:
    def __init__(self, rows=None, one=None, first=None, rowcount=0):
        self.rows = rows or []
        self.one_value = one
        self.first_value = first
        self.rowcount = rowcount

    def mappings(self):
        return self

    def one(self):
        return self.one_value

    def first(self):
        return self.first_value

    def __iter__(self):
        return iter(self.rows)


class AutomationFakeConnection:
    def __init__(self):
        self.calls = []

    def execute(self, statement, parameters=None):
        sql = str(statement)
        params = parameters or {}
        self.calls.append((sql, params))
        if "INSERT INTO automation_rules" in sql:
            return AutomationMappingResult(one={
                "rule_id": params["rule_id"],
                "name": params["name"],
                "metric": params["metric"],
                "operator": params["operator"],
                "threshold": params["threshold"],
                "severity": params["severity"],
                "enabled": params["enabled"],
            })
        if "SELECT rule_id, name, metric, operator, threshold, severity" in sql:
            return AutomationMappingResult(rows=[{
                "rule_id": "temperature-high",
                "name": "Temperature high",
                "metric": "temperature",
                "operator": ">=",
                "threshold": 60.0,
                "severity": "critical",
            }])
        if "INSERT INTO automation_alerts" in sql:
            return AutomationMappingResult(first=(901,))
        if "SELECT id, rule_id, district_id, metric" in sql:
            return AutomationMappingResult(rows=[{
                "id": 901, "rule_id": "temperature-high", "status": "open"
            }])
        if "UPDATE automation_alerts" in sql:
            return AutomationMappingResult(rowcount=1)
        return AutomationMappingResult()


class AutomationFakeEngine:
    def __init__(self):
        self.connection = AutomationFakeConnection()

    @contextmanager
    def begin(self):
        yield self.connection

    @contextmanager
    def connect(self):
        yield self.connection


def test_automation_rule_upsert_is_tenant_scoped_and_parameterized(monkeypatch):
    engine = AutomationFakeEngine()
    monkeypatch.setattr(storage, "initialize_storage", lambda: True)
    monkeypatch.setattr(storage, "_engine", lambda: engine)
    rule = {
        "rule_id": "temperature-high",
        "name": "Temperature high",
        "metric": "temperature",
        "operator": ">=",
        "threshold": 60,
        "severity": "critical",
        "enabled": True,
    }
    stored = storage.upsert_automation_rule(tenant_id="acme", rule=rule)
    sql, params = engine.connection.calls[0]
    assert stored["rule_id"] == "temperature-high"
    assert "ON CONFLICT (tenant_id, rule_id) DO UPDATE" in sql
    assert params["tenant_id"] == "acme"
    assert params["threshold"] == 60


def test_stored_rule_evaluation_persists_alerts_idempotently(monkeypatch):
    engine = AutomationFakeEngine()
    monkeypatch.setattr(storage, "initialize_storage", lambda: True)
    monkeypatch.setattr(storage, "_engine", lambda: engine)
    from datetime import datetime, timezone
    observed_at = datetime(2026, 12, 30, 10, 0, tzinfo=timezone.utc)
    alerts = storage.evaluate_stored_rules(
        tenant_id="acme", telemetry_record_id=55, district_id="plant_a",
        metric="temperature", value=65.5, observed_at=observed_at,
    )
    select_sql, select_params = engine.connection.calls[0]
    insert_sql, insert_params = engine.connection.calls[1]
    assert len(alerts) == 1
    assert alerts[0]["alert_id"] == 901
    assert "tenant_id = :tenant_id AND metric = :metric AND enabled = TRUE" in select_sql
    assert select_params == {"tenant_id": "acme", "metric": "temperature"}
    assert "ON CONFLICT (tenant_id, telemetry_record_id, rule_id) DO NOTHING" in insert_sql
    assert insert_params["tenant_id"] == "acme"
    assert insert_params["telemetry_record_id"] == 55


def test_automation_alert_list_and_acknowledgement_are_tenant_scoped(monkeypatch):
    engine = AutomationFakeEngine()
    monkeypatch.setattr(storage, "initialize_storage", lambda: True)
    monkeypatch.setattr(storage, "_engine", lambda: engine)
    rows = storage.list_automation_alerts(tenant_id="acme", status="open", limit=25)
    select_sql, select_params = engine.connection.calls[0]
    assert len(rows) == 1
    assert "WHERE tenant_id = :tenant_id AND status = :status" in " ".join(select_sql.split())
    assert select_params == {"tenant_id": "acme", "limit": 25, "status": "open"}
    updated = storage.acknowledge_automation_alert(tenant_id="acme", alert_id=901)
    update_sql, update_params = engine.connection.calls[1]
    assert updated is True
    assert "WHERE tenant_id = :tenant_id AND id = :alert_id AND status = 'open'" in update_sql
    assert update_params == {"tenant_id": "acme", "alert_id": 901}
