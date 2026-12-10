import React from 'react';

interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showPercent?: boolean;
  invertThresholds?: boolean;
  accentColor?: string;
  heightClass?: string;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  label,
  showPercent = false,
  invertThresholds = false,
  accentColor,
  heightClass = 'h-2',
  className = '',
}) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;

  let fillColor = accentColor;
  if (!fillColor) {
    if (invertThresholds) {
      fillColor = pct >= 65 ? 'var(--bad)' : pct >= 35 ? 'var(--warn)' : 'var(--ok)';
    } else {
      fillColor = pct < 35 ? 'var(--bad)' : pct < 65 ? 'var(--warn)' : 'var(--ok)';
    }
  }

  return (
    <div className={`space-y-1 ${className}`}>
      {(label || showPercent) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label && <span className="text-[var(--text-2)] truncate">{label}</span>}
          {showPercent && (
            <span className="font-mono-num font-semibold text-[var(--text-1)] shrink-0">
              %{pct}
            </span>
          )}
        </div>
      )}
      <div className={`w-full ${heightClass} rounded-full bg-[var(--bg-0)] border border-[var(--line)] overflow-hidden`}>
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: fillColor }}
        />
      </div>
    </div>
  );
};
