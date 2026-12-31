import {
  Building2,
  CalendarClock,
  FileText,
  LogOut,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  ROLE_META,
  type NavPage,
  type PermissionCode,
  type StaffUser,
} from '../types';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  currentUser: StaffUser;
  permissions: PermissionCode[];
  onLogout: () => void;
  onOpenAi: () => void;
  waitingCount: number;
  pendingAptCount: number;
  patientCount: number;
}

export function Sidebar({
  activePage,
  onNavigate,
  currentUser,
  permissions,
  onLogout,
  onOpenAi,
  waitingCount,
  pendingAptCount,
  patientCount,
}: SidebarProps) {
  const meta = ROLE_META[currentUser.role];
  const canClinic = permissions.includes('QUEUE_READ');
  const canSchedule = permissions.includes('APPOINTMENT_READ');
  const canRecords =
    permissions.includes('PATIENT_PII_READ') ||
    permissions.includes('EMR_PHI_READ') ||
    permissions.includes('PRESCRIPTION_READ');
  const canAdmin =
    permissions.includes('ADMIN_USER_MANAGE') ||
    permissions.includes('ADMIN_RBAC_MANAGE') ||
    permissions.includes('AUDIT_LOG_READ');
  const canUseAi = currentUser.role === 'RECEPTIONIST' || currentUser.role === 'MANAGER';

  const mainNav: { id: NavPage; label: string; icon: typeof Building2; count?: number; visible: boolean }[] = [
    { id: 'clinic', label: 'Quản lý phòng khám', icon: Building2, count: waitingCount, visible: canClinic },
    {
      id: 'scheduling',
      label: currentUser.role === 'DOCTOR' ? 'Lịch khám của tôi' : 'Đặt lịch khám',
      icon: CalendarClock,
      count: pendingAptCount,
      visible: canSchedule,
    },
    { id: 'records', label: 'Hồ sơ bệnh nhân', icon: FileText, count: patientCount, visible: canRecords },
    { id: 'admin', label: 'Quản trị & Phân quyền', icon: ShieldCheck, visible: canAdmin },
  ];

  return (
    <aside className="flex w-[248px] shrink-0 flex-col bg-[#0B192C] text-slate-100 select-none">
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 pt-5 pb-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E]">
          <Plus className="h-5 w-5 stroke-[2.5] text-white" />
        </div>
        <div>
          <div className="text-[15px] font-bold tracking-tight text-white">MediCore HIS</div>
          <div className="text-[11px] text-slate-400">Quản lý phòng khám</div>
        </div>
      </div>

      {/* Main Nav */}
      <nav className="flex flex-1 flex-col gap-1 px-3">
        {mainNav
          .filter((i) => i.visible)
          .map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#13324D] font-semibold text-white'
                    : 'font-medium text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-teal-300' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      active ? 'bg-teal-500/20 text-teal-200' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

        {canUseAi && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <button
              onClick={onOpenAi}
              className="flex w-full items-center gap-2.5 rounded-lg bg-violet-600/20 px-3 py-2.5 text-left text-[13px] font-semibold text-violet-200 transition hover:bg-violet-600/30 hover:text-white cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-violet-300" />
              Trợ lý hành chính
            </button>
          </div>
        )}
      </nav>

      {/* Logged-in User & Logout */}
      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-lg bg-[#0F253A] px-2.5 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-xs font-bold text-white">
            {meta.initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-white">{currentUser.fullName}</div>
            <div className="truncate text-[10px] text-slate-400">{meta.label}</div>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Đăng xuất
        </button>
      </div>
    </aside>
  );
}
