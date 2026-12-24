-- C 端月卡 / 季卡：用户有效期字段 + 购买记录表（幂等）
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pass_until" TIMESTAMPTZ;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pass_plan" VARCHAR(16);

CREATE TABLE IF NOT EXISTS "pass_purchases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "plan" VARCHAR(16) NOT NULL,
    "days" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" VARCHAR(8) NOT NULL,
    "stripe_session_id" VARCHAR(255) NOT NULL,
    "pass_until" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pass_purchases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "pass_purchases_stripe_session_id_key" ON "pass_purchases"("stripe_session_id");
CREATE INDEX IF NOT EXISTS "pass_purchases_user_id_created_at_idx" ON "pass_purchases"("user_id", "created_at" DESC);
DO $$ BEGIN
  ALTER TABLE "pass_purchases" ADD CONSTRAINT "pass_purchases_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
