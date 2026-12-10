import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRightLeft,
  Crown,
  FileWarning,
  Flag,
  Gift,
  Handshake,
  HeartHandshake,
  History,
  Route,
  Search,
  Shield,
  ShieldCheck,
  Skull,
  Swords,
} from 'lucide-react';
import type {
  ClientAction,
  DiplomacyActionType,
  GameState,
  MapDataStatic,
} from '../../../shared/types.ts';
import { COUNTRIES, COUNTRY_LIST } from '../../../shared/data/countries.ts';
import { IDEOLOGY_DETAILS } from '../../../shared/data/focusTree.ts';
import {
  calculateWarScoreBreakdown,
  computeCountryPowerBreakdown,
  evaluateDiplomaticProposal,
  formatCompact,
  getArmyTotal,
  getCountryDisplay,
  getDiplomacyActionCost,
  getRelation,
} from '../../../shared/utils/gameHelpers.ts';
import { CountryFlag } from '../CountryFlag.tsx';
import {
  ActionButton,
  BadgeChip,
  EmptyState,
  PanelShell,
  StatCard,
  SurfaceCard,
  Tooltip,
} from '../ui/index.ts';

interface DiplomacyPanelProps {
  state: GameState;
  mapData?: MapDataStatic;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onOpenPeaceModal: (targetCountryId: string) => void;
  onClose: () => void;
}

const ACCENT = '#5BA8F0';
type CountryFilter = 'all' | 'allies' | 'enemies' | 'neighbors';

function relationColor(opinion: number): string {
  if (opinion >= 25) return 'var(--ok)';
  if (opinion <= -25) return 'var(--bad)';
  return 'var(--warn)';
}

export const DiplomacyPanel: React.FC<DiplomacyPanelProps> = ({
  state,
  mapData,
  playerCountryId,
  onAction,
  onOpenPeaceModal,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<CountryFilter>('all');
  const [hoveredAction, setHoveredAction] = useState<DiplomacyActionType | null>(null);
  const [confirmSurrenderId, setConfirmSurrenderId] = useState<string | null>(null);
  const [confirmWarId, setConfirmWarId] = useState<string | null>(null);

  const availableCountries = useMemo(
    () =>
      COUNTRY_LIST.filter(
        (c) =>
          c.id !== playerCountryId &&
          state.countries[c.id] &&
          !state.countries[c.id].eliminated
      ),
    [playerCountryId, state.countries]
  );

  // Neighbor country detection via map adjacency
  const neighborCountryIds = useMemo(() => {
    const ids = new Set<string>();
    if (!mapData) return ids;
    const provMap = new Map(mapData.provinces.map((p) => [p.id, p]));
    for (const mp of mapData.provinces) {
      const owner = state.provinces[mp.id]?.controllerId;
      if (owner !== playerCountryId) continue;
      for (const nid of mp.neighbors) {
        const nOwner = state.provinces[nid]?.controllerId;
        if (nOwner && nOwner !== playerCountryId) {
          ids.add(nOwner);
        }
      }
      for (const sid of mp.seaNeighbors || []) {
        const sProv = provMap.get(sid);
        const sOwner = sProv ? state.provinces[sProv.id]?.controllerId : null;
        if (sOwner && sOwner !== playerCountryId) {
          ids.add(sOwner);
        }
      }
    }
    return ids;
  }, [mapData, state.provinces, playerCountryId]);

  const [selectedId, setSelectedId] = useState<string>(
    () => availableCountries[0]?.id || 'GER'
  );

  const myCountry = state.countries[playerCountryId];
  const targetState = state.countries[selectedId];
  const targetStatic = COUNTRIES[selectedId];
  const targetDisplay = getCountryDisplay(state, selectedId);

  const list = useMemo(() => {
    return availableCountries.filter((c) => {
      const r = getRelation(state.relations, playerCountryId, c.id);
      if (filterMode === 'allies' && !r.allied && !r.defensivePact) return false;
      if (filterMode === 'enemies' && !r.atWar && r.opinion > -25) return false;
      if (filterMode === 'neighbors' && !neighborCountryIds.has(c.id)) return false;

      if (!search.trim()) return true;
      const disp = getCountryDisplay(state, c.id);
      const q = search.toLowerCase();
      return disp.name.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    });
  }, [availableCountries, state, playerCountryId, filterMode, neighborCountryIds, search]);

  const rel = targetState ? getRelation(state.relations, playerCountryId, selectedId) : null;
  const isCountryA = rel ? rel.countryA === playerCountryId : false;
  const iGuaranteedTarget = rel ? (isCountryA ? rel.guaranteedByA : rel.guaranteedByB) : false;
  const iHaveClaim = rel ? (isCountryA ? rel.claimAB : rel.claimBA) : false;
  const hasMilitaryAccess = rel
    ? Boolean(rel.militaryAccessAB || rel.militaryAccessBA)
    : false;
  const truceLeft =
    rel?.truceUntilDay && state.day < rel.truceUntilDay ? rel.truceUntilDay - state.day : 0;

  const warBreakdown = useMemo(() => {
    if (!rel?.atWar) return null;
    return calculateWarScoreBreakdown(state, undefined, playerCountryId, selectedId);
  }, [rel?.atWar, state, playerCountryId, selectedId]);

  const capUsed = myCountry?.diplomaticCapacityUsed ?? 0;
  const capMax = myCountry?.diplomaticCapacityMax ?? 6;
  const capFull = capUsed >= capMax;

  const targetStrength = Object.values(state.armies)
    .filter((a) => a.countryId === selectedId)
    .reduce((s, a) => s + getArmyTotal(a.units), 0);
  const targetPower = computeCountryPowerBreakdown(state, selectedId);
  const targetProvinces = Object.values(state.provinces).filter(
    (p) => p.controllerId === selectedId
  ).length;

  const targetAllies = availableCountries.filter(
    (c) => c.id !== selectedId && getRelation(state.relations, selectedId, c.id).allied
  );
  const targetEnemies = availableCountries.filter(
    (c) => c.id !== selectedId && getRelation(state.relations, selectedId, c.id).atWar
  );
  const targetVassals = availableCountries.filter(
    (c) => state.countries[c.id]?.vassalOfId === selectedId
  );

  // Recent history / diplomatic feed for selected country
  const diplomaticFeed = useMemo(() => {
    const items: Array<{ id: string; day: number; title: string; detail: string; category: string }> = [];
    for (const n of state.worldNews || []) {
      if (n.primaryCountryId === selectedId || n.secondaryCountryId === selectedId) {
        items.push({
          id: `wn_${n.id}`,
          day: n.day,
          title: n.headline,
          detail: n.detail,
          category: n.category,
        });
      }
    }
    for (const g of state.notifications || []) {
      if (g.relatedCountryId === selectedId) {
        items.push({
          id: `nt_${g.id}`,
          day: g.day,
          title: g.title,
          detail: g.message,
          category: g.type,
        });
      }
    }
    return items.sort((a, b) => b.day - a.day).slice(0, 6);
  }, [state.worldNews, state.notifications, selectedId]);

  const cooldownLeft = (action: DiplomacyActionType) =>
    myCountry?.diplomacyCooldowns?.[`${action}_${selectedId}`] || 0;

  const proposalPreview = useMemo(() => {
    if (!hoveredAction || !targetState || targetState.isHuman) return null;
    if (
      ![
        'form_alliance',
        'defensive_pact',
        'non_aggression',
        'trade_agreement',
        'military_access',
        'ultimatum',
      ].includes(hoveredAction)
    ) {
      return null;
    }
    return evaluateDiplomaticProposal(state, playerCountryId, selectedId, hoveredAction);
  }, [hoveredAction, targetState, state, playerCountryId, selectedId]);

  const warCost = iHaveClaim
    ? Math.round(getDiplomacyActionCost('declare_war') * 0.5)
    : getDiplomacyActionCost('declare_war');

  const activeTreatyList: string[] = [];
  if (rel?.allied) activeTreatyList.push('İttifak');
  if (rel?.defensivePact) activeTreatyList.push('Savunma Paktı');
  if (rel?.nonAggression) activeTreatyList.push('Saldırmazlık');
  if (rel?.tradeAgreement) activeTreatyList.push('Ticaret');
  if (rel?.embargoedByA || rel?.embargoedByB) activeTreatyList.push('Ambargo Aktif');
  if (hasMilitaryAccess) activeTreatyList.push('Askerî Geçiş');
  if (iGuaranteedTarget) activeTreatyList.push('Garantimiz Altında');
  if (iHaveClaim) activeTreatyList.push('Savaş Gerekçesi (-%50 DP)');
  if (truceLeft > 0) activeTreatyList.push(`Ateşkes (${truceLeft}g)`);
  if (rel?.reparationsUntilDay && state.day <= rel.reparationsUntilDay && rel.reparationsPct) {
    activeTreatyList.push(
      `Tazminat %${rel.reparationsPct} (${rel.reparationsPayerId === playerCountryId ? 'Ödüyoruz' : 'Alıyoruz'} · ${rel.reparationsUntilDay - state.day + 1}g)`
    );
  }
  if (rel?.forcedTradeUntilDay && state.day <= rel.forcedTradeUntilDay) {
    activeTreatyList.push(`Zorunlu Ticaret (${rel.forcedTradeUntilDay - state.day + 1}g)`);
  }
  if (
    (rel?.baseRightsAUntilDay && state.day <= rel.baseRightsAUntilDay) ||
    (rel?.baseRightsBUntilDay && state.day <= rel.baseRightsBUntilDay)
  ) {
    activeTreatyList.push('Üs Hakkı');
  }

  const iEmbargoedTarget = rel ? Boolean(isCountryA ? rel.embargoedByA : rel.embargoedByB) : false;
  const anyEmbargoBetween = rel ? Boolean(rel.embargoedByA || rel.embargoedByB) : false;
  const canTransferResources =
    rel &&
    !rel.atWar &&
    !anyEmbargoBetween &&
    (rel.allied || rel.defensivePact || targetState?.vassalOfId === playerCountryId || myCountry?.vassalOfId === selectedId);

  const opinionPct = rel ? Math.max(0, Math.min(100, ((rel.opinion + 100) / 200) * 100)) : 50;

  return (
    <PanelShell
      title="Dışişleri ve Diplomasi Şubesi"
      subtitle="İttifaklar, savunma paktları, ticaret antlaşmaları, ültimatomlar ve barış müzakereleri"
      icon={<Handshake className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="İttifaklar, savunma paktları, ticaret anlaşmaları, askerî geçiş izinleri, bağımsızlık garantileri, savaş skoru ve barış antlaşmaları buradan yönetilir."
      onClose={onClose}
      widthClass="max-w-[1140px]"
    >
      <div className="space-y-4">
        {/* Top Diplomatic KPIs */}
        {myCountry && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard
              label="Diplomasi Puanı"
              value={Math.floor(myCountry.diplomacyPoints)}
              subValue={`/ ${myCountry.maxDiplomacyPoints || 200} Azami`}
              valueColor={ACCENT}
              accentColor={ACCENT}
              icon={<Handshake className="w-4 h-4" />}
            />
            <StatCard
              label="Diplomatik Kapasite"
              value={`${capUsed} / ${capMax}`}
              subValue={capFull ? 'Kapasite Dolu' : `${capMax - capUsed} Boş Yuva`}
              valueColor={capFull ? 'var(--bad)' : 'var(--text-1)'}
              accentColor={ACCENT}
              icon={<Shield className="w-4 h-4" />}
            />
            <StatCard
              label="Aktif Devletler"
              value={availableCountries.length + 1}
              subValue={`${neighborCountryIds.size} Komşu · ${targetEnemies.length} Düşman`}
              valueColor="var(--gold-hi)"
              accentColor={ACCENT}
              icon={<Crown className="w-4 h-4" />}
            />
          </div>
        )}

        {/* Two-Pane Diplomatic Workspace */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Left Country Index with Search, Filter Chips & Relation Color Bar */}
          <SurfaceCard padding="none" className="md:col-span-4 flex flex-col overflow-hidden">
            <div className="p-3 border-b border-[var(--line)] space-y-2.5 bg-[var(--bg-1)]">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-3)] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Ülke ara..."
                  className="w-full pl-9 pr-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[#5BA8F0]"
                />
              </div>

              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'all' as const, label: 'Tümü' },
                  { id: 'allies' as const, label: 'Müttefik' },
                  { id: 'enemies' as const, label: 'Düşman' },
                  { id: 'neighbors' as const, label: 'Komşu' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`py-1.5 px-1 rounded-[5px] text-xs font-semibold border transition-colors cursor-pointer ${
                      filterMode === f.id
                        ? 'bg-[#5BA8F0]/20 border-[#5BA8F0] text-[var(--text-1)]'
                        : 'bg-[var(--bg-0)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {list.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Search className="w-6 h-6" />}
                  title="Ülke Bulunamadı"
                  description="Arama veya kategori filtresine uyan aktif bir devlet bulunamadı."
                  actionLabel="Filtreyi Sıfırla"
                  onAction={() => {
                    setSearch('');
                    setFilterMode('all');
                  }}
                  accentColor={ACCENT}
                />
              </div>
            ) : (
              <div className="max-h-[58vh] overflow-y-auto p-1.5 space-y-1">
                {list.map((c) => {
                  const r = getRelation(state.relations, playerCountryId, c.id);
                  const disp = getCountryDisplay(state, c.id);
                  const active = c.id === selectedId;
                  const rowTruce = r.truceUntilDay && state.day < r.truceUntilDay ? r.truceUntilDay - state.day : 0;
                  const barColor = relationColor(r.opinion);

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(c.id);
                        setConfirmSurrenderId(null);
                        setConfirmWarId(null);
                      }}
                      className={`w-full relative flex items-center justify-between pl-3.5 pr-2.5 py-2.5 rounded-[7px] border text-left transition-all cursor-pointer overflow-hidden ${
                        active
                          ? 'bg-[var(--bg-3)] border-[#5BA8F0] text-[var(--text-1)] shadow-[0_0_0_1px_rgba(91,168,240,0.3)]'
                          : 'bg-transparent border-transparent text-[var(--text-2)] hover:bg-[var(--bg-3)]/50 hover:text-[var(--text-1)]'
                      }`}
                    >
                      {/* Red-Yellow-Green Relation Color Strip */}
                      <span
                        className="absolute left-0 top-1 bottom-1 w-1 rounded-r-full"
                        style={{ backgroundColor: barColor }}
                      />

                      <div className="flex items-center gap-2.5 min-w-0">
                        <CountryFlag countryId={c.id} state={state} className="w-7 h-4.5 shrink-0" />
                        <span className="text-[13px] font-semibold truncate">{disp.name}</span>
                      </div>

                      <div className="text-xs font-medium shrink-0 flex items-center gap-2">
                        <span className="font-mono-num text-xs font-semibold" style={{ color: barColor }}>
                          {r.opinion > 0 ? `+${r.opinion}` : r.opinion}
                        </span>
                        {state.countries[c.id]?.vassalOfId === playerCountryId ? (
                          <BadgeChip tone="gold">Vasalımız</BadgeChip>
                        ) : myCountry?.vassalOfId === c.id ? (
                          <BadgeChip tone="info">Efendimiz</BadgeChip>
                        ) : r.atWar ? (
                          <BadgeChip tone="bad">Savaşta</BadgeChip>
                        ) : rowTruce > 0 ? (
                          <BadgeChip tone="warn" className="font-mono-num">
                            Ateşkes {rowTruce}g
                          </BadgeChip>
                        ) : r.allied ? (
                          <BadgeChip tone="ok">Müttefik</BadgeChip>
                        ) : r.defensivePact ? (
                          <BadgeChip tone="info">Savunma</BadgeChip>
                        ) : r.tradeAgreement ? (
                          <BadgeChip tone="gold">Ticaret</BadgeChip>
                        ) : r.nonAggression ? (
                          <BadgeChip tone="neutral">Pakt</BadgeChip>
                        ) : (
                          <span className="text-xs text-[var(--text-3)]">Barış</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          {/* Right Diplomatic Dossier */}
          {targetState && targetStatic && rel && myCountry && (
            <SurfaceCard className="md:col-span-8 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                {/* Country Header + Relation Gauge (-100 .. +100) */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-3.5 border-b border-[var(--line)]">
                  <div className="flex items-center gap-4 min-w-0">
                    <CountryFlag countryId={targetStatic.id} state={state} className="w-16 h-10.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-2xl sm:text-[26px] font-bold uppercase tracking-wide text-[var(--text-1)] leading-none truncate">
                          {targetDisplay.name}
                        </h3>
                        <BadgeChip tone="custom" accentColor={ACCENT}>
                          {IDEOLOGY_DETAILS[targetState.ideology].name}
                        </BadgeChip>
                      </div>
                      <div className="text-[13px] text-[var(--text-2)] mt-1">
                        Lider: <strong className="text-[var(--text-1)]">{targetDisplay.leader}</strong> · {targetStatic.region}
                      </div>
                    </div>
                  </div>

                  {/* Relation Spectrum Gauge */}
                  <div className="w-full sm:w-52 shrink-0 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <BadgeChip tone={rel.atWar ? 'bad' : rel.allied ? 'ok' : 'info'}>
                        {rel.atWar ? 'Savaş Hâli' : rel.allied ? 'Müttefik' : 'Barış Hâli'}
                      </BadgeChip>
                      <span
                        className="font-mono-num font-bold text-sm"
                        style={{ color: relationColor(rel.opinion) }}
                      >
                        {rel.opinion > 0 ? `+${rel.opinion}` : rel.opinion}
                      </span>
                    </div>
                    <div className="relative h-2.5 rounded-full bg-[var(--bg-0)] border border-[var(--line)] overflow-visible">
                      <div
                        className="absolute inset-0 rounded-full opacity-75"
                        style={{
                          background: 'linear-gradient(90deg, #E5645B 0%, #F0A94A 50%, #4FCB8A 100%)',
                        }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--text-1)] border-2 border-[var(--bg-0)] shadow-md"
                        style={{ left: `${opinionPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs font-mono-num text-[var(--text-3)]">
                      <span>-100</span>
                      <span>0</span>
                      <span>+100</span>
                    </div>
                  </div>
                </div>

                {/* 4 Stat Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <StatCard
                    label="Bölge / Sanayi"
                    value={targetProvinces}
                    subValue={`${targetState.totalFactories} Fabrika`}
                    accentColor={ACCENT}
                  />
                  <Tooltip
                    content={
                      <div className="space-y-0.5 font-mono-num">
                        <div className="font-bold text-[var(--gold-hi)]">
                          Bileşik Güç: {targetPower.total} ({targetPower.tierLabel})
                        </div>
                        <div>Ordu: {targetPower.army} · Hava: {targetPower.air} · Donanma: {targetPower.navy}</div>
                        <div>Sanayi: {targetPower.industry} · Teknoloji: {targetPower.tech}</div>
                        <div>Harbe Hazırlık: %{Math.round(targetPower.readinessFactor * 100)}</div>
                      </div>
                    }
                    className="w-full"
                  >
                    <StatCard
                      label="Askerî Güç"
                      value={`${targetStrength}K`}
                      valueColor="var(--ok)"
                      subValue={`Güç: ${targetPower.total} · ${targetPower.tierLabel}`}
                      accentColor="#4FCB8A"
                      className="w-full"
                    />
                  </Tooltip>
                  <StatCard
                    label="Hazine"
                    value={formatCompact(targetState.money)}
                    valueColor="var(--gold-hi)"
                    subValue={`Nükleer: ${targetState.nukes}`}
                    accentColor="#D4AF4F"
                  />
                  <StatCard
                    label="Savaş Yorgunluğu"
                    value={`%${Math.round(targetState.society?.warWeariness || 0)}`}
                    valueColor={(targetState.society?.warWeariness || 0) >= 50 ? 'var(--bad)' : 'var(--warn)'}
                    subValue={`İstikrar %${Math.round(targetState.politics?.stability || 0)}`}
                    accentColor="#F0A94A"
                  />
                </div>

                {/* Active Treaties Chips */}
                {activeTreatyList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs uppercase tracking-wider font-semibold text-[var(--text-3)] mr-1">
                      Aktif Antlaşmalar:
                    </span>
                    {activeTreatyList.map((tr) => (
                      <BadgeChip key={tr} tone="custom" accentColor={ACCENT}>
                        {tr}
                      </BadgeChip>
                    ))}
                  </div>
                )}

                {/* Active Warscore Ledger */}
                {rel.atWar && warBreakdown && (
                  <div className="p-3.5 border border-[var(--bad)]/45 bg-[#241013] rounded-[8px] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2">
                      <span className="text-xs uppercase tracking-wider text-[var(--bad)] font-bold">
                        Savaş Skoru ve Teslimiyet Dengesi
                      </span>
                      <span
                        className="font-mono-num text-lg font-bold"
                        style={{ color: warBreakdown.scoreForA >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                      >
                        Skor: {warBreakdown.scoreForA > 0 ? `+${warBreakdown.scoreForA}` : warBreakdown.scoreForA}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-num">
                      <div>
                        <span className="text-[var(--text-3)] block">İşgal Farkı</span>
                        <span
                          className="text-sm font-bold"
                          style={{ color: warBreakdown.occupationScoreA >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                        >
                          {warBreakdown.occupationScoreA >= 0 ? `+${warBreakdown.occupationScoreA}` : warBreakdown.occupationScoreA}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-3)] block">Başkent / Muharebe</span>
                        <span className="text-sm font-bold text-[var(--text-1)]">
                          {warBreakdown.capitalScoreA >= 0 ? `+${warBreakdown.capitalScoreA}` : warBreakdown.capitalScoreA} /{' '}
                          {warBreakdown.battleScoreA >= 0 ? `+${warBreakdown.battleScoreA}` : warBreakdown.battleScoreA}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-3)] block">Kayıp Dengesi</span>
                        <span
                          className="text-sm font-bold"
                          style={{ color: warBreakdown.casualtyScoreA >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                        >
                          {warBreakdown.casualtyScoreA >= 0 ? `+${warBreakdown.casualtyScoreA}` : warBreakdown.casualtyScoreA}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-3)] block">Teslimiyet (Biz / Rakip)</span>
                        <span className="text-sm font-bold text-[var(--gold-hi)]">
                          %{warBreakdown.surrenderProgressA} / %{warBreakdown.surrenderProgressB}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Allies / Enemies / Vassals Flag Chips */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] space-y-1.5">
                    <div className="uppercase tracking-wider text-[var(--ok)] font-semibold">
                      Müttefikler ({targetAllies.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {targetAllies.length > 0 ? (
                        targetAllies.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setSelectedId(a.id)}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] bg-[var(--bg-2)] border border-[var(--line)] hover:border-[#4FCB8A] text-[var(--text-1)] cursor-pointer transition-colors"
                          >
                            <CountryFlag countryId={a.id} state={state} className="w-5 h-3.5" />
                            <span>{getCountryDisplay(state, a.id).name}</span>
                          </button>
                        ))
                      ) : (
                        <span className="text-[var(--text-3)]">Müttefik yok</span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] space-y-1.5">
                    <div className="uppercase tracking-wider text-[var(--bad)] font-semibold">
                      Düşmanlar ({targetEnemies.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {targetEnemies.length > 0 ? (
                        targetEnemies.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => setSelectedId(e.id)}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] bg-[var(--bg-2)] border border-[var(--line)] hover:border-[#E5645B] text-[var(--text-1)] cursor-pointer transition-colors"
                          >
                            <CountryFlag countryId={e.id} state={state} className="w-5 h-3.5" />
                            <span>{getCountryDisplay(state, e.id).name}</span>
                          </button>
                        ))
                      ) : (
                        <span className="text-[var(--text-3)]">Aktif savaş yok</span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] space-y-1.5">
                    <div className="uppercase tracking-wider text-[var(--gold)] font-semibold">
                      Statü & Vasallar
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {targetState.vassalOfId ? (
                        <button
                          type="button"
                          onClick={() => setSelectedId(targetState.vassalOfId!)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] bg-[var(--bg-2)] border border-[var(--line-gold)] text-[var(--gold-hi)] cursor-pointer"
                        >
                          <CountryFlag countryId={targetState.vassalOfId} state={state} className="w-5 h-3.5" />
                          <span>Efendi: {getCountryDisplay(state, targetState.vassalOfId).name}</span>
                        </button>
                      ) : targetVassals.length > 0 ? (
                        targetVassals.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedId(v.id)}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] bg-[var(--bg-2)] border border-[var(--line)] text-[var(--text-1)] cursor-pointer"
                          >
                            <CountryFlag countryId={v.id} state={state} className="w-5 h-3.5" />
                            <span>{getCountryDisplay(state, v.id).name}</span>
                          </button>
                        ))
                      ) : (
                        <span className="text-[var(--text-2)]">Bağımsız Egemen Devlet</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live AI Acceptance Evaluation */}
                {proposalPreview && (
                  <div
                    className={`px-3.5 py-2.5 border rounded-[7px] text-xs flex flex-wrap items-center justify-between gap-2 ${
                      proposalPreview.accept
                        ? 'bg-[#0F2119] border-[var(--ok)]/45 text-[var(--ok)]'
                        : 'bg-[#241013] border-[var(--bad)]/45 text-[var(--bad)]'
                    }`}
                  >
                    <span className="font-bold">
                      {proposalPreview.accept ? '✔ Kabul Bekleniyor' : '✖ Red Bekleniyor'} (Skor: {proposalPreview.score})
                    </span>
                    <span className="text-[var(--text-2)]">
                      {proposalPreview.reasons.map((r) => `${r.label} (${r.delta >= 0 ? '+' : ''}${r.delta})`).join(' · ')}
                    </span>
                  </div>
                )}

                {/* Grouped Diplomatic Command Controls */}
                <div className="space-y-3 pt-3 border-t border-[var(--line)]">
                  {!rel.atWar ? (
                    <>
                      <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-3)]">
                        Anlaşmalar ve İş Birliği
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <Tooltip content="Maliyet: 8 DP · İlişki skorunu +15 artırır (10 gün bekleme).">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            disabled={myCountry.diplomacyPoints < 8 || cooldownLeft('improve_relations') > 0}
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'improve_relations' })
                            }
                            icon={<HeartHandshake className="w-3.5 h-3.5" />}
                          >
                            {cooldownLeft('improve_relations') > 0
                              ? `İlişki (${cooldownLeft('improve_relations')}g)`
                              : 'İlişki (8 DP)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 8 DP · Günlük ticaret geliri ve karşılıklı kaynak akışı kurar.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            onMouseEnter={() => setHoveredAction('trade_agreement')}
                            onMouseLeave={() => setHoveredAction(null)}
                            disabled={
                              rel.tradeAgreement ||
                              capFull ||
                              myCountry.diplomacyPoints < 8 ||
                              cooldownLeft('trade_agreement') > 0
                            }
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'trade_agreement' })
                            }
                            icon={<ArrowRightLeft className="w-3.5 h-3.5 text-[var(--gold)]" />}
                          >
                            {rel.tradeAgreement ? 'Ticaret Var' : 'Ticaret (8 DP)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 10 DP · Saldırmazlık paktı imzalar, ani savaş riskini düşürür.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            onMouseEnter={() => setHoveredAction('non_aggression')}
                            onMouseLeave={() => setHoveredAction(null)}
                            disabled={
                              rel.nonAggression ||
                              myCountry.diplomacyPoints < 10 ||
                              cooldownLeft('non_aggression') > 0
                            }
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'non_aggression' })
                            }
                            icon={<ShieldCheck className="w-3.5 h-3.5" />}
                          >
                            {rel.nonAggression ? 'Pakt Var' : 'Saldırmazlık (10)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 12 DP · Saldırı altında ortak savunma paktı oluşturur.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            onMouseEnter={() => setHoveredAction('defensive_pact')}
                            onMouseLeave={() => setHoveredAction(null)}
                            disabled={
                              rel.defensivePact ||
                              capFull ||
                              myCountry.diplomacyPoints < 12 ||
                              cooldownLeft('defensive_pact') > 0
                            }
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'defensive_pact' })
                            }
                            icon={<Shield className="w-3.5 h-3.5" />}
                          >
                            {rel.defensivePact ? 'Savunma Var' : 'Savunma (12)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 8 DP · Ordularınızın bu ülke topraklarından geçişine izin alır.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            onMouseEnter={() => setHoveredAction('military_access')}
                            onMouseLeave={() => setHoveredAction(null)}
                            disabled={
                              hasMilitaryAccess ||
                              myCountry.diplomacyPoints < 8 ||
                              cooldownLeft('military_access') > 0
                            }
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'military_access' })
                            }
                            icon={<Route className="w-3.5 h-3.5" />}
                          >
                            {hasMilitaryAccess ? 'Geçiş Var' : 'Geçiş İzni (8)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 10 DP · Hedef devlete saldırılırsa otomatik koruma garantisi verir.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            disabled={!iGuaranteedTarget && (capFull || myCountry.diplomacyPoints < 10)}
                            onClick={() =>
                              onAction({
                                type: 'DIPLOMACY_ACTION',
                                targetCountryId: selectedId,
                                action: iGuaranteedTarget ? 'revoke_guarantee' : 'guarantee',
                              })
                            }
                            icon={<ShieldCheck className="w-3.5 h-3.5" />}
                          >
                            {iGuaranteedTarget ? 'Garantiyi Kaldır' : 'Garanti (10)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 5K Hazine · Hedefe mali destek göndererek +12 ilişki kazanır.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            accentColor={ACCENT}
                            disabled={myCountry.money < 5000}
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'send_aid' })
                            }
                            icon={<Gift className="w-3.5 h-3.5 text-[var(--ok)]" />}
                          >
                            Yardım (5K)
                          </ActionButton>
                        </Tooltip>

                        {!rel.allied ? (
                          <Tooltip content="Maliyet: 15 DP · Tam askerî ittifak kurar ve ortak cephe sağlar.">
                            <ActionButton
                              size="sm"
                              fullWidth
                              variant="primary"
                              onMouseEnter={() => setHoveredAction('form_alliance')}
                              onMouseLeave={() => setHoveredAction(null)}
                              disabled={
                                capFull ||
                                myCountry.diplomacyPoints < 15 ||
                                cooldownLeft('form_alliance') > 0
                              }
                              onClick={() =>
                                onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'form_alliance' })
                              }
                              icon={<Handshake className="w-3.5 h-3.5" />}
                            >
                              İttifak (15)
                            </ActionButton>
                          </Tooltip>
                        ) : (
                          <ActionButton
                            size="sm"
                            fullWidth
                            variant="danger"
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'break_alliance' })
                            }
                          >
                            İttifakı Boz
                          </ActionButton>
                        )}
                      </div>

                      <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-3)] pt-1">
                        Baskı ve Ültimatom
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Tooltip content="Maliyet: 8 DP · İkili ticareti keser ve hedef pazara ek prim uygular.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            disabled={
                              iEmbargoedTarget
                                ? myCountry.diplomacyPoints < 2
                                : myCountry.diplomacyPoints < 8
                            }
                            onClick={() =>
                              onAction({
                                type: 'DIPLOMACY_ACTION',
                                targetCountryId: selectedId,
                                action: iEmbargoedTarget ? 'lift_embargo' : 'embargo',
                              })
                            }
                          >
                            {iEmbargoedTarget ? 'Ambargo Kaldır (2)' : 'Ambargo (8)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 14 DP · Savaş ilanı maliyetini %50 düşüren tarihî gerekçe üretir.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            disabled={iHaveClaim || myCountry.diplomacyPoints < 14 || cooldownLeft('justify_war') > 0}
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'justify_war' })
                            }
                            icon={<FileWarning className="w-3.5 h-3.5 text-[var(--gold)]" />}
                          >
                            {iHaveClaim ? 'Gerekçe Hazır' : 'Savaş Gerekçesi (14)'}
                          </ActionButton>
                        </Tooltip>

                        <Tooltip content="Maliyet: 24 DP · Teslimiyet veya vasallık ültimatomu yollar; ret hâlinde savaş başlar.">
                          <ActionButton
                            size="sm"
                            fullWidth
                            variant="danger"
                            onMouseEnter={() => setHoveredAction('ultimatum')}
                            onMouseLeave={() => setHoveredAction(null)}
                            disabled={
                              truceLeft > 0 ||
                              myCountry.diplomacyPoints < 24 ||
                              cooldownLeft('ultimatum') > 0 ||
                              targetState.vassalOfId === playerCountryId ||
                              myCountry.vassalOfId === selectedId
                            }
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'ultimatum' })
                            }
                            icon={<AlertOctagon className="w-3.5 h-3.5" />}
                          >
                            {truceLeft > 0 ? `Ateşkes (${truceLeft}g)` : 'Ültimatom (24)'}
                          </ActionButton>
                        </Tooltip>
                      </div>

                      {/* Separate Prominent Red War Declaration Bar with Confirmation Modal */}
                      <div className="pt-2">
                        {targetState.vassalOfId === playerCountryId ? (
                          <ActionButton
                            size="md"
                            variant="primary"
                            fullWidth
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'release_vassal' })
                            }
                            icon={<Crown className="w-4 h-4" />}
                          >
                            Vasal’ı Özgür Bırak
                          </ActionButton>
                        ) : myCountry.vassalOfId === selectedId ? (
                          <ActionButton
                            size="lg"
                            variant="danger"
                            fullWidth
                            onClick={() =>
                              onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: selectedId, action: 'declare_independence' })
                            }
                            icon={<Swords className="w-5 h-5" />}
                          >
                            Bağımsızlık İlan Et (Kurtuluş Savaşı)
                          </ActionButton>
                        ) : (
                          <ActionButton
                            size="lg"
                            variant="danger"
                            fullWidth
                            disabled={truceLeft > 0 || myCountry.diplomacyPoints < warCost}
                            onClick={() => setConfirmWarId(selectedId)}
                            icon={<Swords className="w-5 h-5" />}
                            className="font-display tracking-wider text-base"
                          >
                            {truceLeft > 0
                              ? `Ateşkes Sürüyor (${truceLeft} gün)`
                              : `SAVAŞ İLAN ET (${warCost} DP)`}
                          </ActionButton>
                        )}
                      </div>

                      {canTransferResources && (
                        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]">
                          <span className="text-xs uppercase tracking-wider text-[var(--ok)] font-semibold">
                            Müttefik İkmal Sevkiyatı
                          </span>
                          <div className="flex items-center gap-1.5">
                            <ActionButton
                              size="sm"
                              disabled={(myCountry.resources?.iron ?? 0) < 25}
                              onClick={() =>
                                onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedId, iron: 25 })
                              }
                              className="font-mono-num"
                            >
                              +25 Demir
                            </ActionButton>
                            <ActionButton
                              size="sm"
                              disabled={(myCountry.resources?.oil ?? 0) < 25}
                              onClick={() =>
                                onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedId, oil: 25 })
                              }
                              className="font-mono-num"
                            >
                              +25 Petrol
                            </ActionButton>
                            <ActionButton
                              size="sm"
                              disabled={(myCountry.resources?.food ?? 0) < 25}
                              onClick={() =>
                                onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedId, food: 25 })
                              }
                              className="font-mono-num"
                            >
                              +25 Gıda
                            </ActionButton>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    (() => {
                      const callableAlliesCount = availableCountries.filter((c) => {
                        if (c.id === selectedId) return false;
                        const rAlly = getRelation(state.relations, playerCountryId, c.id);
                        const isVassal = state.countries[c.id]?.vassalOfId === playerCountryId;
                        if (!rAlly.allied && !isVassal) return false;
                        const rEnemy = getRelation(state.relations, c.id, selectedId);
                        return (
                          !rEnemy.atWar &&
                          !rEnemy.allied &&
                          !(rEnemy.truceUntilDay && state.day < rEnemy.truceUntilDay)
                        );
                      }).length;
                      const callCd = cooldownLeft('call_allies');
                      const callCost = getDiplomacyActionCost('call_allies');
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <ActionButton
                            variant="primary"
                            onClick={() => onOpenPeaceModal(selectedId)}
                            icon={<Flag className="w-4 h-4" />}
                          >
                            Barış Konferansı
                          </ActionButton>
                          <ActionButton
                            variant="secondary"
                            disabled={myCountry.diplomacyPoints < 15}
                            onClick={() =>
                              onAction({
                                type: 'DIPLOMACY_ACTION',
                                targetCountryId: selectedId,
                                action: 'propose_peace',
                                demandProvinces: false,
                              })
                            }
                          >
                            Beyaz Barış (15 DP)
                          </ActionButton>
                          <ActionButton
                            variant="secondary"
                            accentColor={ACCENT}
                            disabled={
                              callableAlliesCount === 0 ||
                              myCountry.diplomacyPoints < callCost ||
                              callCd > 0
                            }
                            onClick={() =>
                              onAction({
                                type: 'DIPLOMACY_ACTION',
                                targetCountryId: selectedId,
                                action: 'call_allies',
                              })
                            }
                            icon={<Handshake className="w-4 h-4" />}
                          >
                            {callCd > 0 ? `Çağrı (${callCd}g)` : `Müttefik Çağır (${callCost})`}
                          </ActionButton>
                          <ActionButton
                            variant="danger"
                            onClick={() => {
                              if (confirmSurrenderId === selectedId) {
                                onAction({ type: 'SURRENDER_WAR', targetCountryId: selectedId });
                                setConfirmSurrenderId(null);
                              } else {
                                setConfirmSurrenderId(selectedId);
                              }
                            }}
                            icon={<Skull className="w-4 h-4" />}
                          >
                            {confirmSurrenderId === selectedId ? 'Onayla: Teslim Ol' : 'Teslim Ol'}
                          </ActionButton>
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* Relation History & Diplomatic Event Feed */}
                <div className="pt-3 border-t border-[var(--line)] space-y-2">
                  <div className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-3)]">
                    <span className="flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#5BA8F0]" />
                      İlişki Geçmişi ve Diplomatik Olay Akışı
                    </span>
                    <span className="font-mono-num">{diplomaticFeed.length} Kayıt</span>
                  </div>
                  {diplomaticFeed.length === 0 ? (
                    <div className="px-3 py-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] text-xs text-[var(--text-2)]">
                      {targetDisplay.name} ile ilgili henüz kayda geçmiş büyük bir diplomatik olay bulunmuyor.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--line)]/60 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] max-h-36 overflow-y-auto">
                      {diplomaticFeed.map((ev) => (
                        <div key={ev.id} className="px-3 py-2 flex items-start justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--text-1)]">{ev.title}</div>
                            {ev.detail && <div className="text-[var(--text-2)] mt-0.5">{ev.detail}</div>}
                          </div>
                          <span className="font-mono-num text-[var(--text-3)] shrink-0">Gün {ev.day}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </SurfaceCard>
          )}
        </div>
      </div>

      {/* War Declaration Confirmation Modal */}
      {confirmWarId && targetStatic && (
        <div className="fixed inset-0 z-50 bg-[#05080D]/75 backdrop-blur-[3px] flex items-center justify-center p-4">
          <div className="w-full max-w-md cmd-panel rounded-[9px] p-5 space-y-4 text-[13px] animate-panel-in border border-[var(--bad)]/60">
            <div className="flex items-center gap-2.5 text-[var(--bad)] font-display text-xl font-bold uppercase tracking-wide border-b border-[var(--line)] pb-2.5">
              <Swords className="w-5 h-5 shrink-0" />
              <span>Savaş İlanı Onayı: {targetDisplay.name}</span>
            </div>
            <div className="space-y-2 text-[var(--text-2)] leading-relaxed">
              <p>
                <strong className="text-[var(--text-1)]">{targetDisplay.name}</strong> devletine karşı resmî savaş başlatmak üzeresiniz. Bu adım <strong className="text-[var(--gold-hi)] font-mono-num">{warCost} Diplomasi Puanı</strong> harcayacaktır.
              </p>
              {targetAllies.length > 0 && (
                <div className="p-2.5 rounded-[6px] bg-[#241013] border border-[var(--bad)]/40 text-xs text-[var(--bad)]">
                  Dikkat: Hedefin {targetAllies.length} müttefiki ({targetAllies.map((a) => getCountryDisplay(state, a.id).name).join(', ')}) savaşa katılabilir.
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <ActionButton size="sm" variant="secondary" onClick={() => setConfirmWarId(null)}>
                Vazgeç
              </ActionButton>
              <ActionButton
                size="sm"
                variant="danger"
                icon={<Swords className="w-4 h-4" />}
                onClick={() => {
                  onAction({ type: 'DIPLOMACY_ACTION', targetCountryId: confirmWarId, action: 'declare_war' });
                  setConfirmWarId(null);
                }}
              >
                Savaşı Başlat
              </ActionButton>
            </div>
          </div>
        </div>
      )}
    </PanelShell>
  );
};
