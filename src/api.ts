import type {
  AgentSettings,
  AnalyticsSummary,
  AskSqlResponse,
  ConnectionProfile,
  DashboardOverview,
  ExecutionResult,
  QueryHistoryItem,
  SavedQueryItem,
  TableSchema,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getDashboard: () => requestJson<DashboardOverview>('/api/dashboard'),

  getSchema: (databaseId?: string) =>
    requestJson<{ database: ConnectionProfile; tables: TableSchema[] }>(
      databaseId ? `/api/schema?databaseId=${encodeURIComponent(databaseId)}` : '/api/schema'
    ),

  askSql: (payload: {
    question: string;
    conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
    autoExecute?: boolean;
    failedSqlContext?: { sql: string; error: string };
  }) =>
    requestJson<AskSqlResponse>('/api/sql/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  executeSql: (payload: { sql: string; question?: string; databaseId?: string }) =>
    requestJson<{ result?: ExecutionResult; historyItem: QueryHistoryItem; error?: string }>(
      '/api/sql/execute',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getHistory: () => requestJson<{ items: QueryHistoryItem[] }>('/api/history'),

  toggleBookmark: (id: string) =>
    requestJson<{ bookmarked: boolean; savedQuery?: SavedQueryItem }>(
      `/api/history/${encodeURIComponent(id)}/bookmark`,
      { method: 'POST' }
    ),

  deleteHistoryItem: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getSavedQueries: () => requestJson<{ items: SavedQueryItem[] }>('/api/saved-queries'),

  saveCustomQuery: (payload: {
    title: string;
    question: string;
    sql: string;
    tags: string[];
  }) =>
    requestJson<{ item: SavedQueryItem }>('/api/saved-queries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSavedQuery: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/saved-queries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getConnections: () =>
    requestJson<{ activeConnectionId: string; connections: ConnectionProfile[] }>(
      '/api/connections'
    ),

  addConnection: (payload: {
    name: string;
    dialect: string;
    version: string;
    host: string;
    port: number;
    description: string;
  }) =>
    requestJson<{ connection: ConnectionProfile }>('/api/connections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  activateConnection: (id: string) =>
    requestJson<{ active: ConnectionProfile }>(
      `/api/connections/${encodeURIComponent(id)}/activate`,
      { method: 'POST' }
    ),

  testConnection: (id: string) =>
    requestJson<{ connection: ConnectionProfile }>(
      `/api/connections/${encodeURIComponent(id)}/test`,
      { method: 'POST' }
    ),

  getAnalytics: () => requestJson<AnalyticsSummary>('/api/analytics'),

  getSettings: () => requestJson<AgentSettings>('/api/settings'),

  updateSettings: (patch: Partial<AgentSettings>) =>
    requestJson<AgentSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
};
