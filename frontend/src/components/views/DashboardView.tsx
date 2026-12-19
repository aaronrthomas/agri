'use client';

import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { farmers, formatMoney, getInitials } from '@/data/mockData';
import type { TimeRange } from '@/types';
import { Icon } from '../Icon';

const jobTabs = [
  { id: 'all', label: 'All Jobs', count: null },
  { id: 'scheduled', label: 'Scheduled', count: 1 },
  { id: 'progress', label: 'In Progress', count: 2 },
] as const;

const ranges: TimeRange[] = ['This week', 'This month', 'This year'];

export function DashboardView() {
  const { sharedJobs, liveDashboard, liveFarmers, timeRange, setTimeRange, navigate, triggerAction } = useApp();
  const displayFarmers = liveFarmers && liveFarmers.length > 0 ? liveFarmers : farmers;
  const totalRevenue = liveDashboard ? liveDashboard.financials.totalRevenue : 284650;
  const totalOutstanding = liveDashboard ? liveDashboard.financials.totalOutstandingDues : 142800;
  const activeJobsCount = liveDashboard ? liveDashboard.bookings.pending : 24;
  const totalFleet = liveDashboard ? liveDashboard.equipment.total : 17;
  const availableFleet = liveDashboard ? liveDashboard.equipment.available : 9;
  const inUseFleet = liveDashboard ? liveDashboard.equipment.currentlyRented : 5;
  const maintFleet = liveDashboard ? liveDashboard.equipment.underMaintenance : 3;
  const availabilityPct = totalFleet > 0 ? Math.round((availableFleet / totalFleet) * 100) : 0;
  const totalFarmersCount = liveDashboard ? liveDashboard.farmers.totalRegistered : 1204;
  const [activeTab, setActiveTab] = useState<'all' | 'scheduled' | 'progress'>('all');
  const [selectedJobId, setSelectedJobId] = useState<string>(sharedJobs[0]?.id || 'BK-2481');
  const [search, setSearch] = useState('');

  const filtered = sharedJobs.filter((job) => {
    const matchesSearch =
      !search.trim() ||
      `${job.id} ${job.farmer} ${job.village} ${job.equipment}`
        .toLowerCase()
        .includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === 'scheduled') return job.status.toLowerCase() === 'scheduled';
    if (activeTab === 'progress') return job.status.toLowerCase() === 'in progress';
    return true;
  });

  const selectedJob = filtered.find((j) => j.id === selectedJobId) || filtered[0] || sharedJobs[0];

  return (
    <section className="obs-page">
      <div className="obs-page-header">
        <div className="obs-title-row">
          <button
            className="obs-circle-btn obs-back-btn"
            type="button"
            aria-label="Open command palette"
            onClick={() => navigate('schedule')}
          >
            <Icon name="layout-dashboard" />
          </button>
          <h1>Operations</h1>
        </div>
        <div className="obs-header-actions">
          <button
            className="obs-circle-btn"
            type="button"
            aria-label="Filters"
            onClick={() => triggerAction('filters')}
          >
            <Icon name="sliders-horizontal" />
          </button>
          <button
            className="obs-outline-pill"
            type="button"
            onClick={() => triggerAction('new-booking')}
          >
            <Icon name="plus" />
            <span>New booking</span>
          </button>
        </div>
      </div>

      {/* Dark Hero Bento Row */}
      <div className="obs-hero-grid">
        <div className="obs-card obs-hero-metrics">
          <div className="obs-metrics-top">
            <div className="obs-metric-block">
              <span className="obs-label">Total revenue</span>
              <strong className="obs-big-num">
                <span className="obs-currency">₹</span>{Math.round(totalRevenue).toLocaleString('en-IN')}<small>.00</small>
              </strong>
            </div>
            <div className="obs-metric-block">
              <span className="obs-label">Outstanding payments</span>
              <strong className="obs-big-num">
                <span className="obs-currency">₹</span>{Math.round(totalOutstanding).toLocaleString('en-IN')}<small>.00</small>
              </strong>
            </div>
            <div className="obs-metric-block">
              <span className="obs-label">Pending bookings</span>
              <strong className="obs-big-num">
                {activeJobsCount} <small className="obs-unit">jobs</small>
              </strong>
            </div>
          </div>

          <div className="obs-timeline-row">
            <div className="obs-timeline-seg seg-1">
              <div className="obs-timeline-months">
                <span>Tractors</span>
                <span>4 / 8</span>
              </div>
              <div className="obs-striped-track">
                <span className="obs-striped-fill" style={{ width: '58%' }} />
              </div>
              <div className="obs-avatar-stack">
                {displayFarmers.slice(0, 4).map((f) => (
                  <span key={f.id} className="obs-stack-dot" title={f.name}>
                    {f.initials}
                  </span>
                ))}
              </div>
            </div>

            <div className="obs-timeline-seg seg-2">
              <div className="obs-timeline-months">
                <span>Seed drills</span>
                <span>3 / 5</span>
              </div>
              <div className="obs-striped-track">
                <span className="obs-striped-fill" style={{ width: '68%' }} />
              </div>
              <div className="obs-avatar-stack">
                {farmers.slice(1, 4).map((f) => (
                  <span key={f.id} className="obs-stack-dot alt" title={f.name}>
                    {f.initials}
                  </span>
                ))}
              </div>
            </div>

            <div className="obs-timeline-seg seg-3">
              <div className="obs-timeline-months">
                <span>Harvesters</span>
                <span>1 / 2</span>
              </div>
              <div className="obs-striped-track">
                <span className="obs-striped-fill" style={{ width: '88%' }} />
              </div>
              <div className="obs-avatar-stack">
                {farmers.slice(2, 4).map((f) => (
                  <span key={f.id} className="obs-stack-dot" title={f.name}>
                    {f.initials}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="obs-card obs-payout-card">
          <div className="obs-payout-head">
            <div>
              <span className="obs-label">Fleet availability · {totalFleet} machines</span>
              <div className="obs-payout-value">
                <strong className="obs-big-num">
                  {availabilityPct}<small className="obs-unit">%</small>
                </strong>
                <span className="obs-tag-dark">+12.5%</span>
              </div>
            </div>
            <button
              className="obs-circle-btn"
              type="button"
              aria-label="Open fleet"
              onClick={() => navigate('equipment')}
            >
              <Icon name="arrow-up-right" />
            </button>
          </div>

          <div className="obs-payout-channels">
            <div className="obs-channel-tile">
              <small>{inUseFleet} units</small>
              <span>In use</span>
            </div>
            <div className="obs-channel-tile lime">
              <small>{availableFleet} units</small>
              <span>Available</span>
            </div>
            <div className="obs-channel-tile">
              <small>{maintFleet} units</small>
              <span>Service</span>
            </div>
            <button
              className="obs-white-pill"
              type="button"
              onClick={() => navigate('analytics')}
            >
              Reports
            </button>
          </div>
        </div>
      </div>

      {/* Active Filters Bar */}
      <div className="obs-filters-bar">
        <div className="obs-filters-label">
          <span>Active filters</span>
          <b className="obs-filter-count">3</b>
        </div>
        <div className="obs-range-pills">
          {ranges.map((r) => (
            <button
              key={r}
              type="button"
              className={`obs-filter-pill-btn ${timeRange === r ? 'selected' : ''}`}
              onClick={() => setTimeRange(r)}
            >
              {r}
            </button>
          ))}
        </div>
        <button
          className="obs-filter-pill-btn"
          type="button"
          onClick={() => navigate('farmers')}
        >
          <span>{totalFarmersCount.toLocaleString('en-IN')} farmers</span>
          <Icon name="users" />
        </button>
        <label className="obs-filter-search">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search job or farmer..."
          />
          <Icon name="search" />
        </label>
      </div>

      {/* High-Contrast White Bottom Sheet */}
      <div className="obs-white-sheet">
        <div className="obs-sheet-notch">
          {jobTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`obs-notch-tab ${active ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.label}</span>
                {tab.count !== null ? <b>{tab.count}</b> : null}
              </button>
            );
          })}
        </div>

        <div className="obs-sheet-header">
          <h2>Today’s Operations</h2>
          <div className="obs-sheet-tools">
            <button
              className="obs-sheet-icon-btn"
              type="button"
              aria-label="Open bookings"
              onClick={() => navigate('bookings')}
            >
              <Icon name="calendar-days" />
            </button>
            <button
              className="obs-sheet-icon-btn"
              type="button"
              aria-label="Open schedule"
              onClick={() => navigate('schedule')}
            >
              <Icon name="ellipsis" />
            </button>
          </div>
        </div>

        {selectedJob ? (
          <div className="obs-sheet-split">
            <div className="obs-list-col">
              {filtered.map((job) => {
                const isSelected = job.id === selectedJob.id;
                return (
                  <button
                    key={job.id}
                    type="button"
                    className={`obs-list-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedJobId(job.id)}
                  >
                    <span className="obs-row-avatar">{getInitials(job.farmer)}</span>
                    <span className="obs-row-meta">
                      <strong>{job.farmer}</strong>
                      <small>{job.village} · {job.id}</small>
                    </span>
                    <span className={`obs-row-pill ${isSelected ? 'on-dark' : ''}`}>
                      {job.status}
                    </span>
                    <span className="obs-row-amount">
                      {formatMoney(job.amount || 12500)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="obs-detail-card">
              <div className="obs-detail-top">
                <div>
                  <span className="obs-label">Booking details</span>
                  <div className="obs-detail-id-row">
                    <strong># {selectedJob.id.replace('BK-', '')}</strong>
                    <span className="obs-tag-dark">{selectedJob.status}</span>
                  </div>
                </div>
                <div>
                  <span className="obs-label">Equipment</span>
                  <div className="obs-detail-company">
                    <Icon name="tractor" />
                    <strong>{selectedJob.equipment}</strong>
                  </div>
                </div>
                <div>
                  <span className="obs-label">Farmer</span>
                  <div className="obs-detail-customer">
                    <span className="obs-row-avatar sm">{getInitials(selectedJob.farmer)}</span>
                    <span>
                      <strong>{selectedJob.farmer}</strong>
                      <small>{selectedJob.village} · {selectedJob.field || 'North Field'}</small>
                    </span>
                  </div>
                </div>
              </div>

              <div className="obs-detail-tiles">
                <div className="obs-inner-tile">
                  <div className="obs-inner-tile-top">
                    <strong>{selectedJob.area}</strong>
                    <Icon name="maximize-2" />
                  </div>
                  <small>Field area</small>
                </div>
                <div className="obs-inner-tile">
                  <div className="obs-inner-tile-top">
                    <strong>{selectedJob.time.split('–')[0].trim()}</strong>
                    <Icon name="clock-3" />
                  </div>
                  <small>Scheduled slot</small>
                </div>
                <div className="obs-inner-tile">
                  <div className="obs-inner-tile-top">
                    <strong>{selectedJob.operator.split(' ')[0]}</strong>
                    <Icon name="user-round-cog" />
                  </div>
                  <small>Assigned operator</small>
                </div>
                <button
                  className="obs-inner-tile obs-add-tile"
                  type="button"
                  aria-label="New booking"
                  onClick={() => triggerAction('new-booking')}
                >
                  <Icon name="plus" />
                </button>
              </div>

              <div className="obs-detail-footer">
                <div className="obs-detail-totals">
                  <div>
                    <span className="obs-label">Village</span>
                    <strong>{selectedJob.village}</strong>
                  </div>
                  <div>
                    <span className="obs-label">Date</span>
                    <strong>{selectedJob.date || '18 Mar 2024'}</strong>
                  </div>
                  <div>
                    <span className="obs-label">Estimated</span>
                    <strong>{formatMoney(selectedJob.amount || 12500)}</strong>
                  </div>
                </div>
                <div className="obs-detail-cta">
                  <button
                    className="obs-circle-btn"
                    type="button"
                    aria-label="Open schedule"
                    onClick={() => navigate('schedule')}
                  >
                    <Icon name="calendar-range" />
                  </button>
                  <button
                    className="obs-circle-btn"
                    type="button"
                    aria-label="View invoices"
                    onClick={() => navigate('invoices')}
                  >
                    <Icon name="receipt-text" />
                  </button>
                  <button
                    className="obs-lime-pill"
                    type="button"
                    onClick={() => triggerAction('confirm-booking', selectedJob.id)}
                  >
                    Confirm job
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
