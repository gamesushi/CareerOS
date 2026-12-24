-- 用户漏斗：注册 → 验证邮箱 → 上传简历 → 入库 → 生成简历 → 建监测 → 建申请
-- 用法（生产，只读）：
--   docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production \
--     exec -T postgres psql -U <用户> -d <库> < docs/product-2026-12/funnel.sql
-- 只统计普通用户（排除管理员、招聘方、已注销账号）。改 :since 可看某段时间注册的用户。

SET search_path = careeros;

WITH base AS (
  SELECT id, email_verified
  FROM users
  WHERE deleted_at IS NULL
    AND role = 'user'
    AND created_at >= now() - interval '180 days'
),
steps AS (
  SELECT
    (SELECT count(*) FROM base) AS registered,
    (SELECT count(*) FROM base WHERE email_verified IS NOT NULL) AS verified,
    (SELECT count(DISTINCT r.user_id) FROM resume_imports r JOIN base b ON b.id = r.user_id) AS uploaded,
    (SELECT count(DISTINCT r.user_id) FROM resume_imports r JOIN base b ON b.id = r.user_id WHERE r.status = 'applied') AS applied_import,
    (SELECT count(DISTINCT r.user_id) FROM resumes r JOIN base b ON b.id = r.user_id
       WHERE r.deleted_at IS NULL AND r.resume_json::text <> '{}') AS generated_resume,
    (SELECT count(DISTINCT w.user_id) FROM job_watches w JOIN base b ON b.id = w.user_id
       WHERE cardinality(w.sources) > 0) AS created_watch,
    (SELECT count(DISTINCT a.user_id) FROM applications a JOIN base b ON b.id = a.user_id) AS created_application
)
SELECT step, users,
       round(100.0 * users / NULLIF(first_value(users) OVER (ORDER BY ord), 0), 1) AS pct_of_registered,
       round(100.0 * users / NULLIF(lag(users) OVER (ORDER BY ord), 0), 1) AS pct_of_prev
FROM steps,
LATERAL (VALUES
  (1, '1 注册', registered),
  (2, '2 验证邮箱', verified),
  (3, '3 上传简历', uploaded),
  (4, '4 复核入库', applied_import),
  (5, '5 生成简历', generated_resume),
  (6, '6 建监测', created_watch),
  (7, '7 建申请', created_application)
) AS v(ord, step, users)
ORDER BY ord;

-- 卡点细分：导入停在哪个状态
SELECT status, count(*) FROM resume_imports GROUP BY status ORDER BY 2 DESC;

-- AI 任务失败率（近 30 天），按类型
SELECT kind, count(*) AS total,
       count(*) FILTER (WHERE status = 'failed') AS failed,
       round(100.0 * count(*) FILTER (WHERE status = 'failed') / NULLIF(count(*), 0), 1) AS fail_pct
FROM ai_runs
WHERE created_at >= now() - interval '30 days'
GROUP BY kind ORDER BY total DESC;
