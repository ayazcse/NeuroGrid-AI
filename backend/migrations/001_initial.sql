-- NeuroGrid AI: initial durable telemetry schema
-- Applied automatically by backend/app/storage.py when DATABASE_URL is configured.
CREATE TABLE IF NOT EXISTS telemetry_records (
    id BIGSERIAL PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
    district_id VARCHAR(64) NOT NULL,
    metric VARCHAR(64) NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    unit VARCHAR(24) NOT NULL DEFAULT 'index',
    observed_at TIMESTAMPTZ NOT NULL,
    source VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
CREATE INDEX IF NOT EXISTS ix_telemetry_tenant_district_metric_time
    ON telemetry_records (tenant_id, district_id, metric, observed_at DESC);
