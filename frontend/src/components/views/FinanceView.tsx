'use client';

import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { farmers, formatMoney, getInitials, invoices, jobs } from '@/data/mockData';
import { Icon } from '../Icon';

const invoiceTabs = [
  { id: 'all', label: 'All Invoices', count: null },
  { id: 'draft', label: 'Draft', count: 3 },
  { id: 'unpaid', label: 'Unpaid', count: 4 },
] as const;

export function FinanceView({ type = 'payments' }: { type?: 'payments' | 'invoices' | 'khata' }) {
  const { liveInvoices, liveFarmers, navigate, triggerAction } = useApp();
  const displayInvoices = liveInvoices && liveInvoices.length > 0 ? liveInvoices : invoices;
  const displayFarmers = liveFarmers && liveFarmers.length > 0 ? liveFarmers : farmers;
  const [activeTab, setActiveTab] = useState<'all' | 'draft' | 'unpaid'>('unpaid');
  const [selectedId, setSelectedId] = useState<string>(displayInvoices[0].id);
  const [search, setSearch] = useState('');

  const title =
    type === 'khata' ? 'Digital Khata' : type === 'invoices' ? 'Invoices' : 'Payments';

  const filtered = displayInvoices.filter((inv) => {
    const matchesSearch =
      !search.trim() ||
      `${inv.id} ${inv.farmer} ${inv.job}`.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === 'draft') return inv.status === 'Pending';
    if (activeTab === 'unpaid') return inv.status !== 'Paid';
    return true;
  });

  const selectedInvoice =
    filtered.find((inv) => inv.id === selectedId) || filtered[0] || displayInvoices[0];
  const selectedIndex = displayInvoices.findIndex((inv) => inv.id === selectedInvoice.id);
  const selectedFarmer = displayFarmers[selectedIndex >= 0 ? selectedIndex % displayFarmers.length : 0] || displayFarmers[0];
  const selectedJob = jobs[selectedIndex >= 0 ? selectedIndex : 0];

  const rentalPart = Math.round(selectedInvoice.amount * 0.65);
  const operatorPart = Math.round(selectedInvoice.amount * 0.2);
  const fuelPart = selectedInvoice.amount - rentalPart - operatorPart;

  return (
    <section className="obs-page">
      <div className="obs-page-header">
        <div className="obs-title-row">
          <button
            className="obs-circle-btn obs-back-btn"
            type="button"
            aria-label="Back to dashboard"
            onClick={() => navigate('dashboard')}
          >
            <Icon name="chevron-left" />
          </button>
          <h1>{title}</h1>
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
            onClick={() => triggerAction(type === 'invoices' ? 'new-invoice' : 'record-payment')}
          >
            <Icon name="plus" />
            <span>{type === 'invoices' ? 'Create an invoice' : 'Record payment'}</span>
          </button>
        </div>
      </div>

      {/* Dark Hero Bento Row */}
      <div className="obs-hero-grid">
        <div className="obs-card obs-hero-metrics">
          <div className="obs-metrics-top">
            <div className="obs-metric-block">
              <span className="obs-label">Overdue</span>
              <strong className="obs-big-num">
                <span className="obs-currency">₹</span>31,211<small>.00</small>
              </strong>
            </div>
            <div className="obs-metric-block">
              <span className="obs-label">Due within next month</span>
              <strong className="obs-big-num">
                <span className="obs-currency">₹</span>1,42,800<small>.00</small>
              </strong>
            </div>
            <div className="obs-metric-block">
              <span className="obs-label">Average time to get paid</span>
              <strong className="obs-big-num">
                12 <small className="obs-unit">days</small>
              </strong>
            </div>
          </div>

          <div className="obs-timeline-row">
            <div className="obs-timeline-seg seg-1">
              <div className="obs-timeline-months">
                <span>Sep</span>
                <span>Oct</span>
              </div>
              <div className="obs-striped-track">
                <span className="obs-striped-fill" style={{ width: '92%' }} />
              </div>
              <div className="obs-avatar-stack">
                {farmers.slice(0, 5).map((f) => (
                  <span key={f.id} className="obs-stack-dot" title={f.name}>
                    {f.initials}
                  </span>
                ))}
              </div>
            </div>

            <div className="obs-timeline-seg seg-2">
              <div className="obs-timeline-months">
                <span>Nov</span>
              </div>
              <div className="obs-striped-track">
                <span className="obs-striped-fill" style={{ width: '44%' }} />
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
                <span>Dec</span>
              </div>
              <div className="obs-striped-track">
                <span className="obs-striped-fill" style={{ width: '18%' }} />
              </div>
              <div className="obs-avatar-stack">
                {farmers.slice(3, 5).map((f) => (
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
              <span className="obs-label">Available for Instant Payout</span>
              <div className="obs-payout-value">
                <strong className="obs-big-num">
                  <span className="obs-currency">₹</span>2,14,390<small>.00</small>
                </strong>
                <span className="obs-tag-dark">Expects</span>
              </div>
            </div>
            <button
              className="obs-circle-btn"
              type="button"
              aria-label="Open analytics"
              onClick={() => navigate('analytics')}
            >
              <Icon name="arrow-up-right" />
            </button>
          </div>

          <div className="obs-payout-channels">
            <div className="obs-channel-tile">
              <small>•4443</small>
              <span>Bank</span>
            </div>
            <div className="obs-channel-tile lime">
              <small>#177210</small>
              <span>UPI</span>
            </div>
            <div className="obs-channel-tile">
              <small>#711221</small>
              <span>Khata</span>
            </div>
            <button
              className="obs-white-pill"
              type="button"
              onClick={() => triggerAction('record-payment')}
            >
              Pay out now
            </button>
          </div>
        </div>
      </div>

      {/* Active Filters Bar */}
      <div className="obs-filters-bar">
        <div className="obs-filters-label">
          <span>Active filters</span>
          <b className="obs-filter-count">2</b>
        </div>
        <select className="obs-filter-select" aria-label="Filter by farmer" defaultValue="all">
          <option value="all">All farmers</option>
          {farmers.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select className="obs-filter-select" aria-label="Filter by status" defaultValue="all">
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="partial">Partially paid</option>
          <option value="paid">Paid</option>
        </select>
        <button className="obs-filter-pill-btn" type="button">
          <span>March 2024</span>
          <Icon name="calendar-days" />
        </button>
        <button className="obs-filter-pill-btn" type="button">
          <span>April 2024</span>
          <Icon name="calendar-days" />
        </button>
        <label className="obs-filter-search">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Enter invoice #"
          />
          <Icon name="search" />
        </label>
      </div>

      {/* High-Contrast White Bottom Sheet */}
      <div className="obs-white-sheet">
        <div className="obs-sheet-notch">
          {invoiceTabs.map((tab) => {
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
          <h2>
            {activeTab === 'all'
              ? 'All Invoices'
              : activeTab === 'draft'
                ? 'Draft Invoices'
                : 'Unpaid Invoices'}
          </h2>
          <div className="obs-sheet-tools">
            <button
              className="obs-sheet-icon-btn"
              type="button"
              aria-label="Export CSV"
              onClick={() => triggerAction('export')}
            >
              <Icon name="download" />
            </button>
            <button
              className="obs-sheet-icon-btn"
              type="button"
              aria-label="More options"
              onClick={() => triggerAction('filters')}
            >
              <Icon name="ellipsis" />
            </button>
          </div>
        </div>

        <div className="obs-sheet-split">
          {/* Left selectable list */}
          <div className="obs-list-col">
            {filtered.map((inv, idx) => {
              const isSelected = inv.id === selectedInvoice.id;
              const pillLabel =
                inv.status === 'Pay after harvest'
                  ? 'Harvest'
                  : inv.status === 'Partially paid'
                    ? 'Partial'
                    : inv.status;
              return (
                <button
                  key={inv.id}
                  type="button"
                  className={`obs-list-row ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedId(inv.id)}
                >
                  <span className="obs-row-avatar">{getInitials(inv.farmer)}</span>
                  <span className="obs-row-meta">
                    <strong># {inv.id.replace('INV-', '')}</strong>
                    <small>In {(idx + 1) * 3} days · {inv.farmer}</small>
                  </span>
                  <span className={`obs-row-pill ${isSelected ? 'on-dark' : ''}`}>
                    {pillLabel}
                  </span>
                  <span className="obs-row-amount">{formatMoney(inv.amount)}.00</span>
                </button>
              );
            })}
          </div>

          {/* Right dark obsidian detail card */}
          <div className="obs-detail-card">
            <div className="obs-detail-top">
              <div>
                <span className="obs-label">Invoice details</span>
                <div className="obs-detail-id-row">
                  <strong># {selectedInvoice.id.replace('INV-', '')}</strong>
                  <span className="obs-tag-dark">{selectedInvoice.status}</span>
                </div>
              </div>
              <div>
                <span className="obs-label">Equipment</span>
                <div className="obs-detail-company">
                  <Icon name="tractor" />
                  <strong>{selectedJob?.equipment || 'Mahindra 575 DI'}</strong>
                </div>
              </div>
              <div>
                <span className="obs-label">Customer</span>
                <div className="obs-detail-customer">
                  <span className="obs-row-avatar sm">{selectedFarmer.initials}</span>
                  <span>
                    <strong>{selectedInvoice.farmer}</strong>
                    <small>{selectedFarmer.village} · {selectedFarmer.id}</small>
                  </span>
                </div>
              </div>
            </div>

            <div className="obs-detail-tiles">
              <div className="obs-inner-tile">
                <div className="obs-inner-tile-top">
                  <strong>{formatMoney(rentalPart)}</strong>
                  <Icon name="arrow-up-right" />
                </div>
                <small>Equipment Rental</small>
              </div>
              <div className="obs-inner-tile">
                <div className="obs-inner-tile-top">
                  <strong>{formatMoney(operatorPart)}</strong>
                  <Icon name="arrow-up-right" />
                </div>
                <small>Operator Service</small>
              </div>
              <div className="obs-inner-tile">
                <div className="obs-inner-tile-top">
                  <strong>{formatMoney(fuelPart)}</strong>
                  <Icon name="arrow-up-right" />
                </div>
                <small>Fuel &amp; Dispatch</small>
              </div>
              <button
                className="obs-inner-tile obs-add-tile"
                type="button"
                aria-label="Add line item"
                onClick={() => triggerAction('new-invoice')}
              >
                <Icon name="plus" />
              </button>
            </div>

            <div className="obs-detail-footer">
              <div className="obs-detail-totals">
                <div>
                  <span className="obs-label">Sub Total</span>
                  <strong>{formatMoney(selectedInvoice.amount)}.00</strong>
                </div>
                <div>
                  <span className="obs-label">Total</span>
                  <strong>{formatMoney(selectedInvoice.amount)}.00</strong>
                </div>
                <div>
                  <span className="obs-label">Balance Due</span>
                  <strong>
                    {selectedInvoice.status === 'Paid' ? '₹0.00' : `${formatMoney(selectedInvoice.amount)}.00`}
                  </strong>
                </div>
              </div>
              <div className="obs-detail-cta">
                <button
                  className="obs-circle-btn"
                  type="button"
                  aria-label="Download invoice"
                  onClick={() => triggerAction('download-invoice')}
                >
                  <Icon name="download" />
                </button>
                <button
                  className="obs-circle-btn"
                  type="button"
                  aria-label="Edit invoice"
                  onClick={() => triggerAction('edit-record')}
                >
                  <Icon name="sliders-horizontal" />
                </button>
                <button
                  className="obs-lime-pill"
                  type="button"
                  onClick={() => triggerAction('record-payment')}
                >
                  Pay out now
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
