'use client';

import { useApp } from '@/context/AppContext';
import { genericPageConfigs, navPages } from '@/data/mockData';
import type { AdminPageKey } from '@/types';
import { Icon } from '../Icon';

export function GenericView({ page }: { page: AdminPageKey }) {
  const { triggerAction } = useApp();
  const config = genericPageConfigs[page] || [
    navPages[page] || 'Module',
    'Manage your KrishiFleet workspace.',
    'layout-dashboard',
    '',
  ];

  const primaryLabel =
    page === 'maintenance'
      ? 'Schedule service'
      : page === 'operators'
        ? 'Add operator'
        : 'Create new';

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow-label">{page === 'settings' ? 'System' : 'Management'}</p>
          <h1>{config[0]}</h1>
          <p className="page-subtitle">{config[1]}</p>
        </div>
        <button
          className="button primary-button"
          type="button"
          onClick={() =>
            triggerAction(page === 'maintenance' ? 'schedule-service' : 'generic-action')
          }
        >
          <Icon name="plus" /> {primaryLabel}
        </button>
      </div>

      <div className="placeholder-hero panel">
        <div className="placeholder-icon">
          <Icon name={config[2]} />
        </div>
        <div>
          <span className="eyebrow-label">{config[3]}</span>
          <h2>{config[0]} workspace is ready</h2>
          <p>
            This module is connected to the same KrishiFleet design system. Start with a new
            record or explore the sample data to see how it fits your operation.
          </p>
          <button
            className="button outline-button"
            type="button"
            onClick={() => triggerAction('generic-action')}
          >
            Explore module <Icon name="arrow-right" />
          </button>
        </div>
      </div>

      <div className="placeholder-grid">
        <div className="panel skeleton-panel">
          <div className="panel-heading">
            <div>
              <h2>Quick overview</h2>
              <p>Key information at a glance</p>
            </div>
          </div>
          <div className="skeleton-lines">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="panel checklist-panel">
          <div className="panel-heading">
            <div>
              <h2>Next steps</h2>
              <p>Keep your operations moving</p>
            </div>
          </div>
          <div className="checklist">
            <label>
              <input type="checkbox" /> Review today’s schedule
            </label>
            <label>
              <input type="checkbox" /> Assign unallocated requests
            </label>
            <label>
              <input type="checkbox" /> Share report with owner
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
