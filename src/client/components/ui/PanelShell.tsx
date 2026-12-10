import React, { useEffect, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

export interface PanelShellProps {
  title: string;
  subtitle?: string;
  helpText: string;
  icon?: React.ReactNode;
  accentColor?: string;
  onClose: () => void;
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const PanelShell: React.FC<PanelShellProps> = ({
  title,
  subtitle,
  helpText,
  icon,
  accentColor = '#D4AF4F',
  onClose,
  widthClass = 'max-w-[1040px]',
  footer,
  children,
}) => {
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 pt-14 bg-[#05080D]/55 backdrop-blur-[4px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`animate-panel-in relative w-full ${widthClass} max-h-[88vh] flex flex-col cmd-panel ops-grid-bg rounded-[8px] overflow-hidden text-[var(--text-1)]`}
      >
        {/* Brass Corner Brackets */}
        <span className="brass-corner brass-corner-tl rounded-tl-[8px]" />
        <span className="brass-corner brass-corner-tr rounded-tr-[8px]" />
        <span className="brass-corner brass-corner-bl rounded-bl-[8px]" />
        <span className="brass-corner brass-corner-br rounded-br-[8px]" />

        {/* Top Accent Line */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background: `linear-gradient(90deg, ${accentColor}, ${accentColor}88 45%, transparent 95%)`,
          }}
        />

        {/* Panel Header with Subtle Accent Gradient */}
        <div
          className="px-5 py-3.5 border-b border-[var(--line)] flex items-center justify-between gap-4 shrink-0"
          style={{
            background: `linear-gradient(90deg, ${accentColor}1E 0%, rgba(16, 23, 34, 0.96) 55%)`,
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            {icon && (
              <span
                className="w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0 border shadow-inner"
                style={{
                  backgroundColor: `${accentColor}18`,
                  borderColor: `${accentColor}66`,
                  color: accentColor,
                }}
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-2xl font-bold tracking-[0.06em] uppercase text-[var(--text-1)] leading-none truncate">
                  {title}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowHelp((v) => !v)}
                  title="Sistem Rehberi ve Açıklama"
                  className="px-2.5 py-1 rounded-[4px] border text-xs font-medium flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  style={
                    showHelp
                      ? {
                          backgroundColor: `${accentColor}22`,
                          borderColor: `${accentColor}99`,
                          color: accentColor,
                        }
                      : {
                          backgroundColor: 'var(--bg-2)',
                          borderColor: 'var(--line)',
                          color: 'var(--text-2)',
                        }
                  }
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Rehber</span>
                </button>
              </div>
              {subtitle && (
                <p className="text-xs text-[var(--text-2)] mt-1 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Paneli Kapat (Esc)"
            className="w-9 h-9 rounded-[6px] bg-[var(--bg-2)] border border-[var(--line)] hover:bg-[#9A2B36] hover:border-[#E5645B] text-[var(--text-2)] hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsible Contextual Guidance */}
        {showHelp && (
          <div
            className="px-5 py-3 border-b border-[var(--line)] text-[13px] text-[var(--text-1)] leading-relaxed shrink-0 bg-[var(--bg-2)]/90"
            style={{ borderLeft: `3px solid ${accentColor}` }}
          >
            {helpText}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {/* Optional Fixed Footer */}
        {footer && (
          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--bg-0)]/85 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
