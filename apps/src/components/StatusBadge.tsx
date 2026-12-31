interface StatusBadgeProps {
  label: string;
  tone: 'waiting' | 'progress' | 'success' | 'danger' | 'locked' | 'teal' | 'ai' | 'neutral';
  size?: 'sm' | 'md';
}

const TONE_MAP: Record<StatusBadgeProps['tone'], { bg: string; fg: string; dot: string }> = {
  waiting: { bg: 'bg-amber-100', fg: 'text-amber-800', dot: 'bg-amber-600' },
  progress: { bg: 'bg-blue-100', fg: 'text-blue-800', dot: 'bg-blue-600' },
  success: { bg: 'bg-emerald-100', fg: 'text-emerald-800', dot: 'bg-emerald-600' },
  danger: { bg: 'bg-rose-100', fg: 'text-rose-800', dot: 'bg-rose-600' },
  locked: { bg: 'bg-slate-100', fg: 'text-slate-700', dot: 'bg-slate-500' },
  teal: { bg: 'bg-teal-100', fg: 'text-teal-800', dot: 'bg-teal-600' },
  ai: { bg: 'bg-violet-100', fg: 'text-violet-800', dot: 'bg-violet-600' },
  neutral: { bg: 'bg-slate-100', fg: 'text-slate-600', dot: 'bg-slate-400' },
};

export function StatusBadge({ label, tone, size = 'sm' }: StatusBadgeProps) {
  const style = TONE_MAP[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${style.bg} ${style.fg} ${
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}
