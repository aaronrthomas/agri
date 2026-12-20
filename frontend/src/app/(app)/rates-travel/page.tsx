'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Route, Tags, Users, Plus, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  PageHeader,
  Card,
  StatCard,
  Modal,
  StatusBadge,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

interface Village {
  id: string;
  name: string;
  district: string;
  bighaToAcreFactor?: number | string;
}

interface TravelTimeRow {
  id: string;
  estimatedMinutes: number;
  distanceKm: number | string | null;
  fromVillage: { id: string; name: string; district: string };
  toVillage: { id: string; name: string; district: string };
}

interface FarmerGroup {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  contactPerson?: string | null;
  contactMobile?: string | null;
  priorityWeight: number;
  isActive: boolean;
  farmerCount?: number;
  rateCardCount?: number;
}

interface RentalService {
  id: string;
  code?: string;
  name: string;
  billingUnit?: string;
  billing_unit?: string;
}

interface RateCard {
  id: string;
  rentalServiceId?: string;
  rental_service_id?: string;
  serviceName?: string;
  service_name?: string;
  farmerGroupId?: string | null;
  farmer_group_id?: string | null;
  groupName?: string | null;
  group_name?: string | null;
  billingUnit?: string;
  billing_unit?: string;
  rateAmount?: number | string;
  rate_amount?: number | string;
  depositAmount?: number | string;
  deposit_amount?: number | string;
  notes?: string | null;
  effectiveFrom?: string;
  effective_from?: string;
}

export default function RatesTravelPage() {
  const { isManager } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'rates' | 'groups' | 'travel'>('rates');
  const [villages, setVillages] = useState<Village[]>([]);
  const [travelTimes, setTravelTimes] = useState<TravelTimeRow[]>([]);
  const [groups, setGroups] = useState<FarmerGroup[]>([]);
  const [services, setServices] = useState<RentalService[]>([]);
  const [rateCards, setRateCards] = useState<RateCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modals
  const [rateOpen, setRateOpen] = useState(false);
  const [rateForm, setRateForm] = useState({
    rentalServiceId: '',
    farmerGroupId: '',
    billingUnit: 'HOUR',
    rateAmount: '',
    depositAmount: '0',
    notes: '',
  });

  const [groupOpen, setGroupOpen] = useState(false);
  const [groupForm, setGroupForm] = useState({
    code: '',
    name: '',
    contactPerson: '',
    contactMobile: '',
    priorityWeight: '10',
    description: '',
  });

  const [travelOpen, setTravelOpen] = useState(false);
  const [travelForm, setTravelForm] = useState({
    fromVillageId: '',
    toVillageId: '',
    estimatedMinutes: '20',
    distanceKm: '8',
    symmetric: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vl, tt, gr, sv, rc] = await Promise.all([
        apiRequest<Village[]>('/api/farmers/villages'),
        apiRequest<TravelTimeRow[]>('/api/farmers/travel-times'),
        apiRequest<FarmerGroup[]>('/api/farmers/groups'),
        apiRequest<RentalService[]>('/api/bookings/services'),
        apiRequest<RateCard[]>('/api/bookings/rate-cards'),
      ]);
      setVillages(Array.isArray(vl) ? vl : []);
      setTravelTimes(Array.isArray(tt) ? tt : []);
      setGroups(Array.isArray(gr) ? gr : []);
      setServices(Array.isArray(sv) ? sv : []);
      setRateCards(Array.isArray(rc) ? rc : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load rates and travel data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isManager) load();
    else setLoading(false);
  }, [isManager, load]);

  if (!isManager) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Access Restricted</h2>
        <p className="text-sm text-slate-500 mt-1">
          Rate cards, farmer groups, and the travel-time matrix are managed by owners and managers.
        </p>
      </Card>
    );
  }

  const onSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/bookings/rate-cards', {
        method: 'POST',
        body: {
          rentalServiceId: rateForm.rentalServiceId,
          farmerGroupId: rateForm.farmerGroupId || null,
          billingUnit: rateForm.billingUnit,
          rateAmount: Number(rateForm.rateAmount),
          depositAmount: Number(rateForm.depositAmount || 0),
          notes: rateForm.notes.trim() || null,
        },
      });
      toast.success('Rate card saved');
      setRateOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save rate card');
    } finally {
      setSaving(false);
    }
  };

  const onSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/farmers/groups', {
        method: 'POST',
        body: {
          code: groupForm.code.trim().toUpperCase(),
          name: groupForm.name.trim(),
          contactPerson: groupForm.contactPerson.trim() || null,
          contactMobile: groupForm.contactMobile.trim() || null,
          priorityWeight: Number(groupForm.priorityWeight || 0),
          description: groupForm.description.trim() || null,
        },
      });
      toast.success('Farmer group created');
      setGroupOpen(false);
      setGroupForm({ code: '', name: '', contactPerson: '', contactMobile: '', priorityWeight: '10', description: '' });
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create farmer group');
    } finally {
      setSaving(false);
    }
  };

  const onSaveTravel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (travelForm.fromVillageId === travelForm.toVillageId) {
      toast.error('Please pick two different villages');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/farmers/travel-times', {
        method: 'POST',
        body: {
          fromVillageId: travelForm.fromVillageId,
          toVillageId: travelForm.toVillageId,
          estimatedMinutes: Number(travelForm.estimatedMinutes),
          distanceKm: travelForm.distanceKm ? Number(travelForm.distanceKm) : null,
          symmetric: travelForm.symmetric,
        },
      });
      toast.success('Travel time saved');
      setTravelOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save travel time');
    } finally {
      setSaving(false);
    }
  };

  const serviceName = (id?: string) => services.find((s) => s.id === id)?.name || '—';
  const groupName = (id?: string | null) =>
    id ? groups.find((g) => g.id === id)?.name || 'Group' : 'Standard (All Farmers)';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rates & Travel Matrix"
        subtitle="Manage agreed group rate cards, farmer cooperatives, and village-to-village driving times"
        actions={
          <div className="flex flex-wrap gap-2">
            {tab === 'rates' && (
              <button
                type="button"
                onClick={() => {
                  const first = services[0];
                  setRateForm({
                    rentalServiceId: first?.id || '',
                    farmerGroupId: '',
                    billingUnit: (first?.billingUnit ?? first?.billing_unit ?? 'HOUR').toUpperCase(),
                    rateAmount: '',
                    depositAmount: '0',
                    notes: '',
                  });
                  setRateOpen(true);
                }}
                className={btnPrimary}
              >
                <Plus className="w-4 h-4" /> New Rate Card
              </button>
            )}
            {tab === 'groups' && (
              <button type="button" onClick={() => setGroupOpen(true)} className={btnPrimary}>
                <Plus className="w-4 h-4" /> New Farmer Group
              </button>
            )}
            {tab === 'travel' && (
              <button
                type="button"
                onClick={() => {
                  setTravelForm({
                    fromVillageId: villages[0]?.id || '',
                    toVillageId: villages[1]?.id || villages[0]?.id || '',
                    estimatedMinutes: '20',
                    distanceKm: '8',
                    symmetric: true,
                  });
                  setTravelOpen(true);
                }}
                className={btnPrimary}
              >
                <Plus className="w-4 h-4" /> Set Travel Time
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Rate Cards" value={rateCards.length} icon={Tags} tone="green" hint={`${services.length} rental services`} />
        <StatCard label="Farmer Groups" value={groups.length} icon={Users} tone="blue" hint="SHGs & village cooperatives" />
        <StatCard label="Travel Routes" value={travelTimes.length} icon={Route} tone="amber" hint={`${villages.length} villages`} />
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-medium">
        {(
          [
            ['rates', 'Group Rate Cards'],
            ['groups', 'Farmer Groups'],
            ['travel', 'Travel-Time Matrix'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg cursor-pointer transition-colors ${
              tab === key ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState label="Loading rates and travel matrix..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === 'rates' ? (
        <Card>
          {rateCards.length === 0 ? (
            <EmptyState title="No rate cards yet" description="Create standard or farmer-group agreed rates for your services." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">Service</th>
                    <th className="px-4 py-3">Applies To</th>
                    <th className="px-4 py-3">Billing Unit</th>
                    <th className="px-4 py-3 text-right">Rate (₹)</th>
                    <th className="px-4 py-3 text-right">Deposit (₹)</th>
                    <th className="px-6 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rateCards.map((rc) => {
                    const gId = rc.farmerGroupId ?? rc.farmer_group_id;
                    return (
                      <tr key={rc.id} className="hover:bg-emerald-50/20">
                        <td className="px-6 py-3.5 font-medium text-slate-900">
                          {rc.serviceName ?? rc.service_name ?? serviceName(rc.rentalServiceId ?? rc.rental_service_id)}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            status={gId ? 'confirmed' : 'active'}
                            label={rc.groupName ?? rc.group_name ?? groupName(gId)}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {rc.billingUnit ?? rc.billing_unit ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-emerald-700">
                          ₹{Number(rc.rateAmount ?? rc.rate_amount ?? 0).toFixed(2)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">
                          ₹{Number(rc.depositAmount ?? rc.deposit_amount ?? 0).toFixed(0)}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-slate-500">{rc.notes || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : tab === 'groups' ? (
        <Card>
          {groups.length === 0 ? (
            <EmptyState title="No farmer groups yet" description="Add cooperatives or SHGs to assign priority weights and agreed group rates." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">Group</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3 text-right">Priority Weight</th>
                    <th className="px-4 py-3 text-right">Farmers</th>
                    <th className="px-6 py-3 text-right">Rate Cards</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groups.map((g) => (
                    <tr key={g.id} className="hover:bg-emerald-50/20">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">{g.name}</p>
                        <p className="text-xs text-slate-500">{g.code}{g.description ? ` · ${g.description}` : ''}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {g.contactPerson || '—'}
                        {g.contactMobile && <span className="block text-slate-400">{g.contactMobile}</span>}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium">{g.priorityWeight}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{g.farmerCount ?? 0}</td>
                      <td className="px-6 py-3.5 text-right tabular-nums">{g.rateCardCount ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          {travelTimes.length === 0 ? (
            <EmptyState title="No travel routes configured" description="Set driving minutes between villages so scheduling respects travel buffers." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">From Village</th>
                    <th className="px-4 py-3">To Village</th>
                    <th className="px-4 py-3 text-right">Drive Time (mins)</th>
                    <th className="px-6 py-3 text-right">Distance (km)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {travelTimes.map((t) => (
                    <tr key={t.id} className="hover:bg-emerald-50/20">
                      <td className="px-6 py-3.5 font-medium text-slate-900">
                        {t.fromVillage.name} <span className="text-xs font-normal text-slate-500">({t.fromVillage.district})</span>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        {t.toVillage.name} <span className="text-xs font-normal text-slate-500">({t.toVillage.district})</span>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-amber-700">
                        {t.estimatedMinutes} min
                      </td>
                      <td className="px-6 py-3.5 text-right tabular-nums text-slate-600">
                        {t.distanceKm != null ? `${Number(t.distanceKm).toFixed(1)} km` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* New Rate Card Modal */}
      <Modal open={rateOpen} onClose={() => setRateOpen(false)} title="Create Rate Card">
        <form onSubmit={onSaveRate} className="space-y-4">
          <InputField label="Rental Service" required>
            <select
              required
              value={rateForm.rentalServiceId}
              onChange={(e) => {
                const sv = services.find((s) => s.id === e.target.value);
                setRateForm({
                  ...rateForm,
                  rentalServiceId: e.target.value,
                  billingUnit: (sv?.billingUnit ?? sv?.billing_unit ?? rateForm.billingUnit).toUpperCase(),
                });
              }}
              className={inputCls}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </InputField>
          <InputField label="Farmer Group (leave blank for standard rate)">
            <select
              value={rateForm.farmerGroupId}
              onChange={(e) => setRateForm({ ...rateForm, farmerGroupId: e.target.value })}
              className={inputCls}
            >
              <option value="">Standard Rate (All Farmers)</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name} ({g.code})</option>
              ))}
            </select>
          </InputField>
          <div className="grid grid-cols-3 gap-3">
            <InputField label="Unit" required>
              <select
                value={rateForm.billingUnit}
                onChange={(e) => setRateForm({ ...rateForm, billingUnit: e.target.value })}
                className={inputCls}
              >
                <option value="HOUR">Hour</option>
                <option value="ACRE">Acre</option>
                <option value="DAY">Day</option>
              </select>
            </InputField>
            <InputField label="Rate (₹)" required>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={rateForm.rateAmount}
                onChange={(e) => setRateForm({ ...rateForm, rateAmount: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Deposit (₹)">
              <input
                type="number"
                min="0"
                step="1"
                value={rateForm.depositAmount}
                onChange={(e) => setRateForm({ ...rateForm, depositAmount: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <InputField label="Notes">
            <input
              value={rateForm.notes}
              onChange={(e) => setRateForm({ ...rateForm, notes: e.target.value })}
              className={inputCls}
              placeholder="e.g. Kharif cooperative discount"
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Rate Card
            </button>
          </div>
        </form>
      </Modal>

      {/* New Farmer Group Modal */}
      <Modal open={groupOpen} onClose={() => setGroupOpen(false)} title="Create Farmer Group">
        <form onSubmit={onSaveGroup} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Group Code" required>
              <input
                required
                value={groupForm.code}
                onChange={(e) => setGroupForm({ ...groupForm, code: e.target.value })}
                className={inputCls}
                placeholder="e.g. SHG-SEHORE"
              />
            </InputField>
            <InputField label="Priority Weight">
              <input
                type="number"
                min="-50"
                max="100"
                value={groupForm.priorityWeight}
                onChange={(e) => setGroupForm({ ...groupForm, priorityWeight: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <InputField label="Group Name" required>
            <input
              required
              value={groupForm.name}
              onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              className={inputCls}
              placeholder="e.g. Sehore Kisan Cooperative"
            />
          </InputField>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Contact Person">
              <input
                value={groupForm.contactPerson}
                onChange={(e) => setGroupForm({ ...groupForm, contactPerson: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Contact Mobile">
              <input
                value={groupForm.contactMobile}
                onChange={(e) => setGroupForm({ ...groupForm, contactMobile: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <InputField label="Description">
            <input
              value={groupForm.description}
              onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
              className={inputCls}
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setGroupOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Create Group
            </button>
          </div>
        </form>
      </Modal>

      {/* Set Travel Time Modal */}
      <Modal open={travelOpen} onClose={() => setTravelOpen(false)} title="Set Village Travel Time">
        <form onSubmit={onSaveTravel} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <InputField label="From Village" required>
              <select
                required
                value={travelForm.fromVillageId}
                onChange={(e) => setTravelForm({ ...travelForm, fromVillageId: e.target.value })}
                className={inputCls}
              >
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>{v.name} ({v.district})</option>
                ))}
              </select>
            </InputField>
            <InputField label="To Village" required>
              <select
                required
                value={travelForm.toVillageId}
                onChange={(e) => setTravelForm({ ...travelForm, toVillageId: e.target.value })}
                className={inputCls}
              >
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>{v.name} ({v.district})</option>
                ))}
              </select>
            </InputField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Estimated Drive Time (mins)" required>
              <input
                required
                type="number"
                min="0"
                value={travelForm.estimatedMinutes}
                onChange={(e) => setTravelForm({ ...travelForm, estimatedMinutes: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Distance (km)">
              <input
                type="number"
                min="0"
                step="0.1"
                value={travelForm.distanceKm}
                onChange={(e) => setTravelForm({ ...travelForm, distanceKm: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={travelForm.symmetric}
              onChange={(e) => setTravelForm({ ...travelForm, symmetric: e.target.checked })}
              className="rounded border-slate-300 text-emerald-700"
            />
            Apply symmetrically (save return trip with same time & distance)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTravelOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Travel Time
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
