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
        setHabit('');
      }
    } finally {
      setBusy(false);
    }
  }

  const reversedIds = new Set(
    lessons.filter((l) => l.reversesLessonId !== null).map((l) => l.reversesLessonId as string)
  );
  const activeLessons = lessons.filter(
    (l) => l.entryKind === 'REFLECTION' && !reversedIds.has(l.lessonId)
  );

  return (
    <div>
      <header className="yic-topbar">
        <div className="yic-topbar-inner">
          <div className="yic-brand">
            <div className="yic-mark">22</div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.04rem' }}>{t.title}</div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{t.subtitle}</div>
            </div>
          </div>

          <div className="yic-seg" role="group" aria-label="Language">
            {LOCALES.map((loc) => (
              <button
                key={loc}
                type="button"
                className={locale === loc ? 'active' : ''}
                onClick={() => setLocale(loc)}
              >
                {loc.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="yic-container">
        {rateLimit && snapshot && (
          <section className="yic-rate-bar">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <span className="yic-pill">
                ● {rateLimit.source} · Quota {rateLimit.remaining}/{rateLimit.limit}
              </span>
              <code className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                ETag: {rateLimit.etag}
              </code>
              <button
                type="button"
                className="yic-btn-outline"
                onClick={() => void loadDashboard(true)}
              >
                Test Low-Quota Cache Fallback
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <a className="yic-btn-outline" href="./api/export/summary.md">
                ⬇ {t.exportMdBtn}
              </a>
              <a className="yic-btn-outline" href="./api/export/summary.json" target="_blank" rel="noreferrer">
                {t.exportJsonBtn}
              </a>
            </div>
          </section>
        )}

        {snapshot && (
          <>
            <section className="yic-kpis">
              <article className="yic-kpi">
                <div className="yic-kpi-lbl">{t.reposKpi}</div>
                <div className="yic-kpi-val">{snapshot.repositoriesShipped} / 12</div>
              </article>
              <article className="yic-kpi">
                <div className="yic-kpi-lbl">{t.commitsKpi}</div>
                <div className="yic-kpi-val">{snapshot.totalCommits}</div>
              </article>
              <article className="yic-kpi">
                <div className="yic-kpi-lbl">{t.locKpi}</div>
                <div className="yic-kpi-val">{snapshot.totalCodeLines.toLocaleString()}</div>
              </article>
              <article className="yic-kpi">
                <div className="yic-kpi-lbl">{t.testsKpi}</div>
                <div className="yic-kpi-val">{snapshot.totalTestFiles}</div>
              </article>
            </section>

            <section className="yic-card">
              <h2>{t.langTitle}</h2>
              <div className="yic-lang-bar" role="img" aria-label="Language distribution">
                {snapshot.languages.map((l) => {
                  const pct = Math.max(2, (l.codeLines / Math.max(1, snapshot.totalCodeLines)) * 100);
                  return (
                    <div
                      key={l.language}
                      style={{
                        width: `${pct}%`,
                        background: LANG_COLORS[l.language] ?? '#475569',
                      }}
                      title={`${l.language}: ${l.codeLines} LOC`}
                    />
                  );
                })}
              </div>
              <div className="yic-lang-grid">
                {snapshot.languages.map((l) => (
                  <div key={l.language} className="yic-lang-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{l.language}</strong>
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '999px',
                          background: LANG_COLORS[l.language] ?? '#475569',
                        }}
                      />
                    </div>
                    <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                      {l.codeLines.toLocaleString()} LOC · {l.files} files · {l.testFiles} tests
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="yic-card">
              <h2>{t.timelineTitle}</h2>
              <div className="yic-month-grid">
                {snapshot.milestones.map((m) => (
                  <article key={m.repoSlug} className="yic-month-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong className="mono">{m.monthCode}</strong>
                      <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--emerald)', fontWeight: 800 }}>
                        {m.verificationScorePct}% verified
                      </span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '0.88rem', margin: '0.2rem 0' }}>
                      {m.repoSlug}
                    </div>
                    <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                      {m.commitCount} commits · {m.codeLines.toLocaleString()} LOC · {m.testFiles} suites
                    </div>
                    <div style={{ marginTop: '0.35rem' }}>
                      {m.languages.map((lg) => (
                        <span key={lg} className="yic-tag">
                          {lg}
                        </span>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <div className="yic-split">
              <section className="yic-card">
                <h2>{t.lessonsTitle}</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {activeLessons.map((l) => (
                    <article
                      key={l.lessonId}
                      style={{
                        padding: '0.8rem',
                        borderRadius: '8px',
                        background: 'var(--subtle)',
                        border: '1px solid var(--border)',
                        fontSize: '0.83rem',
                      }}
                    >
                      <div>
                        <strong className="mono">{l.monthCode}</strong> · <code>{l.repoSlug}</code>
                      </div>
                      <p style={{ margin: '0.3rem 0' }}>{l.keyTakeaway}</p>
                      <small style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                        Habit Upgrade → {l.habitUpgrade}
                      </small>
                    </article>
                  ))}
                </div>
              </section>

              <aside className="yic-card">
                <h2>{t.addLessonTitle}</h2>
                <form className="yic-form" onSubmit={handlePostLesson}>
                  <input
                    type="text"
                    value={monthCode}
                    onChange={(e) => setMonthCode(e.target.value)}
                    placeholder="2022-11"
                  />
                  <input
                    type="text"
                    value={repoSlug}
                    onChange={(e) => setRepoSlug(e.target.value)}
                    placeholder="2022-11-recipevault"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="Key architectural takeaway..."
                    value={takeaway}
                    onChange={(e) => setTakeaway(e.target.value)}
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="Concrete engineering habit upgrade..."
                    value={habit}
                    onChange={(e) => setHabit(e.target.value)}
                  />
                  <button type="submit" className="yic-btn-primary" disabled={busy}>
                    {t.postLessonBtn}
                  </button>
                </form>
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
