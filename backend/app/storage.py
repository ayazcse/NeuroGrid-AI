"""Optional PostgreSQL persistence for NeuroGrid telemetry.

Set DATABASE_URL to enable durable storage. Without it, the demo remains
fully usable and reports storage as disabled rather than pretending data
has been persisted.
"""
from functools import lru_cache
import json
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
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS automation_rules (
                id BIGSERIAL PRIMARY KEY,
                tenant_id VARCHAR(64) NOT NULL,
                rule_id VARCHAR(64) NOT NULL,
                name VARCHAR(100) NOT NULL,
                metric VARCHAR(64) NOT NULL,
                operator VARCHAR(2) NOT NULL,
                threshold DOUBLE PRECISION NOT NULL,
                severity VARCHAR(16) NOT NULL DEFAULT 'warning',
                enabled BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_automation_rule_tenant_id UNIQUE (tenant_id, rule_id)
            )
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS automation_alerts (
                id BIGSERIAL PRIMARY KEY,
                tenant_id VARCHAR(64) NOT NULL,
                telemetry_record_id BIGINT NOT NULL REFERENCES telemetry_records(id) ON DELETE CASCADE,
                rule_id VARCHAR(64) NOT NULL,
                district_id VARCHAR(64) NOT NULL,
                metric VARCHAR(64) NOT NULL,
                observed_value DOUBLE PRECISION NOT NULL,
                operator VARCHAR(2) NOT NULL,
                threshold DOUBLE PRECISION NOT NULL,
                severity VARCHAR(16) NOT NULL,
                observed_at TIMESTAMPTZ NOT NULL,
                status VARCHAR(16) NOT NULL DEFAULT 'open',
                acknowledged_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_automation_alert_per_event UNIQUE (tenant_id, telemetry_record_id, rule_id),
                CONSTRAINT ck_automation_alert_status CHECK (status IN ('open', 'acknowledged'))
            )
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS ix_automation_alerts_tenant_status_time
            ON automation_alerts (tenant_id, status, observed_at DESC)
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS city_brain_jobs (
                id BIGSERIAL PRIMARY KEY,
                request_id VARCHAR(128) NOT NULL UNIQUE,
                command VARCHAR(500) NOT NULL,
                scenario VARCHAR(64),
                status VARCHAR(16) NOT NULL DEFAULT 'queued',
                attempts INTEGER NOT NULL DEFAULT 0,
                result_json TEXT,
                error_text TEXT,
                available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                lease_until TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                finished_at TIMESTAMPTZ,
                CONSTRAINT ck_city_brain_job_status CHECK (status IN ('queued','running','retry','completed','failed'))
            )
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS ix_city_brain_jobs_claim
            ON city_brain_jobs (status, available_at, created_at)
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS city_brain_snapshots (
                snapshot_id SMALLINT PRIMARY KEY CHECK (snapshot_id = 1),
                snapshot_json TEXT NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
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



def upsert_automation_rule(*, tenant_id: str, rule: dict) -> dict:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    with engine.begin() as conn:
        result = conn.execute(text("""
            INSERT INTO automation_rules
                (tenant_id, rule_id, name, metric, operator, threshold, severity, enabled)
            VALUES
                (:tenant_id, :rule_id, :name, :metric, :operator, :threshold, :severity, :enabled)
            ON CONFLICT (tenant_id, rule_id) DO UPDATE SET
                name = EXCLUDED.name,
                metric = EXCLUDED.metric,
                operator = EXCLUDED.operator,
                threshold = EXCLUDED.threshold,
                severity = EXCLUDED.severity,
                enabled = EXCLUDED.enabled,
                updated_at = NOW()
            RETURNING rule_id, name, metric, operator, threshold, severity, enabled, created_at, updated_at
        """), {"tenant_id": tenant_id, **rule})
        row = result.mappings().one()
        return dict(row)


def list_automation_rules(*, tenant_id: str) -> list[dict]:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT rule_id, name, metric, operator, threshold, severity, enabled, created_at, updated_at
            FROM automation_rules
            WHERE tenant_id = :tenant_id
            ORDER BY created_at ASC, rule_id ASC
        """), {"tenant_id": tenant_id}).mappings()
        return [dict(row) for row in rows]


def evaluate_stored_rules(*, tenant_id: str, telemetry_record_id: int, district_id: str,
                          metric: str, value: float, observed_at) -> list[dict]:
    """Evaluate active tenant rules and persist one idempotent alert per event/rule pair."""
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    comparisons = {
        ">": lambda actual, limit: actual > limit,
        ">=": lambda actual, limit: actual >= limit,
        "<": lambda actual, limit: actual < limit,
        "<=": lambda actual, limit: actual <= limit,
        "==": lambda actual, limit: actual == limit,
    }
    matched = []
    with engine.begin() as conn:
        rows = conn.execute(text("""
            SELECT rule_id, name, metric, operator, threshold, severity
            FROM automation_rules
            WHERE tenant_id = :tenant_id AND metric = :metric AND enabled = TRUE
        """), {"tenant_id": tenant_id, "metric": metric}).mappings()
        for rule in rows:
            if not comparisons[rule["operator"]](value, float(rule["threshold"])):
                continue
            result = conn.execute(text("""
                INSERT INTO automation_alerts
                    (tenant_id, telemetry_record_id, rule_id, district_id, metric,
                     observed_value, operator, threshold, severity, observed_at)
                VALUES
                    (:tenant_id, :telemetry_record_id, :rule_id, :district_id, :metric,
                     :observed_value, :operator, :threshold, :severity, :observed_at)
                ON CONFLICT (tenant_id, telemetry_record_id, rule_id) DO NOTHING
                RETURNING id
            """), {
                "tenant_id": tenant_id,
                "telemetry_record_id": telemetry_record_id,
                "rule_id": rule["rule_id"],
                "district_id": district_id,
                "metric": metric,
                "observed_value": value,
                "operator": rule["operator"],
                "threshold": rule["threshold"],
                "severity": rule["severity"],
                "observed_at": observed_at,
            })
            created = result.first()
            if created:
                matched.append({
                    "alert_id": int(created[0]),
                    "rule_id": rule["rule_id"],
                    "rule_name": rule["name"],
                    "metric": metric,
                    "observed_value": value,
                    "operator": rule["operator"],
                    "threshold": float(rule["threshold"]),
                    "severity": rule["severity"],
                    "district_id": district_id,
                    "observed_at": observed_at.isoformat(),
                    "status": "open",
                })
    return matched


def list_automation_alerts(*, tenant_id: str, status: str, limit: int) -> list[dict]:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    where_status = "" if status == "all" else " AND status = :status"
    params = {"tenant_id": tenant_id, "limit": limit}
    if status != "all":
        params["status"] = status
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT id, rule_id, district_id, metric, observed_value, operator, threshold,
                   severity, observed_at, status, acknowledged_at, created_at
            FROM automation_alerts
            WHERE tenant_id = :tenant_id
        """ + where_status + " ORDER BY observed_at DESC, id DESC LIMIT :limit"), params).mappings()
        return [dict(row) for row in rows]


def acknowledge_automation_alert(*, tenant_id: str, alert_id: int) -> bool:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    engine = _engine()
    with engine.begin() as conn:
        result = conn.execute(text("""
            UPDATE automation_alerts
            SET status = 'acknowledged', acknowledged_at = NOW()
            WHERE tenant_id = :tenant_id AND id = :alert_id AND status = 'open'
        """), {"tenant_id": tenant_id, "alert_id": alert_id})
        return result.rowcount > 0


def save_city_brain_snapshot(snapshot: dict) -> bool:
    """Persist the latest shared City Brain snapshot when PostgreSQL is configured."""
    if not initialize_storage():
        return False
    engine = _engine()
    with engine.begin() as conn:
        conn.execute(text("""
            INSERT INTO city_brain_snapshots (snapshot_id, snapshot_json, updated_at)
            VALUES (1, :snapshot_json, NOW())
            ON CONFLICT (snapshot_id) DO UPDATE SET
                snapshot_json = EXCLUDED.snapshot_json,
                updated_at = NOW()
        """), {"snapshot_json": json.dumps(snapshot, separators=(",", ":"), default=str)})
    return True


def load_city_brain_snapshot() -> dict | None:
    """Load the latest persisted City Brain state, if configured and present."""
    if not initialize_storage():
        return None
    engine = _engine()
    with engine.connect() as conn:
        row = conn.execute(text("SELECT snapshot_json FROM city_brain_snapshots WHERE snapshot_id = 1")).first()
    if not row:
        return None
    payload = json.loads(row[0])
    return payload if isinstance(payload, dict) else None


def enqueue_city_brain_job(*, request_id: str, command: str, scenario: str | None) -> dict:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    with _engine().begin() as conn:
        row = conn.execute(text("""
            INSERT INTO city_brain_jobs (request_id, command, scenario)
            VALUES (:request_id, :command, :scenario)
            ON CONFLICT (request_id) DO UPDATE SET request_id = EXCLUDED.request_id
            RETURNING id, request_id, command, scenario, status, attempts, created_at, updated_at
        """), {"request_id": request_id, "command": command, "scenario": scenario}).mappings().one()
        return dict(row)


def claim_city_brain_job(*, lease_seconds: int = 300) -> dict | None:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    with _engine().begin() as conn:
        row = conn.execute(text("""
            SELECT id, request_id, command, scenario, attempts
            FROM city_brain_jobs
            WHERE ((status IN ('queued','retry') AND available_at <= NOW())
                OR (status = 'running' AND lease_until < NOW()))
            ORDER BY created_at ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
        """)).mappings().first()
        if not row:
            return None
        updated = conn.execute(text("""
            UPDATE city_brain_jobs
            SET status = 'running', attempts = attempts + 1,
                lease_until = NOW() + (:lease_seconds * INTERVAL '1 second'),
                updated_at = NOW(), error_text = NULL
            WHERE id = :job_id
            RETURNING id, request_id, command, scenario, attempts
        """), {"job_id": row["id"], "lease_seconds": max(30, min(lease_seconds, 1800))}).mappings().one()
        return dict(updated)


def finish_city_brain_job(*, job_id: int, status: str, result: dict | None = None,
                          error: str | None = None, retry_delay_seconds: int = 0) -> None:
    if status not in ("completed", "retry", "failed"):
        raise ValueError("Invalid job completion status")
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    with _engine().begin() as conn:
        conn.execute(text("""
            UPDATE city_brain_jobs
            SET status = :status,
                result_json = COALESCE(:result_json, result_json),
                error_text = :error,
                available_at = CASE WHEN :status = 'retry'
                    THEN NOW() + (:retry_delay * INTERVAL '1 second') ELSE available_at END,
                lease_until = NULL, updated_at = NOW(),
                finished_at = CASE WHEN :status IN ('completed','failed') THEN NOW() ELSE NULL END
            WHERE id = :job_id
        """), {"job_id": job_id, "status": status,
               "result_json": json.dumps(result, separators=(",", ":"), default=str) if result is not None else None,
               "error": error[:1000] if error else None, "retry_delay": max(1, retry_delay_seconds)})


def get_city_brain_job(*, request_id: str) -> dict | None:
    if not initialize_storage():
        raise RuntimeError("DATABASE_URL is not configured")
    with _engine().connect() as conn:
        row = conn.execute(text("""
            SELECT id, request_id, command, scenario, status, attempts, result_json,
                   error_text, created_at, updated_at, finished_at
            FROM city_brain_jobs WHERE request_id = :request_id
        """), {"request_id": request_id}).mappings().first()
    if not row:
        return None
    payload = dict(row)
    if payload.get("result_json"):
        payload["result"] = json.loads(payload.pop("result_json"))
    else:
        payload.pop("result_json", None)
    return payload


def remote_city_brain_enabled() -> bool:
    return all(os.getenv(key, "").strip() for key in (
        "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "NEUROGRID_QUEUE_TOKEN"
    ))


def remote_city_brain_call(action: str, **payload):
    """Call the secured Supabase Edge Function used by NEUROGRID's free durable queue."""
    import httpx
    if not remote_city_brain_enabled():
        raise RuntimeError("Supabase City Brain queue credentials are not configured")
    base = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    body = {"action": action, "token": os.getenv("NEUROGRID_QUEUE_TOKEN", ""), **payload}
    response = httpx.post(
        f"{base}/functions/v1/neurogrid-city-brain-queue",
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        json=body,
        timeout=12.0,
    )
    response.raise_for_status()
    return response.json()
