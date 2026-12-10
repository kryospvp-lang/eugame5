import React, { useState } from 'react';
import { Bell, Clock, Inbox, CheckCircle2, X, ChevronRight, Scale } from 'lucide-react';
import type {
  ActiveCountryEvent,
  GameNotification,
  GameState,
  NotificationCategory,
  PeaceOffer,
  ScenarioId,
} from '../../shared/types.ts';
import { formatGameDate, getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { BadgeChip, EmptyState } from './ui/index.ts';
import type { BadgeTone } from './ui/index.ts';

export interface ExpiredEventRecord {
  id: string;
  title: string;
  category: NotificationCategory;
  appliedChoiceLabel: string;
  day: number;
}

interface EventCenterModalProps {
  state: GameState;
  scenarioId: ScenarioId;
  pendingEvents: ActiveCountryEvent[];
  pendingPeaceOffers: PeaceOffer[];
  notifications: GameNotification[];
  expiredEvents: ExpiredEventRecord[];
  onOpenEvent: (event: ActiveCountryEvent) => void;
  onOpenPeaceOffer: (offer: PeaceOffer) => void;
  onClose: () => void;
}

const CAT_BADGE: Record<NotificationCategory, { label: string; tone: BadgeTone }> = {
  economy: { label: 'Ekonomi', tone: 'warn' },
  politics: { label: 'Siyaset', tone: 'gold' },
  military: { label: 'Askerî', tone: 'bad' },
  diplomacy: { label: 'Diplomasi', tone: 'info' },
};

function inferNotifCategory(n: GameNotification): NotificationCategory {
  if (n.category) return n.category;
  if (n.type === 'war' || n.type === 'conquest' || n.type === 'nuke') return 'military';
  if (n.type === 'peace' || n.type === 'alliance') return 'diplomacy';
  return 'politics';
}

function inferEventCategory(ev: ActiveCountryEvent): NotificationCategory {
  if (ev.uiCategory) return ev.uiCategory;
  if (ev.category === 'economic_shock') return 'economy';
  if (ev.category === 'diplomacy' || ev.category === 'alliance_fracture') return 'diplomacy';
  if (ev.category === 'coup' || ev.category === 'assassination' || ev.category === 'formable') return 'politics';
  return 'military';
}

export const EventCenterModal: React.FC<EventCenterModalProps> = ({
  state,
  scenarioId,
  pendingEvents,
  pendingPeaceOffers,
  notifications,
  expiredEvents,
  onOpenEvent,
  onOpenPeaceOffer,
  onClose,
}) => {
  const pendingTotal = pendingEvents.length + pendingPeaceOffers.length;
  const [tab, setTab] = useState<'pending' | 'history' | 'expired'>(
    pendingTotal > 0 ? 'pending' : 'history'
  );

  return (
    <div className="fixed top-14 right-3 z-40 w-[410px] max-w-[calc(100vw-1.5rem)] cmd-panel ops-grid-bg border border-[var(--line-gold)] rounded-[8px] overflow-hidden shadow-2xl animate-panel-in text-[var(--text-1)]">
      <div
        className="h-[2px] w-full"
        style={{
          background: 'linear-gradient(90deg, var(--gold), rgba(212,175,79,0.25) 75%, transparent)',
        }}
      />
      <div
        className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between"
        style={{
          background: 'linear-gradient(90deg, rgba(212,175,79,0.14) 0%, rgba(16,23,34,0.96) 60%)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-[7px] bg-[var(--gold)]/15 border border-[var(--line-gold)] flex items-center justify-center text-[var(--gold-hi)]">
            <Inbox className="w-4 h-4" />
          </span>
          <span className="font-display text-lg font-bold tracking-[0.06em] uppercase text-[var(--text-1)]">
            Olay Merkezi
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Kapat"
          className="w-8 h-8 rounded-[6px] border border-[var(--line)] bg-[var(--bg-2)] hover:bg-[#9A2B36] hover:border-[#E5645B] flex items-center justify-center text-[var(--text-2)] hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-[var(--line)] bg-[var(--bg-0)] text-xs font-semibold">
        <button
          type="button"
          onClick={() => setTab('pending')}
          className={`py-2.5 px-2 border-b-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'pending'
              ? 'border-[var(--gold)] text-[var(--gold-hi)] bg-[var(--bg-2)]/70'
              : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Bekleyen</span>
          {pendingTotal > 0 && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-[var(--gold)] text-[#0A0E14] font-mono-num text-xs font-bold leading-none">
              {pendingTotal}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`py-2.5 px-2 border-b-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'history'
              ? 'border-[var(--gold)] text-[var(--gold-hi)] bg-[var(--bg-2)]/70'
              : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Geçmiş ({notifications.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('expired')}
          className={`py-2.5 px-2 border-b-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'expired'
              ? 'border-[var(--gold)] text-[var(--gold-hi)] bg-[var(--bg-2)]/70'
              : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Süresi Dolan ({expiredEvents.length})</span>
        </button>
      </div>

      {/* Content */}
      <div className="max-h-[430px] overflow-y-auto divide-y divide-[var(--line)]/70 bg-[var(--bg-1)]">
        {tab === 'pending' && (
          <>
            {pendingTotal === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Inbox className="w-6 h-6" />}
                  title="Bekleyen Karar Yok"
                  description="Şu anda karar bekleyen bir olay veya diplomatik teklif bulunmuyor."
                />
              </div>
            ) : (
              <>
                {pendingPeaceOffers.map((offer) => {
                  const sender = getCountryDisplay(state, offer.fromCountryId);
                  return (
                    <button
                      key={offer.id}
                      type="button"
                      onClick={() => onOpenPeaceOffer(offer)}
                      className="w-full text-left px-4 py-3 hover:bg-[var(--bg-3)]/70 transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <BadgeChip tone="info">Diplomasi</BadgeChip>
                          <span className="text-xs font-mono-num text-[var(--text-3)]">
                            {formatGameDate(offer.createdDay, scenarioId)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CountryFlag countryId={offer.fromCountryId} state={state} className="w-6 h-4" />
                          <span className="text-[13px] font-bold text-[var(--text-1)] truncate">
                            {sender.name} Barış Teklifi
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-xs font-bold text-[var(--gold-hi)] shrink-0">
                        <Scale className="w-4 h-4" />
                        <span>İncele</span>
                      </div>
                    </button>
                  );
                })}

                {pendingEvents.map((ev) => {
                  const cat = inferEventCategory(ev);
                  const meta = CAT_BADGE[cat];
                  return (
                    <button
                      key={ev.instanceId}
                      type="button"
                      onClick={() => onOpenEvent(ev)}
                      className="w-full text-left px-4 py-3 hover:bg-[var(--bg-3)]/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <BadgeChip tone={meta.tone}>{meta.label}</BadgeChip>
                          <span className="text-xs font-mono-num text-[var(--text-3)]">
                            {formatGameDate(ev.createdDay, scenarioId)}
                          </span>
                        </div>
                        <div className="text-[13px] font-bold text-[var(--text-1)] truncate">
                          {ev.title}
                        </div>
                        <div className="text-xs text-[var(--text-2)] truncate">{ev.subtitle}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[var(--gold)] shrink-0" />
                    </button>
                  );
                })}
              </>
            )}
          </>
        )}

        {tab === 'history' && (
          <>
            {notifications.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<CheckCircle2 className="w-6 h-6" />}
                  title="Kayıtlı Gelişme Yok"
                  description="Henüz kayıtlı gelişme veya haber bulunmuyor."
                />
              </div>
            ) : (
              notifications.slice(0, 30).map((n) => {
                const cat = inferNotifCategory(n);
                const meta = CAT_BADGE[cat];
                return (
                  <div key={n.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <BadgeChip tone={meta.tone}>{meta.label}</BadgeChip>
                      <span className="text-xs font-mono-num text-[var(--text-3)]">
                        {formatGameDate(n.day, scenarioId)}
                      </span>
                    </div>
                    <div className="text-[13px] font-bold text-[var(--text-1)]">{n.title}</div>
                    <div className="text-xs text-[var(--text-2)] leading-snug">{n.message}</div>
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === 'expired' && (
          <>
            {expiredEvents.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Clock className="w-6 h-6" />}
                  title="Süresi Dolan Olay Yok"
                  description="Süresi dolarak varsayılan seçeneği uygulanan olay yok."
                />
              </div>
            ) : (
              expiredEvents.map((exp) => {
                const meta = CAT_BADGE[exp.category] || CAT_BADGE.politics;
                return (
                  <div key={exp.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <BadgeChip tone={meta.tone}>{meta.label}</BadgeChip>
                      <span className="text-xs font-mono-num text-[var(--text-3)]">
                        {formatGameDate(exp.day, scenarioId)}
                      </span>
                    </div>
                    <div className="text-[13px] font-bold text-[var(--text-1)]">{exp.title}</div>
                    <div className="text-xs text-[var(--ok)] font-medium">
                      Otomatik uygulanan: {exp.appliedChoiceLabel}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </div>
  );
};
