-- Đội agent: cách agent điều phối chạy các agent con ở mọi tác vụ.
-- CHẠY MỘT LẦN (sau 0002): wrangler d1 execute <TEN_DB> --remote --file=migrations/0003_team_mode.sql
ALTER TABLE agents ADD COLUMN team_mode TEXT NOT NULL DEFAULT 'parallel';   -- parallel (song song) | sequential (nối tiếp, việc sau thấy kết quả việc trước)
