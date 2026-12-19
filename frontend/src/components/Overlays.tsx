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
import { api, type BackendField } from '@/lib/api';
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
    loginModalOpen,
    setLoginModalOpen,
    apiStatus,
    authUser,
    login,
    logout,
    refreshLiveData,
    rawFarmers,
    rawEquipment,
    rawInvoices,
    liveFarmers,
    liveEquipment,
    villages,
    equipmentCategories,
    rentalServices,
    createModal,
    setCreateModal,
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
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Real DB-backed booking form state
  const [bkFarmerId, setBkFarmerId] = useState('');
  const [bkFields, setBkFields] = useState<BackendField[]>([]);
  const [bkFieldId, setBkFieldId] = useState('');
  const [bkServiceId, setBkServiceId] = useState('');
  const [bkEquipmentId, setBkEquipmentId] = useState('');
  const [bkCrop, setBkCrop] = useState<'WHEAT' | 'RICE' | 'SOYBEAN' | 'COTTON' | 'SUGARCANE' | 'MAIZE' | 'GRAM' | 'OTHERS'>('WHEAT');
  const [bkDate, setBkDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [bkStartTime, setBkStartTime] = useState('09:00');
  const [bkDuration, setBkDuration] = useState('120');
  const [bkNotes, setBkNotes] = useState('');
  const [bkError, setBkError] = useState('');
  const [bkSaving, setBkSaving] = useState(false);

  // Real DB-backed create modal state
  const [formError, setFormError] = useState('');
  const [formSaving, setFormSaving] = useState(false);
  const [fmName, setFmName] = useState('');
  const [fmMobile, setFmMobile] = useState('');
  const [fmVillageId, setFmVillageId] = useState('');
  const [fmLang, setFmLang] = useState<'HI' | 'EN'>('HI');
  const [fmNotes, setFmNotes] = useState('');

  const [eqName, setEqName] = useState('');
  const [eqCategoryId, setEqCategoryId] = useState('');
  const [eqReg, setEqReg] = useState('');
  const [eqBrand, setEqBrand] = useState('');
  const [eqModel, setEqModel] = useState('');
  const [eqHours, setEqHours] = useState('0');

  const [pyFarmerId, setPyFarmerId] = useState('');
  const [pyInvoiceId, setPyInvoiceId] = useState('');
  const [pyAmount, setPyAmount] = useState('');
  const [pyMethod, setPyMethod] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'>('UPI');
  const [pyRef, setPyRef] = useState('');
  const [pyRemarks, setPyRemarks] = useState('');

  const [flFarmerId, setFlFarmerId] = useState('');
  const [flVillageId, setFlVillageId] = useState('');
  const [flName, setFlName] = useState('');
  const [flArea, setFlArea] = useState('');
  const [flUnit, setFlUnit] = useState<'ACRE' | 'BIGHA'>('ACRE');
  const [flCrop, setFlCrop] = useState<'WHEAT' | 'RICE' | 'SOYBEAN' | 'COTTON' | 'SUGARCANE' | 'MAIZE' | 'GRAM' | 'OTHERS'>('WHEAT');

  useEffect(() => {
    if (!authUser || !bkFarmerId) {
      setBkFields([]);
      setBkFieldId('');
      return;
    }
    let cancelled = false;
    api
      .getFields(bkFarmerId)
      .then((list) => {
        if (!cancelled) {
          setBkFields(list);
          setBkFieldId(list[0]?.id || '');
        }
      })
      .catch(() => {
        if (!cancelled) setBkFields([]);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser, bkFarmerId]);

  useEffect(() => {
    if (bookingModalOpen && authUser) {
      setBkError('');
      if (!bkFarmerId && rawFarmers[0]) setBkFarmerId(rawFarmers[0].id);
      if (!bkServiceId && rentalServices[0]) setBkServiceId(rentalServices[0].id);
    }
  }, [bookingModalOpen, authUser, bkFarmerId, bkServiceId, rawFarmers, rentalServices]);

  useEffect(() => {
    if (createModal) {
      setFormError('');
      if (createModal === 'farmer' && !fmVillageId && villages[0]) setFmVillageId(villages[0].id);
      if (createModal === 'equipment' && !eqCategoryId && equipmentCategories[0]) setEqCategoryId(equipmentCategories[0].id);
      if (createModal === 'payment' && !pyFarmerId && rawFarmers[0]) setPyFarmerId(rawFarmers[0].id);
      if (createModal === 'field') {
        if (!flFarmerId && rawFarmers[0]) setFlFarmerId(rawFarmers[0].id);
        if (!flVillageId && villages[0]) setFlVillageId(villages[0].id);
      }
    }
  }, [createModal, fmVillageId, villages, eqCategoryId, equipmentCategories, pyFarmerId, rawFarmers, flFarmerId, flVillageId]);

  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      await login(loginUsername.trim(), loginPassword);
      setLoginPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to connect to backend1');
    } finally {
      setLoginLoading(false);
    }
  };

  useEffect(() => {
    if (commandPaletteOpen) {
      setCommandQuery('');
      setTimeout(() => commandInputRef.current?.focus(), 0);
    }
  }, [commandPaletteOpen]);

  const handleBookingSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!authUser) {
      addBooking({
        id: `BK-${Math.floor(Math.random() * 900 + 2400)}`,
        farmer: 'Ramesh Patel',
        village: 'Boriavi',
        field: 'North Field',
        equipment: 'Mahindra 575 DI',
        operator: 'Unassigned',
        date: bkDate,
        time: `${bkStartTime}`,
        area: 4.5,
        amount: 12500,
        status: 'Pending',
        verified: false,
      });
      setBookingModalOpen(false);
      toast('Demo booking added locally.');
      navigate('bookings');
      return;
    }

    if (!bkFarmerId || !bkFieldId || !bkServiceId) {
      setBkError('Please select a farmer, field, and rental service.');
      return;
    }
    setBkError('');
    setBkSaving(true);
    try {
      const startIso = new Date(`${bkDate}T${bkStartTime}:00`).toISOString();
      await api.createBooking({
        farmerId: bkFarmerId,
        fieldId: bkFieldId,
        rentalServiceId: bkServiceId,
        requestedEquipmentId: bkEquipmentId || undefined,
        requiredDate: bkDate,
        preferredStartTime: startIso,
        estimatedDurationMins: Number(bkDuration) || 120,
        cropType: bkCrop,
        specialInstructions: bkNotes.trim() || undefined,
      });
      await refreshLiveData();
      setBookingModalOpen(false);
      setBkNotes('');
      toast('Booking saved to PostgreSQL.');
      navigate('bookings');
    } catch (err) {
      setBkError(err instanceof Error ? err.message : 'Failed to create booking');
    } finally {
      setBkSaving(false);
    }
  };

  const handleAddFarmer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    setFormSaving(true);
    try {
      await api.createFarmer({
        fullName: fmName.trim(),
        mobileNumber: fmMobile.trim(),
        villageId: fmVillageId,
        preferredLanguage: fmLang,
        notes: fmNotes.trim() || undefined,
      });
      await refreshLiveData();
      setCreateModal(null);
      setFmName('');
      setFmMobile('');
      setFmNotes('');
      toast('Farmer saved to PostgreSQL.');
      navigate('farmers');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add farmer');
    } finally {
      setFormSaving(false);
    }
  };

  const handleAddEquipment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    setFormSaving(true);
    try {
      await api.createEquipment({
        name: eqName.trim(),
        categoryId: eqCategoryId,
        registrationNumber: eqReg.trim() || undefined,
        brand: eqBrand.trim() || undefined,
        modelName: eqModel.trim() || undefined,
        hourMeterReading: Number(eqHours) || 0,
      });
      await refreshLiveData();
      setCreateModal(null);
      setEqName('');
      setEqReg('');
      setEqBrand('');
      setEqModel('');
      setEqHours('0');
      toast('Equipment saved to PostgreSQL.');
      navigate('equipment');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add equipment');
    } finally {
      setFormSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    setFormSaving(true);
    try {
      await api.recordPayment({
        farmerId: pyFarmerId,
        invoiceId: pyInvoiceId || undefined,
        amountPaid: Number(pyAmount),
        paymentMethod: pyMethod,
        transactionRef: pyRef.trim() || undefined,
        remarks: pyRemarks.trim() || undefined,
      });
      await refreshLiveData();
      setCreateModal(null);
      setPyAmount('');
      setPyRef('');
      setPyRemarks('');
      setPyInvoiceId('');
      toast('Payment recorded in PostgreSQL.');
      navigate('payments');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setFormSaving(false);
    }
  };

  const handleAddField = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');
    setFormSaving(true);
    try {
      await api.createField({
        farmerId: flFarmerId,
        villageId: flVillageId,
        name: flName.trim(),
        areaValue: Number(flArea),
        areaUnit: flUnit,
        cropType: flCrop,
      });
      await refreshLiveData();
      setCreateModal(null);
      setFlName('');
      setFlArea('');
      toast('Field saved to PostgreSQL.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add field');
    } finally {
      setFormSaving(false);
    }
  };

  const commandResults = (Object.entries(navPages) as Array<[AdminPageKey, string]>)
    .filter(([, label]) => label.toLowerCase().includes(commandQuery.toLowerCase()))
    .slice(0, 8);

  const displayFarmers = liveFarmers && liveFarmers.length > 0 ? liveFarmers : farmers;
  const displayEquipment = liveEquipment && liveEquipment.length > 0 ? liveEquipment : equipmentList;
  const farmerData = drawer?.type === 'farmer' ? displayFarmers.find((x) => x.id === drawer.id) : null;
  const equipmentData =
    drawer?.type === 'equipment' ? displayEquipment.find((x) => x.id === drawer.id) : null;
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
                  <select
                    required
                    value={bkFarmerId}
                    onChange={(e) => setBkFarmerId(e.target.value)}
                  >
                    <option value="">Select farmer</option>
                    {rawFarmers.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.fullName} · {f.village?.name || f.farmerCode}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Registered field
                  <select
                    required
                    value={bkFieldId}
                    onChange={(e) => setBkFieldId(e.target.value)}
                  >
                    <option value="">
                      {bkFields.length === 0 ? 'No fields yet for farmer' : 'Select field'}
                    </option>
                    {bkFields.map((fld) => (
                      <option key={fld.id} value={fld.id}>
                        {fld.name} · {fld.areaAcres} acres
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Rental service
                  <select
                    required
                    value={bkServiceId}
                    onChange={(e) => setBkServiceId(e.target.value)}
                  >
                    <option value="">Select service</option>
                    {rentalServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Preferred equipment (optional)
                  <select
                    value={bkEquipmentId}
                    onChange={(e) => setBkEquipmentId(e.target.value)}
                  >
                    <option value="">Auto-assign later</option>
                    {rawEquipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} · {eq.equipmentCode}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Crop
                  <select
                    required
                    value={bkCrop}
                    onChange={(e) => setBkCrop(e.target.value as typeof bkCrop)}
                  >
                    <option value="WHEAT">Wheat</option>
                    <option value="RICE">Rice</option>
                    <option value="SOYBEAN">Soybean</option>
                    <option value="COTTON">Cotton</option>
                    <option value="SUGARCANE">Sugarcane</option>
                    <option value="MAIZE">Maize</option>
                    <option value="GRAM">Gram</option>
                    <option value="OTHERS">Others</option>
                  </select>
                </label>
                <label>
                  Required date
                  <input
                    type="date"
                    value={bkDate}
                    onChange={(e) => setBkDate(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Start time
                  <input
                    type="time"
                    value={bkStartTime}
                    onChange={(e) => setBkStartTime(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Duration (minutes)
                  <input
                    type="number"
                    min="30"
                    max="1440"
                    step="30"
                    value={bkDuration}
                    onChange={(e) => setBkDuration(e.target.value)}
                    required
                  />
                </label>
              </div>
              <label className="full-label">
                Special instructions
                <textarea
                  rows={2}
                  value={bkNotes}
                  onChange={(e) => setBkNotes(e.target.value)}
                  placeholder="Anything the operator should know about the field..."
                />
              </label>
              {bkError ? (
                <p style={{ color: '#dc2626', fontSize: 13, margin: '8px 0 0' }}>{bkError}</p>
              ) : null}
              <div className="form-footer">
                <span>
                  <Icon name="info" /> Saved directly to Neon PostgreSQL via <code>POST /api/bookings</code>.
                </span>
                <div>
                  <button
                    type="button"
                    className="button outline-button"
                    onClick={() => setBookingModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="button primary-button" type="submit" disabled={bkSaving}>
                    {bkSaving ? 'Saving...' : 'Create booking'} <Icon name="arrow-right" />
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

      {loginModalOpen ? (
        <>
          <div
            className="modal-backdrop"
            onClick={() => setLoginModalOpen(false)}
          />
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="loginModalTitle"
            style={{ maxWidth: 440 }}
          >
            <div className="modal-header">
              <div>
                <p className="eyebrow-label">Backend1 Connection</p>
                <h2 id="loginModalTitle">{authUser ? 'Connected session' : 'Sign in to backend1'}</h2>
                <p>
                  Status:{' '}
                  <strong>
                    {apiStatus === 'connected'
                      ? 'API reachable (http://localhost:4000)'
                      : apiStatus === 'offline'
                        ? 'API offline — using demo data'
                        : 'Checking API...'}
                  </strong>
                </p>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setLoginModalOpen(false)}
              >
                <Icon name="x" />
              </button>
            </div>
            {authUser ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="drawer-stats">
                  <div>
                    <small>User</small>
                    <strong>{authUser.fullName}</strong>
                  </div>
                  <div>
                    <small>Username</small>
                    <strong>{authUser.username}</strong>
                  </div>
                  <div>
                    <small>Role</small>
                    <strong>{authUser.role}</strong>
                  </div>
                </div>
                <div className="form-footer" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className="button outline-button"
                    onClick={async () => {
                      await refreshLiveData();
                      toast('Synced latest data from backend1.');
                    }}
                  >
                    Refresh data
                  </button>
                  <button
                    type="button"
                    className="button primary-button"
                    onClick={async () => {
                      await logout();
                      setLoginModalOpen(false);
                    }}
                  >
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleLoginSubmit}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label>
                    Username
                    <input
                      type="text"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="admin"
                      required
                    />
                  </label>
                  <label>
                    Password
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Agri@12345"
                      required
                    />
                  </label>
                  {loginError ? (
                    <p style={{ color: '#dc2626', fontSize: 13, margin: 0 }}>{loginError}</p>
                  ) : (
                    <p style={{ fontSize: 12, opacity: 0.75, margin: 0 }}>
                      Seeded default accounts: <code>admin</code>, <code>manager</code>,{' '}
                      <code>operator1</code>, <code>accountant</code>.
                    </p>
                  )}
                </div>
                <div className="form-footer">
                  <button
                    type="button"
                    className="button outline-button"
                    onClick={() => setLoginModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="button primary-button" type="submit" disabled={loginLoading}>
                    {loginLoading ? 'Signing in...' : 'Connect'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </>
      ) : null}

      {createModal ? (
        <>
          <div className="modal-backdrop" onClick={() => setCreateModal(null)} />
          <section className="modal" role="dialog" aria-modal="true" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div>
                <p className="eyebrow-label">PostgreSQL Entry</p>
                <h2>
                  {createModal === 'farmer'
                    ? 'Add new farmer'
                    : createModal === 'equipment'
                      ? 'Add new equipment'
                      : createModal === 'payment'
                        ? 'Record payment'
                        : 'Add new field'}
                </h2>
                <p>This entry is saved immediately to your Neon PostgreSQL database.</p>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setCreateModal(null)}
              >
                <Icon name="x" />
              </button>
            </div>

            {createModal === 'farmer' ? (
              <form onSubmit={handleAddFarmer}>
                <div className="form-grid">
                  <label>
                    Full name
                    <input value={fmName} onChange={(e) => setFmName(e.target.value)} required placeholder="e.g. Suresh Verma" />
                  </label>
                  <label>
                    Mobile number
                    <input value={fmMobile} onChange={(e) => setFmMobile(e.target.value)} required minLength={10} placeholder="9876543210" />
                  </label>
                  <label>
                    Village
                    <select value={fmVillageId} onChange={(e) => setFmVillageId(e.target.value)} required>
                      <option value="">Select village</option>
                      {villages.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.district})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Preferred language
                    <select value={fmLang} onChange={(e) => setFmLang(e.target.value as 'HI' | 'EN')}>
                      <option value="HI">Hindi</option>
                      <option value="EN">English</option>
                    </select>
                  </label>
                </div>
                <label className="full-label">
                  Notes (optional)
                  <input value={fmNotes} onChange={(e) => setFmNotes(e.target.value)} placeholder="Any remarks..." />
                </label>
                {formError ? <p style={{ color: '#dc2626', fontSize: 13 }}>{formError}</p> : null}
                <div className="form-footer">
                  <span />
                  <div>
                    <button type="button" className="button outline-button" onClick={() => setCreateModal(null)}>Cancel</button>
                    <button type="submit" className="button primary-button" disabled={formSaving}>
                      {formSaving ? 'Saving...' : 'Save farmer'}
                    </button>
                  </div>
                </div>
              </form>
            ) : null}

            {createModal === 'equipment' ? (
              <form onSubmit={handleAddEquipment}>
                <div className="form-grid">
                  <label>
                    Equipment name
                    <input value={eqName} onChange={(e) => setEqName(e.target.value)} required placeholder="e.g. Mahindra 575 DI" />
                  </label>
                  <label>
                    Category
                    <select value={eqCategoryId} onChange={(e) => setEqCategoryId(e.target.value)} required>
                      <option value="">Select category</option>
                      {equipmentCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Registration number
                    <input value={eqReg} onChange={(e) => setEqReg(e.target.value)} placeholder="MP-09-AB-1234" />
                  </label>
                  <label>
                    Brand
                    <input value={eqBrand} onChange={(e) => setEqBrand(e.target.value)} placeholder="Mahindra" />
                  </label>
                  <label>
                    Model
                    <input value={eqModel} onChange={(e) => setEqModel(e.target.value)} placeholder="575 DI XP Plus" />
                  </label>
                  <label>
                    Hour meter reading
                    <input type="number" min="0" step="0.1" value={eqHours} onChange={(e) => setEqHours(e.target.value)} />
                  </label>
                </div>
                {formError ? <p style={{ color: '#dc2626', fontSize: 13 }}>{formError}</p> : null}
                <div className="form-footer">
                  <span />
                  <div>
                    <button type="button" className="button outline-button" onClick={() => setCreateModal(null)}>Cancel</button>
                    <button type="submit" className="button primary-button" disabled={formSaving}>
                      {formSaving ? 'Saving...' : 'Save equipment'}
                    </button>
                  </div>
                </div>
              </form>
            ) : null}

            {createModal === 'payment' ? (
              <form onSubmit={handleRecordPayment}>
                <div className="form-grid">
                  <label>
                    Farmer
                    <select value={pyFarmerId} onChange={(e) => setPyFarmerId(e.target.value)} required>
                      <option value="">Select farmer</option>
                      {rawFarmers.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.fullName} · {f.farmerCode}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Invoice (optional)
                    <select value={pyInvoiceId} onChange={(e) => setPyInvoiceId(e.target.value)}>
                      <option value="">General khata credit</option>
                      {rawInvoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoice_number} · ₹{inv.outstanding_balance}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Amount paid (₹)
                    <input type="number" min="1" step="0.01" value={pyAmount} onChange={(e) => setPyAmount(e.target.value)} required placeholder="1000" />
                  </label>
                  <label>
                    Payment method
                    <select value={pyMethod} onChange={(e) => setPyMethod(e.target.value as typeof pyMethod)}>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="CHEQUE">Cheque</option>
                    </select>
                  </label>
                  <label>
                    Transaction ref (optional)
                    <input value={pyRef} onChange={(e) => setPyRef(e.target.value)} placeholder="UTR / receipt #" />
                  </label>
                  <label>
                    Remarks (optional)
                    <input value={pyRemarks} onChange={(e) => setPyRemarks(e.target.value)} placeholder="Received at office" />
                  </label>
                </div>
                {formError ? <p style={{ color: '#dc2626', fontSize: 13 }}>{formError}</p> : null}
                <div className="form-footer">
                  <span />
                  <div>
                    <button type="button" className="button outline-button" onClick={() => setCreateModal(null)}>Cancel</button>
                    <button type="submit" className="button primary-button" disabled={formSaving}>
                      {formSaving ? 'Saving...' : 'Record payment'}
                    </button>
                  </div>
                </div>
              </form>
            ) : null}

            {createModal === 'field' ? (
              <form onSubmit={handleAddField}>
                <div className="form-grid">
                  <label>
                    Farmer
                    <select value={flFarmerId} onChange={(e) => setFlFarmerId(e.target.value)} required>
                      <option value="">Select farmer</option>
                      {rawFarmers.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Village
                    <select value={flVillageId} onChange={(e) => setFlVillageId(e.target.value)} required>
                      <option value="">Select village</option>
                      {villages.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Field name
                    <input value={flName} onChange={(e) => setFlName(e.target.value)} required placeholder="e.g. East Canal Plot" />
                  </label>
                  <label>
                    Area value
                    <input type="number" min="0.1" step="0.1" value={flArea} onChange={(e) => setFlArea(e.target.value)} required placeholder="4.5" />
                  </label>
                  <label>
                    Area unit
                    <select value={flUnit} onChange={(e) => setFlUnit(e.target.value as 'ACRE' | 'BIGHA')}>
                      <option value="ACRE">Acre</option>
                      <option value="BIGHA">Bigha (auto-converted)</option>
                    </select>
                  </label>
                  <label>
                    Crop
                    <select value={flCrop} onChange={(e) => setFlCrop(e.target.value as typeof flCrop)}>
                      <option value="WHEAT">Wheat</option>
                      <option value="RICE">Rice</option>
                      <option value="SOYBEAN">Soybean</option>
                      <option value="COTTON">Cotton</option>
                      <option value="SUGARCANE">Sugarcane</option>
                      <option value="MAIZE">Maize</option>
                      <option value="GRAM">Gram</option>
                      <option value="OTHERS">Others</option>
                    </select>
                  </label>
                </div>
                {formError ? <p style={{ color: '#dc2626', fontSize: 13 }}>{formError}</p> : null}
                <div className="form-footer">
                  <span />
                  <div>
                    <button type="button" className="button outline-button" onClick={() => setCreateModal(null)}>Cancel</button>
                    <button type="submit" className="button primary-button" disabled={formSaving}>
                      {formSaving ? 'Saving...' : 'Save field'}
                    </button>
                  </div>
                </div>
              </form>
            ) : null}
          </section>
        </>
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
