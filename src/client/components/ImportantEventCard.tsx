import React, { useEffect, useState } from 'react';
import { ChevronRight, Inbox } from 'lucide-react';
import type { ActiveCountryEvent, NotificationCategory } from '../../shared/types.ts';
import { ActionButton, BadgeChip } from './ui/index.ts';

export interface ImportantCardEntry {
  event: ActiveCountryEvent;
  createdAtMs: number;
  expiresAtMs: number;
}

interface ImportantEventCardStackProps {
  cards: ImportantCardEntry[];
  onOpenCard: (ev: ActiveCountryEvent) => void;
  onMoveToInbox: (instanceId: string) => void;
}

const CAT_STYLES: Record<
  NotificationCategory,
  { label: string; accent: string; tone: 'warn' | 'gold' | 'bad' | 'info' }
> = {
  economy: { label: 'Ekonomi', accent: '#F0A94A', tone: 'warn' },
  politics: { label: 'Siyaset', accent: '#D4AF4F', tone: 'gold' },
  military: { label: 'Askerî', accent: '#E5645B', tone: 'bad' },
  diplomacy: { label: 'Diplomasi', accent: '#5BA8F0', tone: 'info' },
};

function getCategory(ev: ActiveCountryEvent): NotificationCategory {
  if (ev.uiCategory) return ev.uiCategory;
  if (ev.category === 'economic_shock') return 'economy';
  if (ev.category === 'diplomacy' || ev.category === 'alliance_fracture') return 'diplomacy';
  if (ev.category === 'coup' || ev.category === 'assassination' || ev.category === 'formable') return 'politics';
  return 'military';
}

export const ImportantEventCardStack: React.FC<ImportantEventCardStackProps> = ({
  cards,
  onOpenCard,
  onMoveToInbox,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (cards.length === 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [cards.length]);

  if (cards.length === 0) return null;

  return (
    <div className="fixed top-14 right-3 z-25 w-[335px] max-w-[calc(100vw-1.5rem)] space-y-2.5 pointer-events-none">
      {cards.slice(0, 3).map((entry) => {
        const cat = getCategory(entry.event);
        const st = CAT_STYLES[cat];
        const total = Math.max(1000, entry.expiresAtMs - entry.createdAtMs);
        const remaining = Math.max(0, entry.expiresAtMs - nowMs);
        const pct = Math.max(0, Math.min(100, (remaining / total) * 100));
        const secLeft = Math.ceil(remaining / 1000);

        return (
          <div
            key={entry.event.instanceId}
            style={{ borderColor: `${st.accent}66` }}
            className="pointer-events-auto animate-toast-in cmd-panel rounded-[8px] overflow-hidden shadow-xl border"
          >
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <BadgeChip tone={st.tone}>{st.label} · Önemli Karar</BadgeChip>
                <span className="font-mono-num text-xs font-semibold text-[var(--text-2)]">
                  {secLeft} sn
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenCard(entry.event)}
                className="w-full text-left group space-y-1 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-[var(--text-1)] group-hover:text-[var(--gold-hi)] transition-colors line-clamp-1">
                    {entry.event.title}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[var(--gold)] shrink-0" />
                </div>
                <div className="text-xs text-[var(--text-2)] line-clamp-2 leading-snug">
                  {entry.event.subtitle}
                </div>
              </button>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <ActionButton
                  size="sm"
                  variant="primary"
                  onClick={() => onOpenCard(entry.event)}
                >
                  Karar Ver
                </ActionButton>
                <ActionButton
                  size="sm"
                  variant="secondary"
                  icon={<Inbox className="w-3.5 h-3.5" />}
                  onClick={() => onMoveToInbox(entry.event.instanceId)}
                  title="Kutuya bırak (süre dolunca varsayılan uygulanır)"
                >
                  Olaylara Al
                </ActionButton>
              </div>
            </div>

            <div className="h-[3px] w-full bg-[var(--bg-0)]">
              <div
                className="h-full transition-all duration-200"
                style={{ width: `${pct}%`, backgroundColor: st.accent }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
