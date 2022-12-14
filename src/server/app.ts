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
