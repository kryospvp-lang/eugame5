import React from 'react';
import {
  Check,
  Coins,
  EyeOff,
  Handshake,
  Landmark,
  Swords,
  X,
} from 'lucide-react';
import type { NotificationCategory } from '../../shared/types.ts';
import { BadgeChip, type BadgeTone } from './ui/index.ts';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  category: NotificationCategory | 'confirm';
  count: number;
  suppressId?: string;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onSuppress: (suppressId: string, toastId: string) => void;
}

const CAT_BADGE: Record<
  ToastItem['category'],
  { label: string; border: string; accent: string; tone: BadgeTone; icon: React.ReactNode }
> = {
  economy: {
    label: 'Ekonomi',
    border: 'border-[#D4AF4F]/55',
    accent: '#D4AF4F',
    tone: 'gold',
    icon: <Coins className="w-3.5 h-3.5 text-[#D4AF4F]" />,
  },
  politics: {
    label: 'Siyaset',
    border: 'border-[#A98BE8]/55',
    accent: '#A98BE8',
    tone: 'neutral',
    icon: <Landmark className="w-3.5 h-3.5 text-[#A98BE8]" />,
  },
  military: {
    label: 'Askerî',
    border: 'border-[#E5645B]/55',
    accent: '#E5645B',
    tone: 'bad',
    icon: <Swords className="w-3.5 h-3.5 text-[#E5645B]" />,
  },
  diplomacy: {
    label: 'Diplomasi',
    border: 'border-[#5BA8F0]/55',
    accent: '#5BA8F0',
    tone: 'info',
    icon: <Handshake className="w-3.5 h-3.5 text-[#5BA8F0]" />,
  },
  confirm: {
    label: 'Onaylandı',
    border: 'border-[#4FCB8A]/55',
    accent: '#4FCB8A',
    tone: 'ok',
    icon: <Check className="w-3.5 h-3.5 text-[#4FCB8A]" />,
  },
};

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss, onSuppress }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 right-3 z-25 w-[355px] max-w-[calc(100vw-1.5rem)] space-y-2 pointer-events-none">
      {toasts.slice(0, 3).map((t) => {
        const meta = CAT_BADGE[t.category] || CAT_BADGE.politics;
        return (
          <div
            key={t.id}
            style={{ borderLeft: `3px solid ${meta.accent}` }}
            className={`pointer-events-auto animate-toast-in cmd-bar border ${meta.border} rounded-[8px] px-3.5 py-2.5 shadow-xl`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <BadgeChip tone={meta.tone} icon={meta.icon}>
                    {meta.label}
                  </BadgeChip>
                  {t.count > 1 && (
                    <span className="font-mono-num text-xs font-bold text-[var(--gold-hi)]">
                      +{t.count} gelişme
                    </span>
                  )}
                </div>
                <div className="text-[13px] font-semibold text-[var(--text-1)] leading-snug break-words">
                  {t.title}
                </div>
                {t.message && (
                  <div className="text-xs text-[var(--text-2)] leading-relaxed break-words">
                    {t.message}
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Bildirimi kapat"
                onClick={() => onDismiss(t.id)}
                className="text-[var(--text-3)] hover:text-[var(--text-1)] p-1 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {t.suppressId && (
              <div className="mt-2 pt-1.5 border-t border-[var(--line)]/60 flex justify-end">
                <button
                  type="button"
                  onClick={() => onSuppress(t.suppressId!, t.id)}
                  className="text-xs text-[var(--text-3)] hover:text-[var(--gold-hi)] flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" />
                  Bir daha gösterme
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
