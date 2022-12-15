import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { getRateLimitAwareSnapshot, renderPortfolioMarkdown } from '../analytics/bridge.js';
import {
  CreateLessonSchema,
  ReverseLessonSchema,
  hasDangerousKeys,
  type LessonRecord,
} from '../shared/contracts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

async function listEffectiveLessons(db: PGlite): Promise<LessonRecord[]> {
  const res = await db.query<{
    lesson_id: string;
    seq_no: string | number;
    month_code: string;
    repo_slug: string;
    entry_kind: 'REFLECTION' | 'REVERSAL';
    key_takeaway: string;
    habit_upgrade: string;
    reverses_lesson_id: string | null;
  }>(
    `SELECT lesson_id, seq_no, month_code, repo_slug, entry_kind, key_takeaway, habit_upgrade, reverses_lesson_id
       FROM lessons_learned_ledger
      ORDER BY seq_no ASC`
  );
  return res.rows.map((r) => ({
    lessonId: r.lesson_id,
    seqNo: Number(r.seq_no),
    monthCode: r.month_code,
    repoSlug: r.repo_slug,
    entryKind: r.entry_kind,
    keyTakeaway: r.key_takeaway,
    habitUpgrade: r.habit_upgrade,
    reversesLessonId: r.reverses_lesson_id,
  }));
}

export function createYearInCommitsApp(db: PGlite, reposRoot?: string): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use(express.text({ type: 'application/json', limit: '16kb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (typeof req.body === 'string' && req.body.length > 0) {
      try {
        const parsed = JSON.parse(req.body) as unknown;
        if (hasDangerousKeys(parsed)) {
          res.status(400).json({
            error: 'PROTOTYPE_POLLUTION_BLOCKED',
            message: 'Dangerous prototype keys are prohibited.',
            correlationId: crypto.randomUUID(),
          });
          return;
        }
        req.body = parsed;
      } catch {
        res.status(400).json({
          error: 'MALFORMED_JSON',
          message: 'Body must be valid JSON.',
          correlationId: crypto.randomUUID(),
        });
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'yearincommits',
      engine: 'ISO-C17-POSIX-AST-LOC + Python-3.13-Git-DAG + PostgreSQL-ETag-Cache',
    });
  });

  app.get('/api/retrospective', async (req: Request, res: Response) => {
    const simHeader = req.header('x-simulated-ratelimit-remaining');
    const simulatedRemaining =
      simHeader !== undefined && /^\d+$/.test(simHeader) ? Number(simHeader) : undefined;
    const forceRefresh = req.query.refresh === 'true';

    const { snapshot, rateLimit } = await getRateLimitAwareSnapshot(db, {
      reposRoot,
      simulatedRemaining,
      forceRefresh,
    });

    res.setHeader('ETag', snapshot.etag);
    res.setHeader('X-RateLimit-Remaining', String(rateLimit.remaining));

    if (req.header('If-None-Match') === snapshot.etag) {
      res.status(304).end();
      return;
    }

    const lessons = await listEffectiveLessons(db);
    res.json({ snapshot, rateLimit, lessons });
  });

  app.get('/api/export/summary.md', async (_req: Request, res: Response) => {
    const { snapshot } = await getRateLimitAwareSnapshot(db, { reposRoot });
    const lessons = await listEffectiveLessons(db);
    const md = renderPortfolioMarkdown(snapshot, lessons);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="2022-engineering-retrospective.md"'
    );
    res.send(md);
  });

  app.get('/api/export/summary.json', async (_req: Request, res: Response) => {
    const { snapshot, rateLimit } = await getRateLimitAwareSnapshot(db, { reposRoot });
    const lessons = await listEffectiveLessons(db);
    res.json({ exportedAt: '2022-12-31T18:00:00+02:00', snapshot, rateLimit, lessons });
  });

  async function withIdempotency(
    req: Request,
    res: Response,
    handler: () => Promise<{ status: number; body: Record<string, unknown> }>
  ): Promise<void> {
    const idemKey = req.header('Idempotency-Key')?.trim();
    if (!idemKey || idemKey.length < 6 || idemKey.length > 128) {
      res.status(400).json({
        error: 'MISSING_IDEMPOTENCY_KEY',
        message: 'Provide a valid Idempotency-Key header.',
        correlationId: crypto.randomUUID(),
      });
      return;
    }

    const scopedKey = `${req.method}:${req.path}:${idemKey}`;
    const reqHash = sha256(JSON.stringify(req.body ?? {}));

    const existing = await db.query<{
      request_hash: string;
      response_json: string;
    }>(`SELECT request_hash, response_json FROM idempotency_ledger WHERE idempotency_key = $1`, [
      scopedKey,
    ]);

    if (existing.rows[0]) {
      if (existing.rows[0].request_hash !== reqHash) {
        res.status(422).json({
          error: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
          message: 'Idempotency-Key reused with different payload.',
          correlationId: crypto.randomUUID(),
        });
        return;
      }
      const cached = JSON.parse(existing.rows[0].response_json) as Record<string, unknown>;
      res.status(200).json({ ...cached, replayed: true });
      return;
    }

    const outcome = await handler();
    if (outcome.status >= 200 && outcome.status < 300) {
      await db.query(
        `INSERT INTO idempotency_ledger (idempotency_key, request_hash, status_code, response_json)
         VALUES ($1, $2, $3, $4)`,
        [scopedKey, reqHash, outcome.status, JSON.stringify(outcome.body)]
      );
    }
    res.status(outcome.status).json(outcome.body);
  }

  app.post('/api/lessons', async (req: Request, res: Response) => {
    const parsed = CreateLessonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_FAILED',
        message: 'Invalid retrospective reflection.',
        correlationId: crypto.randomUUID(),
      });
      return;
    }

    await withIdempotency(req, res, async () => {
      const lessonId = `les-${crypto.randomUUID().slice(0, 8)}`;
      await db.query(
        `INSERT INTO lessons_learned_ledger
           (lesson_id, month_code, repo_slug, entry_kind, key_takeaway, habit_upgrade, reverses_lesson_id)
         VALUES ($1, $2, $3, 'REFLECTION', $4, $5, NULL)`,
        [
          lessonId,
          parsed.data.monthCode,
          parsed.data.repoSlug,
          parsed.data.keyTakeaway,
          parsed.data.habitUpgrade,
        ]
      );
      const lessons = await listEffectiveLessons(db);
      return { status: 201, body: { lessonId, lessons } };
    });
  });

  app.post('/api/lessons/:lessonId/reverse', async (req: Request, res: Response) => {
    const targetId = String(req.params.lessonId ?? '');
    const parsed = ReverseLessonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_FAILED', message: 'Invalid reversal reason.' });
      return;
    }

    await withIdempotency(req, res, async () => {
      const origRes = await db.query<{
        month_code: string;
        repo_slug: string;
        entry_kind: string;
      }>(`SELECT month_code, repo_slug, entry_kind FROM lessons_learned_ledger WHERE lesson_id = $1`, [
        targetId,
      ]);
      const orig = origRes.rows[0];
      if (!orig || orig.entry_kind !== 'REFLECTION') {
        return { status: 400, body: { error: 'INVALID_TARGET' } };
      }

      const revId = `rev-${crypto.randomUUID().slice(0, 8)}`;
      await db.query(
        `INSERT INTO lessons_learned_ledger
           (lesson_id, month_code, repo_slug, entry_kind, key_takeaway, habit_upgrade, reverses_lesson_id)
         VALUES ($1, $2, $3, 'REVERSAL', $4, 'Superseded', $5)`,
        [revId, orig.month_code, orig.repo_slug, parsed.data.reason, targetId]
      );
      const lessons = await listEffectiveLessons(db);
      return { status: 201, body: { reversalId: revId, lessons } };
    });
  });

  app.use(express.static(PUBLIC_DIR));

  app.use((err: { type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({
        error: 'PAYLOAD_TOO_LARGE',
        message: 'Payload exceeds 16KB limit.',
        correlationId: crypto.randomUUID(),
      });
      return;
    }
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Unexpected server error.',
      correlationId: crypto.randomUUID(),
    });
  });

  return app;
}
