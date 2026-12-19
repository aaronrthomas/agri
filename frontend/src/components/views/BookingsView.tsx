'use client';

import { useApp } from '@/context/AppContext';
import { formatMoney, getInitials } from '@/data/mockData';
import type { Job } from '@/types';
import { Avatar } from '../Avatar';
import { EmptyState } from '../EmptyState';
import { Icon } from '../Icon';
import { StatusPill } from '../StatusPill';

const statuses = ['all', 'Pending', 'Confirmed', 'Scheduled', 'In Progress', 'Completed', 'Cancelled'];

const extraBookings: Job[] = [
  {
    id: 'BK-2477',
    farmer: 'Mahesh Parmar',
    village: 'Dabhan',
    equipment: 'John Deere 5310',
    operator: 'Mohan Yadav',
    time: '10:00 – 13:00',
    area: '8 ac',
    status: 'Confirmed',
    color: 'blue',
  },
  {
    id: 'BK-2476',
    farmer: 'Jignesh Rathod',
    village: 'Boriavi',
    equipment: 'Kartar Straw Reaper',
    operator: '—',
    time: '16:00 – 18:00',
    area: '3 ac',
    status: 'Pending',
    color: 'amber',
  },
];

export function BookingsView() {
  const {
    sharedJobs,
    bookingFilter,
    setBookingFilter,
    bookingSearch,
    setBookingSearch,
    openDrawer,
    triggerAction,
  } = useApp();

  const filtered = sharedJobs
    .concat(extraBookings)
    .filter(
      (job) =>
        (bookingFilter === 'all' || job.status.toLowerCase() === bookingFilter.toLowerCase()) &&
        `${job.farmer} ${job.village} ${job.id}`.toLowerCase().includes(bookingSearch.toLowerCase()),
    );

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow-label">Operations</p>
          <h1>Bookings</h1>
          <p className="page-subtitle">Create, schedule and track every equipment rental.</p>
        </div>
        <button
          className="button primary-button"
          type="button"
          onClick={() => triggerAction('new-booking')}
        >
          <Icon name="plus" /> New booking
        </button>
      </div>

      <div className="booking-summary">
        <div>
          <span className="summary-icon amber">
            <Icon name="clock-3" />
          </span>
          <span>
            <small>Pending review</small>
            <strong>12</strong>
          </span>
        </div>
        <div>
          <span className="summary-icon blue">
            <Icon name="calendar-check-2" />
          </span>
          <span>
            <small>Confirmed today</small>
            <strong>8</strong>
          </span>
        </div>
        <div>
          <span className="summary-icon green">
            <Icon name="circle-check" />
          </span>
          <span>
            <small>Completed this week</small>
            <strong>46</strong>
          </span>
        </div>
        <div>
          <span className="summary-icon purple">
            <Icon name="indian-rupee" />
          </span>
          <span>
            <small>Booked value</small>
            <strong>₹1.86L</strong>
          </span>
        </div>
      </div>

      <div className="panel data-panel">
        <div className="filter-toolbar">
          <label className="table-search">
            <Icon name="search" />
            <input
              id="bookingSearch"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
              placeholder="Search farmer, village or booking ID..."
            />
          </label>
          <div className="filter-pills">
            {statuses.map((s) => (
              <button
                key={s}
                type="button"
                className={`filter-pill ${bookingFilter.toLowerCase() === s.toLowerCase() ? 'selected' : ''}`}
                onClick={() => setBookingFilter(s)}
              >
                {s === 'all' ? 'All bookings' : s}
              </button>
            ))}
          </div>
          <button
            className="button outline-button"
            type="button"
            onClick={() => triggerAction('filters')}
          >
            <Icon name="sliders-horizontal" /> Filters
          </button>
        </div>

        <div className="table-wrap">
          <table className="booking-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Farmer</th>
                <th>Equipment</th>
                <th>Preferred date</th>
                <th>Operator</th>
                <th>Status</th>
                <th>Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.length > 0 ? (
                filtered.map((job, i) => (
                  <tr key={job.id} data-booking-id={job.id}>
                    <td>
                      <strong className="linkish">{job.id}</strong>
                      <small>
                        Created {i + 1} day{i ? 's' : ''} ago
                      </small>
                    </td>
                    <td>
                      <div className="person-cell">
                        <Avatar initials={getInitials(job.farmer)} extra="avatar-soft" />
                        <span>
                          <strong>{job.farmer}</strong>
                          <small>{job.village}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <strong className="equipment-name">{job.equipment}</strong>
                      <small>{job.area}</small>
                    </td>
                    <td>
                      <strong>18 Mar 2024</strong>
                      <small>{job.time}</small>
                    </td>
                    <td>
                      {job.operator === '—' ? (
                        <span className="muted-text">Unassigned</span>
                      ) : (
                        <div className="operator-cell">
                          <Avatar initials={getInitials(job.operator)} extra="avatar-operator" />
                          <span>{job.operator}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusPill status={job.status} />
                    </td>
                    <td>
                      <strong>{formatMoney(12500 + i * 1800)}</strong>
                      <small>Pay after harvest</small>
                    </td>
                    <td>
                      <button
                        className="row-menu icon-button"
                        type="button"
                        aria-label="Open booking menu"
                        onClick={() => openDrawer('booking', job.id)}
                      >
                        <Icon name="ellipsis" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      title="No bookings found"
                      copy="Try changing your search or filter."
                      action={
                        <button
                          className="button outline-button"
                          type="button"
                          onClick={() => triggerAction('clear-booking-filter')}
                        >
                          Clear filters
                        </button>
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <span>
            Showing <strong>1–{filtered.length}</strong> of 117 bookings
          </span>
          <div>
            <button className="icon-button" type="button" aria-label="Previous page">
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
            <button className="icon-button" type="button" aria-label="Next page">
              <Icon name="chevron-right" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
