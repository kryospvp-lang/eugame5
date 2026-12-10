import React, { useMemo } from 'react';
import { Factory, FlaskConical, Minus, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import type { ClientAction, GameState, ProductionItemType } from '../../../shared/types.ts';
import { PRODUCTION_ITEMS } from '../../../shared/data/units.ts';
import { TECH_TREE } from '../../../shared/data/techTree.ts';
import { formatCompact } from '../../../shared/utils/gameHelpers.ts';
import type { ActivePanelId } from '../SideMenus.tsx';
import { ProductionSvg } from '../UnitIcons.tsx';
import {
  ActionButton,
  BadgeChip,
  PanelShell,
  ProgressBar,
  StatCard,
  SurfaceCard,
} from '../ui/index.ts';

interface ProductionPanelProps {
  state: GameState;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onNavigatePanel?: (panel: ActivePanelId) => void;
  onClose: () => void;
}

const ACCENT = '#F0A94A';

const ITEM_COLORS: Record<ProductionItemType, string> = {
  infantry_gear: '#4FCB8A',
  tank_parts: '#F0A94A',
  antitank_weapons: '#E5645B',
  artillery_guns: '#D4AF4F',
  consumer_goods: '#5BA8F0',
  fighters: '#8FD3FF',
  bombers: '#A98BE8',
  warships: '#3E8EDE',
  submarines: '#4FD1C5',
};

export const ProductionPanel: React.FC<ProductionPanelProps> = ({
  state,
  playerCountryId,
  onAction,
  onNavigatePanel,
  onClose,
}) => {
  const country = state.countries[playerCountryId];
  const techNameMap = useMemo(() => new Map(TECH_TREE.map((t) => [t.id, t.name])), []);

  if (!country) return null;

  const totalWeight = Object.values(country.productionAllocations).reduce(
    (a, b) => a + Math.max(0, b),
    0
  );
  const netPositive = country.economy.netIncome >= 0;

  // Compute SVG donut slices for active factory allocation
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const activeSlices = useMemo(() => {
    let offset = 0;
    return PRODUCTION_ITEMS.map((item) => {
      const weight = country.productionAllocations[item.id] || 0;
      const pct = totalWeight > 0 ? (weight / totalWeight) * 100 : 0;
      const length = (pct / 100) * circumference;
      const slice = {
        id: item.id,
        name: item.name,
        pct,
        color: ITEM_COLORS[item.id] || ACCENT,
        dashArray: `${length} ${circumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return slice;
    }).filter((s) => s.pct > 0);
  }, [country.productionAllocations, totalWeight, circumference]);

  return (
    <PanelShell
      title="Üretim Hatları ve Gelir Dengesi"
      subtitle="Fabrika kapasitesi dağılımı, üretim stokları ve günlük gelir-gider bilançosu"
      icon={<Factory className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Fabrika kapasitenizi piyade ekipmanı, tank parçaları, topçu, tüketim malları ve araştırılan uçak/gemi hatlarına dağıtın. Kilitli hatları açmak için ilgili teknolojiyi araştırın."
      onClose={onClose}
      widthClass="max-w-[1120px]"
    >
      <div className="space-y-4">
        {/* KPI Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label="Toplam Fabrika Kapasitesi"
            value={`${country.totalFactories}`}
            subValue={`Sivil ${country.economy.civilianFactories} · Askerî ${country.economy.militaryFactories}`}
            accentColor={ACCENT}
            valueColor={ACCENT}
            icon={<Factory className="w-4 h-4" />}
          />
          <StatCard
            label="Fabrika Verimliliği"
            value={`%${country.economy.factoryEfficiency}`}
            subValue="Kaynak ve istikrar çarpanı"
            accentColor="#4FCB8A"
            valueColor={
              country.economy.factoryEfficiency >= 85
                ? 'var(--ok)'
                : country.economy.factoryEfficiency >= 60
                ? 'var(--warn)'
                : 'var(--bad)'
            }
          />
          <StatCard
            label="Günlük Net Bilanço"
            value={`${netPositive ? '+' : ''}${formatCompact(country.economy.netIncome)}`}
            delta={country.economy.netIncome}
            deltaLabel={`${netPositive ? '+' : ''}${formatCompact(country.economy.netIncome)}/gün`}
            valueColor={netPositive ? 'var(--ok)' : 'var(--bad)'}
            accentColor={netPositive ? '#4FCB8A' : '#E5645B'}
            icon={netPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Production Allocation Lines */}
          <div className="lg:col-span-8 space-y-2.5">
            {PRODUCTION_ITEMS.map((item) => {
              const locked = Boolean(
                item.requiredTech && !country.researchedTechs.includes(item.requiredTech)
              );
              const reqTechName = item.requiredTech
                ? techNameMap.get(item.requiredTech) || item.requiredTech
                : '';
              const weight = country.productionAllocations[item.id] || 0;
              const sharePct = totalWeight > 0 ? Math.round((weight / totalWeight) * 100) : 0;
              const effectiveFactories =
                totalWeight > 0
                  ? Math.round((weight / totalWeight) * country.totalFactories * 10) / 10
                  : 0;
              const stock = country.stockpiles[item.id] || 0;
              const daily = country.dailyProduction[item.id] || 0;
              const isInfinite = item.maxStock > 10000;
              const stockPct = isInfinite
                ? 100
                : Math.min(100, Math.round((stock / item.maxStock) * 100));
              const lineColor = ITEM_COLORS[item.id] || ACCENT;

              return (
                <SurfaceCard
                  key={item.id}
                  padding="md"
                  accentColor={lineColor}
                  className={locked ? 'opacity-70' : ''}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div
                        className="w-11 h-11 rounded-[7px] bg-[var(--bg-1)] border flex items-center justify-center shrink-0 mt-0.5"
                        style={{ borderColor: `${lineColor}55` }}
                      >
                        <ProductionSvg item={item.id} className="w-6 h-6" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: lineColor }} />
                            <span className="text-sm font-bold text-[var(--text-1)] truncate">
                              {item.name}
                            </span>
                          </div>
                          <BadgeChip
                            tone={daily > 0 ? 'ok' : 'neutral'}
                            className="font-mono-num"
                          >
                            +{daily.toFixed(1)} / gün
                          </BadgeChip>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-mono-num text-[var(--text-2)]">
                            <span>
                              Stok:{' '}
                              <strong className="text-[var(--text-1)]">
                                {isInfinite
                                  ? `${formatCompact(stock)} / ∞`
                                  : `${Math.round(stock)} / ${item.maxStock}`}
                              </strong>
                            </span>
                            {!isInfinite && <span>%{stockPct}</span>}
                          </div>
                          <ProgressBar
                            value={stockPct}
                            max={100}
                            accentColor={lineColor}
                            heightClass="h-2"
                          />
                        </div>

                        {!locked && (
                          <div className="flex items-center gap-2.5 pt-1">
                            <button
                              type="button"
                              aria-label={`${item.name} fabrika payını azalt`}
                              onClick={() =>
                                onAction({
                                  type: 'SET_PRODUCTION_ALLOCATION',
                                  item: item.id,
                                  factories: Math.max(0, weight - 1),
                                })
                              }
                              className="w-8 h-8 rounded-[6px] bg-[var(--bg-1)] hover:bg-[var(--bg-3)] border border-[var(--line)] flex items-center justify-center text-[var(--text-1)] transition-colors cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="range"
                              min={0}
                              max={20}
                              value={weight}
                              onChange={(e) =>
                                onAction({
                                  type: 'SET_PRODUCTION_ALLOCATION',
                                  item: item.id,
                                  factories: Number(e.target.value),
                                })
                              }
                              className="ec-slider flex-1"
                            />
                            <button
                              type="button"
                              aria-label={`${item.name} fabrika payını artır`}
                              onClick={() =>
                                onAction({
                                  type: 'SET_PRODUCTION_ALLOCATION',
                                  item: item.id,
                                  factories: Math.min(20, weight + 1),
                                })
                              }
                              className="w-8 h-8 rounded-[6px] bg-[var(--bg-1)] hover:bg-[var(--bg-3)] border border-[var(--line)] flex items-center justify-center text-[var(--text-1)] transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex sm:flex-col items-end justify-between gap-2">
                      {locked ? (
                        onNavigatePanel ? (
                          <ActionButton
                            size="sm"
                            variant="secondary"
                            accentColor="#4FD1C5"
                            icon={<FlaskConical className="w-3.5 h-3.5 text-[#4FD1C5]" />}
                            onClick={() => onNavigatePanel('research')}
                          >
                            Araştır: {reqTechName}
                          </ActionButton>
                        ) : (
                          <ActionButton size="sm" variant="locked" lockReason={`Gereken: ${reqTechName}`} />
                        )
                      ) : (
                        <div className="px-3.5 py-2 rounded-[7px] border border-[var(--line)] bg-[var(--bg-1)] flex items-center gap-2.5">
                          <Factory className="w-4 h-4" style={{ color: lineColor }} />
                          <div className="text-right font-mono-num">
                            <div className="text-sm font-bold leading-none" style={{ color: lineColor }}>
                              x {effectiveFactories}
                            </div>
                            <div className="text-xs text-[var(--text-2)] mt-0.5">
                              %{sharePct} pay
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </SurfaceCard>
              );
            })}
          </div>

          {/* Right: Factory Allocation Donut + Fiscal Ledger */}
          <div className="lg:col-span-4 space-y-3">
            <SurfaceCard className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-2.5">
                <h3 className="font-display text-lg font-bold tracking-wider uppercase text-[var(--text-1)]">
                  Fabrika Dağılımı
                </h3>
                <BadgeChip tone="custom" accentColor={ACCENT} className="font-mono-num">
                  {country.totalFactories} Fabrika
                </BadgeChip>
              </div>

              <div className="flex items-center gap-4">
                <div className="relative w-28 h-28 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--bg-0)" strokeWidth="12" />
                    {activeSlices.map((sl) => (
                      <circle
                        key={sl.id}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={sl.color}
                        strokeWidth="12"
                        strokeDasharray={sl.dashArray}
                        strokeDashoffset={sl.dashOffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-mono-num text-lg font-bold text-[var(--text-1)]">
                      {country.totalFactories}
                    </span>
                    <span className="text-xs text-[var(--text-3)]">Toplam</span>
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                  {activeSlices.length === 0 ? (
                    <span className="text-[var(--text-3)]">Aktif üretim payı atanmadı.</span>
                  ) : (
                    activeSlices.map((sl) => (
                      <div key={sl.id} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate text-[var(--text-2)]">
                          <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: sl.color }} />
                          <span className="truncate">{sl.name}</span>
                        </span>
                        <span className="font-mono-num font-bold text-[var(--text-1)] shrink-0">
                          %{Math.round(sl.pct)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </SurfaceCard>

            <SurfaceCard className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-2.5">
                <h3 className="font-display text-lg font-bold tracking-wider uppercase text-[var(--text-1)]">
                  Gelir-Gider Bilançosu
                </h3>
                <BadgeChip tone={netPositive ? 'ok' : 'bad'} className="font-mono-num">
                  {netPositive ? 'Artı' : 'Açık'}
                </BadgeChip>
              </div>

              <div className="space-y-2 text-[13px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-2)]">Vergiler</span>
                  <span className="font-mono-num font-bold text-[var(--ok)]">
                    +{formatCompact(country.economy.taxIncome)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-2)]">Tüketim Malları</span>
                  <span className="font-mono-num font-bold text-[var(--ok)]">
                    +{formatCompact(country.economy.consumerGoodsIncome)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-2)]">Dış Ticaret</span>
                  <span className="font-mono-num font-bold text-[var(--ok)]">
                    +{formatCompact(country.economy.tradeIncome)}
                  </span>
                </div>

                <div className="border-t border-[var(--line)]/60 pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-2)]">Kara Ordusu Gideri</span>
                    <span className="font-mono-num font-bold text-[var(--bad)]">
                      -{formatCompact(country.economy.armyUpkeep)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-2)]">Deniz Kuvvetleri</span>
                    <span className="font-mono-num font-bold text-[var(--bad)]">
                      -{formatCompact(country.economy.navyUpkeep)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-2)]">Hava ve Altyapı</span>
                    <span className="font-mono-num font-bold text-[var(--bad)]">
                      -{formatCompact(country.economy.airUpkeep + country.economy.otherUpkeep)}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-sm">
                  <span className="font-bold text-[var(--text-1)]">Net Bilanço</span>
                  <span
                    className={`font-mono-num text-base font-bold ${
                      netPositive ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    {netPositive
                      ? `+${formatCompact(country.economy.netIncome)}`
                      : formatCompact(country.economy.netIncome)}
                    /gün
                  </span>
                </div>
              </div>
            </SurfaceCard>
          </div>
        </div>
      </div>
    </PanelShell>
  );
};
