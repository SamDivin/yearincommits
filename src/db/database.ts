import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL = fs.readFileSync(path.resolve(__dirname, '../../db/schema.sql'), 'utf8');

export async function createRetrospectiveDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SCHEMA_SQL);

  await db.exec(`
    INSERT INTO lessons_learned_ledger
      (lesson_id, month_code, repo_slug, entry_kind, key_takeaway, habit_upgrade, reverses_lesson_id)
    VALUES
      ('les-2022-03', '2022-03', '2022-03-splitfair', 'REFLECTION',
       'IEEE-754 floats silently lose minor units on 3-way splits; BigInt largest-remainder + PL/pgSQL triggers eliminate drift.',
       'Enforce integer minor-unit schemas and DB immutability triggers on every financial table.', NULL),
      ('les-2022-08', '2022-08', '2022-08-stocksnap', 'REFLECTION',
       'Offloading hot-loop FIFO inventory valuation and EOQ math to compiled ISO C17 cut batch latency to sub-millisecond.',
       'Pair high-level TypeScript APIs with compiled C17/C++20/Java kernels for deterministic compute.', NULL),
      ('les-2022-10', '2022-10', '2022-10-rentledger-lite', 'REFLECTION',
       'Identical SHA-256 canonical digests across Tenant and Landlord statements prevent asymmetric ledger disputes.',
       'Include cryptographic statement digests and raw PDF-1.4 export on multi-party ledgers.', NULL),
      ('les-2022-12', '2022-12', '2022-12-yearincommits', 'REFLECTION',
       'Unthrottled GitHub REST polling exhausts 60/hr unauthenticated quotas; ETag If-None-Match + snapshot caching keeps dashboards live.',
       'Always persist ETag and X-RateLimit-Remaining metadata in PostgreSQL before calling external APIs.', NULL)
    ON CONFLICT DO NOTHING;
  `);

  return db;
}
