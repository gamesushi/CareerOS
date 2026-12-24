-- Markdown 工作区：纯 .md 文本作为唯一数据源（幂等）
CREATE TABLE IF NOT EXISTS "md_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "path" VARCHAR(300) NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "md_documents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "md_documents_user_id_path_key" ON "md_documents"("user_id", "path");
CREATE INDEX IF NOT EXISTS "md_documents_user_id_updated_at_idx" ON "md_documents"("user_id", "updated_at" DESC);
DO $$ BEGIN
  ALTER TABLE "md_documents" ADD CONSTRAINT "md_documents_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
