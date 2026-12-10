import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, Lock, Plus, Star, Users } from 'lucide-react';
import type { ClientAction, GameState, LandUnitType, MapDataStatic } from '../../../shared/types.ts';
import { LAND_UNITS } from '../../../shared/data/units.ts';
import { COUNTRIES } from '../../../shared/data/countries.ts';
import { COMMANDER_TRAIT_META, getCommandersForCountry } from '../../../shared/data/commanders.ts';
import {
  formatCompact,
  getArmyTotal,
  getCommanderEffectiveTraits,
  getCountryDisplay,
} from '../../../shared/utils/gameHelpers.ts';
import { LandUnitSvg } from '../UnitIcons.tsx';
import { CommanderPortrait } from '../CommanderPortrait.tsx';
import {
  ActionButton,
  BadgeChip,
  PanelShell,
  StatCard,
  SurfaceCard,
  TabStrip,
} from '../ui/index.ts';

interface ArmyPanelProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#D4AF4F';

const UNIT_ORDER: LandUnitType[] = [
  'infantry',
  'tank',
  'antitank',
  'artillery',
  'motorized',
  'antiair',
];

export const ArmyPanel: React.FC<ArmyPanelProps> = ({
  state,
  mapData,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const [tab, setTab] = useState<'units' | 'commanders'>('units');
  const country = state.countries[playerCountryId];
  const staticCountry = COUNTRIES[playerCountryId];
  if (!country) return null;

  const display = getCountryDisplay(state, playerCountryId);
  const ownedProvs = Object.values(state.provinces)
    .filter((p) => p.controllerId === playerCountryId)
    .map((p) => ({
      id: p.id,
      name: mapData.provinces.find((mp) => mp.id === p.id)?.name || p.id,
      isCapital: p.id === display.capitalProvinceId,
    }))
    .sort((a, b) => (a.isCapital ? -1 : b.isCapital ? 1 : a.name.localeCompare(b.name)));

  const effectiveRecruitId =
    country.recruitProvinceId && state.provinces[country.recruitProvinceId]?.controllerId === playerCountryId
      ? country.recruitProvinceId
      : ownedProvs[0]?.id || '';

  const myArmies = Object.values(state.armies).filter((a) => a.countryId === playerCountryId);
  const counts: Record<LandUnitType, number> = {
    infantry: 0,
    tank: 0,
    antitank: 0,
    artillery: 0,
    motorized: 0,
    antiair: 0,
  };
  for (const a of myArmies) {
    for (const ut of UNIT_ORDER) counts[ut] += a.units[ut];
  }
  const totalUnitsK = Object.values(counts).reduce((a, b) => a + b, 0);

  const queuedCounts: Record<LandUnitType, number> = {
    infantry: 0,
    tank: 0,
    antitank: 0,
    artillery: 0,
    motorized: 0,
    antiair: 0,
  };
  for (const q of country.trainingQueue) {
    queuedCounts[q.unitType] += Math.max(1, q.amount || 1);
  }
  const totalQueuedK = country.trainingQueue.reduce((s, q) => s + Math.max(1, q.amount || 1), 0);

  const commanders = getCommandersForCountry(playerCountryId, staticCountry?.region);
  const unlockedCmdCount = Object.values(country.commanders).filter((c) => c.unlocked).length;
  const demilLeft =
    country.demilitarizedUntilDay && state.day < country.demilitarizedUntilDay
      ? country.demilitarizedUntilDay - state.day
      : 0;
  const isDemilitarized = demilLeft > 0;

  return (
    <PanelShell
      title="Kara Kuvvetleri ve Komuta Heyeti"
      subtitle="Birlik eğitimi, seferberlik, çıkış merkezi ve komutan atamaları"
      icon={<Users className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="1K (1.000 asker) gruplar halinde birlik eğitebilir, çıkış şehrini belirleyebilir, seferberlik ilan edebilir ve komutanların kilidini açarak ordularınıza atayabilirsiniz."
      onClose={onClose}
      widthClass="max-w-[1040px]"
    >
      <div className="space-y-4">
        <TabStrip
          tabs={[
            {
              id: 'units',
              label: 'Kara Birimleri',
              icon: <Users className="w-4 h-4" />,
              badge: `${totalUnitsK}K`,
            },
            {
              id: 'commanders',
              label: 'Komutanlar',
              icon: <Star className="w-4 h-4" />,
              badge: `${unlockedCmdCount}/${commanders.length}`,
            },
          ]}
          activeTab={tab}
          onChange={setTab}
          accentColor={ACCENT}
        />

        {tab === 'units' ? (
          <div className="space-y-4">
            {/* Rally / Recruit Spawn City Bar */}
            <SurfaceCard className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] flex items-center justify-center shrink-0">
                  <Flag className="w-4 h-4" style={{ color: ACCENT }} />
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--text-1)]">
                    Ordu Oluşturma Merkezi
                  </div>
                  <div className="text-[13px] text-[var(--text-2)]">
                    Yeni eğitilen tüm birlikler bu şehirde toplanır.
                  </div>
                </div>
              </div>
              <select
                value={effectiveRecruitId}
                onChange={(e) =>
                  onAction({ type: 'SET_RECRUIT_PROVINCE', provinceId: e.target.value })
                }
                className="px-3.5 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] font-semibold text-[var(--text-1)] focus:outline-none focus:border-[var(--gold)]"
              >
                {ownedProvs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.isCapital ? '★' : ''}
                  </option>
                ))}
              </select>
            </SurfaceCard>

            {isDemilitarized && (
              <SurfaceCard className="border-[var(--warn)]/45 bg-[#221909] flex items-center gap-3 text-[13px] text-[var(--warn)] font-mono-num">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Silahsızlanma Şartı Aktif: Barış antlaşması gereği {demilLeft} gün boyunca yeni birlik eğitilemez.
                </span>
              </SurfaceCard>
            )}

            {/* Unit Recruitment Roster */}
            <div className="space-y-2.5">
              {UNIT_ORDER.map((ut) => {
                const spec = LAND_UNITS[ut];
                const unlocked =
                  !spec.requiredTech || country.researchedTechs.includes(spec.requiredTech);
                const qCount = queuedCounts[ut];

                return (
                  <SurfaceCard
                    key={ut}
                    padding="md"
                    accentColor={ACCENT}
                    className={!unlocked ? 'opacity-60' : ''}
                  >
                    <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-[220px] flex-1">
                        <div className="w-11 h-11 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)] flex items-center justify-center shrink-0">
                          <LandUnitSvg type={ut} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[var(--text-1)]">{spec.name}</div>
                          <div className="text-[13px] text-[var(--text-2)]">{spec.description}</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 shrink-0">
                        <div className="text-right min-w-[130px]">
                          <div className="font-mono-num text-sm font-bold text-[var(--text-1)]">
                            {counts[ut]}K{' '}
                            {qCount > 0 && (
                              <span className="text-[var(--gold-hi)]">+{qCount}K eğitimde</span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-2)] font-mono-num">
                            Bakım: -{spec.dailyUpkeep}/g · {spec.trainDays} gün
                          </div>
                        </div>

                        {unlocked ? (
                          <div className="flex items-center gap-2">
                            {([1, 5, 10] as const).map((amt) => {
                              const canAffordAmt =
                                country.money >= spec.moneyCost * amt &&
                                country.manpower >= spec.manpowerCost * amt;
                              return (
                                <ActionButton
                                  key={amt}
                                  size="sm"
                                  variant={amt === 1 ? 'primary' : 'secondary'}
                                  accentColor={ACCENT}
                                  disabled={!canAffordAmt || isDemilitarized}
                                  title={`${amt}K ${spec.name} eğit (${formatCompact(spec.moneyCost * amt)} · ${amt}K İnsangücü)`}
                                  icon={amt === 1 ? <Plus className="w-3.5 h-3.5" /> : undefined}
                                  onClick={() =>
                                    onAction({
                                      type: 'RECRUIT_UNIT',
                                      unitType: ut,
                                      provinceId: effectiveRecruitId || undefined,
                                      amount: amt,
                                    })
                                  }
                                  className="font-mono-num"
                                >
                                  {amt === 1
                                    ? `1K (${formatCompact(spec.moneyCost)})`
                                    : `+${amt}K`}
                                </ActionButton>
                              );
                            })}
                          </div>
                        ) : (
                          <ActionButton
                            size="sm"
                            variant="locked"
                            lockReason="Araştırma Gerekli"
                          />
                        )}
                      </div>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>

            {/* Mobilization & Upkeep KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SurfaceCard className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[var(--text-1)] flex items-center gap-2">
                    <Users className="w-4 h-4" style={{ color: ACCENT }} />
                    Seferberlik Takviyesi
                  </div>
                  <div className="text-[13px] text-[var(--text-2)] mt-0.5">
                    İnsangücü havuzuna +10K yedek asker ekler.
                  </div>
                </div>
                <ActionButton
                  size="sm"
                  variant="primary"
                  disabled={country.money < 12000}
                  onClick={() => onAction({ type: 'BUY_MANPOWER_CAMPAIGN' })}
                  className="font-mono-num shrink-0"
                >
                  +10K Kazan (12K)
                </ActionButton>
              </SurfaceCard>

              <StatCard
                label="Askerî Bakım Yükü"
                value={`-${formatCompact(country.economy.armyUpkeep)}/gün`}
                valueColor="var(--bad)"
                subValue={`Aktif Ordu: ${myArmies.length} · Eğitim Sırası: ${totalQueuedK}K (${country.trainingQueue.length})`}
                accentColor="#E5645B"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {commanders.map((cmd) => {
              const cState = country.commanders[cmd.id] || {
                id: cmd.id,
                unlocked: false,
                assignedArmyId: null,
                level: 1,
                xp: 0,
              };
              const assignedArmy = cState.assignedArmyId ? state.armies[cState.assignedArmyId] : null;
              const canUnlock = country.diplomacyPoints >= cmd.unlockCost;
              const traits = getCommanderEffectiveTraits(cmd, cState);
              const wins = cState.battlesWon || 0;
              const losses = cState.battlesLost || 0;

              return (
                <SurfaceCard key={cmd.id} accentColor={ACCENT}>
                  <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <CommanderPortrait commander={cmd} className="w-16 h-16 shrink-0" />
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-xl font-bold text-[var(--text-1)] uppercase">
                            {cmd.name}
                          </span>
                          {cmd.isLegacy && <BadgeChip tone="gold">Tarihî</BadgeChip>}
                          {cState.unlocked && (
                            <BadgeChip tone="neutral" icon={<Star className="w-3 h-3 text-[var(--gold)]" />} className="font-mono-num">
                              Sv.{cState.level}
                            </BadgeChip>
                          )}
                          {(wins > 0 || losses > 0) && (
                            <span className="text-xs font-mono-num text-[var(--text-3)]">
                              {wins}G / {losses}M
                            </span>
                          )}
                        </div>
                        <div className="text-[13px] font-medium text-[var(--text-2)]">{cmd.title}</div>
                        {cmd.bio && (
                          <div className="text-[13px] text-[var(--text-3)] leading-snug max-w-xl">
                            {cmd.bio}
                          </div>
                        )}

                        {traits.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {traits.map((tid) => {
                              const meta = COMMANDER_TRAIT_META[tid];
                              if (!meta) return null;
                              const tone =
                                meta.tone === 'positive'
                                  ? 'ok'
                                  : meta.tone === 'negative'
                                  ? 'bad'
                                  : 'warn';
                              return (
                                <BadgeChip key={tid} tone={tone} title={meta.description} className="cursor-help">
                                  {meta.name}
                                </BadgeChip>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono-num pt-0.5">
                          <span className="text-[var(--ok)]">+{Math.round(cmd.attackBonus * 100)}% Saldırı</span>
                          <span className="text-[var(--info)]">+{Math.round(cmd.defenseBonus * 100)}% Savunma</span>
                          <span className="text-[var(--gold-hi)]">+{Math.round(cmd.tankBonus * 100)}% Tank</span>
                          <span className="text-[var(--text-2)]">+{Math.round(cmd.infantryBonus * 100)}% Piyade</span>
                          <span className="text-[var(--text-3)]">+{Math.round(cmd.xpBonus * 100)}% XP</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!cState.unlocked ? (
                        <ActionButton
                          variant="primary"
                          icon={<Lock className="w-3.5 h-3.5" />}
                          disabled={!canUnlock}
                          onClick={() => onAction({ type: 'UNLOCK_COMMANDER', commanderId: cmd.id })}
                          className="font-mono-num"
                        >
                          Kilidi Aç ({cmd.unlockCost} DP)
                        </ActionButton>
                      ) : (
                        <div className="flex flex-col items-end gap-2">
                          <BadgeChip
                            tone={assignedArmy ? 'ok' : 'neutral'}
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          >
                            {assignedArmy
                              ? `Görevli: ${assignedArmy.name} (${getArmyTotal(assignedArmy.units)}K)`
                              : 'Atanmaya Hazır'}
                          </BadgeChip>
                          <select
                            value={cState.assignedArmyId || ''}
                            onChange={(e) =>
                              onAction({
                                type: 'ASSIGN_COMMANDER',
                                commanderId: cmd.id,
                                armyId: e.target.value || null,
                              })
                            }
                            className="px-3 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] focus:outline-none focus:border-[var(--gold)]"
                          >
                            <option value="">Orduya Ata (Boşta)</option>
                            {myArmies.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} ({getArmyTotal(a.units)}K)
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        )}
      </div>
    </PanelShell>
  );
};
