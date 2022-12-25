# Threat Model — YearInCommits

1. **Upstream Rate-Limit Exhaustion / Polling Storm**: Mitigated by PostgreSQL ETag (`304 Not Modified`) and `RATE_LIMIT_CACHE_FALLBACK`.
2. **Retrospective History Rewriting**: Mitigated by PL/pgSQL trigger `forbid_lessons_ledger_mutation()` (`ERRCODE 55000`).
3. **Path Traversal / Symlink Loops in C17 Scanner**: Mitigated by `lstat` regular-file/directory checks (ignoring symlinks) and hard depth cap (`depth <= 10`).
