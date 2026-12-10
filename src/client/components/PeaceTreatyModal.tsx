import React, { useMemo, useState } from 'react';
import { Check, AlertTriangle, RefreshCw, Handshake } from 'lucide-react';
import type {
  GameState,
  MapDataStatic,
  PeaceTreatyTerms,
  PeaceTreatyType,
} from '../../shared/types.ts';
import {
  calculatePeaceEvaluation,
  formatCompact,
  getCountryDisplay,
  getProvinceWarscoreCost,
  getWarAllies,
} from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { ActionButton, BadgeChip, PanelShell, SurfaceCard } from './ui/index.ts';

interface PeaceTreatyModalProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  targetCountryId: string;
  onSubmit: (terms: PeaceTreatyTerms) => void;
  onClose: () => void;
}

const TREATY_TYPES: Array<{ id: PeaceTreatyType; label: string }> = [
  { id: 'negotiated', label: 'Anlaşmalı Barış' },
  { id: 'white_peace', label: 'Beyaz Barış' },
  { id: 'ceasefire', label: 'Ateşkes (30g)' },
  { id: 'surrender', label: 'Teslimiyet' },
];

export const PeaceTreatyModal: React.FC<PeaceTreatyModalProps> = ({
  state,
  mapData,
  playerCountryId,
  targetCountryId,
  onSubmit,
  onClose,
}) => {
  const warAllies = useMemo(
    () => getWarAllies(state, playerCountryId, targetCountryId),
    [state, playerCountryId, targetCountryId]
  );

  const [treatyType, setTreatyType] = useState<PeaceTreatyType>('negotiated');
  const [provTab, setProvTab] = useState<'demand' | 'cede'>('demand');
  const [demandProvinceIds, setDemandProvinceIds] = useState<string[]>([]);
  const [cedeProvinceIds, setCedeProvinceIds] = useState<string[]>([]);
  const [vassalizeTarget, setVassalizeTarget] = useState(false);
  const [becomeVassal, setBecomeVassal] = useState(false);
  const [demandMoney, setDemandMoney] = useState(0);
  const [demandManpower, setDemandManpower] = useState(0);
  const [reparationsPct, setReparationsPct] = useState<0 | 10 | 20 | 30>(0);
  const [demilitarizeTarget, setDemilitarizeTarget] = useState(false);
  const [changeRegime, setChangeRegime] = useState(false);
  const [baseRights, setBaseRights] = useState(false);
  const [tradeTerms, setTradeTerms] = useState(false);
  const [includeAllies, setIncludeAllies] = useState(
    () => warAllies.sideAAllies.length > 0 || warAllies.sideBAllies.length > 0
  );

  const myCountry = state.countries[playerCountryId];
  const targetCountry = state.countries[targetCountryId];
  const targetDisp = getCountryDisplay(state, targetCountryId);
  const myDisp = getCountryDisplay(state, playerCountryId);

  const staticById = useMemo(() => new Map(mapData.provinces.map((p) => [p.id, p])), [mapData]);
  const ourCoalition = useMemo(
    () => new Set([playerCountryId, ...warAllies.sideAAllies]),
    [playerCountryId, warAllies.sideAAllies]
  );

  if (!myCountry || !targetCountry) return null;

  const targetProvinces = Object.values(state.provinces)
    .filter((p) => p.ownerId === targetCountryId)
    .sort((a, b) => {
      const occA = ourCoalition.has(a.controllerId) ? 0 : 1;
      const occB = ourCoalition.has(b.controllerId) ? 0 : 1;
      if (occA !== occB) return occA - occB;
      const sa = staticById.get(a.id);
      const sb = staticById.get(b.id);
      if (sa?.isCapital !== sb?.isCapital) return sa?.isCapital ? 1 : -1;
      return (sa?.name || a.id).localeCompare(sb?.name || b.id, 'tr');
    });

  const myProvinces = Object.values(state.provinces)
    .filter((p) => p.ownerId === playerCountryId)
    .sort((a, b) =>
      (staticById.get(a.id)?.name || a.id).localeCompare(staticById.get(b.id)?.name || b.id, 'tr')
    );

  const isStatusQuoOnly = treatyType === 'white_peace' || treatyType === 'ceasefire';
  const terms: PeaceTreatyTerms = {
    treatyType,
    demandProvinceIds: isStatusQuoOnly ? [] : demandProvinceIds,
    cedeProvinceIds: isStatusQuoOnly ? [] : cedeProvinceIds,
    vassalizeTarget: isStatusQuoOnly ? false : vassalizeTarget,
    becomeVassal: isStatusQuoOnly ? false : becomeVassal,
    demandMoney: isStatusQuoOnly ? 0 : demandMoney,
    demandManpower: isStatusQuoOnly ? 0 : demandManpower,
    reparationsPct: isStatusQuoOnly ? 0 : reparationsPct,
    demilitarizeTarget: isStatusQuoOnly ? false : demilitarizeTarget,
    changeRegime: isStatusQuoOnly ? false : changeRegime,
    baseRights: isStatusQuoOnly ? false : baseRights,
    tradeTerms: isStatusQuoOnly ? false : tradeTerms,
    truceDays: treatyType === 'ceasefire' ? 30 : treatyType === 'white_peace' ? 35 : 50,
    includeAllies,
  };

  const evalRes = calculatePeaceEvaluation(
    state,
    playerCountryId,
    targetCountryId,
    terms,
    mapData
  );
  const maxMoneyDemand = Math.max(0, Math.min(120000, Math.floor(targetCountry.money / 1000) * 1000));
  const maxManpowerDemand = Math.max(
    0,
    Math.min(35000, Math.floor(targetCountry.manpower / 1000) * 1000)
  );

  const toggleDemandProv = (pid: string) => {
    setDemandProvinceIds((prev) => {
      if (prev.includes(pid)) return prev.filter((id) => id !== pid);
      if (vassalizeTarget && prev.length + 1 >= targetProvinces.length) return prev;
      return [...prev, pid];
    });
  };

  const toggleCedeProv = (pid: string) => {
    setCedeProvinceIds((prev) => {
      if (prev.includes(pid)) return prev.filter((id) => id !== pid);
      if (prev.length + 1 >= myProvinces.length) return prev;
      return [...prev, pid];
    });
  };

  const selectOccupiedTargetProvs = () => {
    const occIds = targetProvinces
      .filter((tp) => ourCoalition.has(tp.controllerId))
      .map((p) => p.id);
    if (vassalizeTarget && occIds.length >= targetProvinces.length) {
      setDemandProvinceIds(occIds.slice(0, Math.max(0, targetProvinces.length - 1)));
    } else {
      setDemandProvinceIds(occIds);
    }
  };

  const selectAllBorderTargetProvs = () => {
    const borders = targetProvinces
      .filter((tp) => {
        const sp = staticById.get(tp.id);
        return sp?.neighbors.some((nb) => state.provinces[nb]?.controllerId === playerCountryId);
      })
      .map((p) => p.id);
    if (vassalizeTarget && borders.length >= targetProvinces.length) {
      setDemandProvinceIds(borders.slice(0, Math.max(0, targetProvinces.length - 1)));
    } else {
      setDemandProvinceIds(borders);
    }
  };

  const canAffordDip = myCountry.diplomacyPoints >= 15;
  const totalAlliesCount = warAllies.sideAAllies.length + warAllies.sideBAllies.length;

  return (
    <PanelShell
      title={`${myDisp.name} – ${targetDisp.name} Barış Konferansı`}
      subtitle="Toprak ilhakı, tazminat, vasallık ve ateşkes maddeleri"
      icon={<Handshake className="w-5 h-5" />}
      accentColor="#5BA8F0"
      helpText="Savaş Skoru ve Hedef Teslimiyeti yükseldikçe daha ağır şartlar (eyalet ilhakı, savaş tazminatı, silahsızlandırma veya vasal ilanı) kabul görür. Yapay zekâ teklifi reddettiğinde şartları yumuşatıp yeniden sunabilirsiniz."
      onClose={onClose}
      widthClass="max-w-[920px]"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-[13px] text-[var(--text-2)]">
            <CountryFlag countryId={playerCountryId} state={state} className="w-6 h-4" />
            <span>vs</span>
            <CountryFlag countryId={targetCountryId} state={state} className="w-6 h-4" />
            <span className="ml-2">
              Diplomasi Puanı:{' '}
              <strong className="font-mono-num text-[var(--gold-hi)]">
                {Math.floor(myCountry.diplomacyPoints)} DP
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <ActionButton variant="secondary" onClick={onClose}>
              Vazgeç
            </ActionButton>
            <ActionButton
              variant="primary"
              disabled={!canAffordDip}
              onClick={() => {
                onSubmit(terms);
                onClose();
              }}
            >
              Teklifi İlet (15 DP)
            </ActionButton>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Treaty Type Selector + Allies Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[var(--bg-0)] border border-[var(--line)] rounded-[7px]">
            {TREATY_TYPES.map((tt) => (
              <button
                key={tt.id}
                type="button"
                onClick={() => setTreatyType(tt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-[5px] transition-colors whitespace-nowrap cursor-pointer ${
                  treatyType === tt.id
                    ? 'bg-[var(--gold)]/20 text-[var(--gold-hi)] border border-[var(--gold)]'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)] border border-transparent'
                }`}
              >
                {tt.label}
              </button>
            ))}
          </div>

          {totalAlliesCount > 0 && (
            <button
              type="button"
              onClick={() => setIncludeAllies((v) => !v)}
              className={`px-3 py-1.5 rounded-[6px] border text-xs font-semibold transition-colors cursor-pointer ${
                includeAllies
                  ? 'bg-[#0F221A] border-[var(--ok)]/45 text-[var(--ok)]'
                  : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)]'
              }`}
            >
              Müttefikleri Dahil Et ({totalAlliesCount}): {includeAllies ? 'Açık' : 'Kapalı'}
            </button>
          )}
        </div>

        {/* Score vs Treaty Cost + Breakdown */}
        <SurfaceCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <div>
                <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-2)]">
                  Savaş Skoru
                </div>
                <div
                  className={`font-mono-num text-2xl font-bold ${
                    evalRes.warScore >= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                  }`}
                >
                  {evalRes.warScore > 0 ? `+${evalRes.warScore}` : evalRes.warScore}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-2)]">
                  Antlaşma Maliyeti
                </div>
                <div className="font-mono-num text-2xl font-bold text-[var(--gold-hi)]">
                  {evalRes.treatyCost}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-2)]">
                  Hedef Teslimiyeti
                </div>
                <div className="font-mono-num text-2xl font-bold text-[var(--text-1)]">
                  %{evalRes.breakdown.surrenderProgressB}
                </div>
              </div>
            </div>

            <div>
              {targetCountry.isHuman ? (
                <BadgeChip tone="info">İnsan Oyuncu · Teklif diplomatik kanala düşer</BadgeChip>
              ) : evalRes.decision === 'accept' ? (
                <BadgeChip tone="ok" icon={<Check className="w-3.5 h-3.5" />}>
                  Kabul Bekleniyor
                </BadgeChip>
              ) : evalRes.decision === 'counter_offer' ? (
                <BadgeChip tone="warn" icon={<RefreshCw className="w-3.5 h-3.5" />}>
                  Karşı Teklif Bekleniyor
                </BadgeChip>
              ) : (
                <BadgeChip tone="bad" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
                  Skor Yetersiz · Reddedilebilir
                </BadgeChip>
              )}
            </div>
          </div>

          <div className="pt-2.5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-2)] font-mono-num">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                İşgal:{' '}
                {evalRes.breakdown.occupationScoreA >= 0
                  ? `+${evalRes.breakdown.occupationScoreA}`
                  : evalRes.breakdown.occupationScoreA}
              </span>
              <span>
                Başkent:{' '}
                {evalRes.breakdown.capitalScoreA >= 0
                  ? `+${evalRes.breakdown.capitalScoreA}`
                  : evalRes.breakdown.capitalScoreA}
              </span>
              <span>
                Muharebe:{' '}
                {evalRes.breakdown.battleScoreA >= 0
                  ? `+${evalRes.breakdown.battleScoreA}`
                  : evalRes.breakdown.battleScoreA}
              </span>
              <span>
                Kayıp:{' '}
                {evalRes.breakdown.casualtyScoreA >= 0
                  ? `+${evalRes.breakdown.casualtyScoreA}`
                  : evalRes.breakdown.casualtyScoreA}
              </span>
            </div>
            <span className="font-sans text-[var(--text-1)]">{evalRes.summaryText}</span>
          </div>
        </SurfaceCard>

        {isStatusQuoOnly ? (
          <SurfaceCard className="text-[13px] text-[var(--text-2)] leading-relaxed">
            {treatyType === 'white_peace'
              ? 'Beyaz Barış ile karşılıklı işgal edilen tüm eyaletler hukukî sahiplerine iade edilir ve 35 günlük ateşkes ilan edilir.'
              : 'Ateşkes ile cephe hattındaki çarpışmalar durur, işgal toprakları hukukî sahiplerine döner ve 30 günlük geçici mütareke başlar.'}
          </SurfaceCard>
        ) : (
          <>
            {/* Political Subordination */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  const next = !vassalizeTarget;
                  setVassalizeTarget(next);
                  if (next) {
                    setBecomeVassal(false);
                    if (demandProvinceIds.length >= targetProvinces.length) {
                      setDemandProvinceIds((prev) =>
                        prev.slice(0, Math.max(0, targetProvinces.length - 1))
                      );
                    }
                  }
                }}
                className={`p-3.5 rounded-[8px] border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  vassalizeTarget
                    ? 'bg-[var(--gold)]/18 border-[var(--gold)]'
                    : 'bg-[var(--bg-2)] border-[var(--line)] hover:border-[var(--line-gold)]'
                }`}
              >
                <div>
                  <div className="text-[13px] font-bold text-[var(--text-1)]">
                    Hedefi Vasallaştır
                  </div>
                  <div className="text-xs text-[var(--text-2)] mt-0.5">
                    {targetDisp.name} himayenize girer (+%20 vergi ve geçiş)
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[var(--gold-hi)] shrink-0">
                  +38
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !becomeVassal;
                  setBecomeVassal(next);
                  if (next) setVassalizeTarget(false);
                }}
                className={`p-3.5 rounded-[8px] border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  becomeVassal
                    ? 'bg-[#5BA8F0]/18 border-[#5BA8F0]'
                    : 'bg-[var(--bg-2)] border-[var(--line)] hover:border-[#5BA8F0]/60'
                }`}
              >
                <div>
                  <div className="text-[13px] font-bold text-[var(--text-1)]">
                    Vasal Olmayı Kabul Et
                  </div>
                  <div className="text-xs text-[var(--text-2)] mt-0.5">
                    Savaşı sonlandırmak için {targetDisp.name} himayesine girin
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[var(--ok)] shrink-0">
                  -55
                </span>
              </button>
            </div>

            {/* Post-War Clauses Strip */}
            <div className="space-y-3 pb-3 border-b border-[var(--line)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-2)]">
                  Savaş Tazminatı (Günlük Gelirden 60 Gün)
                </span>
                <div className="flex items-center gap-1.5">
                  {([0, 10, 20, 30] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setReparationsPct(pct)}
                      className={`px-3 py-1 rounded-[5px] border text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                        reparationsPct === pct
                          ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--gold-hi)]'
                          : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]'
                      }`}
                    >
                      %{pct}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    active: demilitarizeTarget,
                    onToggle: () => setDemilitarizeTarget((v) => !v),
                    title: 'Silahsızlanma (45g)',
                    sub: 'Ordu %50 terhis + asker yasak',
                    cost: '+18',
                  },
                  {
                    active: changeRegime,
                    onToggle: () => setChangeRegime((v) => !v),
                    title: 'Rejim Değiştirme',
                    sub: 'Yönetim ideolojisini hizala',
                    cost: '+22',
                  },
                  {
                    active: baseRights,
                    onToggle: () => setBaseRights((v) => !v),
                    title: 'Üs Hakkı (60g)',
                    sub: 'Askerî geçiş ve ikmal izni',
                    cost: '+12',
                  },
                  {
                    active: tradeTerms,
                    onToggle: () => setTradeTerms((v) => !v),
                    title: 'Ticaret Şartları (60g)',
                    sub: 'Günlük zorunlu ticaret payı',
                    cost: '+12',
                  },
                ].map((clause) => (
                  <button
                    key={clause.title}
                    type="button"
                    onClick={clause.onToggle}
                    className={`p-3 rounded-[7px] border text-left transition-colors cursor-pointer ${
                      clause.active
                        ? 'bg-[var(--gold)]/18 border-[var(--gold)] text-[var(--text-1)]'
                        : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:border-[var(--line-gold)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-bold text-[var(--text-1)]">
                      <span>{clause.title}</span>
                      <span className="font-mono-num text-[var(--gold-hi)]">{clause.cost}</span>
                    </div>
                    <div className="text-xs text-[var(--text-2)] mt-1">{clause.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Lump-Sum Reparations */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3.5 border-b border-[var(--line)]">
              <SurfaceCard padding="sm" className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-1)]">Peşin Hazine Tazminatı</span>
                  <span className="font-mono-num font-bold text-[var(--gold-hi)]">
                    {formatCompact(demandMoney)} / {formatCompact(maxMoneyDemand)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxMoneyDemand}
                  step={1000}
                  value={demandMoney}
                  onChange={(e) => setDemandMoney(Number(e.target.value))}
                  className="w-full ec-slider"
                />
              </SurfaceCard>

              <SurfaceCard padding="sm" className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-1)]">İnsangücü Tazminatı</span>
                  <span className="font-mono-num font-bold text-[var(--ok)]">
                    {formatCompact(demandManpower)} / {formatCompact(maxManpowerDemand)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxManpowerDemand}
                  step={1000}
                  value={demandManpower}
                  onChange={(e) => setDemandManpower(Number(e.target.value))}
                  className="w-full ec-slider"
                />
              </SurfaceCard>
            </div>

            {/* Territorial Transfers */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)]">
                <div className="flex gap-5">
                  <button
                    type="button"
                    onClick={() => setProvTab('demand')}
                    className={`py-2 text-xs font-bold uppercase tracking-wide border-b-2 transition-colors cursor-pointer ${
                      provTab === 'demand'
                        ? 'border-[var(--gold)] text-[var(--gold-hi)]'
                        : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
                    }`}
                  >
                    Toprak İlhak Et ({demandProvinceIds.length}/{targetProvinces.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProvTab('cede')}
                    className={`py-2 text-xs font-bold uppercase tracking-wide border-b-2 transition-colors cursor-pointer ${
                      provTab === 'cede'
                        ? 'border-[var(--gold)] text-[var(--gold-hi)]'
                        : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
                    }`}
                  >
                    Toprak Ver ({cedeProvinceIds.length}/{myProvinces.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs pb-1.5">
                  {provTab === 'demand' && (
                    <>
                      <button
                        type="button"
                        onClick={selectOccupiedTargetProvs}
                        className="font-semibold text-[var(--ok)] hover:underline cursor-pointer"
                      >
                        İşgal Ettiklerimizi Seç
                      </button>
                      <button
                        type="button"
                        onClick={selectAllBorderTargetProvs}
                        className="font-semibold text-[var(--gold-hi)] hover:underline cursor-pointer"
                      >
                        Sınırları Seç
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      provTab === 'demand' ? setDemandProvinceIds([]) : setCedeProvinceIds([])
                    }
                    className="font-semibold text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                  >
                    Seçimi Temizle
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[205px] overflow-y-auto pr-1">
                {(provTab === 'demand' ? targetProvinces : myProvinces).map((prov) => {
                  const sp = staticById.get(prov.id);
                  const occupiedByUs = provTab === 'demand' && ourCoalition.has(prov.controllerId);
                  const cost =
                    provTab === 'demand'
                      ? getProvinceWarscoreCost(state, prov.id, occupiedByUs, mapData)
                      : 14;
                  const selected =
                    provTab === 'demand'
                      ? demandProvinceIds.includes(prov.id)
                      : cedeProvinceIds.includes(prov.id);
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() =>
                        provTab === 'demand' ? toggleDemandProv(prov.id) : toggleCedeProv(prov.id)
                      }
                      className={`px-3 py-2 rounded-[6px] border text-left transition-colors text-[13px] cursor-pointer ${
                        selected
                          ? provTab === 'demand'
                            ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--text-1)]'
                            : 'bg-[#5BA8F0]/20 border-[#5BA8F0] text-[var(--text-1)]'
                          : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:border-[var(--line-gold)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold truncate text-[var(--text-1)]">
                          {sp?.name || prov.id}
                        </span>
                        <span className="font-mono-num text-xs text-[var(--gold-hi)] shrink-0">
                          {cost}p{sp?.isCapital ? ' ★' : ''}
                        </span>
                      </div>
                      <div className="text-xs mt-0.5 font-mono-num flex items-center justify-between">
                        <span className="text-[var(--text-2)]">{prov.buildings.factory} Fabrika</span>
                        {provTab === 'demand' && (
                          <span className={occupiedByUs ? 'text-[var(--ok)]' : 'text-[var(--text-3)]'}>
                            {occupiedByUs ? 'İşgal -%48' : 'Sahip'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </PanelShell>
  );
};
