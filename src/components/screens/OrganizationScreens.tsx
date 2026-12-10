import React, { useMemo, useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { BRAND_IMAGES, DEFAULT_MCQ_CONFIG } from '../../data/seedData';
import {
  BranchInfo,
  ConcreteBranchId,
  McqQuestionConfig,
  StaffMember,
  UserRole,
} from '../../types/retail';
import { formatINR } from '../../utils/format';
import { processAndValidateLogo } from '../../utils/imageUpload';
import { downloadConsolidatedBranchesPdf } from '../../utils/pdfReports';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { CompactSearch } from '../ui/CompactSearch';
import { FilterMenu } from '../ui/FilterMenu';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

function formatShiftTime(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24 || '--:--';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

function calcShiftDuration(entry: string, exit: string): string {
  const [eh, em] = entry.split(':').map(Number);
  const [xh, xm] = exit.split(':').map(Number);
  if ([eh, em, xh, xm].some((n) => Number.isNaN(n))) return '';
  let mins = xh * 60 + xm - (eh * 60 + em);
  if (mins < 0) mins += 24 * 60;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs}h shift` : `${hrs}h ${rem}m`;
}

/* ---------------- STAFF, ATTENDANCE & INVITES SCREEN ---------------- */
export const StaffScreen: React.FC = () => {
  const {
    staff,
    attendance,
    branches,
    orders,
    selectedBranch,
    inviteCodes,
    isManagerOrOwner,
    addStaffMember,
    toggleStaffShift,
    updateStaffShiftTime,
    clockInStaff,
    clockOutStaff,
    createInviteCode,
    toggleInviteCode,
    showToast,
  } = useRetail();

  const [tab, setTab] = useState<'roster' | 'attendance' | 'performance'>('roster');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [role, setRole] = useState<StaffMember['role']>('POS Associate');
  const [branchId, setBranchId] = useState<ConcreteBranchId>(branches[0]?.id || 'flagship');
  const [entryTime, setEntryTime] = useState('10:00');
  const [exitTime, setExitTime] = useState('19:00');
  const [formError, setFormError] = useState('');

  const [shiftFilter, setShiftFilter] = useState<'All' | 'On Shift' | 'Off Shift'>('All');
  const [roleFilter, setRoleFilter] = useState<'All' | StaffMember['role']>('All');
  const [sortBy, setSortBy] = useState<'name' | 'sales-desc' | 'entry-time'>('name');
  const [search, setSearch] = useState('');
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [editEntry, setEditEntry] = useState('10:00');
  const [editExit, setEditExit] = useState('19:00');

  // Invite creation state
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, 'Owner'>>('POS Associate');
  const [inviteMaxUses, setInviteMaxUses] = useState('5');
  const [inviteBranches, setInviteBranches] = useState<string[]>(branches.map((b) => b.id));
  const [creatingInvite, setCreatingInvite] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = staff.filter((s) => {
      const matchBranch = selectedBranch === 'all' || s.branchId === selectedBranch;
      const matchShift = shiftFilter === 'All' || s.shiftStatus === shiftFilter;
      const matchRole = roleFilter === 'All' || s.role === roleFilter;
      const matchSearch =
        !q || s.name.toLowerCase().includes(q) || s.phone.toLowerCase().includes(q);
      return matchBranch && matchShift && matchRole && matchSearch;
    });
    if (sortBy === 'sales-desc') return [...list].sort((a, b) => b.salesThisMonth - a.salesThisMonth);
    if (sortBy === 'entry-time') return [...list].sort((a, b) => a.entryTime.localeCompare(b.entryTime));
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [staff, selectedBranch, shiftFilter, roleFilter, search, sortBy]);

  const filteredAttendance = useMemo(() => {
    return attendance
      .filter((a) => selectedBranch === 'all' || a.branchId === selectedBranch)
      .sort((a, b) => `${b.dateKey}${b.checkInTime}`.localeCompare(`${a.dateKey}${a.checkInTime}`));
  }, [attendance, selectedBranch]);

  const performanceRows = useMemo(() => {
    return staff.map((member) => {
      const logs = attendance.filter((a) => a.staffId === member.id);
      const totalHours = logs.reduce((s, l) => s + (l.hoursWorked ?? 0), 0);
      const shiftsCompleted = logs.filter((l) => l.status === 'Completed').length;
      const branchOrders = orders.filter((o) => o.branchId === member.branchId && o.status === 'Paid').length;
      return {
        member,
        totalHours: Math.round(totalHours * 10) / 10,
        shiftsCompleted,
        branchOrders,
      };
    });
  }, [staff, attendance, orders]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Please enter staff member name.');
      return;
    }
    if (!/^\d{10}$/.test(phoneDigits)) {
      setFormError('Phone number must be exactly 10 digits after +91.');
      return;
    }
    if (!entryTime || !exitTime) {
      setFormError('Please enter both entry time and exit time.');
      return;
    }

    await addStaffMember({
      name: name.trim(),
      phone: `+91 ${phoneDigits}`,
      role,
      branchId: branchId || branches[0]?.id || 'flagship',
      entryTime,
      exitTime,
      shiftStatus: 'On Shift',
    });
    setName('');
    setPhoneDigits('');
    setEntryTime('10:00');
    setExitTime('19:00');
    setFormError('');
    setShowAdd(false);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const targetBranches =
        inviteBranches.length > 0 ? inviteBranches : branches.map((b) => b.id);
      await createInviteCode({
        role: inviteRole,
        allowedBranchIds: targetBranches,
        maxUses: Number(inviteMaxUses) || 5,
      });
    } finally {
      setCreatingInvite(false);
    }
  };

  const activeFilterCount = (shiftFilter !== 'All' ? 1 : 0) + (roleFilter !== 'All' ? 1 : 0);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Staff, attendance & team invites
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Manage shifts, clock-in/clock-out logs, performance tracking, and team invite codes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-light-surface-container-low border border-light-outline-variant">
            {(['roster', 'attendance', 'performance'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3.5 py-1.5 rounded-full text-label-sm font-label capitalize cursor-pointer transition-all ${
                  tab === t
                    ? 'glass-btn-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {t === 'roster' ? 'Roster & Shifts' : t === 'attendance' ? 'Attendance Log' : 'Performance & Invites'}
              </button>
            ))}
          </div>

          {isManagerOrOwner && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="px-4 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="person_add" className="text-[18px]" />
              Add staff
            </button>
          )}
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSubmit}
          className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-md"
        >
          {formError && (
            <div className="px-4 py-2 rounded-xl bg-danger-container text-on-danger-container text-body-sm font-label">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Staff Name <span className="text-danger">*</span>
              </span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="e.g. Riya Sen"
                className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Phone Number (+91) <span className="text-danger">*</span>
              </span>
              <div className="flex items-stretch rounded-sm border border-light-outline-variant bg-light-surface-container-low focus-within:border-accent overflow-hidden">
                <span className="px-2.5 py-2 bg-light-surface-container border-r border-light-outline-variant font-mono text-body-sm font-semibold text-light-on-surface select-none">
                  +91
                </span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(e) => {
                    setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10));
                    if (formError) setFormError('');
                  }}
                  placeholder="9820144112"
                  className="flex-1 px-3 py-2 bg-transparent font-mono text-body-sm text-light-on-surface tabular-nums focus:outline-none"
                />
              </div>
            </label>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Role</span>
              <AnimatedSelect<StaffMember['role']>
                ariaLabel="Select staff role"
                value={role}
                onChange={setRole}
                options={[
                  { value: 'POS Associate', label: 'POS Associate' },
                  { value: 'Senior Stylist', label: 'Senior Stylist' },
                  { value: 'Store Manager', label: 'Store Manager' },
                  { value: 'Owner', label: 'Owner' },
                ]}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Branch</span>
              <AnimatedSelect<ConcreteBranchId>
                ariaLabel="Select staff branch"
                value={branchId}
                onChange={setBranchId}
                options={branches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Entry Time <span className="text-danger">*</span>
              </span>
              <input
                required
                type="time"
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Exit Time <span className="text-danger">*</span>
              </span>
              <input
                required
                type="time"
                value={exitTime}
                onChange={(e) => setExitTime(e.target.value)}
                className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setFormError('');
              }}
              className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 glass-btn-primary text-label-lg font-label cursor-pointer"
            >
              Save staff member
            </button>
          </div>
        </form>
      )}

      {tab === 'roster' && (
        <article className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Shift: <span className="text-light-on-surface">{shiftFilter}</span> · {filtered.length}{' '}
              {filtered.length === 1 ? 'member' : 'members'}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40">
                <AnimatedSelect
                  ariaLabel="Sort staff members"
                  icon="swap_vert"
                  align="right"
                  value={sortBy}
                  onChange={(val) => setSortBy(val as 'name' | 'sales-desc' | 'entry-time')}
                  buttonClassName="py-1.5"
                  options={[
                    { value: 'name', label: 'Name A–Z' },
                    { value: 'entry-time', label: 'Entry time' },
                    { value: 'sales-desc', label: 'Top sales' },
                  ]}
                />
              </div>
              <CompactSearch
                value={search}
                onChange={setSearch}
                placeholder="Search name or +91..."
                ariaLabel="Search staff"
              />
              <FilterMenu
                label="Filter staff & shifts"
                activeCount={activeFilterCount}
                groups={[
                  {
                    id: 'shift',
                    label: 'Shift Status',
                    value: shiftFilter,
                    options: [
                      { value: 'All', label: 'All' },
                      { value: 'On Shift', label: 'On Shift' },
                      { value: 'Off Shift', label: 'Off Shift' },
                    ],
                  },
                  {
                    id: 'role',
                    label: 'Role',
                    value: roleFilter,
                    options: [
                      { value: 'All', label: 'All' },
                      { value: 'POS Associate', label: 'POS Associate' },
                      { value: 'Senior Stylist', label: 'Senior Stylist' },
                      { value: 'Store Manager', label: 'Store Manager' },
                      { value: 'Owner', label: 'Owner' },
                    ],
                  },
                ]}
                onApply={(vals) => {
                  if (vals.shift) setShiftFilter(vals.shift as 'All' | 'On Shift' | 'Off Shift');
                  if (vals.role) setRoleFilter(vals.role as 'All' | StaffMember['role']);
                }}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center gap-3">
              <MaterialIcon name="badge" className="text-[34px] text-light-on-surface-variant" />
              <div>
                <p className="font-label text-label-lg text-light-on-surface">
                  {staff.length === 0 ? 'No staff members added yet' : 'No staff match'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  {staff.length === 0
                    ? 'Add store associates with their +91 number and daily entry/exit shift times.'
                    : 'Try adjusting your filter selection or clearing your search.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[34rem] overflow-y-auto card-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Name & Number
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Role & Branch
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Entry / Exit
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Live Clock-In/Out
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                      Shift Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filtered.map((s) => {
                    const isEditing = editingShiftId === s.id;
                    const openSession = attendance.find(
                      (a) => a.staffId === s.id && a.status === 'Checked In'
                    );
                    return (
                      <tr key={s.id} className="hover:bg-light-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm">
                          <p className="font-label text-label-lg text-light-on-surface">{s.name}</p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            {s.phone}
                          </p>
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <p className="font-body text-body-sm text-light-on-surface">{s.role}</p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {branches.find((b) => b.id === s.branchId)?.name ?? s.branchId}
                          </p>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface tabular-nums">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="time"
                                value={editEntry}
                                onChange={(e) => setEditEntry(e.target.value)}
                                className="px-2 py-1 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-mono-sm"
                              />
                              <input
                                type="time"
                                value={editExit}
                                onChange={(e) => setEditExit(e.target.value)}
                                className="px-2 py-1 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-mono-sm"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  updateStaffShiftTime(s.id, editEntry, editExit);
                                  setEditingShiftId(null);
                                }}
                                className="px-2.5 py-1 glass-btn-primary text-[11px] font-label cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingShiftId(null)}
                                className="px-2 py-1 glass-btn text-[11px] font-label cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div>
                                <p>
                                  {formatShiftTime(s.entryTime)} – {formatShiftTime(s.exitTime)}
                                </p>
                                <p className="font-body text-[11px] text-light-on-surface-variant">
                                  {calcShiftDuration(s.entryTime, s.exitTime)}
                                </p>
                              </div>
                              {isManagerOrOwner && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingShiftId(s.id);
                                    setEditEntry(s.entryTime);
                                    setEditExit(s.exitTime);
                                  }}
                                  title="Edit shift timings"
                                  className="w-7 h-7 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                                >
                                  <MaterialIcon name="schedule" className="text-[15px]" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          {openSession ? (
                            <button
                              type="button"
                              onClick={() => clockOutStaff(openSession.id)}
                              className="px-3 py-1.5 glass-btn text-label-sm font-label text-on-warning-container inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <MaterialIcon name="logout" className="text-[15px]" />
                              Check Out (in {openSession.checkInTime})
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => clockInStaff(s.id)}
                              className="px-3 py-1.5 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <MaterialIcon name="login" className="text-[15px]" />
                              Check In
                            </button>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <button
                            type="button"
                            onClick={() => toggleStaffShift(s.id)}
                            className={`font-label text-label-sm px-3 py-1 rounded-lg border cursor-pointer transition-colors ${
                              s.shiftStatus === 'On Shift'
                                ? 'bg-success-container text-on-success-container border-success/25'
                                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
                            }`}
                          >
                            {s.shiftStatus}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>
      )}

      {tab === 'attendance' && (
        <article className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant flex items-center justify-between">
            <div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Attendance History ({filteredAttendance.length})
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Every verified clock-in and clock-out log across shifts.
              </p>
            </div>
          </div>

          {filteredAttendance.length === 0 ? (
            <div className="p-10 text-center text-body-sm text-light-on-surface-variant">
              No attendance check-ins recorded yet. Use "Check In" on any staff row to start logging hours.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[32rem] overflow-y-auto card-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Staff Member
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Branch
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Date
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      In / Out
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                      Hours
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredAttendance.map((log) => (
                    <tr key={log.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-surface">
                        {log.staffName}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-body-sm text-light-on-surface-variant">
                        {branches.find((b) => b.id === log.branchId)?.name ?? log.branchId}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface">
                        {log.dateKey}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface">
                        {log.checkInTime} → {log.checkOutTime ?? 'Active'}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right font-mono text-mono-sm tabular-nums">
                        {log.hoursWorked !== undefined ? `${log.hoursWorked}h` : '--'}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        {log.status === 'Checked In' ? (
                          <button
                            type="button"
                            onClick={() => clockOutStaff(log.id)}
                            className="px-3 py-1 glass-btn text-label-sm font-label text-on-warning-container cursor-pointer"
                          >
                            Clock Out
                          </button>
                        ) : (
                          <span className="font-label text-label-sm text-on-success-container">
                            Completed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      )}

      {tab === 'performance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <article className="lg:col-span-7 curved-card bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden">
            <div className="p-gutter-md border-b border-light-outline-variant">
              <h3 className="font-title text-title-md text-light-on-surface">
                Staff Performance Report
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Logged shifts, verified floor hours, and branch POS coverage.
              </p>
            </div>
            {performanceRows.length === 0 ? (
              <div className="p-10 text-center text-body-sm text-light-on-surface-variant">
                Add staff members to track performance metrics.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[28rem] overflow-y-auto card-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                        Member
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Shifts
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Hours Worked
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Branch Paid Orders
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {performanceRows.map(({ member, totalHours, shiftsCompleted, branchOrders }) => (
                      <tr key={member.id}>
                        <td className="px-4 py-3">
                          <p className="font-label text-label-lg text-light-on-surface">{member.name}</p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {member.role} · {branches.find((b) => b.id === member.branchId)?.shortName}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">
                          {shiftsCompleted}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">
                          {totalHours} hrs
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">
                          {branchOrders}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>

          <article className="lg:col-span-5 curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-gutter-md flex flex-col gap-4">
            <div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Team Invite Codes
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Generate multi-branch invite codes so cashiers and managers join directly with RBAC permissions.
              </p>
            </div>

            {isManagerOrOwner ? (
              <>
                <form onSubmit={handleCreateInvite} className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Role
                      </span>
                      <AnimatedSelect<Exclude<UserRole, 'Owner'>>
                        ariaLabel="Invite role"
                        value={inviteRole}
                        onChange={setInviteRole}
                        options={[
                          { value: 'POS Associate', label: 'POS Associate' },
                          { value: 'Senior Stylist', label: 'Senior Stylist' },
                          { value: 'Store Manager', label: 'Store Manager' },
                        ]}
                      />
                    </div>
                    <div>
                      <span className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Max Uses
                      </span>
                      <input
                        type="number"
                        min="1"
                        max="500"
                        value={inviteMaxUses}
                        onChange={(e) => setInviteMaxUses(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Allowed Branches
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {branches.map((b) => {
                        const checked = inviteBranches.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              setInviteBranches((prev) =>
                                checked ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                              )
                            }
                            className={`px-3 py-1 rounded-full text-label-sm font-label border cursor-pointer ${
                              checked
                                ? 'glass-btn-primary'
                                : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                            }`}
                          >
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={creatingInvite}
                    className="px-4 py-2 glass-btn-primary text-label-sm font-label self-start cursor-pointer"
                  >
                    {creatingInvite ? 'Generating...' : 'Generate Invite Code'}
                  </button>
                </form>

                <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-2 max-h-60 overflow-y-auto card-scroll">
                  {inviteCodes.length === 0 ? (
                    <p className="text-body-sm text-light-on-surface-variant">
                      No active invite codes yet.
                    </p>
                  ) : (
                    inviteCodes.map((inv) => (
                      <div
                        key={inv.code}
                        className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-label-lg text-light-on-surface font-semibold">
                            {inv.code}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {inv.role} · {inv.usedCount}/{inv.maxUses} used
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(inv.code);
                              showToast(`Copied ${inv.code}`, 'success');
                            }}
                            className="px-2.5 py-1 glass-btn text-label-sm font-label cursor-pointer"
                          >
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleInviteCode(inv.code, !inv.active)}
                            className={`px-2.5 py-1 glass-btn text-label-sm font-label cursor-pointer ${
                              inv.active ? 'text-on-success-container' : 'text-light-on-surface-variant'
                            }`}
                          >
                            {inv.active ? 'Active' : 'Paused'}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p className="text-body-sm text-light-on-surface-variant">
                Only Owners and Store Managers can generate team invite codes.
              </p>
            )}
          </article>
        </div>
      )}
    </div>
  );
};

/* ---------------- BRANCHES, PERMISSIONS & CONSOLIDATED REPORT SCREEN ---------------- */
export const BranchesScreen: React.FC = () => {
  const {
    branches,
    orders,
    staff,
    inventory,
    members,
    settings,
    selectedBranch,
    setSelectedBranch,
    setActiveNav,
    revenueAdjustments,
    isManagerOrOwner,
    addBranch,
    updateBranch,
    updateMemberPermissions,
    showToast,
  } = useRetail();

  const [showForm, setShowForm] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchInfo | null>(null);
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [manager, setManager] = useState('');
  const [phone, setPhone] = useState('');
  const [hours, setHours] = useState('10:30 AM – 9:30 PM');
  const [registersTotal, setRegistersTotal] = useState('2');
  const [dailyTarget, setDailyTarget] = useState('100000');

  const openCreate = () => {
    setEditingBranch(null);
    setName('');
    setShortName('');
    setCity('');
    setAddress('');
    setManager('');
    setPhone('');
    setHours('10:30 AM – 9:30 PM');
    setRegistersTotal('2');
    setDailyTarget('100000');
    setShowForm(true);
  };

  const openEdit = (branch: BranchInfo) => {
    setEditingBranch(branch);
    setName(branch.name);
    setShortName(branch.shortName);
    setCity(branch.city);
    setAddress(branch.address);
    setManager(branch.manager);
    setPhone(branch.phone);
    setHours(branch.hours);
    setRegistersTotal(String(branch.registersTotal));
    setDailyTarget(String(branch.dailyTarget));
    setShowForm(true);
  };

  const handleBranchSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !city.trim()) return;
    const totalRegs = Math.max(1, Number(registersTotal) || 1);
    const targetNum = Math.max(0, Number(dailyTarget) || 0);
    if (editingBranch) {
      await updateBranch(editingBranch.id, {
        name: name.trim(),
        shortName: shortName.trim() || city.split(',')[0].trim(),
        city: city.trim(),
        address: address.trim(),
        manager: manager.trim() || 'Store Manager',
        phone: phone.trim(),
        hours: hours.trim(),
        registersTotal: totalRegs,
        dailyTarget: targetNum,
      });
    } else {
      await addBranch({
        name: name.trim(),
        shortName: shortName.trim() || city.split(',')[0].trim(),
        city: city.trim(),
        address: address.trim() || city.trim(),
        manager: manager.trim() || 'Store Manager',
        phone: phone.trim(),
        hours: hours.trim(),
        registersActive: 1,
        registersTotal: totalRegs,
        dailyTarget: targetNum,
        active: true,
      });
    }
    setShowForm(false);
  };

  const consolidatedRows = useMemo(() => {
    return branches.map((b) => {
      const branchOrders = orders.filter((o) => o.branchId === b.id && o.status !== 'Cancelled');
      const rev = revenueAdjustments[b.id]?.revenue ?? 0;
      const staffCount = staff.filter((s) => s.branchId === b.id).length;
      const lowStockCount = inventory.filter(
        (i) => i.branchId === b.id && i.stock <= settings.lowStockThreshold
      ).length;
      return {
        branch: b,
        branchName: b.name,
        city: b.city,
        ordersCount: branchOrders.length,
        revenue: rev,
        target: b.dailyTarget,
        staffCount,
        lowStockCount,
      };
    });
  }, [branches, orders, revenueAdjustments, staff, inventory, settings.lowStockThreshold]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Store branches & permissions
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {branches.length} active {branches.length === 1 ? 'branch' : 'branches'} under {settings.storeName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedBranch !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setSelectedBranch('all');
                showToast(`Switched scope to All Branches (${branches.length})`);
              }}
              className="px-4 py-2 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
            >
              Show all branches
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              downloadConsolidatedBranchesPdf(settings.storeName, consolidatedRows);
              showToast('Downloaded consolidated branch PDF report.', 'success');
            }}
            className="px-4 py-2 glass-btn text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MaterialIcon name="picture_as_pdf" className="text-[17px] text-accent" />
            Consolidated PDF
          </button>
          {isManagerOrOwner && (
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="add_location_alt" className="text-[17px]" />
              Add branch
            </button>
          )}
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleBranchSave}
          className="curved-card bg-light-surface border border-light-outline-variant p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between border-b border-light-outline-variant pb-2">
            <h3 className="font-title text-title-md text-light-on-surface">
              {editingBranch ? `Edit ${editingBranch.name}` : 'Create New Branch'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
            >
              <MaterialIcon name="close" className="text-[18px]" />
            </button>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Branch Name *</span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Indiranagar Studio"
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Short Tag</span>
            <input
              type="text"
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              placeholder="Bengaluru"
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">City *</span>
            <input
              required
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bengaluru, KA"
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Address</span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="100 Feet Road"
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Branch Manager</span>
            <input
              type="text"
              value={manager}
              onChange={(e) => setManager(e.target.value)}
              placeholder="Store Manager"
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Phone</span>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 80 4123 8890"
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Store Hours</span>
            <input
              type="text"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">POS Registers</span>
            <input
              type="number"
              min="1"
              value={registersTotal}
              onChange={(e) => setRegistersTotal(e.target.value)}
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Daily Target (₹)</span>
            <input
              type="number"
              min="0"
              value={dailyTarget}
              onChange={(e) => setDailyTarget(e.target.value)}
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm"
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 glass-btn text-label-sm font-label cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 glass-btn-primary text-label-sm font-label cursor-pointer"
            >
              {editingBranch ? 'Save branch updates' : 'Create branch'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg">
        {branches.map((branch) => {
          const liveRev = branch.baselineRevenue + (revenueAdjustments[branch.id]?.revenue ?? 0);
          const targetPct = Math.min(
            100,
            Math.round((liveRev / Math.max(1, branch.dailyTarget)) * 100)
          );
          const isCurrent = selectedBranch === branch.id;
          return (
            <article
              key={branch.id}
              className={`curved-card bg-light-surface border p-5 flex flex-col justify-between gap-4 ${
                isCurrent ? 'border-accent ring-1 ring-accent' : 'border-light-outline-variant'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-headline text-headline-md text-light-on-surface">
                    {branch.name}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-on-success-container tabular-nums">
                      <AnimatedNumber value={branch.registersActive} />/{branch.registersTotal} POS
                    </span>
                    {isManagerOrOwner && (
                      <button
                        type="button"
                        onClick={() => openEdit(branch)}
                        title="Edit branch"
                        className="w-7 h-7 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                      >
                        <MaterialIcon name="edit" className="text-[15px]" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  {branch.address} · {branch.city}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Manager: {branch.manager} · {branch.hours}
                </p>
              </div>

              <div className="flex flex-col gap-2 py-gutter-sm border-y border-light-outline-variant">
                <div className="flex justify-between text-body-sm">
                  <span className="text-light-on-surface-variant">Branch Revenue</span>
                  <span className="font-label text-label-lg tabular-nums">
                    <AnimatedNumber value={liveRev} prefix="₹" />
                  </span>
                </div>
                <div className="flex justify-between text-body-sm">
                  <span className="text-light-on-surface-variant">Target Attainment</span>
                  <span className="font-mono text-mono-sm tabular-nums">
                    <AnimatedNumber value={targetPct} suffix="%" formatIndian={false} />
                  </span>
                </div>
                <div className="h-2 rounded-full bg-light-surface-container overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full transition-all duration-500"
                    style={{ width: `${targetPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedBranch(branch.id);
                  setActiveNav('overview');
                  showToast(`Focused dashboard on ${branch.name}`);
                }}
                className="w-full py-2 glass-btn-primary text-label-lg font-label cursor-pointer"
              >
                Open branch overview
              </button>
            </article>
          );
        })}
      </div>

      {/* Consolidated Multi-Branch Comparison */}
      <article className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden">
        <div className="p-gutter-md border-b border-light-outline-variant">
          <h3 className="font-title text-title-md text-light-on-surface">
            Consolidated Branch Performance Report
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Side-by-side revenue, order volume, staff strength, and low-stock risk across locations.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Branch</th>
                <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">Orders</th>
                <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">Net Revenue</th>
                <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">Target</th>
                <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">Staff / Low SKUs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {consolidatedRows.map((row) => (
                <tr key={row.branch.id}>
                  <td className="px-4 py-3">
                    <p className="font-label text-label-lg text-light-on-surface">{row.branchName}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{row.city}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">{row.ordersCount}</td>
                  <td className="px-4 py-3 text-right font-label text-label-lg tabular-nums">{formatINR(row.revenue)}</td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">{formatINR(row.target)}</td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">
                    {row.staffCount} staff · {row.lowStockCount} low
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      {/* Member Branch Permissions Matrix */}
      {isManagerOrOwner && members.length > 0 && (
        <article className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant">
            <h3 className="font-title text-title-md text-light-on-surface">
              Team Branch Permissions & Roles
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Assign specific branches and workspace roles per team account.
            </p>
          </div>
          <div className="divide-y divide-light-outline-variant">
            {members.map((m) => (
              <div
                key={m.uid}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-label text-label-lg text-light-on-surface">
                    {m.displayName}{' '}
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      ({m.role})
                    </span>
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{m.email}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {branches.map((b) => {
                    const hasBranch = m.allowedBranchIds.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        disabled={m.role === 'Owner'}
                        onClick={() => {
                          const next = hasBranch
                            ? m.allowedBranchIds.filter((id) => id !== b.id)
                            : [...m.allowedBranchIds, b.id];
                          updateMemberPermissions(m.uid, { allowedBranchIds: next });
                        }}
                        className={`px-3 py-1 rounded-full text-label-sm font-label border cursor-pointer disabled:opacity-60 ${
                          hasBranch || m.role === 'Owner'
                            ? 'glass-btn-primary'
                            : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {b.shortName || b.name}
                      </button>
                    );
                  })}

                  {m.role !== 'Owner' && (
                    <button
                      type="button"
                      onClick={() => updateMemberPermissions(m.uid, { active: !m.active })}
                      className={`px-3 py-1 rounded-full text-label-sm font-label glass-btn cursor-pointer ${
                        m.active ? 'text-on-success-container' : 'text-on-danger-container'
                      }`}
                    >
                      {m.active ? 'Access Active' : 'Suspended'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </article>
      )}
    </div>
  );
};

/* ---------------- SETTINGS, PROFILE, LOGO, INVOICES & MCQ BUILDER SCREEN ---------------- */
export const SettingsScreen: React.FC = () => {
  const { settings, updateSettings, resetDemoData, isManagerOrOwner, showToast } = useRetail();
  const [storeName, setStoreName] = useState(settings.storeName);
  const [legalName, setLegalName] = useState(settings.legalName || '');
  const [gstin, setGstin] = useState(settings.gstin || '');
  const [phone, setPhone] = useState(settings.phone || '');
  const [email, setEmail] = useState(settings.email || '');
  const [address, setAddress] = useState(settings.address || '');
  const [city, setCity] = useState(settings.city || '');
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [taxRate, setTaxRate] = useState(String(settings.taxRate));
  const [threshold, setThreshold] = useState(String(settings.lowStockThreshold));
  const [invoicePrefix, setInvoicePrefix] = useState(settings.invoicePrefix || 'INV');
  const [invoiceFormat, setInvoiceFormat] = useState<'thermal80' | 'a4gst'>(
    settings.invoiceFormat || 'thermal80'
  );
  const [showLogoOnReceipt, setShowLogoOnReceipt] = useState(
    settings.showLogoOnReceipt ?? true
  );
  const [invoiceTerms, setInvoiceTerms] = useState(settings.invoiceTerms || '');
  const [footer, setFooter] = useState(settings.receiptFooter);
  const [loyaltyEarn, setLoyaltyEarn] = useState(String(settings.loyaltyPointsPerHundred));
  const [loyaltyPointValue, setLoyaltyPointValue] = useState(
    String(settings.loyaltyPointValueINR ?? 5)
  );

  // Notification settings
  const [emailAlerts, setEmailAlerts] = useState(settings.emailAlerts);
  const [whatsappAlerts, setWhatsappAlerts] = useState(settings.whatsappAlerts ?? true);
  const [lowStockAlerts, setLowStockAlerts] = useState(settings.lowStockAlerts ?? true);
  const [dailyClosingReminder, setDailyClosingReminder] = useState(
    settings.dailyClosingReminder ?? true
  );
  const [posSoundEffects, setPosSoundEffects] = useState(settings.posSoundEffects);

  // Configurable MCQ Customer Questions
  const [mcqConfig, setMcqConfig] = useState<McqQuestionConfig[]>(
    settings.mcqConfig?.length ? settings.mcqConfig : DEFAULT_MCQ_CONFIG
  );
  const [newMcqQuestion, setNewMcqQuestion] = useState('');
  const [newMcqOptions, setNewMcqOptions] = useState('');
  const [newMcqMulti, setNewMcqMulti] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const validated = await processAndValidateLogo(file);
      setLogoDataUrl(validated);
      await updateSettings({ logoDataUrl: validated });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not upload logo.', 'warning');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleAddMcq = () => {
    const q = newMcqQuestion.trim();
    const opts = newMcqOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!q || opts.length < 2) {
      showToast('Enter a question and at least 2 comma-separated options.', 'warning');
      return;
    }
    setMcqConfig((prev) => [
      ...prev,
      {
        id: `mcq_${Date.now()}`,
        question: q,
        options: opts,
        allowMultiple: newMcqMulti,
        required: false,
      },
    ]);
    setNewMcqQuestion('');
    setNewMcqOptions('');
    setNewMcqMulti(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      storeName: storeName.trim() || 'RetailLoop Store',
      legalName: legalName.trim() || undefined,
      gstin: gstin.trim().toUpperCase() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      logoDataUrl: logoDataUrl || undefined,
      taxRate: Math.max(0, Number(taxRate) || 0),
      lowStockThreshold: Math.max(1, Number(threshold) || 5),
      invoicePrefix: invoicePrefix.trim().toUpperCase() || 'INV',
      invoiceFormat,
      showLogoOnReceipt,
      invoiceTerms: invoiceTerms.trim() || undefined,
      receiptFooter: footer.trim(),
      loyaltyPointsPerHundred: Math.max(0, Number(loyaltyEarn) || 0),
      loyaltyPointValueINR: Math.max(1, Number(loyaltyPointValue) || 5),
      emailAlerts,
      whatsappAlerts,
      lowStockAlerts,
      dailyClosingReminder,
      posSoundEffects,
      mcqConfig,
    });
    setSavedBanner('All store profile, invoice, notification, and MCQ settings saved to cloud.');
  };

  return (
    <div className="max-w-4xl flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Business profile, invoices & MCQ settings
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Manage store branding, logo uploads, GST invoice layout, notification preferences, and configurable customer MCQs.
        </p>
      </div>

      {savedBanner && (
        <div className="px-4 py-2.5 rounded-xl bg-success-container text-on-success-container border border-success/25 text-body-sm font-label flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <MaterialIcon name="check_circle" className="text-[18px]" />
            {savedBanner}
          </span>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            className="hover:opacity-75 cursor-pointer"
          >
            <MaterialIcon name="close" className="text-[16px]" />
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        {/* 1. Business Profile & Logo */}
        <section className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
          <h3 className="font-title text-title-md text-light-on-surface">
            Business Profile & Brand Logo
          </h3>

          <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant">
            <SmartImage
              src={logoDataUrl || BRAND_IMAGES.logo}
              alt={storeName}
              fallbackText="RL"
              className="w-16 h-16 rounded-2xl object-cover border border-light-outline-variant shrink-0"
            />
            <div className="flex-1 min-w-[200px]">
              <p className="font-label text-label-lg text-light-on-surface">Store Logo</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Displayed in the workspace sidebar, printed GST receipts, and PDF reports.
              </p>
            </div>
            {isManagerOrOwner && (
              <div className="flex items-center gap-2">
                <label className="px-4 py-2 glass-btn-primary text-label-sm font-label cursor-pointer">
                  {uploadingLogo ? 'Validating...' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl('')}
                    className="px-3 py-2 glass-btn text-label-sm font-label text-on-danger-container cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Brand / Store Name</span>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Legal Business Name</span>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Pvt Ltd / Proprietorship"
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">GSTIN</span>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27AABCU9603R1ZM"
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Support Phone</span>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Business Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">City & State</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
              />
            </label>
            <label className="sm:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Headquarters Address</span>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
              />
            </label>
          </div>
        </section>

        {/* 2. Tax & Invoice Customization */}
        <section className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
          <h3 className="font-title text-title-md text-light-on-surface">
            Tax, Inventory Thresholds & Invoice Customization
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">GST Rate (%)</span>
              <input
                type="number"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm tabular-nums text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Invoice Prefix</span>
              <input
                type="text"
                maxLength={10}
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface"
              />
            </label>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Receipt Format</span>
              <AnimatedSelect<'thermal80' | 'a4gst'>
                ariaLabel="Invoice format"
                value={invoiceFormat}
                onChange={setInvoiceFormat}
                options={[
                  { value: 'thermal80', label: '80mm Thermal POS' },
                  { value: 'a4gst', label: 'A4 GST Tax Invoice' },
                ]}
              />
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Low-Stock Alert Threshold</span>
              <input
                type="number"
                min="1"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm tabular-nums text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Points / ₹100 Spent</span>
              <input
                type="number"
                min="0"
                value={loyaltyEarn}
                onChange={(e) => setLoyaltyEarn(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm tabular-nums text-light-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Value per Point (₹)</span>
              <input
                type="number"
                min="1"
                value={loyaltyPointValue}
                onChange={(e) => setLoyaltyPointValue(e.target.value)}
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm tabular-nums text-light-on-surface"
              />
            </label>
          </div>

          <label className="flex items-center justify-between py-2 border-t border-light-outline-variant cursor-pointer">
            <span className="font-label text-label-sm text-light-on-surface">
              Print business logo on customer invoices & receipts
            </span>
            <input
              type="checkbox"
              checked={showLogoOnReceipt}
              onChange={(e) => setShowLogoOnReceipt(e.target.checked)}
              className="w-4 h-4 accent-accent cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface">Invoice Terms & Warranty</span>
            <input
              type="text"
              value={invoiceTerms}
              onChange={(e) => setInvoiceTerms(e.target.value)}
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface">POS Receipt Footer</span>
            <textarea
              rows={2}
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface"
            />
          </label>
        </section>

        {/* 3. Configurable Customer MCQ Form Builder */}
        <section className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
          <div>
            <h3 className="font-title text-title-md text-light-on-surface">
              Configurable Customer MCQ Forms
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Customize multiple-choice intake questions captured when adding or logging customers.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {mcqConfig.map((q) => (
              <div
                key={q.id}
                className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-label text-label-lg text-light-on-surface">
                    {q.question}{' '}
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      ({q.allowMultiple ? 'Multi-select' : 'Single-select'})
                    </span>
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                    Options: {q.options.join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMcqConfig((prev) => prev.filter((item) => item.id !== q.id))}
                  className="px-2.5 py-1 glass-btn text-label-sm font-label text-on-danger-container cursor-pointer shrink-0"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-light-outline-variant items-end">
            <label className="sm:col-span-5 flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">New Question</span>
              <input
                type="text"
                value={newMcqQuestion}
                onChange={(e) => setNewMcqQuestion(e.target.value)}
                placeholder="e.g. Preferred Fabric Care"
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
              />
            </label>
            <label className="sm:col-span-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">Options (comma separated)</span>
              <input
                type="text"
                value={newMcqOptions}
                onChange={(e) => setNewMcqOptions(e.target.value)}
                placeholder="Dry Clean, Machine Wash, Hand Wash"
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm"
              />
            </label>
            <label className="sm:col-span-1 flex items-center gap-1.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newMcqMulti}
                onChange={(e) => setNewMcqMulti(e.target.checked)}
                className="w-4 h-4 accent-accent"
              />
              <span className="text-body-sm">Multi</span>
            </label>
            <button
              type="button"
              onClick={handleAddMcq}
              className="sm:col-span-2 px-3 py-2 glass-btn text-label-sm font-label cursor-pointer"
            >
              + Add MCQ
            </button>
          </div>
        </section>

        {/* 4. Notification Preferences */}
        <section className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-2">
          <h3 className="font-title text-title-md text-light-on-surface mb-1">
            Notification Preferences
          </h3>
          {[
            {
              label: 'Daily Low-Stock Digest Emails',
              sub: 'Send inventory warnings when SKUs fall below threshold.',
              val: emailAlerts,
              set: setEmailAlerts,
            },
            {
              label: 'WhatsApp Campaign & Order Alerts',
              sub: 'Allow counter staff to launch WhatsApp receipts and win-back prompts.',
              val: whatsappAlerts,
              set: setWhatsappAlerts,
            },
            {
              label: 'Header Low-Stock Bell Badges',
              sub: 'Highlight low inventory SKUs inside the profile notifications menu.',
              val: lowStockAlerts,
              set: setLowStockAlerts,
            },
            {
              label: 'Daily Closing Z-Report Reminder',
              sub: 'Remind store closers before shift end to reconcile register cash.',
              val: dailyClosingReminder,
              set: setDailyClosingReminder,
            },
            {
              label: 'POS Register Sound Effects',
              sub: 'Play subtle audio cue on barcode / item tap.',
              val: posSoundEffects,
              set: setPosSoundEffects,
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center justify-between py-2 border-t first:border-t-0 border-light-outline-variant cursor-pointer"
            >
              <div>
                <p className="font-label text-label-lg text-light-on-surface">{item.label}</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">{item.sub}</p>
              </div>
              <input
                type="checkbox"
                checked={item.val}
                onChange={(e) => item.set(e.target.checked)}
                className="w-4 h-4 accent-accent cursor-pointer"
              />
            </label>
          ))}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={resetDemoData}
            className="px-4 py-2 glass-btn text-label-lg font-label text-on-danger-container cursor-pointer"
          >
            Clear editable catalog & customers
          </button>
          <button
            type="submit"
            disabled={!isManagerOrOwner}
            className="px-6 py-2.5 glass-btn-primary text-label-lg font-label cursor-pointer disabled:opacity-50"
          >
            Save all settings
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- HELP & ACCOUNT SCREENS ---------------- */
export const HelpScreen: React.FC = () => {
  const { showToast } = useRetail();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    showToast('Support request submitted to RetailLoop Merchant Care.', 'success');
    setTicketSuccess(true);
    setSubject('');
    setMessage('');
  };

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-headline-lg text-light-on-surface">Help & support</h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Keyboard shortcuts, POS terminal troubleshooting, and merchant assistance.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
          <h3 className="font-title text-title-md text-light-on-surface">Spotlight Search</h3>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Press <span className="font-mono">⌘K</span> or <span className="font-mono">/</span> anytime to jump straight to products, orders, SKUs, or customers.
          </p>
        </article>
        <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
          <h3 className="font-title text-title-md text-light-on-surface">Store AI Assistant</h3>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Click <span className="font-mono">Store AI</span> in the bottom-right corner to chat about live stock, customers, orders, and staff shifts.
          </p>
        </article>
      </div>

      <form
        onSubmit={handleSubmit}
        className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3.5"
      >
        <h3 className="font-title text-title-md text-light-on-surface">Submit a support ticket</h3>
        {ticketSuccess && (
          <div className="px-3.5 py-2 rounded-xl bg-success-container text-on-success-container border border-success/25 text-body-sm font-label flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <MaterialIcon name="check_circle" className="text-[16px]" />
              Support request submitted successfully. Merchant Care will reply shortly.
            </span>
            <button
              type="button"
              onClick={() => setTicketSuccess(false)}
              className="hover:opacity-75 cursor-pointer"
            >
              <MaterialIcon name="close" className="text-[15px]" />
            </button>
          </div>
        )}
        <input
          required
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject (e.g. UPI QR terminal pairing)"
          className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface"
        />
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe what you need help with..."
          className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface"
        />
        <button
          type="submit"
          className="self-start px-5 py-2 glass-btn-primary text-label-lg font-label cursor-pointer"
        >
          Send request
        </button>
      </form>
    </div>
  );
};

export const AccountScreen: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    membership,
    settings,
    branches,
    theme,
    toggleTheme,
    setShowWorkspaceSwitcher,
    signOutUser,
  } = useRetail();

  const displayName = userProfile?.displayName || firebaseUser?.displayName || 'Team Member';
  const email = firebaseUser?.email || membership?.email || '';
  const avatarSrc = userProfile?.photoUrl || firebaseUser?.photoURL || BRAND_IMAGES.ownerAvatar;
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="max-w-2xl flex flex-col gap-gutter-lg">
      <div>
        <h2 className="font-headline text-headline-lg text-light-on-surface">Account settings</h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Signed-in Google identity, tenant role permissions, workspace switching, and theme mode.
        </p>
      </div>

      <article className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
          <SmartImage
            src={avatarSrc}
            alt={displayName}
            fallbackText={initials || 'RL'}
            className="w-16 h-16 rounded-full object-cover border border-light-outline-variant"
          />
          <div>
            <h3 className="font-headline text-headline-md text-light-on-surface">{displayName}</h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {membership?.role ?? 'Member'} · {settings.storeName} ({branches.length}{' '}
              {branches.length === 1 ? 'branch' : 'branches'})
            </p>
            <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5">
              {email}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between py-2">
          <div>
            <p className="font-label text-label-lg text-light-on-surface">Appearance Theme</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Toggle between Light mode and Obsidian Dark mode.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="px-4 py-1.5 glass-btn text-label-sm font-label text-light-on-surface inline-flex items-center gap-2 cursor-pointer"
          >
            <MaterialIcon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[16px]" />
            {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-light-outline-variant">
          <button
            type="button"
            onClick={() => setShowWorkspaceSwitcher(true)}
            className="px-4 py-2 glass-btn text-label-sm font-label text-light-on-surface inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MaterialIcon name="add_business" className="text-[17px]" />
            Register / Join Another Business
          </button>

          <button
            type="button"
            onClick={signOutUser}
            className="px-4 py-2 glass-btn text-label-sm font-label text-on-danger-container inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MaterialIcon name="logout" className="text-[17px]" />
            Sign out
          </button>
        </div>
      </article>
    </div>
  );
};
