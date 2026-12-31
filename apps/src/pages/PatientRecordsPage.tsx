import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  FilePlus2,
  Lock,
  Pill,
  Play,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { ICD10_CATALOG, MEDICINE_CATALOG } from '../data/medicalCatalog';
import {
  ROLE_META,
  type Appointment,
  type AuditLogEntry,
  type Doctor,
  type Encounter,
  type Patient,
  type PermissionCode,
  type PrescriptionItem,
  type StaffUser,
  type UserRole,
} from '../types';
import { calcAge, formatDateVN, maskBHYT, maskCCCD } from '../utils/masking';

interface PatientRecordsPageProps {
  currentUser: StaffUser;
  role: UserRole;
  permissions: PermissionCode[];
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  encounters: Encounter[];
  auditLogs: AuditLogEntry[];
  selectedPatientId: string;
  onSelectPatient: (id: string) => void;
  onCreatePatient: (payload: Omit<Patient, 'id' | 'patientCode'>) => { error?: string; id?: string };
  onStartExam: (encounterId: string) => void;
  onUpdateVitals: (
    encounterId: string,
    vitals: { bp: string; temp: string; hr: string; respRate?: string; weight?: string }
  ) => void;
  onUpdateClinicalNote: (
    encounterId: string,
    note: { symptoms: string; examFindings: string; advice: string }
  ) => void;
  onAddDiagnosis: (
    encounterId: string,
    diagnosis: { icd10: string; name: string; type: 'PRIMARY' | 'SECONDARY' }
  ) => void;
  onRemoveDiagnosis: (encounterId: string, icd10: string) => void;
  onAddPrescription: (encounterId: string, item: Omit<PrescriptionItem, 'id'>) => void;
  onRemovePrescription: (encounterId: string, rxId: string) => void;
  onLockEncounter: (encounterId: string) => void;
  onAddAddendum: (encounterId: string, note: string) => void;
  onUnlockEncounter: (encounterId: string, reason: string) => void;
  onRecordPhiView: (patientId: string) => void;
}

type DetailTab = 'pii' | 'encounters' | 'phi' | 'audit';

export function PatientRecordsPage({
  currentUser,
  role,
  permissions,
  patients,
  doctors,
  appointments,
  encounters,
  auditLogs,
  selectedPatientId,
  onSelectPatient,
  onCreatePatient,
  onStartExam,
  onUpdateVitals,
  onUpdateClinicalNote,
  onAddDiagnosis,
  onRemoveDiagnosis,
  onAddPrescription,
  onRemovePrescription,
  onLockEncounter,
  onAddAddendum,
  onUnlockEncounter,
  onRecordPhiView,
}: PatientRecordsPageProps) {
  const canCreatePatient = permissions.includes('PATIENT_PII_CREATE');
  const canViewPHI = permissions.includes('EMR_PHI_READ');
  const canWriteVitals = permissions.includes('EMR_PHI_WRITE');
  const canWriteDoctorNote = permissions.includes('EMR_PHI_WRITE') && role === 'DOCTOR';
  const canWriteRx = permissions.includes('PRESCRIPTION_WRITE');
  const canLock = permissions.includes('EMR_LOCK_SIGNOFF');
  const canAddendum = permissions.includes('EMR_ADDENDUM_CREATE');
  const canUnlock = permissions.includes('EMR_UNLOCK');
  const canReadAudit = permissions.includes('AUDIT_LOG_READ');

  const isDoctorScoped = role === 'DOCTOR';
  const myDoctor = useMemo(
    () => (isDoctorScoped ? doctors.find((d) => d.name === currentUser.fullName) ?? null : null),
    [isDoctorScoped, doctors, currentUser.fullName]
  );

  const visiblePatients = useMemo(() => {
    if (!isDoctorScoped || !myDoctor) return patients;
    const assignedIds = new Set<string>();
    encounters.forEach((e) => {
      if (e.doctorId === myDoctor.id) assignedIds.add(e.patientId);
    });
    appointments.forEach((a) => {
      if (a.doctorId === myDoctor.id && a.status !== 'CANCELLED') assignedIds.add(a.patientId);
    });
    return patients.filter((p) => assignedIds.has(p.id));
  }, [isDoctorScoped, myDoctor, patients, encounters, appointments]);

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<DetailTab>(canViewPHI ? 'phi' : 'pii');
  const [selectedEncId, setSelectedEncId] = useState<string>('');
  const [addendumNote, setAddendumNote] = useState('');
  const [unlockModalEncId, setUnlockModalEncId] = useState<string | null>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [newPatOpen, setNewPatOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  // Vitals form
  const [bp, setBp] = useState('');
  const [temp, setTemp] = useState('');
  const [hr, setHr] = useState('');
  const [respRate, setRespRate] = useState('');
  const [weight, setWeight] = useState('');
  const [vitalSaved, setVitalSaved] = useState(false);

  // Clinical note (SOAP)
  const [symptoms, setSymptoms] = useState('');
  const [examFindings, setExamFindings] = useState('');
  const [advice, setAdvice] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  // Diagnosis form (default empty — doctor must explicitly choose)
  const [icdCode, setIcdCode] = useState('');
  const [dxType, setDxType] = useState<'PRIMARY' | 'SECONDARY'>('SECONDARY');
  const [dxError, setDxError] = useState('');

  // Prescription form (default empty — doctor must explicitly choose)
  const [medId, setMedId] = useState('');
  const [rxQty, setRxQty] = useState<string>('');
  const [rxUsage, setRxUsage] = useState('');
  const [rxError, setRxError] = useState('');
  const [rxWarning, setRxWarning] = useState('');

  // New Patient Form
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('1992-05-10');
  const [gender, setGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [cccd, setCccd] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [bhytNumber, setBhytNumber] = useState('');
  const [bhytValidTo, setBhytValidTo] = useState('');
  const [formErr, setFormErr] = useState('');

  const meta = ROLE_META[role];

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return visiblePatients;
    return visiblePatients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.patientCode.toLowerCase().includes(q) ||
        p.cccd.includes(q) ||
        p.phone.includes(q) ||
        (p.bhytNumber && p.bhytNumber.toLowerCase().includes(q))
    );
  }, [visiblePatients, search]);

  const activePatient =
    visiblePatients.find((p) => p.id === selectedPatientId) ?? visiblePatients[0];

  const patientEncounters = useMemo(
    () =>
      activePatient
        ? encounters
            .filter((e) => e.patientId === activePatient.id)
            .sort((a, b) => b.queueNumber - a.queueNumber)
        : [],
    [encounters, activePatient]
  );

  const primaryEncounter =
    patientEncounters.find((e) => e.id === selectedEncId) ?? patientEncounters[0];

  useEffect(() => {
    if (!primaryEncounter) return;
    setBp(primaryEncounter.vitalSigns?.bp ?? '');
    setTemp(primaryEncounter.vitalSigns?.temp ?? '');
    setHr(primaryEncounter.vitalSigns?.hr ?? '');
    setRespRate(primaryEncounter.vitalSigns?.respRate ?? '');
    setWeight(primaryEncounter.vitalSigns?.weight ?? '');
    setSymptoms(primaryEncounter.clinicalNote?.symptoms ?? primaryEncounter.reason);
    setExamFindings(primaryEncounter.clinicalNote?.examFindings ?? '');
    setAdvice(primaryEncounter.clinicalNote?.advice ?? '');
    setDxType(primaryEncounter.diagnoses.some((d) => d.type === 'PRIMARY') ? 'SECONDARY' : 'PRIMARY');
    setVitalSaved(false);
    setNoteSaved(false);
    setRxError('');
    setRxWarning('');
  }, [primaryEncounter?.id]);

  const patientLogs = useMemo(
    () =>
      activePatient
        ? auditLogs.filter(
            (l) =>
              l.entityId === activePatient.patientCode ||
              patientEncounters.some((e) => e.encounterCode === l.entityId)
          )
        : [],
    [auditLogs, activePatient, patientEncounters]
  );

  const selectedMed = MEDICINE_CATALOG.find((m) => m.id === medId) ?? null;

  const handleTabChange = (next: DetailTab) => {
    setTab(next);
    if (next === 'phi' && activePatient) {
      onRecordPhiView(activePatient.id);
    }
  };

  const handleAddRxSubmit = (e: React.FormEvent, confirmDuplicate = false) => {
    e.preventDefault();
    if (!primaryEncounter || !activePatient) return;
    setRxError('');
    setRxWarning('');

    if (!selectedMed) {
      setRxError('Vui lòng chọn thuốc trước khi kê đơn.');
      return;
    }
    const qtyNum = Number(rxQty);
    if (!rxQty.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setRxError('Vui lòng nhập số lượng thuốc lớn hơn 0.');
      return;
    }
    if (qtyNum > selectedMed.stock) {
      setRxError(
        `Không đủ tồn kho: ${selectedMed.name} hiện chỉ còn ${selectedMed.stock} ${selectedMed.unit}.`
      );
      return;
    }
    const allergic = activePatient.allergies.some(
      (a) => a.toLowerCase() === selectedMed.activeIngredient.toLowerCase()
    );
    if (allergic) {
      setRxError(
        `Cảnh báo dị ứng: Bệnh nhân có tiền sử dị ứng với ${selectedMed.activeIngredient}. Không thể kê ${selectedMed.name}.`
      );
      return;
    }
    const dupIngredient = primaryEncounter.prescriptions.some(
      (rx) => rx.activeIngredient.toLowerCase() === selectedMed.activeIngredient.toLowerCase()
    );
    if (dupIngredient && !confirmDuplicate) {
      setRxWarning(
        `Đơn thuốc đã có thuốc cùng hoạt chất "${selectedMed.activeIngredient}". Vui lòng đổi thuốc hoặc xác nhận nếu vẫn muốn thêm.`
      );
      return;
    }

    onAddPrescription(primaryEncounter.id, {
      medicineName: selectedMed.name,
      activeIngredient: selectedMed.activeIngredient,
      quantity: `${qtyNum} ${selectedMed.unit}`,
      usage: rxUsage.trim() || selectedMed.defaultUsage,
    });
    setMedId('');
    setRxQty('');
    setRxUsage('');
    setRxWarning('');
    setRxError('');
  };

  const handleSubmitNewPatient = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const todayIso = new Date().toISOString().slice(0, 10);
    if (fullName.trim().length < 2) {
      setFormErr('Vui lòng nhập họ và tên đầy đủ (tối thiểu 2 ký tự).');
      return;
    }
    if (!dob || dob > todayIso) {
      setFormErr('Ngày sinh không hợp lệ (không được lớn hơn ngày hiện tại).');
      return;
    }
    if (!/^\d{12}$/.test(cccd.trim())) {
      setFormErr('Số CCCD bắt buộc phải gồm đúng 12 chữ số.');
      return;
    }
    if (!/^0\d{8,10}$/.test(phone.trim())) {
      setFormErr('Số điện thoại bắt buộc, bắt đầu bằng 0 và gồm 9–11 chữ số.');
      return;
    }
    const trimmedBhyt = bhytNumber.trim().toUpperCase();
    if (trimmedBhyt) {
      if (!/^[A-Z0-9]{10,15}$/.test(trimmedBhyt)) {
        setFormErr('Số thẻ BHYT không hợp lệ (10–15 ký tự chữ hoặc số).');
        return;
      }
      if (!bhytValidTo) {
        setFormErr('Vui lòng chọn hạn thẻ BHYT.');
        return;
      }
    }
    const bhytStatus = !trimmedBhyt
      ? 'SELF_PAY'
      : bhytValidTo >= todayIso
      ? 'VALID'
      : 'EXPIRED';
    const res = onCreatePatient({
      fullName: fullName.trim(),
      dob,
      gender,
      cccd: cccd.trim(),
      phone: phone.trim(),
      address: address.trim() || 'Chưa cập nhật',
      emergencyContact: 'Chưa cập nhật',
      bhytNumber: trimmedBhyt || null,
      bhytValidTo: trimmedBhyt ? bhytValidTo : null,
      bhytStatus,
      allergies: [],
    });
    if (res.error) {
      setFormErr(res.error);
      return;
    }
    if (res.id) onSelectPatient(res.id);
    setNewPatOpen(false);
    setFullName('');
    setCccd('');
    setPhone('');
    setAddress('');
    setBhytNumber('');
  };

  if (!activePatient) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-sm text-slate-500">
        Hiện chưa có bệnh nhân nào được phân công cho tài khoản này.
      </div>
    );
  }

  const encDoctor = primaryEncounter
    ? doctors.find((d) => d.id === primaryEncounter.doctorId)
    : null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Topbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-7 py-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hồ sơ bệnh nhân & Khám bệnh</h1>
          <p className="text-xs text-slate-500">Bệnh án ngoại trú, chẩn đoán ICD-10 và kê đơn thuốc</p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${meta.badgeClass}`}>
            {meta.label}
          </span>
          {canCreatePatient && (
            <button
              onClick={() => {
                setFormErr('');
                setNewPatOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#115E59] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Hồ sơ bệnh nhân mới
            </button>
          )}
        </div>
      </header>

      {/* Split Layout */}
      <main className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 xl:grid-cols-[310px_1fr]">
        {/* Left: Patient Directory */}
        <aside className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="relative mb-3">
            <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã BN, CCCD, BHYT..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-3 pl-9 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-2 overflow-y-auto">
            {filteredPatients.map((p) => {
              const selected = p.id === activePatient.id;
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    onSelectPatient(p.id);
                    setSelectedEncId('');
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                    selected
                      ? 'border-[#0F766E] bg-teal-50/70 ring-1 ring-[#0F766E]/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-bold text-slate-900">
                      {p.fullName}
                    </span>
                    <StatusBadge
                      label={
                        p.bhytStatus === 'VALID'
                          ? 'BHYT'
                          : p.bhytStatus === 'EXPIRED'
                          ? 'Hết hạn'
                          : 'Tự túc'
                      }
                      tone={
                        p.bhytStatus === 'VALID'
                          ? 'teal'
                          : p.bhytStatus === 'EXPIRED'
                          ? 'danger'
                          : 'neutral'
                      }
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {p.patientCode} · {p.gender}, {calcAge(p.dob)} tuổi
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-slate-600">
                    CCCD: {maskCCCD(p.cccd, role)}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Structured Medical Record */}
        <section className="flex flex-col gap-4">
          {/* Patient Header Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0F766E] text-base font-bold text-white">
                  {activePatient.fullName
                    .split(' ')
                    .slice(-2)
                    .map((w) => w[0])
                    .join('')}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {activePatient.fullName}{' '}
                    <span className="text-sm font-medium text-slate-500">
                      · {activePatient.patientCode}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activePatient.gender} · {formatDateVN(activePatient.dob)} (
                    {calcAge(activePatient.dob)} tuổi) · CCCD: {maskCCCD(activePatient.cccd, role)} ·
                    SĐT: {activePatient.phone}
                  </p>
                </div>
              </div>
              {activePatient.allergies.length > 0 && (
                <StatusBadge
                  label={`DỊ ỨNG: ${activePatient.allergies.join(', ').toUpperCase()}`}
                  tone="danger"
                  size="md"
                />
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-6 border-b border-slate-200">
              {(
                [
                  ['pii', 'Thông tin cá nhân'],
                  ['encounters', `Lịch sử khám (${patientEncounters.length})`],
                  ...(canViewPHI ? [['phi', 'Bệnh án & Đơn thuốc'] as [DetailTab, string]] : []),
                  ...(canReadAudit ? [['audit', `Nhật ký (${patientLogs.length})`] as [DetailTab, string]] : []),
                ] as [DetailTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => handleTabChange(id)}
                  className={`border-b-2 pb-2.5 text-xs font-semibold transition cursor-pointer ${
                    tab === id
                      ? 'border-[#0F766E] text-[#0F766E]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Tab Content */}
          <div className="flex-1 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            {tab === 'pii' && (
              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                {[
                  ['Họ và tên', activePatient.fullName],
                  ['Mã bệnh nhân', activePatient.patientCode],
                  ['Ngày sinh / Tuổi', `${formatDateVN(activePatient.dob)} (${calcAge(activePatient.dob)} tuổi)`],
                  ['Giới tính', activePatient.gender],
                  ['Số CCCD', maskCCCD(activePatient.cccd, role)],
                  ['Số điện thoại', activePatient.phone],
                  ['Số thẻ BHYT', `${maskBHYT(activePatient.bhytNumber, role)}${activePatient.bhytValidTo ? ` (hạn ${formatDateVN(activePatient.bhytValidTo)})` : ''}`],
                  ['Liên hệ khẩn cấp', activePatient.emergencyContact],
                  ['Địa chỉ', activePatient.address],
                  ['Tiền sử dị ứng', activePatient.allergies.length > 0 ? activePatient.allergies.join(', ') : 'Chưa ghi nhận'],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                    <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                    <div className="mt-1 font-medium text-slate-900">{val}</div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'encounters' && (
              <div className="space-y-3">
                {patientEncounters.map((enc) => {
                  const doc = doctors.find((d) => d.id === enc.doctorId);
                  return (
                    <div
                      key={enc.id}
                      onClick={() => {
                        setSelectedEncId(enc.id);
                        if (canViewPHI) setTab('phi');
                      }}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs transition hover:border-teal-400 cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          #{enc.encounterCode} · {formatDateVN(enc.visitDate)} ({enc.checkInTime})
                        </div>
                        <div className="mt-0.5 text-slate-600">
                          {doc?.roomName} · {doc?.name} · Lý do: {enc.reason}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {enc.isLocked && <StatusBadge label="Đã khóa" tone="locked" />}
                        <StatusBadge
                          label={
                            enc.status === 'COMPLETED'
                              ? 'Hoàn tất'
                              : enc.status === 'IN_PROGRESS'
                              ? 'Đang khám'
                              : enc.status === 'CANCELLED'
                              ? 'Đã hủy'
                              : 'Chờ khám'
                          }
                          tone={
                            enc.status === 'COMPLETED'
                              ? 'success'
                              : enc.status === 'IN_PROGRESS'
                              ? 'progress'
                              : enc.status === 'CANCELLED'
                              ? 'danger'
                              : 'waiting'
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'phi' && (
              <>
                {!canViewPHI ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 px-6 py-12 text-center">
                    <ShieldAlert className="mb-3 h-10 w-10 text-rose-600" />
                    <h3 className="text-sm font-bold text-rose-900">Không có quyền xem</h3>
                    <p className="mt-1 max-w-md text-xs text-rose-800/90">
                      Vai trò <b>{meta.label}</b> không được phép xem bệnh án và đơn thuốc.
                    </p>
                  </div>
                ) : !primaryEncounter ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Bệnh nhân chưa có lượt khám lâm sàng nào.
                  </p>
                ) : (
                  <div className="space-y-5">
                    {/* Record Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {patientEncounters.length > 1 ? (
                          <select
                            value={primaryEncounter.id}
                            onChange={(e) => setSelectedEncId(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                          >
                            {patientEncounters.map((enc) => (
                              <option key={enc.id} value={enc.id}>
                                Phiếu khám #{enc.encounterCode} · {formatDateVN(enc.visitDate)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <h3 className="text-[15px] font-bold text-slate-900">
                            Phiếu khám ngoại trú #{primaryEncounter.encounterCode}
                          </h3>
                        )}
                        {primaryEncounter.isLocked ? (
                          <StatusBadge label="Đã khóa" tone="locked" />
                        ) : primaryEncounter.status === 'WAITING' ? (
                          <StatusBadge label="Chờ khám" tone="waiting" />
                        ) : (
                          <StatusBadge label="Đang khám" tone="progress" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {primaryEncounter.status === 'WAITING' && canWriteDoctorNote && (
                          <button
                            onClick={() => onStartExam(primaryEncounter.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" /> Bắt đầu khám
                          </button>
                        )}
                        {primaryEncounter.prescriptions.length > 0 && (
                          <button
                            onClick={() => setPrintOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" /> In đơn thuốc
                          </button>
                        )}
                        {!primaryEncounter.isLocked && canLock && (
                          <button
                            onClick={() => onLockEncounter(primaryEncounter.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                          >
                            <Lock className="h-3.5 w-3.5" /> Khóa bệnh án
                          </button>
                        )}
                        {primaryEncounter.isLocked && canUnlock && (
                          <button
                            onClick={() => {
                              setUnlockModalEncId(primaryEncounter.id);
                              setUnlockReason('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-200 cursor-pointer"
                          >
                            <Unlock className="h-3.5 w-3.5" /> Mở khóa
                          </button>
                        )}
                      </div>
                    </div>

                    {/* I. Thông tin lượt khám */}
                    <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                      <h4 className="mb-3 text-xs font-bold tracking-wide text-slate-800 uppercase">
                        I. Thông tin lượt khám
                      </h4>
                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Ngày & giờ vào</div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {formatDateVN(primaryEncounter.visitDate)} · {primaryEncounter.checkInTime}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Phòng khám</div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {encDoctor?.roomName ?? '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Bác sĩ phụ trách</div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {encDoctor?.name ?? '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Lý do đến khám</div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {primaryEncounter.reason}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* II. Chỉ số sinh hiệu */}
                    <section className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                          II. Chỉ số sinh hiệu
                        </h4>
                        {vitalSaved && (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            ✓ Đã lưu sinh hiệu
                          </span>
                        )}
                      </div>
                      {!primaryEncounter.isLocked && canWriteVitals ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onUpdateVitals(primaryEncounter.id, {
                              bp: bp.trim() || '—',
                              temp: temp.trim() || '—',
                              hr: hr.trim() || '—',
                              respRate: respRate.trim() || '—',
                              weight: weight.trim() || '—',
                            });
                            setVitalSaved(true);
                          }}
                          className="space-y-3"
                        >
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Huyết áp (mmHg)
                              </label>
                              <input
                                value={bp}
                                onChange={(e) => {
                                  setBp(e.target.value);
                                  setVitalSaved(false);
                                }}
                                placeholder="120/80 mmHg"
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Nhiệt độ (°C)
                              </label>
                              <input
                                value={temp}
                                onChange={(e) => {
                                  setTemp(e.target.value);
                                  setVitalSaved(false);
                                }}
                                placeholder="36.8 °C"
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Mạch (lần/phút)
                              </label>
                              <input
                                value={hr}
                                onChange={(e) => {
                                  setHr(e.target.value);
                                  setVitalSaved(false);
                                }}
                                placeholder="78 bpm"
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Nhịp thở
                              </label>
                              <input
                                value={respRate}
                                onChange={(e) => {
                                  setRespRate(e.target.value);
                                  setVitalSaved(false);
                                }}
                                placeholder="18 lần/phút"
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Cân nặng (kg)
                              </label>
                              <input
                                value={weight}
                                onChange={(e) => {
                                  setWeight(e.target.value);
                                  setVitalSaved(false);
                                }}
                                placeholder="60 kg"
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              className="rounded-lg bg-slate-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                            >
                              Lưu sinh hiệu
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                          {[
                            ['Huyết áp', primaryEncounter.vitalSigns?.bp ?? '—'],
                            ['Nhiệt độ', primaryEncounter.vitalSigns?.temp ?? '—'],
                            ['Mạch', primaryEncounter.vitalSigns?.hr ?? '—'],
                            ['Nhịp thở', primaryEncounter.vitalSigns?.respRate ?? '—'],
                            ['Cân nặng', primaryEncounter.vitalSigns?.weight ?? '—'],
                          ].map(([lbl, val]) => (
                            <div key={lbl} className="rounded-lg bg-slate-50 px-3 py-2">
                              <div className="text-[11px] text-slate-500">{lbl}</div>
                              <div className="mt-0.5 font-semibold text-slate-900">{val}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* III. Khám lâm sàng & Hướng xử trí */}
                    <section className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
                          <ClipboardList className="h-4 w-4 text-[#0F766E]" />
                          III. Khám lâm sàng & Hướng xử trí
                        </h4>
                        {noteSaved && (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            ✓ Đã lưu nội dung khám
                          </span>
                        )}
                      </div>
                      {!primaryEncounter.isLocked && canWriteDoctorNote ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onUpdateClinicalNote(primaryEncounter.id, {
                              symptoms: symptoms.trim(),
                              examFindings: examFindings.trim(),
                              advice: advice.trim(),
                            });
                            setNoteSaved(true);
                          }}
                          className="space-y-3 text-xs"
                        >
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                              Triệu chứng / Diễn biến bệnh
                            </label>
                            <textarea
                              rows={2}
                              value={symptoms}
                              onChange={(e) => {
                                setSymptoms(e.target.value);
                                setNoteSaved(false);
                              }}
                              placeholder="Mô tả triệu chứng cơ năng, thời gian khởi phát..."
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                              Kết quả khám thực thể
                            </label>
                            <textarea
                              rows={2}
                              value={examFindings}
                              onChange={(e) => {
                                setExamFindings(e.target.value);
                                setNoteSaved(false);
                              }}
                              placeholder="Ghi nhận khám toàn thân và các cơ quan liên quan..."
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                              Hướng xử trí / Lời dặn bác sĩ
                            </label>
                            <textarea
                              rows={2}
                              value={advice}
                              onChange={(e) => {
                                setAdvice(e.target.value);
                                setNoteSaved(false);
                              }}
                              placeholder="Chế độ sinh hoạt, theo dõi và lịch tái khám..."
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              className="rounded-lg bg-slate-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                            >
                              Lưu nội dung khám
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="space-y-2.5 text-xs">
                          <div className="rounded-lg bg-slate-50 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Triệu chứng / Diễn biến bệnh
                            </div>
                            <p className="mt-0.5 text-slate-800">
                              {primaryEncounter.clinicalNote?.symptoms || 'Chưa ghi nhận.'}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Kết quả khám thực thể
                            </div>
                            <p className="mt-0.5 text-slate-800">
                              {primaryEncounter.clinicalNote?.examFindings || 'Chưa ghi nhận.'}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Hướng xử trí / Lời dặn bác sĩ
                            </div>
                            <p className="mt-0.5 text-slate-800">
                              {primaryEncounter.clinicalNote?.advice || 'Chưa ghi nhận.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </section>

                    {/* IV. Chẩn đoán ICD-10 */}
                    <section className="rounded-xl border border-slate-200 bg-white p-4">
                      <h4 className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
                        <Stethoscope className="h-4 w-4 text-[#0F766E]" />
                        IV. Chẩn đoán (ICD-10)
                      </h4>
                      {primaryEncounter.diagnoses.length > 0 ? (
                        <div className="space-y-1.5">
                          {primaryEncounter.diagnoses.map((d) => (
                            <div
                              key={d.icd10}
                              className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200"
                            >
                              <div>
                                <span className="font-bold text-slate-900">
                                  {d.icd10} — {d.name}
                                </span>{' '}
                                <span
                                  className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    d.type === 'PRIMARY'
                                      ? 'bg-teal-100 text-teal-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {d.type === 'PRIMARY' ? 'Bệnh chính' : 'Bệnh kèm'}
                                </span>
                              </div>
                              {!primaryEncounter.isLocked && canWriteDoctorNote && (
                                <button
                                  onClick={() => onRemoveDiagnosis(primaryEncounter.id, d.icd10)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Xóa chẩn đoán"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">Chưa có chẩn đoán.</div>
                      )}

                      {!primaryEncounter.isLocked && canWriteDoctorNote && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            setDxError('');
                            if (!icdCode) {
                              setDxError('Vui lòng chọn mã bệnh ICD-10 trước khi thêm.');
                              return;
                            }
                            const item = ICD10_CATALOG.find((i) => i.code === icdCode);
                            if (!item) return;
                            onAddDiagnosis(primaryEncounter.id, {
                              icd10: item.code,
                              name: item.name,
                              type: dxType,
                            });
                            setIcdCode('');
                            setDxType('SECONDARY');
                          }}
                          className="mt-3 space-y-2"
                        >
                          <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_140px_auto]">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Mã bệnh ICD-10 <span className="text-rose-500">*</span>
                              </label>
                              <select
                                value={icdCode}
                                onChange={(e) => {
                                  setIcdCode(e.target.value);
                                  setDxError('');
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              >
                                <option value="">-- Chọn mã bệnh ICD-10 --</option>
                                {ICD10_CATALOG.map((item) => (
                                  <option key={item.code} value={item.code}>
                                    {item.code} — {item.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Loại chẩn đoán
                              </label>
                              <select
                                value={dxType}
                                onChange={(e) => setDxType(e.target.value as 'PRIMARY' | 'SECONDARY')}
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              >
                                <option value="PRIMARY">Bệnh chính</option>
                                <option value="SECONDARY">Bệnh kèm</option>
                              </select>
                            </div>
                            <button
                              type="submit"
                              className="inline-flex h-[34px] items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-3.5 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" /> Thêm
                            </button>
                          </div>
                          {dxError && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-medium text-rose-700">
                              {dxError}
                            </div>
                          )}
                        </form>
                      )}
                    </section>

                    {/* V. Đơn thuốc */}
                    <section className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
                          <Pill className="h-4 w-4 text-[#0F766E]" />
                          V. Đơn thuốc
                        </h4>
                        <span className="text-[11px] font-medium text-slate-500">
                          {primaryEncounter.prescriptions.length} loại thuốc
                        </span>
                      </div>
                      {primaryEncounter.prescriptions.length > 0 ? (
                        <div className="space-y-1.5">
                          {primaryEncounter.prescriptions.map((rx, idx) => (
                            <div
                              key={rx.id}
                              className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200"
                            >
                              <div>
                                <span className="font-bold text-slate-900">
                                  {idx + 1}. {rx.medicineName}
                                </span>{' '}
                                <span className="text-slate-500">({rx.activeIngredient})</span> —{' '}
                                <b>{rx.quantity}</b>
                                <div className="mt-0.5 text-[11px] text-slate-600">
                                  Cách dùng: {rx.usage}
                                </div>
                              </div>
                              {!primaryEncounter.isLocked && canWriteRx && (
                                <button
                                  onClick={() => onRemovePrescription(primaryEncounter.id, rx.id)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Xóa thuốc"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">Chưa kê đơn thuốc.</div>
                      )}

                      {!primaryEncounter.isLocked && canWriteRx && (
                        <form onSubmit={(e) => handleAddRxSubmit(e, false)} className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                          <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_100px_auto]">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Tên thuốc / Hoạt chất <span className="text-rose-500">*</span>
                              </label>
                              <select
                                value={medId}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const m = MEDICINE_CATALOG.find((x) => x.id === val);
                                  setMedId(val);
                                  setRxUsage(m ? m.defaultUsage : '');
                                  if (!val) setRxQty('');
                                  else if (!rxQty) setRxQty('10');
                                  setRxError('');
                                  setRxWarning('');
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              >
                                <option value="">-- Chọn thuốc --</option>
                                {MEDICINE_CATALOG.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name} ({m.activeIngredient}) — Tồn: {m.stock} {m.unit}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Số lượng {selectedMed ? `(${selectedMed.unit})` : ''} <span className="text-rose-500">*</span>
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={rxQty}
                                disabled={!selectedMed}
                                onChange={(e) => setRxQty(e.target.value)}
                                placeholder="VD: 10"
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </div>
                            <button
                              type="submit"
                              className="inline-flex h-[34px] items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-3.5 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" /> Kê thuốc
                            </button>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                              Liều dùng & cách dùng
                            </label>
                            <input
                              value={rxUsage}
                              disabled={!selectedMed}
                              onChange={(e) => setRxUsage(e.target.value)}
                              placeholder="Chọn thuốc để nhập liều dùng & cách dùng..."
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#0F766E] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </div>

                          {rxError && (
                            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-800">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{rxError}</span>
                            </div>
                          )}

                          {rxWarning && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                              <span>{rxWarning}</span>
                              <button
                                type="button"
                                onClick={(e) => handleAddRxSubmit(e, true)}
                                className="rounded bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer"
                              >
                                Vẫn thêm
                              </button>
                            </div>
                          )}
                        </form>
                      )}
                    </section>

                    {/* VI. Ghi chú bổ sung */}
                    <section className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
                      <h4 className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-teal-900 uppercase">
                        <FilePlus2 className="h-4 w-4 text-[#0F766E]" />
                        VI. Ghi chú bổ sung (Addendum)
                      </h4>
                      {primaryEncounter.addendums.length > 0 ? (
                        <div className="mb-3 space-y-2">
                          {primaryEncounter.addendums.map((ad, i) => (
                            <div
                              key={ad.id}
                              className="rounded-lg border border-teal-200/80 bg-white px-3 py-2 text-xs"
                            >
                              <div className="text-[11px] font-semibold text-teal-800">
                                #{i + 1} · {ad.createdAt} · {ad.author}
                              </div>
                              <p className="mt-0.5 text-slate-700">{ad.note}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mb-3 text-[11px] text-teal-800/80">
                          Chưa có ghi chú bổ sung.
                        </p>
                      )}

                      {canAddendum && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!addendumNote.trim()) return;
                            onAddAddendum(primaryEncounter.id, addendumNote.trim());
                            setAddendumNote('');
                          }}
                          className="flex gap-2"
                        >
                          <input
                            value={addendumNote}
                            onChange={(e) => setAddendumNote(e.target.value)}
                            placeholder="Nhập nội dung bổ sung..."
                            className="flex-1 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs focus:border-[#0F766E] focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                          >
                            Thêm
                          </button>
                        </form>
                      )}
                    </section>

                    {primaryEncounter.lockedAt && (
                      <div className="flex flex-wrap items-center justify-between rounded-lg bg-slate-100 px-3.5 py-2 text-[11px] text-slate-600">
                        <span>Bệnh án đã khóa.</span>
                        <span className="font-semibold text-slate-700">
                          Khóa lúc {primaryEncounter.lockedAt} bởi {primaryEncounter.lockedBy}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {tab === 'audit' && canReadAudit && (
              <div className="space-y-2">
                {patientLogs.length > 0 ? (
                  patientLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{log.actor}</span>{' '}
                        <span className="text-slate-500">({log.role})</span> — {log.summary}
                        <div className="text-[10px] text-slate-400">
                          {log.timestamp} · {log.entityName} ({log.entityId})
                        </div>
                      </div>
                      <StatusBadge
                        label={log.action}
                        tone={
                          log.result === 'DENIED'
                            ? 'danger'
                            : log.action === 'LOCK'
                            ? 'locked'
                            : 'teal'
                        }
                      />
                    </div>
                  ))
                ) : (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Chưa có nhật ký cho hồ sơ này.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Print Prescription Preview Modal */}
      {printOpen && primaryEncounter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Đơn thuốc</h3>
                <p className="text-xs text-slate-500">
                  MediCore HIS · Phiếu khám #{primaryEncounter.encounterCode}
                </p>
              </div>
              <button
                onClick={() => setPrintOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
                <div>
                  <b>Bệnh nhân:</b> {activePatient.fullName}
                </div>
                <div>
                  <b>Mã BN:</b> {activePatient.patientCode}
                </div>
                <div>
                  <b>Tuổi / Giới:</b> {calcAge(activePatient.dob)} tuổi / {activePatient.gender}
                </div>
                <div>
                  <b>Ngày khám:</b> {formatDateVN(primaryEncounter.visitDate)}
                </div>
              </div>
              <div>
                <div className="mb-1 font-bold text-slate-900">Chẩn đoán:</div>
                {primaryEncounter.diagnoses.length > 0 ? (
                  <ul className="list-disc pl-5 text-slate-700">
                    {primaryEncounter.diagnoses.map((d) => (
                      <li key={d.icd10}>
                        {d.icd10} — {d.name} ({d.type === 'PRIMARY' ? 'Bệnh chính' : 'Bệnh kèm'})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
              <div>
                <div className="mb-1 font-bold text-slate-900">Chỉ định thuốc:</div>
                <ol className="space-y-1.5 pl-4">
                  {primaryEncounter.prescriptions.map((rx, i) => (
                    <li key={rx.id} className="text-slate-800">
                      <b>
                        {i + 1}. {rx.medicineName}
                      </b>{' '}
                      — <b>{rx.quantity}</b>
                      <div className="text-[11px] text-slate-600">{rx.usage}</div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setPrintOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> In đơn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unlock Reason Modal */}
      {unlockModalEncId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-base font-bold">Mở khóa bệnh án</h3>
            </div>
            <p className="mb-3 text-xs text-slate-600">
              Vui lòng nhập lý do cần mở khóa bệnh án. Thao tác sẽ được lưu lại trong nhật ký.
            </p>
            <textarea
              rows={3}
              value={unlockReason}
              onChange={(e) => setUnlockReason(e.target.value)}
              placeholder="Nhập lý do mở khóa..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setUnlockModalEncId(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                disabled={!unlockReason.trim()}
                onClick={() => {
                  onUnlockEncounter(unlockModalEncId, unlockReason.trim());
                  setUnlockModalEncId(null);
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:bg-slate-300 cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Patient Modal */}
      {newPatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Tạo hồ sơ bệnh nhân mới</h3>
              <button
                onClick={() => setNewPatOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitNewPatient} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Ngày sinh <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Giới tính <span className="text-rose-500">*</span>
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'Nam' | 'Nữ')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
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
                  value={cccd}
                  maxLength={12}
                  inputMode="numeric"
                  onChange={(e) => setCccd(e.target.value.replace(/\D/g, ''))}
                  placeholder="079099001122"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Số điện thoại <span className="text-rose-500">*</span>
                </label>
                <input
                  value={phone}
                  maxLength={11}
                  inputMode="numeric"
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="0901234567"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Số thẻ BHYT (nếu có)</label>
                <input
                  value={bhytNumber}
                  maxLength={15}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                    setBhytNumber(val);
                    if (!val) setBhytValidTo('');
                  }}
                  placeholder="DN479084001234"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Hạn thẻ BHYT {bhytNumber.trim() ? <span className="text-rose-500">*</span> : null}
                </label>
                <input
                  type="date"
                  disabled={!bhytNumber.trim()}
                  value={bhytNumber.trim() ? bhytValidTo : ''}
                  onChange={(e) => setBhytValidTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Địa chỉ</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {formErr && (
                <div className="col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                  {formErr}
                </div>
              )}
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewPatOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-4 py-2 font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                >
                  Lưu hồ sơ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
