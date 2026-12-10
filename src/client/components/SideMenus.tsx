import React, { useState } from 'react';
import {
  Trophy,
  Globe,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  LogOut,
  HelpCircle,
  Eye,
  TrendingUp,
  Award,
} from 'lucide-react';
import type { MapMode } from '../../shared/types.ts';
import {
  IconHandshake,
  IconDiplomacyTemple,
  IconResearchFlask,
  IconGear,
  IconArmyHelmet,
  IconNavyAnchor,
  IconAirWing,
  IconBattlesTarget,
} from './GameIcons.tsx';

export type ActivePanelId =
  | 'army'
  | 'research'
  | 'government'
  | 'economy'
  | 'diplomacy'
  | 'production'
  | 'air'
  | 'navy'
  | 'intel'
  | 'battles'
  | 'leaderboard'
  | 'objectives'
  | null;

interface SideMenusProps {
  activePanel: ActivePanelId;
  onSelectPanel: (panel: ActivePanelId) => void;
  mapMode: MapMode;
  onChangeMapMode: (mode: MapMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCam: () => void;
  onOpenTutorial: () => void;
  onExitGame: () => void;
  activeBattleCount: number;
  hasAvailableResearch: boolean;
  completedObjectiveCount?: number;
  totalObjectiveCount?: number;
}

const RIGHT_STRATEGY_ITEMS: {
  id: Exclude<ActivePanelId, 'battles' | 'leaderboard' | 'objectives' | 'intel' | null>;
  label: string;
  accent: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'diplomacy', label: 'Diplomasi', accent: '#5BA8F0', Icon: IconHandshake },
  { id: 'economy', label: 'Ekonomi & Maliye', accent: '#D4AF4F', Icon: TrendingUp },
  { id: 'government', label: 'Hükümet & Dönüşümler', accent: '#A98BE8', Icon: IconDiplomacyTemple },
  { id: 'research', label: 'Araştırma', accent: '#4FD1C5', Icon: IconResearchFlask },
  { id: 'production', label: 'Üretim', accent: '#F0A94A', Icon: IconGear },
  { id: 'army', label: 'Ordu', accent: '#D4AF4F', Icon: IconArmyHelmet },
  { id: 'navy', label: 'Deniz Kuvvetleri', accent: '#3E8EDE', Icon: IconNavyAnchor },
  { id: 'air', label: 'Hava Kuvvetleri', accent: '#8FD3FF', Icon: IconAirWing },
];

const MAP_MODES: { id: MapMode; label: string }[] = [
  { id: 'political', label: 'Siyasi' },
  { id: 'military', label: 'Askerî' },
  { id: 'economic', label: 'Ekonomi' },
  { id: 'transport', label: 'Ulaşım' },
  { id: 'diplomacy', label: 'Diplomasi' },
  { id: 'supply', label: 'İkmal' },
  { id: 'terrain', label: 'Arazi' },
];

export const SideMenus: React.FC<SideMenusProps> = ({
  activePanel,
  onSelectPanel,
  mapMode,
  onChangeMapMode,
  onZoomIn,
  onZoomOut,
  onResetCam,
  onOpenTutorial,
  onExitGame,
  activeBattleCount,
  hasAvailableResearch,
  completedObjectiveCount = 0,
  totalObjectiveCount = 0,
}) => {
  const [mapLayerOpen, setMapLayerOpen] = useState(false);
  const currentMapLabel = MAP_MODES.find((m) => m.id === mapMode)?.label || 'Siyasi';

  return (
    <>
      {/* Right Primary Strategy Command Dock + Map Layer Selector */}
      <aside className="fixed right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        <div className="relative cmd-bar rounded-[6px] overflow-visible">
          <button
            type="button"
            onClick={() => setMapLayerOpen((v) => !v)}
            title={`Harita Katmanı: ${currentMapLabel}`}
            className={`w-12 h-12 rounded-[6px] flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer ${
              mapLayerOpen
                ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                : 'text-[var(--info)] hover:bg-[var(--bg-3)]'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span className="text-xs font-semibold text-[var(--text-1)] leading-none mt-1 truncate max-w-[44px]">
              {currentMapLabel}
            </span>
          </button>

          {mapLayerOpen && (
            <div className="absolute right-14 top-0 cmd-panel rounded-[6px] py-1 flex flex-col divide-y divide-[var(--line)] min-w-[146px] z-30">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)] px-3 py-1.5">
                Harita Katmanı
              </div>
              {MAP_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChangeMapMode(m.id);
                    setMapLayerOpen(false);
                  }}
                  className={`px-3 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mapMode === m.id
                      ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                      : 'text-[var(--text-2)] hover:bg-[var(--bg-2)] hover:text-[var(--text-1)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="cmd-bar rounded-[6px] flex flex-col divide-y divide-[var(--line)]">
          {RIGHT_STRATEGY_ITEMS.map(({ id, label, accent, Icon }) => {
            const active = activePanel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPanel(active ? null : id)}
                title={label}
                style={{
                  borderRight: active ? `2px solid ${accent}` : undefined,
                  backgroundColor: active ? `${accent}20` : undefined,
                  color: active ? accent : undefined,
                }}
                className={`group relative w-12 h-10 flex items-center justify-center transition-colors duration-150 cursor-pointer ${
                  active
                    ? ''
                    : id === 'research' && hasAvailableResearch
                    ? 'text-[#4FD1C5] hover:bg-[var(--bg-3)]'
                    : 'text-[var(--text-1)] hover:bg-[var(--bg-3)]'
                }`}
              >
                <Icon className="w-5 h-5 transition-transform duration-150 group-hover:scale-105" />
                {id === 'research' && hasAvailableResearch && !active && (
                  <span className="absolute right-0 top-1.5 bottom-1.5 w-[2px] bg-[#4FD1C5]" />
                )}
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-14 px-3 py-1.5 rounded-[6px] cmd-bar text-xs font-semibold text-[var(--text-1)] whitespace-nowrap shadow-xl">
                  {label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onSelectPanel(activePanel === 'intel' ? null : 'intel')}
            title="Askerî İstihbarat"
            style={{
              borderRight: activePanel === 'intel' ? '2px solid #6FCF97' : undefined,
              backgroundColor: activePanel === 'intel' ? '#6FCF9720' : undefined,
            }}
            className="group relative w-12 h-10 flex items-center justify-center transition-colors duration-150 text-[#6FCF97] hover:bg-[var(--bg-3)] cursor-pointer"
          >
            <Eye className="w-5 h-5 transition-transform duration-150 group-hover:scale-105" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-14 px-3 py-1.5 rounded-[6px] cmd-bar text-xs font-semibold text-[var(--text-1)] whitespace-nowrap shadow-xl">
              İstihbarat
            </span>
          </button>
        </div>
      </aside>

      {/* Left Operations & Battles Dock */}
      <aside className="fixed left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        <div className="cmd-bar rounded-[6px] flex flex-col divide-y divide-[var(--line)]">
          <button
            type="button"
            onClick={() => onSelectPanel(activePanel === 'battles' ? null : 'battles')}
            title="Aktif Muharebeler ve Savaş Geçmişi"
            className={`group relative w-11 h-10 flex items-center justify-center transition-colors duration-150 cursor-pointer ${
              activePanel === 'battles'
                ? 'bg-[var(--bg-3)] text-[var(--bad)]'
                : 'text-[var(--text-1)] hover:bg-[var(--bg-3)]'
            }`}
          >
            <IconBattlesTarget className="w-4.5 h-4.5" />
            {activeBattleCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-[4px] bg-[#9A2B36] text-white font-mono-num text-xs font-bold flex items-center justify-center border border-[var(--bg-0)]">
                {activeBattleCount}
              </span>
            )}
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-13 px-3 py-1.5 rounded-[6px] cmd-bar text-xs font-semibold text-[var(--text-1)] whitespace-nowrap shadow-xl">
              Muharebeler ({activeBattleCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel(activePanel === 'leaderboard' ? null : 'leaderboard')}
            title="Zafer İlerlemesi ve Sıralama"
            className={`group relative w-11 h-10 flex items-center justify-center transition-colors duration-150 cursor-pointer ${
              activePanel === 'leaderboard'
                ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                : 'text-[var(--gold)] hover:bg-[var(--bg-3)]'
            }`}
          >
            <Trophy className="w-4.5 h-4.5" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-13 px-3 py-1.5 rounded-[6px] cmd-bar text-xs font-semibold text-[var(--text-1)] whitespace-nowrap shadow-xl">
              Zafer Sıralaması
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel(activePanel === 'objectives' ? null : 'objectives')}
            title="Senaryo Görevleri ve Başarımlar"
            className={`group relative w-11 h-10 flex items-center justify-center transition-colors duration-150 cursor-pointer ${
              activePanel === 'objectives'
                ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                : 'text-[var(--gold-hi)] hover:bg-[var(--bg-3)]'
            }`}
          >
            <Award className="w-4.5 h-4.5" />
            {completedObjectiveCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-[4px] bg-[var(--gold)] text-[#0A0E14] font-mono-num text-xs font-bold flex items-center justify-center border border-[var(--bg-0)]">
                {completedObjectiveCount}
              </span>
            )}
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-13 px-3 py-1.5 rounded-[6px] cmd-bar text-xs font-semibold text-[var(--text-1)] whitespace-nowrap shadow-xl">
              Görevler ve Başarımlar{totalObjectiveCount > 0 ? ` (${completedObjectiveCount}/${totalObjectiveCount})` : ''}
            </span>
          </button>
        </div>

        {/* Camera Zoom & Utility Strip */}
        <div className="cmd-bar rounded-[6px] flex flex-col divide-y divide-[var(--line)]">
          <button
            type="button"
            onClick={onZoomIn}
            title="Yakınlaştır"
            className="w-11 h-9 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            title="Uzaklaştır"
            className="w-11 h-9 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetCam}
            title="Haritayı Ortala"
            className="w-11 h-9 flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--bg-3)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenTutorial}
            title="Öğretici / Yardım"
            className="w-11 h-9 flex items-center justify-center text-[var(--gold)] hover:bg-[var(--bg-3)] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onExitGame}
            title="Ana Menüye Dön"
            className="w-11 h-9 flex items-center justify-center text-[var(--bad)] hover:bg-[#7F232C]/65 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>
    </>
  );
};
