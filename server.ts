import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  addConnection,
  deleteHistoryItem,
  deleteSavedQuery,
  ensureDatabasesReady,
  executeSqlQuery,
  getActiveConnection,
  getAnalyticsSummary,
  getDashboardOverview,
  getQueryHistory,
  getSavedQueries,
  getSchemaForDatabase,
  getSchemaPromptText,
  getSettings,
  listConnections,
  saveCustomQuery,
  switchConnection,
  testConnectionLatency,
  toggleBookmark,
  updateSettings,
} from './server/db.ts';
import { generateSqlFromNaturalLanguage } from './server/gemini.ts';

async function startServer() {
  await ensureDatabasesReady();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Dashboard Overview
  app.get('/api/dashboard', (_req, res) => {
    try {
      res.json(getDashboardOverview());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load dashboard' });
    }
  });

  // Schema inspection
  app.get('/api/schema', (req, res) => {
    try {
      const dbId = typeof req.query.databaseId === 'string' ? req.query.databaseId : undefined;
      const active = getActiveConnection();
      const tables = getSchemaForDatabase(dbId || active.id);
      res.json({ database: active, tables });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to inspect schema' });
    }
  });

  // Natural Language -> Gemini SQL Generation (+ optional auto-execution)
  app.post('/api/sql/ask', async (req, res) => {
    try {
      const { question, conversationHistory, autoExecute, failedSqlContext } = req.body as {
        question?: string;
        conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
        autoExecute?: boolean;
        failedSqlContext?: { sql: string; error: string };
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Please enter a natural language question.' });
        return;
      }

      const active = getActiveConnection();
      const schemaText = getSchemaPromptText(active.id);

      const plan = await generateSqlFromNaturalLanguage({
        question: question.trim(),
        databaseName: active.name,
        dialect: `${active.dialect} ${active.version}`,
        schemaText,
        conversationHistory,
        failedSqlContext,
      });

      const currentSettings = getSettings();
      const shouldRun =
        typeof autoExecute === 'boolean' ? autoExecute : currentSettings.autoExecuteSql;

      if (!shouldRun) {
        res.json({ plan, executed: false });
        return;
      }

      const execOutcome = executeSqlQuery({
        sql: plan.sql,
        question: question.trim(),
        queryType: plan.queryType,
        tablesUsed: plan.tablesUsed,
        explanation: plan.explanation,
        databaseId: active.id,
      });

      res.json({
        plan,
        executed: true,
        result: execOutcome.result,
        historyItem: execOutcome.historyItem,
        executionError: execOutcome.error,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to process natural language query.';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  // Direct SQL execution
  app.post('/api/sql/execute', (req, res) => {
    try {
      const { sql, question, databaseId } = req.body as {
        sql?: string;
        question?: string;
        databaseId?: string;
      };
      if (!sql || !sql.trim()) {
        res.status(400).json({ error: 'SQL statement is required.' });
        return;
      }
      const outcome = executeSqlQuery({
        sql,
        question: question?.trim() || 'Manual SQL execution',
        databaseId,
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'SQL execution failed.' });
    }
  });

  // Query History
  app.get('/api/history', (_req, res) => {
    res.json({ items: getQueryHistory() });
  });

  app.post('/api/history/:id/bookmark', (req, res) => {
    try {
      const outcome = toggleBookmark(req.params.id);
      res.json(outcome);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Not found' });
    }
  });

  app.delete('/api/history/:id', (req, res) => {
    deleteHistoryItem(req.params.id);
    res.json({ ok: true });
  });

  // Saved Queries
  app.get('/api/saved-queries', (_req, res) => {
    res.json({ items: getSavedQueries() });
  });

  app.post('/api/saved-queries', (req, res) => {
    try {
      const { title, question, sql, tags } = req.body as {
        title?: string;
        question?: string;
        sql?: string;
        tags?: string[];
      };
      if (!sql || !sql.trim()) {
        res.status(400).json({ error: 'SQL text is required.' });
        return;
      }
      const saved = saveCustomQuery({
        title: title || 'Saved Query',
        question: question || title || 'Saved Query',
        sql,
        tags: Array.isArray(tags) ? tags : [],
      });
      res.status(201).json({ item: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save query' });
    }
  });

  app.delete('/api/saved-queries/:id', (req, res) => {
    deleteSavedQuery(req.params.id);
    res.json({ ok: true });
  });

  // Connections
  app.get('/api/connections', (_req, res) => {
    res.json({
      activeConnectionId: getActiveConnection().id,
      connections: listConnections(),
    });
  });

  app.post('/api/connections', (req, res) => {
    try {
      const created = addConnection(req.body);
      res.status(201).json({ connection: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add connection' });
    }
  });

  app.post('/api/connections/:id/activate', (req, res) => {
    try {
      const active = switchConnection(req.params.id);
      res.json({ active });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Connection not found' });
    }
  });

  app.post('/api/connections/:id/test', (req, res) => {
    try {
      const tested = testConnectionLatency(req.params.id);
      res.json({ connection: tested });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Connection not found' });
    }
  });

  // Analytics
  app.get('/api/analytics', (_req, res) => {
    res.json(getAnalyticsSummary());
  });

  // Settings
  app.get('/api/settings', (_req, res) => {
    res.json(getSettings());
  });

  app.patch('/api/settings', (req, res) => {
    res.json(updateSettings(req.body));
  });

  // Vite middleware in dev, static serving in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SQL Agent server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SQL Agent server:', err);
  process.exit(1);
});
