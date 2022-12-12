import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import type {
  LessonRecord,
  RateLimitMeta,
  RetrospectiveSnapshot,
} from '../shared/contracts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_REPOS_ROOT = path.resolve(REPO_ROOT, '..');
const SCANNER_BIN = path.join(REPO_ROOT, 'native_bin/repo_scanner');
const PY_ANALYZER = path.join(REPO_ROOT, 'src/analytics/git_retrospective.py');

const RATE_LIMIT_SAFETY_FLOOR = 5;

function ensureScannerCompiled(): void {
  if (!fs.existsSync(SCANNER_BIN)) {
    execFileSync('make', ['-C', path.join(REPO_ROOT, 'native'), 'all'], { stdio: 'pipe' });
  }
}

export async function getRateLimitAwareSnapshot(
  db: PGlite,
  options: {
    reposRoot?: string;
    simulatedRemaining?: number;
    forceRefresh?: boolean;
  } = {}
): Promise<{ snapshot: RetrospectiveSnapshot; rateLimit: RateLimitMeta }> {
  const reposRoot = options.reposRoot ?? DEFAULT_REPOS_ROOT;
  const remaining = options.simulatedRemaining ?? 48;
  const limit = 60;
  const resetEpoch = Math.floor(Date.now() / 1000) + 3600;

  const cachedRes = await db.query<{
    etag: string;
    rate_limit_remaining: number;
    rate_limit_limit: number;
    rate_limit_reset_epoch: string | number;
    snapshot_json: string;
  }>(
    `SELECT etag, rate_limit_remaining, rate_limit_limit, rate_limit_reset_epoch, snapshot_json
       FROM cached_repo_snapshots
      WHERE snapshot_key = 'year-2022'`
  );

  // If GitHub API rate-limit budget is near exhaustion (<= 5), serve cached snapshot without upstream scan
  if (cachedRes.rows[0] && (remaining <= RATE_LIMIT_SAFETY_FLOOR || !options.forceRefresh)) {
    if (remaining <= RATE_LIMIT_SAFETY_FLOOR) {
      const row = cachedRes.rows[0];
      return {
        snapshot: JSON.parse(row.snapshot_json) as RetrospectiveSnapshot,
        rateLimit: {
          source: 'RATE_LIMIT_CACHE_FALLBACK',
          remaining,
          limit,
          resetEpoch,
          etag: row.etag,
        },
      };
    }
  }

  ensureScannerCompiled();
  const stdout = execFileSync('python3', [PY_ANALYZER], {
    input: JSON.stringify({ reposRoot, scannerBin: SCANNER_BIN }),
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  const snapshot = JSON.parse(stdout) as RetrospectiveSnapshot;

  await db.query(
    `INSERT INTO cached_repo_snapshots
       (snapshot_key, etag, rate_limit_remaining, rate_limit_limit, rate_limit_reset_epoch, snapshot_json)
     VALUES ('year-2022', $1, $2, $3, $4, $5)
     ON CONFLICT (snapshot_key) DO UPDATE
       SET etag = EXCLUDED.etag,
           rate_limit_remaining = EXCLUDED.rate_limit_remaining,
           rate_limit_reset_epoch = EXCLUDED.rate_limit_reset_epoch,
           snapshot_json = EXCLUDED.snapshot_json,
           fetched_at = NOW()`,
    [snapshot.etag, remaining, limit, resetEpoch, JSON.stringify(snapshot)]
  );

  return {
    snapshot,
    rateLimit: {
      source: 'LIVE_SCAN_CACHED',
      remaining,
      limit,
      resetEpoch,
      etag: snapshot.etag,
    },
  };
}

export function renderPortfolioMarkdown(
  snapshot: RetrospectiveSnapshot,
  lessons: LessonRecord[]
): string {
  const lines: string[] = [];
  lines.push(`# 2022 Engineering Retrospective Portfolio Summary`);
  lines.push('');
  lines.push(`- **Repositories Shipped**: ${snapshot.repositoriesShipped} / 12`);
  lines.push(`- **Total Verified Commits**: ${snapshot.totalCommits}`);
  lines.push(`- **Total Non-Blank Source Lines (ISO C17 Scan)**: ${snapshot.totalCodeLines.toLocaleString('en-US')}`);
  lines.push(`- **Automated Security & Unit Test Suites**: ${snapshot.totalTestFiles}`);
  lines.push(`- **Snapshot ETag**: \`${snapshot.etag}\``);
  lines.push('');
  lines.push(`## Polyglot Language Distribution`);
  lines.push(`| Language | Source Files | Non-Blank LOC | Test Files |`);
  lines.push(`|---|---:|---:|---:|`);
  for (const lang of snapshot.languages) {
    lines.push(`| ${lang.language} | ${lang.files} | ${lang.codeLines} | ${lang.testFiles} |`);
  }
  lines.push('');
  lines.push(`## Monthly Repository Milestones`);
  lines.push(`| Month | Repository | Commits | LOC | Verification Score | Active Languages |`);
  lines.push(`|---|---|---:|---:|---:|---|`);
  for (const m of snapshot.milestones) {
    lines.push(
      `| ${m.monthCode} | \`${m.repoSlug}\` | ${m.commitCount} | ${m.codeLines} | ${m.verificationScorePct}% | ${m.languages.join(', ')} |`
    );
  }
  lines.push('');
  lines.push(`## Key Engineering Lessons Learned`);
  for (const l of lessons.filter((x) => x.entryKind === 'REFLECTION')) {
    lines.push(`- **${l.monthCode} (\`${l.repoSlug}\`)**: ${l.keyTakeaway} → *Habit*: ${l.habitUpgrade}`);
  }
  return `${lines.join('\n')}\n`;
}
