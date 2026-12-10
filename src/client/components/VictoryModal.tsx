import React from 'react';
import { Trophy, RotateCcw } from 'lucide-react';
import type { ScenarioId, VictorySummary } from '../../shared/types.ts';
import { formatCompact, formatGameDate } from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { ActionButton, BadgeChip, SurfaceCard } from './ui/index.ts';

interface VictoryModalProps {
  victory: VictorySummary;
  scenarioId?: ScenarioId;
  onReturnToMenu: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({ victory, scenarioId, onReturnToMenu }) => {
  return (
    <div className="fixed inset-0 z-50 bg-[#05080D]/80 backdrop-blur-[5px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="animate-panel-in relative w-full max-w-[700px] cmd-panel ops-grid-bg rounded-[8px] overflow-hidden text-[var(--text-1)]"
      >
        <span className="brass-corner brass-corner-tl rounded-tl-[8px]" />
        <span className="brass-corner brass-corner-tr rounded-tr-[8px]" />
        <span className="brass-corner brass-corner-bl rounded-bl-[8px]" />
        <span className="brass-corner brass-corner-br rounded-br-[8px]" />

        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
        <div
          className="px-6 py-6 border-b border-[var(--line)] text-center"
          style={{
            background: 'radial-gradient(circle at top, rgba(212,175,79,0.2), rgba(16,23,34,0.96) 72%)',
          }}
        >
          <div className="w-14 h-14 mx-auto mb-3 rounded-[10px] bg-[var(--gold)]/15 border border-[var(--line-gold)] flex items-center justify-center">
            <Trophy className="w-8 h-8 text-[var(--gold-hi)]" />
          </div>
          <h2 className="font-display text-3xl font-bold tracking-[0.06em] uppercase text-[var(--text-1)]">
            {victory.winnerType === 'coalition' ? 'MÜTTEFİK KOALİSYON ZAFERİ' : 'MUTLAK ZAFER'}
          </h2>
          <p className="text-[15px] font-semibold text-[var(--gold-hi)] mt-1.5">
            {victory.winnerNames.join(' & ')} — Kara Bölgelerinin %{victory.controlPercent}’ini
            Kontrol Etti
          </p>
          <p className="text-xs text-[var(--text-2)] mt-1.5 font-mono-num">
            {formatGameDate(victory.day, scenarioId)} · Gün {victory.day} · Eşik %{victory.thresholdPercent}
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-xs font-bold uppercase tracking-widest text-[var(--text-2)]">
            Savaş İstatistikleri ve Sıralama
          </div>

          <SurfaceCard padding="none" className="overflow-hidden">
            <div className="divide-y divide-[var(--line)]/70 max-h-64 overflow-y-auto">
              {victory.rankings.map((r, i) => (
                <div
                  key={r.countryId}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num w-6 text-[var(--text-3)] font-bold">#{i + 1}</span>
                    <CountryFlag countryId={r.countryId} className="w-7 h-4.5" />
                    <span className="font-semibold text-[var(--text-1)] truncate">{r.name}</span>
                    {r.isHuman && <BadgeChip tone="gold">Oyuncu</BadgeChip>}
                  </div>
                  <div className="font-mono-num text-right text-[var(--text-2)] shrink-0">
                    <span className="text-[var(--gold-hi)] font-bold">%{r.controlPercent}</span> ·{' '}
                    <span className="text-[var(--ok)]">+{r.provinces} Bölge</span> ·{' '}
                    <span className="text-[var(--bad)]">
                      Kayıp: {formatCompact(r.casualtiesTaken * 1000)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <ActionButton
            size="lg"
            variant="primary"
            fullWidth
            icon={<RotateCcw className="w-4 h-4" />}
            onClick={onReturnToMenu}
          >
            Ana Menüye Dön ve Yeni Sefer Başlat
          </ActionButton>
        </div>
      </div>
    </div>
  );
};
