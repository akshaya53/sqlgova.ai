import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ConnectionProfile, TableSchema } from '../types';

interface DatabaseConnectionViewProps {
  onConnectionChanged: () => void;
}

export function DatabaseConnectionView({ onConnectionChanged }: DatabaseConnectionViewProps) {
  const [connections, setConnections] = useState<ConnectionProfile[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [selectedSchemaDbId, setSelectedSchemaDbId] = useState<string>('');
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [dialect, setDialect] = useState('MySQL');
  const [version, setVersion] = useState('8.0');
  const [host, setHost] = useState('analytics-replica.internal');
  const [port, setPort] = useState('3306');
  const [description, setDescription] = useState('');

  async function loadAll() {
    const res = await api.getConnections();
    setConnections(res.connections);
    setActiveId(res.activeConnectionId);
    const targetDb = selectedSchemaDbId || res.activeConnectionId;
    setSelectedSchemaDbId(targetDb);
    const schemaRes = await api.getSchema(targetDb);
    setTables(schemaRes.tables);
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleInspectSchema(dbId: string) {
    setSelectedSchemaDbId(dbId);
    const res = await api.getSchema(dbId);
    setTables(res.tables);
  }

  async function handleActivate(id: string) {
    await api.activateConnection(id);
    setActiveId(id);
    setSelectedSchemaDbId(id);
    const [connRes, schemaRes] = await Promise.all([api.getConnections(), api.getSchema(id)]);
    setConnections(connRes.connections);
    setTables(schemaRes.tables);
    setFeedback(`Switched active database to ${id}.`);
    onConnectionChanged();
  }

  async function handleTestLatency(id: string) {
    setTestingId(id);
    try {
      const res = await api.testConnection(id);
      setConnections((prev) =>
        prev.map((c) => (c.id === id ? { ...c, latencyMs: res.connection.latencyMs } : c))
      );
      setFeedback(`Connection ping to ${res.connection.host} succeeded in ${res.connection.latencyMs} ms.`);
    } finally {
      setTestingId(null);
    }
  }

  async function handleAddConnection(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await api.addConnection({
        name,
        dialect,
        version,
        host,
        port: Number(port) || 3306,
        description,
      });
      setConnections((prev) => [...prev, res.connection]);
      setShowAddForm(false);
      setName('');
      setDescription('');
      setFeedback(`Added connection profile "${res.connection.name}".`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to add connection.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[24px] lg:text-[28px] font-bold text-on-surface">
            Database Connections
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Manage data source profiles, test endpoint latency, and inspect live table schemas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded bg-secondary-container text-on-secondary-container px-4 py-2 text-[14px] font-medium hover:bg-secondary hover:text-on-secondary transition-colors self-start whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showAddForm ? 'close' : 'add'}
          </span>
          <span>{showAddForm ? 'Cancel' : 'Add Connection'}</span>
        </button>
      </header>

      {feedback && (
        <div className="rounded bg-surface-container border border-outline-variant px-4 py-2.5 text-[13px] text-on-surface flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-on-surface-variant hover:text-on-surface"
          >
            Dismiss
          </button>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAddConnection}
          className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-4"
        >
          <h2 className="font-headline text-[16px] font-semibold text-on-surface">
            New Connection Profile
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Database Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="product_metrics_db"
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Dialect</span>
              <select
                value={dialect}
                onChange={(e) => setDialect(e.target.value)}
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="MySQL">MySQL</option>
                <option value="PostgreSQL">PostgreSQL</option>
                <option value="SQLite">SQLite</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Version</span>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Host</span>
              <input
                type="text"
                required
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Port</span>
              <input
                type="number"
                required
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-on-surface-variant">Description</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Staging analytics cluster"
                className="rounded bg-surface-lowest border border-outline-variant px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded bg-primary text-on-primary text-[13px] font-medium hover:opacity-90"
            >
              Create Connection
            </button>
          </div>
        </form>
      )}

      {/* Connection Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {connections.map((conn) => {
          const isActive = conn.id === activeId;
          return (
            <article
              key={conn.id}
              className={`rounded-md bg-surface-low border p-5 flex flex-col justify-between gap-4 ${
                isActive ? 'border-primary' : 'border-outline-variant'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-mono text-[17px] font-semibold text-on-surface">
                    {conn.name}
                  </h2>
                  <p className="text-[13px] text-on-surface-variant mt-0.5">{conn.description}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label text-[11px] font-medium whitespace-nowrap ${
                    isActive
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-success' : 'bg-outline'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{isActive ? 'Connected' : 'Standby'}</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 py-2 border-y border-outline-variant text-[12px]">
                <div>
                  <div className="text-on-surface-variant">Engine</div>
                  <div className="font-mono text-on-surface mt-0.5">
                    {conn.dialect} {conn.version}
                  </div>
                </div>
                <div>
                  <div className="text-on-surface-variant">Endpoint</div>
                  <div className="font-mono text-on-surface mt-0.5 truncate">
                    {conn.host}:{conn.port}
                  </div>
                </div>
                <div>
                  <div className="text-on-surface-variant">Latency</div>
                  <div className="font-mono text-success mt-0.5 tabular-nums">
                    {conn.latencyMs} ms
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleInspectSchema(conn.id)}
                  className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-[12px] text-on-surface hover:bg-surface-high transition-colors"
                >
                  Inspect Schema ({conn.tableCount})
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTestLatency(conn.id)}
                    disabled={testingId === conn.id}
                    className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-[12px] text-on-surface hover:bg-surface-high transition-colors disabled:opacity-50"
                  >
                    {testingId === conn.id ? 'Pinging...' : 'Test Ping'}
                  </button>
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => void handleActivate(conn.id)}
                      className="px-3 py-1.5 rounded bg-primary text-on-primary text-[12px] font-medium hover:opacity-90 transition-opacity"
                    >
                      Set Active
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Schema Explorer Grid */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-[18px] font-semibold text-on-surface">
            Schema Explorer — <span className="font-mono text-tertiary">{selectedSchemaDbId}</span>
          </h2>
          <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
            {tables.length} tables
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tables.map((t) => (
            <article
              key={t.name}
              className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3"
            >
              <header className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
                <span className="font-mono text-[14px] font-semibold text-on-surface">
                  {t.name}
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                  {t.rowCount} rows
                </span>
              </header>
              <div className="flex flex-col gap-1.5">
                {t.columns.map((c) => (
                  <div key={c.name} className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono text-on-surface truncate">
                      {c.name}
                      {c.pk ? ' [PK]' : ''}
                    </span>
                    <span className="font-mono text-[11px] text-tertiary shrink-0">{c.type}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
