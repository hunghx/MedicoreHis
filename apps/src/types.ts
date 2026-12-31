export type NavPage = 'clinic' | 'scheduling' | 'records' | 'admin';

export type UserRole =
  | 'ADMIN'
  | 'MANAGER'
  | 'DOCTOR'
  | 'RECEPTIONIST'
  | 'NURSE'
  | 'PHARMACIST'
  | 'AI_ASSISTANT';

export type PermissionCode =
  | 'PATIENT_PII_READ'
  | 'PATIENT_PII_CREATE'
  | 'PATIENT_PII_UPDATE'
  | 'APPOINTMENT_READ'
  | 'APPOINTMENT_CREATE'
  | 'APPOINTMENT_UPDATE'
  | 'QUEUE_READ'
  | 'QUEUE_CHECKIN'
  | 'QUEUE_UPDATE_STATUS'
  | 'EMR_PHI_READ'
  | 'EMR_PHI_WRITE'
  | 'EMR_LOCK_SIGNOFF'
  | 'EMR_ADDENDUM_CREATE'
  | 'EMR_UNLOCK'
  | 'PRESCRIPTION_READ'
  | 'PRESCRIPTION_WRITE'
  | 'ADMIN_USER_MANAGE'
  | 'ADMIN_RBAC_MANAGE'
  | 'AUDIT_LOG_READ';

export interface PermissionDef {
  code: PermissionCode;
  module: string;
  label: string;
  isPhi?: boolean;
}

export interface StaffUser {
  id: string;
  username: string;
  password: string; // demo local auth only; backend uses BCrypt
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  active: boolean;
  locked: boolean;
  failedLoginAttempts: number;
  lastLoginAt?: string;
}

export type EncounterStatus = 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED';

export type BhytStatus = 'VALID' | 'EXPIRED' | 'SELF_PAY';

export type RoomStatus = 'ACTIVE' | 'BUSY' | 'OVERLOADED' | 'PAUSED';

export interface Doctor {
  id: string;
  name: string;
  department: string;
  roomId: string;
  roomName: string;
  specialty: string;
}

export interface ClinicRoom {
  id: string;
  code: string;
  name: string;
  department: string;
  doctorId: string;
  status: RoomStatus;
  maxCapacityPerShift: number;
}

export interface Patient {
  id: string;
  patientCode: string;
  fullName: string;
  dob: string;
  gender: 'Nam' | 'Nữ';
  cccd: string;
  phone: string;
  address: string;
  emergencyContact: string;
  bhytNumber: string | null;
  bhytValidTo: string | null;
  bhytStatus: BhytStatus;
  allergies: string[];
}

export interface Addendum {
  id: string;
  createdAt: string;
  author: string;
  note: string;
}

export interface PrescriptionItem {
  id: string;
  medicineName: string;
  activeIngredient: string;
  quantity: string;
  usage: string;
}

export interface Encounter {
  id: string;
  encounterCode: string;
  queueNumber: number;
  patientId: string;
  doctorId: string;
  roomId: string;
  checkInTime: string;
  visitDate: string;
  reason: string;
  status: EncounterStatus;
  cancelReason?: string;
  isLocked: boolean;
  lockedAt?: string;
  lockedBy?: string;
  unlockReason?: string;
  vitalSigns?: {
    bp: string;
    temp: string;
    hr: string;
    respRate?: string;
    weight?: string;
  };
  clinicalNote?: {
    symptoms: string;
    examFindings: string;
    advice: string;
  };
  diagnoses: {
    icd10: string;
    name: string;
    type: 'PRIMARY' | 'SECONDARY';
  }[];
  prescriptions: PrescriptionItem[];
  addendums: Addendum[];
}

export interface Appointment {
  id: string;
  patientId: string;
  doctorId: string;
  date: string;
  timeSlot: string;
  reason: string;
  status: AppointmentStatus;
  createdAt: string;
}

export type ShiftType = 'MORNING' | 'AFTERNOON' | 'FULL_DAY' | 'OFF';

export type LeaveType = 'ANNUAL' | 'SICK' | 'CONFERENCE' | 'EMERGENCY';

export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface DoctorSchedule {
  id?: string;
  doctorId: string;
  dayOfWeek: number; // 1=Mon .. 7=Sun
  shiftType: ShiftType;
  roomId?: string;
}

export interface DoctorLeaveRequest {
  id: string;
  doctorId: string;
  leaveDate: string; // YYYY-MM-DD
  shiftType: Exclude<ShiftType, 'OFF'>;
  leaveType: LeaveType;
  reason: string;
  status: LeaveStatus;
  reviewNote?: string;
  createdAt: string;
}

export type AuditAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'READ'
  | 'CREATE'
  | 'UPDATE'
  | 'LOCK'
  | 'ADDENDUM'
  | 'UNLOCK'
  | 'ACCESS_DENIED'
  | 'RBAC_CHANGE'
  | 'AI_ASSISTANT_ACTION';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: AuditAction;
  entityName: string;
  entityId: string;
  summary: string;
  result: 'SUCCESS' | 'DENIED';
}

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    initials: string;
    badgeClass: string;
    canViewPHI: boolean;
    canLock: boolean;
    canUnlock: boolean;
    canEditPII: boolean;
  }
> = {
  ADMIN: {
    label: 'Quản trị viên (Admin)',
    initials: 'AD',
    badgeClass: 'bg-slate-800 text-white',
    canViewPHI: false,
    canLock: false,
    canUnlock: false,
    canEditPII: false,
  },
  MANAGER: {
    label: 'Quản lý phòng khám',
    initials: 'QL',
    badgeClass: 'bg-amber-100 text-amber-800',
    canViewPHI: true,
    canLock: false,
    canUnlock: true,
    canEditPII: true,
  },
  DOCTOR: {
    label: 'Bác sĩ khám chính',
    initials: 'BS',
    badgeClass: 'bg-blue-100 text-blue-800',
    canViewPHI: true,
    canLock: true,
    canUnlock: false,
    canEditPII: false,
  },
  RECEPTIONIST: {
    label: 'Lễ tân / Điều phối viên',
    initials: 'LT',
    badgeClass: 'bg-teal-100 text-teal-800',
    canViewPHI: false,
    canLock: false,
    canUnlock: false,
    canEditPII: true,
  },
  NURSE: {
    label: 'Điều dưỡng',
    initials: 'ĐD',
    badgeClass: 'bg-cyan-100 text-cyan-800',
    canViewPHI: true,
    canLock: false,
    canUnlock: false,
    canEditPII: false,
  },
  PHARMACIST: {
    label: 'Dược sĩ / Thủ kho',
    initials: 'DS',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    canViewPHI: false,
    canLock: false,
    canUnlock: false,
    canEditPII: false,
  },
  AI_ASSISTANT: {
    label: 'Trợ lý hành chính (AI)',
    initials: 'AI',
    badgeClass: 'bg-violet-100 text-violet-800',
    canViewPHI: false,
    canLock: false,
    canUnlock: false,
    canEditPII: false,
  },
};
