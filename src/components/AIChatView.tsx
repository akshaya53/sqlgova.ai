import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { ChatTurn, ConnectionProfile, ExecutionResult, TableSchema } from '../types';

interface AIChatViewProps {
  activeConnection: ConnectionProfile | null;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onQueryExecuted: () => void;
  initialSqlDraft?: { question: string; sql: string } | null;
  onClearSqlDraft?: () => void;
}

const STARTER_SUGGESTIONS = [
  'Show all students.',
  'Find the top 5 highest-paid employees.',
  'Show employees grouped by department.',
  'Compare revenue by customer tier.',
  'List unpaid invoices with customer names and due dates.',
  'Which products have fewer than 30 units in stock?',
];

export function AIChatView({
  activeConnection,
  pendingPrompt,
  onClearPendingPrompt,
  onQueryExecuted,
  initialSqlDraft,
  onClearSqlDraft,
}: AIChatViewProps) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [schemaOpen, setSchemaOpen] = useState(true);
  const [schemaTables, setSchemaTables] = useState<TableSchema[]>([]);
  const [schemaSearch, setSchemaSearch] = useState('');
  const [expandedTable, setExpandedTable] = useState<string | null>('employees');

  // Inline SQL editor state per turn
  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const [editedSql, setEditedSql] = useState('');
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);

  // Direct SQL Scratchpad drawer/modal mode
  const [sqlRunnerOpen, setSqlRunnerOpen] = useState(false);
  const [manualSql, setManualSql] = useState(
    'SELECT emp_id, full_name, department, salary FROM employees ORDER BY salary DESC LIMIT 5;'
  );

  // Sort state for active table results
  const [sortConfig, setSortConfig] = useState<Record<string, { col: string; dir: 'asc' | 'desc' }>>({});

  const bottomRef = useRef<HTMLDivElement>(null);
  const lastHandledPromptRef = useRef<string | null>(null);

  useEffect(() => {
    api
      .getSchema(activeConnection?.id)
      .then((res) => setSchemaTables(res.tables))
      .catch(() => setSchemaTables([]));
  }, [activeConnection?.id]);

  useEffect(() => {
    if (pendingPrompt && pendingPrompt !== lastHandledPromptRef.current) {
      lastHandledPromptRef.current = pendingPrompt;
      onClearPendingPrompt();
      void handleAskQuestion(pendingPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  useEffect(() => {
    if (initialSqlDraft) {
      setSqlRunnerOpen(true);
      setManualSql(initialSqlDraft.sql);
      onClearSqlDraft?.();
    }
  }, [initialSqlDraft, onClearSqlDraft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, isGenerating]);

  const filteredTables = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    if (!q) return schemaTables;
    return schemaTables.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q))
    );
  }, [schemaTables, schemaSearch]);

  async function handleAskQuestion(
    questionText: string,
    failedSqlContext?: { sql: string; error: string }
  ) {
    const trimmed = questionText.trim();
    if (!trimmed || isGenerating) return;

    const userTurn: ChatTurn = {
      id: `turn-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...turns, userTurn]
      .slice(-6)
      .map((t) => ({ role: t.role, content: t.plan?.sql ? `${t.content} (SQL: ${t.plan.sql})` : t.content }));

    setTurns((prev) => [...prev, userTurn]);
    setInput('');
    setIsGenerating(true);

    try {
      const response = await api.askSql({
        question: trimmed,
        conversationHistory: nextHistory,
        failedSqlContext,
      });

      const assistantTurn: ChatTurn = {
        id: `turn-a-${Date.now()}`,
        role: 'assistant',
        content: response.plan.explanation,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        plan: response.plan,
        result: response.result,
        historyId: response.historyItem?.id,
        bookmarked: response.historyItem?.bookmarked,
        executionError: response.executionError,
      };
      setTurns((prev) => [...prev, assistantTurn]);
      onQueryExecuted();
    } catch (err) {
      const assistantTurn: ChatTurn = {
        id: `turn-err-${Date.now()}`,
        role: 'assistant',
        content: 'Could not translate this request into SQL.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        apiError: err instanceof Error ? err.message : 'Unexpected error',
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleRunEditedSql(turnId: string, sqlToRun: string, question: string) {
    try {
      const res = await api.executeSql({ sql: sqlToRun, question });
      setTurns((prev) =>
        prev.map((t) => {
          if (t.id !== turnId) return t;
          return {
            ...t,
            plan: t.plan ? { ...t.plan, sql: sqlToRun } : undefined,
            result: res.result,
            executionError: res.error,
            historyId: res.historyItem.id,
            bookmarked: res.historyItem.bookmarked,
          };
        })
      );
      setEditingTurnId(null);
      onQueryExecuted();
    } catch (err) {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? { ...t, executionError: err instanceof Error ? err.message : 'Execution failed' }
            : t
        )
      );
    }
  }

  async function handleRunManualScratchpad() {
    if (!manualSql.trim() || isGenerating) return;
    const userTurn: ChatTurn = {
      id: `turn-u-${Date.now()}`,
      role: 'user',
      content: 'Executed custom SQL query',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setTurns((prev) => [...prev, userTurn]);
    setIsGenerating(true);

    try {
      const outcome = await api.executeSql({
        sql: manualSql,
        question: 'Direct SQL Editor Execution',
      });
      const assistantTurn: ChatTurn = {
        id: `turn-a-${Date.now()}`,
        role: 'assistant',
        content: outcome.error
          ? 'The SQL query returned an execution error.'
          : `Executed successfully and returned ${outcome.result?.rowCount ?? 0} row(s).`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        plan: {
          sql: manualSql.trim(),
          explanation: 'Direct SQL execution against the active database.',
          queryType: outcome.historyItem.queryType,
          tablesUsed: outcome.historyItem.tablesUsed,
          isMutating: false,
          suggestedFollowUps: [],
        },
        result: outcome.result,
        executionError: outcome.error,
        historyId: outcome.historyItem.id,
        bookmarked: outcome.historyItem.bookmarked,
      };
      setTurns((prev) => [...prev, assistantTurn]);
      onQueryExecuted();
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleToggleBookmark(turn: ChatTurn) {
    if (!turn.historyId) return;
    try {
      const res = await api.toggleBookmark(turn.historyId);
      setTurns((prev) =>
        prev.map((t) => (t.id === turn.id ? { ...t, bookmarked: res.bookmarked } : t))
      );
    } catch {
      // ignore
    }
  }

  function handleCopySql(turnId: string, sql: string) {
    navigator.clipboard?.writeText(sql).catch(() => {});
    setCopiedTurnId(turnId);
    setTimeout(() => setCopiedTurnId(null), 1600);
  }

  function handleExportCsv(result: ExecutionResult, fileNameBase: string) {
    if (!result.columns.length) return;
    const escape = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvLines = [
      result.columns.map(escape).join(','),
      ...result.rows.map((r) => result.columns.map((c) => escape(r[c])).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileNameBase}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function getSortedRows(turnId: string, result: ExecutionResult) {
    const cfg = sortConfig[turnId];
    if (!cfg) return result.rows;
    return [...result.rows].sort((a, b) => {
      const va = a[cfg.col];
      const vb = b[cfg.col];
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      const na = Number(va);
      const nb = Number(vb);
      const cmp =
        !Number.isNaN(na) && !Number.isNaN(nb)
          ? na - nb
          : String(va).localeCompare(String(vb));
      return cfg.dir === 'asc' ? cmp : -cmp;
    });
  }

  function toggleSort(turnId: string, col: string) {
    setSortConfig((prev) => {
      const cur = prev[turnId];
      if (!cur || cur.col !== col) return { ...prev, [turnId]: { col, dir: 'asc' } };
      return { ...prev, [turnId]: { col, dir: cur.dir === 'asc' ? 'desc' : 'asc' } };
    });
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[24px] lg:text-[28px] font-bold text-on-surface">
            AI Chat SQL Workspace
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Ask natural language questions or write SQL directly against{' '}
            <span className="font-mono text-tertiary">{activeConnection?.name}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSqlRunnerOpen((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded border text-[13px] font-medium transition-colors whitespace-nowrap ${
              sqlRunnerOpen
                ? 'bg-surface-high border-primary text-primary'
                : 'bg-surface-low border-outline-variant text-on-surface hover:bg-surface-high'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              terminal
            </span>
            <span>SQL Scratchpad</span>
          </button>
          <button
            type="button"
            onClick={() => setSchemaOpen((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded border text-[13px] font-medium transition-colors whitespace-nowrap ${
              schemaOpen
                ? 'bg-surface-high border-primary text-primary'
                : 'bg-surface-low border-outline-variant text-on-surface hover:bg-surface-high'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              schema
            </span>
            <span>Schema ({schemaTables.length})</span>
          </button>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-surface-low border border-outline-variant text-[13px] text-on-surface-variant hover:text-on-surface hover:bg-surface-high transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                delete_sweep
              </span>
              <span>Clear</span>
            </button>
          )}
        </div>
      </header>

      {/* Collapsible SQL Scratchpad */}
      {sqlRunnerOpen && (
        <section className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-on-surface-variant">
              Direct SQL Runner ({activeConnection?.name})
            </span>
            <button
              type="button"
              onClick={handleRunManualScratchpad}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-secondary-container text-on-secondary-container text-[13px] font-medium hover:bg-secondary hover:text-on-secondary transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                play_arrow
              </span>
              <span>Run SQL</span>
            </button>
          </div>
          <textarea
            value={manualSql}
            onChange={(e) => setManualSql(e.target.value)}
            rows={3}
            spellCheck={false}
            className="w-full rounded bg-surface-lowest border border-outline-variant p-3 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
            placeholder="SELECT * FROM employees LIMIT 10;"
          />
        </section>
      )}

      {/* Main Split: Conversation + Schema Explorer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Conversation & Results */}
        <div
          className={`${
            schemaOpen ? 'xl:col-span-8' : 'xl:col-span-12'
          } flex flex-col gap-5`}
        >
          {/* Empty / Starter State */}
          {turns.length === 0 && (
            <div className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    auto_awesome
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-[18px] font-semibold text-on-surface">
                    Ready to query {activeConnection?.name}
                  </h2>
                  <p className="text-[14px] text-on-surface-variant">
                    Type a question below or select an example prompt. SQL Agent generates schema-aware SQL, runs it safely, and returns tabular results.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void handleAskQuestion(s)}
                    className="rounded-md bg-surface-container border border-outline-variant p-3.5 text-left flex items-center justify-between gap-2 hover:bg-surface-high hover:border-primary transition-colors"
                  >
                    <span className="text-[13px] text-on-surface">{s}</span>
                    <span
                      className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chat Thread */}
          <div className="flex flex-col gap-5">
            {turns.map((turn, idx) => {
              if (turn.role === 'user') {
                return (
                  <div key={turn.id} className="flex justify-end">
                    <div className="max-w-2xl rounded-md bg-secondary-container text-on-secondary-container px-4 py-3 flex flex-col gap-1">
                      <p className="text-[14px] font-medium">{turn.content}</p>
                      <span className="text-[11px] opacity-80 self-end tabular-nums">
                        {turn.timestamp}
                      </span>
                    </div>
                  </div>
                );
              }

              const previousQuestion = turns[idx - 1]?.content || 'Query';
              const sortedRows = turn.result ? getSortedRows(turn.id, turn.result) : [];

              return (
                <article
                  key={turn.id}
                  className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-4"
                >
                  {/* Assistant header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded bg-surface-high border border-outline-variant text-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          database
                        </span>
                      </div>
                      <div className="flex flex-col gap-1">
                        <p className="text-[14px] text-on-surface">{turn.content}</p>
                        {turn.plan && (
                          <div className="flex items-center gap-2 text-[12px] text-on-surface-variant">
                            <span>{turn.plan.queryType}</span>
                            {turn.plan.tablesUsed.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">
                                  {turn.plan.tablesUsed.join(', ')}
                                </span>
                              </>
                            )}
                            {turn.result && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {turn.result.rowCount} rows in {turn.result.durationMs} ms
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {turn.historyId && (
                      <button
                        type="button"
                        onClick={() => void handleToggleBookmark(turn)}
                        aria-label={turn.bookmarked ? 'Remove bookmark' : 'Save query'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[12px] transition-colors shrink-0 ${
                          turn.bookmarked
                            ? 'bg-surface-high border-primary text-primary'
                            : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-[16px]"
                          style={turn.bookmarked ? { fontVariationSettings: "'FILL' 1" } : undefined}
                          aria-hidden="true"
                        >
                          bookmark
                        </span>
                        <span>{turn.bookmarked ? 'Saved' : 'Save'}</span>
                      </button>
                    )}
                  </div>

                  {/* API Error Banner */}
                  {turn.apiError && (
                    <div className="rounded bg-error-container text-on-error-container px-4 py-3 text-[13px] flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        error_outline
                      </span>
                      <span>{turn.apiError}</span>
                    </div>
                  )}

                  {/* Generated SQL Code Block / Inline Editor */}
                  {turn.plan && (
                    <div className="rounded bg-surface-lowest border border-outline-variant overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-surface-container border-b border-outline-variant">
                        <span className="font-mono text-[11px] text-on-surface-variant">
                          Generated SQL
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopySql(turn.id, turn.plan!.sql)}
                            className="inline-flex items-center gap-1 text-[12px] text-on-surface-variant hover:text-on-surface px-2 py-0.5 rounded hover:bg-surface-high transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              {copiedTurnId === turn.id ? 'check' : 'content_copy'}
                            </span>
                            <span>{copiedTurnId === turn.id ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingTurnId === turn.id) {
                                setEditingTurnId(null);
                              } else {
                                setEditingTurnId(turn.id);
                                setEditedSql(turn.plan!.sql);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[12px] text-on-surface-variant hover:text-on-surface px-2 py-0.5 rounded hover:bg-surface-high transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              edit
                            </span>
                            <span>{editingTurnId === turn.id ? 'Cancel' : 'Edit SQL'}</span>
                          </button>
                        </div>
                      </div>

                      {editingTurnId === turn.id ? (
                        <div className="p-3 flex flex-col gap-2">
                          <textarea
                            value={editedSql}
                            onChange={(e) => setEditedSql(e.target.value)}
                            rows={3}
                            spellCheck={false}
                            className="w-full rounded bg-surface-low border border-outline-variant p-2.5 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                void handleRunEditedSql(turn.id, editedSql, previousQuestion)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary text-[12px] font-medium hover:opacity-90"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                play_arrow
                              </span>
                              <span>Execute Updated SQL</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <pre className="p-3.5 font-mono text-[13px] text-tertiary overflow-x-auto leading-relaxed">
                          <code>{turn.plan.sql}</code>
                        </pre>
                      )}
                    </div>
                  )}

                  {/* Execution Error */}
                  {turn.executionError && (
                    <div className="rounded bg-error-container text-on-error-container px-4 py-3 text-[13px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                          warning
                        </span>
                        <span className="font-mono text-[12px]">{turn.executionError}</span>
                      </div>
                      {turn.plan && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAskQuestion(
                              `Fix this query for "${previousQuestion}"`,
                              { sql: turn.plan!.sql, error: turn.executionError! }
                            )
                          }
                          className="px-3 py-1.5 rounded bg-surface-lowest text-on-surface border border-outline-variant text-[12px] font-medium whitespace-nowrap hover:bg-surface-high shrink-0"
                        >
                          Ask AI to Fix
                        </button>
                      )}
                    </div>
                  )}

                  {/* Result Table */}
                  {turn.result && turn.result.columns.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-on-surface-variant tabular-nums">
                          Showing {sortedRows.length} of {turn.result.rowCount} rows
                          {turn.result.truncated ? ' (capped by Max Result Rows)' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleExportCsv(turn.result!, 'sql-agent-export')}
                          className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            download
                          </span>
                          <span>Export CSV</span>
                        </button>
                      </div>

                      <div className="rounded border border-outline-variant overflow-hidden">
                        <div className="overflow-x-auto max-h-80">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-surface-container border-b border-outline-variant sticky top-0">
                              <tr>
                                {turn.result.columns.map((col) => {
                                  const activeSort = sortConfig[turn.id];
                                  return (
                                    <th key={col} scope="col" className="px-3.5 py-2.5">
                                      <button
                                        type="button"
                                        onClick={() => toggleSort(turn.id, col)}
                                        className="inline-flex items-center gap-1 font-mono text-[12px] font-medium text-on-surface-variant hover:text-on-surface whitespace-nowrap"
                                      >
                                        <span>{col}</span>
                                        {activeSort?.col === col && (
                                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                            {activeSort.dir === 'asc'
                                              ? 'arrow_upward'
                                              : 'arrow_downward'}
                                          </span>
                                        )}
                                      </button>
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant bg-surface-lowest">
                              {sortedRows.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={turn.result.columns.length}
                                    className="px-4 py-6 text-center text-[13px] text-on-surface-variant"
                                  >
                                    Query executed successfully with 0 matching rows.
                                  </td>
                                </tr>
                              ) : (
                                sortedRows.map((row, rIdx) => (
                                  <tr
                                    key={rIdx}
                                    className="hover:bg-surface-high transition-colors"
                                  >
                                    {turn.result!.columns.map((col) => {
                                      const val = row[col];
                                      const isNum = typeof val === 'number';
                                      return (
                                        <td
                                          key={col}
                                          className={`px-3.5 py-2.5 text-[13px] text-on-surface whitespace-nowrap ${
                                            isNum ? 'font-mono tabular-nums' : 'font-body'
                                          }`}
                                        >
                                          {val === null || val === undefined ? (
                                            <span className="text-on-surface-variant italic">NULL</span>
                                          ) : (
                                            String(val)
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Follow-up suggestions */}
                  {turn.plan && turn.plan.suggestedFollowUps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[12px] text-on-surface-variant mr-1">Follow-ups:</span>
                      {turn.plan.suggestedFollowUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => void handleAskQuestion(f)}
                          disabled={isGenerating}
                          className="px-3 py-1 rounded bg-surface-container border border-outline-variant text-[12px] text-on-surface hover:bg-surface-high hover:border-primary transition-colors text-left"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}

            {isGenerating && (
              <div className="rounded-md bg-surface-low border border-outline-variant p-5 flex items-center gap-3">
                <span className="material-symbols-outlined text-secondary text-[20px] animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                <span className="text-[14px] text-on-surface-variant">
                  Generating SQL from schema and executing query...
                </span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Prompt Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAskQuestion(input);
            }}
            className="rounded-md bg-surface-low border border-outline-variant p-3 flex flex-col sm:flex-row gap-3 sticky bottom-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your data (e.g., Show average salary per department)..."
              className="flex-1 bg-surface-lowest border border-outline-variant rounded px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!input.trim() || isGenerating}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-secondary-container text-on-secondary-container text-[14px] font-medium hover:bg-secondary hover:text-on-secondary transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
              <span>Ask SQL Agent</span>
            </button>
          </form>
        </div>

        {/* Collapsible Live Schema Explorer */}
        {schemaOpen && (
          <aside className="xl:col-span-4 rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3 xl:sticky xl:top-6 max-h-[calc(100vh-5rem)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[15px] font-semibold text-on-surface">
                  Database Schema
                </h2>
                <p className="font-mono text-[11px] text-on-surface-variant">
                  {activeConnection?.name} · {schemaTables.length} tables
                </p>
              </div>
            </div>

            <input
              type="search"
              value={schemaSearch}
              onChange={(e) => setSchemaSearch(e.target.value)}
              placeholder="Filter tables or columns..."
              className="w-full rounded bg-surface-lowest border border-outline-variant px-3 py-2 text-[13px] text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />

            <div className="overflow-y-auto flex flex-col gap-1.5 pr-1">
              {filteredTables.map((table) => {
                const isOpen = expandedTable === table.name;
                return (
                  <div
                    key={table.name}
                    className="rounded border border-outline-variant bg-surface-container overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedTable(isOpen ? null : table.name)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-surface-high transition-colors"
                    >
                      <span className="font-mono text-[13px] font-medium text-on-surface truncate">
                        {table.name}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant tabular-nums shrink-0">
                        {table.rowCount} rows
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-outline-variant bg-surface-lowest px-3 py-2 flex flex-col gap-1">
                        {table.columns.map((col) => (
                          <div
                            key={col.name}
                            className="flex items-center justify-between gap-2 text-[12px]"
                          >
                            <span className="font-mono text-on-surface truncate">
                              {col.name}
                              {col.pk ? ' (PK)' : ''}
                            </span>
                            <span className="font-mono text-[11px] text-tertiary shrink-0">
                              {col.type}
                            </span>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => void handleAskQuestion(`Show first 10 rows from ${table.name}.`)}
                          className="mt-1.5 text-left text-[12px] text-primary hover:underline"
                        >
                          Preview {table.name} rows
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
