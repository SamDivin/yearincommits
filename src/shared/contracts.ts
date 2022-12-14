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
    timelineTitle: 'Monthly Engineering Progression & Verification Trend (Jan–Dec 2022)',
    lessonsTitle: 'Append-Only Engineering Lessons Learned Ledger',
    addLessonTitle: 'Record Monthly Retrospective Lesson (Idempotent)',
    exportMdBtn: 'Export Markdown Portfolio',
    exportJsonBtn: 'Export JSON Snapshot',
    postLessonBtn: 'Commit Reflection',
  },
  rw: {
    title: 'YearInCommits · Incamake ya 2022',
    subtitle: 'Isuzuma ry’Imishinga 12 ya 2022, Indimi za Porogaramu (C17) n’Amasomo Yizewe',
    reposKpi: 'Imishinga ya 2022 Yarangiye',
    commitsKpi: 'Commits za Git ku Byumweru',
    locKpi: 'Imirongo ya Code (C17)',
    testsKpi: 'Isuzuma ry’Umutekano (Tests)',
    langTitle: 'Ikoreshwa ry’Indimi za Porogaramu mu Mwaka wa 2022',
    timelineTitle: 'Iterambere ry’Ukwezi ku Kundi (Mutarama – Ukuboza 2022)',
    lessonsTitle: 'Igitabo Kidahinduka cy’Amasomo Yakuwe mu Mishinga',
    addLessonTitle: 'Andika Isomo Rishya ry’Ubwubatsi bwa Software',
    exportMdBtn: 'Kuramo Incamake (Markdown)',
    exportJsonBtn: 'Kuramo JSON',
    postLessonBtn: 'Bika Isomo',
  },
  fr: {
    title: 'YearInCommits · Bilan 2022',
    subtitle: 'Scanner Polyglotte ISO C17, Analyseur Git Python & Cache API Sensible aux Quotas',
    reposKpi: 'Dépôts 2022 Livrés',
    commitsKpi: 'Commits Hebdomadaires',
    locKpi: 'Lignes de Code Vérifiées',
    testsKpi: 'Suites de Tests Automatisées',
    langTitle: 'Distribution Polyglotte des Langages (Télémétrie C17)',
    timelineTitle: 'Progression Mensuelle & Tendance de Vérification (Jan–Déc 2022)',
    lessonsTitle: 'Journal Immuable des Leçons d’Ingénierie',
    addLessonTitle: 'Enregistrer une Leçon Rétrospective (Idempotente)',
    exportMdBtn: 'Exporter le Portfolio (.md)',
    exportJsonBtn: 'Exporter JSON',
    postLessonBtn: 'Enregistrer',
  },
};
