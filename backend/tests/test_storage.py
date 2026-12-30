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
