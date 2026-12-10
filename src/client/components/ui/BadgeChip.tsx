import React from 'react';

export type BadgeTone = 'neutral' | 'gold' | 'ok' | 'bad' | 'warn' | 'info' | 'custom';

interface BadgeChipProps {
  tone?: BadgeTone;
  accentColor?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  title?: string;
}

const TONE_STYLES: Record<Exclude<BadgeTone, 'custom'>, React.CSSProperties> = {
  neutral: {
    backgroundColor: 'var(--bg-1)',
    borderColor: 'var(--line)',
    color: 'var(--text-2)',
  },
  gold: {
    backgroundColor: 'rgba(212, 175, 79, 0.14)',
    borderColor: 'rgba(212, 175, 79, 0.45)',
    color: 'var(--gold-hi)',
  },
  ok: {
    backgroundColor: 'rgba(79, 203, 138, 0.14)',
    borderColor: 'rgba(79, 203, 138, 0.42)',
    color: 'var(--ok)',
  },
  bad: {
    backgroundColor: 'rgba(229, 100, 91, 0.14)',
    borderColor: 'rgba(229, 100, 91, 0.45)',
    color: 'var(--bad)',
  },
  warn: {
    backgroundColor: 'rgba(240, 169, 74, 0.14)',
    borderColor: 'rgba(240, 169, 74, 0.45)',
    color: 'var(--warn)',
  },
  info: {
    backgroundColor: 'rgba(91, 168, 240, 0.14)',
    borderColor: 'rgba(91, 168, 240, 0.45)',
    color: 'var(--info)',
  },
};

export const BadgeChip: React.FC<BadgeChipProps> = ({
  tone = 'neutral',
  accentColor,
  icon,
  children,
  className = '',
  title,
}) => {
  const style: React.CSSProperties =
    tone === 'custom' && accentColor
      ? {
          backgroundColor: `${accentColor}1E`,
          borderColor: `${accentColor}66`,
          color: accentColor,
        }
      : TONE_STYLES[tone === 'custom' ? 'neutral' : tone];

  return (
    <span
      title={title}
      style={style}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-xs font-medium whitespace-nowrap ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
};
