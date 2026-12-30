-- NeuroGrid AI | PostgreSQL analyst query examples
-- Named placeholders use SQLAlchemy text() bind syntax.
-- Scope every customer query to the authenticated tenant_id.

-- 1) Hourly KPIs with median, P95 and spread.
SELECT
    date_trunc('hour', observed_at) AS hour_bucket,
    district_id,
    metric,
    COUNT(*) AS observations,
    ROUND(AVG(value)::numeric, 2) AS mean_value,
    ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY value)::numeric, 2) AS median_value,
    ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY value)::numeric, 2) AS p95_value,
    ROUND(STDDEV_SAMP(value)::numeric, 2) AS standard_deviation
FROM telemetry_records
WHERE tenant_id = :tenant_id
  AND observed_at >= :start_at
  AND observed_at < :end_at
  AND metric = :metric
GROUP BY 1, 2, 3
ORDER BY 1, 2;

-- 2) Seven-day rolling mean from hourly buckets.
WITH hourly AS (
    SELECT
        date_trunc('hour', observed_at) AS hour_bucket,
        tenant_id,
        district_id,
        metric,
        AVG(value) AS hourly_mean
    FROM telemetry_records
    WHERE tenant_id = :tenant_id
      AND observed_at >= :start_at::timestamptz - INTERVAL '7 days'
      AND observed_at < :end_at
      AND metric = :metric
    GROUP BY 1, 2, 3, 4
)
SELECT
    hour_bucket,
    district_id,
    metric,
    ROUND(hourly_mean::numeric, 2) AS hourly_mean,
    ROUND(AVG(hourly_mean) OVER (
        PARTITION BY tenant_id, district_id, metric
        ORDER BY hour_bucket
        RANGE BETWEEN INTERVAL '167 hours' PRECEDING AND CURRENT ROW
    )::numeric, 2) AS rolling_7d_hourly_mean
FROM hourly
WHERE hour_bucket >= :start_at
ORDER BY district_id, hour_bucket;

-- 3) Rank districts by the 95th-percentile pressure for a metric.
WITH district_kpis AS (
    SELECT
        tenant_id,
        district_id,
        metric,
        COUNT(*) AS sample_count,
        PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY value) AS p95_value,
        AVG(value) AS mean_value
    FROM telemetry_records
    WHERE tenant_id = :tenant_id
      AND observed_at >= :start_at
      AND observed_at < :end_at
      AND metric = :metric
    GROUP BY tenant_id, district_id, metric
)
SELECT
    district_id,
    sample_count,
    ROUND(mean_value::numeric, 2) AS mean_value,
    ROUND(p95_value::numeric, 2) AS p95_value,
    RANK() OVER (PARTITION BY metric ORDER BY p95_value DESC) AS pressure_rank
FROM district_kpis
ORDER BY pressure_rank, district_id;

-- 4) Hour-over-hour change using LAG.
WITH hourly AS (
    SELECT
        tenant_id,
        district_id,
        metric,
        date_trunc('hour', observed_at) AS hour_bucket,
        AVG(value) AS hourly_mean
    FROM telemetry_records
    WHERE tenant_id = :tenant_id
      AND observed_at >= :start_at::timestamptz - INTERVAL '1 hour'
      AND observed_at < :end_at
      AND metric = :metric
    GROUP BY 1, 2, 3, 4
),
with_previous AS (
    SELECT
        *,
        LAG(hourly_mean) OVER (
            PARTITION BY tenant_id, district_id, metric
            ORDER BY hour_bucket
        ) AS previous_hour_mean
    FROM hourly
)
SELECT
    district_id,
    hour_bucket,
    ROUND(hourly_mean::numeric, 2) AS hourly_mean,
    ROUND(previous_hour_mean::numeric, 2) AS previous_hour_mean,
    ROUND(
        ((hourly_mean - previous_hour_mean) / NULLIF(ABS(previous_hour_mean), 0) * 100)::numeric,
        2
    ) AS change_pct
FROM with_previous
WHERE hour_bucket >= :start_at
ORDER BY district_id, hour_bucket;

-- 5) Cross-metric correlation by district and hour.
-- Correlation is descriptive and does not establish causation.
WITH hourly_wide AS (
    SELECT
        tenant_id,
        district_id,
        date_trunc('hour', observed_at) AS hour_bucket,
        AVG(value) FILTER (WHERE metric = 'traffic_index') AS traffic_index,
        AVG(value) FILTER (WHERE metric = 'energy_index') AS energy_index,
        AVG(value) FILTER (WHERE metric = 'pollution_index') AS pollution_index
    FROM telemetry_records
    WHERE tenant_id = :tenant_id
      AND observed_at >= :start_at
      AND observed_at < :end_at
      AND metric IN ('traffic_index', 'energy_index', 'pollution_index')
    GROUP BY 1, 2, 3
)
SELECT
    district_id,
    COUNT(*) AS paired_hour_buckets,
    ROUND(CORR(traffic_index, energy_index)::numeric, 4) AS traffic_energy_corr,
    ROUND(CORR(traffic_index, pollution_index)::numeric, 4) AS traffic_pollution_corr
FROM hourly_wide
GROUP BY district_id
HAVING COUNT(*) >= 3
ORDER BY district_id;
