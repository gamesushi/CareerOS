-- 岗位来源健康表（幂等）
CREATE TABLE IF NOT EXISTS "source_health" (
    "source_id" VARCHAR(64) NOT NULL,
    "last_ok_at" TIMESTAMPTZ,
    "last_fail_at" TIMESTAMPTZ,
    "last_error" VARCHAR(500),
    "last_count" INTEGER,
    "baseline_count" INTEGER NOT NULL DEFAULT 0,
    "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
    "last_probe_at" TIMESTAMPTZ,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "source_health_pkey" PRIMARY KEY ("source_id")
);
