# NeuroGrid AI — Device Integration Guide

This guide covers authenticated telemetry ingestion for a customer-owned site, facility, campus or district.

## 1. Provision a tenant credential

A deployment administrator configures `TENANT_API_KEYS` on the API service as a JSON object mapping each unique API key to one tenant ID:

```json
{
  "replace-with-a-unique-32-character-or-longer-secret": "tenant-acme",
  "replace-with-another-unique-32-character-secret": "tenant-contoso"
}
```

Use a secret manager / Render environment secret. Do not commit actual keys, put them in the browser, or share one tenant's key with another tenant. The API rejects configured keys shorter than 32 characters. Changing the mapping revokes credentials removed from it; rotate credentials with a controlled deploy.

## 2. Discover the authenticated tenant contract

Call `GET /api/tenant/profile` with the `X-API-Key` header to retrieve the resolved tenant ID, whether durable storage is configured, supported metrics and ingestion capabilities. It never returns the API key.

## 3. Send one measurement

```bash
curl -X POST "https://neurogrid-ai-api.onrender.com/api/telemetry/ingest" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $NEUROGRID_API_KEY" \
  -d '{
    "district_id": "plant_a",
    "metric": "temperature",
    "value": 25.4,
    "unit": "celsius",
    "observed_at": "2026-12-30T10:00:00Z",
    "source": "sensor-01"
  }'
```

The response contains the stored record ID and authenticated tenant ID. Timestamps must include a timezone offset. Send a stable optional `event_id` for each source event; retries with the same tenant and event ID return the existing record instead of inserting a duplicate.

## 4. Send a sensor batch

`POST /api/telemetry/ingest/batch` accepts 1–250 records and writes the batch in one database transaction.

```json
{
  "records": [
    {
      "district_id": "plant_a",
      "event_id": "sensor-01-000001",
      "metric": "temperature",
      "value": 25.4,
      "unit": "celsius",
      "observed_at": "2026-12-30T10:00:00Z",
      "source": "sensor-01"
    },
    {
      "district_id": "plant_a",
      "metric": "vibration",
      "value": 0.12,
      "unit": "mm/s",
      "observed_at": "2026-12-30T10:00:01Z",
      "source": "sensor-02"
    }
  ]
}
```

A batch is committed as a single transaction. A failed insert returns a service error rather than a partial-success count.

## 5. Query tenant history

```bash
curl "https://neurogrid-ai-api.onrender.com/api/telemetry/history?district_id=plant_a&metric=temperature&limit=100" \
  -H "X-API-Key: $NEUROGRID_API_KEY"
```

The tenant ID is derived from the API key, never from a caller-supplied query parameter. The SQL query always filters by the authenticated tenant before optional site and metric filters are applied.

## Supported metrics

| Metric | Suggested unit | Meaning |
|---|---|---|
| `traffic_index` | `index` | Normalized movement / traffic signal |
| `energy_index` | `index` | Normalized energy demand |
| `pollution_index` | `index` | Normalized pollution signal |
| `temperature` | `celsius` | Temperature measurement |
| `humidity` | `percent` | Relative humidity |
| `water_pressure` | `kPa` | Water network pressure |
| `vibration` | `mm/s` | Equipment / structural vibration |

District IDs are tenant-defined, 1–64 characters, and restricted to letters, digits, underscore and hyphen. Metric values should be normalized consistently by the integrating system and units must be supplied accurately.

## Operational requirements

- Provision a dedicated PostgreSQL database and configure `DATABASE_URL`; storage is disabled until this is done.
- Set `TENANT_API_KEYS` securely on the API service. Do not send credentials from public frontend JavaScript.
- Use HTTPS and keep each API key restricted to the service/device integration that needs it.
- Add rate limiting, per-tenant quotas, API key rotation/revocation workflow, audit logging, retention, backups and customer data export/deletion before onboarding paying customers.
- Synthetic dashboard telemetry is a demo feed; it is not automatically replaced by customer records. Model training and operational forecasts must use validated customer data before being treated as production predictions.

## 6. Configure persistent alert rules

Persistent automation requires the same dedicated PostgreSQL database and tenant API key. Create or update a rule with:

```bash
curl -X POST "https://neurogrid-ai-api.onrender.com/api/automation/rules" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $NEUROGRID_API_KEY" \
  -d '{
    "rule_id": "plant-temperature-critical",
    "name": "Plant temperature critical",
    "metric": "temperature",
    "operator": ">=",
    "threshold": 65,
    "severity": "critical",
    "enabled": true
  }'
```

Supported operators: `>`, `>=`, `<`, `<=`, `==`. Supported severities: `info`, `warning`, `critical`. Rule IDs are unique within a tenant; posting the same ID updates that tenant's rule. List the authenticated tenant's rules with `GET /api/automation/rules`.

Each stored telemetry event is checked against that tenant's enabled rules for the same metric. Matching events are written to `automation_alerts` and returned by the ingestion response as `alerts_matched` / `alerts`. A unique tenant + telemetry record + rule constraint prevents duplicate alert rows for an idempotently retried event. Send stable `event_id` values from each upstream sensor to make retries safe.

Review open alerts:

```bash
curl "https://neurogrid-ai-api.onrender.com/api/automation/alerts?status=open&limit=100" \
  -H "X-API-Key: $NEUROGRID_API_KEY"
```

Acknowledge an alert using its returned integer ID:

```bash
curl -X POST "https://neurogrid-ai-api.onrender.com/api/automation/alerts/123/acknowledge" \
  -H "X-API-Key: $NEUROGRID_API_KEY"
```

All list, create/update and acknowledgement operations are scoped to the tenant resolved from the API key. The public demo's `POST /api/automation/evaluate` endpoint is a stateless preview and does not persist rules or send notifications. Persistent rules require the customer's configured database. This release stores and acknowledges alerts; it does not send email, SMS, webhooks or equipment-control commands.
