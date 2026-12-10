import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  Coins,
  Factory,
  Landmark,
  ShieldAlert,
  ShoppingCart,
  Sliders,
} from 'lucide-react';
import type {
  ClientAction,
  ConscriptionLaw,
  EconomicCrisisId,
  EconomicHistoryPoint,
  GameState,
  PolicyLevel,
  ResourceType,
} from '../../../shared/types.ts';
import {
  CONSCRIPTION_LAW_CONFIG,
  createInitialResourceMarket,
  DEFENSE_BUDGET_CONFIG,
  EDUCATION_INVEST_CONFIG,
  INFRA_INVEST_CONFIG,
  formatCompact,
  getCountryDisplay,
  getMarketTradeQuote,
  getRelation,
} from '../../../shared/utils/gameHelpers.ts';
import {
  ActionButton,
  BadgeChip,
  EmptyState,
  PanelShell,
  StatCard,
  SurfaceCard,
  TabStrip,
  Tooltip,
} from '../ui/index.ts';

interface EconomyPanelProps {
  state: GameState;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#D4AF4F';

const CRISIS_META: Record<EconomicCrisisId, { title: string; impact: string }> = {
  inflation_spike: {
    title: 'Enflasyon Dalgası',
    impact: 'Vergi verimi ve halk mutluluğu düşüyor; fiyat istikrarı gerekli.',
  },
  unemployment_crisis: {
    title: 'İşsizlik Krizi',
    impact: 'Vergi gelirleri %10 azalıyor; kamu yatırımı veya refah adımı önerilir.',
  },
  production_slump: {
    title: 'Üretim Durgunluğu',
    impact: 'Fabrika verimliliği %14 geriledi.',
  },
  trade_disruption: {
    title: 'Ticaret Kesintisi',
    impact: 'Savaş/kriz nedeniyle ticaret gelirleri %45 azaldı.',
  },
  debt_crisis: {
    title: 'Borç Sarmalı',
    impact: 'Yüksek faiz yükü ve diplomatik etki kaybı (-%15 DP).',
  },
  resource_shortage: {
    title: 'Hammadde Darboğazı',
    impact: 'Demir/Petrol kıtlığı sanayi verimini %12 düşürüyor ve tank hızını etkiliyor.',
  },
};

const POLICY_LEVELS: { id: PolicyLevel; label: string }[] = [
  { id: 'low', label: 'Düşük' },
  { id: 'medium', label: 'Orta' },
  { id: 'high', label: 'Yüksek' },
];

const TrendSvgChart: React.FC<{
  title: string;
  history: EconomicHistoryPoint[];
  series: {
    label: string;
    color: string;
    accessor: (p: EconomicHistoryPoint) => number;
    suffix?: string;
    compact?: boolean;
  }[];
}> = ({ title, history, series }) => {
  const width = 430;
  const height = 148;
  const padX = 14;
  const padY = 16;

  const { minVal, maxVal } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const pt of history) {
      for (const s of series) {
        const v = s.accessor(pt);
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { minVal: 0, maxVal: 100 };
    if (min === max) return { minVal: min - 1, maxVal: max + 1 };
    return { minVal: min, maxVal: max };
  }, [history, series]);

  const buildPath = (accessor: (p: EconomicHistoryPoint) => number) => {
    if (history.length === 0) return '';
    return history
      .map((pt, idx) => {
        const x =
          history.length === 1
            ? width / 2
            : padX + (idx / (history.length - 1)) * (width - padX * 2);
        const norm = (accessor(pt) - minVal) / Math.max(0.0001, maxVal - minVal);
        const y = height - padY - norm * (height - padY * 2);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const latest = history[history.length - 1];

  return (
    <SurfaceCard className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[13px] font-bold uppercase tracking-wide text-[var(--text-1)]">{title}</div>
        <div className="flex items-center gap-3 text-xs font-mono-num">
          {series.map((s) => {
            const val = latest ? s.accessor(latest) : 0;
            const text = s.compact ? formatCompact(val) : `${val.toFixed(1)}${s.suffix || ''}`;
            return (
              <span key={s.label} className="flex items-center gap-1.5 text-[var(--text-2)]">
                <span className="w-2.5 h-2 rounded-[3px] inline-block" style={{ backgroundColor: s.color }} />
                {s.label}: <strong className="text-[var(--text-1)]">{text}</strong>
              </span>
            );
          })}
        </div>
      </div>

      {history.length < 2 ? (
        <div className="h-[130px] flex items-center justify-center text-[13px] text-[var(--text-3)] border border-dashed border-[var(--line)] rounded-[6px] bg-[var(--bg-1)]">
          Grafik verisi her 5 oyun gününde birikmektedir...
        </div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[144px] bg-[var(--bg-0)] rounded-[6px] border border-[var(--line)]">
          {[0.25, 0.5, 0.75].map((r) => (
            <line
              key={r}
              x1={padX}
              x2={width - padX}
              y1={padY + r * (height - padY * 2)}
              y2={padY + r * (height - padY * 2)}
              stroke="rgba(42, 56, 80, 0.55)"
              strokeDasharray="3 3"
            />
          ))}
          {series.map((s) => (
            <path
              key={s.label}
              d={buildPath(s.accessor)}
              fill="none"
              stroke={s.color}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
      )}
    </SurfaceCard>
  );
};

export const EconomyPanel: React.FC<EconomyPanelProps> = ({
  state,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const [tab, setTab] = useState<'budget' | 'policies' | 'market' | 'trends'>('budget');
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const segBarRef = useRef<HTMLDivElement>(null);

  const country = state.countries[playerCountryId];
  if (!country) return null;

  const { economy, macro, policies, resources, activeCrises, economicHistory } = country;
  const occupationExpense = economy.occupationExpense || 0;
  const embargoPenalty = economy.embargoPenalty || 0;
  const activeTradeRoutes = economy.activeTradeRoutes || [];
  const market = state.resourceMarket || createInitialResourceMarket();

  const transferPartners = Object.values(state.countries).filter((c) => {
    if (c.eliminated || c.id === playerCountryId) return false;
    const r = getRelation(state.relations, playerCountryId, c.id);
    if (r.atWar || r.embargoedByA || r.embargoedByB) return false;
    return r.allied || r.defensivePact || c.vassalOfId === playerCountryId || country.vassalOfId === c.id;
  });
  const selectedTransferId =
    transferPartners.some((p) => p.id === transferTargetId)
      ? transferTargetId
      : transferPartners[0]?.id || '';

  const totalIncome = Math.max(1, economy.taxIncome + economy.consumerGoodsIncome + economy.tradeIncome);
  const totalExpense = Math.max(
    1,
    economy.armyUpkeep +
      economy.navyUpkeep +
      economy.airUpkeep +
      economy.interestExpense +
      economy.educationExpense +
      economy.infraExpense +
      occupationExpense +
      economy.otherUpkeep
  );

  const civSharePct =
    economy.totalFactories > 0
      ? Math.round((economy.civilianFactories / economy.totalFactories) * 100)
      : 50;

  // Interactive segmented bar drag -> dispatches consumer_goods weight
  const updateCivilianShareFromPointer = (clientX: number) => {
    const el = segBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0.05, Math.min(0.85, (clientX - rect.left) / Math.max(1, rect.width)));
    const otherWeight = Object.entries(country.productionAllocations || {})
      .filter(([k]) => k !== 'consumer_goods')
      .reduce((s, [, v]) => s + Math.max(0, v), 0);
    const desiredWeight =
      otherWeight > 0
        ? Math.max(0, Math.min(20, Math.round((ratio / Math.max(0.15, 1 - ratio)) * otherWeight)))
        : Math.round(ratio * 20);
    if (desiredWeight !== country.productionAllocations.consumer_goods) {
      onAction({ type: 'SET_PRODUCTION_ALLOCATION', item: 'consumer_goods', factories: desiredWeight });
    }
  };

  const treasuryHistory = economicHistory.slice(-12).map((h) => h.treasury);
  const gdpHistory = economicHistory.slice(-12).map((h) => h.gdp);
  const netHistory = economicHistory.slice(-12).map((h) => h.netIncome);
  const inflationHistory = economicHistory.slice(-12).map((h) => h.inflation);
  const unemploymentHistory = economicHistory.slice(-12).map((h) => h.unemployment);
  const stabilityHistory = economicHistory.slice(-12).map((h) => h.stability);

  const incomeItems = [
    { label: 'Vergi Gelirleri', val: economy.taxIncome, color: '#4FCB8A' },
    { label: 'Tüketim Malları (Sivil Üretim)', val: economy.consumerGoodsIncome, color: '#5BA8F0' },
    { label: 'Dış Ticaret & Limanlar', val: economy.tradeIncome, color: '#D4AF4F' },
  ];

  const expenseItems = [
    { label: 'Kara Ordusu Bakımı', val: economy.armyUpkeep, color: '#E5645B' },
    { label: 'Donanma & Hava Kuvvetleri', val: economy.navyUpkeep + economy.airUpkeep, color: '#F0A94A' },
    { label: 'Eğitim & Altyapı Yatırımları', val: economy.educationExpense + economy.infraExpense, color: '#A98BE8' },
    ...(occupationExpense > 0 ? [{ label: 'İşgal Garnizon Masrafı', val: occupationExpense, color: '#D4AF4F' }] : []),
    { label: 'Borç Faizi & Kamu Gideri', val: economy.interestExpense + economy.otherUpkeep, color: '#8391A8' },
  ];

  // Donut SVG math for Income vs Expense Balance
  const balanceSum = Math.max(1, totalIncome + totalExpense);
  const r = 34;
  const circ = 2 * Math.PI * r;
  const incLen = (totalIncome / balanceSum) * circ;
  const expLen = (totalExpense / balanceSum) * circ;

  const hasShortage =
    activeCrises.includes('resource_shortage') ||
    resources.ironNet < 0 ||
    resources.oilNet < 0 ||
    resources.foodNet < 0;

  return (
    <PanelShell
      title="Ekonomi, Maliye ve Kaynaklar"
      subtitle="Hazine yönetimi, mali politikalar, küresel hammadde pazarı ve büyüme verileri"
      icon={<Coins className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Ülkenizin bütçe dengesini, kamu borcunu, vergi/savunma/eğitim/altyapı politikalarını, stratejik hammadde stoklarını ve makroekonomik trendlerini bu merkezden yönetebilirsiniz."
      onClose={onClose}
      widthClass="max-w-[1140px]"
    >
      <div className="space-y-4">
        {/* Highlighted Resource Bottleneck / Active Crises Alert Card with Direct Solution Button */}
        {(macro.bankrupt || activeCrises.length > 0 || hasShortage) && (
          <SurfaceCard className="border-[var(--warn)]/60 bg-gradient-to-r from-[#261613] via-[#1C1611] to-[var(--bg-2)] space-y-2.5">
            {macro.bankrupt && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] pb-2 border-b border-[var(--line)]">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-[var(--bad)] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[var(--bad)]">Devlet İflası: </strong>
                    <span className="text-[var(--text-1)]">
                      Fabrika verimi -%28, araştırma hızı -%25 ve ordu morali düşüyor.
                    </span>
                  </div>
                </div>
                <ActionButton size="sm" variant="primary" onClick={() => setTab('budget')}>
                  Borç Ödemeye Git
                </ActionButton>
              </div>
            )}

            {activeCrises.map((cid) => (
              <div key={cid} className="flex flex-wrap items-center justify-between gap-2.5 text-[13px]">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[var(--warn)]">{CRISIS_META[cid].title}: </strong>
                    <span className="text-[var(--text-1)]">{CRISIS_META[cid].impact}</span>
                  </div>
                </div>
                {cid === 'resource_shortage' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {resources.ironNet < 0 && (
                      <ActionButton
                        size="sm"
                        accentColor="#4FCB8A"
                        disabled={country.money < getMarketTradeQuote(state, playerCountryId, 'iron', 'buy', 25).totalPrice}
                        onClick={() => onAction({ type: 'MARKET_TRADE', resource: 'iron', side: 'buy', amount: 25 })}
                      >
                        +25 Demir Al
                      </ActionButton>
                    )}
                    {resources.oilNet < 0 && (
                      <ActionButton
                        size="sm"
                        accentColor="#4FCB8A"
                        disabled={country.money < getMarketTradeQuote(state, playerCountryId, 'oil', 'buy', 25).totalPrice}
                        onClick={() => onAction({ type: 'MARKET_TRADE', resource: 'oil', side: 'buy', amount: 25 })}
                      >
                        +25 Petrol Al
                      </ActionButton>
                    )}
                    <ActionButton
                      size="sm"
                      variant="primary"
                      icon={<ShoppingCart className="w-3.5 h-3.5" />}
                      onClick={() => setTab('market')}
                    >
                      Pazara Git
                    </ActionButton>
                  </div>
                )}
              </div>
            ))}

            {!activeCrises.includes('resource_shortage') && hasShortage && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div className="flex items-center gap-2 text-[var(--warn)]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Günlük hammadde dengesinde eksi akış tespit edildi (
                    {[
                      resources.ironNet < 0 ? `Demir ${resources.ironNet}/g` : '',
                      resources.oilNet < 0 ? `Petrol ${resources.oilNet}/g` : '',
                      resources.foodNet < 0 ? `Gıda ${resources.foodNet}/g` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    ).
                  </span>
                </div>
                <ActionButton
                  size="sm"
                  variant="secondary"
                  accentColor={ACCENT}
                  icon={<ShoppingCart className="w-3.5 h-3.5" />}
                  onClick={() => setTab('market')}
                >
                  Hammadde Pazarını Aç
                </ActionButton>
              </div>
            )}
          </SurfaceCard>
        )}

        {/* Top 6 Macro StatCards with Sparklines */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <StatCard
            label="Hazine"
            value={formatCompact(country.money)}
            valueColor="var(--gold-hi)"
            delta={economy.netIncome}
            deltaLabel={`${economy.netIncome >= 0 ? '+' : ''}${formatCompact(economy.netIncome)}/g`}
            sparkline={treasuryHistory}
            accentColor={ACCENT}
          />
          <StatCard
            label="GSYH (GDP)"
            value={formatCompact(macro.gdp)}
            subValue="Ekonomi Hacmi"
            sparkline={gdpHistory}
            accentColor="#5BA8F0"
          />
          <StatCard
            label="Kamu Borcu"
            value={formatCompact(macro.debt)}
            valueColor={macro.debt > 0 ? 'var(--bad)' : 'var(--ok)'}
            subValue={macro.debt > 0 ? `Faiz -${formatCompact(economy.interestExpense)}/g` : 'Borçsuz'}
            sparkline={netHistory}
            accentColor="#E5645B"
          />
          <StatCard
            label="Enflasyon"
            value={`%${macro.inflation.toFixed(1)}`}
            valueColor={macro.inflation >= 12 ? 'var(--warn)' : 'var(--text-1)'}
            subValue={macro.inflation >= 12 ? 'Yüksek Baskı' : 'Dengeli'}
            sparkline={inflationHistory}
            accentColor="#F0A94A"
          />
          <StatCard
            label="İşsizlik"
            value={`%${macro.unemployment.toFixed(1)}`}
            valueColor={macro.unemployment >= 12 ? 'var(--warn)' : 'var(--ok)'}
            subValue={`İstihdam %${Math.max(0, 100 - Math.round(macro.unemployment))}`}
            sparkline={unemploymentHistory}
            accentColor="#4FCB8A"
          />
          <StatCard
            label="Sanayi Verimi"
            value={`%${economy.factoryEfficiency}`}
            valueColor={economy.factoryEfficiency >= 95 ? 'var(--ok)' : 'var(--gold-hi)'}
            subValue={`${economy.totalFactories} Fabrika`}
            sparkline={stabilityHistory}
            accentColor={ACCENT}
          />
        </div>

        {/* Tabs */}
        <TabStrip
          tabs={[
            { id: 'budget', label: 'Bütçe ve Borç', icon: <Landmark className="w-4 h-4" /> },
            { id: 'policies', label: 'Politikalar ve Kaynaklar', icon: <Sliders className="w-4 h-4" /> },
            {
              id: 'market',
              label: 'Pazar ve Ticaret',
              icon: <ShoppingCart className="w-4 h-4" />,
              badge: activeTradeRoutes.length,
            },
            {
              id: 'trends',
              label: 'Trendler',
              icon: <BarChart3 className="w-4 h-4" />,
              badge: economicHistory.length,
            },
          ]}
          activeTab={tab}
          onChange={setTab}
          accentColor={ACCENT}
        />

        {/* TAB 1: BUDGET, DONUT BALANCE & DRAGGABLE INDUSTRIAL SEGMENT BAR */}
        {tab === 'budget' && (
          <div className="space-y-4">
            {macro.debt > 0 && (
              <SurfaceCard className="border-[var(--bad)]/40 bg-[#241013]/85 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-bold text-[var(--text-1)] flex items-center gap-2">
                    <Coins className="w-4 h-4 text-[var(--bad)]" />
                    Kamu Borcu Ödeme ({formatCompact(macro.debt)} · Faiz: -{formatCompact(economy.interestExpense)}/gün)
                  </div>
                  <div className="text-xs text-[var(--text-2)] mt-0.5">
                    Borç azaltımı günlük faiz yükünü siler ve enflasyonu düşürür.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {[
                    { label: '%25 Öde', amt: Math.ceil(macro.debt * 0.25) },
                    { label: '%50 Öde', amt: Math.ceil(macro.debt * 0.5) },
                    { label: 'Tamamını Öde', amt: Math.ceil(macro.debt) },
                  ].map((opt) => (
                    <ActionButton
                      key={opt.label}
                      size="sm"
                      accentColor="#4FCB8A"
                      disabled={country.money < Math.min(opt.amt, macro.debt) || country.money <= 0}
                      onClick={() => onAction({ type: 'PAY_DEBT', amount: opt.amt })}
                      className="font-mono-num"
                    >
                      {opt.label}
                    </ActionButton>
                  ))}
                </div>
              </SurfaceCard>
            )}

            {/* Side-by-Side Income/Expense Bar Charts + SVG Donut Balance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <SurfaceCard className="lg:col-span-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-2)]">
                    Günlük Bütçe Dengesi
                  </span>
                  <BadgeChip tone={economy.netIncome >= 0 ? 'ok' : 'bad'} className="font-mono-num">
                    {economy.netIncome >= 0 ? '+' : ''}
                    {formatCompact(economy.netIncome)}/g
                  </BadgeChip>
                </div>

                <div className="flex items-center gap-4">
                  <svg viewBox="0 0 92 92" className="w-24 h-24 shrink-0 -rotate-90">
                    <circle cx="46" cy="46" r={r} fill="none" stroke="var(--bg-0)" strokeWidth="11" />
                    <circle
                      cx="46"
                      cy="46"
                      r={r}
                      fill="none"
                      stroke="#4FCB8A"
                      strokeWidth="11"
                      strokeDasharray={`${incLen} ${circ}`}
                      strokeDashoffset="0"
                    />
                    <circle
                      cx="46"
                      cy="46"
                      r={r}
                      fill="none"
                      stroke="#E5645B"
                      strokeWidth="11"
                      strokeDasharray={`${expLen} ${circ}`}
                      strokeDashoffset={-incLen}
                    />
                  </svg>

                  <div className="space-y-2 flex-1 min-w-0 text-xs">
                    <div>
                      <div className="text-[var(--text-3)]">Toplam Gelir</div>
                      <div className="font-mono-num text-base font-bold text-[var(--ok)]">
                        +{formatCompact(totalIncome)} (%{Math.round((totalIncome / balanceSum) * 100)})
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--text-3)]">Toplam Gider</div>
                      <div className="font-mono-num text-base font-bold text-[var(--bad)]">
                        -{formatCompact(totalExpense)} (%{Math.round((totalExpense / balanceSum) * 100)})
                      </div>
                    </div>
                  </div>
                </div>
              </SurfaceCard>

              <SurfaceCard className="lg:col-span-4 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                  <span className="font-bold text-[var(--ok)] uppercase tracking-wider text-xs">
                    Gelir Kalemleri
                  </span>
                  <span className="font-mono-num font-bold text-[var(--ok)] text-base">
                    +{formatCompact(totalIncome)}
                  </span>
                </div>
                {incomeItems.map((it) => {
                  const pct = Math.round((it.val / totalIncome) * 100);
                  return (
                    <div key={it.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-2)]">{it.label}</span>
                        <span className="font-mono-num font-semibold text-[var(--text-1)]">
                          +{formatCompact(it.val)} <span className="text-[var(--text-3)]">(%{pct})</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-0)] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: it.color }} />
                      </div>
                    </div>
                  );
                })}
                {embargoPenalty > 0 && (
                  <div className="flex justify-between text-xs text-[var(--warn)] pt-1">
                    <span>Aktif Ambargo Ticaret Kaybı</span>
                    <span className="font-mono-num font-semibold">-{formatCompact(Math.round(embargoPenalty * 0.4))}</span>
                  </div>
                )}
              </SurfaceCard>

              <SurfaceCard className="lg:col-span-4 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                  <span className="font-bold text-[var(--bad)] uppercase tracking-wider text-xs">
                    Gider Kalemleri
                  </span>
                  <span className="font-mono-num font-bold text-[var(--bad)] text-base">
                    -{formatCompact(totalExpense)}
                  </span>
                </div>
                {expenseItems.map((it) => {
                  const pct = Math.round((it.val / totalExpense) * 100);
                  return (
                    <div key={it.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-2)]">{it.label}</span>
                        <span className="font-mono-num font-semibold text-[var(--text-1)]">
                          -{formatCompact(it.val)} <span className="text-[var(--text-3)]">(%{pct})</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-0)] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: it.color }} />
                      </div>
                    </div>
                  );
                })}
              </SurfaceCard>
            </div>

            {/* Draggable Segmented Industrial Distribution Bar */}
            <SurfaceCard className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2 text-[13px]">
                <div className="flex items-center gap-2 font-bold text-[var(--text-1)]">
                  <Factory className="w-4 h-4 text-[var(--gold)]" />
                  Sanayi Dağılımı ({economy.totalFactories} Toplam Fabrika)
                  <span className="text-xs font-normal text-[var(--text-3)]">
                    · Çubuğu sürükleyerek sivil/askerî oranı değiştirin
                  </span>
                </div>
                <div className="flex items-center gap-4 font-mono-num text-xs">
                  <span className="text-[var(--info)]">Sivil (Tüketim): {economy.civilianFactories} (%{civSharePct})</span>
                  <span className="text-[var(--gold-hi)]">Askerî Üretim: {economy.militaryFactories} (%{100 - civSharePct})</span>
                </div>
              </div>

              <Tooltip content="Sürükleyerek tüketim malları (sivil vergi geliri) ile askerî fabrika ağırlığını ayarlayın.">
                <div
                  ref={segBarRef}
                  onPointerDown={(e) => {
                    setIsDraggingBar(true);
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    updateCivilianShareFromPointer(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (isDraggingBar) updateCivilianShareFromPointer(e.clientX);
                  }}
                  onPointerUp={() => setIsDraggingBar(false)}
                  className="relative h-6 w-full rounded-[7px] bg-[var(--bg-0)] border border-[var(--line)] overflow-hidden flex cursor-ew-resize select-none"
                >
                  <div
                    className="h-full bg-[#5BA8F0] transition-all duration-100 flex items-center pl-3 text-xs font-mono-num font-bold text-[#0A0E14]"
                    style={{ width: `${civSharePct}%` }}
                  >
                    {civSharePct >= 18 && `Sivil %${civSharePct}`}
                  </div>
                  <div
                    className="h-full bg-[var(--gold)] transition-all duration-100 flex items-center justify-end pr-3 text-xs font-mono-num font-bold text-[#0A0E14]"
                    style={{ width: `${100 - civSharePct}%` }}
                  >
                    {100 - civSharePct >= 18 && `Askerî %${100 - civSharePct}`}
                  </div>
                  <div
                    className="absolute top-0 bottom-0 w-1.5 bg-[var(--text-1)] shadow-[0_0_8px_rgba(255,255,255,0.8)] -translate-x-1/2 pointer-events-none"
                    style={{ left: `${civSharePct}%` }}
                  />
                </div>
              </Tooltip>
            </SurfaceCard>
          </div>
        )}

        {/* TAB 2: POLICIES & STRATEGIC RESOURCES */}
        {tab === 'policies' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                label="Demir ve Çelik"
                value={Math.round(resources.iron)}
                delta={resources.ironNet}
                deltaLabel={`${resources.ironNet >= 0 ? '+' : ''}${resources.ironNet}/g`}
                accentColor={ACCENT}
              />
              <StatCard
                label="Petrol ve Yakıt"
                value={Math.round(resources.oil)}
                valueColor="var(--gold-hi)"
                delta={resources.oilNet}
                deltaLabel={`${resources.oilNet >= 0 ? '+' : ''}${resources.oilNet}/g`}
                accentColor={ACCENT}
              />
              <StatCard
                label="Tarım ve Gıda"
                value={Math.round(resources.food)}
                valueColor="var(--ok)"
                delta={resources.foodNet}
                deltaLabel={`${resources.foodNet >= 0 ? '+' : ''}${resources.foodNet}/g`}
                accentColor={ACCENT}
              />
              <StatCard
                label="Uranyum Rezervi"
                value={Math.floor(country.uranium)}
                valueColor="#4FD1C5"
                subValue={`Nükleer Bomba: ${country.nukes}`}
                accentColor="#4FD1C5"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SurfaceCard className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-[13px]">
                    <span className="font-bold text-[var(--text-1)]">Vergi Oranı</span>
                    <span className="text-xs text-[var(--text-2)]">Gelir / Refah Dengesi</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {POLICY_LEVELS.map((lvl) => (
                      <ActionButton
                        key={lvl.id}
                        size="sm"
                        variant={policies.taxRate === lvl.id ? 'primary' : 'secondary'}
                        onClick={() => onAction({ type: 'UPDATE_POLICIES', policies: { taxRate: lvl.id } })}
                      >
                        {lvl.label}
                      </ActionButton>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[var(--line)]">
                  <div className="flex justify-between text-[13px]">
                    <span className="font-bold text-[var(--text-1)]">Eğitim Yatırımı</span>
                    <span className="text-xs text-[var(--ok)] font-mono-num">
                      Araştırma: {EDUCATION_INVEST_CONFIG[policies.educationInvestment].researchBonus >= 0 ? '+' : ''}
                      {Math.round(EDUCATION_INVEST_CONFIG[policies.educationInvestment].researchBonus * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {POLICY_LEVELS.map((lvl) => (
                      <ActionButton
                        key={lvl.id}
                        size="sm"
                        variant={policies.educationInvestment === lvl.id ? 'primary' : 'secondary'}
                        onClick={() =>
                          onAction({ type: 'UPDATE_POLICIES', policies: { educationInvestment: lvl.id } })
                        }
                      >
                        {EDUCATION_INVEST_CONFIG[lvl.id].label}
                      </ActionButton>
                    ))}
                  </div>
                </div>
              </SurfaceCard>

              <SurfaceCard className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-[13px]">
                    <span className="font-bold text-[var(--text-1)]">Savunma Bütçesi</span>
                    <span className="text-xs text-[var(--info)] font-mono-num">
                      Hedef Hazırlık: %{DEFENSE_BUDGET_CONFIG[policies.defenseBudget].readinessTarget}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {POLICY_LEVELS.map((lvl) => (
                      <ActionButton
                        key={lvl.id}
                        size="sm"
                        variant={policies.defenseBudget === lvl.id ? 'primary' : 'secondary'}
                        onClick={() => onAction({ type: 'UPDATE_POLICIES', policies: { defenseBudget: lvl.id } })}
                      >
                        {DEFENSE_BUDGET_CONFIG[lvl.id].label}
                      </ActionButton>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[var(--line)]">
                  <div className="flex justify-between text-[13px]">
                    <span className="font-bold text-[var(--text-1)]">Altyapı Yatırımı</span>
                    <span className="text-xs text-[var(--gold-hi)] font-mono-num">
                      Sanayi: {INFRA_INVEST_CONFIG[policies.infraInvestment].factoryBonus >= 0 ? '+' : ''}
                      {Math.round(INFRA_INVEST_CONFIG[policies.infraInvestment].factoryBonus * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {POLICY_LEVELS.map((lvl) => (
                      <ActionButton
                        key={lvl.id}
                        size="sm"
                        variant={policies.infraInvestment === lvl.id ? 'primary' : 'secondary'}
                        onClick={() =>
                          onAction({ type: 'UPDATE_POLICIES', policies: { infraInvestment: lvl.id } })
                        }
                      >
                        {INFRA_INVEST_CONFIG[lvl.id].label}
                      </ActionButton>
                    ))}
                  </div>
                </div>
              </SurfaceCard>
            </div>

            <SurfaceCard className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-[13px] font-bold text-[var(--text-1)]">
                  Askerlik ve Seferberlik Yasası
                </span>
                <span className="text-xs text-[var(--text-2)] font-mono-num">
                  İnsangücü: {CONSCRIPTION_LAW_CONFIG[policies.conscriptionLaw].manpowerFactor}x · İşgücü: -%
                  {Math.round(CONSCRIPTION_LAW_CONFIG[policies.conscriptionLaw].workforcePenalty * 100)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(Object.keys(CONSCRIPTION_LAW_CONFIG) as ConscriptionLaw[]).map((law) => {
                  const cfg = CONSCRIPTION_LAW_CONFIG[law];
                  const active = policies.conscriptionLaw === law;
                  return (
                    <button
                      key={law}
                      type="button"
                      onClick={() => onAction({ type: 'UPDATE_POLICIES', policies: { conscriptionLaw: law } })}
                      className={`p-3 rounded-[7px] border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-3)] border-[var(--gold)] text-[var(--gold-hi)] shadow-[0_0_0_1px_rgba(212,175,79,0.28)]'
                          : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text-3)] hover:text-[var(--text-1)]'
                      }`}
                    >
                      <div className="text-[13px] font-bold">{cfg.label}</div>
                      <div className="text-xs text-[var(--text-3)] font-mono-num mt-0.5">
                        İnsangücü {cfg.manpowerFactor}x
                      </div>
                    </button>
                  );
                })}
              </div>
            </SurfaceCard>
          </div>
        )}

        {/* TAB 3: RESOURCE MARKET, TRADE ROUTES & ALLIED LEND-LEASE */}
        {tab === 'market' && (
          <div className="space-y-4">
            <SurfaceCard padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-bold text-[var(--gold-hi)] uppercase tracking-wide flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[var(--gold)]" />
                  Küresel Hammadde Pazarı (Arz-Talep Fiyatı)
                </div>
                <span className="font-mono-num text-xs text-[var(--text-2)]">
                  Mevcut Hazine: <strong className="text-[var(--gold-hi)]">{formatCompact(country.money)}</strong>
                </span>
              </div>

              <div className="divide-y divide-[var(--line)]">
                {(
                  [
                    { id: 'iron' as ResourceType, label: 'Demir ve Çelik', stock: resources.iron, net: resources.ironNet },
                    { id: 'oil' as ResourceType, label: 'Petrol ve Yakıt', stock: resources.oil, net: resources.oilNet },
                    { id: 'food' as ResourceType, label: 'Tarım ve Gıda', stock: resources.food, net: resources.foodNet },
                  ] as const
                ).map((item) => {
                  const spot = market.prices[item.id];
                  const trend = market.trend[item.id] || 0;
                  const demandIdx = market.globalDemand[item.id] ?? 100;
                  const supplyIdx = market.globalSupply[item.id] ?? 100;
                  const buy25 = getMarketTradeQuote(state, playerCountryId, item.id, 'buy', 25);

                  return (
                    <div key={item.id} className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="font-bold text-[var(--text-1)] text-sm">{item.label}</span>
                          <BadgeChip tone={item.net >= 0 ? 'ok' : 'bad'} className="font-mono-num">
                            Stok: {Math.round(item.stock)} ({item.net >= 0 ? `+${item.net}` : item.net}/g)
                          </BadgeChip>
                          <span className="font-mono-num text-xs text-[var(--gold-hi)]">
                            Birim (10 br): <strong>{spot}</strong>{' '}
                            {trend !== 0 && (
                              <span style={{ color: trend > 0 ? 'var(--bad)' : 'var(--ok)' }}>
                                ({trend > 0 ? `+${trend}` : trend})
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-2)] font-mono-num flex flex-wrap items-center gap-3">
                          <span>Küresel Talep: {demandIdx} · Arz: {supplyIdx}</span>
                          {buy25.surchargePct > 0 && (
                            <span className="text-[var(--bad)]">Ambargo/Abluka Ek Primi: +%{buy25.surchargePct}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {[10, 25, 50].map((amt) => {
                          const qBuy = getMarketTradeQuote(state, playerCountryId, item.id, 'buy', amt);
                          return (
                            <ActionButton
                              key={`buy_${amt}`}
                              size="sm"
                              accentColor="#4FCB8A"
                              disabled={country.money < qBuy.totalPrice}
                              onClick={() =>
                                onAction({ type: 'MARKET_TRADE', resource: item.id, side: 'buy', amount: amt })
                              }
                              className="font-mono-num"
                            >
                              +{amt} Al ({formatCompact(qBuy.totalPrice)})
                            </ActionButton>
                          );
                        })}
                        {[10, 25, 50].map((amt) => {
                          const qSell = getMarketTradeQuote(state, playerCountryId, item.id, 'sell', amt);
                          return (
                            <ActionButton
                              key={`sell_${amt}`}
                              size="sm"
                              accentColor="#D4AF4F"
                              disabled={item.stock < amt}
                              onClick={() =>
                                onAction({ type: 'MARKET_TRADE', resource: item.id, side: 'sell', amount: amt })
                              }
                              className="font-mono-num"
                            >
                              -{amt} Sat (+{formatCompact(qSell.totalPrice)})
                            </ActionButton>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </SurfaceCard>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <SurfaceCard padding="none" className="overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-1)] uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowRightLeft className="w-4 h-4 text-[var(--gold)]" />
                    Aktif Ticaret Yolları ({activeTradeRoutes.length})
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[var(--ok)]">
                    Toplam: +{formatCompact(economy.tradeIncome)}/g
                  </span>
                </div>
                {activeTradeRoutes.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      icon={<ArrowRightLeft className="w-6 h-6" />}
                      title="Aktif Ticaret Yolu Yok"
                      description="Diplomasi panelinden diğer devletlerle ticaret anlaşması imzalayarak gelir ve hammadde akışı kurabilirsiniz."
                      accentColor={ACCENT}
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]/60 max-h-52 overflow-y-auto">
                    {activeTradeRoutes.map((route) => (
                      <div key={route.partnerId} className="px-4 py-2.5 flex items-center justify-between gap-2 text-[13px]">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-1)] truncate">{route.partnerName}</div>
                          <div className="text-xs text-[var(--text-2)]">
                            {route.embargoed
                              ? 'Ambargo altında — hat kilitli'
                              : route.maritimeExposed
                              ? 'Deniz akını riski altında'
                              : 'Güvenli ticaret hattı'}
                          </div>
                        </div>
                        <div className="font-mono-num font-bold shrink-0">
                          {route.embargoed ? (
                            <span className="text-[var(--bad)]">0/g</span>
                          ) : (
                            <span className="text-[var(--ok)]">+{formatCompact(route.dailyIncome)}/g</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SurfaceCard>

              <SurfaceCard padding="none" className="overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] text-xs font-bold text-[var(--text-1)] uppercase tracking-wider">
                  Müttefik Kaynak Transferi (İkmal Köprüsü)
                </div>
                {transferPartners.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      icon={<Landmark className="w-6 h-6" />}
                      title="İkmal Ortağı Bulunmuyor"
                      description="Kaynak göndermek için en az bir müttefik, savunma ortağı veya vasalınız olmalıdır."
                      accentColor={ACCENT}
                    />
                  </div>
                ) : (
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-2)]">Hedef Devlet:</span>
                      <select
                        value={selectedTransferId}
                        onChange={(e) => setTransferTargetId(e.target.value)}
                        className="px-3 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] focus:outline-none focus:border-[var(--gold)]"
                      >
                        {transferPartners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {getCountryDisplay(state, p.id).name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <ActionButton
                        size="sm"
                        disabled={!selectedTransferId || resources.iron < 25}
                        onClick={() =>
                          onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedTransferId, iron: 25 })
                        }
                        className="font-mono-num"
                      >
                        +25 Demir
                      </ActionButton>
                      <ActionButton
                        size="sm"
                        disabled={!selectedTransferId || resources.oil < 25}
                        onClick={() =>
                          onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedTransferId, oil: 25 })
                        }
                        className="font-mono-num"
                      >
                        +25 Petrol
                      </ActionButton>
                      <ActionButton
                        size="sm"
                        disabled={!selectedTransferId || resources.food < 25}
                        onClick={() =>
                          onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedTransferId, food: 25 })
                        }
                        className="font-mono-num"
                      >
                        +25 Gıda
                      </ActionButton>
                      <ActionButton
                        size="sm"
                        disabled={!selectedTransferId || country.money < 5000}
                        onClick={() =>
                          onAction({ type: 'TRANSFER_RESOURCES', targetCountryId: selectedTransferId, money: 5000 })
                        }
                        className="font-mono-num"
                      >
                        +5K Hazine
                      </ActionButton>
                    </div>
                  </div>
                )}
              </SurfaceCard>
            </div>
          </div>
        )}

        {/* TAB 4: TRENDS */}
        {tab === 'trends' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <TrendSvgChart
              title="Hazine & Kamu Borcu Seyri"
              history={economicHistory}
              series={[
                { label: 'Hazine', color: '#D4AF4F', accessor: (p) => p.treasury, compact: true },
                { label: 'Borç', color: '#E5645B', accessor: (p) => p.debt, compact: true },
              ]}
            />
            <TrendSvgChart
              title="GSYH (GDP) Büyümesi"
              history={economicHistory}
              series={[
                { label: 'GSYH', color: '#5BA8F0', accessor: (p) => p.gdp, compact: true },
                { label: 'Günlük Net', color: '#4FCB8A', accessor: (p) => p.netIncome, compact: true },
              ]}
            />
            <TrendSvgChart
              title="Enflasyon & İşsizlik (%)"
              history={economicHistory}
              series={[
                { label: 'Enflasyon', color: '#F0A94A', accessor: (p) => p.inflation, suffix: '%' },
                { label: 'İşsizlik', color: '#A9B4C6', accessor: (p) => p.unemployment, suffix: '%' },
              ]}
            />
            <TrendSvgChart
              title="Toplumsal İstikrar & Mutluluk"
              history={economicHistory}
              series={[
                { label: 'İstikrar', color: '#4FCB8A', accessor: (p) => p.stability, suffix: '%' },
                { label: 'Mutluluk', color: '#F0CD73', accessor: (p) => p.happiness, suffix: '%' },
              ]}
            />
          </div>
        )}
      </div>
    </PanelShell>
  );
};
