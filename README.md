# NeuroGrid AI — Smart City Digital Twin

NeuroGrid AI is an interactive, data-driven smart-city digital twin prototype. It combines a procedural 3D city, operational telemetry, geospatial-style zone analytics, scenario simulation, and explainable forecasting workflows.

**Live demo:** [neurogrid-ai.onrender.com](https://neurogrid-ai.onrender.com) · **API docs:** [neurogrid-ai-api.onrender.com/docs](https://neurogrid-ai-api.onrender.com/docs) · **Source:** [GitHub repository](https://github.com/ayazcse/NeuroGrid-AI)

The hosted experience is a demonstration environment; telemetry and model training are synthetic unless a dedicated customer integration is configured.

## Current capabilities
- Interactive 3D city scene with selectable districts and infrastructure markers.
- City operations overview for mobility, air quality, energy, and water.
- Simulated streaming telemetry clearly labelled as simulation.
- District-level KPI exploration and trend visualizations.
- What-if controls for traffic and energy demand.
- Python FastAPI backend with health, city, telemetry, analytics, and forecast endpoints.
- Reproducible demo data and baseline forecasting model.


## Advanced 3D / GIS layer
- Clean, planned street grid with selectable building/home assets, a school campus, mosque, Hindu temple, church, two parks, a pond, trees, sidewalks, lighting and street furniture. Animated demo activity includes passenger cars, delivery trucks, cyclists, diverse residents and schoolchildren in uniforms. People are illustrative 3D figures; appearance is not used to infer religious identity.
- Full-screen 3D inspection mode with orbit/zoom controls, selectable buildings, homes, school, parks, pond, vehicles, bicycles and pedestrians. Selecting an asset opens a contextual detail panel; all asset metrics and moving entities are illustrative demo values, not live municipal telemetry.
- Toggleable OpenStreetMap context layer: fetches building footprints and selected road classes for an approximately 850 m sample area around the configured sample centre (default: Alpha II, Greater Noida). District air-quality and water-stress overlays use illustrative district reference values, not live sensor readings.
- OSM building heights use `height` / `building:levels` tags when present, with a documented visual fallback.
- Geographic coordinates are projected into the local 3D scene for visualization.
- OSM is an external community data source and requires network access. The scene falls back to its synthetic demo city if the service is unavailable.
- The default terrain is a procedural visual surface for the demonstration scene. It is not sourced from a surveyed DEM and must not be used for engineering, drainage or flood modelling.

### OpenStreetMap attribution
Map geometry is queried from the OpenStreetMap Overpass API. © OpenStreetMap contributors, licensed under the Open Database License (ODbL). See https://www.openstreetmap.org/copyright and https://opendatacommons.org/licenses/odbl/.

## Durable telemetry storage

PostgreSQL persistence is optional and is enabled by setting `DATABASE_URL` on the API service. The backend normalizes Render PostgreSQL URL formats and applies an idempotent telemetry schema upgrade on first use. Endpoints:
- `GET /api/storage/status` — reports whether PostgreSQL is configured and reachable.
- `POST /api/telemetry/ingest` — validates and stores one customer measurement.
- `POST /api/telemetry/ingest/batch` — atomically commits 1–250 sensor measurements per request; partial batches are not returned as successful.
- `GET /api/telemetry/history` — reads only the authenticated tenant's persisted records.

Supported metrics: traffic, energy, pollution, temperature, humidity, water pressure, and vibration. Customer site/district IDs are tenant-defined identifiers, not restricted to the built-in demo districts. Timestamps must be timezone-aware; batches are capped at 250 records.

**Multi-tenant authentication:** configure `TENANT_API_KEYS` as a JSON object mapping each high-entropy API key (at least 32 characters) to a tenant identifier, for example `{"replace-with-a-unique-32+-character-secret":"tenant-acme"}`. Send the key using the `X-API-Key` header. The API resolves the tenant from the credential and applies tenant filtering to every history query and insert. `API_INGEST_KEY` is retained only as a backward-compatible single-tenant mode; do not use it for multi-customer deployments. Never commit real secrets.

Demo telemetry and stored customer telemetry remain separate. The current Render service has no NeuroGrid-owned database attached, so persistence stays disabled until an owner provisions a dedicated managed PostgreSQL database and sets `DATABASE_URL`. Do not reuse another application’s database. Before a commercial launch, add per-customer key rotation/revocation, rate limiting, retention/export/deletion workflows, audit logging, backups, and privacy terms.

## Product and integration guides
- [System architecture](docs/ARCHITECTURE.md) — components, API contracts, tenant trust boundaries and deployment topology.
- [Device integration](docs/DEVICE_INTEGRATION.md) — API keys, single / batch ingestion, history queries and metric contract.
- [Product readiness](docs/PRODUCT_READINESS.md) — implemented scope, pilot requirements and commercial launch gates.

## Architecture
- `frontend/`: React + TypeScript + Vite + Three.js / React Three Fiber.
- `backend/`: FastAPI, Pandas, NumPy, scikit-learn.
- `docs/`: device integration and product readiness guides.

## Run locally

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Set `VITE_API_URL=http://localhost:8000` in `frontend/.env` if needed. Set `VITE_CITY_LAT` and `VITE_CITY_LON` to change the geographic sample centre (default: Alpha II, Greater Noida, 28.4780, 77.5175).

## Data integrity
The default experience uses generated demonstration telemetry. It is not connected to a live municipal control system and must not be represented as real-time city infrastructure data. Replace the demo adapters with verified city/IoT sources before operational use.

## Validation
Run frontend checks with `npm run build`. Run backend tests with `pytest` from `backend/`.

## License
MIT


## Analytics and rule evaluation
- `GET /api/analytics/insights` — descriptive statistics (mean, median, standard deviation, P95 and linear trend) for labelled synthetic demo telemetry.
- `GET /api/analytics/export.csv` — downloads up to 168 demo telemetry samples as CSV; rows carry `data_mode=synthetic_demo`.
- `POST /api/automation/evaluate` — evaluates up to 30 threshold rules against up to 250 timestamped observations and returns severity-ranked alerts. This endpoint is evaluation-only: no external notifications or equipment actions are sent, and rules are not persisted.


The frontend includes a **Data Analytics** workspace with selected-district signal comparison and descriptive statistics (mean, median, standard deviation, P95 and trend). The workspace and CSV export explicitly label generated records as synthetic demo data.


## Persistent customer automation (requires customer PostgreSQL)
- `GET/POST /api/automation/rules` — list and upsert rules under the authenticated tenant's namespace.
- `GET /api/automation/alerts?status=open|acknowledged|all` — inspect tenant-scoped alert history.
- `POST /api/automation/alerts/{alert_id}/acknowledge` — acknowledge an open alert for the authenticated tenant.
- Customer telemetry ingestion evaluates that tenant's enabled rules and stores matching alerts. Include stable `event_id` values to make retry behavior idempotent.
- These endpoints require `DATABASE_URL` and `TENANT_API_KEYS`; the free public demo has no dedicated database configured. No email/SMS/webhook notification is sent by this release.


## Analyze your own CSV
- The Data Analytics workspace accepts a UTF-8 CSV up to 2 MB and 20,000 rows for an in-memory analysis preview.
- It reports column types, missing values, duplicates, numeric descriptive statistics, IQR outliers, row-order trend direction and Pearson correlations.
- Uploaded data is processed for the request and is not saved by the API. This is an analyst portfolio/demo tool, not a durable data warehouse or scheduled ETL service.


## Data Analyst portfolio case study
See [docs/DATA_ANALYST_CASE_STUDY.md](docs/DATA_ANALYST_CASE_STUDY.md) for the analyst workflow, SQL evidence, recruiter walkthrough, truthful resume bullets and limitations. PostgreSQL query examples are in [backend/sql/analytics_examples.sql](backend/sql/analytics_examples.sql).


### Ready-to-upload sample
The live frontend serves [sample-urban-telemetry.csv](https://neurogrid-ai.onrender.com/sample-urban-telemetry.csv). It is explicitly synthetic and includes a missing value, a duplicate row and an illustrative outlier for demonstrating the CSV analyzer.
