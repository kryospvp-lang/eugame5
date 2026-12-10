import React, { useState } from 'react';
import { X, CornerUpLeft, Swords, Shield, AlertTriangle, HelpCircle } from 'lucide-react';
import type {
  BattleTacticalChoice,
  ClientAction,
  GameState,
  LandUnitType,
  MapDataStatic,
} from '../../shared/types.ts';
import { LAND_UNITS, TERRAIN_MODIFIERS } from '../../shared/data/units.ts';
import { getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { ActionButton, SurfaceCard } from './ui/index.ts';

interface BattleModalProps {
  battleId: string;
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId?: string | null;
  onAction?: (action: ClientAction) => void;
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

const TACTICAL_OPTIONS: {
  id: BattleTacticalChoice;
  label: string;
  effect: string;
  accent: string;
  icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
}[] = [
  {
    id: 'counterattack',
    label: 'Karşı Saldırı',
    effect: '+%26 Güç · +%18 Kayıp Riski',
    accent: '#E5645B',
    icon: Swords,
  },
  {
    id: 'hold_line',
    label: 'Mevzi Tut',
    effect: '+%26 Savunma · -%25 Kayıp',
    accent: '#5BA8F0',
    icon: Shield,
  },
  {
    id: 'tactical_retreat',
    label: 'Kontrollü Çekilme',
    effect: '-%42 Kayıp · Güvenli Çekiliş',
    accent: '#D4AF4F',
    icon: CornerUpLeft,
  },
];

export const BattleModal: React.FC<BattleModalProps> = ({
  battleId,
  state,
  mapData,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const [showHelp, setShowHelp] = useState(false);
  const battle = state.battles[battleId];
  if (!battle) return null;

  const provStatic = mapData.provinces.find((p) => p.id === battle.provinceId);
  const provName = provStatic?.name || battle.provinceId;
  const provState = state.provinces[battle.provinceId];
  const terrainLabel = provStatic ? TERRAIN_MODIFIERS[provStatic.terrain].label : 'Bölge';

  const atkDisp = getCountryDisplay(state, battle.attackerCountryId);
  const defDisp = getCountryDisplay(state, battle.defenderCountryId);

  const isPlayerAttacker = playerCountryId === battle.attackerCountryId;
  const isPlayerDefender = playerCountryId === battle.defenderCountryId;
  const isParticipant = isPlayerAttacker || isPlayerDefender;

  const currentTactical = isPlayerAttacker
    ? battle.tacticalDecision?.attackerChoice
    : isPlayerDefender
    ? battle.tacticalDecision?.defenderChoice
    : undefined;
  const lastDecisionDay = isPlayerAttacker
    ? battle.tacticalDecision?.attackerDay
    : isPlayerDefender
    ? battle.tacticalDecision?.defenderDay
    : undefined;
  const cooldownLeft =
    lastDecisionDay !== undefined ? Math.max(0, 3 - (state.day - lastDecisionDay)) : 0;

  const playerArmiesInBattle = playerCountryId
    ? [...battle.attacker.armyIds, ...battle.defender.armyIds]
        .map((id) => state.armies[id])
        .filter((a) => a && a.countryId === playerCountryId)
    : [];

  return (
    <div className="fixed inset-x-0 top-13 z-35 flex justify-center px-4 pointer-events-none">
      <div className="animate-panel-in pointer-events-auto relative w-full max-w-[720px] max-h-[calc(100vh-8rem)] overflow-y-auto cmd-panel ops-grid-bg rounded-[8px] text-[var(--text-1)]">
        <span className="brass-corner brass-corner-tl rounded-tl-[8px]" />
        <span className="brass-corner brass-corner-tr rounded-tr-[8px]" />
        <span className="brass-corner brass-corner-bl rounded-bl-[8px]" />
        <span className="brass-corner brass-corner-br rounded-br-[8px]" />

        <div className="h-[2px] w-full bg-gradient-to-r from-[#E5645B] via-[var(--gold)] to-[#E5645B]" />

        <div
          className="px-5 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2.5"
          style={{
            background: 'linear-gradient(90deg, rgba(229,100,91,0.16) 0%, rgba(16,23,34,0.96) 60%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-[8px] bg-[#E5645B]/15 border border-[#E5645B]/55 flex items-center justify-center text-[#E5645B] shrink-0">
              <Swords className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-xl font-bold text-[var(--text-1)] leading-none uppercase tracking-[0.06em] truncate">
                {provName} Muharebesi
              </h3>
              <div className="text-xs text-[var(--text-2)] mt-1 font-mono-num truncate">
                Arazi: {terrainLabel}
                {provState
                  ? ` · İstihkam: +${provState.defenseLevel}% · İkmal: %${provState.supplyLevel}`
                  : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              title="Muharebe Mekaniği Rehberi"
              className={`px-2.5 py-1 rounded-[5px] border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                showHelp
                  ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--gold-hi)]'
                  : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:border-[var(--gold)] hover:text-[var(--gold-hi)]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Bilgi</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-[6px] bg-[var(--bg-2)] border border-[var(--line)] hover:bg-[#9A2B36] hover:border-[#E5645B] text-[var(--text-2)] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showHelp && (
          <div className="px-5 py-2.5 bg-[var(--bg-2)] border-b border-[var(--line-gold)] text-[13px] text-[var(--text-1)] leading-relaxed border-l-3 border-l-[var(--gold)]">
            Muharebe dengesi %100&apos;e ulaştığında taarruz eden taraf kazanır; %0&apos;a düştüğünde savunma püskürtür. Her 3 günde bir taktik kararı vererek saldırı gücünü artırabilir, mevzide kayıpları düşürebilir veya düzenli çekilebilirsiniz.
          </div>
        )}

        <div className="p-5 space-y-4">
          {/* Tug-of-War Balance Strip */}
          <SurfaceCard className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CountryFlag countryId={battle.attackerCountryId} state={state} className="w-9 h-6" />
              <div>
                <div className="text-[13px] font-bold text-[var(--text-1)]">{atkDisp.name} · Taarruz</div>
                <div className="font-mono-num text-base font-bold text-[var(--info)]">
                  {battle.attacker.currentStrength}K{' '}
                  <span className="text-xs text-[var(--text-3)]">
                    / {battle.attacker.initialStrength}K
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 max-w-[220px]">
              <div className="h-2 rounded-full bg-[#7F232C]/80 overflow-hidden border border-[var(--line)]">
                <div
                  className="h-full bg-[var(--gold)] rounded-full transition-all duration-200"
                  style={{ width: `${Math.round(battle.progress)}%` }}
                />
              </div>
              <div className="text-center font-mono-num text-xs font-semibold text-[var(--gold-hi)] mt-1.5">
                Cephe Dengesi · %{Math.round(battle.progress)}
              </div>
            </div>

            <div className="flex items-center gap-3 text-right">
              <div>
                <div className="text-[13px] font-bold text-[var(--text-1)]">{defDisp.name} · Savunma</div>
                <div className="font-mono-num text-base font-bold text-[var(--bad)]">
                  {battle.defender.currentStrength}K{' '}
                  <span className="text-xs text-[var(--text-3)]">
                    / {battle.defender.initialStrength}K
                  </span>
                </div>
              </div>
              <CountryFlag countryId={battle.defenderCountryId} state={state} className="w-9 h-6" />
            </div>
          </SurfaceCard>

          {/* Live Mid-Battle Tactical Decision Bar */}
          {onAction && isParticipant && (
            <div className="pb-3 border-b border-[var(--line)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-widest text-[var(--gold-hi)]">
                  Muharebe Taktik Kararı
                </span>
                <span className="font-mono-num text-[var(--text-2)]">
                  {cooldownLeft > 0
                    ? `Sonraki karar: ${cooldownLeft} gün`
                    : currentTactical
                    ? `Aktif Taktik: ${
                        TACTICAL_OPTIONS.find((t) => t.id === currentTactical)?.label
                      }`
                    : 'Risk ve ödül seçin'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {TACTICAL_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isActive = currentTactical === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={cooldownLeft > 0}
                      onClick={() =>
                        onAction({
                          type: 'BATTLE_TACTICAL_CHOICE',
                          battleId: battle.id,
                          choice: opt.id,
                        })
                      }
                      style={{
                        borderColor: isActive ? opt.accent : `${opt.accent}55`,
                        backgroundColor: isActive ? `${opt.accent}24` : 'var(--bg-2)',
                      }}
                      className="px-3 py-2.5 rounded-[7px] border text-left transition-colors disabled:opacity-45 hover:bg-[var(--bg-3)] cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--text-1)]">
                        <Icon className="w-4 h-4 shrink-0" style={{ color: opt.accent }} />
                        <span>{opt.label}</span>
                      </div>
                      <div className="text-xs text-[var(--text-2)] font-mono-num mt-1">
                        {opt.effect}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Comparative Report Table */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
            {[
              { side: battle.attacker, label: 'Taarruz Etkenleri ve Zayiat' },
              { side: battle.defender, label: 'Savunma Etkenleri ve Zayiat' },
            ].map(({ side, label }, idx) => (
              <SurfaceCard key={idx} className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)] border-b border-[var(--line)] pb-1.5 flex items-center justify-between">
                  <span>{label}</span>
                  {side.tacticalLabel && (
                    <span className="text-[var(--gold-hi)] normal-case tracking-normal">
                      {side.tacticalLabel}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--text-2)] space-y-1.5">
                  <div className="flex justify-between">
                    <span>Komutan</span>
                    <span className="text-[var(--gold-hi)] font-semibold">
                      {side.commanderName || 'Yok'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono-num pt-1 text-[var(--text-1)]">
                    <span>Teknoloji: +{side.modifiers.techBonus}%</span>
                    <span>Komutan: +{side.modifiers.commanderBonus}%</span>
                    <span>
                      Arazi:{' '}
                      {side.modifiers.terrainBonus >= 0
                        ? `+${side.modifiers.terrainBonus}%`
                        : `${side.modifiers.terrainBonus}%`}
                    </span>
                    <span>Hava: +{side.modifiers.airSupport}%</span>
                    <span>İkmal: %{side.modifiers.supplyPenalty}</span>
                    {side.entrenchmentBonus ? (
                      <span className="text-[var(--ok)]">Siper: +{side.entrenchmentBonus}%</span>
                    ) : null}
                  </div>

                  {side.counterBreakdown && (
                    <div className="pt-2 border-t border-[var(--line)]/70 grid grid-cols-2 gap-x-3 gap-y-1 font-mono-num text-xs text-[var(--info)]">
                      {side.counterBreakdown.antitankBonus > 0 && (
                        <span>Anti-Tank: +{side.counterBreakdown.antitankBonus}%</span>
                      )}
                      {side.counterBreakdown.artilleryBonus > 0 && (
                        <span>Topçu Desteği: +{side.counterBreakdown.artilleryBonus}%</span>
                      )}
                      {side.counterBreakdown.armorBreakthrough > 0 && (
                        <span>Zırhlı Yarma: +{side.counterBreakdown.armorBreakthrough}%</span>
                      )}
                      {side.counterBreakdown.aaIntercept > 0 && (
                        <span>Uçaksavar: -{side.counterBreakdown.aaIntercept}% Hava</span>
                      )}
                    </div>
                  )}

                  {((side.encirclementPenalty || 0) > 0 || (side.ammoPenalty || 0) > 0) && (
                    <div className="pt-1 flex flex-wrap gap-x-3 text-xs font-mono-num text-[var(--bad)]">
                      {(side.encirclementPenalty || 0) > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" /> Kuşatma: -{side.encirclementPenalty}%
                        </span>
                      )}
                      {(side.ammoPenalty || 0) > 0 && (
                        <span>Cephane Kıtlığı: -{side.ammoPenalty}%</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t border-[var(--line)]">
                  <div className="text-xs text-[var(--bad)] font-bold uppercase tracking-wider mb-1.5">
                    Verilen Zayiat
                  </div>
                  <div className="grid grid-cols-2 gap-1 font-mono-num text-xs">
                    {UNIT_ORDER.map((ut) => {
                      const loss = side.casualties[ut];
                      if (loss === 0) return null;
                      return (
                        <div key={ut} className="text-[var(--text-2)]">
                          {LAND_UNITS[ut].name.replace(' (1K)', '')}:{' '}
                          <span className="text-[var(--bad)] font-semibold">-{loss}K</span>
                        </div>
                      );
                    })}
                    {UNIT_ORDER.every((ut) => side.casualties[ut] === 0) && (
                      <div className="col-span-2 text-[var(--text-3)]">
                        Henüz zayiat raporlanmadı
                      </div>
                    )}
                  </div>
                </div>
              </SurfaceCard>
            ))}
          </div>

          {/* Retreat Action Bar */}
          {onAction && playerArmiesInBattle.length > 0 && (
            <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-2)]">
                Cephede {playerArmiesInBattle.length} birliğiniz çarpışıyor
              </span>
              <div className="flex flex-wrap gap-2">
                {playerArmiesInBattle.map((a) => (
                  <ActionButton
                    key={a.id}
                    size="sm"
                    variant="danger"
                    icon={<CornerUpLeft className="w-3.5 h-3.5" />}
                    onClick={() => onAction({ type: 'RETREAT_ARMY', armyId: a.id })}
                  >
                    {a.name} Geri Çek
                  </ActionButton>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
