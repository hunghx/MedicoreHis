import { useMemo, useState } from 'react';
import {
  Check,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import {
  ALL_PERMISSIONS,
  isHardInvariantBlocked,
} from '../data/authData';
import {
  ROLE_META,
  type AuditLogEntry,
  type PermissionCode,
  type StaffUser,
  type UserRole,
} from '../types';

interface AdminPageProps {
  currentUser: StaffUser;
  users: StaffUser[];
  rolePermissions: Record<UserRole, PermissionCode[]>;
  auditLogs: AuditLogEntry[];
  onCreateUser: (payload: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    role: UserRole;
    department: string;
  }) => { error?: string };
  onToggleUserActive: (userId: string) => void;
  onUnlockUser: (userId: string) => void;
  onChangeUserRole: (userId: string, role: UserRole) => void;
  onTogglePermission: (role: UserRole, perm: PermissionCode) => void;
  onResetRbacDefault: () => void;
}

type AdminTab = 'users' | 'rbac' | 'audit';

const MATRIX_ROLES: UserRole[] = [
  'ADMIN',
  'MANAGER',
  'DOCTOR',
  'RECEPTIONIST',
  'NURSE',
  'PHARMACIST',
  'AI_ASSISTANT',
];

export function AdminPage({
  currentUser,
  users,
  rolePermissions,
  auditLogs,
  onCreateUser,
  onToggleUserActive,
  onUnlockUser,
  onChangeUserRole,
  onTogglePermission,
  onResetRbacDefault,
}: AdminPageProps) {
  const myPerms = rolePermissions[currentUser.role] ?? [];
  const canManageUsers = myPerms.includes('ADMIN_USER_MANAGE');
  const canManageRbac = myPerms.includes('ADMIN_RBAC_MANAGE');
  const canReadAudit = myPerms.includes('AUDIT_LOG_READ');

  const defaultTab: AdminTab = canManageUsers ? 'users' : canManageRbac ? 'rbac' : 'audit';
  const [tab, setTab] = useState<AdminTab>(defaultTab);
  const [search, setSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditResultFilter, setAuditResultFilter] = useState<'ALL' | 'SUCCESS' | 'DENIED'>('ALL');

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('Staff@123');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('RECEPTIONIST');
  const [department, setDepartment] = useState('Hành chính');
  const [formErr, setFormErr] = useState('');

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
    );
  }, [users, search]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditActionFilter !== 'ALL' && l.action !== auditActionFilter) return false;
      if (auditResultFilter !== 'ALL' && l.result !== auditResultFilter) return false;
      if (q) {
        return (
          l.actor.toLowerCase().includes(q) ||
          l.entityId.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLogs, auditActionFilter, auditResultFilter, search]);

  if (!canManageUsers && !canManageRbac && !canReadAudit) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <ShieldAlert className="mb-3 h-12 w-12 text-rose-600" />
        <h2 className="text-lg font-bold text-rose-900">Truy cập bị từ chối (403 Forbidden)</h2>
        <p className="mt-1 max-w-md text-xs text-rose-700">
          Vai trò <b>{ROLE_META[currentUser.role].label}</b> không có quyền truy cập phân hệ Quản
          trị & Phân quyền.
        </p>
      </div>
    );
  }

  const submitCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const uname = username.trim();
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(uname)) {
      setFormErr('Username gồm 3–32 ký tự (chữ không dấu, số, dấu chấm/gạch dưới, không khoảng trắng).');
      return;
    }
    if (password.length < 6) {
      setFormErr('Mật khẩu tạm phải có tối thiểu 6 ký tự.');
      return;
    }
    if (fullName.trim().length < 2) {
      setFormErr('Vui lòng nhập họ và tên đầy đủ (tối thiểu 2 ký tự).');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormErr('Địa chỉ email không đúng định dạng.');
      return;
    }
    const res = onCreateUser({
      username: uname,
      password,
      fullName: fullName.trim(),
      email: email.trim() || `${uname}@medicore.vn`,
      role,
      department: department.trim() || 'Hành chính',
    });
    if (res.error) {
      setFormErr(res.error);
      return;
    }
    setCreateOpen(false);
    setUsername('');
    setFullName('');
    setEmail('');
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-7 py-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Quản trị & Phân quyền</h1>
          <p className="text-xs text-slate-500">Quản lý tài khoản, vai trò và nhật ký hệ thống</p>
        </div>
        {canManageUsers && tab === 'users' && (
          <button
            onClick={() => {
              setFormErr('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#115E59] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Thêm tài khoản nhân viên
          </button>
        )}
        {canManageRbac && tab === 'rbac' && (
          <button
            onClick={onResetRbacDefault}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Khôi phục mặc định
          </button>
        )}
      </header>

      <main className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5">
          {canManageUsers && (
            <button
              onClick={() => {
                setTab('users');
                setSearch('');
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                tab === 'users' ? 'bg-[#0F766E] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Người dùng ({users.length})
            </button>
          )}
          {canManageRbac && (
            <button
              onClick={() => setTab('rbac')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                tab === 'rbac' ? 'bg-[#0F766E] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Ma trận phân quyền RBAC
            </button>
          )}
          {canReadAudit && (
            <button
              onClick={() => {
                setTab('audit');
                setSearch('');
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                tab === 'audit' ? 'bg-[#0F766E] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Audit Log ({auditLogs.length})
            </button>
          )}
        </div>

        {/* Tab 1: Users */}
        {tab === 'users' && canManageUsers && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="relative w-72">
                <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm username, họ tên, khoa..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pr-3 pl-9 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>
              <span className="text-[11px] text-slate-500">
                Tài khoản chỉ tạm khóa, không xóa dữ liệu lịch sử.
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="px-3 py-2.5">Nhân viên</th>
                    <th className="px-3 py-2.5">Username</th>
                    <th className="px-3 py-2.5">Vai trò (RBAC)</th>
                    <th className="px-3 py-2.5">Khoa / Phòng</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    <th className="px-3 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-slate-700">
                        {u.username}
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={u.role}
                          disabled={u.id === currentUser.id}
                          onChange={(e) => onChangeUserRole(u.id, e.target.value as UserRole)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium disabled:bg-slate-100"
                        >
                          {MATRIX_ROLES.filter((r) => r !== 'AI_ASSISTANT').map((r) => (
                            <option key={r} value={r}>
                              {ROLE_META[r].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{u.department}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {u.active ? (
                            <StatusBadge label="HOẠT ĐỘNG" tone="success" />
                          ) : (
                            <StatusBadge label="VÔ HIỆU HÓA" tone="neutral" />
                          )}
                          {u.locked && <StatusBadge label="BỊ KHÓA (5 SAI)" tone="danger" />}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {u.locked && (
                            <button
                              onClick={() => onUnlockUser(u.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                            >
                              <Unlock className="h-3 w-3" /> Mở khóa TK
                            </button>
                          )}
                          {u.id !== currentUser.id && (
                            <button
                              onClick={() => onToggleUserActive(u.id)}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                u.active
                                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
                              }`}
                            >
                              {u.active ? (
                                <>
                                  <UserX className="h-3 w-3" /> Tạm khóa
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3 w-3" /> Kích hoạt
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 2: RBAC Matrix */}
        {tab === 'rbac' && canManageRbac && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
              <span>
                Ô có biểu tượng <Lock className="inline h-3 w-3 text-rose-400" /> không thể bật cho vai trò này.
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="px-3 py-3">Nhóm / Quyền hạn</th>
                    {MATRIX_ROLES.map((r) => (
                      <th key={r} className="px-2 py-3 text-center">
                        <div className="font-bold text-slate-900">{r}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ALL_PERMISSIONS.map((perm) => (
                    <tr key={perm.code} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          {perm.label}
                          {perm.isPhi && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                              PHI
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {perm.module} · {perm.code}
                        </div>
                      </td>
                      {MATRIX_ROLES.map((r) => {
                        const granted = (rolePermissions[r] ?? []).includes(perm.code);
                        const hardBlocked = isHardInvariantBlocked(r, perm.code);
                        return (
                          <td key={r} className="px-2 py-2.5 text-center">
                            {hardBlocked ? (
                              <span
                                title="Bị chặn cứng bởi Hard Invariant SRS-03"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-rose-50 text-rose-400"
                              >
                                <Lock className="h-3.5 w-3.5" />
                              </span>
                            ) : (
                              <button
                                onClick={() => onTogglePermission(r, perm.code)}
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition cursor-pointer ${
                                  granted
                                    ? 'border-[#0F766E] bg-[#0F766E] text-white hover:bg-[#115E59]'
                                    : 'border-slate-300 bg-white text-transparent hover:border-teal-400'
                                }`}
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 3: Append-only Audit Log */}
        {tab === 'audit' && canReadAudit && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm người thao tác, entity, nội dung..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pr-3 pl-9 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="ALL">Tất cả hành động</option>
                  {[
                    'LOGIN',
                    'LOGOUT',
                    'READ',
                    'CREATE',
                    'UPDATE',
                    'LOCK',
                    'ADDENDUM',
                    'UNLOCK',
                    'ACCESS_DENIED',
                    'RBAC_CHANGE',
                    'AI_ASSISTANT_ACTION',
                  ].map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <select
                  value={auditResultFilter}
                  onChange={(e) => setAuditResultFilter(e.target.value as 'ALL' | 'SUCCESS' | 'DENIED')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="ALL">Mọi kết quả</option>
                  <option value="SUCCESS">SUCCESS</option>
                  <option value="DENIED">DENIED (403/Lỗi)</option>
                </select>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-600">
                <Lock className="h-3 w-3" /> Chỉ đọc
              </span>
            </div>

            <div className="space-y-2">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">{log.actor}</span>{' '}
                    <span className="text-slate-500">({log.role})</span> — {log.summary}
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {log.timestamp} · {log.entityName} ({log.entityId})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      label={log.action}
                      tone={
                        log.result === 'DENIED'
                          ? 'danger'
                          : log.action === 'AI_ASSISTANT_ACTION'
                          ? 'ai'
                          : log.action === 'LOCK'
                          ? 'locked'
                          : log.action === 'RBAC_CHANGE'
                          ? 'waiting'
                          : 'teal'
                      }
                    />
                  </div>
                </div>
              ))}
              {filteredLogs.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  Không có bản ghi Audit Log khớp bộ lọc.
                </p>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Tạo tài khoản nhân viên</h3>
              <button
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Username <span className="text-rose-500">*</span>
                </label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))}
                  placeholder="bs_minh"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Mật khẩu tạm (tối thiểu 6 ký tự) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="BS. Nguyễn Minh"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ten@medicore.vn"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Vai trò <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                  >
                    {MATRIX_ROLES.filter((r) => r !== 'AI_ASSISTANT').map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Khoa / Phòng <span className="text-rose-500">*</span>
                  </label>
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>
              {formErr && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                  {formErr}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-4 py-2 font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                >
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
