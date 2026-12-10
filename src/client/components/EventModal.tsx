import React, { useEffect, useState } from 'react';
import { AlertTriangle, ChevronRight, Crown, Globe, Lock, ShieldAlert, TrendingDown } from 'lucide-react';
import type { ActiveCountryEvent, DynamicEventCategory, GameState, ScenarioId } from '../../shared/types.ts';
import { formatGameDate, getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import { getAnimationPreset } from '../config/animationConfig.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { BadgeChip } from './ui/index.ts';

interface EventModalProps {
  event: ActiveCountryEvent;
  scenarioId: ScenarioId;
  state: GameState;
  onResolve: (instanceId: string, choiceId: string) => void;
}

const CATEGORY_LABELS: Record<DynamicEventCategory, { label: string; color: string }> = {
  historical: { label: 'Tarihî Dönüm Noktası', color: '#D4AF4F' },
  modern: { label: '2025 Küresel Gündem', color: '#5BA8F0' },
  crisis: { label: 'İç Siyaset Krizi', color: '#E5645B' },
  diplomacy: { label: 'Diplomatik Gelişme', color: '#4FCB8A' },
  assassination: { label: 'Suikast Girişimi', color: '#E5645B' },
  coup: { label: 'Darbe ve İktidar Krizi', color: '#E5645B' },
  alliance_fracture: { label: 'İttifak Çatlağı', color: '#F0A94A' },
  formable: { label: 'Tarihî Devlet Fermanı', color: '#F0CD73' },
  economic_shock: { label: 'Ekonomik Şok', color: '#F0A94A' },
};

function CategoryIcon({ category, color }: { category: DynamicEventCategory; color: string }) {
  const style = { color };
  if (category === 'formable') return <Crown className="w-5 h-5 shrink-0" style={style} />;
  if (category === 'assassination' || category === 'coup') {
    return <ShieldAlert className="w-5 h-5 shrink-0" style={style} />;
  }
  if (category === 'economic_shock') {
    return <TrendingDown className="w-5 h-5 shrink-0" style={style} />;
  }
  if (category === 'crisis' || category === 'alliance_fracture') {
    return <AlertTriangle className="w-5 h-5 shrink-0" style={style} />;
  }
  return <Globe className="w-5 h-5 shrink-0" style={style} />;
}

export const EventModal: React.FC<EventModalProps> = ({
  event,
  scenarioId,
  state,
  onResolve,
}) => {
  const [buttonsLocked, setButtonsLocked] = useState(true);
  const lockMs = getAnimationPreset().ui.modalSafetyLockMs || 450;

  useEffect(() => {
    setButtonsLocked(true);
    const t = window.setTimeout(() => setButtonsLocked(false), lockMs);
    return () => window.clearTimeout(t);
  }, [event.instanceId, lockMs]);

  const catMeta = CATEGORY_LABELS[event.category] || CATEGORY_LABELS.crisis;
  const relatedDisplay = event.relatedCountryId
    ? getCountryDisplay(state, event.relatedCountryId)
    : null;
  const isCritical = event.importance === 'critical';

  return (
    <div
      className="fixed inset-0 z-45 bg-[#05080D]/60 backdrop-blur-[4px] flex items-center justify-center p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="animate-panel-in relative w-full max-w-2xl cmd-panel ops-grid-bg rounded-[8px] overflow-hidden text-[var(--text-1)]"
      >
        <span className="brass-corner brass-corner-tl rounded-tl-[8px]" />
        <span className="brass-corner brass-corner-tr rounded-tr-[8px]" />
        <span className="brass-corner brass-corner-bl rounded-bl-[8px]" />
        <span className="brass-corner brass-corner-br rounded-br-[8px]" />

        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background: `linear-gradient(90deg, ${catMeta.color}, ${catMeta.color}77 50%, transparent 95%)`,
          }}
        />

        {/* Header */}
        <div
          className="px-5 py-4 border-b border-[var(--line)] space-y-2"
          style={{
            background: `linear-gradient(90deg, ${catMeta.color}1C 0%, rgba(16, 23, 34, 0.96) 55%)`,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-[var(--text-2)]">
            <div className="flex items-center gap-2 font-sans">
              <span
                className="w-8 h-8 rounded-[7px] flex items-center justify-center border shrink-0"
                style={{
                  backgroundColor: `${catMeta.color}18`,
                  borderColor: `${catMeta.color}55`,
                }}
              >
                <CategoryIcon category={event.category} color={catMeta.color} />
              </span>
              <span
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: catMeta.color }}
              >
                {catMeta.label}
              </span>
              {isCritical && <BadgeChip tone="bad">Kritik Karar</BadgeChip>}
            </div>
            <span className="px-2.5 py-0.5 rounded-[4px] bg-[var(--bg-0)] border border-[var(--line)] text-[var(--text-2)]">
              {formatGameDate(event.createdDay, scenarioId)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-bold tracking-[0.04em] uppercase text-[var(--text-1)] leading-tight">
                {event.title}
              </h3>
              <div className="text-[13px] font-medium text-[var(--gold-hi)] mt-0.5">
                {event.subtitle}
              </div>
            </div>
            {relatedDisplay && event.relatedCountryId && (
              <div className="flex items-center gap-2.5 shrink-0 px-3 py-1.5 rounded-[7px] border border-[var(--line)] bg-[var(--bg-2)]">
                <CountryFlag countryId={event.relatedCountryId} state={state} className="w-7 h-4.5" />
                <span className="text-[13px] font-semibold text-[var(--text-1)]">
                  {relatedDisplay.name}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Narrative Description & Choices */}
        <div className="px-5 py-4 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="p-4 rounded-[8px] bg-[var(--bg-2)]/75 border border-[var(--line)] text-sm text-[var(--text-1)] leading-relaxed">
            {event.description}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-widest text-[var(--text-2)]">
              <span>Devlet Kararı Seçiniz</span>
              {buttonsLocked && (
                <span className="flex items-center gap-1.5 text-[var(--gold-hi)] font-medium normal-case">
                  <Lock className="w-3.5 h-3.5" /> Yanlış tıklamayı önleme kilidi...
                </span>
              )}
            </div>

            {event.choices.map((choice, idx) => {
              const isDefault = event.defaultChoiceId === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={buttonsLocked}
                  onClick={() => onResolve(event.instanceId, choice.id)}
                  className="w-full text-left p-4 rounded-[8px] border border-[var(--line)] bg-[var(--bg-2)] hover:bg-[var(--bg-3)] hover:border-[var(--gold)] transition-all group ui-btn-feedback disabled:opacity-65 disabled:cursor-wait cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-[4px] bg-[var(--bg-0)] border border-[var(--line-gold)] text-[var(--gold-hi)]">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-bold text-[var(--text-1)] group-hover:text-[var(--gold-hi)] transition-colors">
                          {choice.label}
                        </span>
                        {isDefault && <BadgeChip tone="neutral">Varsayılan</BadgeChip>}
                      </div>
                      <p className="text-[13px] text-[var(--text-2)] leading-snug">{choice.summary}</p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[var(--text-3)] group-hover:text-[var(--gold-hi)] shrink-0 mt-0.5 transition-colors" />
                  </div>

                  {choice.effectsLabel.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-[var(--line)] flex flex-wrap items-center gap-2 text-xs font-mono-num">
                      {choice.effectsLabel.map((ef) => {
                        const isPos = ef.includes('+') || ef.includes('İttifak');
                        const isNeg =
                          ef.includes('-') ||
                          ef.includes('Savaş') ||
                          ef.includes('Diren') ||
                          ef.includes('Çök');
                        const tone =
                          isPos && !isNeg ? 'ok' : isNeg && !isPos ? 'bad' : 'gold';
                        return (
                          <BadgeChip key={ef} tone={tone}>
                            {ef}
                          </BadgeChip>
                        );
                      })}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
