'use client';

import { useApp } from '@/context/AppContext';
import { Icon } from '../Icon';
import { RevenueChart } from '../RevenueChart';

const utilizations = [
  ['Combine harvesters', '92%', 'green'],
  ['Tractors', '81%', 'blue'],
  ['Seed drills', '68%', 'purple'],
  ['Straw reapers', '43%', 'amber'],
];

const villages = [
  ['Boriavi', '₹68,400', '24%'],
  ['Vaso', '₹54,200', '19%'],
  ['Nadiad', '₹46,850', '16%'],
  ['Dabhan', '₹32,600', '11%'],
  ['Piplag', '₹28,900', '10%'],
];

export function AnalyticsView() {
  const { triggerAction } = useApp();

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow-label">Insights</p>
          <h1>Analytics &amp; Reports</h1>
          <p className="page-subtitle">
            Understand what’s driving growth across your fleet and villages.
          </p>
        </div>
        <div className="heading-actions">
          <button
            className="button outline-button"
            type="button"
            onClick={() => triggerAction('export')}
          >
            <Icon name="download" /> Export CSV
          </button>
          <button
            className="button primary-button"
            type="button"
            onClick={() => triggerAction('export-pdf')}
          >
            <Icon name="file-down" /> Export PDF
          </button>
        </div>
      </div>

      <div className="analytics-grid">
        <div className="panel analytics-large">
          <div className="panel-heading">
            <div>
              <h2>Revenue performance</h2>
              <p>Revenue and collections by month</p>
            </div>
            <div className="segmented-control">
              <button className="selected" type="button">
                Monthly
              </button>
              <button type="button">Seasonal</button>
            </div>
          </div>
          <RevenueChart />
        </div>

        <div className="panel utilization-panel">
          <div className="panel-heading">
            <div>
              <h2>Fleet utilisation</h2>
              <p>By equipment category</p>
            </div>
          </div>
          <div className="utilization-list">
            {utilizations.map(([name, pct, tone]) => (
              <div key={name}>
                <div>
                  <span>{name}</span>
                  <strong>{pct}</strong>
                </div>
                <div className="progress-track">
                  <span className={tone} style={{ width: pct }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel village-panel">
          <div className="panel-heading">
            <div>
              <h2>Revenue by village</h2>
              <p>Top performing service areas</p>
            </div>
            <button className="text-button" type="button">
              View report <Icon name="arrow-up-right" />
            </button>
          </div>
          <div className="village-list">
            {villages.map(([name, rev, share]) => (
              <div key={name}>
                <span className="village-rank">{name[0]}</span>
                <span>
                  <strong>{name}</strong>
                  <small>Last 30 days</small>
                </span>
                <b>{rev}</b>
                <small>{share}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="panel expense-panel">
          <div className="panel-heading">
            <div>
              <h2>Operating expenses</h2>
              <p>Month-to-date breakdown</p>
            </div>
          </div>
          <div className="expense-donut">
            <div>
              <strong>₹1.12L</strong>
              <span>Total expenses</span>
            </div>
          </div>
          <div className="expense-legend">
            <span>
              <i className="legend-dot blue" />
              Fuel <b>₹48,200</b>
            </span>
            <span>
              <i className="legend-dot amber" />
              Maintenance <b>₹32,400</b>
            </span>
            <span>
              <i className="legend-dot purple" />
              Operators <b>₹31,600</b>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
