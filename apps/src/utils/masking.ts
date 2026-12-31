import type { UserRole } from '../types';

export function maskCCCD(cccd: string, role: UserRole): string {
  if (role === 'RECEPTIONIST' || role === 'MANAGER') return cccd;
  if (cccd.length <= 4) return cccd;
  return `${cccd[0]}${'*'.repeat(Math.max(4, cccd.length - 5))}${cccd.slice(-4)}`;
}

export function maskBHYT(bhyt: string | null, role: UserRole): string {
  if (!bhyt) return '—';
  if (role === 'RECEPTIONIST' || role === 'MANAGER') return bhyt;
  if (bhyt.length <= 6) return bhyt;
  return `${bhyt.slice(0, 4)}****${bhyt.slice(-4)}`;
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayVNLong(): string {
  const d = new Date();
  const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const wd = weekdays[d.getDay()];
  return `${wd}, ${formatDateVN(todayIso())}`;
}

export function calcAge(dob: string): number {
  const birth = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return Math.max(0, age);
}

export function formatDateVN(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function nowTimestamp(): string {
  const d = new Date();
  return `${formatDateVN(todayIso())} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}
