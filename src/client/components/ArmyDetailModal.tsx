import React, { useState } from 'react';
import { X, Navigation, GitFork, Combine, Star, Lock, CornerUpLeft, MapPin, AlertTriangle, HelpCircle } from 'lucide-react';
import type { ClientAction, GameState, LandUnitType, MapDataStatic } from '../../shared/types.ts';
import { COUNTRIES } from '../../shared/data/countries.ts';
import { LAND_UNITS } from '../../shared/data/units.ts';
import { COMMANDER_TRAIT_META, getCommandersForCountry } from '../../shared/data/commanders.ts';
import {
  getArmyTotal,
  getCommanderEffectiveTraits,
  getCountryDisplay,
} from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { CommanderPortrait } from './CommanderPortrait.tsx';
import { LandUnitSvg } from './UnitIcons.tsx';
import { ActionButton, BadgeChip, ProgressBar, SurfaceCard } from './ui/index.ts';

interface ArmyDetailModalProps {
  armyId: string;
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string | null;
  isTargeting: boolean;
  onStartTargeting: (armyId: string) => void;
  onCancelTargeting: () => void;
  onAction: (action: ClientAction) => void;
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

export const ArmyDetailModal: React.FC<ArmyDetailModalProps> = ({
  armyId,
  state,
  mapData,
  playerCountryId,
  isTargeting,
  onStartTargeting,
  onCancelTargeting,
  onAction,
  onClose,
}) => {
  const [tab, setTab] = useState<'info' | 'commanders'>('info');
  const [showHelp, setShowHelp] = useState(false);
  const army = state.armies[armyId];
  if (!army) return null;

  const isMine = army.countryId === playerCountryId;
  const provStatic = mapData.provinces.find((p) => p.id === army.provinceId);
  const provName = provStatic?.name || army.provinceId;
  const destName =
    army.path.length > 0
      ? mapData.provinces.find((p) => p.id === army.path[army.path.length - 1])?.name ||
        army.path[army.path.length - 1]
      : null;

  const total = getArmyTotal(army.units);
  const country = state.countries[army.countryId];
  const ownerDisp = getCountryDisplay(state, army.countryId);
  const cmdPool = getCommandersForCountry(army.countryId, COUNTRIES[army.countryId]?.region);
  const currentCmd = army.commanderId ? cmdPool.find((c) => c.id === army.commanderId) : null;
  const currentCmdState = army.commanderId ? country?.commanders[army.commanderId] : null;

  const sameProvOwnArmies = Object.values(state.armies).filter(
    (a) => a.countryId === army.countryId && a.provinceId === army.provinceId && !a.inBattleId
  ).length;

  return (
    <div className="animate-panel-in fixed right-3 sm:right-15 top-13 z-35 w-[395px] sm:w-[425px] max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-9.5rem)] flex flex-col cmd-panel ops-grid-bg rounded-[8px] overflow-hidden text-[var(--text-1)]">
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

      {/* Dispatch Header */}
      <div
        className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2.5 shrink-0"
        style={{
          background: 'linear-gradient(90deg, rgba(212,175,79,0.14) 0%, rgba(16,23,34,0.96) 60%)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <CountryFlag countryId={army.countryId} state={state} className="w-8 h-5 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <h3 className="font-display text-lg font-bold tracking-[0.04em] uppercase text-[var(--text-1)] leading-none truncate">
                {army.name}
              </h3>
              <span className="font-mono-num text-xs font-bold text-[var(--gold-hi)] shrink-0">
                {total}K
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-2)] mt-1 truncate">
              <span>{ownerDisp.name}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-[var(--text-1)]">
                <MapPin className="w-3.5 h-3.5 text-[var(--gold)]" />
                {provName}
              </span>
              {destName && <span className="text-[var(--info)] truncate">→ {destName}</span>}
              {army.isRetreating && <span className="text-[var(--warn)]">· Çekiliyor</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            title="Ordu ve Harekât Rehberi"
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
          Birliği seçip haritada herhangi bir şehre sağ tıklayarak hızla yürütme emri verebilirsiniz. Kuşatılan orduların ikmal bağı kesilir; moral düşmeden yolu açın veya bölünme/birleşme ile takviye yapın.
        </div>
      )}

      {/* Underline Tab Switch */}
      {isMine && (
        <div className="px-4 bg-[var(--bg-0)] border-b border-[var(--line)] flex gap-6 shrink-0">
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`py-2.5 text-xs font-bold uppercase tracking-wide border-b-2 transition-colors cursor-pointer ${
              tab === 'info'
                ? 'border-[var(--gold)] text-[var(--gold-hi)]'
                : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
            }`}
          >
            Birlik ve Harekât
          </button>
          <button
            type="button"
            onClick={() => setTab('commanders')}
            className={`py-2.5 text-xs font-bold uppercase tracking-wide border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'commanders'
                ? 'border-[var(--gold)] text-[var(--gold-hi)]'
                : 'border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Komutan Atama</span>
          </button>
        </div>
      )}

      {/* Content */}
      <div className="p-4 overflow-y-auto space-y-4 text-[13px]">
        {(!isMine || tab === 'info') && (
          <>
            {isMine && !army.inBattleId && (
              <p className="text-xs text-[var(--text-2)] leading-snug border-b border-[var(--line)] pb-2.5">
                Bu birlik şu an emir bekliyor; haritada kendi şehirlerinize, müttefik topraklara veya düşmana tıklayarak yürütebilirsiniz.
              </p>
            )}

            {/* Unit Ledger Table */}
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)] mb-2">
                Kuvvet Mevcudu
              </div>
              <SurfaceCard padding="sm">
                <div className="grid grid-cols-2 divide-x divide-[var(--line)]">
                  <div className="divide-y divide-[var(--line)]/60 pr-3">
                    {UNIT_ORDER.slice(0, 3).map((ut) => {
                      const cnt = army.units[ut];
                      if (cnt === 0 && ut !== 'infantry') return null;
                      return (
                        <div key={ut} className="py-1.5 flex items-center justify-between gap-1.5">
                          <span className="flex items-center gap-2 text-[var(--text-1)] truncate">
                            <LandUnitSvg type={ut} className="w-4 h-4 shrink-0" />
                            {LAND_UNITS[ut].name.replace(' (1K)', '')}
                          </span>
                          <span className="font-mono-num font-bold text-[var(--gold-hi)]">
                            {cnt}K
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="divide-y divide-[var(--line)]/60 pl-3">
                    {UNIT_ORDER.slice(3).map((ut) => {
                      const cnt = army.units[ut];
                      if (cnt === 0) return null;
                      return (
                        <div key={ut} className="py-1.5 flex items-center justify-between gap-1.5">
                          <span className="flex items-center gap-2 text-[var(--text-1)] truncate">
                            <LandUnitSvg type={ut} className="w-4 h-4 shrink-0" />
                            {LAND_UNITS[ut].name.replace(' (1K)', '')}
                          </span>
                          <span className="font-mono-num font-bold text-[var(--gold-hi)]">
                            {cnt}K
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </SurfaceCard>
            </div>

            {army.encircled && (
              <SurfaceCard padding="sm" className="bg-[#291015]/85 border-[var(--bad)]/55 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[var(--bad)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[var(--bad)]">KUŞATILMIŞ BİRLİK</div>
                  <div className="text-[var(--text-1)]">
                    İkmal hattı kesik — günlük insan gücü erimesi, moral ve cephane kaybı yaşanıyor.
                  </div>
                </div>
              </SurfaceCard>
            )}

            {(army.reorgDays || 0) > 0 && (
              <SurfaceCard padding="sm" className="bg-[#241B0D]/90 border-[var(--warn)]/55 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[var(--warn)]">
                    YENİDEN DÜZENLENME ({army.reorgDays} Gün)
                  </div>
                  <div className="text-[var(--text-1)]">
                    Son muharebe sonrası toparlanma sürüyor; ileri taarruz emri kilitli.
                  </div>
                </div>
              </SurfaceCard>
            )}

            {/* Readiness Gauges */}
            <div className="space-y-2.5 border-b border-[var(--line)] pb-3.5">
              {[
                { label: 'Moral', val: army.morale, color: army.morale >= 60 ? '#4FCB8A' : '#E5645B', text: 'text-[var(--ok)]' },
                { label: 'İkmal', val: army.supply, color: army.supply >= 50 ? '#5BA8F0' : '#E5645B', text: army.supply >= 50 ? 'text-[var(--info)]' : 'text-[var(--bad)]' },
                { label: 'Cephane', val: army.ammo ?? 100, color: (army.ammo ?? 100) >= 40 ? '#F0A94A' : '#E5645B', text: (army.ammo ?? 100) >= 40 ? 'text-[var(--warn)]' : 'text-[var(--bad)]' },
                { label: 'Muharebe Yorgunluğu', val: army.fatigue ?? 0, color: (army.fatigue ?? 0) >= 60 ? '#E5645B' : (army.fatigue ?? 0) >= 30 ? '#F0A94A' : '#4FCB8A', text: (army.fatigue ?? 0) >= 60 ? 'text-[var(--bad)]' : 'text-[var(--text-2)]' },
                { label: 'Tahkimat (Siper)', val: Math.round(((army.entrenchment ?? 0) / 40) * 100), displayText: `+${Math.round(army.entrenchment ?? 0)}%`, color: '#4FD1C5', text: 'text-[#4FD1C5]' },
                { label: 'Harbe Hazırlık', val: army.readiness ?? 85, color: '#D4AF4F', text: 'text-[var(--gold-hi)]' },
                { label: 'Tecrübe', val: army.experience, color: '#F0CD73', text: 'text-[var(--gold-hi)]' },
              ].map((g) => (
                <div key={g.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-2)]">{g.label}</span>
                    <span className={`font-mono-num font-bold ${g.text}`}>
                      {g.displayText || `%${Math.round(g.val)}`}
                    </span>
                  </div>
                  <ProgressBar value={g.val} max={100} accentColor={g.color} heightClass="h-1.5" />
                </div>
              ))}
            </div>

            {/* Tactical Doctrine Plan */}
            {isMine && (
              <div className="border-b border-[var(--line)] pb-3.5 space-y-2">
                <div className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)]">
                  Harekât Doktrini (Taktik Plan)
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      { id: 'breakthrough', label: 'Yarma', hint: '+%12 Taarruz / -%6 Savunma' },
                      { id: 'encircle', label: 'Kuşatma', hint: '+%6 Kuşatma Baskısı' },
                      { id: 'hold', label: 'Tutunma', hint: '+%14 Savunma / Siper' },
                      { id: 'feint', label: 'Oyalama', hint: '-%15 Kayıp / Sabitleme' },
                    ] as const
                  ).map((opt) => {
                    const active = (army.tacticalPlan || 'hold') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.hint}
                        onClick={() =>
                          onAction({
                            type: 'SET_ARMY_TACTICAL_PLAN',
                            armyId: army.id,
                            plan: opt.id,
                          })
                        }
                        className={`px-3 py-2 rounded-[6px] border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--gold)]/18 border-[var(--gold)] text-[var(--gold-hi)]'
                            : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-1)] hover:border-[var(--line-gold)]'
                        }`}
                      >
                        <div className="font-bold leading-tight">{opt.label}</div>
                        <div className="text-xs text-[var(--text-2)] leading-tight mt-0.5">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Frontline Assignment */}
            {isMine &&
              Object.values(state.frontlines || {}).some((f) => f.countryId === playerCountryId) && (
                <div className="border-b border-[var(--line)] pb-3.5 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)]">
                    Cephe Hattı Görevlendirmesi
                  </div>
                  <select
                    value={army.frontlineId || ''}
                    onChange={(e) =>
                      onAction({
                        type: 'ASSIGN_ARMY_FRONTLINE',
                        armyId: army.id,
                        frontlineId: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] focus:outline-none focus:border-[var(--gold)]"
                  >
                    <option value="">Serbest Ordu (Cephe Dışı)</option>
                    {Object.values(state.frontlines || {})
                      .filter((f) => f.countryId === playerCountryId)
                      .map((fl) => (
                        <option key={fl.id} value={fl.id}>
                          {getCountryDisplay(state, fl.enemyCountryId).name} Cephesi (
                          {fl.order.toUpperCase()})
                        </option>
                      ))}
                  </select>
                </div>
              )}

            {/* Assigned Commander Row */}
            <div className="border-b border-[var(--line)] pb-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)]">
                  Komutanlık
                </span>
                {isMine && (
                  <button
                    type="button"
                    onClick={() => setTab('commanders')}
                    className="text-xs font-bold text-[var(--gold)] hover:text-[var(--gold-hi)] transition-colors cursor-pointer"
                  >
                    {currentCmd ? 'Komutan Değiştir →' : 'Komutan Ata →'}
                  </button>
                )}
              </div>
              {currentCmd ? (
                <SurfaceCard padding="sm" className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <CommanderPortrait commander={currentCmd} className="w-11 h-11 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[var(--text-1)] truncate">
                        {currentCmd.name}{' '}
                        <span className="text-xs font-mono-num text-[var(--gold-hi)]">
                          Sv.{currentCmdState?.level || 1}
                        </span>
                        {((currentCmdState?.battlesWon || 0) > 0 ||
                          (currentCmdState?.battlesLost || 0) > 0) && (
                          <span className="text-xs font-mono-num text-[var(--text-2)] ml-1.5">
                            {currentCmdState?.battlesWon || 0}G/{currentCmdState?.battlesLost || 0}M
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-2)] font-mono-num mt-0.5">
                        +{Math.round(currentCmd.attackBonus * 100)}% Saldırı · +
                        {Math.round(currentCmd.defenseBonus * 100)}% Savunma · +
                        {Math.round(currentCmd.tankBonus * 100)}% Zırhlı
                      </div>
                      {currentCmd.bio && (
                        <div className="text-xs text-[var(--text-3)] mt-1 leading-snug">
                          {currentCmd.bio}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {getCommanderEffectiveTraits(currentCmd, currentCmdState).map((tid) => {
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
                    </div>
                  </div>
                  {isMine && (
                    <ActionButton
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        onAction({
                          type: 'ASSIGN_COMMANDER',
                          commanderId: currentCmd.id,
                          armyId: null,
                        })
                      }
                    >
                      Geri Al
                    </ActionButton>
                  )}
                </SurfaceCard>
              ) : (
                <div className="text-xs text-[var(--text-3)]">
                  {isMine
                    ? 'Bu orduya henüz komutan atanmamış.'
                    : 'Tespit edilen komutan yok.'}
                </div>
              )}
            </div>

            {/* Command Actions */}
            {isMine && (
              <div className="space-y-2">
                {army.inBattleId ? (
                  <ActionButton
                    fullWidth
                    variant="danger"
                    icon={<CornerUpLeft className="w-4 h-4" />}
                    onClick={() => onAction({ type: 'RETREAT_ARMY', armyId: army.id })}
                  >
                    Taktik Geri Çekilme Emri
                  </ActionButton>
                ) : isTargeting ? (
                  <ActionButton
                    fullWidth
                    variant="secondary"
                    accentColor="#D4AF4F"
                    onClick={onCancelTargeting}
                  >
                    Haritada Hedef Seçiliyor · İptal Et
                  </ActionButton>
                ) : (
                  <ActionButton
                    fullWidth
                    variant="primary"
                    icon={<Navigation className="w-4 h-4" />}
                    onClick={() => onStartTargeting(army.id)}
                  >
                    Haritada Hedef Bölge Belirle
                  </ActionButton>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <ActionButton
                    size="sm"
                    variant="secondary"
                    disabled={total < 2 || Boolean(army.inBattleId)}
                    icon={<GitFork className="w-4 h-4" />}
                    onClick={() => onAction({ type: 'SPLIT_ARMY', armyId: army.id })}
                  >
                    İkiye Böl
                  </ActionButton>
                  <ActionButton
                    size="sm"
                    variant="secondary"
                    accentColor="#D4AF4F"
                    disabled={sameProvOwnArmies < 2 || Boolean(army.inBattleId)}
                    icon={<Combine className="w-4 h-4 text-[var(--gold)]" />}
                    onClick={() => onAction({ type: 'MERGE_ARMIES', provinceId: army.provinceId })}
                  >
                    Birleştir ({sameProvOwnArmies})
                  </ActionButton>
                </div>
              </div>
            )}
          </>
        )}

        {/* Commanders Ledger */}
        {isMine && country && tab === 'commanders' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)]">
                Subay ve Mareşal Kadrosu
              </span>
              <BadgeChip tone="gold" className="font-mono-num">
                {Math.floor(country.diplomacyPoints)} DP Mevcut
              </BadgeChip>
            </div>

            <div className="space-y-2.5">
              {cmdPool.map((cmd) => {
                const cs = country.commanders[cmd.id] || {
                  id: cmd.id,
                  unlocked: false,
                  assignedArmyId: null,
                  level: 1,
                  xp: 0,
                };
                const isAssignedHere = army.commanderId === cmd.id;
                const assignedElsewhere =
                  cs.assignedArmyId && cs.assignedArmyId !== army.id
                    ? state.armies[cs.assignedArmyId]
                    : null;
                const canUnlock = country.diplomacyPoints >= cmd.unlockCost;
                const traits = getCommanderEffectiveTraits(cmd, cs);

                return (
                  <SurfaceCard
                    key={cmd.id}
                    padding="sm"
                    accentColor={isAssignedHere ? '#D4AF4F' : undefined}
                    className={`flex items-center justify-between gap-3 ${
                      isAssignedHere ? 'border-[var(--line-gold)] bg-[#1A160B]/80' : ''
                    } ${!cs.unlocked ? 'opacity-80' : ''}`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CommanderPortrait commander={cmd} className="w-11 h-11 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-bold text-[var(--text-1)] truncate">
                            {cmd.name}
                          </span>
                          {cs.unlocked && (
                            <span className="text-xs font-mono-num font-bold text-[var(--gold-hi)] shrink-0">
                              Sv.{cs.level}
                            </span>
                          )}
                          {((cs.battlesWon || 0) > 0 || (cs.battlesLost || 0) > 0) && (
                            <span className="text-xs font-mono-num text-[var(--text-2)] shrink-0">
                              {cs.battlesWon || 0}G/{cs.battlesLost || 0}M
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-2)] truncate">{cmd.title}</div>
                        {cmd.bio && (
                          <div className="text-xs text-[var(--text-3)] mt-0.5 leading-snug line-clamp-2">
                            {cmd.bio}
                          </div>
                        )}
                        <div className="text-xs font-mono-num text-[var(--text-1)] mt-1">
                          +{Math.round(cmd.attackBonus * 100)}% Sal · +{Math.round(cmd.defenseBonus * 100)}% Sav · +{Math.round(cmd.tankBonus * 100)}% Tank
                        </div>
                        {traits.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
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
                        {assignedElsewhere && (
                          <div className="text-xs text-[var(--warn)] mt-1 truncate">
                            Görevli: {assignedElsewhere.name}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {!cs.unlocked ? (
                        <ActionButton
                          size="sm"
                          variant="secondary"
                          accentColor="#D4AF4F"
                          disabled={!canUnlock}
                          icon={<Lock className="w-3.5 h-3.5 text-[var(--gold)]" />}
                          onClick={() => onAction({ type: 'UNLOCK_COMMANDER', commanderId: cmd.id })}
                          className="font-mono-num"
                        >
                          {cmd.unlockCost} DP
                        </ActionButton>
                      ) : isAssignedHere ? (
                        <ActionButton
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            onAction({
                              type: 'ASSIGN_COMMANDER',
                              commanderId: cmd.id,
                              armyId: null,
                            })
                          }
                        >
                          Geri Al
                        </ActionButton>
                      ) : (
                        <ActionButton
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            onAction({
                              type: 'ASSIGN_COMMANDER',
                              commanderId: cmd.id,
                              armyId: army.id,
                            })
                          }
                        >
                          {assignedElsewhere ? 'Aktar' : 'Ata'}
                        </ActionButton>
                      )}
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
