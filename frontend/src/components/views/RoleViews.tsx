'use client';

import React from 'react';
import { useApp } from '@/context/AppContext';
import { formatMoney, roleUsers } from '@/data/mockData';
import type { Job, PageKey, SharedBooking } from '@/types';
import { Avatar } from '../Avatar';
import { EmptyState } from '../EmptyState';
import { Icon } from '../Icon';
import { StatusPill } from '../StatusPill';

type RoleNavEntry = [PageKey, string, string];

const operatorNav: RoleNavEntry[] = [
  ['operator-home', 'Today', 'sun'],
  ['operator-jobs', 'My jobs', 'briefcase-business'],
  ['operator-history', 'History', 'history'],
  ['operator-profile', 'Profile', 'user-round'],
];

const farmerNav: RoleNavEntry[] = [
  ['farmer-home', 'Home', 'house'],
  ['farmer-book', 'Book', 'plus-circle'],
  ['farmer-bookings', 'Bookings', 'calendar-days'],
  ['farmer-fields', 'Fields', 'map'],
  ['farmer-payments', 'Payments', 'wallet-cards'],
  ['farmer-profile', 'Profile', 'user-round'],
];

const farmerEquipment = [
  ['Tractor + Rotavator', '₹1,000 / hour', 'For ploughing and soil preparation', 'tractor', 'Available'],
  ['Seed Drill', '₹900 / acre', 'Even seed spacing for your next crop', 'wheat', 'Available'],
  ['Combine Harvester', '₹2,000 / acre', 'Harvest faster with less crop loss', 'combine', 'Available'],
  ['Small Tools', '₹300 / day', 'Sprayers, pumps and other tools', 'shovel', 'Available'],
];

function RoleTop({ title, subtitle }: { title: string; subtitle: string }) {
  const { role } = useApp();
  return (
    <div className="role-top">
      <div>
        <p className="role-kicker">{role === 'operator' ? 'Field operations' : 'KrishiFleet'}</p>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </div>
  );
}

function RoleStats({
  a,
  av,
  b,
  bv,
  c,
  cv,
}: {
  a: string;
  av: string | number;
  b: string;
  bv: string | number;
  c: string;
  cv: string | number;
}) {
  return (
    <div className="role-stats">
      <div>
        <span>{a}</span>
        <strong>{av}</strong>
      </div>
      <div>
        <span>{b}</span>
        <strong>{bv}</strong>
      </div>
      <div>
        <span>{c}</span>
        <strong>{cv}</strong>
      </div>
    </div>
  );
}

function RoleShell({ children, items }: { children: React.ReactNode; items: RoleNavEntry[] }) {
  const { role, page, navigate, triggerAction } = useApp();
  const user = roleUsers[role];
  const homePage: PageKey = role === 'admin' ? 'dashboard' : `${role}-home`;

  return (
    <section className={`role-page ${role}-page`}>
      <header className="role-header">
        <a
          className="role-brand"
          href={`#${homePage}`}
          onClick={(e) => {
            e.preventDefault();
            navigate(homePage);
          }}
        >
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <strong>
            Krishi<span>Fleet</span>
          </strong>
        </a>
        <div className="role-header-actions">
          <button
            className="language-toggle"
            type="button"
            onClick={() => triggerAction('language')}
          >
            {role === 'farmer' ? 'हिन्दी / EN' : 'Help'}
          </button>
          <button
            className="role-user"
            type="button"
            onClick={() => triggerAction('switch-role')}
          >
            <Avatar initials={user.initials} extra={role === 'admin' ? 'avatar-user' : 'avatar-soft'} />
            <span>
              <strong>{user.name}</strong>
              <small>{user.label}</small>
            </span>
            <Icon name="chevron-down" />
          </button>
        </div>
      </header>
      <div className="role-content">{children}</div>
      <nav className="role-nav">
        {items.map(([itemPage, label, iconName]) => (
          <button
            key={itemPage}
            type="button"
            className={`role-nav-item ${page === itemPage ? 'active' : ''}`}
            onClick={() => navigate(itemPage)}
          >
            <Icon name={iconName} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </section>
  );
}

function OperatorJobCard({ job }: { job: Job }) {
  const { triggerAction } = useApp();
  return (
    <article className="role-job-card">
      <div className="job-card-top">
        <span className="job-status-dot" />
        <span>{job.status}</span>
        <span className="job-id">{job.id}</span>
      </div>
      <h2>{job.farmer}</h2>
      <p>
        <Icon name="map-pin" /> {job.village} · {job.field || 'North Field'}
      </p>
      <div className="job-card-details">
        <span>
          <Icon name="tractor" /> {job.equipment}
        </span>
        <span>
          <Icon name="clock-3" /> {job.time}
        </span>
        <span>
          <Icon name="maximize-2" /> {job.area}
        </span>
      </div>
      <button
        className="role-primary-button full-width"
        type="button"
        onClick={() => triggerAction('start-job', job.id)}
      >
        {job.status === 'In progress' ? 'View job' : 'Start job'} <Icon name="arrow-right" />
      </button>
    </article>
  );
}

function FarmerBookingCard({ job }: { job: SharedBooking }) {
  const { triggerAction } = useApp();
  return (
    <article className="farmer-booking-card">
      <div className="farmer-booking-top">
        <div>
          <span className="booking-date">{job.date}</span>
          <h2>{job.equipment}</h2>
          <p>
            <Icon name="map-pin" /> {job.field || 'North Field'} · {job.area} acres
          </p>
        </div>
        <StatusPill status={job.status} />
      </div>
      <div className="farmer-booking-footer">
        <span>Estimated amount</span>
        <strong>{formatMoney(job.amount)}</strong>
        <button
          className="text-button"
          type="button"
          onClick={() => triggerAction('booking-details', job.id)}
        >
          Details <Icon name="arrow-right" />
        </button>
      </div>
    </article>
  );
}

export function OperatorView() {
  const { page, sharedJobs, navigate } = useApp();
  const user = roleUsers.operator;
  const assigned = sharedJobs.filter((job) => job.operator === user.name);

  if (page === 'operator-jobs') {
    return (
      <RoleShell items={operatorNav}>
        <RoleTop title="My assigned jobs" subtitle="Everything you need for today, in one place." />
        <div className="role-list">
          {assigned.length > 0 ? (
            assigned.map((job) => <OperatorJobCard key={job.id} job={job} />)
          ) : (
            <EmptyState title="No jobs assigned" copy="Your next assignment will appear here." />
          )}
        </div>
      </RoleShell>
    );
  }

  if (page === 'operator-history') {
    return (
      <RoleShell items={operatorNav}>
        <RoleTop title="Job history" subtitle="Completed work and submitted field reports." />
        <RoleStats a="This week" av={assigned.length} b="Completed" bv="0" c="Hours worked" cv="0 hrs" />
        <div className="role-list">
          {assigned.length > 0 ? (
            assigned.map((job) => <OperatorJobCard key={job.id} job={job} />)
          ) : (
            <EmptyState title="No completed jobs yet" copy="Completed jobs will appear here." />
          )}
        </div>
      </RoleShell>
    );
  }

  if (page === 'operator-profile') {
    return (
      <RoleShell items={operatorNav}>
        <RoleTop title="My profile" subtitle="Your operator details and assigned equipment." />
        <div className="role-profile-card">
          <Avatar initials={user.initials} extra="avatar-large avatar-soft" />
          <div>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
            <span className="availability-badge">Available today</span>
          </div>
        </div>
        <div className="role-info-list">
          <div>
            <span>Assigned equipment</span>
            <strong>Mahindra 575 DI</strong>
          </div>
          <div>
            <span>Completed jobs</span>
            <strong>248 jobs</strong>
          </div>
          <div>
            <span>Working hours this month</span>
            <strong>96 hours</strong>
          </div>
        </div>
      </RoleShell>
    );
  }

  const todayJobs = assigned.length > 0 ? assigned : sharedJobs.slice(0, 2);

  return (
    <RoleShell items={operatorNav}>
      <RoleTop
        title={`Good morning, ${user.name.split(' ')[0]}`}
        subtitle="Here is your field plan for today."
      />
      <RoleStats a="Today's jobs" av={assigned.length || 2} b="Completed" bv="1" c="Upcoming" cv="1" />
      <div className="role-section-heading">
        <h2>Today’s assigned jobs</h2>
        <button className="text-button" type="button" onClick={() => navigate('operator-jobs')}>
          See all <Icon name="arrow-right" />
        </button>
      </div>
      <div className="role-list">
        {todayJobs.map((job) => (
          <OperatorJobCard key={job.id} job={job} />
        ))}
      </div>
    </RoleShell>
  );
}

export function FarmerView() {
  const { page, shared, navigate, triggerAction } = useApp();
  const user = roleUsers.farmer;
  const myBookings = shared.bookings.filter((job) => job.farmer === user.name);

  if (page === 'farmer-book') {
    return (
      <RoleShell items={farmerNav}>
        <RoleTop
          title="Book equipment"
          subtitle="Choose a machine and tell us where you need it."
        />
        <div className="farmer-equipment-grid">
          {farmerEquipment.map(([name, price, desc, iconName, badge]) => (
            <article className="farmer-equipment-card" key={name}>
              <span className="farmer-equipment-icon">
                <Icon name={iconName} />
              </span>
              <span className="availability-badge">{badge}</span>
              <h2>{name}</h2>
              <p>{desc}</p>
              <strong>{price}</strong>
              <button
                className="role-primary-button full-width"
                type="button"
                onClick={() => triggerAction('farmer-booking', name)}
              >
                Book now <Icon name="arrow-right" />
              </button>
            </article>
          ))}
        </div>
      </RoleShell>
    );
  }

  if (page === 'farmer-bookings') {
    return (
      <RoleShell items={farmerNav}>
        <RoleTop
          title="My bookings"
          subtitle="Track every request, job and payment in one place."
        />
        <RoleStats
          a="Upcoming"
          av={myBookings.filter((x) => x.status !== 'Completed').length}
          b="Active jobs"
          bv={myBookings.filter((x) => x.status === 'In Progress').length}
          c="Outstanding"
          cv="₹12,400"
        />
        <div className="role-list">
          {myBookings.length > 0 ? (
            myBookings.map((job) => <FarmerBookingCard key={job.id} job={job} />)
          ) : (
            <EmptyState
              title="No bookings yet"
              copy="Book equipment when your field is ready."
              action={
                <button
                  className="role-primary-button"
                  type="button"
                  onClick={() => navigate('farmer-book')}
                >
                  Book equipment
                </button>
              }
            />
          )}
        </div>
      </RoleShell>
    );
  }

  if (page === 'farmer-fields') {
    return (
      <RoleShell items={farmerNav}>
        <RoleTop title="My fields" subtitle="Your saved fields make future bookings faster." />
        <div className="field-card">
          <div>
            <span className="field-icon">
              <Icon name="map" />
            </span>
            <span>
              <strong>North Field</strong>
              <small>Boriavi · Wheat</small>
            </span>
          </div>
          <b>4.5 acres</b>
        </div>
        <div className="field-card">
          <div>
            <span className="field-icon">
              <Icon name="map" />
            </span>
            <span>
              <strong>Canal Road Field</strong>
              <small>Boriavi · Cotton</small>
            </span>
          </div>
          <b>6 acres</b>
        </div>
        <button
          className="role-primary-button full-width"
          type="button"
          onClick={() => triggerAction('add-field')}
        >
          <Icon name="plus" /> Register a new field
        </button>
      </RoleShell>
    );
  }

  if (page === 'farmer-payments') {
    return (
      <RoleShell items={farmerNav}>
        <RoleTop
          title="Payments & khata"
          subtitle="A clear view of what is paid and what is still due."
        />
        <div className="farmer-balance-card">
          <span>Outstanding balance</span>
          <strong>₹12,400</strong>
          <small>Pay after harvest is enabled</small>
          <button
            className="role-primary-button"
            type="button"
            onClick={() => triggerAction('pay-now')}
          >
            Make a payment
          </button>
        </div>
        <div className="role-section-heading">
          <h2>Recent invoices</h2>
        </div>
        <div className="invoice-card">
          <span className="invoice-icon">
            <Icon name="receipt-text" />
          </span>
          <span>
            <strong>INV-240318</strong>
            <small>Mahindra 575 DI · 18 Mar 2024</small>
          </span>
          <b>₹12,500</b>
          <StatusPill status="Pending" />
        </div>
      </RoleShell>
    );
  }

  if (page === 'farmer-profile') {
    return (
      <RoleShell items={farmerNav}>
        <RoleTop title="My profile" subtitle="Your account details and preferences." />
        <div className="role-profile-card">
          <Avatar initials={user.initials} extra="avatar-large avatar-soft" />
          <div>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
            <p>Boriavi village</p>
          </div>
        </div>
        <div className="role-info-list">
          <div>
            <span>Registered fields</span>
            <strong>3 fields · 14.5 acres</strong>
          </div>
          <div>
            <span>Total bookings</span>
            <strong>18 bookings</strong>
          </div>
          <div>
            <span>Language</span>
            <strong>
              English{' '}
              <button
                className="text-button"
                type="button"
                onClick={() => triggerAction('language')}
              >
                Change
              </button>
            </strong>
          </div>
        </div>
      </RoleShell>
    );
  }

  return (
    <RoleShell items={farmerNav}>
      <RoleTop
        title={`Namaste, ${user.name.split(' ')[0]}`}
        subtitle="Your farm services, in one simple place."
      />
      <div className="farmer-welcome">
        <div>
          <span>Village</span>
          <strong>Boriavi</strong>
        </div>
        <div>
          <span>Registered fields</span>
          <strong>3 fields</strong>
        </div>
        <div>
          <span>Outstanding</span>
          <strong>₹12,400</strong>
        </div>
      </div>
      <div className="farmer-actions">
        <button type="button" onClick={() => navigate('farmer-book')}>
          <Icon name="plus-circle" />
          <strong>Book equipment</strong>
          <small>Find a machine for your field</small>
        </button>
        <button type="button" onClick={() => navigate('farmer-bookings')}>
          <Icon name="calendar-days" />
          <strong>My bookings</strong>
          <small>See upcoming work</small>
        </button>
        <button type="button" onClick={() => navigate('farmer-fields')}>
          <Icon name="map" />
          <strong>My fields</strong>
          <small>Manage your farm plots</small>
        </button>
        <button type="button" onClick={() => navigate('farmer-payments')}>
          <Icon name="wallet-cards" />
          <strong>Payments</strong>
          <small>View your khata</small>
        </button>
      </div>
      <div className="role-section-heading">
        <h2>Upcoming booking</h2>
        <button className="text-button" type="button" onClick={() => navigate('farmer-bookings')}>
          See all <Icon name="arrow-right" />
        </button>
      </div>
      {myBookings[0] ? (
        <FarmerBookingCard job={myBookings[0]} />
      ) : (
        <EmptyState
          title="No upcoming booking"
          copy="Book equipment when you are ready."
        />
      )}
    </RoleShell>
  );
}
