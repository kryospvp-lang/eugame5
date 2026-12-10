import React from 'react';
import { ActionButton } from './ActionButton.tsx';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  accentColor?: string;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  accentColor = '#D4AF4F',
  className = '',
}) => {
  return (
    <div
      className={`rounded-[9px] border border-dashed border-[var(--line)] bg-[var(--bg-2)]/65 p-6 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div
        className="w-12 h-12 rounded-[9px] flex items-center justify-center border"
        style={{
          backgroundColor: `${accentColor}16`,
          borderColor: `${accentColor}45`,
          color: accentColor,
        }}
      >
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <div className="font-display text-lg font-bold tracking-wide uppercase text-[var(--text-1)]">
          {title}
        </div>
        <p className="text-[13px] text-[var(--text-2)] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <ActionButton variant="primary" onClick={onAction} size="sm">
          {actionLabel}
        </ActionButton>
      )}
    </div>
  );
};
