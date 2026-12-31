import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LogIn,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { DoctorSchedulePanel } from '../components/DoctorSchedulePanel';
import { StatusBadge } from '../components/StatusBadge';
import { TIME_SLOTS, TODAY_DATE } from '../data/mockData';
import type {
  Appointment,
  AppointmentStatus,
  Doctor,
  DoctorLeaveRequest,
  DoctorSchedule,
  LeaveType,
  Patient,
  PermissionCode,
  ShiftType,
  StaffUser,
} from '../types';
import { formatDateVN } from '../utils/masking';

interface SchedulingPageProps {
  currentUser: StaffUser;
  permissions: PermissionCode[];
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  schedules: DoctorSchedule[];
  leaves: DoctorLeaveRequest[];
  onUpsertSchedule: (doctorId: string, dayOfWeek: number, shiftType: ShiftType) => void;
  onCreateLeave: (payload: {
    doctorId: string;
    leaveDate: string;
    shiftType: Exclude<ShiftType, 'OFF'>;
    leaveType: LeaveType;
    reason: string;
  }) => { error?: string };
  onDecideLeave: (id: string, status: 'APPROVED' | 'REJECTED', reviewNote?: string) => void;
  onCancelLeave: (id: string) => void;
  onCreateAppointment: (payload: {
    patientId: string;
    doctorId: string;
    date: string;
    timeSlot: string;
    reason: string;
  }) => { error?: string; suggestedSlot?: string };
  onUpdateAppointmentStatus: (appointmentId: string, status: AppointmentStatus) => void;
  onCheckInAppointment: (appointmentId: string) => void;
}

const APT_BADGE: Record<
  AppointmentStatus,
  { label: string; tone: 'waiting' | 'teal' | 'progress' | 'danger' }
> = {
  PENDING: { label: 'Chờ duyệt', tone: 'waiting' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'teal' },
  CHECKED_IN: { label: 'Đã check-in', tone: 'progress' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};

export function SchedulingPage({
  currentUser,
  permissions,
  patients,
  doctors,
  appointments,
  schedules,
  leaves,
  onUpsertSchedule,
  onCreateLeave,
  onDecideLeave,
  onCancelLeave,
  onCreateAppointment,
  onUpdateAppointmentStatus,
  onCheckInAppointment,
}: SchedulingPageProps) {
  const canRead = permissions.includes('APPOINTMENT_READ');
  const canCreate = permissions.includes('APPOINTMENT_CREATE');
  const canUpdate = permissions.includes('APPOINTMENT_UPDATE');
  const canCheckIn = permissions.includes('QUEUE_CHECKIN');
  const isDoctorScoped = currentUser.role === 'DOCTOR';

  const myDoctor = useMemo(() => {
    if (!isDoctorScoped) return null;
    return doctors.find((d) => d.name === currentUser.fullName) ?? null;
  }, [isDoctorScoped, doctors, currentUser.fullName]);

  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'schedule'>('grid');
  const [selectedDate, setSelectedDate] = useState(TODAY_DATE);

  const getDoctorUnavailableReason = (docId: string, isoDate: string, slot: string): string | null => {
    const isAfternoon = slot >= '13:00';
    const jsDay = new Date(`${isoDate}T00:00:00`).getDay();
    const dow = jsDay === 0 ? 7 : jsDay;
    const sched = schedules.find((s) => s.doctorId === docId && s.dayOfWeek === dow);
    if (sched) {
      if (sched.shiftType === 'OFF') return 'Nghỉ theo lịch trực';
      if (sched.shiftType === 'MORNING' && isAfternoon) return 'Không trực ca chiều';
      if (sched.shiftType === 'AFTERNOON' && !isAfternoon) return 'Không trực ca sáng';
    }
    const leave = leaves.find((l) => {
      if (l.doctorId !== docId || l.leaveDate !== isoDate || l.status !== 'APPROVED') return false;
      return (
        l.shiftType === 'FULL_DAY' ||
        (l.shiftType === 'MORNING' && !isAfternoon) ||
        (l.shiftType === 'AFTERNOON' && isAfternoon)
      );
    });
    if (leave) return `Đã duyệt nghỉ (${leave.reason})`;
    return null;
  };

  // Booking form state
  const [lookup, setLookup] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? '');
  useEffect(() => {
    if (doctors.length > 0 && !doctors.some((d) => d.id === doctorId)) {
      setDoctorId(doctors[0].id);
    }
  }, [doctors, doctorId]);
  const [date, setDate] = useState(TODAY_DATE);
  const [timeSlot, setTimeSlot] = useState('09:00');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string; suggestedSlot?: string } | null>(null);

  // Strict row-level scope: DOCTOR only sees their own column & appointments
  const displayDoctors = useMemo(() => {
    if (isDoctorScoped) {
      return myDoctor ? [myDoctor] : [];
    }
    return doctors.slice(0, 3);
  }, [isDoctorScoped, myDoctor, doctors]);

  const dayAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (a.date !== selectedDate) return false;
      if (isDoctorScoped) {
        return myDoctor ? a.doctorId === myDoctor.id : false;
      }
      return true;
    });
  }, [appointments, selectedDate, isDoctorScoped, myDoctor]);

  const matchedPatient = useMemo(() => {
    const q = lookup.trim().toLowerCase();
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
  }, [lookup, patients]);

  const selectedSlotUnavailable = canCreate && doctorId
    ? getDoctorUnavailableReason(doctorId, date, timeSlot)
    : null;

  const conflictApt = useMemo(() => {
    if (!canCreate) return undefined;
    return appointments.find(
      (a) =>
        a.doctorId === doctorId &&
        a.date === date &&
        a.timeSlot === timeSlot &&
        a.status !== 'CANCELLED'
    );
  }, [canCreate, appointments, doctorId, date, timeSlot]);

  const suggestedSlot = useMemo(() => {
    if (!canCreate) return undefined;
    return TIME_SLOTS.find(
      (slot) =>
        !appointments.some(
          (a) =>
            a.doctorId === doctorId &&
            a.date === date &&
            a.timeSlot === slot &&
            a.status !== 'CANCELLED'
        )
    );
  }, [canCreate, appointments, doctorId, date]);

  if (!canRead) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <ShieldAlert className="mb-3 h-12 w-12 text-rose-600" />
        <h2 className="text-lg font-bold text-rose-900">Không có quyền truy cập</h2>
        <p className="mt-1 max-w-md text-xs text-rose-700">
          Tài khoản hiện tại không có quyền xem lịch hẹn khám.
        </p>
      </div>
    );
  }

  const shiftDate = (delta: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + delta);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const pid = selectedPatientId || matchedPatient?.id;
    if (!pid) {
      setFeedback({ type: 'error', text: 'Vui lòng tìm theo CCCD/BHYT hoặc chọn bệnh nhân.' });
      return;
    }
    if (!date) {
      setFeedback({ type: 'error', text: 'Vui lòng chọn ngày khám.' });
      return;
    }
    if (date < TODAY_DATE) {
      setFeedback({ type: 'error', text: 'Không thể đặt lịch cho ngày đã qua.' });
      return;
    }
    if (!doctorId) {
      setFeedback({ type: 'error', text: 'Vui lòng chọn bác sĩ.' });
      return;
    }
    if (selectedSlotUnavailable) {
      setFeedback({ type: 'error', text: `Không thể đặt lịch: ${selectedSlotUnavailable}.` });
      return;
    }
    const res = onCreateAppointment({
      patientId: pid,
      doctorId,
      date,
      timeSlot,
      reason: reason.trim() || 'Khám theo lịch hẹn',
    });
    if (res.error) {
      setFeedback({ type: 'error', text: res.error, suggestedSlot: res.suggestedSlot });
    } else {
      setFeedback({
        type: 'success',
        text: `Đã đặt lịch lúc ${timeSlot} ngày ${formatDateVN(date)}.`,
      });
      setSelectedDate(date);
      setReason('');
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Topbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-7 py-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isDoctorScoped ? 'Lịch khám của tôi' : 'Đặt lịch khám'}
          </h1>
          <p className="text-xs text-slate-500">
            {isDoctorScoped && myDoctor
              ? `${myDoctor.name} · ${myDoctor.roomName}`
              : 'Lịch bác sĩ và quản lý hẹn khám'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Lịch ngày
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Danh sách ({dayAppointments.length})
            </button>
            <button
              onClick={() => setViewMode('schedule')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                viewMode === 'schedule' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Lịch trực & Nghỉ phép
            </button>
          </div>
        </div>
      </header>

      {viewMode === 'schedule' ? (
        <main className="flex-1 overflow-y-auto p-6">
          <DoctorSchedulePanel
            currentUser={currentUser}
            doctors={doctors}
            schedules={schedules}
            leaves={leaves}
            appointments={appointments}
            onUpsertSchedule={onUpsertSchedule}
            onCreateLeave={onCreateLeave}
            onDecideLeave={onDecideLeave}
            onCancelLeave={onCancelLeave}
          />
        </main>
      ) : (
      <main
        className={`grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 ${
          canCreate ? 'xl:grid-cols-[1fr_360px]' : ''
        }`}
      >
        {/* Left: Schedule Grid or List */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => shiftDate(-1)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800">
                <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
                Ngày {formatDateVN(selectedDate)}
              </div>
              <button
                onClick={() => shiftDate(1)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label="Đã xác nhận" tone="teal" />
              <StatusBadge label="Chờ duyệt" tone="waiting" />
              <StatusBadge label="Đã check-in" tone="progress" />
              {canCreate && <StatusBadge label="Trùng giờ" tone="danger" />}
            </div>
          </div>

          {viewMode === 'grid' ? (
            <div className="overflow-x-auto">
              <div className={displayDoctors.length === 1 ? 'min-w-[320px]' : 'min-w-[640px]'}>
                {/* Header row */}
                <div
                  className="mb-2 grid gap-2.5"
                  style={{
                    gridTemplateColumns: `64px repeat(${Math.max(displayDoctors.length, 1)}, minmax(0, 1fr))`,
                  }}
                >
                  <div className="px-2 py-2 text-[11px] font-semibold text-slate-500">Giờ</div>
                  {displayDoctors.map((doc) => (
                    <div key={doc.id} className="rounded-lg bg-slate-50 px-3 py-2">
                      <div className="text-xs font-bold text-slate-900">{doc.name}</div>
                      <div className="text-[11px] text-slate-500">{doc.roomName}</div>
                    </div>
                  ))}
                </div>

                {/* Slot rows */}
                <div className="space-y-2">
                  {TIME_SLOTS.slice(0, 8).map((slot) => (
                    <div
                      key={slot}
                      className="grid items-stretch gap-2.5"
                      style={{
                        gridTemplateColumns: `64px repeat(${Math.max(displayDoctors.length, 1)}, minmax(0, 1fr))`,
                      }}
                    >
                      <div className="flex items-center px-2 text-xs font-semibold text-slate-500">
                        {slot}
                      </div>
                      {displayDoctors.map((doc) => {
                        const apt = dayAppointments.find(
                          (a) =>
                            a.doctorId === doc.id && a.timeSlot === slot && a.status !== 'CANCELLED'
                        );
                        const pat = apt ? patients.find((p) => p.id === apt.patientId) : null;
                        const isSelectedConflict =
                          canCreate &&
                          doctorId === doc.id &&
                          date === selectedDate &&
                          timeSlot === slot &&
                          !!apt;

                        const unavailReason = getDoctorUnavailableReason(doc.id, selectedDate, slot);

                        if (!apt) {
                          if (unavailReason) {
                            return (
                              <div
                                key={doc.id}
                                title={unavailReason}
                                className="flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-2 py-2.5 text-center text-[10px] font-medium text-slate-500"
                              >
                                {unavailReason.startsWith('Đã duyệt nghỉ') ? 'Bác sĩ nghỉ' : unavailReason}
                              </div>
                            );
                          }
                          return canCreate ? (
                            <button
                              key={doc.id}
                              onClick={() => {
                                setDoctorId(doc.id);
                                setDate(selectedDate);
                                setTimeSlot(slot);
                                setFeedback(null);
                              }}
                              className={`flex items-center justify-center rounded-lg border border-dashed px-3 py-3 text-[11px] transition cursor-pointer ${
                                doctorId === doc.id && timeSlot === slot && date === selectedDate
                                  ? 'border-teal-600 bg-teal-50 font-semibold text-teal-800'
                                  : 'border-slate-200 bg-slate-50/50 text-slate-400 hover:border-teal-400 hover:bg-teal-50/40 hover:text-teal-700'
                              }`}
                            >
                              + Trống — chọn đặt
                            </button>
                          ) : (
                            <div
                              key={doc.id}
                              className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-3 py-3 text-[11px] text-slate-400"
                            >
                              Trống
                            </div>
                          );
                        }

                        const styleClass = isSelectedConflict
                          ? 'border-rose-400 bg-rose-50 text-rose-800'
                          : apt.status === 'PENDING'
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : apt.status === 'CHECKED_IN'
                          ? 'border-blue-300 bg-blue-50 text-blue-900'
                          : 'border-teal-300 bg-teal-50 text-teal-900';

                        return (
                          <div
                            key={doc.id}
                            onClick={() => {
                              if (!canCreate) return;
                              setDoctorId(doc.id);
                              setDate(selectedDate);
                              setTimeSlot(slot);
                              setFeedback(null);
                            }}
                            className={`rounded-lg border px-3 py-2 text-left transition ${styleClass} ${
                              canCreate ? 'cursor-pointer' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-[11px] font-bold">
                                {isSelectedConflict ? '⚠ ' : ''}
                                {pat?.fullName}
                              </span>
                              {apt.status === 'CONFIRMED' && canCheckIn && (
                                <button
                                  type="button"
                                  title="Check-in vào hàng đợi"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    onCheckInAppointment(apt.id);
                                  }}
                                  className="rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-bold text-teal-800 hover:bg-white cursor-pointer"
                                >
                                  Check-in
                                </button>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] opacity-80">
                              {isSelectedConflict ? 'Trùng khung giờ' : apt.reason}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="px-3 py-2.5">Giờ</th>
                    <th className="px-3 py-2.5">Bệnh nhân</th>
                    <th className="px-3 py-2.5">Bác sĩ / Phòng</th>
                    <th className="px-3 py-2.5">Lý do</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    {(canUpdate || canCheckIn) && (
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dayAppointments
                    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot))
                    .map((apt) => {
                      const pat = patients.find((p) => p.id === apt.patientId);
                      const doc = doctors.find((d) => d.id === apt.doctorId);
                      const ab = APT_BADGE[apt.status];
                      return (
                        <tr key={apt.id} className="hover:bg-slate-50">
                          <td className="px-3 py-3 font-bold text-slate-900">{apt.timeSlot}</td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-slate-900">{pat?.fullName}</div>
                            <div className="text-[11px] text-slate-500">{pat?.patientCode}</div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-medium text-slate-800">{doc?.name}</div>
                            <div className="text-[11px] text-slate-500">{doc?.roomName}</div>
                          </td>
                          <td className="px-3 py-3 text-slate-600">{apt.reason}</td>
                          <td className="px-3 py-3">
                            <StatusBadge label={ab.label} tone={ab.tone} />
                          </td>
                          {(canUpdate || canCheckIn) && (
                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex gap-1.5">
                                {apt.status === 'PENDING' && canUpdate && (
                                  <button
                                    onClick={() => onUpdateAppointmentStatus(apt.id, 'CONFIRMED')}
                                    className="rounded bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 cursor-pointer"
                                  >
                                    Duyệt
                                  </button>
                                )}
                                {apt.status === 'CONFIRMED' && canCheckIn && (
                                  <button
                                    onClick={() => onCheckInAppointment(apt.id)}
                                    className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                                  >
                                    <LogIn className="h-3 w-3" /> Check-in
                                  </button>
                                )}
                                {(apt.status === 'PENDING' || apt.status === 'CONFIRMED') &&
                                  canUpdate && (
                                    <button
                                      onClick={() => onUpdateAppointmentStatus(apt.id, 'CANCELLED')}
                                      className="rounded bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  {dayAppointments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                        Không có lịch hẹn nào trong ngày này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Booking Form Drawer (only rendered if user has APPOINTMENT_CREATE) */}
        {canCreate && (
          <aside className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-base font-bold text-slate-900">Đặt lịch hẹn mới</h2>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  CCCD / Mã BHYT / SĐT <span className="text-rose-500">*</span>
                </label>
                <input
                  value={lookup}
                  onChange={(e) => {
                    setLookup(e.target.value);
                    setSelectedPatientId('');
                  }}
                  placeholder="Tìm bệnh nhân..."
                  className={`w-full rounded-lg border px-3 py-2 focus:outline-none ${
                    matchedPatient ? 'border-teal-600 bg-teal-50/30' : 'border-slate-300 bg-slate-50'
                  }`}
                />
                {matchedPatient && (
                  <div className="mt-1 text-[11px] font-medium text-teal-700">
                    ✓ {matchedPatient.fullName} ({matchedPatient.patientCode})
                  </div>
                )}
                <select
                  value={selectedPatientId || matchedPatient?.id || ''}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] focus:border-teal-600 focus:outline-none"
                >
                  <option value="">— Chọn nhanh bệnh nhân —</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} · {p.patientCode}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Chuyên khoa / Bác sĩ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={doctorId}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    setFeedback(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:border-teal-600 focus:outline-none"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.department} · {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Ngày khám <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    min={TODAY_DATE}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setFeedback(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Khung giờ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={timeSlot}
                    onChange={(e) => {
                      setTimeSlot(e.target.value);
                      setFeedback(null);
                    }}
                    className={`w-full rounded-lg border px-2.5 py-2 focus:outline-none ${
                      conflictApt
                        ? 'border-rose-500 bg-rose-50 text-rose-800'
                        : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    {TIME_SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Lý do khám</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ví dụ: Tái khám định kỳ..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>

              {selectedSlotUnavailable && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                  <b>Bác sĩ nghỉ:</b> {selectedSlotUnavailable}. Vui lòng chọn ca/ngày khác.
                </div>
              )}

              {conflictApt && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Không thể đặt trùng giờ
                  </div>
                  <p className="mt-1 text-[11px] text-rose-700/90">
                    Khung giờ <b>{timeSlot}</b> của bác sĩ đã có lịch hẹn khác.
                  </p>
                  {suggestedSlot && (
                    <button
                      type="button"
                      onClick={() => {
                        setTimeSlot(suggestedSlot);
                        setFeedback(null);
                      }}
                      className="mt-2 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-100 cursor-pointer"
                    >
                      Chọn giờ trống: {suggestedSlot}
                    </button>
                  )}
                </div>
              )}

              {feedback && (
                <div
                  className={`flex items-start gap-2 rounded-lg border p-3 text-[11px] font-medium ${
                    feedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!!conflictApt || !!selectedSlotUnavailable}
                className="w-full rounded-lg bg-[#0F766E] py-2.5 font-semibold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
              >
                Xác nhận đặt lịch
              </button>
            </form>
          </aside>
        )}
      </main>
      )}
    </div>
  );
}
