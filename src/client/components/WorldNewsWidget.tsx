import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Newspaper } from 'lucide-react';
import type { GameState, ScenarioId, WorldNewsCategory, WorldNewsItem } from '../../shared/types.ts';
import { formatGameDate, getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import type { ActivePanelId } from './SideMenus.tsx';

interface WorldNewsWidgetProps {
  news: WorldNewsItem[];
  scenarioId: ScenarioId;
  activePanel: ActivePanelId;
  state?: GameState;
  onFocusCountry?: (countryId: string) => void;
}

type NewsFilter = 'all' | 'war' | 'diplomacy' | 'crisis' | 'economy' | 'event';

const FILTERS: { id: NewsFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'war', label: 'Savaş' },
  { id: 'diplomacy', label: 'Diplomasi' },
  { id: 'crisis', label: 'Kriz' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'event', label: 'Olay' },
];

const CATEGORY_META: Record<WorldNewsCategory, { label: string; colorClass: string }> = {
  war: { label: 'Savaş', colorClass: 'text-[var(--bad)]' },
  peace: { label: 'Barış', colorClass: 'text-[var(--ok)]' },
  diplomacy: { label: 'Diplomasi', colorClass: 'text-[var(--info)]' },
  crisis: { label: 'Kriz', colorClass: 'text-[var(--bad)]' },
  economy: { label: 'Ekonomi', colorClass: 'text-[var(--warn)]' },
  formable: { label: 'İlan', colorClass: 'text-[var(--gold-hi)]' },
  event: { label: 'Gündem', colorClass: 'text-[var(--gold)]' },
};

export const WorldNewsWidget: React.FC<WorldNewsWidgetProps> = ({
  news,
  scenarioId,
  activePanel,
  state,
  onFocusCountry,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<NewsFilter>('all');

  const filteredNews = useMemo(() => {
    if (filter === 'all') return news;
    if (filter === 'diplomacy') {
      return news.filter(
        (n) => n.category === 'diplomacy' || n.category === 'peace' || n.category === 'formable'
      );
    }
    return news.filter((n) => n.category === filter);
  }, [news, filter]);

  if (activePanel) return null;

  const latest = news[0];
  const latestMeta = latest ? CATEGORY_META[latest.category] || CATEGORY_META.event : null;

  return (
    <div className="fixed bottom-3 left-3 z-22 w-[320px] sm:w-[365px] max-w-[calc(100vw-1.5rem)]">
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full cmd-bar rounded-[7px] px-3.5 py-2 flex items-center justify-between gap-2.5 text-left hover:border-[var(--gold)] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Newspaper className="w-4 h-4 text-[var(--gold)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--gold-hi)]">
                <span>Dünya Gündemi</span>
                {latestMeta && (
                  <span className={`font-semibold ${latestMeta.colorClass}`}>
                    · {latestMeta.label}
                  </span>
                )}
              </div>
              <div className="text-[13px] text-[var(--text-1)] truncate">
                {latest ? latest.headline : 'Dünya genelinde diplomatik sükûnet sürüyor.'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {news.length > 0 && (
              <span className="font-mono-num text-xs font-semibold text-[var(--text-2)]">
                {news.length}
              </span>
            )}
            <ChevronUp className="w-4 h-4 text-[var(--text-2)]" />
          </div>
        </button>
      ) : (
        <div className="cmd-panel rounded-[8px] border border-[var(--line-gold)] overflow-hidden flex flex-col max-h-[350px] shadow-2xl">
          <div
            className="h-[2px] w-full shrink-0"
            style={{
              background: 'linear-gradient(90deg, var(--gold), rgba(212,175,79,0.25) 75%, transparent)',
            }}
          />

          {/* Header */}
          <div className="px-3.5 py-2.5 bg-[var(--bg-0)] border-b border-[var(--line)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-[var(--gold)]" />
              <span className="font-display text-sm font-bold tracking-[0.06em] uppercase text-[var(--text-1)]">
                Dünya Gündemi
              </span>
              <span className="font-mono-num text-xs text-[var(--text-2)]">
                ({filteredNews.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="Küçült"
              className="w-7 h-7 rounded-[5px] border border-[var(--line)] bg-[var(--bg-2)] hover:bg-[var(--bg-3)] text-[var(--text-2)] hover:text-[var(--text-1)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Filter Strip */}
          <div className="px-2.5 py-2 bg-[var(--bg-1)] border-b border-[var(--line)] flex items-center gap-1.5 overflow-x-auto shrink-0">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-[5px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  filter === f.id
                    ? 'bg-[var(--gold)]/20 text-[var(--gold-hi)] border border-[var(--gold)]'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)] border border-transparent'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Feed List */}
          <div className="overflow-y-auto divide-y divide-[var(--line)]/70 bg-[var(--bg-1)]">
            {filteredNews.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-3)]">
                Bu kategoride henüz haber bulunmuyor.
              </div>
            ) : (
              filteredNews.slice(0, 35).map((item) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.event;
                const primaryName =
                  item.primaryCountryId && state
                    ? getCountryDisplay(state, item.primaryCountryId).name
                    : item.primaryCountryId;
                const canFocus = Boolean(item.primaryCountryId && onFocusCountry);
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (item.primaryCountryId && onFocusCountry) {
                        onFocusCountry(item.primaryCountryId);
                      }
                    }}
                    title={canFocus ? `${primaryName} başkentine odaklan` : undefined}
                    className={`px-3.5 py-2.5 space-y-1 transition-colors ${
                      canFocus ? 'hover:bg-[var(--bg-3)]/70 cursor-pointer' : 'hover:bg-[var(--bg-2)]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {item.primaryCountryId && state && (
                          <CountryFlag
                            countryId={item.primaryCountryId}
                            state={state}
                            className="w-5 h-3.5 shrink-0"
                          />
                        )}
                        <span className={`font-sans font-bold ${meta.colorClass}`}>
                          {meta.label}
                        </span>
                        {primaryName && (
                          <span className="font-sans text-[var(--text-2)] truncate">
                            · {primaryName}
                          </span>
                        )}
                      </div>
                      <span className="text-[var(--text-3)] shrink-0">
                        {formatGameDate(item.day, scenarioId)}
                      </span>
                    </div>
                    <div className="text-[13px] font-bold text-[var(--text-1)] leading-snug">
                      {item.headline}
                    </div>
                    <div className="text-xs text-[var(--text-2)] leading-snug">{item.detail}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
