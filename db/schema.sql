-- YearInCommits (Dec 2022 Capstone) — Cached GitHub Snapshots & Append-Only Reflections

CREATE TABLE IF NOT EXISTS cached_repo_snapshots (
  snapshot_key TEXT PRIMARY KEY,
  etag TEXT NOT NULL,
  rate_limit_remaining INTEGER NOT NULL,
  rate_limit_limit INTEGER NOT NULL,
  rate_limit_reset_epoch BIGINT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  snapshot_json TEXT NOT NULL
);
