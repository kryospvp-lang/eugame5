import React, { useMemo, useState } from 'react';
import { Anchor, Compass, Crosshair, Navigation, Shield, Ship } from 'lucide-react';
import type { ClientAction, GameState, MapDataStatic, NavalUnitType } from '../../../shared/types.ts';
import { NAVAL_UNITS } from '../../../shared/data/units.ts';
import { TECH_TREE } from '../../../shared/data/techTree.ts';
import { formatCompact } from '../../../shared/utils/gameHelpers.ts';
import { NavalUnitSvg } from '../UnitIcons.tsx';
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

interface NavyPanelProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#3E8EDE';

const SHIP_TYPES: NavalUnitType[] = [
  'transport',
  'destroyer',
  'cruiser',
  'battleship',
  'carrier',
  'submarine',
];

const MISSION_OPTIONS: Array<{
  id: 'patrol' | 'escort' | 'raid';
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { id: 'patrol', label: 'Devriye', desc: 'Deniz bölgesi kontrolü ve liman ablukası', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'escort', label: 'Eskort', desc: 'Ticaret konvoylarını düşman akınından korur', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'raid', label: 'Baskın', desc: 'Düşman ticaret ve nakliye gemilerini avlar', icon: <Crosshair className="w-3.5 h-3.5" /> },
];

export const NavyPanel: React.FC<NavyPanelProps> = ({
  state,
  mapData,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const country = state.countries[playerCountryId];
  const ownedPorts = Object.values(state.provinces).filter(
    (p) => p.controllerId === playerCountryId && p.buildings.port > 0
  );
  const [selectedPortId, setSelectedPortId] = useState<string>(ownedPorts[0]?.id || '');
  const [targetSeaId, setTargetSeaId] = useState<string>(mapData.seaZones[0]?.id || '');
  const [selectedMission, setSelectedMission] = useState<'patrol' | 'escort' | 'raid'>('patrol');

  const techMap = useMemo(() => new Map(TECH_TREE.map((t) => [t.id, t.name])), []);

  const seaMapBounds = useMemo(() => {
    const zones = mapData.seaZones;
    if (zones.length === 0) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const z of zones) {
      if (z.x < minX) minX = z.x;
      if (z.x > maxX) maxX = z.x;
      if (z.y < minY) minY = z.y;
      if (z.y > maxY) maxY = z.y;
    }
    return {
      minX,
      maxX: Math.max(minX + 1, maxX),
      minY,
      maxY: Math.max(minY + 1, maxY),
    };
  }, [mapData.seaZones]);

  if (!country) return null;

  const activePort = ownedPorts.find((p) => p.id === selectedPortId) || ownedPorts[0];
  const activePortName = activePort
    ? mapData.provinces.find((p) => p.id === activePort.id)?.name
    : null;
  const myFleets = Object.values(state.fleets).filter((f) => f.countryId === playerCountryId);
  const totalShips = myFleets.reduce((s, f) => s + f.ships.length, 0);
  const atSeaFleets = myFleets.filter((f) => f.isAtSea).length;
  const portQueue = activePort
    ? country.shipQueue.filter((q) => q.provinceId === activePort.id)
    : [];

  const toSvgX = (x: number) => 22 + ((x - seaMapBounds.minX) / (seaMapBounds.maxX - seaMapBounds.minX)) * 316;
  const toSvgY = (y: number) => 18 + ((y - seaMapBounds.minY) / (seaMapBounds.maxY - seaMapBounds.minY)) * 114;

  return (
    <PanelShell
      title="Donanma ve Tersane Komutanlığı"
      subtitle="Kıyı limanları, tersane inşa kızakları ve açık deniz filo görevleri"
      icon={<Anchor className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Kıyı limanlarınızdan Nakliye, Muhrip, Kruvazör, Zırhlı, Uçak Gemisi ve Denizaltı inşa edebilirsiniz. Sağdaki deniz bölgesi haritasından deniz alanına tıklayarak hedef seçebilirsiniz."
      onClose={onClose}
      widthClass="max-w-[1140px]"
    >
      <div className="space-y-4">
        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label="Aktif Kıyı Limanı"
            value={ownedPorts.length}
            subValue={activePort ? `Seçili: ${activePortName} (Sv.${activePort.buildings.port})` : 'Liman yok'}
            accentColor={ACCENT}
            valueColor={ACCENT}
            icon={<Anchor className="w-4 h-4" />}
          />
          <StatCard
            label="Filo ve Gemi Gücü"
            value={`${totalShips} Gemi`}
            subValue={`${myFleets.length} Filo · ${atSeaFleets} Açık Denizde`}
            accentColor="#5BA8F0"
            icon={<Ship className="w-4 h-4" />}
          />
          <StatCard
            label="Tersane Sırası"
            value={country.shipQueue.length}
            subValue={`Günlük Bakım: -${formatCompact(country.economy.navyUpkeep)}`}
            accentColor="#D4AF4F"
            valueColor="var(--gold-hi)"
            icon={<Compass className="w-4 h-4" />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Ports Index */}
          <SurfaceCard padding="none" className="lg:col-span-3 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] text-xs font-bold uppercase tracking-wider text-[var(--text-1)]">
              Kıyı Limanları ({ownedPorts.length})
            </div>

            {ownedPorts.length === 0 ? (
              <div className="p-3">
                <EmptyState
                  icon={<Anchor className="w-6 h-6" />}
                  title="Liman Yok"
                  description="Haritada kıyı bölgenize tıklayarak Liman inşa edin."
                  accentColor={ACCENT}
                />
              </div>
            ) : (
              <div className="p-2 space-y-1.5 max-h-[54vh] overflow-y-auto">
                {ownedPorts.map((port) => {
                  const mp = mapData.provinces.find((p) => p.id === port.id);
                  const qCount = country.shipQueue.filter((q) => q.provinceId === port.id).length;
                  const isActive = activePort?.id === port.id;
                  return (
                    <button
                      key={port.id}
                      type="button"
                      onClick={() => setSelectedPortId(port.id)}
                      style={isActive ? { borderColor: ACCENT } : undefined}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[7px] border text-[13px] transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-3)] text-[var(--text-1)] font-semibold'
                          : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--text-3)]'
                      }`}
                    >
                      <span className="truncate">
                        {mp?.name} · Sv.{port.buildings.port}
                      </span>
                      {qCount > 0 && (
                        <BadgeChip tone="custom" accentColor={ACCENT} className="font-mono-num">
                          {qCount}x
                        </BadgeChip>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          {/* Middle: Ship Projects with HP / Attack / Build Time Bars */}
          <SurfaceCard padding="none" className="lg:col-span-5 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-1)] truncate">
                {activePort ? `${activePortName} Tersanesi` : 'Tersane Projeleri'}
              </span>
              {activePort && (
                <BadgeChip tone="custom" accentColor={ACCENT} className="font-mono-num">
                  Kapasite: {activePort.buildings.port * 4} Gemi
                </BadgeChip>
              )}
            </div>

            <div className="divide-y divide-[var(--line)]/70 max-h-[54vh] overflow-y-auto">
              {SHIP_TYPES.map((st) => {
                const spec = NAVAL_UNITS[st];
                const unlocked =
                  !spec.requiredTech || country.researchedTechs.includes(spec.requiredTech);
                const reqTechName = spec.requiredTech ? techMap.get(spec.requiredTech) || spec.requiredTech : '';
                const canBuild = unlocked && Boolean(activePort) && country.money >= spec.moneyCost;

                return (
                  <div
                    key={st}
                    className={`p-3.5 space-y-2.5 ${!unlocked ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-[8px] bg-[var(--bg-1)] border border-[var(--line)] flex items-center justify-center shrink-0">
                          <NavalUnitSvg type={st} className="w-7 h-7" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[var(--text-1)] truncate">
                            {spec.name}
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
                          disabled={!canBuild}
                          onClick={() =>
                            activePort &&
                            onAction({
                              type: 'BUILD_SHIP',
                              provinceId: activePort.id,
                              shipType: st,
                            })
                          }
                          className="font-mono-num shrink-0"
                        >
                          İnşa ({formatCompact(spec.moneyCost)})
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

                    {/* Visual Spec Bars: HP / Attack / Build Time */}
                    <div className="grid grid-cols-3 gap-2.5 text-xs font-mono-num">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[var(--text-3)]">
                          <span>Zırh/Can</span>
                          <span className="text-[var(--text-1)]">{spec.maxHp}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--bg-0)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#4FCB8A]"
                            style={{ width: `${Math.min(100, Math.round((spec.maxHp / 380) * 100))}%` }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[var(--text-3)]">
                          <span>Ateş Gücü</span>
                          <span className="text-[var(--text-1)]">{spec.attack}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--bg-0)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#E5645B]"
                            style={{ width: `${Math.min(100, Math.round((spec.attack / 75) * 100))}%` }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[var(--text-3)]">
                          <span>İnşa Süresi</span>
                          <span className="text-[var(--gold-hi)]">{spec.buildDays}g</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--bg-0)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#F0A94A]"
                            style={{ width: `${Math.min(100, Math.round((spec.buildDays / 28) * 100))}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {portQueue.length > 0 && (
              <div className="px-4 py-3 border-t border-[var(--line)] bg-[var(--bg-1)] space-y-2">
                <div className="text-xs uppercase tracking-wider font-bold" style={{ color: ACCENT }}>
                  Tersane Sırası ({portQueue.length})
                </div>
                <div className="space-y-1.5">
                  {portQueue.map((q) => (
                    <div
                      key={q.id}
                      className="flex justify-between text-[13px] text-[var(--text-2)] font-mono-num"
                    >
                      <span className="text-[var(--text-1)]">{NAVAL_UNITS[q.shipType].name}</span>
                      <span>{Math.ceil(q.daysRemaining)} gün kaldı</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SurfaceCard>

          {/* Right: Interactive Sea-Zone Map + Fleet Controls */}
          <div className="lg:col-span-4 space-y-3">
            {/* SVG Sea-Zone Schematic Map */}
            {mapData.seaZones.length > 0 && (
              <SurfaceCard padding="sm" className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider text-[var(--text-2)]">
                    Deniz Bölgeleri Haritası
                  </span>
                  <span className="font-mono-num text-[#3E8EDE]">
                    {mapData.seaZones.find((z) => z.id === targetSeaId)?.name || '—'}
                  </span>
                </div>
                <svg viewBox="0 0 360 150" className="w-full h-[140px] rounded-[7px] bg-[var(--bg-0)] border border-[var(--line)]">
                  {mapData.seaZones.map((sz) =>
                    sz.neighbors.map((nid) => {
                      const nb = mapData.seaZones.find((z) => z.id === nid);
                      if (!nb || sz.id > nb.id) return null;
                      return (
                        <line
                          key={`${sz.id}-${nb.id}`}
                          x1={toSvgX(sz.x)}
                          y1={toSvgY(sz.y)}
                          x2={toSvgX(nb.x)}
                          y2={toSvgY(nb.y)}
                          stroke="rgba(62,142,222,0.32)"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      );
                    })
                  )}
                  {mapData.seaZones.map((sz) => {
                    const cx = toSvgX(sz.x);
                    const cy = toSvgY(sz.y);
                    const isTarget = sz.id === targetSeaId;
                    const hasMyFleet = myFleets.some((f) => f.isAtSea && f.locationId === sz.id);
                    const zoneStatus = state.seaStates?.[sz.id];
                    const isContested = Boolean(zoneStatus?.contested);

                    return (
                      <g
                        key={sz.id}
                        className="cursor-pointer"
                        onClick={() => setTargetSeaId(sz.id)}
                      >
                        {isTarget && (
                          <circle cx={cx} cy={cy} r="13" fill="rgba(62,142,222,0.2)" stroke="#3E8EDE" strokeWidth="1.5" />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={hasMyFleet ? 6 : 4.5}
                          fill={isContested ? '#E5645B' : hasMyFleet ? '#4FCB8A' : isTarget ? '#3E8EDE' : '#2A3850'}
                          stroke="#EEF1F6"
                          strokeWidth={isTarget ? 1.8 : 1}
                        />
                        <text
                          x={cx}
                          y={cy - 9}
                          textAnchor="middle"
                          fill={isTarget ? '#EEF1F6' : '#8391A8'}
                          fontSize="8.5"
                          fontWeight={isTarget ? 'bold' : 'normal'}
                        >
                          {sz.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </SurfaceCard>
            )}

            <SurfaceCard padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-1)] text-xs font-bold uppercase tracking-wider text-[var(--text-1)] flex items-center gap-2">
                <Anchor className="w-4 h-4" style={{ color: ACCENT }} />
                Filolar ve Deniz Devriyesi
              </div>

              <div className="p-3 space-y-3 max-h-[38vh] overflow-y-auto">
                {myFleets.length === 0 ? (
                  <EmptyState
                    icon={<Ship className="w-6 h-6" />}
                    title="Aktif Filo Yok"
                    description="Tersanelerden gemi inşa ederek deniz kuvvetlerinizi oluşturun."
                    accentColor={ACCENT}
                  />
                ) : (
                  myFleets.map((fleet) => {
                    const locName = fleet.isAtSea
                      ? mapData.seaZones.find((s) => s.id === fleet.locationId)?.name
                      : mapData.provinces.find((p) => p.id === fleet.locationId)?.name;

                    return (
                      <SurfaceCard key={fleet.id} padding="sm" className="bg-[var(--bg-1)] space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text-1)] truncate">
                            {fleet.name}
                          </span>
                          <BadgeChip tone={fleet.isAtSea ? 'info' : 'neutral'}>
                            {locName}
                          </BadgeChip>
                        </div>

                        <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
                          {fleet.ships.map((sh) => (
                            <div key={sh.id} className="space-y-1">
                              <div className="flex justify-between text-xs text-[var(--text-2)]">
                                <span className="truncate">{sh.name}</span>
                                <span className="font-mono-num text-[var(--text-1)] shrink-0">
                                  {sh.hp}/{sh.maxHp}
                                </span>
                              </div>
                              <ProgressBar value={sh.hp} max={sh.maxHp} heightClass="h-1.5" />
                            </div>
                          ))}
                        </div>

                        <div className="pt-2.5 border-t border-[var(--line)] space-y-2">
                          {fleet.isAtSea && state.seaStates?.[fleet.locationId] && (
                            <div className="text-xs font-mono-num text-[var(--warn)]">
                              Görev:{' '}
                              {fleet.mission === 'raid'
                                ? 'Ticaret Baskını'
                                : fleet.mission === 'escort'
                                ? 'Konvoy Eskortu'
                                : 'Abluka & Devriye'}
                              {state.seaStates[fleet.locationId].blockadedPorts.length > 0 &&
                                ` · ${state.seaStates[fleet.locationId].blockadedPorts.length} Liman Ablukada`}
                            </div>
                          )}

                          <select
                            value={targetSeaId}
                            onChange={(e) => setTargetSeaId(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-xs text-[var(--text-1)] focus:outline-none focus:border-[var(--gold)]"
                          >
                            {mapData.seaZones.map((sz) => (
                              <option key={sz.id} value={sz.id}>
                                Hedef: {sz.name}
                              </option>
                            ))}
                          </select>

                          {/* Icon Mission Toggle Buttons */}
                          <div className="grid grid-cols-3 gap-1.5">
                            {MISSION_OPTIONS.map((m) => (
                              <Tooltip key={m.id} content={m.desc}>
                                <button
                                  type="button"
                                  onClick={() => setSelectedMission(m.id)}
                                  className={`w-full py-1.5 px-2 rounded-[6px] border text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                    selectedMission === m.id
                                      ? 'bg-[#3E8EDE]/25 border-[#3E8EDE] text-[var(--text-1)]'
                                      : 'bg-[var(--bg-0)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]'
                                  }`}
                                >
                                  {m.icon}
                                  <span>{m.label}</span>
                                </button>
                              </Tooltip>
                            ))}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <ActionButton
                              size="sm"
                              accentColor={ACCENT}
                              icon={<Navigation className="w-3.5 h-3.5" />}
                              className="flex-1"
                              onClick={() =>
                                onAction({
                                  type: 'MOVE_FLEET',
                                  fleetId: fleet.id,
                                  targetSeaZoneId: targetSeaId,
                                  mission: selectedMission,
                                })
                              }
                            >
                              Denize Açıl
                            </ActionButton>
                            {fleet.isAtSea && (
                              <ActionButton
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  onAction({
                                    type: 'MOVE_FLEET',
                                    fleetId: fleet.id,
                                    targetSeaZoneId: fleet.locationId,
                                    mission: 'docked',
                                  })
                                }
                              >
                                Limana Dön
                              </ActionButton>
                            )}
                          </div>
                        </div>
                      </SurfaceCard>
                    );
                  })
                )}
              </div>
            </SurfaceCard>
          </div>
        </div>
      </div>
    </PanelShell>
  );
};
