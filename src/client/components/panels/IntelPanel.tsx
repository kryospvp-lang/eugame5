import React, { useState } from 'react';
import { Atom, Coins, Eye, Lock, Radio, Search, ShieldAlert, Swords } from 'lucide-react';
import type { ClientAction, GameState, MapDataStatic } from '../../../shared/types.ts';
import { COUNTRIES, COUNTRY_LIST } from '../../../shared/data/countries.ts';
import { IDEOLOGY_DETAILS } from '../../../shared/data/focusTree.ts';
import {
  computeCountryPowerBreakdown,
  formatCompact,
  getArmyTotal,
  getCountryDisplay,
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

interface IntelPanelProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#6FCF97';

export const IntelPanel: React.FC<IntelPanelProps> = ({
  state,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => {
    const first = COUNTRY_LIST.find(
      (c) => c.id !== playerCountryId && !state.countries[c.id]?.eliminated
    );
    return first?.id || 'GER';
  });

  const myCountry = state.countries[playerCountryId];
  const targetState = state.countries[selectedId];
  const targetStatic = COUNTRIES[selectedId];
  const targetDisplay = getCountryDisplay(state, selectedId);
  if (!myCountry) return null;

  const list = COUNTRY_LIST.filter((c) => {
    if (c.id === playerCountryId) return false;
    const cs = state.countries[c.id];
    if (!cs || cs.eliminated) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      getCountryDisplay(state, c.id).name.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q)
    );
  });

  const report = myCountry.intelReports?.[selectedId];
  const isRevealed = Boolean(report && report.revealedUntilDay >= state.day);
  const daysLeft = isRevealed && report ? Math.max(0, report.revealedUntilDay - state.day) : 0;

  const targetArmies = Object.values(state.armies).filter(
    (a) => a.countryId === selectedId && getArmyTotal(a.units) > 0
  );
  const totalStrength = targetArmies.reduce((s, a) => s + getArmyTotal(a.units), 0);
  const targetPower = computeCountryPowerBreakdown(state, selectedId);
  const targetProvs = Object.values(state.provinces).filter((p) => p.controllerId === selectedId).length;
  const rel = targetState ? getRelation(state.relations, playerCountryId, selectedId) : null;

  const canLaunchIntel = myCountry.diplomacyPoints >= 12 && myCountry.money >= 4000;

  return (
    <PanelShell
      title="Askerî İstihbarat ve Keşif Dairesi"
      subtitle="Sinyal istihbaratı, keşif ağı ve yabancı kuvvet envanter analizi"
      icon={<Eye className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Sınır komşunuz olmayan ülkelerin orduları haritada savaş sisi altında gizlenir. İstihbarat operasyonu düzenleyerek 45 oyun günü boyunca hedef ülkenin tüm birlik hareketlerini, hazinesini ve araştırmalarını açığa çıkarabilirsiniz."
      onClose={onClose}
      widthClass="max-w-[1060px]"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left Target Index */}
        <SurfaceCard padding="none" className="md:col-span-4 overflow-hidden">
          <div className="p-3 border-b border-[var(--line)] bg-[var(--bg-1)] relative">
            <Search className="w-4 h-4 text-[var(--text-3)] absolute left-6 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Hedef ülke ara..."
              className="w-full pl-9 pr-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--gold)]"
            />
          </div>

          <div className="p-2 space-y-1 max-h-[54vh] overflow-y-auto">
            {list.length === 0 ? (
              <div className="p-3 text-[13px] text-[var(--text-3)] text-center">
                Aranan kriterde ülke bulunamadı.
              </div>
            ) : (
              list.map((c) => {
                const rep = myCountry.intelReports?.[c.id];
                const activeIntel = Boolean(rep && rep.revealedUntilDay >= state.day);
                const isSelected = c.id === selectedId;
                const disp = getCountryDisplay(state, c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    style={isSelected ? { borderColor: ACCENT } : undefined}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-[7px] border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-3)] text-[var(--text-1)] font-semibold'
                        : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--text-3)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CountryFlag countryId={c.id} state={state} className="w-7 h-5" />
                      <span className="text-[13px] truncate">{disp.name}</span>
                    </div>
                    <BadgeChip
                      tone={activeIntel ? 'ok' : 'neutral'}
                      className="font-mono-num shrink-0"
                    >
                      {activeIntel ? `${rep!.revealedUntilDay - state.day}g` : 'Gizli'}
                    </BadgeChip>
                  </button>
                );
              })
            )}
          </div>
        </SurfaceCard>

        {/* Right Intelligence Dossier */}
        {targetState && targetStatic && rel && (
          <SurfaceCard className="md:col-span-8 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Target Dossier Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--line)]">
                <div className="flex items-center gap-3.5 min-w-0">
                  <CountryFlag countryId={targetStatic.id} state={state} className="w-12 h-8" />
                  <div className="min-w-0">
                    <h3 className="font-display text-2xl font-bold text-[var(--text-1)] leading-none uppercase truncate">
                      {targetDisplay.name}
                    </h3>
                    <div className="text-[13px] text-[var(--text-2)] mt-1">
                      {targetDisplay.leader} · {IDEOLOGY_DETAILS[targetState.ideology].name}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <BadgeChip
                    tone={isRevealed ? 'ok' : 'warn'}
                    icon={isRevealed ? <Eye className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                  >
                    {isRevealed ? 'İstihbarat Ağı Aktif' : 'Savaş Sisi'}
                  </BadgeChip>
                  <span className="font-mono-num text-xs text-[var(--text-3)]">
                    {isRevealed ? `${daysLeft} gün geçerli` : 'Detaylı veri kilitli'}
                  </span>
                </div>
              </div>

              {isRevealed ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
                        label="Toplam Ordu"
                        value={`${totalStrength}K`}
                        subValue={`${targetArmies.length} birlik · Güç: ${targetPower.total}`}
                        accentColor={ACCENT}
                        valueColor={ACCENT}
                        className="w-full"
                      />
                    </Tooltip>
                    <StatCard
                      label="Sanayi / Bölge"
                      value={`${targetState.totalFactories} Fab`}
                      subValue={`${targetProvs} bölge kontrolü`}
                      accentColor="#5BA8F0"
                    />
                    <StatCard
                      label="Hazine / Güç"
                      value={formatCompact(targetState.money)}
                      subValue={`${formatCompact(targetState.manpower)} İnsangücü`}
                      accentColor="#D4AF4F"
                      valueColor="var(--gold-hi)"
                    />
                    <StatCard
                      label="Teknoloji / Nükleer"
                      value={`${targetState.researchedTechs.length} Tek`}
                      subValue={`${targetState.nukes} ☢ Başlık`}
                      accentColor="#4FD1C5"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs uppercase tracking-wider font-bold text-[var(--text-2)]">
                      Tespit Edilen Kara Birlikleri ({targetArmies.length})
                    </div>
                    {targetArmies.length === 0 ? (
                      <EmptyState
                        icon={<Radio className="w-6 h-6" />}
                        title="Aktif Kara Birliği Yok"
                        description="Bu ülkenin sahada aktif bir kara ordusu tespit edilmedi."
                        accentColor={ACCENT}
                      />
                    ) : (
                      <div className="max-h-44 overflow-y-auto divide-y divide-[var(--line)]/70 border border-[var(--line)] bg-[var(--bg-1)] rounded-[8px]">
                        {targetArmies.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between px-3.5 py-2 text-[13px]"
                          >
                            <span className="text-[var(--text-1)] font-semibold">{a.name}</span>
                            <span className="font-mono-num font-bold text-[var(--gold-hi)]">
                              {getArmyTotal(a.units)}K · Moral %{Math.round(a.morale)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  {/* Animated Radar Sweep Banner */}
                  <div className="p-5 rounded-[9px] bg-[var(--bg-1)] border border-[var(--line)] flex flex-col sm:flex-row items-center gap-5">
                    <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 112 112" className="w-full h-full">
                        <circle cx="56" cy="56" r="50" fill="#0A0E14" stroke="rgba(111,207,151,0.35)" strokeWidth="1.5" />
                        <circle cx="56" cy="56" r="34" fill="none" stroke="rgba(111,207,151,0.22)" strokeDasharray="3 3" />
                        <circle cx="56" cy="56" r="18" fill="none" stroke="rgba(111,207,151,0.2)" />
                        <line x1="6" y1="56" x2="106" y2="56" stroke="rgba(111,207,151,0.16)" />
                        <line x1="56" y1="6" x2="56" y2="106" stroke="rgba(111,207,151,0.16)" />
                      </svg>
                      <svg
                        viewBox="0 0 112 112"
                        className="absolute inset-0 w-full h-full animate-radar-sweep pointer-events-none"
                      >
                        <defs>
                          <linearGradient id="radarBeam" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="rgba(111,207,151,0.55)" />
                            <stop offset="100%" stopColor="rgba(111,207,151,0)" />
                          </linearGradient>
                        </defs>
                        <path d="M56 56 L56 6 A50 50 0 0 1 99 31 Z" fill="url(#radarBeam)" />
                        <line x1="56" y1="56" x2="56" y2="6" stroke="#6FCF97" strokeWidth="2" />
                      </svg>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#6FCF97] shadow-[0_0_8px_#6FCF97]" />
                    </div>

                    <div className="space-y-2 text-center sm:text-left flex-1">
                      <h4 className="font-display text-lg font-bold uppercase tracking-wide text-[var(--text-1)]">
                        Sinyal İstihbaratı Kurulmadı
                      </h4>
                      <p className="text-[13px] text-[var(--text-2)] leading-relaxed">
                        {targetDisplay.name} iç bölgelerindeki orduları haritada anlık görebilmek, hazinesini ve atom araştırmalarını açığa çıkarmak için ajan ağı kurun (45 gün geçerli).
                      </p>
                      <div className="pt-1">
                        <ActionButton
                          variant="primary"
                          icon={<Radio className="w-4 h-4" />}
                          disabled={!canLaunchIntel}
                          onClick={() => onAction({ type: 'GATHER_INTEL', targetCountryId: selectedId })}
                        >
                          İstihbarat Başlat (12 DP · 4K)
                        </ActionButton>
                      </div>
                    </div>
                  </div>

                  {/* 3 Stepped Blurred/Locked Intelligence Preview Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        title: 'Kara Kuvvetleri & Moral',
                        icon: <Swords className="w-4 h-4 text-[#6FCF97]" />,
                        masked: '???K · ? Birlik',
                      },
                      {
                        title: 'Hazine & Sanayi Kapasitesi',
                        icon: <Coins className="w-4 h-4 text-[#D4AF4F]" />,
                        masked: '??? Para · ?? Fab.',
                      },
                      {
                        title: 'Teknoloji & Nükleer Program',
                        icon: <Atom className="w-4 h-4 text-[#4FD1C5]" />,
                        masked: '?? Tek · ☢ ?',
                      },
                    ].map((card) => (
                      <div
                        key={card.title}
                        className="p-3 rounded-[8px] bg-[var(--bg-0)]/85 border border-[var(--line)] space-y-2 opacity-75"
                      >
                        <div className="flex items-center justify-between text-xs text-[var(--text-2)]">
                          <span className="flex items-center gap-1.5 font-semibold">{card.icon} {card.title}</span>
                          <Lock className="w-3.5 h-3.5 text-[var(--text-3)]" />
                        </div>
                        <div className="font-mono-num text-base font-bold text-[var(--text-3)] select-none blur-[1.5px]">
                          {card.masked}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Action Strip */}
            <div className="pt-3.5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[var(--text-2)] font-mono-num">
                Mevcut Kaynak:{' '}
                <strong className="text-[var(--text-1)]">{Math.floor(myCountry.diplomacyPoints)} DP</strong> ·{' '}
                <strong className="text-[var(--gold-hi)]">{formatCompact(myCountry.money)} Para</strong>
              </div>
              <ActionButton
                variant="primary"
                icon={<Eye className="w-4 h-4" />}
                disabled={!canLaunchIntel}
                onClick={() => onAction({ type: 'GATHER_INTEL', targetCountryId: selectedId })}
              >
                {isRevealed ? 'Ağı Yenile (+45 Gün · 12 DP · 4K)' : 'İstihbarat Başlat (12 DP · 4K)'}
              </ActionButton>
            </div>
          </SurfaceCard>
        )}
      </div>
    </PanelShell>
  );
};
