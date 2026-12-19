'use client';

import { useApp } from '@/context/AppContext';
import { farmers, formatMoney } from '@/data/mockData';
import { Avatar } from '../Avatar';
import { Icon } from '../Icon';
import { StatusPill } from '../StatusPill';

export function FarmersView() {
  const { liveFarmers, liveDashboard, openDrawer, triggerAction } = useApp();
  const displayFarmers = liveFarmers && liveFarmers.length > 0 ? liveFarmers : farmers;
  const totalFarmersCount = liveDashboard ? liveDashboard.farmers.totalRegistered : 1204;
  const totalOutstanding = liveDashboard ? liveDashboard.financials.totalOutstandingDues : 142800;

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow-label">Management</p>
          <h1>Farmers</h1>
          <p className="page-subtitle">Manage your farmer network, fields and account balances.</p>
        </div>
        <button
          className="button primary-button"
          type="button"
          onClick={() => triggerAction('add-farmer')}
        >
          <Icon name="plus" /> Add farmer
        </button>
      </div>

      <div className="farmer-metrics">
        <div className="metric-chip">
          <span className="summary-icon green">
            <Icon name="users" />
          </span>
          <div>
            <small>Total farmers</small>
            <strong>{totalFarmersCount.toLocaleString('en-IN')}</strong>
          </div>
        </div>
        <div className="metric-chip">
          <span className="summary-icon blue">
            <Icon name="map" />
          </span>
          <div>
            <small>Registered fields</small>
            <strong>2,846</strong>
          </div>
        </div>
        <div className="metric-chip">
          <span className="summary-icon amber">
            <Icon name="sprout" />
          </span>
          <div>
            <small>Total cultivable area</small>
            <strong>8,420 ac</strong>
          </div>
        </div>
        <div className="metric-chip">
          <span className="summary-icon red">
            <Icon name="wallet-cards" />
          </span>
          <div>
            <small>Total outstanding</small>
            <strong>{formatMoney(totalOutstanding)}</strong>
          </div>
        </div>
      </div>

      <div className="panel data-panel">
        <div className="filter-toolbar">
          <label className="table-search">
            <Icon name="search" />
            <input id="farmerSearch" placeholder="Search by name, village or mobile..." />
          </label>
          <button
            className="button outline-button"
            type="button"
            onClick={() => triggerAction('filters')}
          >
            <Icon name="sliders-horizontal" /> Filters
          </button>
          <button
            className="button outline-button"
            type="button"
            onClick={() => triggerAction('export')}
          >
            <Icon name="download" /> Export
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Farmer</th>
                <th>Mobile</th>
                <th>Village</th>
                <th>Registered fields</th>
                <th>Total bookings</th>
                <th>Outstanding</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {displayFarmers.map((f) => (
                <tr key={f.id} data-farmer={f.id}>
                  <td>
                    <div className="person-cell">
                      <Avatar initials={f.initials} extra="avatar-soft" />
                      <span>
                        <strong>{f.name}</strong>
                        <small>{f.id}</small>
                      </span>
                    </div>
                  </td>
                  <td>{f.phone}</td>
                  <td>{f.village}</td>
                  <td>
                    <strong>{f.fields}</strong> fields
                  </td>
                  <td>{f.bookings}</td>
                  <td>
                    <strong className={f.balance ? 'debt' : 'paid'}>
                      {f.balance ? formatMoney(f.balance) : 'Settled'}
                    </strong>
                  </td>
                  <td>
                    <StatusPill status={f.status} />
                  </td>
                  <td>
                    <button
                      className="row-menu icon-button"
                      type="button"
                      aria-label="Open farmer details"
                      onClick={() => openDrawer('farmer', f.id)}
                    >
                      <Icon name="ellipsis" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <span>
            Showing <strong>1–{displayFarmers.length}</strong> of {totalFarmersCount.toLocaleString('en-IN')} farmers
          </span>
          <div>
            <button className="icon-button" type="button">
              <Icon name="chevron-left" />
            </button>
            <button className="page-number selected" type="button">
              1
            </button>
            <button className="page-number" type="button">
              2
            </button>
            <button className="page-number" type="button">
              3
            </button>
            <button className="icon-button" type="button">
              <Icon name="chevron-right" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
