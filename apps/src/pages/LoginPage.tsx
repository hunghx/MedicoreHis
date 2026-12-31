import { useState } from 'react';
import { AlertCircle, KeyRound, Lock, Plus } from 'lucide-react';
import { ROLE_META, type StaffUser } from '../types';

interface LoginPageProps {
  users: StaffUser[];
  onLogin: (username: string, password: string) => { error?: string };
}

export function LoginPage({ users, onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim()) {
      setError('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }
    const res = onLogin(username.trim(), password);
    if (res.error) setError(res.error);
  };

  const quickAccounts = users.filter((u) =>
    ['admin', 'manager', 'bs_huy', 'receptionist', 'nurse', 'pharmacist'].includes(u.username)
  );

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-[#F4F7FA] lg:grid-cols-[1.05fr_1fr]">
      {/* Left Brand Panel */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-[#0B192C] p-10 text-white lg:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] shadow-md">
            <Plus className="h-6 w-6 stroke-[2.5] text-white" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">MediCore HIS</div>
            <div className="text-xs text-slate-400">Quản lý phòng khám</div>
          </div>
        </div>

        <div className="my-12 max-w-md space-y-4">
          <h1 className="text-3xl leading-tight font-bold tracking-tight lg:text-4xl">
            Hệ thống Quản lý Phòng khám
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Tiếp đón bệnh nhân, quản lý lịch khám bác sĩ và hồ sơ bệnh án điện tử trên một nền tảng
            tập trung.
          </p>
        </div>

        <div className="text-[11px] text-slate-500">
          © 2026 MediCore HIS
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">Đăng nhập</h2>
            <p className="mt-1 text-xs text-slate-500">
              Đăng nhập bằng tài khoản nhân viên để tiếp tục.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tên đăng nhập <span className="text-rose-500">*</span>
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin / bs_huy / receptionist..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                autoComplete="username"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Mật khẩu <span className="text-rose-500">*</span>
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#115E59] cursor-pointer"
            >
              <KeyRound className="h-4 w-4" />
              Đăng nhập
            </button>
          </form>

          {/* Demo Accounts Quick Fill */}
          <div className="mt-6 border-t border-slate-200 pt-5">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase">
              <Lock className="h-3 w-3" />
              Tài khoản demo (chọn nhanh)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {quickAccounts.map((u) => {
                const meta = ROLE_META[u.role];
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setUsername(u.username);
                      setPassword(u.password);
                      setError('');
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left transition hover:border-[#0F766E] hover:bg-teal-50/50 cursor-pointer"
                  >
                    <div className="text-xs font-bold text-slate-900">{u.username}</div>
                    <div className="truncate text-[10px] text-slate-500">{meta.label}</div>
                    <div className="mt-0.5 text-[10px] font-medium text-[#0F766E]">
                      {u.locked ? '⚠ Đang khóa' : !u.active ? 'Vô hiệu hóa' : u.password}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
