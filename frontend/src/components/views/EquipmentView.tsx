'use client';

import { useApp } from '@/context/AppContext';
import { equipmentList } from '@/data/mockData';
import { Icon } from '../Icon';
import { StatusPill } from '../StatusPill';

const filters = ['all', 'available', 'in use', 'maintenance', 'repair'];

export function EquipmentView() {
  const { liveEquipment, liveDashboard, equipmentFilter, setEquipmentFilter, openDrawer, triggerAction } = useApp();
  const displayEquipment = liveEquipment && liveEquipment.length > 0 ? liveEquipment : equipmentList;
  const totalFleet = liveDashboard ? liveDashboard.equipment.total : 17;
  const availableFleet = liveDashboard ? liveDashboard.equipment.available : 9;
  const inUseFleet = liveDashboard ? liveDashboard.equipment.currentlyRented : 5;
  const maintFleet = liveDashboard ? liveDashboard.equipment.underMaintenance : 3;

  const filtered =
    equipmentFilter === 'all'
      ? displayEquipment
      : displayEquipment.filter((e) => e.status.toLowerCase().includes(equipmentFilter));

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow-label">Management</p>
          <h1>Equipment &amp; Fleet</h1>
          <p className="page-subtitle">Know where every machine is and keep your fleet moving.</p>
        </div>
        <button
          className="button primary-button"
          type="button"
          onClick={() => triggerAction('add-equipment')}
        >
          <Icon name="plus" /> Add equipment
        </button>
      </div>

      <div className="equipment-stats">
        <div className="metric-chip">
          <span className="summary-icon green">
            <Icon name="circle-check" />
          </span>
          <div>
            <small>Available now</small>
            <strong>
              {availableFleet} <em>of {totalFleet}</em>
            </strong>
          </div>
        </div>
        <div className="metric-chip">
          <span className="summary-icon blue">
            <Icon name="radio" />
          </span>
          <div>
            <small>Currently in use</small>
            <strong>
              {inUseFleet} <em>of {totalFleet}</em>
            </strong>
          </div>
        </div>
        <div className="metric-chip">
          <span className="summary-icon amber">
            <Icon name="wrench" />
          </span>
          <div>
            <small>Maintenance due</small>
            <strong>
              {maintFleet} <em>units</em>
            </strong>
          </div>
        </div>
        <div className="metric-chip">
          <span className="summary-icon purple">
            <Icon name="indian-rupee" />
          </span>
          <div>
            <small>Fleet revenue YTD</small>
            <strong>₹32.4L</strong>
          </div>
        </div>
      </div>

      <div className="panel data-panel">
        <div className="filter-toolbar">
          <label className="table-search">
            <Icon name="search" />
            <input placeholder="Search equipment, ID or registration..." />
          </label>
          <div className="filter-pills">
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                className={`filter-pill ${equipmentFilter === f ? 'selected' : ''}`}
                onClick={() => setEquipmentFilter(f)}
              >
                {f === 'all' ? 'All equipment' : f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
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
                <th>Machine</th>
                <th>Type / model</th>
                <th>Registration</th>
                <th>Status</th>
                <th>Assigned operator</th>
                <th>Engine hours</th>
                <th>Next service</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id} data-equipment-id={e.id}>
                  <td>
                    <div className="machine-cell">
                      <span className="machine-icon">
                        <Icon
                          name={
                            e.type === 'Tractor'
                              ? 'tractor'
                              : e.type === 'Seed Drill'
                                ? 'wheat'
                                : 'combine'
                          }
                        />
                      </span>
                      <span>
                        <strong>{e.name}</strong>
                        <small>{e.id}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    <strong>{e.type}</strong>
                    <small>{e.model}</small>
                  </td>
                  <td>{e.reg}</td>
                  <td>
                    <StatusPill status={e.status} />
                  </td>
                  <td>
                    {e.operator === '—' ? (
                      <span className="muted-text">Unassigned</span>
                    ) : (
                      e.operator
                    )}
                  </td>
                  <td>{e.hours}</td>
                  <td>
                    <strong className={e.status === 'Maintenance Due' ? 'debt' : ''}>
                      {e.due}
                    </strong>
                    <small>{e.last}</small>
                  </td>
                  <td>
                    <button
                      className="row-menu icon-button"
                      type="button"
                      aria-label="Open equipment details"
                      onClick={() => openDrawer('equipment', e.id)}
                    >
                      <Icon name="ellipsis" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
