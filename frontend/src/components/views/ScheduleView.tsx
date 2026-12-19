'use client';

import { useApp } from '@/context/AppContext';
import { Icon } from '../Icon';

const days = ['Mon 18', 'Tue 19', 'Wed 20', 'Thu 21', 'Fri 22', 'Sat 23', 'Sun 24'];
const machines = [
  'Mahindra 575 DI',
  'John Deere 5310',
  'Sonalika Seed Drill',
  'New Holland Combine',
  'Kartar Straw Reaper',
];
const operators = [
  'Arjun Singh',
  'Mohan Yadav',
  'Rakesh Kumar',
  'Vikram Solanki',
  'Unassigned',
];

function renderBlock(machineIndex: number, day: number) {
  if (machineIndex === 0 && day === 0) {
    return (
      <span className="schedule-block green" style={{ left: '10%', width: '75%' }}>
        Ramesh Patel
        <small>08:30 – 11:30</small>
      </span>
    );
  }
  if (machineIndex === 1 && day === 0) {
    return (
      <span className="schedule-block blue" style={{ left: '43%', width: '52%' }}>
        Kiranben Solanki
        <small>14:00 – 16:30</small>
      </span>
    );
  }
  if (machineIndex === 2 && day === 0) {
    return (
      <span className="schedule-block green" style={{ left: '15%', width: '76%' }}>
        Meena Desai
        <small>09:00 – 12:00</small>
      </span>
    );
  }
  if (machineIndex === 3 && day === 0) {
    return (
      <span className="schedule-block conflict" style={{ left: '48%', width: '45%' }}>
        Suresh Thakor
        <small>13:30 – 17:00</small>
      </span>
    );
  }
  if (machineIndex === 3 && day === 2) {
    return (
      <span className="schedule-block amber" style={{ left: '15%', width: '75%' }}>
        Mahesh Parmar
        <small>09:00 – 12:00</small>
      </span>
    );
  }
  if (machineIndex === 4 && day === 4) {
    return (
      <span className="schedule-block green" style={{ left: '20%', width: '55%' }}>
        Jignesh Rathod
        <small>10:00 – 12:00</small>
      </span>
    );
  }
  return null;
}

export function ScheduleView() {
  const { triggerAction } = useApp();

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow-label">Operations</p>
          <h1>Schedule &amp; Allocation</h1>
          <p className="page-subtitle">
            Coordinate equipment and operators without the guesswork.
          </p>
        </div>
        <div className="heading-actions">
          <button
            className="button outline-button"
            type="button"
            onClick={() => triggerAction('today')}
          >
            <Icon name="calendar-days" /> Today
          </button>
          <button
            className="button primary-button"
            type="button"
            onClick={() => triggerAction('new-booking')}
          >
            <Icon name="plus" /> New booking
          </button>
        </div>
      </div>

      <div className="schedule-toolbar panel">
        <div className="date-navigation">
          <button className="icon-button" type="button">
            <Icon name="chevron-left" />
          </button>
          <strong>18 – 24 March 2024</strong>
          <button className="icon-button" type="button">
            <Icon name="chevron-right" />
          </button>
        </div>
        <div className="segmented-control">
          <button className="selected" type="button">
            Week
          </button>
          <button type="button">Day</button>
          <button type="button">Month</button>
        </div>
        <button
          className="button outline-button"
          type="button"
          onClick={() => triggerAction('filters')}
        >
          <Icon name="sliders-horizontal" /> Filters
        </button>
      </div>

      <div className="panel schedule-panel">
        <div className="schedule-legend">
          <span>
            <i className="legend-dot green" />
            Confirmed
          </span>
          <span>
            <i className="legend-dot blue" />
            In progress
          </span>
          <span>
            <i className="legend-dot amber" />
            Pending
          </span>
          <span className="conflict-note">
            <Icon name="alert-triangle" /> 1 conflict needs attention
          </span>
        </div>

        <div className="schedule-grid">
          <div className="schedule-head">
            <div className="resource-head">Equipment / Operator</div>
            {days.map((d, i) => (
              <div className={`day-head ${i === 0 ? 'today' : ''}`} key={d}>
                {d}
                <small>{i === 0 ? 'Today' : `${3 + i} jobs`}</small>
              </div>
            ))}
          </div>

          {machines.map((machine, i) => (
            <div className="schedule-row" key={machine}>
              <div className="resource">
                <span className="resource-icon">
                  <Icon name={i === 2 ? 'wheat' : i === 3 ? 'combine' : 'tractor'} />
                </span>
                <span>
                  <strong>{machine}</strong>
                  <small>{operators[i]}</small>
                </span>
              </div>
              {days.map((_, day) => (
                <div className="schedule-cell" key={day}>
                  {renderBlock(i, day)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
