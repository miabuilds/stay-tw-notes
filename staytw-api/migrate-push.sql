-- 伺服器推播(2026-11):App 交上來的 Expo push token。不綁帳號,只記平台/語言/版本。
CREATE TABLE IF NOT EXISTS push_tokens (
  token      TEXT PRIMARY KEY,
  platform   TEXT NOT NULL DEFAULT '',
  lang       TEXT NOT NULL DEFAULT '',
  version    TEXT NOT NULL DEFAULT '',
  admin      INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_tokens_lang ON push_tokens(lang);
-- 發送紀錄:後台看發過什麼,也用來擋「同一則 10 分鐘內發兩次」
CREATE TABLE IF NOT EXISTS push_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  ts      INTEGER NOT NULL,
  hash    TEXT NOT NULL,
  payload TEXT NOT NULL,
  sent    INTEGER NOT NULL DEFAULT 0,
  failed  INTEGER NOT NULL DEFAULT 0,
  removed INTEGER NOT NULL DEFAULT 0
);
