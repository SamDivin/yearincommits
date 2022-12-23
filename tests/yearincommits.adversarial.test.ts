import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRetrospectiveDb } from '../src/db/database.js';
import { createYearInCommitsApp } from '../src/server/app.js';

describe('YearInCommits — C17 LOC Scanner, ETag Rate-Limit Cache, PL/pgSQL Immutability & Export', () => {
  it('scans real 2022 repositories via ISO C17 + Python, honors ETag 304, and falls back to PostgreSQL cache under low rate-limit', async () => {
    const db = await createRetrospectiveDb();
    const app = createYearInCommitsApp(db);

    const first = await request(app).get('/api/retrospective');
    expect(first.status).toBe(200);
    expect(first.body.snapshot.repositoriesShipped).toBe(12);
    expect(first.body.snapshot.totalCodeLines).toBeGreaterThan(5000);
    expect(first.body.rateLimit.source).toBe('LIVE_SCAN_CACHED');

    const etag = String(first.headers['etag'] ?? '');
    expect(etag.length).toBeGreaterThan(5);

    // Conditional If-None-Match -> HTTP 304 Not Modified
    const cached304 = await request(app)
      .get('/api/retrospective')
      .set('If-None-Match', etag);
    expect(cached304.status).toBe(304);

    // Rate-limit-aware fallback when quota remaining <= 5
    const fallback = await request(app)
