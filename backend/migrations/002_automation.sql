-- NeuroGrid AI: tenant-scoped configurable automation rules and event history
-- Applied automatically by backend/app/storage.py when DATABASE_URL is configured.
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
);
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
);
CREATE INDEX IF NOT EXISTS ix_automation_alerts_tenant_status_time
    ON automation_alerts (tenant_id, status, observed_at DESC);
