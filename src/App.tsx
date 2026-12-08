import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { AIChatView } from './components/AIChatView';
import { AnalyticsView } from './components/AnalyticsView';
import { DashboardView } from './components/DashboardView';
import { DatabaseConnectionView } from './components/DatabaseConnectionView';
import { QueryHistoryView } from './components/QueryHistoryView';
import { SavedQueriesView } from './components/SavedQueriesView';
import { SettingsView } from './components/SettingsView';
import { SidebarShell } from './components/SidebarShell';
import type { DashboardOverview, NavRoute, QueryHistoryItem, SavedQueryItem } from './types';

export default function App() {
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [sqlDraft, setSqlDraft] = useState<{ question: string; sql: string } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const refreshDashboard = useCallback(async () => {
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const data = await api.getDashboard();
      setOverview(data);
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  function handleLaunchPrompt(prompt: string) {
    setPendingPrompt(prompt);
    setActiveRoute('ai-chat');
  }

  function handleRunHistoryOrSaved(item: QueryHistoryItem | SavedQueryItem) {
    setSqlDraft({ question: item.question, sql: item.sql });
    setActiveRoute('ai-chat');
  }

  return (
    <SidebarShell
      activeRoute={activeRoute}
      onNavigate={setActiveRoute}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
    >
      {activeRoute === 'dashboard' && (
        <DashboardView
          overview={overview}
          loading={loadingOverview}
          error={overviewError}
          onRefresh={() => void refreshDashboard()}
          onNavigate={setActiveRoute}
          onLaunchPrompt={handleLaunchPrompt}
          onInspectHistoryItem={handleRunHistoryOrSaved}
        />
      )}

      {activeRoute === 'ai-chat' && (
        <AIChatView
          activeConnection={overview?.activeConnection ?? null}
          pendingPrompt={pendingPrompt}
          onClearPendingPrompt={() => setPendingPrompt(null)}
          onQueryExecuted={() => void refreshDashboard()}
          initialSqlDraft={sqlDraft}
          onClearSqlDraft={() => setSqlDraft(null)}
        />
      )}

      {activeRoute === 'query-history' && (
        <QueryHistoryView
          onRunInChat={handleRunHistoryOrSaved}
          onHistoryChanged={() => void refreshDashboard()}
        />
      )}

      {activeRoute === 'saved-queries' && (
        <SavedQueriesView onRunSavedQuery={handleRunHistoryOrSaved} />
      )}

      {activeRoute === 'database-connection' && (
        <DatabaseConnectionView onConnectionChanged={() => void refreshDashboard()} />
      )}

      {activeRoute === 'analytics' && <AnalyticsView />}

      {activeRoute === 'settings' && (
        <SettingsView theme={theme} onSetTheme={setTheme} />
      )}
    </SidebarShell>
  );
}
