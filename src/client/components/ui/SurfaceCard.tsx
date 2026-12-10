import React from 'react';

interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  accentColor?: string;
  interactive?: boolean;
  active?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  accentColor = '#D4AF4F',
  interactive = false,
  active = false,
  padding = 'md',
  className = '',
  style,
  children,
  ...rest
}) => {
  const padClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-3'
      : padding === 'lg'
      ? 'p-5'
      : 'p-4';

  return (
    <div
      {...rest}
      style={{
        ['--card-accent' as string]: accentColor,
        borderColor: active ? accentColor : undefined,
        boxShadow: active
          ? `0 0 0 1px ${accentColor}44, 0 8px 20px rgba(0,0,0,0.45)`
          : undefined,
        ...style,
      }}
      className={`rounded-[9px] bg-[var(--bg-2)] border border-[var(--line)] ${padClass} ${
        interactive
          ? 'transition-all duration-150 hover:-translate-y-0.5 hover:bg-[var(--bg-3)]/70 hover:border-[var(--card-accent)] cursor-pointer'
          : ''
      } ${className}`}
    >
      {children}
    </div>
  );
};
