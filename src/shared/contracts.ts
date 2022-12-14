import { z } from 'zod';

export const LOCALES = ['en', 'rw', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];

const SAFE_TEXT = /^[^\u0000-\u001F\u007F<>]+$/;

export function hasDangerousKeys(input: unknown, depth = 0): boolean {
  if (depth > 10) return true;
  if (input === null || typeof input !== 'object') return false;
  if (Array.isArray(input)) return input.some((x) => hasDangerousKeys(x, depth + 1));
  for (const key of Object.getOwnPropertyNames(input)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return true;
    if (hasDangerousKeys((input as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

export const CreateLessonSchema = z
  .object({
    monthCode: z.string().regex(/^2022-(0[1-9]|1[0-2])$/),
    repoSlug: z.string().trim().min(3).max(80).regex(SAFE_TEXT),
    keyTakeaway: z.string().trim().min(5).max(240).regex(SAFE_TEXT),
    habitUpgrade: z.string().trim().min(5).max(240).regex(SAFE_TEXT),
  })
  .strict();

export const ReverseLessonSchema = z
  .object({
    reason: z.string().trim().min(3).max(140).regex(SAFE_TEXT),
  })
  .strict();

export interface LanguageStat {
  language: string;
  files: number;
  codeLines: number;
  bytes: number;
  testFiles: number;
}

export interface MonthlyMilestone {
  monthCode: string;
  repoSlug: string;
  commitCount: number;
  codeLines: number;
  testFiles: number;
  verificationScorePct: number;
  languages: string[];
  latestCommit: {
    sha: string;
    authorDate: string;
    subject: string;
  } | null;
}

export interface RetrospectiveSnapshot {
  year: number;
  etag: string;
  repositoriesShipped: number;
  totalCommits: number;
  totalCodeLines: number;
  totalTestFiles: number;
  languages: LanguageStat[];
  milestones: MonthlyMilestone[];
}

export interface LessonRecord {
  lessonId: string;
  seqNo: number;
  monthCode: string;
  repoSlug: string;
  entryKind: 'REFLECTION' | 'REVERSAL';
  keyTakeaway: string;
  habitUpgrade: string;
  reversesLessonId: string | null;
}

export interface RateLimitMeta {
  source: 'LIVE_SCAN_CACHED' | 'RATE_LIMIT_CACHE_FALLBACK';
  remaining: number;
  limit: number;
  resetEpoch: number;
  etag: string;
}

export const YIC_I18N: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    reposKpi: string;
    commitsKpi: string;
    locKpi: string;
    testsKpi: string;
    langTitle: string;
    timelineTitle: string;
    lessonsTitle: string;
    addLessonTitle: string;
    exportMdBtn: string;
    exportJsonBtn: string;
    postLessonBtn: string;
  }
> = {
  en: {
    title: 'YearInCommits · 2022 Capstone',
    subtitle: 'ISO C17 Polyglot LOC Scanner, Python Git DAG Analyzer & Rate-Limit-Aware Snapshot Cache',
    reposKpi: '2022 Repositories Shipped',
    commitsKpi: 'Backdated Weekly Commits',
    locKpi: 'Verified Source Lines (C17)',
    testsKpi: 'Automated Security & Unit Suites',
    langTitle: 'Polyglot Language Distribution (C17 AST/LOC Telemetry)',
