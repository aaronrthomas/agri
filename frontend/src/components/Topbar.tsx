'use client';

import { useApp } from '@/context/AppContext';
import { roleUsers } from '@/data/mockData';
import type { AdminPageKey } from '@/types';
import { Icon } from './Icon';

const primaryTabs: Array<{ page: AdminPageKey; label: string }> = [
  { page: 'dashboard', label: 'Dashboard' },
  { page: 'bookings', label: 'Bookings' },
  { page: 'invoices', label: 'Invoices' },
  { page: 'payments', label: 'Payments' },
  { page: 'schedule', label: 'Schedule' },
  { page: 'equipment', label: 'Fleet' },
];

const secondaryIcons: Array<{ page: AdminPageKey; label: string; icon: string }> = [
  { page: 'farmers', label: 'Farmers', icon: 'users' },
  { page: 'khata', label: 'Digital Khata', icon: 'book-open-check' },
  { page: 'operators', label: 'Operators', icon: 'user-round-cog' },
  { page: 'fields', label: 'Field Management', icon: 'map' },
  { page: 'maintenance', label: 'Maintenance', icon: 'wrench' },
  { page: 'analytics', label: 'Analytics & Reports', icon: 'chart-no-axes-combined' },
];

export function Topbar() {
  const {
    role,
    page,
    apiStatus,
    authUser,
    setCommandPaletteOpen,
    setLoginModalOpen,
    navigate,
    triggerAction,
  } = useApp();

  if (role !== 'admin') return null;

  const user = roleUsers[role];
  const apiLabel =
    authUser
      ? `Live: ${authUser.username}`
      : apiStatus === 'connected'
        ? 'API Ready · Sign in'
        : apiStatus === 'offline'
          ? 'Demo mode (API offline)'
          : 'Checking API...';
  const dotColor = authUser ? '#a3e635' : apiStatus === 'connected' ? '#38bdf8' : '#f59e0b';

  return (
    <header className="obs-topbar">
      <div className="obs-topbar-left">
        <a
          className="obs-brand"
          href="#dashboard"
          aria-label="KrishiFleet dashboard"
          onClick={(e) => {
            e.preventDefault();
            navigate('dashboard');
          }}
        >
          <span className="obs-brand-star" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2L13.7 8.9L20.1 5.6L15.1 10.6L22 12L15.1 13.4L20.1 18.4L13.7 15.1L12 22L10.3 15.1L3.9 18.4L8.9 13.4L2 12L8.9 10.6L3.9 5.6L10.3 8.9L12 2Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="obs-brand-text">krishifleet</span>
        </a>
      </div>

      <nav className="obs-topbar-center" aria-label="Primary navigation">
        <button
          className="obs-circle-btn obs-command-trigger"
          type="button"
          title="Search & jump (⌘K)"
          aria-label="Open command palette"
          onClick={() => setCommandPaletteOpen(true)}
        >
          <Icon name="search" />
        </button>

        <div className="obs-pill-nav">
          {primaryTabs.map((tab) => {
            const active = page === tab.page;
            return (
              <button
                key={tab.page}
                type="button"
                className={`obs-pill-tab ${active ? 'active' : ''}`}
                onClick={() => navigate(tab.page)}
              >
                {active ? <span className="obs-tab-dot" /> : null}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="obs-secondary-nav" aria-label="More modules">
          {secondaryIcons.map((item) => (
            <button
              key={item.page}
              type="button"
              className={`obs-circle-btn ${page === item.page ? 'active' : ''}`}
              title={item.label}
              aria-label={item.label}
              onClick={() => navigate(item.page)}
            >
              <Icon name={item.icon} />
            </button>
          ))}
        </div>
      </nav>

      <div className="obs-topbar-right">
        <button
          className="obs-outline-pill"
          type="button"
          title={`Backend status: ${apiLabel}`}
          onClick={() => setLoginModalOpen(true)}
          style={{ gap: 8, padding: '6px 12px', fontSize: 12, whiteSpace: 'nowrap' }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: dotColor,
              display: 'inline-block',
            }}
          />
          <span>{apiLabel}</span>
        </button>
        <button
          className="obs-circle-btn obs-notif-btn"
          type="button"
          title="Notifications"
          aria-label="Notifications"
          onClick={() => navigate('notifications')}
        >
          <Icon name="bell" />
          <span className="obs-notif-dot" />
        </button>
        <button
          className="obs-circle-btn"
          type="button"
          title="Settings"
          aria-label="Settings"
          onClick={() => navigate('settings')}
        >
          <Icon name="settings-2" />
        </button>
        <button
          className="obs-avatar-btn"
          type="button"
          title={`${user.name} · Switch role`}
          aria-label="Switch workspace role"
          onClick={() => triggerAction('switch-role')}
        >
          <span>{user.initials}</span>
        </button>
      </div>
    </header>
  );
}
