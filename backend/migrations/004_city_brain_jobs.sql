-- Durable command queue for NEUROGRID City Brain.
CREATE TABLE IF NOT EXISTS city_brain_jobs (
    id BIGSERIAL PRIMARY KEY,
    request_id VARCHAR(128) NOT NULL UNIQUE,
    command VARCHAR(500) NOT NULL,
    scenario VARCHAR(64),
    status VARCHAR(16) NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued','running','retry','completed','failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    result_json TEXT,
    error_text TEXT,
    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    lease_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_city_brain_jobs_claim
    ON city_brain_jobs (status, available_at, created_at);
