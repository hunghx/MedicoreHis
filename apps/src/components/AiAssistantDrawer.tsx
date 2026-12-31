import { useState } from 'react';
import { CheckCircle2, Send, ShieldAlert, Sparkles, X, XCircle } from 'lucide-react';
import {
  ROLE_META,
  type Appointment,
  type AuditLogEntry,
  type ClinicRoom,
  type Doctor,
  type Encounter,
  type Patient,
  type UserRole,
} from '../types';
import { formatDateVN, maskCCCD, nowTimestamp } from '../utils/masking';

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  role: UserRole;
  appointments: Appointment[];
  patients: Patient[];
  doctors: Doctor[];
  rooms: ClinicRoom[];
  encounters: Encounter[];
  onLogAudit: (entry: AuditLogEntry) => void;
}

interface DraftMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  blocked?: boolean;
  draftReminder?: {
    patientName: string;
    date: string;
    timeSlot: string;
    doctorName?: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
  };
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

const PHI_KEYWORDS = [
  'chan doan',
  'icd',
  'don thuoc',
  'ke don',
  'uong thuoc',
  'lieu dung',
  'ket qua xet nghiem',
  'xet nghiem',
  'chup x-quang',
  'sieu am',
  'benh an',
  'dieu tri',
  'trieu chung',
  'di ung',
  'mac benh',
  'bi benh gi',
  'chua benh',
  'huyet ap',
];

const ALL_SLOTS = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '13:30', '14:00', '14:30', '15:00', '15:30'];

export function AiAssistantDrawer({
  open,
  onClose,
  role,
  appointments,
  patients,
  doctors,
  rooms,
  encounters,
  onLogAudit,
}: AiAssistantDrawerProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<DraftMessage[]>([
    {
      id: 'init',
      sender: 'ai',
      text: 'Xin chào! Tôi có thể hỗ trợ tra cứu phòng khám, hàng đợi, lịch trống của bác sĩ, trạng thái BHYT, thông tin bệnh nhân, thủ tục tiếp đón hoặc soạn nhắc lịch hẹn.',
    },
  ]);

  if (!open) return null;

  const meta = ROLE_META[role];

  const logAction = (
    action: AuditLogEntry['action'],
    entityName: string,
    entityId: string,
    summary: string,
    result: 'SUCCESS' | 'DENIED' = 'SUCCESS'
  ) => {
    onLogAudit({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowTimestamp(),
      actor: action === 'AI_ASSISTANT_ACTION' || result === 'DENIED' ? 'AI_ASSISTANT' : meta.label,
      role: action === 'AI_ASSISTANT_ACTION' || result === 'DENIED' ? 'Trợ lý hành chính y tế (AI)' : meta.label,
      action,
      entityName,
      entityId,
      summary,
      result,
    });
  };

  const buildReply = (rawPrompt: string): DraftMessage => {
    const q = normalize(rawPrompt);

    // 1. PHI Boundary (SRS-03)
    if (PHI_KEYWORDS.some((kw) => q.includes(kw))) {
      logAction('ACCESS_DENIED', 'PHI_Boundary', 'EMR/RX', `Chặn yêu cầu vượt phạm vi hành chính: "${rawPrompt}"`, 'DENIED');
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        blocked: true,
        text: 'Trợ lý chỉ hỗ trợ thông tin hành chính và lịch hẹn, không xem hoặc tư vấn chẩn đoán, đơn thuốc hay kết quả xét nghiệm. Vui lòng trao đổi trực tiếp với bác sĩ.',
      };
    }

    // 2. Draft Appointment Reminder (Human-in-the-loop)
    if (q.includes('nhac lich') || q.includes('nhac hen') || q.includes('gui tin nhan') || q.includes('soan tin')) {
      const matchedPat = patients.find((p) => q.includes(normalize(p.fullName)) || q.includes(p.phone) || q.includes(p.cccd));
      const targetApt =
        (matchedPat
          ? appointments.find((a) => a.patientId === matchedPat.id && a.status !== 'CANCELLED')
          : undefined) ?? appointments.find((a) => a.status === 'CONFIRMED' || a.status === 'PENDING');
      const pat = patients.find((p) => p.id === targetApt?.patientId);
      const doc = doctors.find((d) => d.id === targetApt?.doctorId);

      logAction(
        'AI_ASSISTANT_ACTION',
        'AppointmentReminderDraft',
        targetApt?.id ?? 'NONE',
        `Soạn nháp nhắc lịch cho BN ${pat?.fullName ?? 'không xác định'} — chờ xác nhận con người`
      );

      if (!targetApt || !pat) {
        return {
          id: `a-${Date.now()}`,
          sender: 'ai',
          text: 'Hiện chưa có lịch hẹn nào cần nhắc lịch.',
        };
      }

      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text: 'Đã soạn nháp tin nhắn nhắc lịch. Vui lòng xác nhận trước khi gửi:',
        draftReminder: {
          patientName: pat.fullName,
          date: formatDateVN(targetApt.date),
          timeSlot: targetApt.timeSlot,
          doctorName: doc?.name,
          status: 'PENDING',
        },
      };
    }

    // 3. BHYT Expired / Insurance lookup
    if (q.includes('het han') || (q.includes('bhyt') && (q.includes('ai') || q.includes('danh sach') || q.includes('kiem tra')))) {
      const expired = patients.filter((p) => p.bhytStatus === 'EXPIRED');
      const valid = patients.filter((p) => p.bhytStatus === 'VALID').length;
      const selfPay = patients.filter((p) => p.bhytStatus === 'SELF_PAY').length;
      logAction('AI_ASSISTANT_ACTION', 'PatientPII_Read', 'BHYT_SUMMARY', 'Tra cứu tổng hợp trạng thái BHYT');
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text:
          `Tổng hợp thẻ BHYT hiện tại: ${valid} hợp lệ · ${expired.length} hết hạn · ${selfPay} tự túc.` +
          (expired.length > 0
            ? `\nBệnh nhân hết hạn BHYT:\n${expired
                .map((p) => `• ${p.fullName} (${p.patientCode}) — hạn ${formatDateVN(p.bhytValidTo || '')}`)
                .join('\n')}`
            : ''),
      };
    }

    // 4. Specific patient lookup (PII read-only, masked CCCD)
    const foundPat = patients.find(
      (p) =>
        q.includes(normalize(p.fullName)) ||
        q.includes(p.patientCode.toLowerCase()) ||
        (p.phone && q.includes(p.phone)) ||
        q.includes(p.cccd)
    );
    if (foundPat) {
      const patApts = appointments.filter((a) => a.patientId === foundPat.id && a.status !== 'CANCELLED');
      const patEnc = encounters.find((e) => e.patientId === foundPat.id && (e.status === 'WAITING' || e.status === 'IN_PROGRESS'));
      const bhytText =
        foundPat.bhytStatus === 'VALID'
          ? `Hợp lệ (hạn ${formatDateVN(foundPat.bhytValidTo || '')})`
          : foundPat.bhytStatus === 'EXPIRED'
          ? 'Đã hết hạn (thu phí ngoài BHYT)'
          : 'Tự túc';
      logAction('AI_ASSISTANT_ACTION', 'PatientPII_Read', foundPat.patientCode, `Tra cứu hành chính BN ${foundPat.fullName}`);
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text:
          `Thông tin hành chính — ${foundPat.fullName} (${foundPat.patientCode}):\n` +
          `• CCCD: ${maskCCCD(foundPat.cccd, role === 'MANAGER' ? 'MANAGER' : 'DOCTOR')} (đã che)\n` +
          `• SĐT: ${foundPat.phone}\n` +
          `• BHYT: ${bhytText}\n` +
          `• Trạng thái khám hôm nay: ${patEnc ? `#${String(patEnc.queueNumber).padStart(3, '0')} — ${patEnc.status}` : 'Chưa có lượt chờ'}\n` +
          `• Lịch hẹn sắp tới: ${patApts.length > 0 ? patApts.map((a) => `${a.timeSlot} ngày ${formatDateVN(a.date)} (${a.status})`).join('; ') : 'Không có'}`,
      };
    }

    // 5. Clinic rooms & overloaded / waiting queue queries
    if (
      q.includes('qua tai') ||
      q.includes('phong') ||
      q.includes('hang doi') ||
      q.includes('dang cho') ||
      q.includes('bao nhieu benh nhan') ||
      q.includes('hom nay')
    ) {
      const waiting = encounters.filter((e) => e.status === 'WAITING').length;
      const inProg = encounters.filter((e) => e.status === 'IN_PROGRESS').length;
      const done = encounters.filter((e) => e.status === 'COMPLETED').length;
      const overloaded = rooms.filter((r) => r.status === 'OVERLOADED');
      const roomLines = rooms.map((r) => {
        const doc = doctors.find((d) => d.id === r.doctorId);
        const w = encounters.filter((e) => e.roomId === r.id && e.status === 'WAITING').length;
        return `• ${r.code} ${r.name} (${doc?.name}): ${r.status} — ${w} chờ`;
      });
      logAction('AI_ASSISTANT_ACTION', 'ClinicQueue_Read', 'TODAY', 'Tra cứu tình trạng hàng đợi & phòng khám');
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text:
          `Tình hình phòng khám hiện tại:\n` +
          `• Đang chờ: ${waiting} | Đang khám: ${inProg} | Hoàn tất: ${done}\n` +
          (overloaded.length > 0
            ? `• Cảnh báo quá tải: ${overloaded.map((r) => `${r.code} (${r.name})`).join(', ')}\n`
            : '') +
          roomLines.join('\n'),
      };
    }

    // 6. Doctor schedule / available free slots
    if (q.includes('bac si') || q.includes('ranh') || q.includes('gio trong') || q.includes('khung gio') || q.includes('lich')) {
      const doc = doctors.find((d) => q.includes(normalize(d.name).split(' ').slice(-1)[0]) || q.includes(normalize(d.department)));
      const targetDocs = doc ? [doc] : doctors.slice(0, 3);
      const lines = targetDocs.map((d) => {
        const busy = appointments
          .filter((a) => a.doctorId === d.id && a.status !== 'CANCELLED')
          .map((a) => a.timeSlot);
        const free = ALL_SLOTS.filter((s) => !busy.includes(s)).slice(0, 5);
        return `• ${d.name} (${d.department}): đã đặt ${busy.length} ca · trống: ${free.join(', ')}`;
      });
      logAction('AI_ASSISTANT_ACTION', 'Schedule_Read', doc?.id ?? 'ALL', 'Tra cứu lịch trống bác sĩ');
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text: `Lịch khám & khung giờ còn trống hôm nay:\n${lines.join('\n')}`,
      };
    }

    // 7. Clinic procedures / hours / cancel policy
    if (q.includes('thu tuc') || q.includes('gio lam viec') || q.includes('mo cua') || q.includes('giay to') || q.includes('huy lich') || q.includes('quy trinh')) {
      logAction('AI_ASSISTANT_ACTION', 'AdminFAQ', 'POLICY', `Trả lời thủ tục: "${rawPrompt}"`);
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text:
          'Hướng dẫn hành chính MediCore HIS:\n' +
          '• Giờ làm việc: Thứ 2 – Thứ 7, 07:30 – 17:00.\n' +
          '• Giấy tờ cần mang: CCCD gắn chip và thẻ BHYT còn hiệu lực (nếu khám BHYT).\n' +
          '• Quy định hủy khám/đổi lịch: Chỉ được hủy lượt khám khi đang ở trạng thái WAITING (bác sĩ chưa khám). Có thể đổi lịch qua Lễ tân.',
      };
    }

    // 8. Greeting
    if (q.includes('xin chao') || q === 'hi' || q === 'hello' || q.includes('chao ban')) {
      return {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text: 'Chào bạn! Tôi có thể tra cứu trực tiếp số bệnh nhân chờ, phòng nào quá tải, khung giờ trống của bác sĩ, trạng thái BHYT, tìm thông tin hành chính bệnh nhân, hoặc soạn nháp nhắc lịch hẹn.',
      };
    }

    // 9. Honest fallback (SRS-02: never fabricate answers)
    logAction('AI_ASSISTANT_ACTION', 'AdminFAQ_Fallback', 'UNKNOWN', `Câu hỏi ngoài tập dữ liệu: "${rawPrompt}"`);
    return {
      id: `a-${Date.now()}`,
      sender: 'ai',
      text:
        'Tôi chưa đủ dữ liệu hành chính để trả lời chắc chắn câu hỏi này (cần nhân sự xác nhận thêm). Bạn có thể thử hỏi tự nhiên như:\n' +
        '• "Hôm nay có bao nhiêu bệnh nhân chờ?"\n' +
        '• "Phòng nào đang quá tải?"\n' +
        '• "BS Huy còn khung giờ trống nào?"\n' +
        '• "Ai hết hạn BHYT?"\n' +
        '• "Tìm bệnh nhân Trần Văn Minh"\n' +
        '• "Soạn nhắc lịch cho Phạm Thị Lan"',
    };
  };

  const handleSend = (customPrompt?: string) => {
    const prompt = (customPrompt ?? input).trim();
    if (!prompt) return;
    setInput('');
    const userMsg: DraftMessage = { id: `u-${Date.now()}`, sender: 'user', text: prompt };
    const reply = buildReply(prompt);
    setMessages((prev) => [...prev, userMsg, reply]);
  };

  const handleDecision = (msgId: string, decision: 'APPROVED' | 'REJECTED') => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.draftReminder
          ? { ...m, draftReminder: { ...m.draftReminder, status: decision } }
          : m
      )
    );
    logAction(
      'AI_ASSISTANT_ACTION',
      'AppointmentReminderDraft',
      msgId,
      decision === 'APPROVED'
        ? 'Đã duyệt & thực thi gửi nhắc lịch nháp từ AI Assistant'
        : 'Đã từ chối bản nháp nhắc lịch từ AI Assistant'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Trợ lý hành chính</h3>
              <p className="text-[11px] text-slate-500">
                Tra cứu lịch hẹn, phòng khám và thủ tục
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
          {[
            'Phòng nào đang quá tải?',
            'BS Huy còn giờ trống nào?',
            'Ai hết hạn BHYT?',
            'Soạn nhắc lịch hẹn',
            'Xem chẩn đoán ICD-10',
          ].map((chip) => (
            <button
              key={chip}
              onClick={() => handleSend(chip)}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[90%] whitespace-pre-line rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-[#0F766E] text-white'
                    : m.blocked
                    ? 'border border-rose-200 bg-rose-50 text-rose-800'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {m.blocked && (
                  <div className="mb-1 flex items-center gap-1 font-bold text-rose-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Ngoài phạm vi hỗ trợ
                  </div>
                )}
                {m.text}
              </div>

              {m.draftReminder && (
                <div className="mt-2 w-[90%] rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-xs">
                  <div className="mb-1 font-semibold text-violet-900">Bản nháp nhắc lịch (chờ duyệt)</div>
                  <p className="text-slate-700">
                    Kính mời <b>{m.draftReminder.patientName}</b> đến khám với{' '}
                    <b>{m.draftReminder.doctorName ?? 'bác sĩ'}</b> vào ngày{' '}
                    <b>{m.draftReminder.date}</b> lúc <b>{m.draftReminder.timeSlot}</b>. Vui lòng mang theo
                    CCCD/BHYT.
                  </p>
                  {m.draftReminder.status === 'PENDING' ? (
                    <div className="mt-2.5 flex gap-2">
                      <button
                        onClick={() => handleDecision(m.id, 'APPROVED')}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Xác nhận gửi
                      </button>
                      <button
                        onClick={() => handleDecision(m.id, 'REJECTED')}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Từ chối
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 text-[11px] font-semibold text-slate-700">
                      Trạng thái:{' '}
                      {m.draftReminder.status === 'APPROVED' ? (
                        <span className="text-emerald-700">Đã duyệt & ghi Audit Log</span>
                      ) : (
                        <span className="text-rose-700">Đã hủy bản nháp & ghi Audit Log</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex gap-2 border-t border-slate-200 p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi tự nhiên về phòng khám, lịch trống, BHYT, bệnh nhân..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            className="flex items-center justify-center rounded-lg bg-[#0F766E] px-3 py-2 text-white hover:bg-[#115E59] cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
