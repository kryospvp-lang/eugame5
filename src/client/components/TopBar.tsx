import React from 'react';
import {
  Pause,
  Play,
  Save,
  Volume2,
  VolumeX,
  HelpCircle,
  Wifi,
  WifiOff,
  Trophy,
  Bell,
  Music,
  Settings,
} from 'lucide-react';
import type { GameSpeed, GameState } from '../../shared/types.ts';
import {
  formatCompact,
  formatGameDate,
  getCountryDisplay,
  getPoliticalPowerStats,
} from '../../shared/utils/gameHelpers.ts';
import { AnimatedCounter } from './AnimatedCounter.tsx';
import { CountryFlag } from './CountryFlag.tsx';
import type { ActivePanelId } from './SideMenus.tsx';
import {
  IconCoins,
  IconFactoryBadge,
  IconManpowerBadge,
  IconDiplomacyTemple,
  IconUraniumAtom,
  IconCrown,
  IconPoliticalPower,
} from './GameIcons.tsx';
import { Tooltip } from './ui/index.ts';

interface TopBarProps {
  state: GameState;
  playerCountryId: string | null;
  isHost: boolean;
  connected: boolean;
  muted: boolean;
  unreadNotifications?: number;
  notificationsOpen?: boolean;
  onToggleNotifications?: () => void;
  onOpenPanel: (panel: ActivePanelId) => void;
  onTogglePause: () => void;
  onSetSpeed: (speed: GameSpeed) => void;
  onSaveGame: () => void;
  onToggleMute: () => void;
  musicEnabled?: boolean;
  onToggleMusic?: () => void;
  onOpenTutorial: () => void;
  onOpenLeaderboard: () => void;
  onOpenSettings?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  state,
  playerCountryId,
  isHost,
  connected,
  muted,
  unreadNotifications = 0,
  notificationsOpen = false,
  onToggleNotifications,
  onOpenPanel,
  onTogglePause,
  onSetSpeed,
  onSaveGame,
  onToggleMute,
  musicEnabled = true,
  onToggleMusic,
  onOpenTutorial,
  onOpenLeaderboard,
  onOpenSettings,
}) => {
  const country = playerCountryId ? state.countries[playerCountryId] : null;
  const countryDisplay = playerCountryId ? getCountryDisplay(state, playerCountryId) : null;
  const canControlClock = state.mode === 'singleplayer' || isHost;
  const netIncome = country?.economy.netIncome ?? 0;
  const hasEconomicAlert = Boolean(country?.macro?.bankrupt || (country?.activeCrises?.length ?? 0) > 0);
  const ppStats = playerCountryId ? getPoliticalPowerStats(state, playerCountryId) : null;

  return (
    <header className="fixed top-2.5 left-3 right-3 z-30 pointer-events-none flex items-center justify-between gap-2">
      {/* Left System Controls */}
      <div className="pointer-events-auto cmd-bar h-10 rounded-[6px] flex items-center divide-x divide-[var(--line)] shrink-0 overflow-hidden">
        {state.mode === 'multiplayer' && (
          <Tooltip content={connected ? 'Çok Oyunculu Bağlantı Aktif' : 'Bağlantı Kuruluyor...'}>
            <div
              className={`px-3 h-10 flex items-center ${
                connected ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
              }`}
            >
              {connected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            </div>
          </Tooltip>
        )}

        <Tooltip content="Mevcut harekâtı tarayıcı kayıt yuvasına kaydet">
          <button
            type="button"
            onClick={onSaveGame}
            className="px-3 h-10 flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-1)] hover:bg-[var(--bg-3)] hover:text-[var(--gold-hi)] transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 text-[var(--gold)]" />
            <span className="hidden xl:inline">Kaydet</span>
          </button>
        </Tooltip>

        <Tooltip content={muted ? 'Ses efektlerini aç' : 'Tüm ses efektlerini kapat'}>
          <button
            type="button"
            onClick={onToggleMute}
            className="w-10 h-10 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[var(--bad)]" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </Tooltip>

        {onToggleMusic && (
          <Tooltip content={musicEnabled ? 'Arka plan müziğini kapat' : 'Arka plan müziğini aç'}>
            <button
              type="button"
              onClick={onToggleMusic}
              className="w-10 h-10 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--gold-hi)] transition-colors cursor-pointer"
            >
              <Music
                className={`w-4 h-4 ${
                  musicEnabled && !muted ? 'text-[var(--gold)]' : 'text-[var(--text-3)]'
                }`}
              />
            </button>
          </Tooltip>
        )}

        <Tooltip content="Genelkurmay Rehberi ve kısayollar">
          <button
            type="button"
            onClick={onOpenTutorial}
            className="w-10 h-10 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--gold-hi)] transition-colors ui-btn-feedback cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </Tooltip>

        {onOpenSettings && (
          <Tooltip content="Bildirim hızı ve animasyon ayarları">
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-10 h-10 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--gold-hi)] transition-colors ui-btn-feedback cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
      </div>

      {/* Unified Center Resource, Nation & Date Command Ledger */}
      <div className="pointer-events-auto cmd-bar h-10 rounded-[6px] flex items-center divide-x divide-[var(--line)] overflow-x-auto no-scrollbar">
        <Tooltip content="Hükümet, Siyasi Kararlar ve Ülke Dönüşümleri panelini aç">
          <button
            type="button"
            onClick={() => playerCountryId && onOpenPanel('government')}
            className="px-3.5 h-10 flex items-center gap-2.5 shrink-0 bg-[var(--bg-2)]/70 hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
          >
            {playerCountryId && (
              <CountryFlag countryId={playerCountryId} state={state} className="w-7 h-4.5" />
            )}
            <span className="font-display text-base font-bold tracking-[0.06em] uppercase text-[var(--text-1)] whitespace-nowrap">
              {countryDisplay?.name || 'Gözlemci'}
            </span>
          </button>
        </Tooltip>

        {country && (
          <>
            <Tooltip
              content={
                <div className="space-y-1 font-mono-num">
                  <div className="font-sans font-bold text-[var(--gold-hi)]">Ulusal Hazine</div>
                  <div>Mevcut: {Math.round(country.money).toLocaleString('tr-TR')}</div>
                  <div>
                    Günlük Net:{' '}
                    <span style={{ color: netIncome >= 0 ? 'var(--ok)' : 'var(--bad)' }}>
                      {netIncome >= 0 ? '+' : ''}
                      {Math.round(netIncome).toLocaleString('tr-TR')}/gün
                    </span>
                  </div>
                  <div className="font-sans text-[var(--text-2)]">Ekonomi panelini açmak için tıklayın</div>
                </div>
              }
            >
              <button
                type="button"
                onClick={() => onOpenPanel('economy')}
                className={`relative px-3.5 h-10 flex items-center gap-2 shrink-0 hover:bg-[var(--bg-3)] transition-colors cursor-pointer ${
                  hasEconomicAlert ? 'bg-[#7F232C]/35' : ''
                }`}
              >
                <IconCoins className="w-4 h-4 shrink-0" />
                <AnimatedCounter
                  value={country.money}
                  formatter={(v) => formatCompact(v)}
                  deltaMinThreshold={150}
                  className="font-mono-num text-[13px] font-bold text-[var(--gold-hi)]"
                />
                <span
                  className="font-mono-num text-xs font-semibold"
                  style={{ color: netIncome >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                >
                  {netIncome >= 0 ? `+${formatCompact(netIncome)}` : formatCompact(netIncome)}
                </span>
              </button>
            </Tooltip>

            <Tooltip
              content={
                <div className="space-y-1 font-mono-num">
                  <div className="font-sans font-bold text-[#F0A94A]">Sanayi Kapasitesi</div>
                  <div>Toplam Fabrika: {country.totalFactories}</div>
                  <div>Verimlilik: %{Math.round(country.economy.factoryEfficiency)}</div>
                  <div className="font-sans text-[var(--text-2)]">Üretim hatlarını açmak için tıklayın</div>
                </div>
              }
            >
              <button
                type="button"
                onClick={() => onOpenPanel('production')}
                className="px-3 h-10 flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
              >
                <IconFactoryBadge className="w-4 h-4 shrink-0" />
                <span className="font-mono-num text-[13px] font-bold text-[var(--text-1)]">
                  {country.totalFactories}
                </span>
              </button>
            </Tooltip>

            <Tooltip
              content={
                <div className="space-y-1 font-mono-num">
                  <div className="font-sans font-bold text-[var(--text-1)]">Seferberlik İnsangücü</div>
                  <div>
                    Havuz: {formatCompact(country.manpower)} / {formatCompact(country.maxManpower)}
                  </div>
                  <div className="font-sans text-[var(--text-2)]">Ordu panelini açmak için tıklayın</div>
                </div>
              }
            >
              <button
                type="button"
                onClick={() => onOpenPanel('army')}
                className="px-3 h-10 flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
              >
                <IconManpowerBadge className="w-4 h-4 shrink-0" />
                <AnimatedCounter
                  value={country.manpower}
                  formatter={(v) => formatCompact(v)}
                  deltaMinThreshold={500}
                  className="font-mono-num text-[13px] font-bold text-[var(--text-1)]"
                />
              </button>
            </Tooltip>

            <Tooltip
              content={
                <div className="space-y-1 font-mono-num">
                  <div className="font-sans font-bold text-[var(--info)]">Diplomasi Puanı (DP)</div>
                  <div>
                    Mevcut: {Math.floor(country.diplomacyPoints)} / {country.maxDiplomacyPoints || 200}
                  </div>
                  <div>
                    İlişki Kapasitesi: {country.diplomaticCapacityUsed}/{country.diplomaticCapacityMax}
                  </div>
                </div>
              }
            >
              <button
                type="button"
                onClick={() => onOpenPanel('diplomacy')}
                className="px-3 h-10 flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
              >
                <IconDiplomacyTemple className="w-4 h-4 shrink-0" />
                <AnimatedCounter
                  value={country.diplomacyPoints}
                  formatter={(v) => String(Math.floor(v))}
                  deltaMinThreshold={2}
                  className="font-mono-num text-[13px] font-bold text-[var(--info)]"
                />
              </button>
            </Tooltip>

            <Tooltip
              content={
                <div className="space-y-1 font-mono-num">
                  <div className="font-sans font-bold text-[#A98BE8]">Siyasi Güç (SG)</div>
                  <div>
                    Mevcut: {Math.floor(ppStats?.current ?? 60)} / {ppStats?.max ?? 200}
                  </div>
                  <div>
                    Günlük: +{ppStats?.daily ?? 1.5} (Haftalık +{ppStats?.weekly ?? 10.5})
                  </div>
                </div>
              }
            >
              <button
                type="button"
                onClick={() => onOpenPanel('government')}
                className="px-3 h-10 flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
              >
                <IconPoliticalPower className="w-4 h-4 shrink-0" />
                <AnimatedCounter
                  value={ppStats?.current ?? 60}
                  formatter={(v) => String(Math.floor(v))}
                  deltaMinThreshold={2}
                  className="font-mono-num text-[13px] font-bold text-[#A98BE8]"
                />
              </button>
            </Tooltip>

            {(country.uranium > 0 || country.nukes > 0) && (
              <Tooltip
                content={
                  <div className="space-y-1 font-mono-num">
                    <div className="font-sans font-bold text-[#4FD1C5]">Nükleer Program</div>
                    <div>Uranyum Stoku: {Math.floor(country.uranium)}</div>
                    <div>Atom Bombası: {country.nukes}</div>
                  </div>
                }
              >
                <button
                  type="button"
                  onClick={() => onOpenPanel('research')}
                  className="px-3 h-10 flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
                >
                  <IconUraniumAtom className="w-4 h-4 shrink-0" />
                  <span className="font-mono-num text-[13px] font-bold text-[#4FD1C5]">
                    {Math.floor(country.uranium)}
                    {country.nukes > 0 ? ` · ☢${country.nukes}` : ''}
                  </span>
                </button>
              </Tooltip>
            )}
          </>
        )}

        {/* Game Clock & Speed Controls */}
        <div className="pl-3.5 pr-2.5 h-full flex items-center gap-2.5 shrink-0">
          <div className="flex flex-col leading-none min-w-[96px]">
            <span className="font-display text-sm font-bold tracking-wider uppercase text-[var(--text-1)] whitespace-nowrap">
              {formatGameDate(state.day, state.scenarioId)}
            </span>
            <div className="mt-1 h-[2px] w-full bg-[var(--bg-0)] overflow-hidden rounded-full">
              <div
                className="h-full transition-all duration-200 rounded-full"
                style={{
                  width: state.paused ? '35%' : `${((state.day % 30) / 30) * 100}%`,
                  backgroundColor: state.paused ? 'var(--gold)' : 'var(--ok)',
                }}
              />
            </div>
          </div>

          <Tooltip content={canControlClock ? 'Duraklat / Devam Et (Space)' : 'Yalnızca oda kurucusu yönetebilir'}>
            <button
              type="button"
              onClick={onTogglePause}
              disabled={!canControlClock}
              className={`w-7 h-7 rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer ${
                state.paused
                  ? 'bg-[var(--gold)] border-[var(--gold-hi)] text-[#0A0E14]'
                  : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-1)] hover:border-[var(--gold)]'
              } disabled:opacity-40`}
            >
              {state.paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
            </button>
          </Tooltip>

          <div className="flex items-center gap-0.5">
            {([1, 2, 4] as GameSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onSetSpeed(spd)}
                disabled={!canControlClock}
                className={`px-2 py-0.5 text-xs font-mono-num font-bold rounded-[4px] transition-colors cursor-pointer ${
                  state.speed === spd
                    ? 'bg-[var(--gold)] text-[#0A0E14]'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--bg-3)]'
                } disabled:opacity-40`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top Right Notifications & Victory Standings */}
      <div className="pointer-events-auto cmd-bar h-10 rounded-[6px] flex items-center divide-x divide-[var(--line)] shrink-0 overflow-hidden">
        {onToggleNotifications && (
          <Tooltip content="Olay Merkezi ve Bekleyen Kararlar">
            <button
              type="button"
              onClick={onToggleNotifications}
              className={`relative w-10 h-10 flex items-center justify-center transition-colors ui-btn-feedback cursor-pointer ${
                notificationsOpen
                  ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                  : 'text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--text-1)]'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-[4px] bg-[var(--gold)] text-[#0A0E14] font-mono-num text-xs font-bold flex items-center justify-center leading-none">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
          </Tooltip>
        )}
        <Tooltip content="Zafer İlerlemesi ve Büyük Güç Sıralaması">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="w-10 h-10 flex items-center justify-center hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
          >
            <IconCrown className="w-4.5 h-4.5" />
            <span className="sr-only">
              <Trophy />
            </span>
          </button>
        </Tooltip>
      </div>
    </header>
  );
};
