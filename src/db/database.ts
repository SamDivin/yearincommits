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
