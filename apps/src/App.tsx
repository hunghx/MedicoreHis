import { useEffect, useState } from 'react';
import {
  clearSession,
  loadSession,
  loginWithBackend,
  logoutWithBackend,
  refreshTokensWithBackend,
  saveSession,
} from './api/authSession';
import {
  addAddendumApi,
  addDiagnosisApi,
  cancelLeaveApi,
  checkInEncounterApi,
  createAdminUserApi,
  createAppointmentApi,
  createLeaveApi,
  createPatientApi,
  decideLeaveApi,
  fetchAdminRolesApi,
  fetchAdminUsersApi,
  fetchAppointmentsApi,
  fetchAuditLogsApi,
  fetchDoctorsApi,
  fetchEncountersApi,
  fetchLeavesApi,
  fetchPatientsApi,
  fetchRoomsApi,
  fetchSchedulesApi,
  lockEncounterApi,
  removeDiagnosisApi,
  removePrescriptionItemApi,
  startExamApi,
  toggleAdminUserActiveApi,
  unlockAdminUserApi,
  unlockEncounterApi,
  updateAppointmentStatusApi,
  updateEncounterStatusApi,
  updateRolePermissionsApi,
  updateRoomStatusApi,
  updateVitalsApi,
  upsertScheduleApi,
} from './api/medicoreApi';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { Sidebar } from './components/Sidebar';
import {
  DEFAULT_ROLE_PERMISSIONS,
  INITIAL_USERS,
  isHardInvariantBlocked,
} from './data/authData';
import {
  INITIAL_APPOINTMENTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DOCTORS,
  INITIAL_ENCOUNTERS,
  INITIAL_LEAVES,
  INITIAL_PATIENTS,
  INITIAL_ROOMS,
  INITIAL_SCHEDULES,
  TIME_SLOTS,
  TODAY_DATE,
} from './data/mockData';
import { AdminPage } from './pages/AdminPage';
import { ClinicOperationsPage } from './pages/ClinicOperationsPage';
import { LoginPage } from './pages/LoginPage';
import { PatientRecordsPage } from './pages/PatientRecordsPage';
import { SchedulingPage } from './pages/SchedulingPage';
import {
  ROLE_META,
  type Appointment,
  type AppointmentStatus,
  type AuditLogEntry,
  type ClinicRoom,
  type DoctorLeaveRequest,
  type DoctorSchedule,
  type Encounter,
  type EncounterStatus,
  type LeaveType,
  type NavPage,
  type Patient,
  type PermissionCode,
  type PrescriptionItem,
  type RoomStatus,
  type ShiftType,
  type StaffUser,
  type UserRole,
} from './types';
import { nowTime, nowTimestamp } from './utils/masking';

export default function App() {
  const initialSession = loadSession();
  const [users, setUsers] = useState<StaffUser[]>(INITIAL_USERS);
  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, PermissionCode[]>>(
    () => ({ ...DEFAULT_ROLE_PERMISSIONS })
  );
  const [roleIds, setRoleIds] = useState<Record<string, number>>({});
  const [currentUserId, setCurrentUserId] = useState<string | null>(initialSession?.userId ?? null);

  const [activePage, setActivePage] = useState<NavPage>(initialSession?.activePage ?? 'clinic');
  const [aiOpen, setAiOpen] = useState(false);

  const [patients, setPatients] = useState<Patient[]>(INITIAL_PATIENTS);
  const [doctors, setDoctors] = useState(INITIAL_DOCTORS);
  const [rooms, setRooms] = useState<ClinicRoom[]>(INITIAL_ROOMS);
  const [encounters, setEncounters] = useState<Encounter[]>(INITIAL_ENCOUNTERS);
  const [appointments, setAppointments] = useState<Appointment[]>(INITIAL_APPOINTMENTS);
  const [schedules, setSchedules] = useState<DoctorSchedule[]>(INITIAL_SCHEDULES);
  const [leaves, setLeaves] = useState<DoctorLeaveRequest[]>(INITIAL_LEAVES);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(INITIAL_PATIENTS[0].id);

  // Sync only auth session tokens in localStorage (business data comes from API)
  useEffect(() => {
    if (!currentUserId) return;
    const prev = loadSession();
    saveSession({
      userId: currentUserId,
      activePage,
      accessToken: prev?.accessToken,
      refreshToken: prev?.refreshToken,
    });
  }, [currentUserId, activePage]);

  // Hydrate ONLY endpoints the logged-in user's role is permitted to access (no spurious 403s)
  const hydrateFromApi = async (perms: PermissionCode[]) => {
    const session = loadSession();
    if (!session?.accessToken) return;
    try {
      const canPatients =
        perms.includes('PATIENT_PII_READ') ||
        perms.includes('EMR_PHI_READ') ||
        perms.includes('PRESCRIPTION_READ');
      const canRooms = perms.includes('QUEUE_READ') || perms.includes('APPOINTMENT_READ');
      const canEncounters =
        perms.includes('QUEUE_READ') ||
        perms.includes('EMR_PHI_READ') ||
        perms.includes('PRESCRIPTION_READ');
      const canAppointments = perms.includes('APPOINTMENT_READ');
      const canAdminUsers = perms.includes('ADMIN_USER_MANAGE');
      const canAdminRoles = perms.includes('ADMIN_RBAC_MANAGE');
      const canAudit = perms.includes('AUDIT_LOG_READ');

      const [apiDocs, apiPats, apiRooms, apiEncs, apiApts, apiScheds, apiLeaves, apiUsers, apiRoles, apiLogs] =
        await Promise.all([
          fetchDoctorsApi().catch(() => null),
          canPatients ? fetchPatientsApi().catch(() => null) : Promise.resolve(null),
          canRooms ? fetchRoomsApi().catch(() => null) : Promise.resolve(null),
          canEncounters ? fetchEncountersApi().catch(() => null) : Promise.resolve(null),
          canAppointments ? fetchAppointmentsApi(TODAY_DATE).catch(() => null) : Promise.resolve(null),
          canAppointments ? fetchSchedulesApi().catch(() => null) : Promise.resolve(null),
          canAppointments ? fetchLeavesApi().catch(() => null) : Promise.resolve(null),
          canAdminUsers ? fetchAdminUsersApi().catch(() => null) : Promise.resolve(null),
          canAdminRoles ? fetchAdminRolesApi().catch(() => null) : Promise.resolve(null),
          canAudit ? fetchAuditLogsApi().catch(() => null) : Promise.resolve(null),
        ]);
      if (apiDocs && apiDocs.length > 0) setDoctors(apiDocs);
      if (apiPats && apiPats.length > 0) {
        setPatients(apiPats);
        setSelectedPatientId((prev) => (apiPats.some((p) => p.id === prev) ? prev : apiPats[0].id));
      }
      if (apiRooms && apiRooms.length > 0) setRooms(apiRooms);
      if (apiEncs) setEncounters(apiEncs);
      if (apiApts) setAppointments(apiApts);
      if (apiScheds && apiScheds.length > 0) setSchedules(apiScheds);
      if (apiLeaves) setLeaves(apiLeaves);
      if (apiUsers && apiUsers.length > 0) setUsers(apiUsers);
      if (apiRoles) {
        const ids: Record<string, number> = {};
        setRolePermissions((prev) => {
          const next = { ...prev };
          for (const [code, val] of Object.entries(apiRoles)) {
            next[code as UserRole] = val.permissions;
            ids[code] = val.id;
          }
          return next;
        });
        setRoleIds(ids);
      }
      if (apiLogs) setAuditLogs(apiLogs);
    } catch {
      // Backend unreachable; keep current in-memory view
    }
  };

  useEffect(() => {
    void (async () => {
      await refreshTokensWithBackend();
      const s = loadSession();
      const u = users.find((x) => x.id === s?.userId);
      const perms = u ? rolePermissions[u.role] ?? [] : [];
      await hydrateFromApi(perms);
    })();
  }, []);

  const currentUser = users.find((u) => u.id === currentUserId) ?? null;

  const appendLog = (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
    setAuditLogs((prev) => [
      { ...entry, id: `log-${Date.now()}-${prev.length}`, timestamp: nowTimestamp() },
      ...prev,
    ]);
  };

  // --- AUTH FLOW ---
  const handleLogin = (username: string, password: string): { error?: string } => {
    const user = users.find((u) => u.username === username);
    if (!user) {
      appendLog({
        actor: username || 'UNKNOWN',
        role: 'UNKNOWN',
        action: 'LOGIN',
        entityName: 'Auth',
        entityId: username || 'EMPTY',
        summary: 'Đăng nhập thất bại: không tồn tại tài khoản',
        result: 'DENIED',
      });
      return { error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
    }
    if (!user.active) {
      appendLog({
        actor: user.fullName,
        role: ROLE_META[user.role].label,
        action: 'LOGIN',
        entityName: 'User',
        entityId: user.username,
        summary: 'Từ chối đăng nhập: tài khoản đã bị vô hiệu hóa',
        result: 'DENIED',
      });
      return { error: 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ Admin.' };
    }
    if (user.locked) {
      appendLog({
        actor: user.fullName,
        role: ROLE_META[user.role].label,
        action: 'LOGIN',
        entityName: 'User',
        entityId: user.username,
        summary: 'Từ chối đăng nhập: tài khoản đang bị khóa (5 lần sai)',
        result: 'DENIED',
      });
      return { error: 'Tài khoản bị khóa do nhập sai mật khẩu quá 5 lần. Liên hệ Admin để mở khóa.' };
    }
    if (user.password !== password) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id ? { ...u, failedLoginAttempts: nextAttempts, locked: shouldLock } : u
        )
      );
      appendLog({
        actor: user.fullName,
        role: ROLE_META[user.role].label,
        action: 'LOGIN',
        entityName: 'User',
        entityId: user.username,
        summary: `Sai mật khẩu lần ${nextAttempts}${shouldLock ? ' (đã khóa tài khoản)' : ''}`,
        result: 'DENIED',
      });
      return {
        error: shouldLock
          ? 'Nhập sai quá 5 lần — tài khoản đã bị khóa!'
          : `Sai mật khẩu (lần ${nextAttempts}/5).`,
      };
    }

    setUsers((prev) =>
      prev.map((u) =>
        u.id === user.id ? { ...u, failedLoginAttempts: 0, lastLoginAt: nowTimestamp() } : u
      )
    );
    const nextPage: NavPage =
      user.role === 'ADMIN'
        ? 'admin'
        : user.role === 'DOCTOR' || user.role === 'PHARMACIST'
        ? 'records'
        : 'clinic';
    setCurrentUserId(user.id);
    setActivePage(nextPage);
    saveSession({ userId: user.id, activePage: nextPage });
    void loginWithBackend(username, password).then(async (tokens) => {
      if (tokens) {
        saveSession({
          userId: user.id,
          activePage: nextPage,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        });
        await hydrateFromApi(rolePermissions[user.role] ?? []);
      }
    });
    appendLog({
      actor: user.fullName,
      role: ROLE_META[user.role].label,
      action: 'LOGIN',
      entityName: 'User',
      entityId: user.username,
      summary: 'Đăng nhập thành công vào hệ thống',
      result: 'SUCCESS',
    });
    return {};
  };

  const handleLogout = () => {
    const existing = loadSession();
    void logoutWithBackend(existing?.refreshToken, existing?.accessToken);
    clearSession();
    if (currentUser) {
      appendLog({
        actor: currentUser.fullName,
        role: ROLE_META[currentUser.role].label,
        action: 'LOGOUT',
        entityName: 'User',
        entityId: currentUser.username,
        summary: 'Đăng xuất khỏi hệ thống',
        result: 'SUCCESS',
      });
    }
    setCurrentUserId(null);
    setAiOpen(false);
  };

  if (!currentUser) {
    return <LoginPage users={users} onLogin={handleLogin} />;
  }

  const role = currentUser.role;
  const meta = ROLE_META[role];
  const permissions = rolePermissions[role] ?? [];

  // --- ADMIN ACTIONS ---
  const handleCreateUser = (payload: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    role: UserRole;
    department: string;
  }): { error?: string } => {
    if (users.some((u) => u.username === payload.username)) {
      return { error: `Username "${payload.username}" đã tồn tại.` };
    }
    const newUser: StaffUser = {
      id: `u-${Date.now()}`,
      ...payload,
      active: true,
      locked: false,
      failedLoginAttempts: 0,
    };
    setUsers((prev) => [...prev, newUser]);
    if (loadSession()?.accessToken) {
      void createAdminUserApi({
        username: payload.username,
        password: payload.password,
        fullName: payload.fullName,
        email: payload.email,
        roleCode: payload.role,
      }).then((res) => {
        if (res.id) {
          setUsers((prev) => prev.map((u) => (u.id === newUser.id ? { ...u, id: res.id! } : u)));
        }
      });
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'User',
      entityId: newUser.username,
      summary: `Tạo tài khoản nhân viên mới (${ROLE_META[newUser.role].label})`,
      result: 'SUCCESS',
    });
    return {};
  };

  const handleToggleUserActive = (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || target.id === currentUser.id) return;
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, active: !u.active } : u))
    );
    if (loadSession()?.accessToken) {
      void toggleAdminUserActiveApi(userId, !target.active);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'User',
      entityId: target.username,
      summary: `${target.active ? 'Vô hiệu hóa' : 'Kích hoạt'} tài khoản`,
      result: 'SUCCESS',
    });
  };

  const handleUnlockUser = (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, locked: false, failedLoginAttempts: 0 } : u
      )
    );
    if (loadSession()?.accessToken) {
      void unlockAdminUserApi(userId);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UNLOCK',
      entityName: 'User',
      entityId: target.username,
      summary: 'Admin mở khóa tài khoản bị lock do đăng nhập sai 5 lần',
      result: 'SUCCESS',
    });
  };

  const handleChangeUserRole = (userId: string, nextRole: UserRole) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u))
    );
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'RBAC_CHANGE',
      entityName: 'UserRole',
      entityId: target.username,
      summary: `Đổi vai trò từ ${target.role} → ${nextRole}`,
      result: 'SUCCESS',
    });
  };

  const handleTogglePermission = (targetRole: UserRole, perm: PermissionCode) => {
    if (isHardInvariantBlocked(targetRole, perm)) return;
    const current = rolePermissions[targetRole] ?? [];
    const has = current.includes(perm);
    const updated = has ? current.filter((p) => p !== perm) : [...current, perm];
    setRolePermissions((prev) => ({ ...prev, [targetRole]: updated }));
    if (loadSession()?.accessToken && roleIds[targetRole]) {
      void updateRolePermissionsApi(roleIds[targetRole], updated);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'RBAC_CHANGE',
      entityName: 'RolePermission',
      entityId: `${targetRole}:${perm}`,
      summary: `${has ? 'Thu hồi' : 'Cấp'} quyền ${perm} cho vai trò ${targetRole}`,
      result: 'SUCCESS',
    });
  };

  const handleResetRbacDefault = () => {
    setRolePermissions({ ...DEFAULT_ROLE_PERMISSIONS });
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'RBAC_CHANGE',
      entityName: 'RolePermission',
      entityId: 'ALL',
      summary: 'Khôi phục ma trận phân quyền về mặc định SRS-03',
      result: 'SUCCESS',
    });
  };

  // --- CLINIC / SCHEDULING / EMR ACTIONS ---
  const handleCreatePatient = (
    payload: Omit<Patient, 'id' | 'patientCode'>
  ): { error?: string; id?: string } => {
    const dupCccd = patients.find((p) => p.cccd === payload.cccd);
    if (dupCccd) {
      return {
        error: `Phát hiện trùng CCCD với hồ sơ hiện có: ${dupCccd.fullName} (${dupCccd.patientCode}). Vui lòng dùng lại hồ sơ cũ.`,
      };
    }
    if (payload.bhytNumber) {
      const dupBhyt = patients.find((p) => p.bhytNumber === payload.bhytNumber);
      if (dupBhyt) {
        return {
          error: `Phát hiện trùng số thẻ BHYT với hồ sơ hiện có: ${dupBhyt.fullName} (${dupBhyt.patientCode}).`,
        };
      }
    }
    const nextNum = String(patients.length + 19).padStart(4, '0');
    const newPatient: Patient = {
      ...payload,
      id: `pat-${Date.now()}`,
      patientCode: `BN-20261222-${nextNum}`,
    };
    setPatients((prev) => [newPatient, ...prev]);
    if (loadSession()?.accessToken) {
      void createPatientApi(payload).then((res) => {
        if (res.data) {
          setPatients((prev) => prev.map((p) => (p.id === newPatient.id ? res.data! : p)));
        }
      });
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'Patient',
      entityId: newPatient.patientCode,
      summary: `Tạo hồ sơ bệnh nhân mới: ${newPatient.fullName}`,
      result: 'SUCCESS',
    });
    return { id: newPatient.id };
  };

  const handleCheckInWalkIn = (payload: {
    patientId?: string;
    newPatient?: Omit<Patient, 'id' | 'patientCode'>;
    doctorId: string;
    reason: string;
  }): { error?: string } => {
    // Validate doctor BEFORE creating a new patient to prevent orphan duplicate records
    const doc = doctors.find((d) => d.id === payload.doctorId);
    if (!doc) return { error: 'Không tìm thấy bác sĩ được chọn. Vui lòng chọn lại.' };

    let targetPatientId = payload.patientId;
    if (!targetPatientId && payload.newPatient) {
      const created = handleCreatePatient(payload.newPatient);
      if (created.error) return { error: created.error };
      targetPatientId = created.id;
    }
    if (!targetPatientId) return { error: 'Thiếu thông tin bệnh nhân.' };

    const maxQueue = encounters.reduce((m, e) => Math.max(m, e.queueNumber), 0);
    const nextQ = maxQueue + 1;
    const newEnc: Encounter = {
      id: `enc-${Date.now()}`,
      encounterCode: `ENC-20261222-${String(nextQ).padStart(3, '0')}`,
      queueNumber: nextQ,
      patientId: targetPatientId,
      doctorId: doc.id,
      roomId: doc.roomId,
      checkInTime: nowTime(),
      visitDate: TODAY_DATE,
      reason: payload.reason,
      status: 'WAITING',
      isLocked: false,
      diagnoses: [],
      prescriptions: [],
      addendums: [],
    };
    setEncounters((prev) => [...prev, newEnc]);
    if (loadSession()?.accessToken) {
      void checkInEncounterApi({
        patientId: targetPatientId,
        doctorId: doc.id,
        reason: payload.reason,
      }).then((res) => {
        if (res.data) {
          setEncounters((prev) => prev.map((e) => (e.id === newEnc.id ? res.data! : e)));
        }
      });
    }
    const pat = patients.find((p) => p.id === targetPatientId);
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'Encounter',
      entityId: newEnc.encounterCode,
      summary: `Check-in Walk-in BN ${pat?.fullName ?? 'mới'} vào ${doc.roomName} (#${String(nextQ).padStart(3, '0')})`,
      result: 'SUCCESS',
    });
    return {};
  };

  const handleUpdateEncounterStatus = (encounterId: string, status: EncounterStatus) => {
    const target = encounters.find((e) => e.id === encounterId);
    if (!target) return;
    if (status === 'CANCELLED' && target.status !== 'WAITING') return;

    if (loadSession()?.accessToken) {
      void updateEncounterStatusApi(encounterId, status);
    }
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? {
              ...e,
              status,
              isLocked: status === 'COMPLETED' ? true : e.isLocked,
              lockedAt: status === 'COMPLETED' ? nowTimestamp() : e.lockedAt,
              lockedBy: status === 'COMPLETED' ? currentUser.fullName : e.lockedBy,
            }
          : e
      )
    );
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: status === 'COMPLETED' ? 'LOCK' : 'UPDATE',
      entityName: 'Encounter',
      entityId: target.encounterCode,
      summary: `Cập nhật trạng thái lượt khám từ ${target.status} → ${status}`,
      result: 'SUCCESS',
    });
  };

  const handleUpdateRoomStatus = (roomId: string, status: RoomStatus) => {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, status } : r)));
    if (loadSession()?.accessToken) {
      void updateRoomStatusApi(roomId, status);
    }
  };

  const handleUpsertSchedule = (doctorId: string, dayOfWeek: number, shiftType: ShiftType) => {
    if (role !== 'MANAGER') return;
    setSchedules((prev) => {
      const exists = prev.some((s) => s.doctorId === doctorId && s.dayOfWeek === dayOfWeek);
      if (exists) {
        return prev.map((s) =>
          s.doctorId === doctorId && s.dayOfWeek === dayOfWeek ? { ...s, shiftType } : s
        );
      }
      return [...prev, { doctorId, dayOfWeek, shiftType }];
    });
    if (loadSession()?.accessToken) {
      const doc = doctors.find((d) => d.id === doctorId);
      void upsertScheduleApi({ doctorId, dayOfWeek, shiftType, roomId: doc?.roomId });
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'DoctorSchedule',
      entityId: `${doctorId}-D${dayOfWeek}`,
      summary: `Cập nhật ca trực bác sĩ → ${shiftType}`,
      result: 'SUCCESS',
    });
  };

  const handleCreateLeave = (payload: {
    doctorId: string;
    leaveDate: string;
    shiftType: Exclude<ShiftType, 'OFF'>;
    leaveType: LeaveType;
    reason: string;
  }): { error?: string } => {
    if (role !== 'DOCTOR' && role !== 'MANAGER') {
      return { error: 'Bạn không có quyền gửi đơn xin nghỉ.' };
    }
    const newLeave: DoctorLeaveRequest = {
      id: `lv-${Date.now()}`,
      ...payload,
      status: 'PENDING',
      createdAt: nowTimestamp(),
    };
    setLeaves((prev) => [newLeave, ...prev]);
    if (loadSession()?.accessToken) {
      void createLeaveApi(payload).then((res) => {
        if (res.id) {
          setLeaves((prev) => prev.map((l) => (l.id === newLeave.id ? { ...l, id: res.id! } : l)));
        }
      });
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'DoctorLeave',
      entityId: newLeave.id,
      summary: `Gửi đơn xin nghỉ ngày ${payload.leaveDate} (${payload.shiftType})`,
      result: 'SUCCESS',
    });
    return {};
  };

  const handleDecideLeave = (
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reviewNote?: string
  ) => {
    if (role !== 'MANAGER') return;
    setLeaves((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status, reviewNote } : l))
    );
    if (loadSession()?.accessToken) {
      void decideLeaveApi(id, status, reviewNote);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'DoctorLeave',
      entityId: id,
      summary: `${status === 'APPROVED' ? 'Duyệt' : 'Từ chối'} đơn xin nghỉ bác sĩ`,
      result: 'SUCCESS',
    });
  };

  const handleCancelLeave = (id: string) => {
    setLeaves((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status: 'CANCELLED' } : l))
    );
    if (loadSession()?.accessToken) {
      void cancelLeaveApi(id);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'DoctorLeave',
      entityId: id,
      summary: 'Hủy đơn xin nghỉ bác sĩ',
      result: 'SUCCESS',
    });
  };

  const handleCreateAppointment = (payload: {
    patientId: string;
    doctorId: string;
    date: string;
    timeSlot: string;
    reason: string;
  }): { error?: string; suggestedSlot?: string } => {
    if (!permissions.includes('APPOINTMENT_CREATE')) {
      appendLog({
        actor: currentUser.fullName,
        role: meta.label,
        action: 'ACCESS_DENIED',
        entityName: 'Appointment',
        entityId: 'CREATE',
        summary: 'Từ chối tạo lịch hẹn: không có quyền APPOINTMENT_CREATE',
        result: 'DENIED',
      });
      return { error: 'Bạn không có quyền đặt lịch hẹn mới.' };
    }
    const conflict = appointments.find(
      (a) =>
        a.doctorId === payload.doctorId &&
        a.date === payload.date &&
        a.timeSlot === payload.timeSlot &&
        a.status !== 'CANCELLED'
    );
    if (conflict) {
      const suggested = TIME_SLOTS.find(
        (slot) =>
          !appointments.some(
            (a) =>
              a.doctorId === payload.doctorId &&
              a.date === payload.date &&
              a.timeSlot === slot &&
              a.status !== 'CANCELLED'
          )
      );
      return {
        error: `Không thể đặt lịch trùng khung giờ ${payload.timeSlot} (chặn double-booking).`,
        suggestedSlot: suggested,
      };
    }
    const newApt: Appointment = {
      id: `apt-${Date.now()}`,
      ...payload,
      status: 'CONFIRMED',
      createdAt: nowTimestamp(),
    };
    setAppointments((prev) => [...prev, newApt]);
    if (loadSession()?.accessToken) {
      void createAppointmentApi({
        patientId: payload.patientId,
        doctorId: payload.doctorId,
        departmentId: 1,
        appointmentDate: payload.date,
        timeSlot: payload.timeSlot,
        reason: payload.reason,
      }).then((res) => {
        if (res.id) {
          setAppointments((prev) => prev.map((a) => (a.id === newApt.id ? { ...a, id: res.id! } : a)));
        }
      });
    }
    const pat = patients.find((p) => p.id === payload.patientId);
    const doc = doctors.find((d) => d.id === payload.doctorId);
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'Appointment',
      entityId: newApt.id,
      summary: `Đặt lịch CONFIRMED cho ${pat?.fullName} với ${doc?.name} lúc ${payload.timeSlot}`,
      result: 'SUCCESS',
    });
    return {};
  };

  const handleUpdateAppointmentStatus = (appointmentId: string, status: AppointmentStatus) => {
    if (!permissions.includes('APPOINTMENT_UPDATE')) {
      appendLog({
        actor: currentUser.fullName,
        role: meta.label,
        action: 'ACCESS_DENIED',
        entityName: 'Appointment',
        entityId: appointmentId,
        summary: 'Từ chối cập nhật lịch hẹn: không có quyền APPOINTMENT_UPDATE',
        result: 'DENIED',
      });
      return;
    }
    setAppointments((prev) =>
      prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
    );
    if (loadSession()?.accessToken) {
      void updateAppointmentStatusApi(appointmentId, status);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'Appointment',
      entityId: appointmentId,
      summary: `Cập nhật trạng thái lịch hẹn → ${status}`,
      result: 'SUCCESS',
    });
  };

  const handleCheckInAppointment = (appointmentId: string) => {
    if (!permissions.includes('QUEUE_CHECKIN')) {
      appendLog({
        actor: currentUser.fullName,
        role: meta.label,
        action: 'ACCESS_DENIED',
        entityName: 'Appointment',
        entityId: appointmentId,
        summary: 'Từ chối check-in lịch hẹn: không có quyền QUEUE_CHECKIN',
        result: 'DENIED',
      });
      return;
    }
    const apt = appointments.find((a) => a.id === appointmentId);
    if (!apt) return;
    // Atomic flow: only mark CHECKED_IN when encounter check-in succeeds
    const res = handleCheckInWalkIn({
      patientId: apt.patientId,
      doctorId: apt.doctorId,
      reason: apt.reason,
    });
    if (res.error) return;
    handleUpdateAppointmentStatus(appointmentId, 'CHECKED_IN');
    setActivePage('clinic');
  };

  const handleStartExam = (encounterId: string) => {
    if (!permissions.includes('EMR_PHI_WRITE')) return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    setEncounters((prev) =>
      prev.map((e) => (e.id === encounterId ? { ...e, status: 'IN_PROGRESS' } : e))
    );
    if (loadSession()?.accessToken) {
      void startExamApi(encounterId);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'Encounter',
      entityId: target.encounterCode,
      summary: 'Bắt đầu khám bệnh',
      result: 'SUCCESS',
    });
  };

  const handleUpdateVitals = (
    encounterId: string,
    vitals: { bp: string; temp: string; hr: string; respRate?: string; weight?: string }
  ) => {
    if (!permissions.includes('EMR_PHI_WRITE')) return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    setEncounters((prev) =>
      prev.map((e) => (e.id === encounterId ? { ...e, vitalSigns: vitals } : e))
    );
    if (loadSession()?.accessToken) {
      void updateVitalsApi(encounterId, vitals);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'VitalSigns',
      entityId: target.encounterCode,
      summary: `Cập nhật sinh hiệu: HA ${vitals.bp}, T° ${vitals.temp}, Mạch ${vitals.hr}`,
      result: 'SUCCESS',
    });
  };

  const handleUpdateClinicalNote = (
    encounterId: string,
    note: { symptoms: string; examFindings: string; advice: string }
  ) => {
    if (!permissions.includes('EMR_PHI_WRITE') || role !== 'DOCTOR') return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? { ...e, status: e.status === 'WAITING' ? 'IN_PROGRESS' : e.status, clinicalNote: note }
          : e
      )
    );
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'ClinicalNote',
      entityId: target.encounterCode,
      summary: 'Cập nhật nội dung khám lâm sàng & hướng xử trí',
      result: 'SUCCESS',
    });
  };

  const handleAddDiagnosis = (
    encounterId: string,
    diagnosis: { icd10: string; name: string; type: 'PRIMARY' | 'SECONDARY' }
  ) => {
    if (!permissions.includes('EMR_PHI_WRITE') || role !== 'DOCTOR') return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    if (target.diagnoses.some((d) => d.icd10 === diagnosis.icd10)) return;
    setEncounters((prev) =>
      prev.map((e) => {
        if (e.id !== encounterId) return e;
        // Only ONE PRIMARY diagnosis allowed per encounter
        const existing =
          diagnosis.type === 'PRIMARY'
            ? e.diagnoses.map((d) => ({ ...d, type: 'SECONDARY' as const }))
            : e.diagnoses;
        return {
          ...e,
          status: e.status === 'WAITING' ? 'IN_PROGRESS' : e.status,
          diagnoses: [...existing, diagnosis],
        };
      })
    );
    if (loadSession()?.accessToken) {
      void addDiagnosisApi(encounterId, diagnosis);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'Diagnosis',
      entityId: target.encounterCode,
      summary: `Thêm chẩn đoán ${diagnosis.icd10} — ${diagnosis.name} (${diagnosis.type === 'PRIMARY' ? 'Chính' : 'Phụ'})`,
      result: 'SUCCESS',
    });
  };

  const handleRemoveDiagnosis = (encounterId: string, icd10: string) => {
    if (!permissions.includes('EMR_PHI_WRITE') || role !== 'DOCTOR') return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? { ...e, diagnoses: e.diagnoses.filter((d) => d.icd10 !== icd10) }
          : e
      )
    );
    if (loadSession()?.accessToken) {
      void removeDiagnosisApi(encounterId, icd10);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'Diagnosis',
      entityId: target.encounterCode,
      summary: `Gỡ mã chẩn đoán ${icd10} khi bệnh án đang mở`,
      result: 'SUCCESS',
    });
  };

  const handleAddPrescription = (encounterId: string, item: Omit<PrescriptionItem, 'id'>) => {
    if (!permissions.includes('PRESCRIPTION_WRITE')) return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    const newItem: PrescriptionItem = { ...item, id: `rx-${Date.now()}` };
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? {
              ...e,
              status: e.status === 'WAITING' ? 'IN_PROGRESS' : e.status,
              prescriptions: [...e.prescriptions, newItem],
            }
          : e
      )
    );
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'CREATE',
      entityName: 'Prescription',
      entityId: target.encounterCode,
      summary: `Kê thuốc: ${item.medicineName} (${item.quantity})`,
      result: 'SUCCESS',
    });
  };

  const handleRemovePrescription = (encounterId: string, rxId: string) => {
    if (!permissions.includes('PRESCRIPTION_WRITE')) return;
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || target.isLocked) return;
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? { ...e, prescriptions: e.prescriptions.filter((r) => r.id !== rxId) }
          : e
      )
    );
    if (loadSession()?.accessToken) {
      void removePrescriptionItemApi(encounterId, rxId);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UPDATE',
      entityName: 'Prescription',
      entityId: target.encounterCode,
      summary: 'Gỡ dòng thuốc khỏi đơn đang mở',
      result: 'SUCCESS',
    });
  };

  const handleLockEncounter = (encounterId: string) => {
    const target = encounters.find((e) => e.id === encounterId);
    if (!target) return;
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? {
              ...e,
              status: 'COMPLETED',
              isLocked: true,
              lockedAt: nowTimestamp(),
              lockedBy: currentUser.fullName,
            }
          : e
      )
    );
    if (loadSession()?.accessToken) {
      void lockEncounterApi(encounterId);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'LOCK',
      entityName: 'Encounter',
      entityId: target.encounterCode,
      summary: 'Sign-off & khóa nội dung gốc bệnh án (không cho phép sửa đè)',
      result: 'SUCCESS',
    });
  };

  const handleAddAddendum = (encounterId: string, note: string) => {
    const target = encounters.find((e) => e.id === encounterId);
    if (!target) return;
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? {
              ...e,
              addendums: [
                ...e.addendums,
                {
                  id: `add-${Date.now()}`,
                  createdAt: nowTimestamp(),
                  author: currentUser.fullName,
                  note,
                },
              ],
            }
          : e
      )
    );
    if (loadSession()?.accessToken) {
      void addAddendumApi(encounterId, note);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'ADDENDUM',
      entityName: 'Encounter',
      entityId: target.encounterCode,
      summary: `Bổ sung Addendum: ${note}`,
      result: 'SUCCESS',
    });
  };

  const handleUnlockEncounter = (encounterId: string, reason: string) => {
    const target = encounters.find((e) => e.id === encounterId);
    if (!target || !permissions.includes('EMR_UNLOCK')) return;
    setEncounters((prev) =>
      prev.map((e) =>
        e.id === encounterId
          ? { ...e, isLocked: false, status: 'IN_PROGRESS', unlockReason: reason }
          : e
      )
    );
    if (loadSession()?.accessToken) {
      void unlockEncounterApi(encounterId, reason);
    }
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: 'UNLOCK',
      entityName: 'Encounter',
      entityId: target.encounterCode,
      summary: `Mở khóa ngoại lệ (Quản lý duyệt). Lý do: ${reason}`,
      result: 'SUCCESS',
    });
  };

  const handleRecordPhiView = (patientId: string) => {
    const pat = patients.find((p) => p.id === patientId);
    if (!pat) return;
    appendLog({
      actor: currentUser.fullName,
      role: meta.label,
      action: permissions.includes('EMR_PHI_READ') ? 'READ' : 'ACCESS_DENIED',
      entityName: 'PatientPHI',
      entityId: pat.patientCode,
      summary: permissions.includes('EMR_PHI_READ')
        ? `Truy cập xem bệnh án/đơn thuốc (PHI) của ${pat.fullName}`
        : `Từ chối truy cập PHI (403) của ${pat.fullName}`,
      result: permissions.includes('EMR_PHI_READ') ? 'SUCCESS' : 'DENIED',
    });
  };

  const myDoctor =
    role === 'DOCTOR' ? doctors.find((d) => d.name === currentUser.fullName) : null;
  const waitingCount = encounters.filter((e) => e.status === 'WAITING').length;
  const pendingAptCount = appointments.filter((a) => {
    if (a.status !== 'PENDING' && a.status !== 'CONFIRMED') return false;
    if (role === 'DOCTOR') return myDoctor ? a.doctorId === myDoctor.id : false;
    return true;
  }).length;

  // Redirect to a permitted page if current page is forbidden for this role
  const isPageAllowed = (page: NavPage): boolean => {
    if (page === 'clinic') return permissions.includes('QUEUE_READ');
    if (page === 'scheduling') return permissions.includes('APPOINTMENT_READ');
    if (page === 'records') {
      return (
        permissions.includes('PATIENT_PII_READ') ||
        permissions.includes('EMR_PHI_READ') ||
        permissions.includes('PRESCRIPTION_READ')
      );
    }
    if (page === 'admin') {
      return (
        permissions.includes('ADMIN_USER_MANAGE') ||
        permissions.includes('ADMIN_RBAC_MANAGE') ||
        permissions.includes('AUDIT_LOG_READ')
      );
    }
    return false;
  };
  const effectivePage: NavPage = isPageAllowed(activePage)
    ? activePage
    : isPageAllowed('clinic')
    ? 'clinic'
    : isPageAllowed('records')
    ? 'records'
    : isPageAllowed('scheduling')
    ? 'scheduling'
    : 'admin';

  const visiblePatientCount =
    role === 'DOCTOR' && myDoctor
      ? new Set([
          ...encounters.filter((e) => e.doctorId === myDoctor.id).map((e) => e.patientId),
          ...appointments
            .filter((a) => a.doctorId === myDoctor.id && a.status !== 'CANCELLED')
            .map((a) => a.patientId),
        ]).size
      : patients.length;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F4F7FA]">
      <Sidebar
        activePage={effectivePage}
        onNavigate={setActivePage}
        currentUser={currentUser}
        permissions={permissions}
        onLogout={handleLogout}
        onOpenAi={() => setAiOpen(true)}
        waitingCount={waitingCount}
        pendingAptCount={pendingAptCount}
        patientCount={visiblePatientCount}
      />

      {effectivePage === 'clinic' && (
        <ClinicOperationsPage
          role={role}
          permissions={permissions}
          patients={patients}
          doctors={doctors}
          rooms={rooms}
          encounters={encounters}
          onUpdateEncounterStatus={handleUpdateEncounterStatus}
          onUpdateRoomStatus={handleUpdateRoomStatus}
          onCheckInWalkIn={handleCheckInWalkIn}
          onOpenPatientRecord={(id) => {
            setSelectedPatientId(id);
            setActivePage('records');
          }}
        />
      )}

      {effectivePage === 'scheduling' && (
        <SchedulingPage
          currentUser={currentUser}
          permissions={permissions}
          patients={patients}
          doctors={doctors}
          appointments={appointments}
          schedules={schedules}
          leaves={leaves}
          onUpsertSchedule={handleUpsertSchedule}
          onCreateLeave={handleCreateLeave}
          onDecideLeave={handleDecideLeave}
          onCancelLeave={handleCancelLeave}
          onCreateAppointment={handleCreateAppointment}
          onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
          onCheckInAppointment={handleCheckInAppointment}
        />
      )}

      {effectivePage === 'records' && (
        <PatientRecordsPage
          currentUser={currentUser}
          role={role}
          permissions={permissions}
          patients={patients}
          doctors={doctors}
          appointments={appointments}
          encounters={encounters}
          auditLogs={auditLogs}
          selectedPatientId={selectedPatientId}
          onSelectPatient={setSelectedPatientId}
          onCreatePatient={handleCreatePatient}
          onStartExam={handleStartExam}
          onUpdateVitals={handleUpdateVitals}
          onUpdateClinicalNote={handleUpdateClinicalNote}
          onAddDiagnosis={handleAddDiagnosis}
          onRemoveDiagnosis={handleRemoveDiagnosis}
          onAddPrescription={handleAddPrescription}
          onRemovePrescription={handleRemovePrescription}
          onLockEncounter={handleLockEncounter}
          onAddAddendum={handleAddAddendum}
          onUnlockEncounter={handleUnlockEncounter}
          onRecordPhiView={handleRecordPhiView}
        />
      )}

      {effectivePage === 'admin' && (
        <AdminPage
          currentUser={currentUser}
          users={users}
          rolePermissions={rolePermissions}
          auditLogs={auditLogs}
          onCreateUser={handleCreateUser}
          onToggleUserActive={handleToggleUserActive}
          onUnlockUser={handleUnlockUser}
          onChangeUserRole={handleChangeUserRole}
          onTogglePermission={handleTogglePermission}
          onResetRbacDefault={handleResetRbacDefault}
        />
      )}

      <AiAssistantDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        role={role}
        appointments={appointments}
        patients={patients}
        doctors={doctors}
        rooms={rooms}
        encounters={encounters}
        onLogAudit={(entry) => setAuditLogs((prev) => [entry, ...prev])}
      />
    </div>
  );
}
