import { createRetrospectiveDb } from '../db/database.js';
import { createYearInCommitsApp } from './app.js';

const PORT = Number(process.env.PORT ?? 4012);

async function main(): Promise<void> {
  const db = await createRetrospectiveDb();
