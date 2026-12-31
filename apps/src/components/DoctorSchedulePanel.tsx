import { useState } from 'react';
import { CalendarOff, CheckCircle2, Plus, XCircle } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import type {
  Appointment,
  Doctor,
  DoctorLeaveRequest,
  DoctorSchedule,
  LeaveType,
  ShiftType,
  StaffUser,
} from '../types';
import { formatDateVN, todayIso } from '../utils/masking';

interface DoctorSchedulePanelProps {
  currentUser: StaffUser;
  doctors: Doctor[];
  schedules: DoctorSchedule[];
  leaves: DoctorLeaveRequest[];
  appointments: Appointment[];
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
}

const WEEKDAYS = [
  { dow: 1, label: 'Thứ 2' },
  { dow: 2, label: 'Thứ 3' },
  { dow: 3, label: 'Thứ 4' },
  { dow: 4, label: 'Thứ 5' },
  { dow: 5, label: 'Thứ 6' },
  { dow: 6, label: 'Thứ 7' },
  { dow: 7, label: 'CN' },
];

const SHIFT_LABEL: Record<ShiftType, string> = {
  FULL_DAY: 'Cả ngày',
  MORNING: 'Sáng',
  AFTERNOON: 'Chiều',
  OFF: 'Nghỉ',
};

const SHIFT_STYLE: Record<ShiftType, string> = {
  FULL_DAY: 'bg-teal-50 text-teal-800 border-teal-200',
  MORNING: 'bg-blue-50 text-blue-800 border-blue-200',
  AFTERNOON: 'bg-amber-50 text-amber-800 border-amber-200',
  OFF: 'bg-slate-100 text-slate-500 border-slate-200',
};

const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  ANNUAL: 'Nghỉ phép năm',
  SICK: 'Nghỉ ốm',
  CONFERENCE: 'Công tác / Hội thảo',
  EMERGENCY: 'Đột xuất',
};

export function DoctorSchedulePanel({
  currentUser,
  doctors,
  schedules,
  leaves,
  appointments,
  onUpsertSchedule,
  onCreateLeave,
  onDecideLeave,
  onCancelLeave,
}: DoctorSchedulePanelProps) {
  const isDoctor = currentUser.role === 'DOCTOR';
  const isManager = currentUser.role === 'MANAGER';
  const canSubmitLeave = isDoctor || isManager;

  const myDoctor = isDoctor ? doctors.find((d) => d.name === currentUser.fullName) ?? null : null;
  const visibleDoctors = isDoctor ? (myDoctor ? [myDoctor] : []) : doctors;
  const visibleLeaves = isDoctor && myDoctor
    ? leaves.filter((l) => l.doctorId === myDoctor.id)
    : leaves;

  const [leaveDoctorId, setLeaveDoctorId] = useState(myDoctor?.id ?? doctors[0]?.id ?? '');
  const [leaveDate, setLeaveDate] = useState(todayIso());
  const [shiftType, setShiftType] = useState<Exclude<ShiftType, 'OFF'>>('FULL_DAY');
  const [leaveType, setLeaveType] = useState<LeaveType>('ANNUAL');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setOk('');
    const targetDocId = isDoctor ? myDoctor?.id ?? '' : leaveDoctorId;
    if (!targetDocId) {
      setErr('Vui lòng chọn bác sĩ.');
      return;
    }
    if (!leaveDate || leaveDate < todayIso()) {
      setErr('Ngày xin nghỉ phải từ hôm nay trở đi.');
      return;
    }
    if (!reason.trim()) {
      setErr('Vui lòng nhập lý do xin nghỉ.');
      return;
    }
    const res = onCreateLeave({
      doctorId: targetDocId,
      leaveDate,
      shiftType,
      leaveType,
      reason: reason.trim(),
    });
    if (res.error) {
      setErr(res.error);
      return;
    }
    setReason('');
    setOk('Đã gửi đơn xin nghỉ thành công.');
  };

  return (
    <div className="space-y-5">
      {/* Weekly Shift Grid */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-slate-900">
            {isDoctor ? 'Lịch làm việc cá nhân trong tuần' : 'Lịch trực tuần của bác sĩ'}
          </h2>
          <span className="text-[11px] text-slate-500">
            Sáng: 08:00–12:00 · Chiều: 13:30–16:30
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="px-3 py-2.5">Bác sĩ / Phòng</th>
                {WEEKDAYS.map((w) => (
                  <th key={w.dow} className="px-2 py-2.5 text-center">
                    {w.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDoctors.map((doc) => (
                <tr key={doc.id}>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-slate-900">{doc.name}</div>
                    <div className="text-[11px] text-slate-500">{doc.roomName}</div>
                  </td>
                  {WEEKDAYS.map((w) => {
                    const entry = schedules.find(
                      (s) => s.doctorId === doc.id && s.dayOfWeek === w.dow
                    );
                    const shift: ShiftType = entry?.shiftType ?? 'FULL_DAY';
                    return (
                      <td key={w.dow} className="px-1.5 py-2.5 text-center">
                        {isManager ? (
                          <select
                            value={shift}
                            onChange={(e) =>
                              onUpsertSchedule(doc.id, w.dow, e.target.value as ShiftType)
                            }
                            className={`w-full rounded-md border px-1.5 py-1 text-[11px] font-semibold focus:outline-none ${SHIFT_STYLE[shift]}`}
                          >
                            <option value="FULL_DAY">Cả ngày</option>
                            <option value="MORNING">Sáng</option>
                            <option value="AFTERNOON">Chiều</option>
                            <option value="OFF">Nghỉ</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block w-full rounded-md border px-2 py-1 text-[11px] font-semibold ${SHIFT_STYLE[shift]}`}
                          >
                            {SHIFT_LABEL[shift]}
                          </span>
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

      {/* Leave Requests Split */}
      <div className={`grid grid-cols-1 gap-5 ${canSubmitLeave ? 'xl:grid-cols-[360px_1fr]' : ''}`}>
        {canSubmitLeave && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <h3 className="mb-3 inline-flex items-center gap-1.5 text-[15px] font-bold text-slate-900">
              <CalendarOff className="h-4 w-4 text-[#0F766E]" />
              Đăng ký nghỉ
            </h3>
            <form onSubmit={handleLeaveSubmit} className="space-y-3 text-xs">
              {!isDoctor && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Bác sĩ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={leaveDoctorId}
                    onChange={(e) => setLeaveDoctorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Ngày nghỉ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    min={todayIso()}
                    value={leaveDate}
                    onChange={(e) => setLeaveDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Ca nghỉ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={shiftType}
                    onChange={(e) => setShiftType(e.target.value as Exclude<ShiftType, 'OFF'>)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2"
                  >
                    <option value="FULL_DAY">Cả ngày</option>
                    <option value="MORNING">Ca sáng</option>
                    <option value="AFTERNOON">Ca chiều</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Loại nghỉ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
                >
                  <option value="ANNUAL">Nghỉ phép năm</option>
                  <option value="SICK">Nghỉ ốm</option>
                  <option value="CONFERENCE">Công tác / Hội thảo</option>
                  <option value="EMERGENCY">Đột xuất</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Lý do xin nghỉ <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Nhập lý do..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
                />
              </div>
              {err && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                  {err}
                </div>
              )}
              {ok && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-700">
                  {ok}
                </div>
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] py-2 font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Gửi đơn xin nghỉ
              </button>
            </form>
          </section>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <h3 className="mb-3 text-[15px] font-bold text-slate-900">
            Danh sách lịch nghỉ ({visibleLeaves.length})
          </h3>
          <div className="space-y-2.5">
            {visibleLeaves.map((lv) => {
              const doc = doctors.find((d) => d.id === lv.doctorId);
              const impacted = appointments.filter((a) => {
                if (a.doctorId !== lv.doctorId || a.date !== lv.leaveDate || a.status === 'CANCELLED') {
                  return false;
                }
                const isAft = a.timeSlot >= '13:00';
                return (
                  lv.shiftType === 'FULL_DAY' ||
                  (lv.shiftType === 'MORNING' && !isAft) ||
                  (lv.shiftType === 'AFTERNOON' && isAft)
                );
              }).length;
              return (
                <div
                  key={lv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{doc?.name}</span>
                      <span className="text-slate-600">
                        · {formatDateVN(lv.leaveDate)} ({SHIFT_LABEL[lv.shiftType]})
                      </span>
                      <StatusBadge
                        label={
                          lv.status === 'APPROVED'
                            ? 'Đã duyệt'
                            : lv.status === 'REJECTED'
                            ? 'Từ chối'
                            : lv.status === 'CANCELLED'
                            ? 'Đã hủy'
                            : 'Chờ duyệt'
                        }
                        tone={
                          lv.status === 'APPROVED'
                            ? 'success'
                            : lv.status === 'REJECTED'
                            ? 'danger'
                            : lv.status === 'CANCELLED'
                            ? 'neutral'
                            : 'waiting'
                        }
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600">
                      <b>{LEAVE_TYPE_LABEL[lv.leaveType]}:</b> {lv.reason}
                    </div>
                    {impacted > 0 && lv.status === 'APPROVED' && (
                      <div className="mt-1 text-[11px] font-semibold text-rose-700">
                        Có {impacted} lịch hẹn trùng ca nghỉ cần liên hệ đổi lịch.
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isManager && lv.status === 'PENDING' && (
                      <>
                        <button
                          onClick={() => onDecideLeave(lv.id, 'APPROVED')}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Duyệt
                        </button>
                        <button
                          onClick={() => onDecideLeave(lv.id, 'REJECTED')}
                          className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Từ chối
                        </button>
                      </>
                    )}
                    {(isManager || (isDoctor && myDoctor?.id === lv.doctorId)) &&
                      lv.status === 'PENDING' && (
                        <button
                          onClick={() => onCancelLeave(lv.id)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Hủy
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
            {visibleLeaves.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-400">
                Chưa có đơn xin nghỉ nào.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
