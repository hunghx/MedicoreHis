import { apiFetch } from './authSession';
import type {
  Appointment,
  AppointmentStatus,
  AuditAction,
  AuditLogEntry,
  ClinicRoom,
  Doctor,
  Encounter,
  EncounterStatus,
  Patient,
  PermissionCode,
  RoomStatus,
  StaffUser,
  UserRole,
} from '../types';

export interface BackendState {
  doctors?: Doctor[];
  patients?: Patient[];
  rooms?: ClinicRoom[];
  encounters?: Encounter[];
  appointments?: Appointment[];
  users?: StaffUser[];
  rolePermissions?: Partial<Record<UserRole, PermissionCode[]>>;
  auditLogs?: AuditLogEntry[];
}

export async function fetchDoctorsApi(): Promise<Doctor[] | null> {
  const res = await apiFetch('/doctors');
  if (!res.ok) return null;
  return (await res.json()) as Doctor[];
}

export async function fetchPatientsApi(): Promise<Patient[] | null> {
  const res = await apiFetch('/patients');
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map((p) => ({
    id: String(p.id),
    patientCode: String(p.patientCode),
    fullName: String(p.fullName),
    dob: String(p.dob),
    gender: p.gender === 'Nữ' ? 'Nữ' : 'Nam',
    cccd: String(p.cccd),
    phone: String(p.phone),
    address: String(p.address ?? 'Chưa cập nhật'),
    emergencyContact: String(p.emergencyContact ?? 'Chưa cập nhật'),
    bhytNumber: p.bhytNumber ? String(p.bhytNumber) : null,
    bhytValidTo: p.bhytValidTo ? String(p.bhytValidTo) : null,
    bhytStatus: (p.bhytStatus as Patient['bhytStatus']) ?? 'SELF_PAY',
    allergies: Array.isArray(p.allergies) ? (p.allergies as string[]) : [],
  }));
}

export async function createPatientApi(
  payload: Omit<Patient, 'id' | 'patientCode'>
): Promise<{ data?: Patient; error?: string }> {
  const res = await apiFetch('/patients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.message || 'Không thể tạo hồ sơ bệnh nhân.' };
  return {
    data: {
      ...payload,
      id: String(body.id),
      patientCode: String(body.patientCode),
      bhytStatus: (body.bhytStatus as Patient['bhytStatus']) ?? payload.bhytStatus,
      allergies: Array.isArray(body.allergies) ? body.allergies : [],
    },
  };
}

export async function fetchRoomsApi(): Promise<ClinicRoom[] | null> {
  const res = await apiFetch('/rooms');
  if (!res.ok) return null;
  return (await res.json()) as ClinicRoom[];
}

export async function updateRoomStatusApi(roomId: string, status: RoomStatus): Promise<boolean> {
  const res = await apiFetch(`/rooms/${roomId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return res.ok;
}

export async function fetchEncountersApi(): Promise<Encounter[] | null> {
  const res = await apiFetch('/encounters');
  if (!res.ok) return null;
  return (await res.json()) as Encounter[];
}

export async function checkInEncounterApi(payload: {
  patientId: string;
  doctorId: string;
  reason: string;
}): Promise<{ data?: Encounter; error?: string }> {
  const res = await apiFetch('/encounters/check-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      patientId: Number(payload.patientId),
      doctorId: Number(payload.doctorId),
      reason: payload.reason,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.message || 'Không thể check-in.' };
  return { data: body as Encounter };
}

export async function updateEncounterStatusApi(
  encounterId: string,
  status: EncounterStatus
): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return res.ok;
}

export async function fetchAppointmentsApi(date: string): Promise<Appointment[] | null> {
  const res = await apiFetch(`/appointments?date=${encodeURIComponent(date)}`);
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map((a) => ({
    id: String(a.id),
    patientId: String(a.patientId),
    doctorId: String(a.doctorId),
    date: String(a.appointmentDate),
    timeSlot: String(a.timeSlot),
    reason: String(a.reason ?? ''),
    status: a.status as AppointmentStatus,
    createdAt: String(a.createdAt ?? ''),
  }));
}

export async function fetchAuditLogsApi(): Promise<AuditLogEntry[] | null> {
  const res = await apiFetch('/audit-logs');
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map((l) => ({
    id: String(l.id),
    timestamp: String(l.createdAt ?? '').replace('T', ' ').slice(0, 19),
    actor: String(l.actorName ?? ''),
    role: String(l.roleCode ?? ''),
    action: (l.actionType as AuditAction) ?? 'READ',
    entityName: String(l.entityName ?? ''),
    entityId: String(l.entityId ?? ''),
    summary: String(l.summary ?? ''),
    result: l.result === 'DENIED' ? 'DENIED' : 'SUCCESS',
  }));
}

export async function fetchAdminUsersApi(): Promise<StaffUser[] | null> {
  const res = await apiFetch('/admin/users');
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map((u) => ({
    id: String(u.id),
    username: String(u.username),
    password: '',
    fullName: String(u.fullName),
    email: String(u.email ?? ''),
    role: u.roleCode as UserRole,
    department: String(u.department ?? ''),
    active: Boolean(u.active),
    locked: Boolean(u.locked),
    failedLoginAttempts: Number(u.failedLoginAttempts ?? 0),
  }));
}

export async function fetchAdminRolesApi(): Promise<Record<string, { id: number; permissions: PermissionCode[] }> | null> {
  const res = await apiFetch('/admin/roles');
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<{ id: number; roleCode: string; permissions: PermissionCode[] }>;
  const map: Record<string, { id: number; permissions: PermissionCode[] }> = {};
  for (const r of rows) {
    map[r.roleCode] = { id: r.id, permissions: r.permissions };
  }
  return map;
}

// --- APPOINTMENTS ---
export async function createAppointmentApi(payload: {
  patientId: string;
  doctorId: string;
  departmentId: number;
  appointmentDate: string;
  timeSlot: string;
  reason: string;
}): Promise<{ id?: string; error?: string }> {
  const res = await apiFetch('/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      patientId: Number(payload.patientId),
      doctorId: Number(payload.doctorId),
      departmentId: payload.departmentId,
      appointmentDate: payload.appointmentDate,
      timeSlot: payload.timeSlot,
      reason: payload.reason,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.message || 'Không thể đặt lịch hẹn.' };
  return { id: String(body.id) };
}

export async function updateAppointmentStatusApi(
  appointmentId: string,
  status: AppointmentStatus,
  cancelReason?: string
): Promise<boolean> {
  const res = await apiFetch(`/appointments/${appointmentId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, cancelReason }),
  });
  return res.ok;
}

// --- EMR / CLINICAL EXAM / PRESCRIPTION ---
export async function startExamApi(encounterId: string): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/start`, { method: 'POST' });
  return res.ok;
}

export async function updateVitalsApi(
  encounterId: string,
  vitals: { bp: string; temp: string; hr: string }
): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/vitals`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(vitals),
  });
  return res.ok;
}

export async function addDiagnosisApi(
  encounterId: string,
  diagnosis: { icd10: string; name: string; type: 'PRIMARY' | 'SECONDARY' }
): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/diagnoses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      icd10Code: diagnosis.icd10,
      diseaseName: diagnosis.name,
      diagnosisType: diagnosis.type,
    }),
  });
  return res.ok;
}

export async function removeDiagnosisApi(encounterId: string, icd10: string): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/diagnoses/${encodeURIComponent(icd10)}`, {
    method: 'DELETE',
  });
  return res.ok;
}

export async function addPrescriptionItemApi(
  encounterId: string,
  payload: { medicineId: number; quantity: number; usageInstruction: string; confirmDuplicate?: boolean }
): Promise<{ id?: string; error?: string }> {
  const res = await apiFetch(`/encounters/${encounterId}/prescriptions/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      medicineId: payload.medicineId,
      quantity: payload.quantity,
      dosage: 'Theo chỉ định',
      usageInstruction: payload.usageInstruction,
      confirmDuplicate: Boolean(payload.confirmDuplicate),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.message || 'Không thể kê thuốc.' };
  return { id: String(body.id) };
}

export async function removePrescriptionItemApi(encounterId: string, itemId: string): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/prescriptions/items/${itemId}`, {
    method: 'DELETE',
  });
  return res.ok;
}

export async function lockEncounterApi(encounterId: string): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/lock`, { method: 'POST' });
  return res.ok;
}

export async function addAddendumApi(encounterId: string, note: string): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/addendums`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note }),
  });
  return res.ok;
}

export async function unlockEncounterApi(encounterId: string, reason: string): Promise<boolean> {
  const res = await apiFetch(`/encounters/${encounterId}/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return res.ok;
}

// --- ADMIN USERS & RBAC ---
export async function createAdminUserApi(payload: {
  username: string;
  password: string;
  fullName: string;
  email: string;
  roleCode: UserRole;
}): Promise<{ id?: string; error?: string }> {
  const res = await apiFetch('/admin/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, phone: '', departmentId: 6 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.message || 'Không thể tạo tài khoản.' };
  return { id: String(body.id) };
}

export async function toggleAdminUserActiveApi(userId: string, active: boolean): Promise<boolean> {
  const res = await apiFetch(`/admin/users/${userId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active }),
  });
  return res.ok;
}

export async function unlockAdminUserApi(userId: string): Promise<boolean> {
  const res = await apiFetch(`/admin/users/${userId}/unlock`, { method: 'POST' });
  return res.ok;
}

export async function updateRolePermissionsApi(
  roleId: number,
  permissionCodes: PermissionCode[]
): Promise<boolean> {
  const res = await apiFetch(`/admin/roles/${roleId}/permissions`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ permissionCodes }),
  });
  return res.ok;
}

// --- DOCTOR SCHEDULES & LEAVE REQUESTS ---
export async function fetchSchedulesApi(): Promise<Array<{
  id: string;
  doctorId: string;
  dayOfWeek: number;
  shiftType: 'MORNING' | 'AFTERNOON' | 'FULL_DAY' | 'OFF';
}> | null> {
  const res = await apiFetch('/schedules');
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    doctorId: String(r.doctorId),
    dayOfWeek: Number(r.dayOfWeek),
    shiftType: r.shiftType as 'MORNING' | 'AFTERNOON' | 'FULL_DAY' | 'OFF',
  }));
}

export async function upsertScheduleApi(payload: {
  doctorId: string;
  dayOfWeek: number;
  shiftType: 'MORNING' | 'AFTERNOON' | 'FULL_DAY' | 'OFF';
  roomId?: string;
}): Promise<boolean> {
  const res = await apiFetch('/schedules', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      doctorId: Number(payload.doctorId),
      dayOfWeek: payload.dayOfWeek,
      shiftType: payload.shiftType,
      roomId: payload.roomId ? Number(payload.roomId) : null,
    }),
  });
  return res.ok;
}

export async function fetchLeavesApi(): Promise<Array<{
  id: string;
  doctorId: string;
  leaveDate: string;
  shiftType: 'MORNING' | 'AFTERNOON' | 'FULL_DAY';
  leaveType: 'ANNUAL' | 'SICK' | 'CONFERENCE' | 'EMERGENCY';
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewNote?: string;
  createdAt: string;
}> | null> {
  const res = await apiFetch('/leaves');
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    doctorId: String(r.doctorId),
    leaveDate: String(r.leaveDate),
    shiftType: r.shiftType as 'MORNING' | 'AFTERNOON' | 'FULL_DAY',
    leaveType: r.leaveType as 'ANNUAL' | 'SICK' | 'CONFERENCE' | 'EMERGENCY',
    reason: String(r.reason ?? ''),
    status: r.status as 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED',
    reviewNote: r.reviewNote ? String(r.reviewNote) : undefined,
    createdAt: String(r.createdAt ?? '').replace('T', ' ').slice(0, 16),
  }));
}

export async function createLeaveApi(payload: {
  doctorId: string;
  leaveDate: string;
  shiftType: 'MORNING' | 'AFTERNOON' | 'FULL_DAY';
  leaveType: 'ANNUAL' | 'SICK' | 'CONFERENCE' | 'EMERGENCY';
  reason: string;
}): Promise<{ id?: string; error?: string }> {
  const res = await apiFetch('/leaves', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      doctorId: Number(payload.doctorId),
      leaveDate: payload.leaveDate,
      shiftType: payload.shiftType,
      leaveType: payload.leaveType,
      reason: payload.reason,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.message || 'Không thể gửi đơn xin nghỉ.' };
  return { id: String(body.id) };
}

export async function decideLeaveApi(
  id: string,
  status: 'APPROVED' | 'REJECTED',
  reviewNote?: string
): Promise<boolean> {
  const res = await apiFetch(`/leaves/${id}/decision`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, reviewNote }),
  });
  return res.ok;
}

export async function cancelLeaveApi(id: string): Promise<boolean> {
  const res = await apiFetch(`/leaves/${id}/cancel`, { method: 'PATCH' });
  return res.ok;
}
