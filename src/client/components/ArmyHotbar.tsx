import React from 'react';
import { Plus, Swords, Navigation, CornerUpLeft, AlertTriangle } from 'lucide-react';
import type { GameState, MapDataStatic } from '../../shared/types.ts';
import { getArmyTotal } from '../../shared/utils/gameHelpers.ts';
import { IconArmyHelmet } from './GameIcons.tsx';

interface ArmyHotbarProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  selectedArmyId: string | null;
  onSelectArmy: (armyId: string, provinceId: string) => void;
  onOpenArmyPanel: () => void;
}

export const ArmyHotbar: React.FC<ArmyHotbarProps> = ({
  state,
  mapData,
  playerCountryId,
  selectedArmyId,
  onSelectArmy,
  onOpenArmyPanel,
}) => {
  const myArmies = Object.values(state.armies)
    .filter((a) => a.countryId === playerCountryId && getArmyTotal(a.units) > 0)
    .sort((a, b) => getArmyTotal(b.units) - getArmyTotal(a.units))
    .slice(0, 6);

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 cmd-bar rounded-[7px] flex items-stretch divide-x divide-[var(--line)] pointer-events-auto overflow-hidden">
      {myArmies.map((army) => {
        const total = getArmyTotal(army.units);
        const selected = selectedArmyId === army.id;
        const provName =
          mapData.provinces.find((p) => p.id === army.provinceId)?.name || army.provinceId;

        return (
          <button
            key={army.id}
            type="button"
            onClick={() => onSelectArmy(army.id, army.provinceId)}
            title={`${army.name} (${total}K) · ${provName}${
              army.encircled ? ' · KUŞATILDI!' : ''
            } · Cephane %${Math.round(army.ammo ?? 100)}`}
            className={`group relative w-20 h-15 flex flex-col items-center justify-between px-2 py-1.5 transition-colors cursor-pointer ${
              selected
                ? 'bg-[var(--gold)]/20 border-t-2 border-t-[var(--gold)]'
                : army.encircled
                ? 'bg-[#3B0D16]/75 border-t-2 border-t-[var(--bad)] hover:bg-[#4D1320]'
                : 'hover:bg-[var(--bg-3)]'
            }`}
          >
            <div className="w-full flex items-center justify-center relative">
              <IconArmyHelmet className="w-5 h-5" />
              {army.encircled && (
                <AlertTriangle className="w-3 h-3 text-[var(--bad)] absolute top-0 left-0" />
              )}
              {army.isRetreating && (
                <CornerUpLeft className="w-3 h-3 text-[var(--warn)] absolute top-0 right-0" />
              )}
              {!army.isRetreating && army.inBattleId && (
                <Swords className="w-3 h-3 text-[var(--bad)] absolute top-0 right-0" />
              )}
              {!army.isRetreating && !army.inBattleId && army.path.length > 0 && (
                <Navigation className="w-3 h-3 text-[var(--info)] absolute top-0 right-0" />
              )}
            </div>
            <div className="w-full flex items-center justify-between gap-1 text-xs leading-none">
              <span
                className={`font-mono-num font-bold ${
                  army.encircled ? 'text-[var(--bad)]' : 'text-[var(--gold-hi)]'
                }`}
              >
                {total}K
              </span>
              <span className="text-[var(--text-2)] truncate max-w-[36px]">{provName}</span>
            </div>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenArmyPanel}
        title="Yeni Ordu / Asker Yetiştir"
        className="w-20 h-15 hover:bg-[var(--bg-3)] transition-colors flex flex-col items-center justify-center gap-1 text-[var(--gold)] cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span className="text-xs font-semibold text-[var(--text-1)] leading-none">Ordu Ekle</span>
      </button>
    </div>
  );
};
