import React from 'react';
import { History, Swords, Trophy } from 'lucide-react';
import type { BattleHistoryEntry, GameState, MapDataStatic } from '../../../shared/types.ts';
import {
  getCountryDisplay,
  getProvinceStrategicValue,
} from '../../../shared/utils/gameHelpers.ts';
import { CountryFlag } from '../CountryFlag.tsx';
import {
  BadgeChip,
  EmptyState,
  PanelShell,
  ProgressBar,
  StatCard,
  SurfaceCard,
} from '../ui/index.ts';

export const BattlesPanel: React.FC<{
  state: GameState;
  mapData: MapDataStatic;
  onSelectBattle: (battleId: string) => void;
  onSelectReport?: (entry: BattleHistoryEntry) => void;
  onClose: () => void;
}> = ({ state, mapData, onSelectBattle, onSelectReport, onClose }) => {
  const activeBattles = Object.values(state.battles);
  const accentColor = '#E5645B';

  return (
    <PanelShell
      title="Aktif Muharebeler ve Savaş Kayıtları"
      subtitle="Cephe çatışmaları, ilerleme oranları ve tamamlanan muharebe raporları"
      icon={<Swords className="w-5 h-5" />}
      accentColor={accentColor}
      helpText="Cephelerde devam eden aktif çatışmaları ve tamamlanan muharebe kayıtlarını buradan takip edebilirsiniz."
      onClose={onClose}
      widthClass="max-w-[840px]"
    >
      <div className="space-y-5">
        {/* Active Battles */}
        <div className="space-y-2.5">
          <div className="text-xs uppercase tracking-wider font-bold text-[var(--bad)] flex items-center gap-2">
            <Swords className="w-4 h-4" />
            Aktif Cepheler ({activeBattles.length})
          </div>

          {activeBattles.length === 0 ? (
            <EmptyState
              icon={<Swords className="w-6 h-6" />}
              title="Aktif Kara Muharebesi Yok"
              description="Şu anda hiçbir cephede devam eden kara çatışması bulunmuyor."
              accentColor={accentColor}
            />
          ) : (
            <div className="space-y-2.5">
              {activeBattles.map((b) => {
                const provName =
                  mapData.provinces.find((p) => p.id === b.provinceId)?.name || b.provinceId;
                const atkDisp = getCountryDisplay(state, b.attackerCountryId);
                const defDisp = getCountryDisplay(state, b.defenderCountryId);
                const progress = Math.round(b.progress);

                return (
                  <SurfaceCard
                    key={b.id}
                    interactive
                    accentColor={accentColor}
                    padding="md"
                    onClick={() => onSelectBattle(b.id)}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <CountryFlag countryId={b.attackerCountryId} state={state} className="w-7 h-5" />
                        <span className="text-sm font-bold text-[var(--text-1)] truncate">
                          {atkDisp.name}{' '}
                          <span className="font-mono-num text-[var(--info)]">
                            ({b.attacker.currentStrength}K)
                          </span>
                        </span>
                        <BadgeChip tone="bad">VS</BadgeChip>
                        <CountryFlag countryId={b.defenderCountryId} state={state} className="w-7 h-5" />
                        <span className="text-sm font-bold text-[var(--text-1)] truncate">
                          {defDisp.name}{' '}
                          <span className="font-mono-num text-[var(--bad)]">
                            ({b.defender.currentStrength}K)
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-bold text-[var(--gold-hi)]">{provName}</div>
                          <div className="font-mono-num text-xs text-[var(--text-2)]">
                            İlerleme %{progress}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <ProgressBar value={progress} max={100} accentColor={accentColor} heightClass="h-1.5" />
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          )}
        </div>

        {/* Battle History */}
        <div className="space-y-2.5">
          <div className="text-xs uppercase tracking-wider font-bold text-[var(--text-2)] flex items-center gap-2">
            <History className="w-4 h-4" />
            Savaş Geçmişi ({state.battleHistory.length})
          </div>

          {state.battleHistory.length === 0 ? (
            <EmptyState
              icon={<History className="w-6 h-6" />}
              title="Tamamlanan Muharebe Kaydı Yok"
              description="Muharebeler sonuçlandığında komuta raporları burada arşivlenir."
              accentColor="#D4AF4F"
            />
          ) : (
            <SurfaceCard padding="none" className="overflow-hidden">
              <div className="divide-y divide-[var(--line)]/70 max-h-64 overflow-y-auto">
                {state.battleHistory.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onSelectReport?.(h)}
                    className="w-full px-4 py-3 text-left hover:bg-[var(--bg-3)]/60 transition-colors space-y-1 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center justify-between text-[13px] gap-2">
                      <div>
                        <span className="font-bold text-[var(--text-1)]">{h.provinceName}</span> ·{' '}
                        <span className="text-[var(--ok)] font-semibold">
                          Kazanan: {getCountryDisplay(state, h.winnerCountryId).name}
                        </span>
                      </div>
                      <div className="font-mono-num text-xs text-[var(--text-2)] shrink-0">
                        Kayıp: {h.attackerLosses}K / {h.defenderLosses}K · Gün {h.day}
                      </div>
                    </div>
                    {h.reasons && h.reasons.length > 0 && (
                      <div className="text-xs text-[var(--text-3)] truncate">{h.reasons[0]}</div>
                    )}
                  </button>
                ))}
              </div>
            </SurfaceCard>
          )}
        </div>
      </div>
    </PanelShell>
  );
};

export const LeaderboardPanel: React.FC<{
  state: GameState;
  mapData: MapDataStatic;
  onClose: () => void;
}> = ({ state, mapData, onClose }) => {
  const totalLand = Math.max(1, mapData.provinces.length);
  const counts: Record<string, number> = {};
  const vpCounts: Record<string, number> = {};
  let totalVp = 0;

  for (const mp of mapData.provinces) {
    const p = state.provinces[mp.id];
    const vp = p?.victoryPoints ?? getProvinceStrategicValue(state, mapData, mp.id);
    totalVp += vp;
    if (p) {
      counts[p.controllerId] = (counts[p.controllerId] || 0) + 1;
      vpCounts[p.controllerId] = (vpCounts[p.controllerId] || 0) + vp;
    }
  }
  const safeTotalVp = Math.max(1, totalVp);

  const rows = Object.values(state.countries)
    .filter((c) => !c.eliminated)
    .map((c) => {
      const provs = counts[c.id] || 0;
      const vp = vpCounts[c.id] || 0;
      const disp = getCountryDisplay(state, c.id);
      return {
        id: c.id,
        name: disp.name,
        provs,
        vp,
        vpPct: +((vp / safeTotalVp) * 100).toFixed(1),
        pct: +((provs / totalLand) * 100).toFixed(1),
        isHuman: c.isHuman,
        casualtiesInflicted: c.totalCasualtiesInflicted,
      };
    })
    .sort((a, b) => b.vp - a.vp || b.provs - a.provs)
    .slice(0, 15);

  const leader = rows[0];

  return (
    <PanelShell
      title={`Küresel Hâkimiyet Sıralaması (Hedef: %${state.victoryThreshold})`}
      subtitle="Stratejik zafer puanı ve toprak kontrolü sıralaması"
      icon={<Trophy className="w-5 h-5" />}
      accentColor="#D4AF4F"
      helpText="Haritadaki toplam kara bölgelerinin ve stratejik zafer puanlarının belirlenen yüzdesini tek başınıza veya resmî müttefiklerinizle birlikte kontrol ettiğinizde zafer kazanırsınız. Deniz bölgeleri hesaba katılmaz."
      onClose={onClose}
      widthClass="max-w-[840px]"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label="Zafer Eşiği"
            value={`%${state.victoryThreshold}`}
            subValue="İttifak puanları toplanır"
            accentColor="#D4AF4F"
            valueColor="var(--gold-hi)"
            icon={<Trophy className="w-4 h-4" />}
          />
          <StatCard
            label="Lider Güç"
            value={leader ? leader.name : '—'}
            subValue={leader ? `${leader.vp} VP (%${leader.vpPct})` : ''}
            accentColor="#5BA8F0"
          />
          <StatCard
            label="Toplam Stratejik Puan"
            value={`${totalVp} VP`}
            subValue={`${totalLand} kara bölgesi`}
            accentColor="#4FCB8A"
          />
        </div>

        <SurfaceCard padding="none" className="overflow-hidden">
          <div className="divide-y divide-[var(--line)]/70">
            {rows.map((r, idx) => (
              <div
                key={r.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-[13px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-num w-7 text-[var(--text-3)] font-bold">
                    #{idx + 1}
                  </span>
                  <CountryFlag countryId={r.id} state={state} className="w-7 h-5" />
                  <span className="font-semibold text-[var(--text-1)] truncate">{r.name}</span>
                  {r.isHuman && <BadgeChip tone="gold">Oyuncu</BadgeChip>}
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="w-32 hidden sm:block">
                    <ProgressBar
                      value={r.vpPct}
                      max={state.victoryThreshold}
                      accentColor="#D4AF4F"
                      heightClass="h-1.5"
                    />
                  </div>
                  <div className="font-mono-num text-right min-w-[140px]">
                    <span className="font-bold text-[var(--gold-hi)]">%{r.vpPct}</span>{' '}
                    <span className="text-[var(--text-2)]">
                      ({r.vp} VP · {r.provs} B.)
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="bg-[var(--bg-1)] border-[var(--line-gold)] flex items-center gap-2.5 text-[13px] text-[var(--gold-hi)]">
          <Trophy className="w-4 h-4 text-[var(--gold)] shrink-0" />
          <span>
            Resmî müttefik ülkelerin stratejik zafer puanları ve toprak yüzdeleri zafer hesaplamasında toplanır.
          </span>
        </SurfaceCard>
      </div>
    </PanelShell>
  );
};
