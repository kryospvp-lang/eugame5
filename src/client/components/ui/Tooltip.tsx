import React, { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  position?: 'top' | 'bottom';
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  position = 'bottom',
  className = '',
}) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; placement: 'top' | 'bottom' } | null>(null);

  const show = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clampedX = Math.max(140, Math.min(window.innerWidth - 140, rect.left + rect.width / 2));
    const preferTop = position === 'top' || (position === 'bottom' && rect.bottom > window.innerHeight - 110);
    setCoords({
      left: clampedX,
      top: preferTop ? rect.top - 8 : rect.bottom + 8,
      placement: preferTop ? 'top' : 'bottom',
    });
  }, [position]);

  const hide = useCallback(() => {
    setCoords(null);
  }, []);

  return (
    <div
      ref={triggerRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      className={`relative inline-flex ${className}`}
    >
      {children}
      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              left: coords.left,
              top: coords.top,
              transform: coords.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
            className="pointer-events-none fixed z-[80] w-max max-w-[270px] px-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line-gold)] text-xs text-[var(--text-1)] leading-snug shadow-[0_10px_28px_rgba(0,0,0,0.8)]"
          >
            {content}
            <span
              className={`absolute left-1/2 -translate-x-1/2 w-0 h-0 border-[6px] ${
                coords.placement === 'top'
                  ? 'top-full border-t-[var(--line-gold)] border-x-transparent border-b-transparent'
                  : 'bottom-full border-b-[var(--line-gold)] border-x-transparent border-t-transparent'
              }`}
            />
          </div>,
          document.body
        )}
    </div>
  );
};
