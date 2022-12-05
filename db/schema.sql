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

CREATE TABLE IF NOT EXISTS lessons_learned_ledger (
  lesson_id TEXT PRIMARY KEY,
  seq_no BIGSERIAL UNIQUE NOT NULL,
  month_code TEXT NOT NULL CHECK (month_code ~ '^2022-(0[1-9]|1[0-2])$'),
  repo_slug TEXT NOT NULL,
  entry_kind TEXT NOT NULL CHECK (entry_kind IN ('REFLECTION', 'REVERSAL')),
  key_takeaway TEXT NOT NULL,
  habit_upgrade TEXT NOT NULL,
  reverses_lesson_id TEXT UNIQUE REFERENCES lessons_learned_ledger(lesson_id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS idempotency_ledger (
  idempotency_key TEXT PRIMARY KEY,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION forbid_lessons_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Append-only retrospective ledger violation: recorded lessons cannot be updated or deleted; post a linked REVERSAL entry instead.'
    USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_lessons_ledger ON lessons_learned_ledger;
CREATE TRIGGER trg_immutable_lessons_ledger
  BEFORE UPDATE OR DELETE ON lessons_learned_ledger
  FOR EACH ROW EXECUTE FUNCTION forbid_lessons_ledger_mutation();
