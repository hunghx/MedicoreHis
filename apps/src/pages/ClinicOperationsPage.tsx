import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type {
  ClinicRoom,
  Doctor,
  Encounter,
  EncounterStatus,
  Patient,
  PermissionCode,
  RoomStatus,
  UserRole,
} from '../types';
import { maskCCCD, nowTime, todayIso, todayVNLong } from '../utils/masking';

interface ClinicOperationsPageProps {
  role: UserRole;
  permissions: PermissionCode[];
  patients: Patient[];
  doctors: Doctor[];
  rooms: ClinicRoom[];
  encounters: Encounter[];
  onUpdateEncounterStatus: (encounterId: string, status: EncounterStatus) => void;
  onUpdateRoomStatus: (roomId: string, status: RoomStatus) => void;
  onCheckInWalkIn: (payload: {
    patientId?: string;
    newPatient?: Omit<Patient, 'id' | 'patientCode'>;
    doctorId: string;
    reason: string;
  }) => { error?: string };
  onOpenPatientRecord: (patientId: string) => void;
}

const STATUS_BADGE: Record<EncounterStatus, { label: string; tone: 'waiting' | 'progress' | 'success' | 'danger' }> = {
  WAITING: { label: 'CHỜ KHÁM', tone: 'waiting' },
  IN_PROGRESS: { label: 'ĐANG KHÁM', tone: 'progress' },
  COMPLETED: { label: 'HOÀN TẤT', tone: 'success' },
  CANCELLED: { label: 'ĐÃ HỦY', tone: 'danger' },
};

const ROOM_BADGE: Record<RoomStatus, { label: string; tone: 'progress' | 'success' | 'danger' | 'neutral' }> = {
  BUSY: { label: 'ĐANG KHÁM', tone: 'progress' },
  ACTIVE: { label: 'HOẠT ĐỘNG', tone: 'success' },
  OVERLOADED: { label: 'QUÁ TẢI', tone: 'danger' },
  PAUSED: { label: 'TẠM NGHỈ', tone: 'neutral' },
};

export function ClinicOperationsPage({
  role,
  permissions,
  patients,
  doctors,
  rooms,
  encounters,
  onUpdateEncounterStatus,
  onUpdateRoomStatus,
  onCheckInWalkIn,
  onOpenPatientRecord,
}: ClinicOperationsPageProps) {
  const canRead = permissions.includes('QUEUE_READ');
  const canCheckIn = permissions.includes('QUEUE_CHECKIN');
  const canCreatePatient = permissions.includes('PATIENT_PII_CREATE');
  const canUpdateStatus = permissions.includes('QUEUE_UPDATE_STATUS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EncounterStatus>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // Check-in form state
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [lookupKey, setLookupKey] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState(doctors[0]?.id ?? '');
  useEffect(() => {
    if (doctors.length > 0 && !doctors.some((d) => d.id === selectedDoctorId)) {
      setSelectedDoctorId(doctors[0].id);
    }
  }, [doctors, selectedDoctorId]);
  const [reason, setReason] = useState('');
  const [newName, setNewName] = useState('');
  const [newDob, setNewDob] = useState('1990-01-01');
  const [newGender, setNewGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [newCccd, setNewCccd] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newBhyt, setNewBhyt] = useState('');
  const [newBhytValidTo, setNewBhytValidTo] = useState('');
  const [formError, setFormError] = useState('');

  const departments = useMemo(() => [...new Set(rooms.map((r) => r.department))], [rooms]);

  const stats = useMemo(() => {
    const waiting = encounters.filter((e) => e.status === 'WAITING').length;
    const inProgress = encounters.filter((e) => e.status === 'IN_PROGRESS').length;
    const completed = encounters.filter((e) => e.status === 'COMPLETED').length;
    const activeRooms = rooms.filter((r) => r.status !== 'PAUSED').length;
    const overloaded = rooms.filter((r) => r.status === 'OVERLOADED').length;
    return { waiting, inProgress, completed, activeRooms, overloaded };
  }, [encounters, rooms]);

  const filteredEncounters = useMemo(() => {
    return encounters
      .filter((e) => {
        if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
        const room = rooms.find((r) => r.id === e.roomId);
        if (deptFilter !== 'ALL' && room?.department !== deptFilter) return false;
        if (search.trim()) {
          const pat = patients.find((p) => p.id === e.patientId);
          const q = search.toLowerCase();
          return (
            pat?.fullName.toLowerCase().includes(q) ||
            pat?.patientCode.toLowerCase().includes(q) ||
            e.encounterCode.toLowerCase().includes(q) ||
            String(e.queueNumber).includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.queueNumber - b.queueNumber);
  }, [encounters, statusFilter, deptFilter, search, rooms, patients]);

  const matchedPatient = useMemo(() => {
    const q = lookupKey.trim().toLowerCase();
    if (!q) return null;
    return (
      patients.find(
        (p) =>
          p.cccd.includes(q) ||
          p.phone.includes(q) ||
          (p.bhytNumber && p.bhytNumber.toLowerCase().includes(q)) ||
          p.fullName.toLowerCase().includes(q)
      ) ?? null
    );
  }, [lookupKey, patients]);

  const submitCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!reason.trim()) {
      setFormError('Vui lòng nhập triệu chứng / lý do khám sơ bộ.');
      return;
    }

    if (mode === 'existing') {
    const targetId = selectedPatientId || matchedPatient?.id;
    if (!targetId) {
      setFormError('Chưa chọn bệnh nhân. Vui lòng tìm CCCD/BHYT/SĐT hoặc chuyển sang "Tạo hồ sơ mới".');
      return;
    }
    const existingActive = encounters.find(
      (enc) => enc.patientId === targetId && (enc.status === 'WAITING' || enc.status === 'IN_PROGRESS')
    );
    if (existingActive) {
      setFormError(
        `Bệnh nhân đang có lượt khám #${existingActive.encounterCode} (${existingActive.status}). Không thể check-in trùng trong ngày.`
      );
      return;
    }
    const res = onCheckInWalkIn({ patientId: targetId, doctorId: selectedDoctorId, reason });
      if (res.error) {
        setFormError(res.error);
        return;
      }
    } else {
      const todayIsoStr = todayIso();
      if (newName.trim().length < 2) {
        setFormError('Vui lòng nhập họ và tên đầy đủ (tối thiểu 2 ký tự).');
        return;
      }
      if (!newDob) {
        setFormError('Vui lòng chọn ngày sinh.');
        return;
      }
      if (newDob > todayIsoStr) {
        setFormError('Ngày sinh không được lớn hơn ngày hiện tại.');
        return;
      }
      if (!/^\d{12}$/.test(newCccd.trim())) {
        setFormError('Số CCCD bắt buộc phải gồm đúng 12 chữ số.');
        return;
      }
      if (!/^0\d{8,10}$/.test(newPhone.trim())) {
        setFormError('Số điện thoại bắt buộc, bắt đầu bằng 0 và gồm 9–11 chữ số.');
        return;
      }
      const trimmedBhyt = newBhyt.trim().toUpperCase();
      if (trimmedBhyt) {
        if (!/^[A-Z0-9]{10,15}$/.test(trimmedBhyt)) {
          setFormError('Số thẻ BHYT không hợp lệ (10–15 ký tự chữ hoặc số, không có khoảng trắng).');
          return;
        }
        if (!newBhytValidTo) {
          setFormError('Vui lòng chọn hạn thẻ BHYT.');
          return;
        }
      }
      const bhytStatus = !trimmedBhyt
        ? 'SELF_PAY'
        : newBhytValidTo >= todayIsoStr
        ? 'VALID'
        : 'EXPIRED';
      const res = onCheckInWalkIn({
        newPatient: {
          fullName: newName.trim(),
          dob: newDob,
          gender: newGender,
          cccd: newCccd.trim(),
          phone: newPhone.trim(),
          address: 'Chưa cập nhật',
          emergencyContact: 'Chưa cập nhật',
          bhytNumber: trimmedBhyt || null,
          bhytValidTo: trimmedBhyt ? newBhytValidTo : null,
          bhytStatus,
          allergies: [],
        },
        doctorId: selectedDoctorId,
        reason,
      });
      if (res.error) {
        setFormError(res.error);
        return;
      }
    }

    setModalOpen(false);
    setReason('');
    setLookupKey('');
    setSelectedPatientId('');
    setNewName('');
    setNewCccd('');
    setNewPhone('');
    setNewBhyt('');
  };

  if (!canRead) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <ShieldAlert className="mb-3 h-12 w-12 text-rose-600" />
        <h2 className="text-lg font-bold text-rose-900">Không có quyền truy cập</h2>
        <p className="mt-1 max-w-md text-xs text-rose-700">
          Tài khoản hiện tại không có quyền xem quản lý phòng khám.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Topbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-7 py-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Quản lý phòng khám</h1>
          <p className="text-xs text-slate-500">{todayVNLong()}</p>
        </div>
        <div className="flex items-center gap-2.5">
          {canCheckIn && (
            <button
              onClick={() => {
                setMode('existing');
                setFormError('');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5" />
              Check-in Walk-in
            </button>
          )}
          {canCreatePatient && (
            <button
              onClick={() => {
                setMode('new');
                setFormError('');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#115E59] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Tiếp nhận bệnh nhân mới
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
        {/* KPI Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: 'Đang chờ khám',
              value: String(stats.waiting).padStart(2, '0'),
              badge: 'Chờ gọi khám',
              tone: 'waiting' as const,
              icon: Clock,
              accent: 'text-amber-600',
            },
            {
              title: 'Đang khám',
              value: String(stats.inProgress).padStart(2, '0'),
              badge: `${stats.activeRooms}/${rooms.length} phòng mở`,
              tone: 'progress' as const,
              icon: Stethoscope,
              accent: 'text-blue-600',
            },
            {
              title: 'Hoàn tất hôm nay',
              value: String(stats.completed).padStart(2, '0'),
              badge: 'Đã khám xong',
              tone: 'success' as const,
              icon: CheckCircle2,
              accent: 'text-emerald-600',
            },
            {
              title: 'Phòng quá tải',
              value: String(stats.overloaded).padStart(2, '0'),
              badge: stats.overloaded > 0 ? 'Cần điều phối' : 'Bình thường',
              tone: (stats.overloaded > 0 ? 'danger' : 'teal') as 'danger' | 'teal',
              icon: AlertTriangle,
              accent: stats.overloaded > 0 ? 'text-rose-600' : 'text-teal-600',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.title}
                className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">{kpi.title}</span>
                  <Icon className={`h-4 w-4 ${kpi.accent}`} />
                </div>
                <div className="text-3xl font-bold tracking-tight text-slate-900">{kpi.value}</div>
                <div>
                  <StatusBadge label={kpi.badge} tone={kpi.tone} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Split Grid: Queue Table + Clinic Rooms Panel */}
        <div className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-[1fr_340px]">
          {/* Live Queue Table */}
          <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-bold text-slate-900">Hàng đợi khám</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm BN, mã, STT..."
                    className="w-44 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pr-3 pl-8 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
                >
                  <option value="ALL">Tất cả chuyên khoa</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(
                [
                  ['ALL', 'Tất cả'],
                  ['WAITING', 'Chờ khám'],
                  ['IN_PROGRESS', 'Đang khám'],
                  ['COMPLETED', 'Hoàn tất'],
                  ['CANCELLED', 'Đã hủy'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    statusFilter === key
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="rounded-l-md px-3 py-2.5">STT</th>
                    <th className="px-3 py-2.5">Bệnh nhân / CCCD</th>
                    <th className="px-3 py-2.5">Phòng / Bác sĩ</th>
                    <th className="px-3 py-2.5">BHYT</th>
                    <th className="px-3 py-2.5">Giờ vào</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    <th className="rounded-r-md px-3 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredEncounters.map((enc) => {
                    const pat = patients.find((p) => p.id === enc.patientId);
                    const doc = doctors.find((d) => d.id === enc.doctorId);
                    const room = rooms.find((r) => r.id === enc.roomId);
                    const st = STATUS_BADGE[enc.status];
                    return (
                      <tr key={enc.id} className="transition hover:bg-slate-50/80">
                        <td className="px-3 py-3 font-bold text-[#0F766E]">
                          #{String(enc.queueNumber).padStart(3, '0')}
                        </td>
                        <td className="px-3 py-3">
                          <button
                            onClick={() => pat && onOpenPatientRecord(pat.id)}
                            className="text-left font-semibold text-slate-900 hover:text-[#0F766E] hover:underline cursor-pointer"
                          >
                            {pat?.fullName}
                          </button>
                          <div className="text-[11px] text-slate-500">
                            {pat?.patientCode} · {pat ? maskCCCD(pat.cccd, role) : ''}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-800">
                            {room?.code} · {room?.name}
                          </div>
                          <div className="text-[11px] text-slate-500">{doc?.name}</div>
                        </td>
                        <td className="px-3 py-3">
                          {pat?.bhytStatus === 'VALID' ? (
                            <StatusBadge label="Hợp lệ" tone="teal" />
                          ) : pat?.bhytStatus === 'EXPIRED' ? (
                            <StatusBadge label="Hết hạn" tone="danger" />
                          ) : (
                            <StatusBadge label="Tự túc" tone="neutral" />
                          )}
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-600">{enc.checkInTime}</td>
                        <td className="px-3 py-3">
                          <StatusBadge label={st.label} tone={st.tone} />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canUpdateStatus && enc.status === 'WAITING' && (
                              <>
                                <button
                                  onClick={() => onUpdateEncounterStatus(enc.id, 'IN_PROGRESS')}
                                  className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                                >
                                  <Play className="h-3 w-3" /> Gọi khám
                                </button>
                                <button
                                  onClick={() => onUpdateEncounterStatus(enc.id, 'CANCELLED')}
                                  className="rounded-md bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </>
                            )}
                            {canUpdateStatus && enc.status === 'IN_PROGRESS' && (
                              <button
                                onClick={() => onUpdateEncounterStatus(enc.id, 'COMPLETED')}
                                className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                              >
                                Hoàn tất
                              </button>
                            )}
                            {enc.status === 'COMPLETED' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                <Lock className="h-3 w-3" /> Đã khóa
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredEncounters.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                        Không có lượt khám phù hợp bộ lọc hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right Column: Clinic Rooms Status + RBAC notice */}
          <aside className="flex flex-col gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-slate-900">Tình trạng phòng khám</h3>
                <Users className="h-4 w-4 text-slate-400" />
              </div>
              <div className="space-y-2.5">
                {rooms.map((room) => {
                  const doc = doctors.find((d) => d.id === room.doctorId);
                  const waiting = encounters.filter(
                    (e) => e.roomId === room.id && e.status === 'WAITING'
                  ).length;
                  const rb = ROOM_BADGE[room.status];
                  return (
                    <div
                      key={room.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {room.code} · {room.name}
                        </span>
                        <StatusBadge label={rb.label} tone={rb.tone} />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{doc?.name}</span>
                        <span className="font-semibold text-[#0F766E]">{waiting} chờ</span>
                      </div>
                      {canUpdateStatus && (
                        <div className="mt-2 flex items-center justify-end gap-1">
                          {(['ACTIVE', 'BUSY', 'OVERLOADED', 'PAUSED'] as RoomStatus[]).map((st) => (
                            <button
                              key={st}
                              onClick={() => onUpdateRoomStatus(room.id, st)}
                              className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition cursor-pointer ${
                                room.status === st
                                  ? 'bg-slate-800 text-white'
                                  : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {st === 'ACTIVE'
                                ? 'Mở'
                                : st === 'BUSY'
                                ? 'Bận'
                                : st === 'OVERLOADED'
                                ? 'Đầy'
                                : 'Nghỉ'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Check-in / Walk-in Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Tiếp nhận bệnh nhân</h3>
                <p className="text-xs text-slate-500">Cấp số thứ tự lúc {nowTime()}</p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`flex-1 rounded-md py-1.5 transition cursor-pointer ${
                  mode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Bệnh nhân cũ (Tra cứu)
              </button>
              <button
                type="button"
                onClick={() => setMode('new')}
                className={`flex-1 rounded-md py-1.5 transition cursor-pointer ${
                  mode === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Tạo hồ sơ mới
              </button>
            </div>

            <form onSubmit={submitCheckIn} className="space-y-3.5 text-xs">
              {mode === 'existing' ? (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tìm theo CCCD / BHYT / SĐT / Họ tên
                  </label>
                  <input
                    value={lookupKey}
                    onChange={(e) => {
                      setLookupKey(e.target.value);
                      setSelectedPatientId('');
                    }}
                    placeholder="Ví dụ: 079084001234 hoặc Trần Văn Minh"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                  />
                  {matchedPatient && (
                    <div className="mt-2 flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-3 py-2">
                      <div>
                        <div className="font-semibold text-teal-900">
                          ✓ {matchedPatient.fullName} ({matchedPatient.patientCode})
                        </div>
                        <div className="text-[11px] text-teal-700">
                          BHYT:{' '}
                          {matchedPatient.bhytStatus === 'VALID'
                            ? 'Hợp lệ'
                            : matchedPatient.bhytStatus === 'EXPIRED'
                            ? 'Hết hạn (thu phí ngoài BHYT)'
                            : 'Tự túc'}
                        </div>
                      </div>
                    </div>
                  )}
                  <select
                    value={selectedPatientId || matchedPatient?.id || ''}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="">— Hoặc chọn từ danh sách hồ sơ —</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.patientCode} · {p.phone})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="mb-1 block font-semibold text-slate-700">
                      Họ và tên <span className="text-rose-500">*</span>
                    </label>
                    <input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                      placeholder="Nguyễn Văn An"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Ngày sinh <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      max={new Date().toISOString().slice(0, 10)}
                      value={newDob}
                      onChange={(e) => setNewDob(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Giới tính <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={newGender}
                      onChange={(e) => setNewGender(e.target.value as 'Nam' | 'Nữ')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Số CCCD (12 số) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      value={newCccd}
                      maxLength={12}
                      inputMode="numeric"
                      onChange={(e) => setNewCccd(e.target.value.replace(/\D/g, ''))}
                      placeholder="079099001122"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Số điện thoại <span className="text-rose-500">*</span>
                    </label>
                    <input
                      value={newPhone}
                      maxLength={11}
                      inputMode="numeric"
                      onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="0901234567"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Số thẻ BHYT (nếu có)</label>
                    <input
                      value={newBhyt}
                      maxLength={15}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        setNewBhyt(val);
                        if (!val) setNewBhytValidTo('');
                      }}
                      placeholder="DN479084001234"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Hạn thẻ BHYT {newBhyt.trim() ? <span className="text-rose-500">*</span> : null}
                    </label>
                    <input
                      type="date"
                      disabled={!newBhyt.trim()}
                      value={newBhyt.trim() ? newBhytValidTo : ''}
                      onChange={(e) => setNewBhytValidTo(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Chọn phòng / Bác sĩ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 focus:border-teal-600 focus:outline-none"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.roomName} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Triệu chứng / Lý do khám sơ bộ <span className="text-rose-500">*</span>
                </label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ví dụ: Ho, sốt nhẹ, khám định kỳ..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>

              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-4 py-2 font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                >
                  Cấp STT & Đưa vào hàng đợi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
