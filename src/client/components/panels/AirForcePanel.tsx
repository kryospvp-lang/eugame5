import React, { useMemo, useState } from 'react';
import { ArrowUpCircle, Crosshair, Eye, Pause, Plane, Radar, Shield, Swords } from 'lucide-react';
import type { AirMissionType, AirUnitType, ClientAction, GameState, MapDataStatic } from '../../../shared/types.ts';
import { AIR_UNITS } from '../../../shared/data/units.ts';
import { TECH_TREE } from '../../../shared/data/techTree.ts';
import { formatCompact, getRelation } from '../../../shared/utils/gameHelpers.ts';
import { AirUnitSvg } from '../UnitIcons.tsx';
import {
  ActionButton,
  BadgeChip,
  EmptyState,
  PanelShell,
  ProgressBar,
  StatCard,
  SurfaceCard,
  Tooltip,
} from '../ui/index.ts';

interface AirForcePanelProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#8FD3FF';
const AIR_TYPES: AirUnitType[] = ['fighter', 'cas', 'bomber', 'recon'];

const AIR_MISSIONS: Array<{ id: AirMissionType; label: string; icon: React.ReactNode }> = [
  { id: 'air_superiority', label: 'Hava Üstünlüğü', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'cas', label: 'CAS Desteği', icon: <Swords className="w-3.5 h-3.5" /> },
  { id: 'bombing', label: 'Bombardıman', icon: <Crosshair className="w-3.5 h-3.5" /> },
  { id: 'recon', label: 'Keşif', icon: <Eye className="w-3.5 h-3.5" /> },
  { id: 'idle', label: 'Beklemede', icon: <Pause className="w-3.5 h-3.5" /> },
];

export const AirForcePanel: React.FC<AirForcePanelProps> = ({
  state,
  mapData,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const country = state.countries[playerCountryId];
  const ownedAirbases = Object.values(state.provinces).filter(
    (p) => p.controllerId === playerCountryId && p.buildings.airbase > 0
  );
  const [selectedBaseId, setSelectedBaseId] = useState<string>(ownedAirbases[0]?.id || '');

  const techMap = useMemo(() => new Map(TECH_TREE.map((t) => [t.id, t.name])), []);
  const provinceMap = useMemo(() => new Map(mapData.provinces.map((p) => [p.id, p])), [mapData.provinces]);

  if (!country) return null;

  const activeBase = ownedAirbases.find((b) => b.id === selectedBaseId) || ownedAirbases[0];
  const activeBaseStatic = activeBase ? provinceMap.get(activeBase.id) : null;
  const activeBaseName = activeBaseStatic?.name || activeBase?.id || null;
  const baseWings = activeBase
    ? Object.values(state.airWings).filter((w) => w.provinceId === activeBase.id)
    : [];
  const basePlanes = baseWings.reduce((s, w) => s + w.count, 0);
  const baseCap = activeBase ? activeBase.buildings.airbase * 30 : 0;
  const totalAirforce = Object.values(state.airWings)
    .filter((w) => w.countryId === playerCountryId)
    .reduce((s, w) => s + w.count, 0);

  const targetOptions = mapData.provinces.filter((mp) => {
    const ps = state.provinces[mp.id];
    if (!ps) return false;
    const isWarEnemy = getRelation(state.relations, playerCountryId, ps.controllerId).atWar;
    return (
      ps.controllerId === playerCountryId ||
      isWarEnemy ||
      Object.values(state.battles).some((b) => b.provinceId === mp.id)
    );
  });

  // Range tactical preview SVG coordinates around active base
  const previewWing = baseWings.find((w) => w.mission !== 'idle' && w.targetProvinceId) || baseWings[0];
  const previewTarget = previewWing?.targetProvinceId ? provinceMap.get(previewWing.targetProvinceId) : null;

  return (
    <PanelShell
      title="Hava Kuvvetleri Komutanlığı"
      subtitle="Hava üssü kapasitesi, filo konuşlandırma ve hava harekât emirleri"
      icon={<Plane className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Önce Araştırma menüsünden uçak teknolojilerini açın. Hava üssü bulunan şehirlerinize Avcı, CAS, Bombardıman ve Keşif filoları konuşlandırıp cephelere menzil içi hava desteği sağlayabilirsiniz."
      onClose={onClose}
      widthClass="max-w-[1140px]"
    >
      <div className="space-y-4">
        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label="Toplam Hava Filosu"
            value={`${totalAirforce} Uçak`}
            subValue={`Günlük Bakım: -${formatCompact(country.economy.airUpkeep)}`}
            accentColor={ACCENT}
            valueColor={ACCENT}
            icon={<Plane className="w-4 h-4" />}
          />
          <StatCard
            label="Aktif Hava Üssü"
            value={ownedAirbases.length}
            subValue={activeBase ? `${activeBaseName} (Sv.${activeBase.buildings.airbase})` : 'Üs bulunmuyor'}
            accentColor="#5BA8F0"
            icon={<Radar className="w-4 h-4" />}
          />
          <StatCard
            label="Seçili Üs Kapasitesi"
            value={activeBase ? `${basePlanes} / ${baseCap}` : '0 / 0'}
            subValue={activeBase ? `${baseWings.length} aktif filo konuşlu` : 'Hava üssü inşa edin'}
            accentColor="#D4AF4F"
            valueColor="var(--gold-hi)"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Aircraft Cards with 3 Visual Stat Bars + Active Wings */}
          <div className="lg:col-span-7 space-y-4">
            <SurfaceCard padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] text-xs font-bold uppercase tracking-wider text-[var(--text-1)]">
                Filo Üretimi ve Teknik Performans
              </div>
              <div className="divide-y divide-[var(--line)]/70">
                {AIR_TYPES.map((at) => {
                  const spec = AIR_UNITS[at];
                  const unlocked =
                    !spec.requiredTech || country.researchedTechs.includes(spec.requiredTech);
                  const reqTechName = spec.requiredTech ? techMap.get(spec.requiredTech) || spec.requiredTech : '';
                  const totalOwned = Object.values(state.airWings)
                    .filter((w) => w.countryId === playerCountryId && w.type === at)
                    .reduce((s, w) => s + w.count, 0);
                  const canDeploy =
                    unlocked &&
                    Boolean(activeBase) &&
                    basePlanes + 10 <= baseCap &&
                    country.money >= spec.moneyCost;

                  return (
                    <div key={at} className={`p-3.5 space-y-2.5 ${!unlocked ? 'opacity-65' : ''}`}>
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-[8px] bg-[var(--bg-1)] border border-[var(--line)] flex items-center justify-center shrink-0">
                            <AirUnitSvg type={at} className="w-7 h-7" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[var(--text-1)] truncate">
                                {spec.name}
                              </span>
                              <BadgeChip tone="custom" accentColor={ACCENT} className="font-mono-num">
                                {totalOwned}x
                              </BadgeChip>
                            </div>
                            <div className="text-xs text-[var(--text-2)] truncate">
                              {spec.description}
                            </div>
                          </div>
                        </div>

                        {unlocked ? (
                          <ActionButton
                            size="sm"
                            variant="primary"
                            disabled={!canDeploy}
                            onClick={() =>
                              activeBase &&
                              onAction({
                                type: 'BUILD_AIR_WING',
                                provinceId: activeBase.id,
                                airType: at,
                              })
                            }
                            className="font-mono-num shrink-0"
                          >
                            +10 Uçak ({formatCompact(spec.moneyCost)})
                          </ActionButton>
                        ) : (
                          <ActionButton
                            size="sm"
                            variant="locked"
                            lockReason={reqTechName}
                            className="shrink-0"
                          />
                        )}
                      </div>

                      {/* 3 Visual Aircraft Stat Bars */}
                      <div className="grid grid-cols-3 gap-3 text-xs font-mono-num">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[var(--text-3)]">
                            <span>Hava Saldırısı</span>
                            <span className="text-[#8FD3FF]">{spec.airAttack}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-0)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#8FD3FF]"
                              style={{ width: `${Math.min(100, Math.round((spec.airAttack / 28) * 100))}%` }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[var(--text-3)]">
                            <span>Kara Desteği</span>
                            <span className="text-[#4FCB8A]">{spec.groundSupport}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-0)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#4FCB8A]"
                              style={{ width: `${Math.min(100, Math.round((spec.groundSupport / 28) * 100))}%` }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[var(--text-3)]">
                            <span>Bombardıman</span>
                            <span className="text-[#F0A94A]">{spec.bombingPower}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-0)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F0A94A]"
                              style={{ width: `${Math.min(100, Math.round((spec.bombingPower / 30) * 100))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SurfaceCard>

            {/* Stationed Wings & Icon Mission Buttons */}
            <SurfaceCard padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] text-xs font-bold uppercase tracking-wider text-[var(--text-1)] flex items-center gap-2">
                <Plane className="w-4 h-4" style={{ color: ACCENT }} />
                Üsteki Filolar ve Görev Emri
              </div>

              <div className="p-3 space-y-2.5">
                {baseWings.length === 0 ? (
                  <EmptyState
                    icon={<Plane className="w-6 h-6" />}
                    title="Üste Filo Yok"
                    description={
                      activeBase
                        ? 'Yukarıdaki üretim hattından bu hava üssüne +10 uçaklık filo konuşlandırın.'
                        : 'Önce haritadan bir bölgenize Hava Üssü inşa edin.'
                    }
                    accentColor={ACCENT}
                  />
                ) : (
                  baseWings.map((w) => {
                    const airSt = w.targetProvinceId
                      ? state.airStates?.[w.targetProvinceId]
                      : undefined;
                    return (
                      <SurfaceCard key={w.id} padding="sm" className="bg-[var(--bg-1)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[13px] font-bold text-[var(--text-1)]">
                            {AIR_UNITS[w.type].name}{' '}
                            <span className="font-mono-num" style={{ color: ACCENT }}>
                              ({w.count}x)
                            </span>
                          </div>

                          <select
                            value={w.targetProvinceId || ''}
                            onChange={(e) =>
                              onAction({
                                type: 'SET_AIR_MISSION',
                                wingId: w.id,
                                mission: w.mission,
                                targetProvinceId: e.target.value || null,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[var(--text-1)] text-xs max-w-[200px] focus:outline-none focus:border-[var(--gold)]"
                          >
                            {targetOptions.map((tp) => {
                              const ps = state.provinces[tp.id];
                              const isEnemy =
                                ps &&
                                getRelation(state.relations, playerCountryId, ps.controllerId).atWar;
                              return (
                                <option key={tp.id} value={tp.id}>
                                  {isEnemy ? `⚔ ${tp.name}` : tp.name}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div className="grid grid-cols-5 gap-1">
                          {AIR_MISSIONS.map((m) => (
                            <Tooltip key={m.id} content={m.label}>
                              <button
                                type="button"
                                onClick={() =>
                                  onAction({
                                    type: 'SET_AIR_MISSION',
                                    wingId: w.id,
                                    mission: m.id,
                                    targetProvinceId: w.targetProvinceId || activeBase?.id || null,
                                  })
                                }
                                className={`w-full py-1.5 px-1 rounded-[5px] border text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                  w.mission === m.id
                                    ? 'bg-[#8FD3FF]/20 border-[#8FD3FF] text-[var(--text-1)]'
                                    : 'bg-[var(--bg-0)] border-[var(--line)] text-[var(--text-3)] hover:text-[var(--text-1)]'
                                }`}
                              >
                                {m.icon}
                                <span className="hidden sm:inline truncate">{m.label.split(' ')[0]}</span>
                              </button>
                            </Tooltip>
                          ))}
                        </div>

                        {airSt && (
                          <div className="text-xs font-mono-num text-[var(--text-2)] flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--line)]/60">
                            <span>
                              Hava Üstünlüğü:{' '}
                              <strong
                                className={
                                  airSt.superiorityCountryId === playerCountryId
                                    ? 'text-[var(--ok)]'
                                    : 'text-[var(--warn)]'
                                }
                              >
                                {airSt.superiorityCountryId || 'Çekişmeli'}
                              </strong>
                            </span>
                            {(airSt.bombedDamageToday || 0) > 0 && (
                              <span className="text-[var(--bad)]">
                                Bugünkü Hasar: {airSt.bombedDamageToday} yapı
                              </span>
                            )}
                          </div>
                        )}
                      </SurfaceCard>
                    );
                  })
                )}
              </div>
            </SurfaceCard>
          </div>

          {/* Right: Range Radius Tactical Preview + Airbases List + Upgrade */}
          <div className="lg:col-span-5 space-y-4">
            {/* Airbase Range & Vector Tactical Preview */}
            {activeBase && activeBaseStatic && (
              <SurfaceCard padding="sm" className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider text-[var(--text-2)]">
                    Harekât Menzili ve Hedef Sektörü
                  </span>
                  <span className="font-mono-num text-[#8FD3FF]">
                    {previewTarget ? `${activeBaseName} → ${previewTarget.name}` : activeBaseName}
                  </span>
                </div>
                <svg viewBox="0 0 320 130" className="w-full h-[126px] rounded-[7px] bg-[var(--bg-0)] border border-[var(--line)]">
                  <circle cx="90" cy="65" r="54" fill="rgba(143,211,255,0.06)" stroke="rgba(143,211,255,0.3)" strokeDasharray="4 3" />
                  <circle cx="90" cy="65" r="30" fill="rgba(143,211,255,0.08)" stroke="rgba(143,211,255,0.25)" />
                  <circle cx="90" cy="65" r="5" fill="#8FD3FF" stroke="#0A0E14" strokeWidth="1.5" />
                  <text x="90" y="82" textAnchor="middle" fill="#EEF1F6" fontSize="9.5" fontWeight="bold">
                    {activeBaseName}
                  </text>

                  {previewTarget && (() => {
                    const dx = previewTarget.x - activeBaseStatic.x;
                    const dy = previewTarget.y - activeBaseStatic.y;
                    const len = Math.max(1, Math.hypot(dx, dy));
                    const scale = Math.min(130, Math.max(40, len * 0.45));
                    const tx = Math.max(30, Math.min(290, 90 + (dx / len) * scale));
                    const ty = Math.max(20, Math.min(110, 65 + (dy / len) * scale));
                    return (
                      <>
                        <line x1="90" y1="65" x2={tx} y2={ty} stroke="#F0A94A" strokeWidth="2" strokeDasharray="5 3" className="animate-cable-flow" />
                        <circle cx={tx} cy={ty} r="5.5" fill="#E5645B" stroke="#EEF1F6" strokeWidth="1.5" />
                        <text x={tx} y={ty - 10} textAnchor="middle" fill="#F0CD73" fontSize="9.5" fontWeight="bold">
                          {previewTarget.name}
                        </text>
                      </>
                    );
                  })()}
                </svg>
              </SurfaceCard>
            )}

            <SurfaceCard padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] text-xs font-bold uppercase tracking-wider text-[var(--text-1)]">
                Hava Üsleri ({ownedAirbases.length})
              </div>
              {ownedAirbases.length === 0 ? (
                <div className="p-3">
                  <EmptyState
                    icon={<Radar className="w-6 h-6" />}
                    title="Hava Üssü Bulunmuyor"
                    description="Haritadan kontrolünüzdeki bir bölgeye tıklayarak Hava Üssü inşa edin."
                    accentColor={ACCENT}
                  />
                </div>
              ) : (
                <div className="p-2 space-y-1.5 max-h-56 overflow-y-auto">
                  {ownedAirbases.map((ab) => {
                    const mp = provinceMap.get(ab.id);
                    const planes = Object.values(state.airWings)
                      .filter((w) => w.provinceId === ab.id)
                      .reduce((s, w) => s + w.count, 0);
                    const isSel = activeBase?.id === ab.id;
                    return (
                      <button
                        key={ab.id}
                        type="button"
                        onClick={() => setSelectedBaseId(ab.id)}
                        style={isSel ? { borderColor: ACCENT } : undefined}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[7px] border text-[13px] transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-[var(--bg-3)] text-[var(--text-1)] font-semibold'
                            : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--text-3)]'
                        }`}
                      >
                        <span className="truncate">
                          {mp?.name} · Sv.{ab.buildings.airbase}
                        </span>
                        <BadgeChip tone="custom" accentColor={ACCENT} className="font-mono-num">
                          {planes}x
                        </BadgeChip>
                      </button>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>

            {activeBase && (
              <SurfaceCard className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-[var(--text-3)]">
                      {activeBaseName}
                    </div>
                    <h3 className="font-display text-xl font-bold text-[var(--text-1)] uppercase">
                      Seviye {activeBase.buildings.airbase} Havaalanı
                    </h3>
                  </div>
                  <BadgeChip tone="custom" accentColor={ACCENT} className="font-mono-num">
                    {basePlanes} / {baseCap} Uçak
                  </BadgeChip>
                </div>

                <ProgressBar
                  value={activeBase.buildings.airbase}
                  max={6}
                  label={`Üs Seviyesi (${activeBase.buildings.airbase}/6)`}
                  showPercent
                  accentColor={ACCENT}
                />

                {activeBase.buildings.airbase >= 6 ? (
                  <ActionButton
                    variant="locked"
                    lockReason="Maksimum Seviye (Sv.6)"
                    fullWidth
                  />
                ) : (
                  <ActionButton
                    variant="primary"
                    fullWidth
                    icon={<ArrowUpCircle className="w-4 h-4" />}
                    disabled={country.money < 10000}
                    onClick={() =>
                      onAction({
                        type: 'BUILD_STRUCTURE',
                        provinceId: activeBase.id,
                        buildingType: 'airbase',
                      })
                    }
                  >
                    Havaalanını Yükselt (10K Para)
                  </ActionButton>
                )}
              </SurfaceCard>
            )}
          </div>
        </div>
      </div>
    </PanelShell>
  );
};
