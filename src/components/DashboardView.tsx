import type { DashboardOverview, NavRoute, QueryHistoryItem } from '../types';

interface DashboardViewProps {
  overview: DashboardOverview | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNavigate: (route: NavRoute) => void;
  onLaunchPrompt: (prompt: string) => void;
  onInspectHistoryItem: (item: QueryHistoryItem) => void;
}

const EXAMPLE_PROMPTS = [
  'Show all students.',
  'Find the top 5 highest-paid employees.',
  'Count total customers.',
  'Show employees grouped by department.',
];

export function DashboardView({
  overview,
  loading,
  error,
  onRefresh,
  onNavigate,
  onLaunchPrompt,
  onInspectHistoryItem,
}: DashboardViewProps) {
  if (loading && !overview) {
    return (
      <div className="flex flex-col gap-8 animate-pulse">
        <div className="h-16 rounded-md bg-surface-low border border-outline-variant" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-md bg-surface-low border border-outline-variant" />
          ))}
        </div>
        <div className="h-64 rounded-md bg-surface-low border border-outline-variant" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="rounded-md bg-surface-low border border-error p-6 flex flex-col gap-3 items-start">
        <div className="flex items-center gap-2 text-error font-headline text-[18px] font-semibold">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            error_outline
          </span>
          <span>Unable to load dashboard telemetry</span>
        </div>
        <p className="text-[14px] text-on-surface-variant">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded bg-primary text-on-primary text-[13px] font-medium hover:opacity-90 transition-opacity"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!overview) return null;

  const { metrics, activeConnection, recentQueries, schemaSummary } = overview;

  return (
    <>
      {/* Top Welcome & Connection Status Header */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] lg:text-[36px] font-bold leading-[34px] lg:leading-[44px] tracking-[-0.75px] text-on-surface text-balance">
            Welcome to SQL Agent
          </h1>
          <p className="font-body text-[15px] leading-[22px] text-on-surface-variant text-pretty">
            Ask questions about your database in plain English.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('database-connection')}
            role="status"
            className="inline-flex items-center gap-2 rounded-full bg-success-container text-on-success-container px-3 py-1.5 font-label text-[12px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
            <span>
              {activeConnection.dialect} Connected · {activeConnection.name}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ai-chat')}
            className="inline-flex items-center justify-center gap-2 rounded bg-secondary-container text-on-secondary-container px-4 py-2 font-label text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-secondary hover:text-on-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>Ask SQL Agent</span>
          </button>
        </div>
      </header>

      {/* 4 KPI & Database Cards */}
      <section
        aria-label="Database overview metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch"
      >
        {/* Total Queries Executed */}
        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-on-surface-variant">
              Total Queries Executed
            </span>
            <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              query_stats
            </span>
          </header>
          <div>
            <p className="font-headline text-[28px] font-semibold leading-[36px] tracking-[-0.4px] text-on-surface tabular-nums">
              {metrics.totalQueries.toLocaleString()}
            </p>
            <p className="font-body text-[13px] text-tertiary mt-1 tabular-nums">
              {metrics.weeklyTrend} vs last 7 days
            </p>
          </div>
        </article>

        {/* Successful Queries */}
        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-on-surface-variant">
              Successful Queries
            </span>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              check_circle
            </span>
          </header>
          <div>
            <p className="font-headline text-[28px] font-semibold leading-[36px] tracking-[-0.4px] text-on-surface tabular-nums">
              {metrics.successfulQueries.toLocaleString()}
            </p>
            <p className="font-body text-[13px] text-success mt-1 tabular-nums">
              {metrics.successRate}% success rate
            </p>
          </div>
        </article>

        {/* Failed Queries */}
        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-on-surface-variant">
              Failed Queries
            </span>
            <span className="material-symbols-outlined text-error text-[20px]" aria-hidden="true">
              error_outline
            </span>
          </header>
          <div>
            <p className="font-headline text-[28px] font-semibold leading-[36px] tracking-[-0.4px] text-on-surface tabular-nums">
              {metrics.failedQueries.toLocaleString()}
            </p>
            <p className="font-body text-[13px] text-on-surface-variant mt-1 tabular-nums">
              {metrics.failureRate}% syntax or schema mismatch
            </p>
          </div>
        </article>

        {/* Connected Database */}
        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-on-surface-variant">
              Connected Database
            </span>
            <span className="material-symbols-outlined text-tertiary text-[20px]" aria-hidden="true">
              storage
            </span>
          </header>
          <div className="flex flex-col gap-1">
            <p className="font-mono text-[16px] font-semibold text-on-surface truncate">
              {activeConnection.name}
            </p>
            <p className="font-mono text-[12px] text-on-surface-variant tabular-nums">
              {activeConnection.dialect} {activeConnection.version} · Port {activeConnection.port} ·{' '}
              {schemaSummary.tableCount} tables
            </p>
          </div>
        </article>
      </section>

      {/* Quick Prompt Launcher + Schema/Connection Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Quick Ask Prompts */}
        <div className="lg:col-span-2 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-headline text-[18px] font-semibold leading-[24px] tracking-[-0.15px] text-on-surface">
                Start with an Example Prompt
              </h2>
              <p className="font-body text-[13px] text-on-surface-variant">
                Select a natural language question to generate and run SQL in AI Chat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai-chat')}
              className="font-label text-[12px] font-medium text-primary hover:underline shrink-0 whitespace-nowrap"
            >
              Open AI Chat
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onLaunchPrompt(prompt)}
                className="rounded-md bg-surface-container border border-outline-variant p-4 flex items-center justify-between gap-3 cursor-pointer text-left transition-colors duration-150 hover:bg-surface-high hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="material-symbols-outlined text-secondary text-[18px] shrink-0"
                    aria-hidden="true"
                  >
                    auto_awesome
                  </span>
                  <span className="font-body text-[14px] text-on-surface truncate">{prompt}</span>
                </div>
                <span
                  className="material-symbols-outlined text-on-surface-variant text-[18px] shrink-0"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Active Database Summary */}
        <article className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[18px] font-semibold leading-[24px] tracking-[-0.15px] text-on-surface">
                Active Connection
              </h2>
              <p className="font-body text-[13px] text-on-surface-variant">
                {activeConnection.description}
              </p>
            </div>
            <span className="material-symbols-outlined text-tertiary text-[22px]" aria-hidden="true">
              verified_user
            </span>
          </header>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between py-1.5 border-b border-outline-variant">
              <span className="font-label text-[12px] font-medium text-on-surface-variant">
                Host
              </span>
              <span className="font-mono text-[12px] text-on-surface">{activeConnection.host}</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-outline-variant">
              <span className="font-label text-[12px] font-medium text-on-surface-variant">
                Port
              </span>
              <span className="font-mono text-[12px] text-on-surface tabular-nums">
                {activeConnection.port}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="font-label text-[12px] font-medium text-on-surface-variant">
                Latency
              </span>
              <span className="font-mono text-[12px] text-success tabular-nums">
                {activeConnection.latencyMs} ms
              </span>
            </div>
          </div>

          <footer className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('database-connection')}
              className="w-full inline-flex items-center justify-center gap-2 rounded bg-surface-high text-on-surface border border-outline-variant px-4 py-2 font-label text-[12px] font-medium hover:bg-surface-highest transition-colors duration-150"
            >
              <span>Manage Connection</span>
            </button>
          </footer>
        </article>
      </section>

      {/* Recent Activity Preview Table */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-headline text-[18px] font-semibold leading-[24px] tracking-[-0.15px] text-on-surface">
            Recent Queries
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('query-history')}
            className="font-label text-[12px] font-medium text-primary hover:underline whitespace-nowrap"
          >
            View all history
          </button>
        </div>

        <div className="rounded-md bg-surface-low border border-outline-variant overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant"
                  >
                    Natural Language Question
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant"
                  >
                    Generated SQL
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant"
                  >
                    Executed At
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-[12px] font-medium text-on-surface-variant"
                  >
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {recentQueries.slice(0, 5).map((item) => {
                  const isSuccess = item.status === 'success';
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onInspectHistoryItem(item)}
                      className="hover:bg-surface-high transition-colors duration-150 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                        {item.question}
                      </td>
                      <td
                        className={`px-4 py-3 font-mono text-[12px] ${
                          isSuccess ? 'text-tertiary' : 'text-error'
                        }`}
                      >
                        <span className="line-clamp-2">{item.sql}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                        {item.executedAt}
                      </td>
                      <td className="px-4 py-3">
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
