import React from 'react';
import { X, Crosshair, Navigation, Swords, Flag, CheckCircle2, ShieldAlert, Crown, Wrench, Anchor, HelpCircle } from 'lucide-react';
import type { BuildingType, ClientAction, GameState, MapDataStatic } from '../../shared/types.ts';
import { BUILDINGS, TERRAIN_MODIFIERS } from '../../shared/data/units.ts';
import {
  canEnterProvince,
  canPlayerSeeArmy,
  formatCompact,
  getArmyTotal,
  getCountryDisplay,
  getEffectiveBuildingLevel,
  getProvinceDisplayName,
  getProvinceRepairCost,
  getProvinceResistanceSummary,
  getProvinceStrategicValue,
  getProvinceTotalDamagedCount,
  getRelation,
  STRATEGIC_STRAIT_IDS,
} from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { ActionButton, BadgeChip, ProgressBar, SurfaceCard } from './ui/index.ts';

interface ProvinceDrawerProps {
  provinceId: string;
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string | null;
  selectedArmyId: string | null;
  onMarchSelectedArmy: (targetProvinceId: string) => void;
  onAction: (action: ClientAction) => void;
  onSelectArmy: (armyId: string) => void;
  onClose: () => void;
}

const BUILDING_LIST: BuildingType[] = [
  'factory',
  'housing',
  'road',
  'railway',
  'military_base',
  'airbase',
  'port',
  'radar',
  'nuclear_facility',
];

export const ProvinceDrawer: React.FC<ProvinceDrawerProps> = ({
  provinceId,
  state,
  mapData,
  playerCountryId,
  selectedArmyId,
  onMarchSelectedArmy,
  onAction,
  onSelectArmy,
  onClose,
}) => {
  const [tab, setTab] = React.useState<'general' | 'build'>('general');
  const [showHelp, setShowHelp] = React.useState(false);
  const mp = mapData.provinces.find((p) => p.id === provinceId);
  const ps = state.provinces[provinceId];
  if (!mp || !ps) return null;

  const ownerDisp = getCountryDisplay(state, ps.controllerId);
  const legalOwnerDisp = getCountryDisplay(state, ps.ownerId);
  const isOccupied = ps.controllerId !== ps.ownerId;
  const resSummary = getProvinceResistanceSummary(state, mapData, provinceId);
  const isMine = playerCountryId === ps.controllerId;
  const myCountry = playerCountryId ? state.countries[playerCountryId] : null;
  const myDisplay = playerCountryId ? getCountryDisplay(state, playerCountryId) : null;

  const allArmiesHere = Object.values(state.armies).filter(
    (a) => a.provinceId === provinceId && getArmyTotal(a.units) > 0
  );
  const armiesHere = allArmiesHere.filter((a) =>
    canPlayerSeeArmy(state, mapData, playerCountryId, a)
  );
  const hasHiddenArmies = allArmiesHere.length > armiesHere.length;
  const rel =
    playerCountryId && !isMine
      ? getRelation(state.relations, playerCountryId, ps.controllerId)
      : null;
  const truceLeft =
    rel?.truceUntilDay && state.day < rel.truceUntilDay ? rel.truceUntilDay - state.day : 0;
  const armedArmy = selectedArmyId ? state.armies[selectedArmyId] : null;
  const effectiveRecruitId =
    myCountry?.recruitProvinceId &&
    state.provinces[myCountry.recruitProvinceId]?.controllerId === playerCountryId
      ? myCountry.recruitProvinceId
      : playerCountryId &&
        myDisplay?.capitalProvinceId &&
        state.provinces[myDisplay.capitalProvinceId]?.controllerId === playerCountryId
      ? myDisplay.capitalProvinceId
      : null;
  const isRecruitHub = Boolean(isMine && effectiveRecruitId === provinceId);
  const canMarchHere = Boolean(
    armedArmy &&
      armedArmy.countryId === playerCountryId &&
      armedArmy.provinceId !== provinceId &&
      playerCountryId &&
      canEnterProvince(state, playerCountryId, provinceId)
  );

  const occPct = Math.round(ps.occupationProgress || 0);
  const occDisplay = ps.occupationTargetId ? getCountryDisplay(state, ps.occupationTargetId) : null;
  const activeTab = isMine ? tab : 'general';
  const totalDamaged = getProvinceTotalDamagedCount(ps);
  const repairCost = getProvinceRepairCost(ps);
  const isBlockaded = Object.values(state.seaStates || {}).some((s) =>
    s.blockadedPorts.includes(provinceId)
  );
  const supplySrcName = ps.supplySourceId
    ? mapData.provinces.find((p) => p.id === ps.supplySourceId)?.name || ps.supplySourceId
    : null;

  const terrainResLabel =
    mp.terrain === 'desert'
      ? 'Petrol'
      : mp.terrain === 'mountain' || mp.terrain === 'hills'
      ? 'Demir & Cevher'
      : 'Tahıl & Gıda';

  return (
    <div className="animate-drawer-in fixed left-15 bottom-3 z-25 w-[382px] max-w-[calc(100vw-5.5rem)] max-h-[72vh] flex flex-col cmd-panel ops-grid-bg rounded-[8px] overflow-hidden text-[var(--text-1)]">
      <span className="brass-corner brass-corner-tl rounded-tl-[8px]" />
      <span className="brass-corner brass-corner-tr rounded-tr-[8px]" />
      <span className="brass-corner brass-corner-bl rounded-bl-[8px]" />
      <span className="brass-corner brass-corner-br rounded-br-[8px]" />

      <div
        className="h-[2px] w-full shrink-0"
        style={{
          background: 'linear-gradient(90deg, var(--gold), rgba(212,175,79,0.25) 75%, transparent)',
        }}
      />

      {/* Header */}
      <div
        className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2.5 shrink-0"
        style={{
          background: 'linear-gradient(90deg, rgba(212,175,79,0.14) 0%, rgba(16,23,34,0.96) 60%)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <CountryFlag countryId={ps.controllerId} state={state} className="w-8 h-5" />
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold tracking-[0.04em] uppercase text-[var(--text-1)] leading-none truncate">
              {getProvinceDisplayName(state, mp)}{' '}
              {provinceId === ownerDisp.capitalProvinceId || mp.isCapital ? '★' : ''}
            </h3>
            <div className="text-xs text-[var(--text-2)] mt-1 truncate">
              {isOccupied
                ? `İşgalci: ${ownerDisp.name} · Sahip: ${legalOwnerDisp.name}`
                : `${ownerDisp.name} · ${TERRAIN_MODIFIERS[mp.terrain].label} (${terrainResLabel})`}
              {mp.isPort ? ' · Liman' : ''}
              {STRATEGIC_STRAIT_IDS.has(provinceId) ? ' · Kritik Geçit' : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            title="Bölge ve İnşaat Rehberi"
            className={`px-2 py-1 rounded-[5px] border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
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
        <div className="px-4 py-2.5 bg-[var(--bg-2)] border-b border-[var(--line-gold)] text-xs text-[var(--text-1)] leading-relaxed shrink-0 border-l-3 border-l-[var(--gold)]">
          Fabrikalar üretimi, Evler insan gücünü, Yollar ve Demiryolu ikmal ile birlik hızını artırır. İşgal altındaki şehirlerde direniş yükselirse garnizon atayarak düzeni koruyun.
        </div>
      )}

      {/* Tab Underline Bar */}
      {isMine && (
        <div className="px-4 bg-[var(--bg-0)] border-b border-[var(--line)] flex gap-5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`py-2.5 text-xs font-bold uppercase tracking-wide border-b-2 transition-colors cursor-pointer ${
              activeTab === 'general'
                ? 'border-[var(--gold)] text-[var(--gold-hi)]'
                : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
            }`}
          >
            Bölge Kaydı
          </button>
          <button
            type="button"
            onClick={() => setTab('build')}
            className={`py-2.5 text-xs font-bold uppercase tracking-wide border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'build'
                ? 'border-[var(--gold)] text-[var(--gold-hi)]'
                : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
            }`}
          >
            <span>İnşaat Defteri</span>
            {ps.constructions.length > 0 && (
              <span className="font-mono-num text-xs text-[var(--gold)]">
                ({ps.constructions.length})
              </span>
            )}
          </button>
        </div>
      )}

      <div className="p-4 overflow-y-auto space-y-3 text-[13px]">
        {activeTab === 'general' && (
          <>
            {/* Siege / Occupation Indicator */}
            {occDisplay && occPct > 0 && (
              <SurfaceCard padding="sm" className="border-[var(--bad)]/45 bg-[#241016]/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--bad)]">
                    Kuşatma Altında · {occDisplay.name}
                  </span>
                  <span className="font-mono-num font-bold text-[var(--gold-hi)]">%{occPct}</span>
                </div>
                <ProgressBar value={occPct} max={100} accentColor="#D4AF4F" heightClass="h-1.5" />
              </SurfaceCard>
            )}

            {/* Archival Two-Column Ledger Metrics */}
            <SurfaceCard padding="sm">
              <div className="grid grid-cols-2 divide-x divide-[var(--line)]">
                <div className="pr-3 space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[var(--text-2)]">Nüfus</span>
                    <span className="font-mono-num font-bold text-[var(--text-1)]">
                      {formatCompact(ps.population)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[var(--text-2)]">Savunma</span>
                    <span className="font-mono-num font-bold text-[var(--ok)]">
                      +{ps.defenseLevel}%
                    </span>
                  </div>
                </div>
                <div className="pl-3 space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[var(--text-2)]">Fabrika</span>
                    <span className="font-mono-num font-bold text-[var(--gold-hi)]">
                      {ps.buildings.factory}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[var(--text-2)]">İkmal</span>
                    <span className="font-mono-num font-bold text-[var(--info)]">
                      %{ps.supplyLevel}
                    </span>
                  </div>
                </div>
              </div>
            </SurfaceCard>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-2)] pb-2.5 border-b border-[var(--line)] font-mono-num">
              <span>
                Stratejik Puan:{' '}
                <strong className="text-[var(--gold-hi)]">
                  {ps.victoryPoints ?? getProvinceStrategicValue(state, mapData, provinceId)} VP
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Askerî Üs:{' '}
                <strong className="text-[var(--text-1)]">
                  {getEffectiveBuildingLevel(ps, 'military_base')}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Hava Üssü:{' '}
                <strong className="text-[var(--text-1)]">
                  {getEffectiveBuildingLevel(ps, 'airbase')}
                </strong>
              </span>
              {mp.isPort && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Liman:{' '}
                    <strong className="text-[var(--info)]">
                      {getEffectiveBuildingLevel(ps, 'port')}
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                Ulaşım:{' '}
                <strong className="text-[var(--text-1)]">
                  {getEffectiveBuildingLevel(ps, 'road') + getEffectiveBuildingLevel(ps, 'railway')}
                </strong>
              </span>
            </div>

            {/* Supply Line, Naval Blockade & Bombing Damage Summary */}
            <div className="pb-2.5 border-b border-[var(--line)] space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={
                    ps.supplyCut || ps.inSupply === false
                      ? 'text-[var(--bad)] font-semibold'
                      : 'text-[var(--ok)] font-medium'
                  }
                >
                  {ps.supplyCut || ps.inSupply === false
                    ? '⚠ İkmal Hattı Kesik (Kuşatma)'
                    : `✓ İkmal Ağı Bağlı${supplySrcName ? ` (${supplySrcName})` : ''}`}
                </span>
                {isBlockaded && (
                  <BadgeChip tone="warn" icon={<Anchor className="w-3 h-3" />}>
                    Abluka
                  </BadgeChip>
                )}
              </div>

              {totalDamaged > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[var(--warn)]">
                    Bombardıman Hasarı: <strong className="font-mono-num">{totalDamaged}</strong> yapı hasarlı
                  </span>
                  {isMine && myCountry && (
                    <ActionButton
                      size="sm"
                      variant="secondary"
                      accentColor="#D4AF4F"
                      disabled={myCountry.money < repairCost}
                      icon={<Wrench className="w-3.5 h-3.5" />}
                      onClick={() => onAction({ type: 'REPAIR_INFRASTRUCTURE', provinceId })}
                      className="font-mono-num"
                    >
                      Onar ({formatCompact(repairCost)})
                    </ActionButton>
                  )}
                </div>
              )}
            </div>

            {/* Occupied Resistance & Garrison Section */}
            {isOccupied && (
              <SurfaceCard padding="sm" className="border-[var(--warn)]/40 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--warn)] flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    İşgal Direnişi · {legalOwnerDisp.name}
                  </span>
                  <span className="font-mono-num font-bold text-[var(--bad)]">
                    %{Math.round(resSummary.resistance)}{' '}
                    <span className="text-xs text-[var(--text-2)]">
                      ({resSummary.dailyDelta >= 0 ? `+${resSummary.dailyDelta}` : resSummary.dailyDelta}/g)
                    </span>
                  </span>
                </div>

                <ProgressBar
                  value={resSummary.resistance}
                  max={100}
                  invertThresholds
                  heightClass="h-1.5"
                />

                <div className="flex items-center justify-between text-xs font-mono-num text-[var(--text-1)]">
                  <span>
                    Garnizon:{' '}
                    <strong
                      className={
                        resSummary.garrisonStrength < resSummary.recommendedGarrison
                          ? 'text-[var(--bad)]'
                          : 'text-[var(--ok)]'
                      }
                    >
                      {resSummary.garrisonStrength}K
                    </strong>{' '}
                    / Önerilen {resSummary.recommendedGarrison}K
                  </span>
                  <span className="text-[var(--text-2)]">
                    Verim %{Math.round(resSummary.productionFactor * 100)}
                  </span>
                </div>

                {resSummary.garrisonStrength === 0 && resSummary.resistance >= 25 && (
                  <div className="text-xs font-semibold text-[var(--bad)]">
                    Garnizon Yok — İsyan Riski!
                  </div>
                )}

                {resSummary.factors.length > 0 && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1.5 border-t border-[var(--line)] text-xs">
                    {resSummary.factors.map((f) => (
                      <div key={f.label} className="flex justify-between gap-1 text-[var(--text-2)]">
                        <span className="truncate">{f.label}</span>
                        <span
                          className={`font-mono-num shrink-0 font-semibold ${
                            f.delta <= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                          }`}
                        >
                          {f.delta > 0 ? `+${f.delta}` : f.delta}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {isMine && myCountry && (
                  <div className="space-y-2 pt-1.5">
                    <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-2)]">
                      İşgal Yönetim Politikası
                    </div>
                    <div className="grid grid-cols-3 divide-x divide-[var(--line)] border border-[var(--line)] rounded-[6px] overflow-hidden text-xs font-semibold">
                      {(
                        [
                          { id: 'lenient' as const, label: 'Yumuşak' },
                          { id: 'standard' as const, label: 'Standart' },
                          { id: 'exploit' as const, label: 'Sömürü' },
                        ] as const
                      ).map((pol) => {
                        const active = (ps.occupationPolicy || 'standard') === pol.id;
                        return (
                          <button
                            key={pol.id}
                            type="button"
                            onClick={() =>
                              onAction({
                                type: 'SET_OCCUPATION_POLICY',
                                provinceId,
                                policy: pol.id,
                              })
                            }
                            className={`py-1.5 px-1 transition-colors cursor-pointer ${
                              active
                                ? pol.id === 'exploit'
                                  ? 'bg-[#7F232C] text-white'
                                  : pol.id === 'lenient'
                                  ? 'bg-[#1F6A4A] text-white'
                                  : 'bg-[var(--gold)] text-[#0A0E14]'
                                : 'bg-[var(--bg-0)] text-[var(--text-2)] hover:bg-[var(--bg-3)]'
                            }`}
                          >
                            {pol.label}
                          </button>
                        );
                      })}
                    </div>
                    <ActionButton
                      size="sm"
                      fullWidth
                      variant="secondary"
                      accentColor="#D4AF4F"
                      disabled={
                        (myCountry.politics?.politicalPower ?? 0) < 10 || myCountry.money < 2500
                      }
                      onClick={() => onAction({ type: 'SUPPRESS_RESISTANCE', provinceId })}
                      className="font-mono-num"
                    >
                      Partizan Bastır (10 SG · 2.5K)
                    </ActionButton>
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* Recruit Hub & Capital Relocation Actions */}
            {isMine && myCountry && (
              <div className="space-y-2">
                {isRecruitHub ? (
                  <div className="w-full px-3 py-2 rounded-[6px] border bg-[#0F221A] border-[var(--ok)]/45 text-[var(--ok)] text-xs font-semibold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Aktif Ordu Çıkış Merkezi</span>
                  </div>
                ) : (
                  <ActionButton
                    variant="primary"
                    fullWidth
                    icon={<Flag className="w-4 h-4 shrink-0" />}
                    onClick={() => onAction({ type: 'SET_RECRUIT_PROVINCE', provinceId })}
                  >
                    Ordu Oluşturma Şehri Seç
                  </ActionButton>
                )}

                {myCountry.capitalFallen &&
                  !myCountry.capitalRelocation &&
                  provinceId !== ownerDisp.capitalProvinceId && (
                    <ActionButton
                      variant="secondary"
                      fullWidth
                      accentColor="#5BA8F0"
                      disabled={
                        (myCountry.politics?.politicalPower ?? 0) < 20 || myCountry.money < 6000
                      }
                      icon={<Crown className="w-4 h-4 text-[var(--gold-hi)] shrink-0" />}
                      onClick={() => onAction({ type: 'RELOCATE_CAPITAL', provinceId })}
                      className="font-mono-num"
                    >
                      Yeni Başkent Seç (20 SG · 6K · 5g)
                    </ActionButton>
                  )}
              </div>
            )}

            {/* Stationed Armies List */}
            <div>
              <div className="text-xs uppercase tracking-wider text-[var(--text-2)] font-bold pb-1.5 border-b border-[var(--line)]">
                Konuşlu Birlikler ({armiesHere.length})
              </div>
              {armiesHere.length === 0 ? (
                <div className="text-xs text-[var(--text-3)] py-2.5">
                  {hasHiddenArmies
                    ? 'Bölgedeki yabancı birlikler savaş sisi altında.'
                    : 'Bu bölgede konuşlu ordu yok.'}
                </div>
              ) : (
                <div className="divide-y divide-[var(--line)]/70">
                  {armiesHere.map((army) => (
                    <button
                      key={army.id}
                      type="button"
                      onClick={() => onSelectArmy(army.id)}
                      className="w-full py-2 px-1.5 hover:bg-[var(--bg-3)]/70 flex items-center justify-between text-left transition-colors rounded-[4px] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CountryFlag countryId={army.countryId} state={state} className="w-6 h-4" />
                        <span className="font-semibold text-[var(--text-1)] truncate">
                          {army.name}
                        </span>
                      </div>
                      <span className="font-mono-num font-bold text-[var(--gold-hi)] shrink-0">
                        {getArmyTotal(army.units)}K
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Construction Ledger Tab */}
        {activeTab === 'build' && isMine && myCountry && (
          <div className="space-y-3">
            {ps.constructions.length > 0 && (
              <SurfaceCard padding="sm" className="border-[var(--line-gold)] space-y-1.5">
                <div className="text-xs uppercase tracking-wider font-bold text-[var(--gold-hi)]">
                  Süren İnşaatlar
                </div>
                {ps.constructions.map((c) => (
                  <div
                    key={c.id}
                    className="flex justify-between text-xs text-[var(--text-1)] font-mono-num"
                  >
                    <span>{BUILDINGS[c.buildingType].name}</span>
                    <span className="text-[var(--gold-hi)]">{c.daysRemaining}g</span>
                  </div>
                ))}
              </SurfaceCard>
            )}

            <div className="divide-y divide-[var(--line)]/70 border-t border-[var(--line)]">
              {BUILDING_LIST.map((id) => {
                const spec = BUILDINGS[id];
                if (spec.requiresPort && !mp.isPort) return null;
                const techLocked = Boolean(
                  spec.requiredTech && !myCountry.researchedTechs.includes(spec.requiredTech)
                );
                const count = ps.buildings[id];
                const dmgCount = Math.min(count, ps.damagedBuildings?.[id] || 0);
                const oneRepairCost = dmgCount > 0 ? getProvinceRepairCost(ps, id) : 0;
                const queued = ps.constructions.filter((c) => c.buildingType === id).length;
                const maxed = count + queued >= spec.maxPerProvince;
                const canAfford = myCountry.money >= spec.cost;

                return (
                  <div
                    key={id}
                    className="py-2.5 flex items-center justify-between gap-2"
                    title={spec.description}
                  >
                    <div className="min-w-0">
                      <div className="text-[var(--text-1)] font-semibold truncate">
                        {spec.name}{' '}
                        {dmgCount > 0 && (
                          <span className="text-xs font-mono-num text-[var(--warn)]">
                            ({dmgCount} hasarlı)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-2)] font-mono-num">
                        Seviye {count}/{spec.maxPerProvince} · {spec.buildDays} gün
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {dmgCount > 0 && (
                        <ActionButton
                          size="sm"
                          variant="secondary"
                          accentColor="#D4AF4F"
                          disabled={myCountry.money < oneRepairCost}
                          onClick={() =>
                            onAction({
                              type: 'REPAIR_INFRASTRUCTURE',
                              provinceId,
                              buildingType: id,
                            })
                          }
                          className="font-mono-num"
                        >
                          Onar {formatCompact(oneRepairCost)}
                        </ActionButton>
                      )}
                      {techLocked ? (
                        <ActionButton size="sm" variant="locked" lockReason="Kilitli" />
                      ) : (
                        <ActionButton
                          size="sm"
                          variant={maxed ? 'secondary' : 'secondary'}
                          accentColor="#D4AF4F"
                          disabled={maxed || !canAfford}
                          onClick={() =>
                            onAction({
                              type: 'BUILD_STRUCTURE',
                              provinceId,
                              buildingType: id,
                            })
                          }
                          className="font-mono-num"
                        >
                          {maxed ? 'AZAMİ' : formatCompact(spec.cost)}
                        </ActionButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Direct March Shortcut */}
        {canMarchHere && armedArmy && (
          <ActionButton
            fullWidth
            variant={rel?.atWar ? 'danger' : 'secondary'}
            accentColor={rel?.atWar ? '#E5645B' : '#5BA8F0'}
            icon={<Navigation className="w-4 h-4" />}
            onClick={() => onMarchSelectedArmy(provinceId)}
          >
            {armedArmy.name} ({getArmyTotal(armedArmy.units)}K) Buraya Yürüt
          </ActionButton>
        )}

        {/* Quick Declare War */}
        {!isMine && rel && !rel.atWar && myCountry && (
          <ActionButton
            fullWidth
            variant="danger"
            disabled={myCountry.diplomacyPoints < 20 || truceLeft > 0}
            icon={<Swords className="w-4 h-4" />}
            onClick={() =>
              onAction({
                type: 'DIPLOMACY_ACTION',
                targetCountryId: ps.controllerId,
                action: 'declare_war',
              })
            }
          >
            {truceLeft > 0
              ? `Ateşkes Sürüyor (${truceLeft} gün)`
              : `${ownerDisp.name} Ülkesine Savaş İlan Et (20 DP)`}
          </ActionButton>
        )}

        {/* Nuke Launch */}
        {!isMine && rel?.atWar && myCountry && myCountry.nukes > 0 && (
          <ActionButton
            fullWidth
            variant="danger"
            icon={<Crosshair className="w-4 h-4" />}
            onClick={() => onAction({ type: 'LAUNCH_NUKE', targetProvinceId: provinceId })}
          >
            NÜKLEER SALDIRI ({myCountry.nukes} Bomba)
          </ActionButton>
        )}
      </div>
    </div>
  );
};
