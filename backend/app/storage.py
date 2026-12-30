"""Optional PostgreSQL persistence for NeuroGrid telemetry.

Set DATABASE_URL to enable durable storage. Without it, the demo remains
fully usable and reports storage as disabled rather than pretending data
has been persisted.
"""
from functools import lru_cache
import os
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine


@lru_cache(maxsize=1)
def _engine() -> Engine | None:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        return None
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return create_engine(url, pool_pre_ping=True, pool_size=3, max_overflow=2)


def storage_enabled() -> bool:
    return _engine() is not None


@lru_cache(maxsize=1)
def initialize_storage() -> bool:
    engine = _engine()
    if engine is None:
        return False
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS telemetry_records (
                id BIGSERIAL PRIMARY KEY,
                tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
                event_id VARCHAR(128),
                district_id VARCHAR(64) NOT NULL,
                metric VARCHAR(64) NOT NULL,
                value DOUBLE PRECISION NOT NULL,
                unit VARCHAR(24) NOT NULL DEFAULT 'index',
                observed_at TIMESTAMPTZ NOT NULL,
                source VARCHAR(120) NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """))
        conn.execute(text("""
            ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default'
        """))
        conn.execute(text("""
            ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS event_id VARCHAR(128)
        """))
        conn.execute(text("""
            CREATE UNIQUE INDEX IF NOT EXISTS uq_telemetry_tenant_event_id
            ON telemetry_records (tenant_id, event_id) WHERE event_id IS NOT NULL
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS ix_telemetry_tenant_district_metric_time
            ON telemetry_records (tenant_id, district_id, metric, observed_at DESC)
        """))
    return True


def insert_telemetry(*, tenant_id: str, event_id: str | None, district_id: str, metric: str, value: float,
                     unit: str, observed_at, source: str) -> int:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    with engine.begin() as conn:
        result = conn.execute(text("""
            INSERT INTO telemetry_records
                (tenant_id, event_id, district_id, metric, value, unit, observed_at, source)
            VALUES
                (:tenant_id, :event_id, :district_id, :metric, :value, :unit, :observed_at, :source)
            ON CONFLICT (tenant_id, event_id) WHERE event_id IS NOT NULL
            DO UPDATE SET event_id = EXCLUDED.event_id
            RETURNING id
        """), {
            "tenant_id": tenant_id, "event_id": event_id, "district_id": district_id, "metric": metric, "value": value,
            "unit": unit, "observed_at": observed_at, "source": source,
        })
        return int(result.scalar_one())


def insert_telemetry_batch(*, tenant_id: str, records: list[dict]) -> list[int]:
    """Insert a batch in one transaction so partial sensor uploads are not exposed."""
    if not records:
        return []
    if len(records) > 250:
        raise ValueError("Batch limit is 250 records")
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    columns = ("tenant_id", "event_id", "district_id", "metric", "value", "unit", "observed_at", "source")
    params = {}
    value_rows = []
    for index, record in enumerate(records):
        placeholders = []
        values = {"tenant_id": tenant_id, "event_id": record.get("event_id"), **record}
        for column in columns:
            parameter = f"{column}_{index}"
            placeholders.append(f":{parameter}")
            params[parameter] = values[column]
        value_rows.append("(" + ", ".join(placeholders) + ")")
    statement = text("""
        INSERT INTO telemetry_records
            (tenant_id, event_id, district_id, metric, value, unit, observed_at, source)
        VALUES
            """ + ", ".join(value_rows) + """
        ON CONFLICT (tenant_id, event_id) WHERE event_id IS NOT NULL
        DO UPDATE SET event_id = EXCLUDED.event_id
        RETURNING id
    """)
    with engine.begin() as conn:
        result = conn.execute(statement, params)
        return [int(row[0]) for row in result]



def read_telemetry(*, tenant_id: str, district_id: str | None, metric: str | None, start_at, end_at, limit: int):
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    clauses = ["tenant_id = :tenant_id"]
    params = {"tenant_id": tenant_id, "limit": limit}
    if district_id:
        clauses.append("district_id = :district_id")
        params["district_id"] = district_id
    if metric:
        clauses.append("metric = :metric")
        params["metric"] = metric
    if start_at:
        clauses.append("observed_at >= :start_at")
        params["start_at"] = start_at
    if end_at:
        clauses.append("observed_at <= :end_at")
        params["end_at"] = end_at
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT id, tenant_id, event_id, district_id, metric, value, unit, observed_at, source
            FROM telemetry_records
        """ + where + " ORDER BY observed_at DESC LIMIT :limit"), params)
        return [dict(row._mapping) for row in rows]
