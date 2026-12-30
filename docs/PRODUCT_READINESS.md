# NeuroGrid AI — Product Readiness & Launch Gates

## Current product shape

NeuroGrid AI is a smart-city / campus / industrial-site operations prototype with:
- React, TypeScript, Three.js and React Three Fiber 3D visualization.
- OpenStreetMap building / road overlays and approximate terrain context.
- FastAPI endpoints for telemetry demo feeds, anomaly detection, district risk scoring, scenario calculations and Random Forest forecasts.
- Optional PostgreSQL persistence, tenant-key authentication and bounded batch ingestion.
- Automated frontend build and backend test workflows.

The default hosted experience is a **demonstration environment**. Generated telemetry is not a live city feed. The forecast model is trained and evaluated on reproducible synthetic signals; its holdout metrics do not establish accuracy on a customer's site.

## What is implemented

- [x] Bounded in-memory CSV analysis preview with data-quality checks, descriptive statistics, IQR outliers, row-order trends and Pearson correlations; uploaded records are not persisted.

- [x] Tenant-scoped automation rules, persisted alert history, ingestion-triggered evaluation and alert acknowledgement in the optional PostgreSQL schema/API.

- [x] Data Analytics workspace with descriptive statistics, variability, P95 and trend summaries across labelled synthetic telemetry.
- [x] Configurable threshold evaluation workspace with severity-ranked results and CSV sample export.

- [x] Dashboard overview, workspace navigation, city twin, mobility, environment, utilities, forecasts, scenario lab, alerts and settings views.
- [x] 3D scene with procedural buildings, roads, trees, animated vehicle objects, selectable districts and scene controls.
- [x] Optional OSM GIS overlays with contributor attribution and bounded feature counts.
- [x] Explainable robust-MAD anomaly detection and weighted district risk scoring.
- [x] Forecast evaluation metadata, holdout MAE and residual-based uncertainty bands for synthetic training data.
- [x] Tenant-aware API-key resolution and tenant-filtered persisted telemetry queries.
- [x] Single and transactional batch telemetry ingestion endpoints.
- [x] CI checks for frontend compilation/build and backend API / storage tests.
- [x] Documentation for device integration and launch gates.

## Go-live blockers (must be completed before selling as an operational platform)

### Infrastructure and data
- [ ] Provision a **dedicated NeuroGrid** PostgreSQL database in the API's region; configure and verify `DATABASE_URL`. Never attach another application's database.
- [ ] Verify migrations, backups, restore drill, connection limits and database monitoring.
- [ ] Connect a real customer-approved IoT / SCADA / GIS data source and document provenance, sampling cadence, unit conversions and failure behavior.
- [ ] Establish customer-specific sites, zones, asset IDs and role-based access controls.

### Security and privacy
- [ ] Store per-tenant API secrets in a secrets manager; implement rotation / revocation without a code change.
- [ ] Add rate limiting, per-tenant quotas, request audit trail and abuse detection at the edge / API.
- [ ] Define retention, export, correction and deletion policies; test backup recovery and tenant deletion.
- [ ] Complete privacy terms, data processing terms, incident response and access logging.
- [ ] Conduct an external application security review before public customer data is accepted.

### Analytics and model validation
- [ ] Train and evaluate models using real, representative, customer-approved historical data.
- [ ] Compare forecasts with baseline models; report MAE / RMSE and drift by metric, site and horizon.
- [ ] Calibrate uncertainty intervals and define operational thresholds with domain experts.
- [ ] Validate anomaly false-positive rates and risk-score methodology with customers.
- [ ] Make data quality, freshness, missingness and source provenance visible in every operational view.

### Geospatial and commercial rights
- [ ] Review OpenStreetMap ODbL attribution and database obligations for the distribution model.
- [ ] Do not rely on free Open-Meteo elevation access for commercial use; procure an appropriately licensed commercial data source or DEM.
- [ ] Review Overpass availability and terms; use a reliable licensed tile / vector data provider or self-hosted OSM extracts at scale.
- [ ] Replace procedural building geometry with customer-approved asset / BIM / CAD / GIS models where high-fidelity twins are promised.

### Product and operations
- [ ] Add customer onboarding, tenant administration, roles, SSO or enterprise identity integration where required.
- [ ] Add monitored incident workflows, service-level objectives, error tracking and uptime monitoring.
- [ ] Run load / soak tests using expected telemetry volume and concurrent dashboard users.
- [ ] Validate accessibility, mobile behavior, browser compatibility and 3D performance on target hardware.
- [ ] Complete customer acceptance testing and written operating procedures.

## Release classification

**Portfolio-ready demo:** appropriate after current CI and UI flows pass and the demo labels remain visible.

**Pilot-ready:** only after a dedicated database, real data connector, tenant access controls, backups, operational monitoring and customer acceptance tests are complete.

**Commercial production:** only after security / privacy review, data-rights review, model validation on representative data, support operations, resilience testing and contractual requirements are complete.

A green build is necessary, but it is not evidence of production readiness or model validity.



## Rule-based automation and analytics (portfolio/demo scope)
- `POST /api/automation/evaluate` accepts bounded, caller-configured threshold rules and timestamped observations, then returns severity-ranked triggered alerts. It is evaluation-only: it does not send email/SMS or control equipment, and rules are not persisted.
- `GET /api/analytics/insights` provides mean, median, standard deviation, P95, minimum/maximum and a linear trend direction for the labelled synthetic demonstration telemetry.
- `GET /api/analytics/export.csv` downloads a bounded demonstration telemetry CSV. The `data_mode` column labels every row as synthetic demo data.
- The dashboard Alerts workspace lets a reviewer tune three thresholds, evaluate selected-district sample telemetry and inspect resulting alerts. It does not claim to deliver live notifications.
- Before an operational customer pilot, add durable tenant-scoped rule storage, scheduled evaluation, notification delivery (email/webhook/SMS where authorized), alert acknowledgement/escalation, audit history and load tests against customer-approved telemetry.
