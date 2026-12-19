'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  equipmentList,
  farmers,
  formatMoney,
  navPages,
  roleUsers,
} from '@/data/mockData';
import type { AdminPageKey, RoleKey } from '@/types';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { StatusPill } from './StatusPill';

export function Overlays() {
  const {
    role,
    shared,
    bookingModalOpen,
    setBookingModalOpen,
    roleSwitcherOpen,
    setRoleSwitcherOpen,
    commandPaletteOpen,
    setCommandPaletteOpen,
    drawer,
    closeDrawer,
    toasts,
    dismissToast,
    switchRole,
    navigate,
    addBooking,
    toast,
    triggerAction,
  } = useApp();

  const [commandQuery, setCommandQuery] = useState('');
  const commandInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setCommandQuery('');
      setTimeout(() => commandInputRef.current?.focus(), 0);
    }
  }, [commandPaletteOpen]);

  const handleBookingSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    addBooking({
      id: `BK-${Math.floor(Math.random() * 900 + 2400)}`,
      farmer: 'Ramesh Patel',
      village: 'Boriavi',
      field: 'North Field',
      equipment: 'Mahindra 575 DI',
      operator: 'Unassigned',
      date: '20 Mar 2024',
      time: 'Morning · 08:00 – 12:00',
      area: 4.5,
      amount: 12500,
      status: 'Pending',
      verified: false,
    });
    setBookingModalOpen(false);
    toast('Booking created and added to the shared schedule.');
    navigate('bookings');
  };

  const commandResults = (Object.entries(navPages) as Array<[AdminPageKey, string]>)
    .filter(([, label]) => label.toLowerCase().includes(commandQuery.toLowerCase()))
    .slice(0, 8);

  const farmerData = drawer?.type === 'farmer' ? farmers.find((x) => x.id === drawer.id) : null;
  const equipmentData =
    drawer?.type === 'equipment' ? equipmentList.find((x) => x.id === drawer.id) : null;
  const bookingData =
    drawer?.type === 'booking' ? shared.bookings.find((x) => x.id === drawer.id) : null;

  return (
    <>
      <div className="toast-region" id="toastRegion" aria-live="polite">
        {toasts.map((item) => (
          <div className={`toast ${item.tone}`} key={item.id}>
            <Icon name={item.tone === 'success' ? 'circle-check' : 'info'} />
            <span>{item.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismissToast(item.id)}>
              <Icon name="x" />
            </button>
          </div>
        ))}
      </div>

      {bookingModalOpen ? (
        <>
          <div
            className="modal-backdrop"
            onClick={() => setBookingModalOpen(false)}
          />
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bookingModalTitle"
          >
            <div className="modal-header">
              <div>
                <p className="eyebrow-label">Operations</p>
                <h2 id="bookingModalTitle">Create new booking</h2>
                <p>Capture the job details and we’ll find the best available machine.</p>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setBookingModalOpen(false)}
              >
                <Icon name="x" />
              </button>
            </div>
            <form onSubmit={handleBookingSubmit}>
              <div className="form-grid">
                <label>
                  Farmer
                  <select required defaultValue="">
                    <option value="">Select farmer</option>
                    {farmers.map((f) => (
                      <option key={f.id}>
                        {f.name} · {f.village}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Registered field
                  <select required defaultValue="">
                    <option value="">Select field</option>
                    <option>North Field · 4.5 acres</option>
                    <option>Canal Road Field · 6 acres</option>
                    <option>Plot 18 · 3 acres</option>
                  </select>
                </label>
                <label>
                  Equipment
                  <select required defaultValue="">
                    <option value="">Select equipment</option>
                    {equipmentList
                      .filter((e) => e.status === 'Available')
                      .map((e) => (
                        <option key={e.id}>
                          {e.name} · {e.id}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Crop
                  <select required defaultValue="">
                    <option value="">Select crop</option>
                    <option>Wheat</option>
                    <option>Rice</option>
                    <option>Cotton</option>
                    <option>Groundnut</option>
                    <option>Maize</option>
                  </select>
                </label>
                <label>
                  Area in acres
                  <input type="number" min="0.1" step="0.1" placeholder="e.g. 4.5" required />
                </label>
                <label>
                  Preferred date
                  <input type="date" defaultValue="2024-03-20" required />
                </label>
                <label>
                  Preferred time
                  <select required>
                    <option>Morning · 08:00 – 12:00</option>
                    <option>Afternoon · 13:00 – 17:00</option>
                    <option>Evening · 17:00 – 19:00</option>
                  </select>
                </label>
                <label>
                  Estimated rental cost
                  <div className="cost-input">
                    ₹ <strong id="estimatedCost">12,500</strong>
                    <small>incl. operator</small>
                  </div>
                </label>
              </div>
              <label className="full-label">
                Additional notes
                <textarea rows={3} placeholder="Anything the operator should know about the field..." />
              </label>
              <div className="form-footer">
                <span>
                  <Icon name="info" /> You can edit assignment details later from the schedule.
                </span>
                <div>
                  <button
                    type="button"
                    className="button outline-button"
                    onClick={() => setBookingModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="button primary-button" type="submit">
                    Create booking <Icon name="arrow-right" />
                  </button>
                </div>
              </div>
            </form>
          </section>
        </>
      ) : null}

      {roleSwitcherOpen ? (
        <section
          className="role-switcher"
          aria-label="Switch workspace role"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRoleSwitcherOpen(false);
          }}
        >
          <div className="role-switch-card">
            <div className="role-switch-heading">
              <h2>Switch demo workspace</h2>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setRoleSwitcherOpen(false)}
              >
                <Icon name="x" />
              </button>
            </div>
            <p>See the same booking lifecycle from each person’s point of view.</p>
            {(Object.entries(roleUsers) as Array<[RoleKey, (typeof roleUsers)[RoleKey]]>).map(
              ([key, user]) => (
                <button
                  key={key}
                  className="role-option"
                  type="button"
                  onClick={() => switchRole(key)}
                >
                  <Avatar initials={user.initials} extra={key === 'admin' ? 'avatar-user' : 'avatar-soft'} />
                  <span>
                    <strong>{user.label} workspace</strong>
                    <small>
                      {user.name} · {user.subtitle}
                    </small>
                  </span>
                  <Icon name={role === key ? 'check-circle-2' : 'arrow-right'} />
                </button>
              ),
            )}
          </div>
        </section>
      ) : null}

      {drawer ? (
        <aside className="detail-drawer" aria-labelledby="drawerTitle">
          <div className="drawer-header">
            <div>
              <p className="eyebrow-label">
                {drawer.type === 'farmer'
                  ? 'Farmer profile'
                  : drawer.type === 'equipment'
                    ? 'Equipment details'
                    : drawer.type === 'invoice'
                      ? 'Invoice details'
                      : 'Shared booking lifecycle'}
              </p>
              <h2 id="drawerTitle">
                {drawer.type === 'farmer'
                  ? farmerData?.name
                  : drawer.type === 'equipment'
                    ? equipmentData?.name
                    : drawer.id}
              </h2>
            </div>
            <button className="icon-button" type="button" aria-label="Close" onClick={closeDrawer}>
              <Icon name="x" />
            </button>
          </div>

          {drawer.type === 'farmer' && farmerData ? (
            <>
              <div className="drawer-profile">
                <Avatar initials={farmerData.initials} extra="avatar-large avatar-soft" />
                <div>
                  <strong>{farmerData.name}</strong>
                  <span>{farmerData.phone}</span>
                  <span>
                    {farmerData.village} village · {farmerData.id}
                  </span>
                </div>
                <StatusPill status={farmerData.status} />
              </div>
              <div className="drawer-stats">
                <div>
                  <small>Registered fields</small>
                  <strong>{farmerData.fields}</strong>
                </div>
                <div>
                  <small>Total bookings</small>
                  <strong>{farmerData.bookings}</strong>
                </div>
                <div>
                  <small>Outstanding</small>
                  <strong>{formatMoney(farmerData.balance)}</strong>
                </div>
              </div>
              <div className="drawer-section">
                <h3>Recent activity</h3>
                <div className="drawer-item">
                  <span className="activity-icon green">
                    <Icon name="calendar-check-2" />
                  </span>
                  <span>
                    <strong>Combine harvesting booked</strong>
                    <small>18 Mar 2024 · 12 acres</small>
                  </span>
                </div>
                <div className="drawer-item">
                  <span className="activity-icon blue">
                    <Icon name="banknote" />
                  </span>
                  <span>
                    <strong>Payment received</strong>
                    <small>₹8,500 · 12 Mar 2024</small>
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {drawer.type === 'equipment' && equipmentData ? (
            <>
              <div className="equipment-drawer-card">
                <span className="machine-icon large">
                  <Icon
                    name={
                      equipmentData.type === 'Tractor'
                        ? 'tractor'
                        : equipmentData.type === 'Seed Drill'
                          ? 'wheat'
                          : 'combine'
                    }
                  />
                </span>
                <div>
                  <strong>{equipmentData.type}</strong>
                  <small>
                    {equipmentData.model} · {equipmentData.reg}
                  </small>
                </div>
                <StatusPill status={equipmentData.status} />
              </div>
              <div className="drawer-stats">
                <div>
                  <small>Engine hours</small>
                  <strong>{equipmentData.hours}</strong>
                </div>
                <div>
                  <small>Utilisation</small>
                  <strong>{equipmentData.utilization}</strong>
                </div>
                <div>
                  <small>Revenue YTD</small>
                  <strong>{equipmentData.revenue}</strong>
                </div>
              </div>
              <div className="drawer-section">
                <h3>Service history</h3>
                <div className="timeline-item">
                  <span />
                  <div>
                    <strong>Scheduled maintenance</strong>
                    <small>Due {equipmentData.due}</small>
                  </div>
                </div>
                <div className="timeline-item">
                  <span />
                  <div>
                    <strong>Oil and filter change</strong>
                    <small>{equipmentData.last}</small>
                  </div>
                </div>
                <div className="timeline-item">
                  <span />
                  <div>
                    <strong>Tyre inspection</strong>
                    <small>05 Dec 2023</small>
                  </div>
                </div>
              </div>
              <button
                className="button primary-button full-button"
                type="button"
                onClick={() => {
                  closeDrawer();
                  triggerAction('schedule-service');
                }}
              >
                Schedule service <Icon name="arrow-right" />
              </button>
            </>
          ) : null}

          {drawer.type === 'invoice' ? (
            <>
              <div className="invoice-preview">
                <div className="invoice-brand">
                  <span className="brand-mark">
                    <span />
                    <span />
                    <span />
                  </span>
                  <strong>KrishiFleet</strong>
                </div>
                <p>Dharti Agri Rentals · Invoice {drawer.id}</p>
                <hr />
                <div className="invoice-lines">
                  <span>
                    Equipment rental charge <b>₹12,500</b>
                  </span>
                  <span>
                    Operator service <b>Included</b>
                  </span>
                  <span className="invoice-total">
                    Total due <b>₹12,500</b>
                  </span>
                </div>
                <div className="invoice-status">
                  <StatusPill status="Pay after harvest" />
                  <span>Due after crop sale</span>
                </div>
              </div>
              <button
                className="button outline-button full-button"
                type="button"
                onClick={() => {
                  closeDrawer();
                  triggerAction('download-invoice');
                }}
              >
                <Icon name="download" /> Download invoice
              </button>
            </>
          ) : null}

          {drawer.type === 'booking' && bookingData ? (
            <>
              <div className="drawer-profile">
                <span className="machine-icon large">
                  <Icon name="tractor" />
                </span>
                <div>
                  <strong>{bookingData.farmer}</strong>
                  <span>
                    {bookingData.village} · {bookingData.field}
                  </span>
                  <span>{bookingData.equipment}</span>
                </div>
                <StatusPill status={bookingData.status} />
              </div>
              <div className="drawer-stats">
                <div>
                  <small>Area</small>
                  <strong>{bookingData.area} ac</strong>
                </div>
                <div>
                  <small>Amount</small>
                  <strong>{formatMoney(bookingData.amount)}</strong>
                </div>
                <div>
                  <small>Operator</small>
                  <strong>{bookingData.operator}</strong>
                </div>
              </div>
              <div className="drawer-section">
                <h3>Next handoff</h3>
                <div className="drawer-item">
                  <span className="activity-icon blue">
                    <Icon name="radio" />
                  </span>
                  <span>
                    <strong>Operator execution</strong>
                    <small>Start the job, record hours and submit field evidence.</small>
                  </span>
                </div>
                <div className="drawer-item">
                  <span className="activity-icon green">
                    <Icon name="circle-check" />
                  </span>
                  <span>
                    <strong>Farmer verification</strong>
                    <small>Completion confirmation unlocks the final invoice.</small>
                  </span>
                </div>
              </div>
            </>
          ) : null}

          <div className="drawer-footer">
            <button className="button outline-button" type="button" onClick={closeDrawer}>
              Close
            </button>
            {drawer.type === 'booking' && bookingData ? (
              <button
                className="button primary-button"
                type="button"
                onClick={() => {
                  closeDrawer();
                  triggerAction('confirm-booking', bookingData.id);
                }}
              >
                Confirm booking
              </button>
            ) : (
              <button
                className="button primary-button"
                type="button"
                onClick={() => {
                  closeDrawer();
                  triggerAction('edit-record');
                }}
              >
                Edit <Icon name="arrow-right" />
              </button>
            )}
          </div>
        </aside>
      ) : null}

      {commandPaletteOpen ? (
        <div
          className="command-palette"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCommandPaletteOpen(false);
          }}
        >
          <div className="command-box">
            <div className="command-search">
              <Icon name="search" />
              <input
                ref={commandInputRef}
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Jump to a page or action..."
              />
            </div>
            <div className="command-results">
              {commandResults.length > 0 ? (
                commandResults.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setCommandPaletteOpen(false);
                      navigate(key);
                    }}
                  >
                    <Icon name={key === 'dashboard' ? 'layout-dashboard' : 'arrow-up-right'} />
                    <span>{label}</span>
                    <kbd>↵</kbd>
                  </button>
                ))
              ) : (
                <p className="command-empty">No matching pages</p>
              )}
            </div>
            <small>Use ↑ ↓ to navigate · Enter to select · Esc to close</small>
          </div>
        </div>
      ) : null}
    </>
  );
}
