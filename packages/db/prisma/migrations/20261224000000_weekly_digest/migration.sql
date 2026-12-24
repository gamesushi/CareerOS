-- 新增：用户是否接收每周岗位提醒邮件（默认开启，设置页可关闭）
-- 幂等：若列已存在则跳过
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "weekly_digest" BOOLEAN NOT NULL DEFAULT true;
