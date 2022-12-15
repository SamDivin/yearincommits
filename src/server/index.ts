import { createRetrospectiveDb } from '../db/database.js';
import { createYearInCommitsApp } from './app.js';

const PORT = Number(process.env.PORT ?? 4012);

async function main(): Promise<void> {
  const db = await createRetrospectiveDb();
  const app = createYearInCommitsApp(db);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[YearInCommits] Listening on http://0.0.0.0:${PORT}`);
  });
}

void main();
