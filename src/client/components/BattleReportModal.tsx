import React from 'react';
import { Award, CheckCircle2, Swords } from 'lucide-react';
import type { BattleHistoryEntry, GameState, LandUnitType } from '../../shared/types.ts';
import { LAND_UNITS } from '../../shared/data/units.ts';
import { formatGameDate, getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { ActionButton, BadgeChip, PanelShell, SurfaceCard } from './ui/index.ts';

interface BattleReportModalProps {
  entry: BattleHistoryEntry;
  state: GameState;
  onClose: () => void;
}

const UNIT_ORDER: LandUnitType[] = [
  'infantry',
  'tank',
  'antitank',
  'artillery',
  'motorized',
  'antiair',
];

export const BattleReportModal: React.FC<BattleReportModalProps> = ({
  entry,
  state,
  onClose,
}) => {
  const atkDisp = getCountryDisplay(state, entry.attackerCountryId);
  const defDisp = getCountryDisplay(state, entry.defenderCountryId);
  const winDisp = getCountryDisplay(state, entry.winnerCountryId);
  const attackerWon = entry.winnerCountryId === entry.attackerCountryId;
  const reasons =
    entry.reasons && entry.reasons.length > 0
      ? entry.reasons
      : ['Bölgedeki sayısal ve lojistik üstünlük muharebe sonucunu belirledi.'];

  return (
    <PanelShell
      title={`${entry.provinceName} Muharebe Raporu`}
      subtitle={`${formatGameDate(entry.day, state.scenarioId)} · Süre: ${entry.durationDays ?? 1} gün`}
      icon={<Swords className="w-5 h-5" />}
      accentColor="#E5645B"
      helpText="Tamamlanan muharebede verilen zayiatı ve sonucu belirleyen taktik etkenleri bu rapordan inceleyebilirsiniz."
      onClose={onClose}
      widthClass="max-w-[640px]"
    >
      <div className="space-y-4 text-[13px]">
        {/* Winner Banner */}
        <SurfaceCard className="border-[var(--line-gold)] bg-[#1A160B]/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-[var(--gold-hi)] shrink-0" />
            <CountryFlag countryId={entry.winnerCountryId} state={state} className="w-8 h-5" />
            <div>
              <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-2)]">
                Muharebe Galibi
              </div>
              <div className="text-base font-bold text-[var(--gold-hi)]">{winDisp.name}</div>
            </div>
          </div>
          <BadgeChip tone={attackerWon ? 'ok' : 'info'}>
            {attackerWon ? 'Taarruz Başarılı' : 'Savunma Hattı Tutuldu'}
          </BadgeChip>
        </SurfaceCard>

        {/* Side Casualties Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              cid: entry.attackerCountryId,
              name: atkDisp.name,
              role: 'Taarruz',
              initial: entry.attackerInitial,
              totalLoss: entry.attackerLosses,
              byUnit: entry.attackerCasualtiesByUnit,
              won: attackerWon,
            },
            {
              cid: entry.defenderCountryId,
              name: defDisp.name,
              role: 'Savunma',
              initial: entry.defenderInitial,
              totalLoss: entry.defenderLosses,
              byUnit: entry.defenderCasualtiesByUnit,
              won: !attackerWon,
            },
          ].map((side) => (
            <SurfaceCard key={side.cid} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
                <div className="flex items-center gap-2 min-w-0">
                  <CountryFlag countryId={side.cid} state={state} className="w-7 h-4.5 shrink-0" />
                  <span className="font-bold text-[var(--text-1)] truncate">
                    {side.name}{' '}
                    <span className="text-xs font-normal text-[var(--text-2)]">· {side.role}</span>
                  </span>
                </div>
                <span
                  className={`font-mono-num font-bold ${
                    side.won ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                  }`}
                >
                  -{side.totalLoss}K
                </span>
              </div>

              {side.initial !== undefined && (
                <div className="text-xs font-mono-num text-[var(--text-2)]">
                  Başlangıç Mevcudu:{' '}
                  <strong className="text-[var(--text-1)]">{side.initial}K</strong>
                </div>
              )}

              {side.byUnit && (
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs font-mono-num">
                  {UNIT_ORDER.map((ut) => {
                    const loss = side.byUnit?.[ut] || 0;
                    if (loss === 0) return null;
                    return (
                      <div key={ut} className="text-[var(--text-2)]">
                        {LAND_UNITS[ut].name.replace(' (1K)', '')}:{' '}
                        <span className="text-[var(--bad)] font-semibold">-{loss}K</span>
                      </div>
                    );
                  })}
                  {UNIT_ORDER.every((ut) => (side.byUnit?.[ut] || 0) === 0) && (
                    <div className="col-span-2 text-[var(--text-3)]">Birim kaybı yok</div>
                  )}
                </div>
              )}
            </SurfaceCard>
          ))}
        </div>

        {/* Why Won / Lost Breakdown */}
        <SurfaceCard className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-widest text-[var(--gold-hi)]">
            Sonucu Belirleyen Etkenler
          </div>
          <div className="space-y-1.5">
            {reasons.map((r, i) => (
              <div key={i} className="flex items-start gap-2 text-[13px] text-[var(--text-1)]">
                <CheckCircle2 className="w-4 h-4 text-[var(--gold)] shrink-0 mt-0.5" />
                <span>{r}</span>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <div className="pt-1 flex justify-end">
          <ActionButton variant="primary" onClick={onClose}>
            Raporu Kapat
          </ActionButton>
        </div>
      </div>
    </PanelShell>
  );
};
