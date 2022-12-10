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
