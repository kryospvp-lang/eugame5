import React from 'react';
import { Lock } from 'lucide-react';

export type ActionButtonVariant = 'primary' | 'secondary' | 'danger' | 'locked';

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ActionButtonVariant;
  accentColor?: string;
  lockReason?: string;
  icon?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = 'secondary',
  accentColor,
  lockReason,
  icon,
  size = 'md',
  fullWidth = false,
  disabled,
  className = '',
  children,
  style,
  ...rest
}) => {
  const isLockedState = variant === 'locked' || Boolean(lockReason);
  const isDisabled = Boolean(disabled || isLockedState);

  const sizeCls =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs min-h-[32px]'
      : size === 'lg'
      ? 'px-5 py-3 text-sm min-h-[42px]'
      : 'px-4 py-2 text-[13px] min-h-[36px]';

  let variantCls = '';
  const inlineStyle: React.CSSProperties = { ...style };

  if (isLockedState) {
    variantCls =
      'bg-[var(--bg-1)] border border-[var(--line)] text-[var(--text-3)] cursor-not-allowed opacity-85';
  } else if (variant === 'primary') {
    variantCls =
      'bg-[var(--gold)] hover:bg-[var(--gold-hi)] border border-[var(--gold-hi)]/40 text-[#0A0E14] font-bold shadow-[0_2px_10px_rgba(212,175,79,0.22)] disabled:bg-[var(--bg-1)] disabled:border-[var(--line)] disabled:text-[var(--text-3)] disabled:shadow-none cursor-pointer disabled:cursor-not-allowed';
  } else if (variant === 'danger') {
    variantCls =
      'bg-[#7F232C] hover:bg-[#9B2B36] border border-[#E5645B]/55 text-[#EEF1F6] font-bold shadow-[0_2px_10px_rgba(229,100,91,0.18)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed';
  } else {
    variantCls =
      'bg-[var(--bg-2)] hover:bg-[var(--bg-3)] border border-[var(--line)] text-[var(--text-1)] font-semibold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed';
    if (accentColor && !isDisabled) {
      inlineStyle.borderColor = `${accentColor}55`;
    }
  }

  return (
    <button
      type="button"
      disabled={isDisabled}
      title={lockReason || rest.title}
      style={inlineStyle}
      className={`ui-btn-feedback rounded-[6px] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${sizeCls} ${
        fullWidth ? 'w-full' : ''
      } ${variantCls} ${className}`}
      {...rest}
    >
      {isLockedState ? <Lock className="w-3.5 h-3.5 shrink-0" /> : icon}
      <span>{lockReason || children}</span>
    </button>
  );
};
