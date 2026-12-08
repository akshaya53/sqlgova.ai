import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { SavedQueryItem } from '../types';

interface SavedQueriesViewProps {
  onRunSavedQuery: (item: SavedQueryItem) => void;
}

export function SavedQueriesView({ onRunSavedQuery }: SavedQueriesViewProps) {
  const [items, setItems] = useState<SavedQueryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [sql, setSql] = useState('');
  const [tagsText, setTagsText] = useState('');

  useEffect(() => {
    api
      .getSavedQueries()
      .then((res) => setItems(res.items))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.question.toLowerCase().includes(q) ||
        it.sql.toLowerCase().includes(q) ||
        it.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [items, search]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!sql.trim()) return;
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await api.saveCustomQuery({ title, question, sql, tags });
    setItems((prev) => [res.item, ...prev]);
    setTitle('');
    setQuestion('');
    setSql('');
    setTagsText('');
    setShowCreate(false);
  }

  async function handleDelete(id: string) {
    await api.deleteSavedQuery(id);
    setItems((prev) => prev.filter((it) => it.id !== id));
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[24px] lg:text-[28px] font-bold text-on-surface">
            Saved Queries
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Reusable SQL templates and bookmarked analytical queries ready to run anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 rounded bg-secondary-container text-on-secondary-container px-4 py-2 text-[14px] font-medium hover:bg-secondary hover:text-on-secondary transition-colors self-start whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showCreate ? 'close' : 'add'}
          </span>
          <span>{showCreate ? 'Cancel' : 'New Saved Query'}</span>
        </button>
      </header>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-4"
        >
          <h2 className="font-headline text-[16px] font-semibold text-on-surface">
            Save Custom SQL Query
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., High-Value Customer Report"
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">
                Tags (comma-separated)
              </span>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="e.g., Finance, Revenue"
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-on-surface-variant">
              Description / Natural Language Prompt
            </span>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="List enterprise customers ordered by lifetime value"
              className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 text-[14px] text-on-surface focus:outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-on-surface-variant">SQL Statement</span>
            <textarea
              required
              rows={3}
              spellCheck={false}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              placeholder="SELECT company_name, lifetime_value FROM customers ORDER BY lifetime_value DESC;"
              className="rounded bg-surface-lowest border border-outline-variant p-3 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
            />
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded bg-primary text-on-primary text-[13px] font-medium hover:opacity-90"
            >
              Save Query
            </button>
          </div>
        </form>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filter saved queries by title, SQL, or tag..."
        className="max-w-md rounded bg-surface-low border border-outline-variant px-3.5 py-2 text-[14px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
      />

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1].map((i) => (
            <div key={i} className="h-44 rounded-md bg-surface-low border border-outline-variant animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center flex flex-col items-center gap-2">
          <span className="material-symbols-outlined text-[28px] text-on-surface-variant" aria-hidden="true">
            bookmark
          </span>
          <p className="text-[15px] font-medium text-on-surface">No saved queries yet</p>
          <p className="text-[13px] text-on-surface-variant">
            Bookmark any query in AI Chat or Query History, or create a new saved template above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                      {item.title}
                    </h2>
                    <p className="text-[13px] text-on-surface-variant mt-0.5">{item.question}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-surface-high transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      delete
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[12px] text-on-surface-variant font-mono">
                  <span>{item.databaseName}</span>
                  {item.tags.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.tags.join(' / ')}</span>
                    </>
                  )}
                </div>

                <pre className="rounded bg-surface-lowest border border-outline-variant p-3 font-mono text-[12px] text-tertiary overflow-x-auto">
                  <code>{item.sql}</code>
                </pre>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                  Saved {item.createdAt}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(item.id, item.sql)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-[12px] text-on-surface hover:bg-surface-high transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {copiedId === item.id ? 'check' : 'content_copy'}
                    </span>
                    <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRunSavedQuery(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary-container text-on-secondary-container text-[12px] font-medium hover:bg-secondary hover:text-on-secondary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      play_arrow
                    </span>
                    <span>Run Query</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
