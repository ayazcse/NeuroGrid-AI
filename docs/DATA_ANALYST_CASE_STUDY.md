# NeuroGrid AI — Data Analyst Case Study

## One-line project story

A hardware-independent urban operations analytics prototype that combines a 3D digital-twin view with Python-based data profiling, descriptive statistics, anomaly detection, forecasting, scenario analysis and configurable operational thresholds.

## Business problem

An operations team may receive traffic, utility, environmental or facility measurements from different systems. Raw event streams are difficult to review quickly. Analysts need to answer:
- Which district or site has the highest pressure?
- How do average, median, variability and upper-percentile values change over time?
- Are there missing, duplicated or unusual records?
- Which variables move together in the same time window?
- Which thresholds should raise an operational review?
- How should a forecast be evaluated against a simple baseline?

NeuroGrid is a demonstrator for these analytical workflows. The public demo's built-in telemetry is synthetic and must be labelled as such.

## Analyst workflow in the product

1. **Data intake:** inspect the generated demonstration series, or upload a UTF-8 CSV for an in-memory analysis preview.
2. **Data quality:** inspect column types, missing-cell count, duplicate rows and uniqueness.
3. **Descriptive analysis:** calculate count, mean, median, sample standard deviation, minimum, quartiles, P95 and maximum.
4. **Outlier analysis:** identify IQR-based outliers per numeric column; the existing telemetry endpoint also demonstrates robust MAD scoring.
5. **Trend analysis:** estimate a row-order linear slope for uploaded data and hourly / sample-series trends for telemetry. The upload's trend is not a time-series forecast unless the file has been correctly sorted by time.
6. **Relationship analysis:** calculate Pearson correlations between numeric columns. Correlation is descriptive and does not imply causation.
7. **Predictive analysis:** show a Random Forest forecast with chronological holdout MAE, RMSE, R² and a seasonal baseline comparison. Current trained models use reproducible synthetic data; these metrics are not evidence of customer-site accuracy.
8. **Operational response:** evaluate caller-configured rules, and (when a customer database and tenant credentials are configured) persist tenant-scoped rules and alert history for newly ingested telemetry.

## Data Analyst techniques demonstrated

| Skill | Evidence in repository |
|---|---|
| Python | FastAPI analytics, NumPy and Pandas processing |
| SQL | PostgreSQL analytical query examples using CTEs, aggregates, PERCENTILE_CONT, RANK, LAG, window frames and CORR |
| Statistics | Mean, median, standard deviation, quartiles, P95, IQR outliers and Pearson correlation |
| Data quality | Missingness, duplicates, unique-value counts, bounded CSV parsing |
| Time series | Hourly aggregates, rolling average query, trend and chronological holdout |
| Machine learning | Random Forest regression evaluated against a seasonal baseline |
| BI / visualization | 3D command view, KPI cards, time-series charts, forecast evaluation and alert views |
| Data integration | REST ingestion, bounded batch ingestion, CSV upload preview and tenant-scoped APIs |

The SQL examples in backend/sql/analytics_examples.sql target PostgreSQL's telemetry_records schema. They are reproducible query examples; the public demo has no configured database, so they should not be described as SQL queries already run on production customer data.

## Suggested recruiter walkthrough (3–4 minutes)

1. Open the live dashboard and explain that the city scene is a procedural spatial context, not a surveyed live city.
2. Open **Data Analytics** and explain the difference between synthetic built-in telemetry and an uploaded dataset.
3. Upload the ready-to-use [synthetic sample CSV](https://neurogrid-ai.onrender.com/sample-urban-telemetry.csv), or a small, non-sensitive dataset with a timestamp, category / site and numeric measures. The sample intentionally contains a missing value, a duplicate row and an illustrative outlier. Explain missingness, duplicates, IQR outliers, P95 and correlation.
4. Open **AI Forecasts** and explain train/test chronology, MAE, RMSE, R² and comparison against the seasonal baseline; explicitly disclose the current synthetic training data.
5. Open **Alerts**, adjust a threshold and show the stateless rule evaluation preview.
6. Explain that customer deployments can configure their own PostgreSQL database and tenant API keys for persisted rules and alert history; no hardware purchase is required from the software developer.

## Resume-ready project bullets

Use these only while the corresponding code remains in the repository:
- Built a Python/Pandas CSV analysis workflow that profiles data quality, computes descriptive statistics, IQR outliers, row-order trends and Pearson correlation for bounded user-uploaded datasets.
- Developed FastAPI analytics and telemetry APIs, including anomaly scoring, Random Forest forecast evaluation against a seasonal baseline, and configurable threshold-rule evaluation.
- Implemented optional tenant-scoped PostgreSQL telemetry ingestion, persistent automation rules, idempotent alert history and acknowledgement APIs, with automated tests and deployment documentation.
- Built an interactive React/Three.js digital-twin dashboard with district KPIs, time-series charts, scenario analysis and responsive analytics workspaces.

Do not add invented business savings, sensor counts, prediction accuracy, customer adoption or uptime figures. Replace synthetic training signals with approved real historical data and validate the metrics before making operational claims.

## Current limits and pilot gates

- The hosted dashboard uses synthetic demonstration telemetry; no city or factory sensors are connected.
- The uploaded CSV endpoint analyzes up to 2 MB / 20,000 rows in memory and does not persist uploads.
- The hosted service has no dedicated NeuroGrid PostgreSQL database or tenant API keys configured.
- Persistent automation needs customer-provided PostgreSQL and per-tenant credentials.
- Notification delivery (email / SMS / webhooks), scheduled jobs, a customer UI for managing persistent tenant rules, RBAC, rate limiting, audit / retention workflows, customer-specific model validation and customer acceptance testing remain pilot / production gates.
- The 3D geometry is procedural with optional map context, not a high-fidelity surveyed or BIM-validated digital twin.

This is a credible portfolio prototype and a starting point for a customer-funded pilot, not a certified production system.
