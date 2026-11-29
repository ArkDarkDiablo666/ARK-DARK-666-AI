-- Tệp đính kèm của skill (scripts, tài liệu tham khảo...): không giới hạn số tệp, không giới hạn dung lượng tệp.
-- Mỗi tệp được tách thành nhiều đoạn (idx) để vượt trần ~2 MB mỗi dòng của D1.
-- CHẠY MỘT LẦN: wrangler d1 execute <TEN_DB> --remote --file=migrations/0004_skill_files.sql
CREATE TABLE IF NOT EXISTS skill_files (
  skill_id TEXT    NOT NULL,
  path     TEXT    NOT NULL,                 -- đường dẫn tính từ thư mục skill, ví dụ scripts/run.py
  idx      INTEGER NOT NULL DEFAULT 0,       -- số thứ tự đoạn
  content  TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (skill_id, path, idx)
);
