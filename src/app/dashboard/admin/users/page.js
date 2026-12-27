'use client';

import { useState, useEffect, useCallback, useContext } from 'react';
import { Search, Users, KeyRound, Plus, X, Shield, UserCheck, UserX, Check } from 'lucide-react';
import { ToastContext } from '@/app/dashboard/layout';

const ROLE_BADGES = {
  admin: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/60',
  doctor: 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200/70 dark:border-teal-800/60',
  reception: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60',
  super_admin: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/60',
};

function initials(name) {
  return (name || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

export default function PlatformUsersPage() {
  const { showToast, clinicsList } = useContext(ToastContext) || {};
  const [users, setUsers] = useState([]);
  const [clinicRoles, setClinicRoles] = useState({});
  const [fetchedClinics, setFetchedClinics] = useState([]);
  const clinics = clinicsList?.length ? clinicsList : fetchedClinics;
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [clinicFilter, setClinicFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editingRolesUserId, setEditingRolesUserId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ clinicId: '', name: '', email: '', roles: ['admin', 'doctor'], password: '' });

  useEffect(() => {
    if (clinicsList?.length) return;
    fetch('/api/dashboard/clinics')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.clinics?.length) setFetchedClinics(d.clinics);
      })
      .catch(() => {});
  }, [clinicsList]);

  const loadUsers = useCallback(async (query = '', cId = '') => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (query) qs.set('q', query);
      if (cId) qs.set('clinicId', cId);
      const res = await fetch(`/api/dashboard/admin/users?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setUsers(data.users || []);
        setClinicRoles(data.clinicRoles || {});
      }
      else showToast?.(data.error || 'Failed to load users', 'error');
    } catch {
      showToast?.('Network error', 'error');
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    const t = setTimeout(() => loadUsers(q, clinicFilter), 200);
    return () => clearTimeout(t);
  }, [q, clinicFilter, loadUsers]);

  async function handleCreateUser(e) {
    e.preventDefault();
    setSaving(true);
    const payload = { ...form, clinicId: form.clinicId || clinics[0]?.id || '' };
    try {
      const res = await fetch('/api/dashboard/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.(`Added ${form.name}`, 'success');
        setForm(f => ({ ...f, name: '', email: '', password: '' }));
        setShowAdd(false);
        loadUsers(q, clinicFilter);
      } else {
        showToast?.(data.error || 'Failed to create user', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
    setSaving(false);
  }

  async function updateUser(id, payload, msg) {
    try {
      const res = await fetch('/api/dashboard/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.(msg, 'success');
        loadUsers(q, clinicFilter);
      } else {
        showToast?.(data.error || 'Update failed', 'error');
      }
    } catch {
      showToast?.('Network error', 'error');
    }
  }

  async function handleResetPassword(user) {
    const pw = window.prompt(`Enter new password (min 6 chars) for ${user.email}:`);
    if (!pw) return;
    if (pw.length < 6) {
      showToast?.('Password must be at least 6 characters', 'error');
      return;
    }
    await updateUser(user.id, { password: pw }, `Password reset for ${user.email}`);
  }

  async function toggleUserRole(user, roleKey) {
    const current = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
    const nextRoles = current.includes(roleKey) ? current.filter(r => r !== roleKey) : [...current, roleKey];
    if (nextRoles.length === 0) {
      showToast?.('User must have at least one role', 'error');
      return;
    }
    await updateUser(user.id, { roles: nextRoles }, `Updated roles for ${user.name}`);
  }

  const filtered = roleFilter === 'all'
    ? users
    : users.filter(u => (Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).includes(roleFilter));
  const activeCount = users.filter(u => u.is_active).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-200 dark:border-gray-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">Clinic Users &amp; Access</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {users.length} total users · {activeCount} active across {clinics.length} clinic{clinics.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          Add Clinic User
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search by name, email, or clinic..."
            className="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
        <select
          value={clinicFilter}
          onChange={e => setClinicFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-xs font-medium text-gray-700 dark:text-gray-200"
        >
          <option value="">All clinics</option>
          {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="inline-flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl h-10 shrink-0">
          {[['all', 'All'], ['admin', 'Admin'], ['doctor', 'Doctor'], ['reception', 'Reception']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
              className={`px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                roleFilter === key
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white dark:bg-gray-900 rounded-xl p-4 border border-gray-200 dark:border-gray-800 animate-pulse flex items-center gap-4">
              <div className="w-9 h-9 rounded-lg bg-gray-200 dark:bg-gray-700" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
                <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 text-center py-14 px-4">
          <Users className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No clinic users found</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto mt-1">
            {q || clinicFilter || roleFilter !== 'all'
              ? 'Try adjusting your search or filters'
              : 'Click Add Clinic User to create staff logins for a clinic'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-visible">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">User</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Clinic</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Role</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {filtered.map(u => (
                  <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-700 dark:text-gray-200 font-semibold text-xs shrink-0">
                          {initials(u.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{u.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{u.clinic_name}</p>
                      <p className="text-xs text-gray-400">{u.clinic_slug}</p>
                    </td>
                    <td className="px-5 py-3.5 relative">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).map(rk => (
                          <span
                            key={rk}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold capitalize ${
                              ROLE_BADGES[rk] || 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            {rk.replace('_', ' ')}
                          </span>
                        ))}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setEditingRolesUserId(prev => (prev === u.id ? null : u.id))}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-[11px] font-medium text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:border-gray-400 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Edit
                          </button>
                          {editingRolesUserId === u.id && (
                            <div className="absolute left-0 top-full mt-1.5 z-30 w-48 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl p-2 space-y-1">
                              <div className="flex items-center justify-between px-2 py-1 border-b border-gray-100 dark:border-gray-800">
                                <span className="text-[11px] font-semibold text-gray-500 uppercase">Assign Roles</span>
                                <button type="button" onClick={() => setEditingRolesUserId(null)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              {(() => {
                                const custom = (clinicRoles[u.clinic_id] || []).filter(r => !['admin', 'doctor', 'reception'].includes(r.key));
                                const roleOpts = [
                                  { key: 'admin', label: 'Admin' },
                                  { key: 'doctor', label: 'Doctor' },
                                  { key: 'reception', label: 'Reception' },
                                  ...custom,
                                ];
                                return roleOpts.map(({ key: rk, label }) => {
                                  const userRoleList = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role];
                                  const active = userRoleList.includes(rk);
                                  return (
                                    <label
                                      key={rk}
                                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-medium text-gray-800 dark:text-gray-200 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={active}
                                        onChange={() => toggleUserRole(u, rk)}
                                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                      />
                                      {label}
                                    </label>
                                  );
                                });
                              })()}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => updateUser(u.id, { is_active: !u.is_active }, `${u.name} ${u.is_active ? 'deactivated' : 'activated'}`)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300 hover:bg-red-100'
                        }`}
                      >
                        {u.is_active ? <UserCheck className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                        {u.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleResetPassword(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Reset Password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map(u => (
              <div key={u.id} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center font-semibold text-xs shrink-0">
                      {initials(u.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{u.name}</p>
                      <p className="text-xs text-gray-500 truncate">{u.email}</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-gray-500 shrink-0">{u.clinic_name}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex flex-wrap items-center gap-1.5 relative">
                    {(Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).map(rk => (
                      <span
                        key={rk}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${
                          ROLE_BADGES[rk] || 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        {rk.replace('_', ' ')}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setEditingRolesUserId(prev => (prev === `${u.id}-m` ? null : `${u.id}-m`))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-[11px] font-medium text-gray-500 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Edit
                    </button>
                    {editingRolesUserId === `${u.id}-m` && (
                      <div className="absolute left-0 top-full mt-1.5 z-30 w-48 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl p-2 space-y-1">
                        {(() => {
                          const custom = (clinicRoles[u.clinic_id] || []).filter(r => !['admin', 'doctor', 'reception'].includes(r.key));
                          const roleOpts = [
                            { key: 'admin', label: 'Admin' },
                            { key: 'doctor', label: 'Doctor' },
                            { key: 'reception', label: 'Reception' },
                            ...custom,
                          ];
                          return roleOpts.map(({ key: rk, label }) => {
                            const userRoleList = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role];
                            return (
                              <label key={rk} className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={userRoleList.includes(rk)}
                                  onChange={() => toggleUserRole(u, rk)}
                                  className="rounded border-gray-300 text-blue-600"
                                />
                                {label}
                              </label>
                            );
                          });
                        })()}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateUser(u.id, { is_active: !u.is_active }, `${u.name} ${u.is_active ? 'deactivated' : 'activated'}`)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}
                    >
                      {u.is_active ? 'Active' : 'Inactive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResetPassword(u)}
                      className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium"
                    >
                      Reset PW
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add Clinic User Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowAdd(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-gray-50 to-blue-50/60 dark:from-gray-800/50 dark:to-blue-900/20 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">Add Clinic User</h3>
              </div>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Clinic</label>
                <select
                  required
                  value={form.clinicId || clinics[0]?.id || ''}
                  onChange={e => setForm(f => ({ ...f, clinicId: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                >
                  {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Dr. M. Vishnu Vardhan"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                />
              </div>
              <div>
                <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="doctor@clinic.com"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                />
              </div>
              <div>
                <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1.5">Roles (select one or more)</label>
                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const targetClinicId = form.clinicId || clinics[0]?.id || '';
                    const custom = (clinicRoles[targetClinicId] || []).filter(r => !['admin', 'doctor', 'reception'].includes(r.key));
                    const roleOpts = [
                      { key: 'admin', label: 'Clinic Admin' },
                      { key: 'doctor', label: 'Doctor' },
                      { key: 'reception', label: 'Reception' },
                      ...custom,
                    ];
                    return roleOpts.map(({ key: rk, label }) => {
                      const active = form.roles.includes(rk);
                      return (
                        <button
                          key={rk}
                          type="button"
                          onClick={() => setForm(f => {
                            const next = f.roles.includes(rk) ? f.roles.filter(r => r !== rk) : [...f.roles, rk];
                            return { ...f, roles: next.length ? next : f.roles };
                          })}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    });
                  })()}
                </div>
              </div>
              <div>
                <label className="block font-medium text-gray-600 dark:text-gray-400 mb-1">Password (min 6 characters)</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-medium cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                  {saving ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
