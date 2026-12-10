import React from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

interface TabStripProps<T extends string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  accentColor?: string;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function TabStrip<T extends string>({
  tabs,
  activeTab,
  onChange,
  accentColor = '#D4AF4F',
  rightSlot,
  className = '',
}: TabStripProps<T>) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1">
        {tabs.map((t) => {
          const isActive = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(t.id)}
              style={{
                borderBottomColor: isActive ? accentColor : 'transparent',
                color: isActive ? 'var(--text-1)' : 'var(--text-2)',
              }}
              className={`px-4 py-2.5 text-[13px] font-semibold tracking-wide flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[var(--text-1)] ${
                isActive ? 'bg-[var(--bg-2)]/60' : ''
              }`}
            >
              {t.icon && (
                <span style={{ color: isActive ? accentColor : 'var(--text-3)' }}>
                  {t.icon}
                </span>
              )}
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span
                  className="font-mono-num text-xs px-1.5 py-0.5 rounded-[4px] border"
                  style={
                    isActive
                      ? {
                          backgroundColor: `${accentColor}22`,
                          borderColor: `${accentColor}55`,
                          color: accentColor,
                        }
                      : {
                          backgroundColor: 'var(--bg-2)',
                          borderColor: 'var(--line)',
                          color: 'var(--text-3)',
                        }
                  }
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="pb-1.5">{rightSlot}</div>}
    </div>
  );
}
