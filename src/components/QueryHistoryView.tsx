import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { QueryHistoryItem } from '../types';

interface QueryHistoryViewProps {
  onRunInChat: (item: QueryHistoryItem) => void;
  onHistoryChanged: () => void;
}

export function QueryHistoryView({ onRunInChat, onHistoryChanged }: QueryHistoryViewProps) {
  const [items, setItems] = useState<QueryHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function loadHistory() {
    setLoading(true);
    try {
      const res = await api.getHistory();
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.sql.toLowerCase().includes(q) ||
        item.databaseName.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  async function handleToggleBookmark(id: string) {
    const res = await api.toggleBookmark(id);
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, bookmarked: res.bookmarked } : it))
    );
  }

  async function handleDelete(id: string) {
    await api.deleteHistoryItem(id);
    setItems((prev) => prev.filter((it) => it.id !== id));
    onHistoryChanged();
  }

  function handleCopy(id: string, sql: string) {
    navigator.clipboard?.writeText(sql).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[24px] lg:text-[28px] font-bold text-on-surface">
            Query History
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Inspect past natural language queries, SQL outputs, execution durations, and errors.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded bg-surface-container border border-outline-variant self-start">
          {(['all', 'success', 'failed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded text-[12px] font-medium capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-surface-high text-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search questions, SQL statements, or database..."
          className="flex-1 max-w-md rounded bg-surface-low border border-outline-variant px-3.5 py-2 text-[14px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
        />
        <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
          {filtered.length} of {items.length} queries
        </span>
      </div>

      {loading ? (
        <div className="h-64 rounded-md bg-surface-low border border-outline-variant animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center flex flex-col items-center gap-2">
          <span className="material-symbols-outlined text-[28px] text-on-surface-variant" aria-hidden="true">
            history
          </span>
          <p className="text-[15px] font-medium text-on-surface">No matching queries found</p>
          <p className="text-[13px] text-on-surface-variant">
            Try clearing your search filter or run a new question in AI Chat.
          </p>
        </div>
      ) : (
        <div className="rounded-md bg-surface-low border border-outline-variant overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                    Question &amp; SQL
                  </th>
                  <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                    Metrics
                  </th>
                  <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                    Executed At
                  </th>
                  <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filtered.map((item) => {
                  const isSuccess = item.status === 'success';
                  return (
                    <tr key={item.id} className="hover:bg-surface-high transition-colors">
                      <td className="px-4 py-3.5 max-w-xl">
                        <p className="font-body text-[14px] font-medium text-on-surface">
                          {item.question}
                        </p>
                        <p
                          className={`font-mono text-[12px] mt-1 break-all ${
                            isSuccess ? 'text-tertiary' : 'text-error'
                          }`}
                        >
                          {item.sql}
                        </p>
                        {item.errorMessage && (
                          <p className="font-mono text-[11px] text-error mt-1">
                            Error: {item.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        <div>{item.rowCount} rows</div>
                        <div>{item.durationMs} ms</div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {item.executedAt}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label text-[11px] font-medium whitespace-nowrap ${
                            isSuccess
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSuccess ? 'bg-success' : 'bg-error'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{isSuccess ? 'Success' : 'Failed'}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleBookmark(item.id)}
                            title={item.bookmarked ? 'Remove bookmark' : 'Bookmark query'}
                            className={`p-1.5 rounded hover:bg-surface-highest transition-colors ${
                              item.bookmarked ? 'text-primary' : 'text-on-surface-variant'
                            }`}
                          >
                            <span
                              className="material-symbols-outlined text-[18px]"
                              style={item.bookmarked ? { fontVariationSettings: "'FILL' 1" } : undefined}
                              aria-hidden="true"
                            >
                              bookmark
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.id, item.sql)}
                            title="Copy SQL"
                            className="p-1.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-highest transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              {copiedId === item.id ? 'check' : 'content_copy'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRunInChat(item)}
                            title="Open in SQL Workspace"
                            className="p-1.5 rounded text-primary hover:bg-surface-highest transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              play_arrow
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            title="Delete entry"
                            className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-surface-highest transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
