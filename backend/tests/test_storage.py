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
