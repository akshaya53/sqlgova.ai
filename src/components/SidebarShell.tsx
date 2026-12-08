import { useState } from 'react';
import type { NavRoute } from '../types';

interface SidebarShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'ai-chat', label: 'AI Chat', icon: 'auto_awesome' },
  { id: 'query-history', label: 'Query History', icon: 'history' },
  { id: 'database-connection', label: 'Database Connection', icon: 'dns' },
  { id: 'saved-queries', label: 'Saved Queries', icon: 'bookmark' },
  { id: 'analytics', label: 'Analytics', icon: 'bar_chart' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export function SidebarShell({
  activeRoute,
  onNavigate,
  theme,
  onToggleTheme,
  children,
}: SidebarShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const handleSelect = (route: NavRoute) => {
    onNavigate(route);
    setMobileOpen(false);
    setProfileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface selection:bg-primary selection:text-on-primary">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-surface-lowest border-b border-outline-variant sticky top-0 z-30">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-8 h-8 rounded bg-secondary-container flex items-center justify-center text-on-secondary-container">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              database
            </span>
          </div>
          <span className="font-headline text-[16px] font-semibold leading-[22px] text-on-surface">
            SQL Agent
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex items-center justify-center w-9 h-9 rounded bg-surface-low text-on-surface border border-outline-variant"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            menu
          </span>
        </button>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Sidebar Navigation */}
      <aside
        className={`${
          mobileOpen ? 'flex' : 'hidden'
        } lg:flex flex-col w-64 lg:shrink-0 min-h-screen bg-surface-lowest border-r border-outline-variant justify-between p-4 fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 left-0 z-40`}
      >
        <div className="flex flex-col gap-6">
          {/* Brand */}
          <div className="flex items-center justify-between px-2 pt-1">
            <button
              type="button"
              onClick={() => handleSelect('dashboard')}
              className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              <div className="w-9 h-9 rounded bg-secondary-container flex items-center justify-center text-on-secondary-container border border-outline-variant">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  database
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-headline text-[16px] font-semibold text-on-surface leading-tight">
                  SQL Agent
                </span>
                <span className="font-label text-[11px] font-medium tracking-[0.3px] text-on-surface-variant">
                  Intelligent Assistant
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden text-on-surface-variant hover:text-on-surface p-1"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          {/* Primary Nav */}
          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded text-left font-label text-[14px] font-medium leading-[20px] tracking-[0.1px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-surface-high text-primary'
                      : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[20px] shrink-0"
                    style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Profile at Bottom */}
        <div className="pt-4 border-t border-outline-variant relative">
          {profileMenuOpen && (
            <div className="absolute bottom-16 left-0 right-0 rounded-md bg-surface-container border border-outline-variant p-2 shadow-lg flex flex-col gap-1 z-50">
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  setProfileMenuOpen(false);
                }}
                className="flex items-center justify-between px-3 py-2 rounded text-[13px] text-on-surface hover:bg-surface-high transition-colors"
              >
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                  </span>
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('settings')}
                className="flex items-center gap-2 px-3 py-2 rounded text-[13px] text-on-surface hover:bg-surface-high transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  tune
                </span>
                <span>Preferences</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            className="w-full flex items-center gap-3 px-2 py-2 rounded hover:bg-surface-low transition-colors duration-150 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-[12px] font-semibold shrink-0">
              <span>RM</span>
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-label text-[12px] font-medium text-on-surface truncate">
                Rohan Mehta
              </span>
              <span className="font-body text-[13px] text-on-surface-variant truncate">
                rohan@cs-project.edu
              </span>
            </div>
            <span
              className="material-symbols-outlined text-on-surface-variant text-[18px] shrink-0"
              aria-hidden="true"
            >
              unfold_more
            </span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 p-6 lg:p-8 max-w-7xl mx-auto w-full flex flex-col gap-8">
        {children}
      </main>
    </div>
  );
}
