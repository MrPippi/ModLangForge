-- 玩家許願想要翻譯的模組；(platform, slug) 為模組在平台上的代稱（小寫），name 取自平台而不是玩家輸入
CREATE TABLE mod_requests (
  id INTEGER PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('modrinth', 'curseforge')),
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'hidden')),
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  UNIQUE (platform, slug)
);
-- 每位使用者對每個許願最多一票
CREATE TABLE mod_request_votes (
  request_id INTEGER NOT NULL REFERENCES mod_requests(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (request_id, user_id)
);
