export type NavRoute =
  | 'dashboard'
  | 'ai-chat'
  | 'query-history'
  | 'database-connection'
  | 'saved-queries'
  | 'analytics'
  | 'settings';

export interface TableColumn {
  name: string;
  type: string;
  notnull: boolean;
  pk: boolean;
}

export interface TableSchema {
  name: string;
  rowCount: number;
  columns: TableColumn[];
}

export interface ConnectionProfile {
  id: string;
  name: string;
  dialect: string;
  version: string;
  host: string;
  port: number;
  latencyMs: number;
  status: 'connected' | 'standby';
  description: string;
  tableCount: number;
}

export interface QueryHistoryItem {
  id: string;
  question: string;
  sql: string;
  executedAt: string;
  status: 'success' | 'failed';
  durationMs: number;
  rowCount: number;
  errorMessage?: string;
  databaseId: string;
  databaseName: string;
  queryType: string;
  tablesUsed: string[];
  bookmarked: boolean;
  explanation?: string;
}

export interface SavedQueryItem {
  id: string;
  title: string;
  question: string;
  sql: string;
  databaseName: string;
  tags: string[];
  createdAt: string;
  lastRunAt?: string;
}

export interface AgentSettings {
  readOnlyMode: boolean;
  autoExecuteSql: boolean;
  maxResultRows: number;
}

export interface DashboardOverview {
  metrics: {
    totalQueries: number;
    successfulQueries: number;
    failedQueries: number;
    successRate: string;
    failureRate: string;
    weeklyTrend: string;
  };
  activeConnection: ConnectionProfile;
  recentQueries: QueryHistoryItem[];
  schemaSummary: {
    tableCount: number;
    totalRows: number;
  };
}

export interface ExecutionResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs: number;
  truncated: boolean;
}

export interface GeneratedSqlPlan {
  sql: string;
  explanation: string;
  queryType: string;
  tablesUsed: string[];
  isMutating: boolean;
  suggestedFollowUps: string[];
}

export interface AskSqlResponse {
  plan: GeneratedSqlPlan;
  executed: boolean;
  result?: ExecutionResult;
  historyItem?: QueryHistoryItem;
  executionError?: string;
}

export interface AnalyticsSummary {
  avgLatencyMs: number;
  dailyVolume: Array<{ day: string; success: number; failed: number }>;
  queryTypes: Array<{ type: string; count: number }>;
  topTables: Array<{ table: string; hits: number }>;
  tableSizes: Array<{ name: string; rowCount: number; columns: number }>;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  plan?: GeneratedSqlPlan;
  result?: ExecutionResult;
  historyId?: string;
  bookmarked?: boolean;
  executionError?: string;
  apiError?: string;
}
