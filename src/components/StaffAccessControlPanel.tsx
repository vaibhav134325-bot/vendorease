import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChefHat,
  KeyRound,
  Lock,
  Plus,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Truck,
  UserCheck,
  UserX,
  Wallet,
} from 'lucide-react';
import { formatINR, useVendorEase } from '../context/VendorEaseContext';
import {
  PERMISSION_DEFINITIONS,
  getSuggestedRolePermissions,
  normalizeStaffPermissions,
} from '../lib/rbacEngine';
import type {
  StaffMember,
  StaffPermissionKey,
  StaffPermissions,
  StaffRole,
} from '../types/vendorease';

function formatTime(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ROLE_META: Record<StaffRole, { label: string; icon: typeof ChefHat; badge: string }> = {
  owner: {
    label: 'Owner / Co-Owner',
    icon: ShieldCheck,
    badge: 'bg-[#FDF6E9] text-[#8A611C] border-[#D9AD63]/50',
  },
  kitchen: {
    label: 'Kitchen Staff',
    icon: ChefHat,
    badge: 'bg-[#DDF5EF] text-[#0A6E60] border-[#0E9F8A]/35',
  },
  delivery: {
    label: 'Delivery Staff',
    icon: Truck,
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
  },
};

export function StaffAccessControlPanel({
  mode = 'all',
}: {
  mode?: 'all' | 'permissions';
}) {
  const {
    restaurant,
    selectedRestaurantId,
    currentUser,
    staffMembers,
    staffPrivateRecords,
    staffActivityLogs,
    upsertStaffMember,
    toggleStaffActive,
    updateStaffPermissions,
    removeStaffMember,
    saveStaffPrivateRecord,
  } = useVendorEase();

  const [uid, setUid] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<StaffRole>('kitchen');
  const [draftPerms, setDraftPerms] = useState<StaffPermissions>(() =>
    getSuggestedRolePermissions('kitchen')
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedHrStaff, setSelectedHrStaff] = useState<StaffMember | null>(null);
  const [hrEmpCode, setHrEmpCode] = useState('');
  const [hrSalary, setHrSalary] = useState('');
  const [hrAccount, setHrAccount] = useState('');
  const [hrEmergency, setHrEmergency] = useState('');
  const [hrNotes, setHrNotes] = useState('');
  const [hrSaving, setHrSaving] = useState(false);

  const [activeSubTab, setActiveSubTab] = useState<'directory' | 'permissions' | 'logs'>(
    mode === 'permissions' ? 'permissions' : 'directory'
  );

  const sortedStaff = useMemo(
    () =>
      [...staffMembers].sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.role.localeCompare(b.role);
      }),
    [staffMembers]
  );

  const handleRolePreset = (nextRole: StaffRole) => {
    setRole(nextRole);
    setDraftPerms(getSuggestedRolePermissions(nextRole));
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!uid.trim()) {
      setError('Enter the employee Firebase Auth UID (shown on their Access Denied screen).');
      return;
    }
    if (!displayName.trim()) {
      setError('Enter the employee display name.');
      return;
    }
    setSaving(true);
    try {
      await upsertStaffMember(uid.trim(), email.trim(), displayName.trim(), role, {
        phone: phone.trim(),
        isActive: true,
        permissions: draftPerms,
      });
      setNotice(`Saved ${displayName.trim()} as ${ROLE_META[role].label} with explicit permissions.`);
      setUid('');
      setDisplayName('');
      setEmail('');
      setPhone('');
      setDraftPerms(getSuggestedRolePermissions(role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save staff member.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePermission = async (member: StaffMember, key: StaffPermissionKey) => {
    if (member.role === 'owner') return;
    setError(null);
    const current = normalizeStaffPermissions(member.permissions, member.role);
    const next: StaffPermissions = { ...current, [key]: !current[key] };
    try {
      await updateStaffPermissions(member.uid, next);
      setNotice(
        `${next[key] ? 'Granted' : 'Revoked'} "${key}" for ${member.displayName}. Change takes effect immediately in Firestore Security Rules.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission.');
    }
  };

  const openHrDrawer = (member: StaffMember) => {
    const rec = staffPrivateRecords.find((r) => r.uid === member.uid);
    setSelectedHrStaff(member);
    setHrEmpCode(rec?.employeeCode || '');
    setHrSalary(rec?.monthlySalary !== undefined ? String(rec.monthlySalary) : '');
    setHrAccount(rec?.payoutAccountMasked || '');
    setHrEmergency(rec?.emergencyContact || '');
    setHrNotes(rec?.hrNotes || '');
  };

  const handleSaveHr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHrStaff) return;
    setHrSaving(true);
    setError(null);
    try {
      await saveStaffPrivateRecord(selectedHrStaff.uid, {
        employeeCode: hrEmpCode,
        monthlySalary: hrSalary ? Number(hrSalary) : 0,
        payoutAccountMasked: hrAccount,
        emergencyContact: hrEmergency,
        hrNotes,
      });
      setNotice(`Saved owner-only HR record for ${selectedHrStaff.displayName}.`);
      setSelectedHrStaff(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save HR record.');
    } finally {
      setHrSaving(false);
    }
  };

  const activeCount = staffMembers.filter((s) => s.isActive).length;
  const deactivatedCount = staffMembers.filter((s) => !s.isActive).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#101B2D] p-6 text-white">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#D9AD63]">
              <Shield className="h-3.5 w-3.5" />
              Staff Access Control · Default-Deny RBAC
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">
              Roles, Permissions & Audit Log
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Scoped strictly to <strong className="text-white">{restaurant?.name}</strong>{' '}
              <code className="rounded bg-[#17263D] px-1.5 py-0.5 text-[11px] text-[#0E9F8A]">
                {selectedRestaurantId}
              </code>
              . Permissions are enforced at Firestore Security Rules, not just UI toggles.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-[#243754] bg-[#17263D] px-3.5 py-2.5">
              <div className="font-mono text-lg font-bold text-[#0E9F8A]">{activeCount}</div>
              <div className="text-[11px] text-slate-300">Active</div>
            </div>
            <div className="rounded-xl border border-[#243754] bg-[#17263D] px-3.5 py-2.5">
              <div className="font-mono text-lg font-bold text-[#D9AD63]">{deactivatedCount}</div>
              <div className="text-[11px] text-slate-300">Disabled</div>
            </div>
            <div className="rounded-xl border border-[#243754] bg-[#17263D] px-3.5 py-2.5">
              <div className="font-mono text-lg font-bold text-white">{staffActivityLogs.length}</div>
              <div className="text-[11px] text-slate-300">Logs</div>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#0E9F8A]/35 bg-[#DDF5EF] px-4 py-3 text-xs font-semibold text-[#0A6E60] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#E3E8F0] pb-3">
        {[
          { id: 'directory' as const, label: 'Staff Accounts & Add', icon: UserCheck },
          { id: 'permissions' as const, label: 'Permission Matrix', icon: KeyRound },
          { id: 'logs' as const, label: 'Login & Activity Log', icon: Activity },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#101B2D] text-white'
                  : 'bg-white border border-[#DCE3EC] text-[#5B677B] hover:text-[#101B2D]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Add Staff + Directory */}
      {activeSubTab === 'directory' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={handleAddStaff}
            className="ve-card rounded-2xl p-5 space-y-4 xl:col-span-5"
          >
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#0E9F8A]" />
              <h3 className="font-display text-base font-bold text-[#101B2D]">
                Add or Update Staff Account
              </h3>
            </div>
            <p className="text-xs text-[#5B677B]">
              Ask the staff member to open <code>/staff/login</code> and sign in with Google once, then copy their Firebase Auth UID from the screen.
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#182435]">Firebase Auth UID *</label>
                <input
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  placeholder="e.g. X8k2P..."
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm font-mono focus:border-[#0E9F8A] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#182435]">Display Name *</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Chef Rohan"
                    className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm focus:border-[#0E9F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#182435]">Phone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm focus:border-[#0E9F8A] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#182435]">Google Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@restaurant.in"
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm focus:border-[#0E9F8A] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#182435]">Assigned Role</label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(['kitchen', 'delivery', 'owner'] as StaffRole[]).map((r) => {
                    const meta = ROLE_META[r];
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRolePreset(r)}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#0A6E60]'
                            : 'border-[#DCE3EC] bg-white text-[#5B677B] hover:bg-[#F5F7FA]'
                        }`}
                      >
                        {r === 'owner' ? 'Co-Owner' : r === 'kitchen' ? 'Kitchen' : 'Delivery'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {role !== 'owner' && (
                <div className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B677B]">
                    Initial Permissions (Default-Deny)
                  </div>
                  {PERMISSION_DEFINITIONS.filter((p) => p.roles.includes(role)).map((def) => (
                    <label key={def.key} className="flex items-start gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftPerms[def.key]}
                        onChange={(e) =>
                          setDraftPerms((prev) => ({ ...prev, [def.key]: e.target.checked }))
                        }
                        className="mt-0.5 accent-[#0E9F8A]"
                      />
                      <span>
                        <strong className="text-[#182435]">{def.label}</strong>
                        {def.sensitive && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Sensitive
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#0E9F8A] py-2.5 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60 transition-colors"
            >
              {saving ? 'Saving...' : 'Save Staff Account & Permissions'}
            </button>
          </form>

          {/* Existing Staff List */}
          <div className="space-y-3 xl:col-span-7">
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Authorized Accounts ({sortedStaff.length})
            </h3>
            {sortedStaff.length === 0 ? (
              <div className="ve-card rounded-2xl p-8 text-center text-sm text-[#738094]">
                No staff accounts added yet. Add your first Kitchen or Delivery team member on the left.
              </div>
            ) : (
              sortedStaff.map((member) => {
                const meta = ROLE_META[member.role];
                const Icon = meta.icon;
                const hr = staffPrivateRecords.find((r) => r.uid === member.uid);
                const isSelf = currentUser?.uid === member.uid;
                return (
                  <div
                    key={member.uid}
                    className={`ve-card rounded-2xl p-4 space-y-3 ${
                      !member.isActive ? 'opacity-70 bg-slate-50' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-[#101B2D]">
                            {member.displayName}
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
                            <Icon className="h-3 w-3" />
                            {meta.label}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              member.isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {member.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </div>
                        <div className="text-xs text-[#5B677B] break-all">
                          {member.email || 'No email'} {member.phone ? `· ${member.phone}` : ''}
                        </div>
                        <div className="text-[11px] text-[#738094] font-mono">
                          UID: {member.uid} · Restaurant: {member.restaurantId || selectedRestaurantId}
                        </div>
                        {hr && (
                          <div className="inline-flex items-center gap-1.5 rounded-md bg-[#FDF6E9] px-2 py-0.5 text-[11px] font-medium text-[#8A611C]">
                            <Lock className="h-3 w-3" />
                            Owner-only HR: {hr.employeeCode || 'No code'} · Salary{' '}
                            {hr.monthlySalary ? formatINR(hr.monthlySalary) : 'Not set'}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openHrDrawer(member)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
                        >
                          <Wallet className="h-3.5 w-3.5 text-[#D9AD63]" />
                          Private HR
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void toggleStaffActive(member.uid, !member.isActive)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              member.isActive
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {member.isActive ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void removeStaffMember(member.uid)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                            title="Delete staff role record"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Granular Permission Matrix */}
      {activeSubTab === 'permissions' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#D9AD63]/40 bg-[#FDF6E9] px-4 py-3 text-xs text-[#6E4D16]">
            <strong>Security Guarantee:</strong> Kitchen and Delivery staff never receive access to owner bank details, UPI settings, revenue/profit reports, payment verification, API secrets, or other employees' private HR records. Every permission below defaults to <strong>OFF</strong> until explicitly granted by you.
          </div>

          {sortedStaff.filter((s) => s.role !== 'owner').length === 0 ? (
            <div className="ve-card rounded-2xl p-8 text-center text-sm text-[#738094]">
              Add a Kitchen or Delivery staff member first to configure individual permissions.
            </div>
          ) : (
            sortedStaff
              .filter((s) => s.role !== 'owner')
              .map((member) => {
                const perms = normalizeStaffPermissions(member.permissions, member.role);
                const relevantDefs = PERMISSION_DEFINITIONS.filter((d) =>
                  d.roles.includes(member.role)
                );
                return (
                  <div key={member.uid} className="ve-card rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-bold text-[#101B2D]">
                          {member.displayName}{' '}
                          <span className="text-xs font-normal text-[#738094]">
                            ({member.role} · {member.isActive ? 'Active' : 'Deactivated'})
                          </span>
                        </h4>
                        <p className="text-[11px] text-[#738094] font-mono">{member.uid}</p>
                      </div>
                      {!member.isActive && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-red-50 border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700">
                          <ShieldOff className="h-3 w-3" />
                          Blocked until reactivated
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {relevantDefs.map((def) => {
                        const enabled = perms[def.key];
                        return (
                          <button
                            key={def.key}
                            type="button"
                            onClick={() => void handleTogglePermission(member, def.key)}
                            className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                              enabled
                                ? 'border-[#0E9F8A] bg-[#DDF5EF]/50'
                                : 'border-[#E3E8F0] bg-[#F5F7FA]'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#101B2D]">
                                {def.label}
                                {def.sensitive && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Sensitive
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#5B677B]">{def.description}</p>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold uppercase ${
                                enabled
                                  ? 'bg-[#0E9F8A] text-white'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {enabled ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* Immutable Activity Logs */}
      {activeSubTab === 'logs' && (
        <div className="ve-card rounded-2xl overflow-hidden">
          <div className="border-b border-[#E3E8F0] px-5 py-3.5 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#101B2D]">
              Staff Login & Permission History (Immutable · Owner Only)
            </h3>
            <span className="text-xs text-[#738094]">{staffActivityLogs.length} entries</span>
          </div>
          {staffActivityLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#738094]">
              No staff activity events recorded yet. Events are logged automatically on login and permission changes.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F6]">
              {staffActivityLogs.map((log) => (
                <div key={log.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[#101B2D]">
                      {log.detail}
                    </div>
                    <div className="text-[11px] text-[#738094]">
                      Actor: {log.actorName || log.actorEmail || log.actorUid} ({log.actorRole})
                      {log.action ? ` · ${log.action}` : ''}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-[#5B677B] shrink-0">
                    {formatTime(log.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Owner-only Private HR Modal */}
      {selectedHrStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveHr}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#8A611C]">
                  <Lock className="h-3 w-3" />
                  Owner-Only Private HR Record
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#101B2D]">
                  {selectedHrStaff.displayName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHrStaff(null)}
                className="text-xs font-semibold text-[#738094] hover:text-[#101B2D]"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-[#5B677B]">
              Stored in <code>staffPrivate/{selectedHrStaff.uid}</code>. Firestore Security Rules block Kitchen, Delivery, and Customers from reading this record.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#182435]">Employee Code</label>
                <input
                  value={hrEmpCode}
                  onChange={(e) => setHrEmpCode(e.target.value)}
                  placeholder="EMP-01"
                  className="mt-1 h-9 w-full rounded-lg border border-[#DCE3EC] px-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#182435]">Monthly Salary (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={hrSalary}
                  onChange={(e) => setHrSalary(e.target.value)}
                  placeholder="18000"
                  className="mt-1 h-9 w-full rounded-lg border border-[#DCE3EC] px-2.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#182435]">Masked Payout Account</label>
              <input
                value={hrAccount}
                onChange={(e) => setHrAccount(e.target.value)}
                placeholder="HDFC ****4821"
                className="mt-1 h-9 w-full rounded-lg border border-[#DCE3EC] px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#182435]">Emergency Contact</label>
              <input
                value={hrEmergency}
                onChange={(e) => setHrEmergency(e.target.value)}
                placeholder="+91 ..."
                className="mt-1 h-9 w-full rounded-lg border border-[#DCE3EC] px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#182435]">Confidential HR Notes</label>
              <textarea
                rows={2}
                value={hrNotes}
                onChange={(e) => setHrNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] p-2.5 text-sm"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSelectedHrStaff(null)}
                className="flex-1 rounded-xl border border-[#DCE3EC] py-2 text-sm font-semibold text-[#182435]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={hrSaving}
                className="flex-1 rounded-xl bg-[#0E9F8A] py-2 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
              >
                {hrSaving ? 'Saving...' : 'Save Private Record'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
