import React, { useEffect, useState } from 'react';
import {
  LOCALES,
  YIC_I18N,
  type LessonRecord,
  type Locale,
  type RateLimitMeta,
  type RetrospectiveSnapshot,
} from '../shared/contracts.js';

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#2563eb',
  ISO_C17: '#059669',
  ISO_CPP20: '#7c3aed',
  Java_11: '#d97706',
  Python_3: '#eab308',
  PostgreSQL_SQL: '#0891b2',
  CSS_HTML: '#64748b',
};

export function App(): React.ReactElement {
  const [locale, setLocale] = useState<Locale>('en');
  const [snapshot, setSnapshot] = useState<RetrospectiveSnapshot | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitMeta | null>(null);
  const [lessons, setLessons] = useState<LessonRecord[]>([]);

  const [monthCode, setMonthCode] = useState<string>('2022-11');
  const [repoSlug, setRepoSlug] = useState<string>('2022-11-recipevault');
  const [takeaway, setTakeaway] = useState<string>('');
  const [habit, setHabit] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  const t = YIC_I18N[locale];

  useEffect(() => {
    void loadDashboard();
  }, []);

  async function loadDashboard(lowQuotaSim = false): Promise<void> {
    const headers: Record<string, string> = {};
    if (lowQuotaSim) headers['x-simulated-ratelimit-remaining'] = '2';

    const res = await fetch('./api/retrospective', { headers });
    if (!res.ok) return;
    const data = (await res.json()) as {
      snapshot: RetrospectiveSnapshot;
      rateLimit: RateLimitMeta;
      lessons: LessonRecord[];
    };
    setSnapshot(data.snapshot);
    setRateLimit(data.rateLimit);
    setLessons(data.lessons);
  }

  async function handlePostLesson(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!takeaway.trim() || !habit.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('./api/lessons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `yic-idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        },
        body: JSON.stringify({
          monthCode,
          repoSlug,
          keyTakeaway: takeaway.trim(),
          habitUpgrade: habit.trim(),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { lessons: LessonRecord[] };
        setLessons(data.lessons);
        setTakeaway('');
