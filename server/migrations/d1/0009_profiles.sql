ALTER TABLE local_users ADD COLUMN handle TEXT;
ALTER TABLE local_users ADD COLUMN last_seen_at TEXT;
ALTER TABLE local_users ADD COLUMN banner_variant TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_local_users_handle ON local_users(handle);

CREATE TABLE IF NOT EXISTS user_follows (
  follower_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(follower_id, followee_id),
  CHECK(follower_id <> followee_id)
);
