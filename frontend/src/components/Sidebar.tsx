'use client';

import { useApp } from '@/context/AppContext';
import { roleUsers } from '@/data/mockData';
import type { AdminPageKey } from '@/types';
import { Icon } from './Icon';

interface NavEntry {
  page: AdminPageKey;
  label: string;
  icon: string;
  badge?: string;
  badgeClass?: string;
}

const navGroups: Array<{ label: string; bottom?: boolean; items: NavEntry[] }> = [
  {
    label: 'Overview',
    items: [{ page: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' }],
  },
  {
    label: 'Operations',
    items: [
      { page: 'bookings', label: 'Bookings', icon: 'calendar-days', badge: '12' },
      { page: 'schedule', label: 'Schedule & Allocation', icon: 'calendar-range' },
      { page: 'active-jobs', label: 'Active Jobs', icon: 'radio', badge: '4', badgeClass: 'live' },
      { page: 'job-history', label: 'Job History', icon: 'clipboard-check' },
    ],
  },
  {
    label: 'Management',
    items: [
      { page: 'farmers', label: 'Farmers', icon: 'users' },
      { page: 'equipment', label: 'Equipment & Fleet', icon: 'tractor' },
      { page: 'operators', label: 'Operators', icon: 'user-round-cog' },
      { page: 'fields', label: 'Field Management', icon: 'map' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { page: 'invoices', label: 'Invoices', icon: 'receipt-text' },
      { page: 'payments', label: 'Payments', icon: 'wallet-cards' },
      { page: 'khata', label: 'Digital Khata', icon: 'book-open-check' },
    ],
  },
  {
    label: 'Maintenance',
    items: [
      { page: 'maintenance', label: 'Maintenance', icon: 'wrench', badge: '3', badgeClass: 'warning' },
      { page: 'fuel', label: 'Fuel Tracking', icon: 'fuel' },
      { page: 'inventory', label: 'Inventory', icon: 'boxes' },
    ],
  },
  {
    label: 'Insights',
    items: [{ page: 'analytics', label: 'Analytics & Reports', icon: 'chart-no-axes-combined' }],
  },
  {
    label: 'System',
    bottom: true,
    items: [
      { page: 'notifications', label: 'Notifications', icon: 'bell', badge: '5' },
      { page: 'settings', label: 'Settings', icon: 'settings-2' },
    ],
  },
];

export function Sidebar() {
  const { role, page, mobileMenuOpen, navigate, toggleSidebarCollapsed, triggerAction } = useApp();
  const user = roleUsers[role];

  if (role !== 'admin') return null;

  return (
    <aside className={`sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`} id="sidebar">
      <div className="brand-row">
        <a
          className="brand"
          href="#dashboard"
          aria-label="KrishiFleet dashboard"
          onClick={(e) => {
            e.preventDefault();
            navigate('dashboard');
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-copy">
            <strong>Krishi</strong>
            <span>Fleet</span>
          </span>
        </a>
        <button
          className="icon-button sidebar-collapse"
          type="button"
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          onClick={toggleSidebarCollapsed}
        >
          <Icon name="panel-left-close" />
        </button>
      </div>

      <div className="workspace-switcher">
        <span className="workspace-avatar">DA</span>
        <span>
          <strong id="workspaceName">{user.workspace}</strong>
          <small id="workspaceSubtitle">{user.subtitle}</small>
        </span>
        <Icon name="chevrons-up-down" />
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        {navGroups.map((group) => (
          <div className={`nav-group ${group.bottom ? 'nav-group-bottom' : ''}`} key={group.label}>
            <p className="nav-label">{group.label}</p>
            {group.items.map((item) => (
              <a
                key={item.page}
                className={`nav-item ${page === item.page ? 'active' : ''}`}
                href={`#${item.page}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.page);
                }}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {item.badge ? (
                  <b className={`nav-count ${item.badgeClass || ''}`}>{item.badge}</b>
                ) : null}
              </a>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="help-card">
          <span className="help-icon">
            <Icon name="headphones" />
          </span>
          <div>
            <strong>Need a hand?</strong>
            <small>Talk to support</small>
          </div>
          <Icon name="arrow-up-right" />
        </div>
        <button
          className="profile-mini"
          type="button"
          onClick={() => triggerAction('switch-role')}
        >
          <span className="avatar avatar-user">{user.initials}</span>
          <span>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
          <Icon name="more-horizontal" />
        </button>
      </div>
    </aside>
  );
}
