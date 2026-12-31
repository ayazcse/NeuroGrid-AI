# NeuroGrid AI — System Architecture

## System context

NeuroGrid AI is currently a hosted demonstration / pilot-foundation application. It is **not connected to a municipal control network or a customer IoT installation** by default.

```mermaid
flowchart LR
    U[Operator browser] --> UI[React + TypeScript dashboard]
    UI --> SC[Three.js / React Three Fiber city twin]
    UI --> API[FastAPI service]
    SC -. optional GIS query .-> OSM[OpenStreetMap Overpass]
    API --> DEMO[Generated demonstration signals]
    API --> ML[Random Forest + seasonal baseline evaluation]
    API --> RISK[Explainable risk and anomaly analytics]
    API --> SIM[Scenario calculator]
    API --> AUTH[Tenant API-key resolver]
    AUTH --> PG[(Optional PostgreSQL)]
    AUTH --> RULES[Persistent tenant rule engine]
    RULES --> PG
    RULES --> EVENTS[Alert history + acknowledgement]
    DEV[Customer IoT / gateway] -->|HTTPS + X-API-Key| API
    UI -->|Public read-only demo requests| API
```

## Frontend

- React, TypeScript and Vite render the operator workspace.
- Three.js / React Three Fiber renders a procedural city scene, selectable district areas, buildings, roads, vehicles, lighting, bridge / waterway and synthetic sensor nodes.
- An optional OSM context layer fetches building footprints and selected roads from the public Overpass API. The scene has a procedural fallback if that service is unavailable.
- District air-quality and water-stress overlays use illustrative district values. They are not live air monitoring or flood forecasts.
- 3D and chart vendors are split into separate bundles and the city scene is lazy-loaded.

## API and analytics

| Endpoint | Purpose | Data / access |
|---|---|---|
| `GET /health` | Liveness check | Public |
| `GET /api/city` | Sample city and districts | Synthetic demo |
| `GET /api/telemetry` | Historical sample series | Synthetic demo |
| `GET /api/analytics/summary` | Overview indicators | Synthetic demo |
| `GET /api/anomalies` | Robust MAD anomaly analysis | Synthetic demo |
| `GET /api/risk-score/{district_id}` | Explainable weighted risk index | Synthetic demo |
| `POST /api/simulate` | What-if scenario calculation | Synthetic demo |
| `GET /api/forecast/{metric}` | Random Forest forecast and holdout evaluation | Synthetic demo training data |
| `GET /api/model/health` | Per-metric evaluation metadata | Synthetic demo training data |
| `GET /api/analytics/insights` | Descriptive statistics and linear trend | Synthetic demo |
| `POST /api/analytics/analyze-csv` | In-memory analysis of bounded CSV uploads | User-supplied CSV; not persisted |
| `GET /api/analytics/export.csv` | Bounded demonstration telemetry CSV export | Synthetic demo |
| `POST /api/automation/evaluate` | Stateless rule evaluation preview | Caller-supplied observations |
| `GET/POST /api/automation/rules` | List and upsert tenant rules | Tenant API key + PostgreSQL required |
| `GET /api/automation/alerts` | Tenant alert history | Tenant API key + PostgreSQL required |
| `POST /api/automation/alerts/{alert_id}/acknowledge` | Acknowledge a tenant alert | Tenant API key + PostgreSQL required |
| `GET /api/storage/status` | Database configuration / connectivity | Public status only |
| `GET /api/tenant/profile` | Tenant integration capabilities | Tenant API key required |
| `POST /api/telemetry/ingest` | Persist a sensor measurement | Tenant API key + PostgreSQL required |
| `POST /api/telemetry/ingest/batch` | Atomic batch, maximum 250 records | Tenant API key + PostgreSQL required |
| `GET /api/telemetry/history` | Tenant-isolated history query | Tenant API key + PostgreSQL required |

The forecasting pipeline uses a chronological holdout split and reports MAE, RMSE, R², and a seasonal hour-of-week baseline MAE. The residual-based uncertainty band is illustrative. Replace synthetic training data with approved, quality-checked customer history and validate calibration before using predictions operationally.

## Tenant telemetry trust boundary

- The integration gateway sends `X-API-Key` over HTTPS. Browser JavaScript must never hold tenant API credentials.
- `TENANT_API_KEYS` is a secret JSON map of high-entropy API keys to tenant IDs. The tenant ID is resolved server-side; callers cannot choose a tenant through a request body or query parameter.
- PostgreSQL inserts include the resolved tenant ID. History queries always filter by tenant ID before optional site, metric and time filters.
- Optional source `event_id` values provide idempotent retries. A partial unique index is scoped to tenant ID.
- Batch inputs are bounded (1–250), timestamps require timezone information, event IDs must be unique within a batch, and the multi-row insert is committed in one database transaction.
- If `DATABASE_URL` is absent, telemetry persistence endpoints return a service-unavailable response rather than silently presenting generated demo data as stored records.
- Persistent automation rules and alert history are stored with tenant IDs. Ingestion checks only that tenant's enabled rules for the matching metric; alert rows are idempotent per tenant + telemetry record + rule.
- Rule listing, upsert and alert acknowledgement all require the same tenant API-key trust boundary. No tenant ID is accepted from the client.

## Deployment topology

- Frontend static site: Render, root directory `frontend`.
- Backend API: Render web service, root directory `backend`, health path `/health`.
- CORS is restricted to the hosted frontend origin.
- PostgreSQL is optional and must be a dedicated NeuroGrid-owned managed database; configure it through `DATABASE_URL`.
- Configure `TENANT_API_KEYS` through the backend service's secret environment-variable store. Example-only values live in `backend/.env.example`.

## Current limitations and release boundary

The default deployment has no NeuroGrid-owned PostgreSQL database and no approved live data connector. The public UI displays demonstration signals. Tenant auth and persistence code are implemented and covered by CI, but customer storage has not been exercised against a live PostgreSQL instance.

Before a pilot, provision the dedicated database, configure and rotate tenant keys, test migrations against that instance, connect a customer-approved feed, and complete tenant-isolation / backup / restore checks. Before commercial production, complete the security, privacy, operational, data-licensing and real-world model-validation gates in [Product Readiness](PRODUCT_READINESS.md).


## Analyst query examples
PostgreSQL CTE, percentile, ranking, rolling-window, lag and cross-metric correlation examples are documented in [../backend/sql/analytics_examples.sql](../backend/sql/analytics_examples.sql). These are query examples for customer-configured PostgreSQL, not queries run against a live customer database in the hosted demo.


## NEUROGRID City Brain (multi-agent simulation)

The City Brain module registers 20 named specialist agents and a chief orchestration agent. A deterministic event-driven simulation coordinator routes operator commands to scenario-specific agent sets, records structured agent-to-agent messages, applies safety-bounded state transitions, and returns the committed shared-state revision plus scene effects. Supported scenarios include normal operations, peak traffic, heavy rain, urban flood, power shortage, emergency response, road accident, pollution alert, night operations, infrastructure health assessment, and full optimisation.

- `GET /api/city-brain`: current shared simulation state, 20 agents, activity history, messages, and persistence mode.
- `POST /api/city-brain/command`: execute a bounded natural-language command or an explicit scenario; request IDs are idempotent within the running process.
- `GET /api/city-brain/events`: recent agent events and communication messages.
- The AI Control Room polls this state and submits operator commands. The 3D scene consumes the same state to adjust simulated traffic density, emergency corridor/route, night lighting, and environmental indicators.
- When `DATABASE_URL` is configured, the latest City Brain snapshot is persisted in PostgreSQL (`city_brain_snapshots`). Without PostgreSQL the state is volatile, process-local memory; it is not a durable multi-instance city-state database.
- Agent policies are deterministic and auditable. No external LLM is currently connected to the orchestration path. The current agent fleet is not authorised to control real traffic signals, vehicles, utilities, hospitals, or emergency dispatch.

All City Brain values and actions are explicitly marked `synthetic_simulation`. Live weather remains a separate provider-backed feed. Real municipal deployment requires approved telemetry, asset ownership, authenticated integrations, access controls, and operational safety validation.


### Zero-cost durable City Brain command queue

- NEUROGRID uses the existing Supabase Free PostgreSQL project through a dedicated, authenticated Edge Function; it does not require a paid Render database or worker.
- Queue, snapshot, and credential-hash tables use the `neurogrid_city_brain_*` prefix, have RLS enabled, and deny direct anon/authenticated table access. The Edge Function validates a server-held token before privileged operations.
- `POST /api/city-brain/jobs` stores a command and idempotency request ID. `GET /api/city-brain/jobs/{request_id}` reads its durable status/result.
- The API service runs a lightweight polling consumer in its existing process. Jobs are claimed with PostgreSQL `FOR UPDATE SKIP LOCKED`, a five-minute lease, and up to three attempts with backoff.
- City Brain snapshots and the last 1,000 command IDs are persisted to Supabase. A restarted API process restores the snapshot before processing queued jobs.
- The worker shares the existing free Render web service; it is not a separate always-on worker. Render free-instance sleep/restart behaviour can pause processing temporarily, but queued jobs remain in Supabase and resume when the API wakes.
- All agent actions remain deterministic synthetic simulation. The queue is durable orchestration, not real municipal control or independent LLM reasoning.



## Next-generation unified digital twin expansion

- The Twin Expansion workspace reuses the existing `CityScene` renderer; infrastructure overlays are layers on the same 3D city rather than a second disconnected city.
- Spatial overlays include conceptual underground water/sewer/storm/power/fibre corridors and a service tunnel, plus substation/solar assets, EV/bus/parking infrastructure, a synthetic inspection drone and an orbital satellite, weather particles, hazard zones and future construction massing.
- The existing BIM portfolio remains the city-building geometry. The expansion workspace adds an interactive floor/room explorer with illustrative HVAC, fire, occupancy and electrical operating values; these are not parsed IFC room objects.
- `backend/app/twin_expansion.py` maintains shared expansion state inside the City Brain snapshot, so scenario metrics and revision history persist with the existing Supabase snapshot when available.
- `POST /api/digital-twin/simulate` executes deterministic what-if models for peak traffic, monsoon flood, power failure, evacuation, underground leak and 2035 growth. It returns before/after metrics, deltas, affected subsystems and retained timeline frames.
- Each expansion scenario invokes the all-20-agent `digital_twin_orchestration` scenario, and the scenario context is passed to the specialist agents. Agent coordination remains deterministic/rule-based, not independent LLM planning.
- `GET /api/digital-twin/expansion` returns system readiness, model quantities, metrics, history and the latest outcome. `GET /api/digital-twin/replay/{revision}` retrieves a retained scenario frame.
- Browser speech recognition maps supported voice intents to a scenario and submits it to the same simulation API. Microphone support depends on browser permission and Web Speech API availability.
- All new infrastructure geometry and operating values are conceptual/synthetic. The 3D utility routes are not surveyed GIS alignments; the BIM floor/room explorer is not a native IFC parser; drone/satellite views are simulated, not imagery feeds; transit, EV, electricity, disaster and population models do not connect to real operators.
- Live municipal integration still requires authoritative GIS/BIM datasets, utility as-builts, building management systems, grid and transit APIs, camera/satellite feeds, and approved emergency interfaces. The app must not label synthetic outputs as live observations.
