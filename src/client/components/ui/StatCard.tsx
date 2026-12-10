import React from 'react';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subValue?: React.ReactNode;
  delta?: number;
  deltaLabel?: string;
  invertDeltaColor?: boolean;
  accentColor?: string;
  valueColor?: string;
  sparkline?: number[];
  icon?: React.ReactNode;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  delta,
  deltaLabel,
  invertDeltaColor = false,
  accentColor = '#D4AF4F',
  valueColor,
  sparkline,
  icon,
  className = '',
}) => {
  const hasDelta = typeof delta === 'number' && !Number.isNaN(delta) && Math.abs(delta) > 0.001;
  const isPositive = (delta ?? 0) > 0;
  const goodDelta = invertDeltaColor ? !isPositive : isPositive;

  let sparkPath = '';
  if (sparkline && sparkline.length >= 2) {
    const min = Math.min(...sparkline);
    const max = Math.max(...sparkline);
    const span = Math.max(0.0001, max - min);
    const w = 68;
    const h = 24;
    sparkPath = sparkline
      .map((v, idx) => {
        const x = (idx / (sparkline.length - 1)) * w;
        const y = h - 2 - ((v - min) / span) * (h - 4);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  return (
    <div
      className={`rounded-[9px] bg-[var(--bg-2)] border border-[var(--line)] px-4 py-3 flex flex-col justify-between gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)] truncate">
          {label}
        </span>
        {icon && <span className="text-[var(--text-3)] shrink-0">{icon}</span>}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div
            className="font-mono-num text-[24px] leading-tight font-bold tracking-tight truncate"
            style={{ color: valueColor || 'var(--text-1)' }}
          >
            {value}
          </div>

          {(hasDelta || deltaLabel || subValue) && (
            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs font-mono-num">
              {hasDelta && (
                <span
                  className="font-semibold inline-flex items-center gap-0.5"
                  style={{ color: goodDelta ? 'var(--ok)' : 'var(--bad)' }}
                >
                  {isPositive ? '▲' : '▼'} {deltaLabel || `${isPositive ? '+' : ''}${Math.round(delta! * 10) / 10}`}
                </span>
              )}
              {!hasDelta && deltaLabel && (
                <span className="text-[var(--text-2)]">{deltaLabel}</span>
              )}
              {subValue && <span className="text-[var(--text-2)]">{subValue}</span>}
            </div>
          )}
        </div>

        {sparkPath && (
          <svg viewBox="0 0 68 24" className="w-[68px] h-[24px] shrink-0 overflow-visible">
            <path
              d={sparkPath}
              fill="none"
              stroke={accentColor}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
};
