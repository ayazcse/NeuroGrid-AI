-- NeuroGrid AI: initial durable telemetry schema
-- Applied automatically by backend/app/storage.py when DATABASE_URL is configured.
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
);
ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS event_id VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS uq_telemetry_tenant_event_id
    ON telemetry_records (tenant_id, event_id) WHERE event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_telemetry_tenant_district_metric_time
    ON telemetry_records (tenant_id, district_id, metric, observed_at DESC);
