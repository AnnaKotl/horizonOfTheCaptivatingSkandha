WITH periods(n) AS (VALUES (7), (30)),
bounds AS (
  SELECT n, date(?1, '-' || (2*n) || ' days') AS start_day,
         date(?1, '-' || n || ' days') AS split_day, ?1 AS end_day
  FROM periods
),
dictionary AS (
  SELECT value->>'name' AS name, value->>'locale' AS locale, value->>'dimension' AS dimension
  FROM json_each(?2)
),
observed AS (
  SELECT n, start_day, split_day, end_day, m.name, m.locale, m.dimension,
         SUM(total) FILTER (WHERE day < split_day) AS previous,
         SUM(total) FILTER (WHERE day >= split_day) AS current,
         COUNT(*) FILTER (WHERE day < split_day) AS previous_days,
         COUNT(*) FILTER (WHERE day >= split_day) AS current_days
  FROM bounds JOIN daily_metrics m ON day >= start_day AND day < end_day
  WHERE name NOT IN ('actions','batches')
  GROUP BY n, m.name, m.locale, m.dimension
)
SELECT n, start_day, split_day, end_day, name, locale, dimension,
       previous, current, current - previous AS delta,
       ROUND(100.0 * (current - previous) / NULLIF(previous, 0), 2) AS change_pct,
       COALESCE(previous_days,0) AS previous_days, COALESCE(current_days,0) AS current_days,
       'unknown' AS coverage
FROM bounds CROSS JOIN dictionary
LEFT JOIN observed USING(n,start_day,split_day,end_day,name,locale,dimension)
ORDER BY n, name, locale, dimension;
