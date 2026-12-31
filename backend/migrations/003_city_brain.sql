-- Optional durable shared snapshot for NEUROGRID City Brain.
-- Created automatically by backend/app/storage.py when DATABASE_URL is configured.
CREATE TABLE IF NOT EXISTS city_brain_snapshots (
    snapshot_id SMALLINT PRIMARY KEY CHECK (snapshot_id = 1),
    snapshot_json TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
