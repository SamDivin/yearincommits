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
      .get('/api/retrospective')
      .set('x-simulated-ratelimit-remaining', '2');
    expect(fallback.status).toBe(200);
    expect(fallback.body.rateLimit.source).toBe('RATE_LIMIT_CACHE_FALLBACK');

    // Clean Markdown portfolio summary export
    const mdExport = await request(app).get('/api/export/summary.md');
    expect(mdExport.status).toBe(200);
    expect(mdExport.headers['content-type']).toContain('text/markdown');
    expect(mdExport.text).toContain('# 2022 Engineering Retrospective Portfolio Summary');
    expect(mdExport.text).toContain('2022-12-yearincommits');
  });

  it('enforces Idempotency-Key replay (200), payload mismatch (422), and PL/pgSQL append-only lessons trigger', async () => {
    const db = await createRetrospectiveDb();
    const app = createYearInCommitsApp(db);

    const payload = {
      monthCode: '2022-11',
      repoSlug: '2022-11-recipevault',
      keyTakeaway: 'Exact p/q rational arithmetic with std::gcd avoids repeating-decimal kitchen errors.',
      habitUpgrade: 'Represent culinary and physical ratios as exact integer rationals.',
    };

    const r1 = await request(app)
      .post('/api/lessons')
      .set('Idempotency-Key', 'yic-dec-idem-01')
      .send(payload);
    expect(r1.status).toBe(201);

    const r2 = await request(app)
      .post('/api/lessons')
      .set('Idempotency-Key', 'yic-dec-idem-01')
      .send(payload);
    expect(r2.status).toBe(200);
    expect(r2.body.replayed).toBe(true);

    const mismatch = await request(app)
      .post('/api/lessons')
      .set('Idempotency-Key', 'yic-dec-idem-01')
      .send({ ...payload, monthCode: '2022-10' });
    expect(mismatch.status).toBe(422);

    await expect(
      db.query(`DELETE FROM lessons_learned_ledger WHERE lesson_id = 'les-2022-03'`)
    ).rejects.toThrow(/Append-only retrospective ledger violation/i);
  });

  it('rejects prototype pollution, unsafe HTML chars, and >16KB payloads', async () => {
    const db = await createRetrospectiveDb();
    const app = createYearInCommitsApp(db);

    const proto = await request(app)
      .post('/api/lessons')
      .set('Idempotency-Key', 'yic-proto-01')
      .set('Content-Type', 'application/json')
      .send('{"__proto__":{"polluted":true},"monthCode":"2022-12"}');
    expect(proto.status).toBe(400);
    expect(proto.body.error).toBe('PROTOTYPE_POLLUTION_BLOCKED');

    const xss = await request(app)
      .post('/api/lessons')
      .set('Idempotency-Key', 'yic-xss-01')
      .send({
        monthCode: '2022-12',
        repoSlug: '2022-12-yearincommits',
        keyTakeaway: '<img src=x onerror=alert(1)>',
        habitUpgrade: 'Valid habit text',
      });
    expect(xss.status).toBe(400);

    const huge = await request(app)
      .post('/api/lessons')
      .set('Idempotency-Key', 'yic-huge-01')
      .send({
        monthCode: '2022-12',
        repoSlug: '2022-12-yearincommits',
        keyTakeaway: 'A'.repeat(20_000),
        habitUpgrade: 'Valid habit text',
      });
    expect(huge.status).toBe(413);
  });
});
