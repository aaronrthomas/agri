'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, ShieldCheck, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDate, labelize } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Operator, User, UserRole } from '@/types';
import {
  PageHeader,
  Card,
  Modal,
  StatusBadge,
  LoadingState,
  ErrorState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

export default function UsersPage() {
  const { isOwner, user: currentUser } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'staff' as UserRole,
    operator_id: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, op] = await Promise.all([
        apiRequest<User[]>('/api/users'),
        apiRequest<Operator[]>('/api/operators'),
      ]);
      setUsers(u);
      setOperators(op);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOwner) load();
    else setLoading(false);
  }, [isOwner, load]);

  if (!isOwner) {
    return (
      <Card className="p-8 text-center">
        <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <h2 className="font-semibold text-slate-900">Owner Access Required</h2>
        <p className="text-sm text-slate-500 mt-1">Only the business owner can manage user accounts and roles.</p>
      </Card>
    );
  }

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          operator_id: form.role === 'operator' && form.operator_id ? Number(form.operator_id) : null,
        },
      });
      toast.success('User account created');
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: User) => {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: { active: !u.active },
      });
      toast.success(`${u.name} ${!u.active ? 'activated' : 'deactivated'}`);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update user');
    }
  };

  const unlinkedOperators = operators.filter((o) => !o.user_id);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users & Roles"
        subtitle="Manage owner, manager, staff and operator login accounts"
        actions={
          <button
            type="button"
            onClick={() => {
              setForm({ name: '', email: '', password: '', role: 'staff', operator_id: '' });
              setOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" />
            Add User Account
          </button>
        }
      />

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label="Loading users..." />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={load} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">User</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Linked Operator</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-emerald-50/30">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{u.name}</td>
                    <td className="px-4 py-3.5 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={u.role === 'owner' ? 'confirmed' : u.role === 'manager' ? 'service' : 'requested'} label={labelize(u.role)} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{u.operator_name || '—'}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={u.active ? 'active' : 'inactive'} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(u.created_at)}</td>
                    <td className="px-6 py-3.5 text-right">
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => toggleActive(u)}
                          className={`${btnSecondary} py-1 px-2.5 text-xs`}
                        >
                          {u.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Create User Account">
        <form onSubmit={onCreate} className="space-y-4">
          <InputField label="Full Name" required>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
          </InputField>
          <InputField label="Email" required>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
          </InputField>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Temporary Password (min 8 chars)" required>
              <input required minLength={8} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Role" required>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })} className={inputCls}>
                <option value="manager">Manager</option>
                <option value="staff">Staff</option>
                <option value="operator">Operator</option>
                <option value="owner">Owner</option>
              </select>
            </InputField>
          </div>
          {form.role === 'operator' && (
            <InputField label="Link to Operator Profile">
              <select value={form.operator_id} onChange={(e) => setForm({ ...form, operator_id: e.target.value })} className={inputCls}>
                <option value="">Not linked</option>
                {unlinkedOperators.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name} {op.phone ? `(${op.phone})` : ''}
                  </option>
                ))}
              </select>
            </InputField>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Create Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
