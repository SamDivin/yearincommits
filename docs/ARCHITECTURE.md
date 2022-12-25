# Architecture Decision Records — YearInCommits

## ADR-001: ISO C17 POSIX Directory Walker + Python Git Commit DAG Aggregator
- **Decision**: Separate physical source-tree LOC/language classification (`repo_scanner.c` compiled with `-O3 -std=c17`) from Git commit history parsing (`git_retrospective.py`), caching the canonical JSON snapshot and weak `ETag` in PostgreSQL.

## ADR-002: Rate-Limit Safety Floor (`<= 5` Remaining)
- **Decision**: Short-circuit live ingestion and serve `cached_repo_snapshots` whenever remaining API quota is at or below `5` requests, preventing `403/429` outages.
