-- 邮箱大小写不敏感的唯一索引，作为数据库层兜底。
-- 应用层仍会统一 trim + lowercase；Prisma schema 无法表达表达式索引，
-- 因此通过补充迁移维护。
CREATE UNIQUE INDEX "User_email_lower_key" ON "User" (lower("email"));
