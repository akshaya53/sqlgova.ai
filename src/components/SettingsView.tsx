import { useEffect, useState } from 'react';
import { api } from '../api';
import type { AgentSettings } from '../types';

interface SettingsViewProps {
  theme: 'dark' | 'light';
  onSetTheme: (theme: 'dark' | 'light') => void;
}

export function SettingsView({ theme, onSetTheme }: SettingsViewProps) {
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getSettings().then(setSettings);
  }, []);

  async function updatePatch(patch: Partial<AgentSettings>) {
    setSaving(true);
    setSavedMsg(null);
    try {
      const updated = await api.updateSettings(patch);
      setSettings(updated);
      setSavedMsg('Preferences updated.');
      setTimeout(() => setSavedMsg(null), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-[24px] lg:text-[28px] font-bold text-on-surface">
          Settings
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Configure SQL execution guardrails, workspace appearance, and user preferences.
        </p>
      </header>

      {savedMsg && (
        <div className="rounded bg-success-container text-on-success-container px-4 py-2.5 text-[13px] font-medium">
          {savedMsg}
        </div>
      )}

      {/* User Account */}
      <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-[15px] font-semibold">
            RM
          </div>
          <div>
            <h2 className="font-headline text-[16px] font-semibold text-on-surface">Rohan Mehta</h2>
            <p className="text-[13px] text-on-surface-variant">rohan@cs-project.edu · Workspace Admin</p>
          </div>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
        <div>
          <h2 className="font-headline text-[17px] font-semibold text-on-surface">Appearance</h2>
          <p className="text-[13px] text-on-surface-variant">
            Switch between Dark Mode (default) and Light Mode across all views.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            className={`px-4 py-2.5 rounded border text-[13px] font-medium flex items-center justify-center gap-2 transition-colors ${
              theme === 'dark'
                ? 'bg-surface-high border-primary text-primary'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              dark_mode
            </span>
            <span>Dark Mode</span>
          </button>
          <button
            type="button"
            onClick={() => onSetTheme('light')}
            className={`px-4 py-2.5 rounded border text-[13px] font-medium flex items-center justify-center gap-2 transition-colors ${
              theme === 'light'
                ? 'bg-surface-high border-primary text-primary'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              light_mode
            </span>
            <span>Light Mode</span>
          </button>
        </div>
      </section>

      {/* Execution Guardrails */}
      {settings && (
        <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
          <div>
            <h2 className="font-headline text-[17px] font-semibold text-on-surface">
              SQL Execution Guardrails
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Control safety constraints applied when running AI-generated or manual SQL queries.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 py-2 border-b border-outline-variant">
            <div>
              <p className="text-[14px] font-medium text-on-surface">Read-Only Safety Mode</p>
              <p className="text-[12px] text-on-surface-variant">
                Block INSERT, UPDATE, DELETE, DROP, and ALTER statements automatically.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.readOnlyMode}
              disabled={saving}
              onClick={() => void updatePatch({ readOnlyMode: !settings.readOnlyMode })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                settings.readOnlyMode ? 'bg-success' : 'bg-surface-highest'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.readOnlyMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-2 border-b border-outline-variant">
            <div>
              <p className="text-[14px] font-medium text-on-surface">
                Auto-Execute Generated SQL
              </p>
              <p className="text-[12px] text-on-surface-variant">
                Immediately run queries generated in AI Chat and show tabular results.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoExecuteSql}
              disabled={saving}
              onClick={() => void updatePatch({ autoExecuteSql: !settings.autoExecuteSql })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                settings.autoExecuteSql ? 'bg-success' : 'bg-surface-highest'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.autoExecuteSql ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-2">
            <div>
              <p className="text-[14px] font-medium text-on-surface">Max Result Rows</p>
              <p className="text-[12px] text-on-surface-variant">
                Maximum rows returned per query to keep result tables responsive.
              </p>
            </div>
            <select
              value={settings.maxResultRows}
              disabled={saving}
              onChange={(e) => void updatePatch({ maxResultRows: Number(e.target.value) })}
              className="rounded bg-surface-lowest border border-outline-variant px-3 py-1.5 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
            >
              <option value={50}>50 rows</option>
              <option value={100}>100 rows</option>
              <option value={250}>250 rows</option>
              <option value={500}>500 rows</option>
              <option value={1000}>1000 rows</option>
            </select>
          </div>
        </section>
      )}
    </div>
  );
}
