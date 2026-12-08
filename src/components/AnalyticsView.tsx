import { useEffect, useState } from 'react';
import { api } from '../api';
import type { AnalyticsSummary } from '../types';

export function AnalyticsView() {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getAnalytics()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col gap-6 animate-pulse">
        <div className="h-14 rounded-md bg-surface-low border border-outline-variant" />
        <div className="h-72 rounded-md bg-surface-low border border-outline-variant" />
      </div>
    );
  }

  if (!data) return null;

  const maxDaily = Math.max(...data.dailyVolume.map((d) => d.success + d.failed), 1);
  const maxTableHits = Math.max(...data.topTables.map((t) => t.hits), 1);
  const totalTypes = Math.max(
    data.queryTypes.reduce((sum, t) => sum + t.count, 0),
    1
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-[24px] lg:text-[28px] font-bold text-on-surface">
          Query Analytics
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Execution volume, query classification, latency metrics, and schema row distribution.
        </p>
      </header>

      {/* Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <article className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-2">
          <span className="text-[12px] font-medium text-on-surface-variant">
            Mean Execution Latency
          </span>
          <p className="font-headline text-[28px] font-semibold text-on-surface tabular-nums">
            {data.avgLatencyMs} ms
          </p>
          <span className="text-[12px] text-success">Across recent SQL runs</span>
        </article>

        <article className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-2">
          <span className="text-[12px] font-medium text-on-surface-variant">
            Most Queried Table
          </span>
          <p className="font-mono text-[22px] font-semibold text-tertiary truncate">
            {data.topTables[0]?.table || 'employees'}
          </p>
          <span className="text-[12px] text-on-surface-variant tabular-nums">
            {data.topTables[0]?.hits || 0} recent references
          </span>
        </article>

        <article className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-2">
          <span className="text-[12px] font-medium text-on-surface-variant">
            Indexed Tables in Schema
          </span>
          <p className="font-headline text-[28px] font-semibold text-on-surface tabular-nums">
            {data.tableSizes.length}
          </p>
          <span className="text-[12px] text-on-surface-variant tabular-nums">
            {data.tableSizes.reduce((s, t) => s + t.rowCount, 0)} total rows
          </span>
        </article>
      </section>

      {/* 7-Day Daily Query Volume Bar Chart */}
      <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-on-surface">
              7-Day Query Execution Volume
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Daily successful vs. failed SQL executions
            </p>
          </div>
          <div className="flex items-center gap-4 text-[12px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-success" aria-hidden="true" />
              <span>Success</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-error" aria-hidden="true" />
              <span>Failed</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-3 items-end h-56 pt-4">
          {data.dailyVolume.map((day) => {
            const total = day.success + day.failed;
            const totalPct = Math.round((total / maxDaily) * 100);
            const successPct = total > 0 ? Math.round((day.success / total) * 100) : 100;
            const failedPct = 100 - successPct;
            return (
              <div key={day.day} className="flex flex-col items-center gap-2 h-full justify-end">
                <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                  {total}
                </span>
                <div
                  className="w-full max-w-[44px] rounded-t overflow-hidden flex flex-col justify-end bg-surface-container border border-outline-variant"
                  style={{ height: `${Math.max(totalPct, 12)}%` }}
                  title={`${day.day}: ${day.success} success, ${day.failed} failed`}
                >
                  <div className="bg-error w-full" style={{ height: `${failedPct}%` }} />
                  <div className="bg-success w-full" style={{ height: `${successPct}%` }} />
                </div>
                <span className="font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                  {day.day}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Query Types + Top Tables */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[17px] font-semibold text-on-surface">
            Query Type Distribution
          </h2>
          <div className="flex flex-col gap-3">
            {data.queryTypes.map((qt) => {
              const pct = Math.round((qt.count / totalTypes) * 100);
              return (
                <div key={qt.type} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-mono text-on-surface">{qt.type}</span>
                    <span className="font-mono text-on-surface-variant tabular-nums">
                      {qt.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
          <h2 className="font-headline text-[17px] font-semibold text-on-surface">
            Most Referenced Tables
          </h2>
          <div className="flex flex-col gap-3">
            {data.topTables.map((t) => {
              const pct = Math.round((t.hits / maxTableHits) * 100);
              return (
                <div key={t.table} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-mono text-tertiary">{t.table}</span>
                    <span className="font-mono text-on-surface-variant tabular-nums">
                      {t.hits} queries
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-secondary rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </section>
    </div>
  );
}
