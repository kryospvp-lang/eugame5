import React, { useState } from 'react';
import { Swords, Shield, Hammer, CornerUpLeft, ChevronDown, ChevronUp } from 'lucide-react';
import type { ClientAction, FrontlineOrder, GameState } from '../../shared/types.ts';
import { getArmyTotal, getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';

interface FrontlineBarProps {
  state: GameState;
  playerCountryId: string;
  hasMpBadge?: boolean;
  onAction: (action: ClientAction) => void;
  onFocusProvince?: (provinceId: string) => void;
}

const ORDERS: {
  id: FrontlineOrder;
  label: string;
  desc: string;
  activeCls: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'attack',
    label: 'Saldır',
    desc: 'Cephedeki ordular taarruza geçer (+%14 güç)',
    activeCls: 'bg-[#7F232C] border-[#E5645B] text-white',
    icon: Swords,
  },
  {
    id: 'defend',
    label: 'Savun',
    desc: 'Mevcut sınırı korur ve siper alır (+%10 savunma)',
    activeCls: 'bg-[#18314D] border-[#5BA8F0] text-[#EEF1F6]',
    icon: Shield,
  },
  {
    id: 'entrench',
    label: 'Tahkim',
    desc: 'Hızlı derin tahkimat kazar (+%40 siper bonusu)',
    activeCls: 'bg-[var(--gold)]/22 border-[var(--gold)] text-[var(--gold-hi)]',
    icon: Hammer,
  },
  {
    id: 'retreat',
    label: 'Çekil',
    desc: 'Orduları cepheden iç hatlara çeker',
    activeCls: 'bg-[var(--bg-3)] border-[var(--text-2)] text-[var(--text-1)]',
    icon: CornerUpLeft,
  },
];

export const FrontlineBar: React.FC<FrontlineBarProps> = ({
  state,
  playerCountryId,
  hasMpBadge,
  onAction,
  onFocusProvince,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const playerFrontlines = Object.values(state.frontlines || {}).filter(
    (f) => f.countryId === playerCountryId
  );
  if (playerFrontlines.length === 0) return null;

  return (
    <div
      className={`fixed left-15 z-24 w-[290px] max-w-[calc(100vw-5rem)] cmd-panel rounded-[8px] overflow-hidden text-xs pointer-events-auto ${
        hasMpBadge ? 'top-21' : 'top-13'
      }`}
    >
      <div
        className="h-[2px] w-full"
        style={{
          background: 'linear-gradient(90deg, var(--gold), rgba(212,175,79,0.25) 75%, transparent)',
        }}
      />
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="w-full px-3.5 py-2 bg-[var(--bg-0)] border-b border-[var(--line)] flex items-center justify-between text-left hover:bg-[var(--bg-2)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Swords className="w-4 h-4 text-[var(--gold)]" />
          <span className="font-display text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-1)]">
            Aktif Cepheler ({playerFrontlines.length})
          </span>
        </div>
        {collapsed ? (
          <ChevronDown className="w-4 h-4 text-[var(--text-2)]" />
        ) : (
          <ChevronUp className="w-4 h-4 text-[var(--text-2)]" />
        )}
      </button>

      {!collapsed && (
        <div className="divide-y divide-[var(--line)] max-h-[42vh] overflow-y-auto">
          {playerFrontlines.map((fl) => {
            const enemyDisp = getCountryDisplay(state, fl.enemyCountryId);
            const assignedArmies = fl.assignedArmyIds
              .map((id) => state.armies[id])
              .filter((a) => a && getArmyTotal(a.units) > 0);
            const totalK = assignedArmies.reduce((sum, a) => sum + getArmyTotal(a.units), 0);
            const focusProv = fl.provinceIds[0] || fl.targetProvinceIds[0];

            return (
              <div key={fl.id} className="p-3 space-y-2.5 bg-[var(--bg-1)]">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => focusProv && onFocusProvince?.(focusProv)}
                    className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer"
                    title="Haritada bu cepheye odaklan"
                  >
                    <CountryFlag
                      countryId={fl.enemyCountryId}
                      state={state}
                      className="w-6 h-4 shrink-0"
                    />
                    <span className="font-semibold text-[13px] text-[var(--text-1)] truncate">
                      {enemyDisp.name}
                    </span>
                  </button>
                  <span className="font-mono-num text-xs font-semibold text-[var(--gold-hi)] shrink-0">
                    {assignedArmies.length} Ordu · {totalK}K
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {ORDERS.map((ord) => {
                    const Icon = ord.icon;
                    const active = fl.order === ord.id;
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        title={ord.desc}
                        onClick={() =>
                          onAction({
                            type: 'SET_FRONTLINE_ORDER',
                            frontlineId: fl.id,
                            order: ord.id,
                          })
                        }
                        className={`py-1.5 px-1 rounded-[5px] border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                          active
                            ? ord.activeCls
                            : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--line-gold)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="leading-none">{ord.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
