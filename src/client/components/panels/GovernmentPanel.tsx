import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Coins,
  Crown,
  Handshake,
  Info,
  Lock,
  Megaphone,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  ClientAction,
  FormableSpec,
  GameState,
  IdeologyType,
  MapDataStatic,
  PoliticalDecisionCategory,
} from '../../../shared/types.ts';
import { FOCUS_TREE, IDEOLOGY_DETAILS } from '../../../shared/data/focusTree.ts';
import {
  DECISION_CATEGORY_LABELS,
  POLITICAL_DECISIONS,
  type PoliticalDecisionSpec,
  evaluateFormable,
  evaluateFormableQuestChain,
  evaluatePoliticalDecision,
  formatCompact,
  getCountryDisplay,
  getFormablesForCountry,
  getPoliticalPowerStats,
  getSocietyPoliticsBreakdown,
} from '../../../shared/utils/gameHelpers.ts';
import { CountryFlag } from '../CountryFlag.tsx';
import { IconPoliticalPower } from '../GameIcons.tsx';
import {
  ActionButton,
  BadgeChip,
  EmptyState,
  PanelShell,
  ProgressBar,
  StatCard,
  SurfaceCard,
  TabStrip,
} from '../ui/index.ts';

interface GovernmentPanelProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#A98BE8';

const IDEOLOGY_ORDER: IdeologyType[] = ['communism', 'democracy', 'fascism', 'monarchy'];

const CATEGORY_META: Record<
  PoliticalDecisionCategory,
  { color: string; icon: React.ReactNode }
> = {
  economy: { color: '#D4AF4F', icon: <Coins className="w-3.5 h-3.5" /> },
  military: { color: '#E5645B', icon: <Shield className="w-3.5 h-3.5" /> },
  social: { color: '#4FCB8A', icon: <Users className="w-3.5 h-3.5" /> },
  diplomacy: { color: '#5BA8F0', icon: <Handshake className="w-3.5 h-3.5" /> },
  propaganda: { color: '#A98BE8', icon: <Megaphone className="w-3.5 h-3.5" /> },
};

const DECISION_CATEGORIES: Array<{ id: 'all' | PoliticalDecisionCategory; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'economy', label: DECISION_CATEGORY_LABELS.economy },
  { id: 'military', label: DECISION_CATEGORY_LABELS.military },
  { id: 'social', label: DECISION_CATEGORY_LABELS.social },
  { id: 'diplomacy', label: DECISION_CATEGORY_LABELS.diplomacy },
  { id: 'propaganda', label: DECISION_CATEGORY_LABELS.propaganda },
];

type ConfirmPayload =
  | { kind: 'decision'; spec: PoliticalDecisionSpec; pp: number; money: number; dp: number }
  | { kind: 'ideology'; ideology: IdeologyType; money: number; dp: number }
  | { kind: 'formable'; spec: FormableSpec };

function fmtSignedPct(val: number): string {
  const pct = Math.round(val * 100);
  if (pct === 0) return '%0';
  return pct > 0 ? `+%${pct}` : `%${pct}`;
}

export const GovernmentPanel: React.FC<GovernmentPanelProps> = ({
  state,
  mapData,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const [tab, setTab] = useState<'decisions' | 'ideology' | 'focus' | 'formables'>('decisions');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PoliticalDecisionCategory>('all');
  const [hoveredDecisionId, setHoveredDecisionId] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<ConfirmPayload | null>(null);
  const [relocateTargetId, setRelocateTargetId] = useState<string>('');

  const country = state.countries[playerCountryId];

  const provinceNameMap = useMemo(
    () => new Map(mapData.provinces.map((p) => [p.id, p.name])),
    [mapData.provinces]
  );

  const controlledProvs = useMemo(
    () =>
      Object.values(state.provinces)
        .filter((p) => p.controllerId === playerCountryId)
        .map((p) => ({
          id: p.id,
          name: provinceNameMap.get(p.id) || p.id,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    [state.provinces, playerCountryId, provinceNameMap]
  );

  const formableEntries = useMemo(() => {
    if (!country) return [];
    return getFormablesForCountry(playerCountryId)
      .map((spec) => ({
        spec,
        evalRes: evaluateFormable(state, mapData, playerCountryId, spec),
      }))
      .filter((entry) => entry.evalRes.mapSupported);
  }, [country, mapData, playerCountryId, state]);

  const ppStats = useMemo(
    () => getPoliticalPowerStats(state, playerCountryId),
    [state, playerCountryId]
  );

  const breakdown = useMemo(
    () => getSocietyPoliticsBreakdown(state, playerCountryId),
    [state, playerCountryId]
  );

  const evaluatedDecisions = useMemo(() => {
    if (!country) return [];
    const statusOrder: Record<string, number> = {
      available: 0,
      pending: 1,
      cooldown: 2,
      insufficient_resources: 3,
      locked: 4,
      completed_onetime: 5,
    };
    return POLITICAL_DECISIONS.filter(
      (dec) => categoryFilter === 'all' || dec.category === categoryFilter
    )
      .map((spec) => ({
        spec,
        evalRes: evaluatePoliticalDecision(state, playerCountryId, spec),
      }))
      .sort((a, b) => {
        const diff = (statusOrder[a.evalRes.status] ?? 9) - (statusOrder[b.evalRes.status] ?? 9);
        if (diff !== 0) return diff;
        return a.spec.ppCost - b.spec.ppCost;
      });
  }, [categoryFilter, country, playerCountryId, state]);

  if (!country) return null;

  const { society, politics } = country;
  const display = getCountryDisplay(state, playerCountryId);
  const pendingEvents = politics.pendingEvents || [];

  const executeConfirmedAction = () => {
    if (!confirmModal) return;
    if (confirmModal.kind === 'decision') {
      onAction({ type: 'POLITICAL_DECISION', decisionId: confirmModal.spec.id });
    } else if (confirmModal.kind === 'ideology') {
      onAction({ type: 'SWITCH_IDEOLOGY', ideology: confirmModal.ideology });
    } else if (confirmModal.kind === 'formable') {
      onAction({ type: 'FORM_NATION', formableId: confirmModal.spec.id });
    }
    setConfirmModal(null);
  };

  return (
    <PanelShell
      title="Hükümet, Toplum ve Devlet"
      subtitle="Siyasi kararlar, yönetim biçimi, ulusal odak ağacı ve tarihî devlet dönüşümleri"
      icon={<Crown className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Siyasi Güç, devlet istikrarı ve halk memnuniyetini yönetin; kapsamlı siyasi kararlar çıkarın, rejim karşılaştırıp yönetim biçimi değiştirin, ulusal odak ağacında ilerleyin veya tarihî devlet dönüşümlerini ilan edin."
      onClose={onClose}
      widthClass="max-w-[1140px]"
    >
      <div className="space-y-4">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative group">
            <StatCard
              label="Siyasi Güç"
              value={Math.floor(ppStats.current)}
              subValue={`/${ppStats.max} · +${ppStats.daily}/g`}
              valueColor={ACCENT}
              accentColor={ACCENT}
              icon={<IconPoliticalPower className="w-4 h-4" />}
            />
            <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-64 p-3 rounded-[8px] bg-[var(--bg-0)] border border-[var(--line-gold)] space-y-1.5 shadow-xl">
              <div className="text-xs font-semibold text-[var(--gold-hi)] border-b border-[var(--line)] pb-1 flex items-center gap-1">
                <Info className="w-3.5 h-3.5" /> Günlük Akış (+{ppStats.daily}/gün)
              </div>
              {ppStats.factors.map((f) => (
                <div key={f.label} className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-2)]">{f.label}</span>
                  <span
                    className="font-mono-num font-semibold"
                    style={{ color: f.delta >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                  >
                    {f.delta >= 0 ? `+${f.delta}` : f.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {[
            { key: 'stability', label: 'İstikrar', val: Math.round(politics.stability), factors: breakdown.stability, inv: false },
            { key: 'rulingSupport', label: 'İktidar Desteği', val: Math.round(politics.rulingSupport), factors: breakdown.rulingSupport, inv: false },
            { key: 'happiness', label: 'Halk Mutluluğu', val: Math.round(society.happiness), factors: breakdown.happiness, inv: false },
            { key: 'education', label: 'Eğitim', val: Math.round(society.education), factors: null, inv: false, extra: `Refah %${Math.round(society.livingStandard)}` },
            { key: 'warWeariness', label: 'Savaş Yorgunluğu', val: Math.round(society.warWeariness), factors: breakdown.warWeariness, inv: true },
          ].map((m) => (
            <div key={m.key} className="relative group">
              <SurfaceCard padding="sm" className="h-full flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)]">
                    {m.label}
                  </span>
                  <span className="font-mono-num text-lg font-bold text-[var(--text-1)]">
                    %{m.val}
                  </span>
                </div>
                <ProgressBar value={m.val} invertThresholds={m.inv} heightClass="h-1.5" />
                {m.extra && (
                  <div className="text-xs text-[var(--text-2)] font-mono-num">{m.extra}</div>
                )}
              </SurfaceCard>

              {m.factors && (
                <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-56 p-3 rounded-[8px] bg-[var(--bg-0)] border border-[var(--line)] space-y-1 shadow-xl">
                  <div className="text-xs font-semibold text-[var(--text-1)] border-b border-[var(--line)] pb-1">
                    Etken Dağılımı
                  </div>
                  {m.factors.map((f) => (
                    <div key={f.label} className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-2)] truncate pr-2">{f.label}</span>
                      <span
                        className="font-mono-num font-semibold shrink-0"
                        style={{ color: f.delta >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                      >
                        {f.delta >= 0 ? `+${f.delta}` : f.delta}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Binding War Weariness Warning */}
        {(society.warWeariness >= 30 || politics.lastCrisisNote) && (
          <SurfaceCard
            className={
              society.warWeariness >= 68
                ? 'border-[var(--bad)]/55 bg-[#241013]'
                : 'border-[var(--warn)]/45 bg-[#221A0E]'
            }
          >
            {society.warWeariness >= 30 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle
                    className="w-4 h-4 shrink-0"
                    style={{ color: society.warWeariness >= 68 ? 'var(--bad)' : 'var(--warn)' }}
                  />
                  <span>
                    {society.warWeariness >= 68
                      ? `KRİTİK SAVAŞ YORGUNLUĞU (%${Math.round(society.warWeariness)}) — Darbe ve İsyan Riski!`
                      : `Savaş Yorgunluğu Baskısı (%${Math.round(society.warWeariness)})`}
                  </span>
                </div>
                <span className="font-mono-num text-xs text-[var(--text-2)]">
                  Üretim -%{Math.round((society.warWeariness - 25) * 0.45)} · Seferberlik -%
                  {Math.round((society.warWeariness - 30) * 0.55)}
                  {society.warWeariness >= 55
                    ? ` · Ordu Gücü -%${Math.min(16, Math.round((society.warWeariness - 50) * 0.3))}`
                    : ''}
                </span>
              </div>
            )}
            {politics.lastCrisisNote && (
              <div className="text-xs text-[var(--bad)] font-mono-num mt-1">
                {politics.lastCrisisNote}
                {(politics.coupCount || 0) > 0 ? ` (Toplam Darbe: ${politics.coupCount})` : ''}
              </div>
            )}
          </SurfaceCard>
        )}

        {/* Capital Fall / Exile / Demilitarization Banner */}
        {(country.capitalFallen ||
          country.exileGovernment ||
          country.capitalRelocation ||
          (country.demilitarizedUntilDay && state.day < country.demilitarizedUntilDay)) && (
          <SurfaceCard className="border-[var(--bad)]/45 bg-[#241013] space-y-2 text-[13px]">
            {(country.capitalFallen || country.exileGovernment) && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[var(--text-1)]">
                  <AlertTriangle className="w-4 h-4 text-[var(--bad)] shrink-0" />
                  <div>
                    <span className="font-bold text-[var(--bad)]">
                      {country.exileGovernment
                        ? 'Sürgün Hükümeti Aktif (-%32 Sanayi · -%35 Vergi · -%15 Komuta)'
                        : 'Başkent Düştü (-%24 Sanayi · -%22 Vergi · -%10 Komuta)'}
                    </span>
                    <span className="text-xs text-[var(--text-2)] ml-2">
                      {country.exileGovernment
                        ? 'Toprak kalmadı; müttefiklerin savaşı devam ediyor.'
                        : 'Başkent düşman elinde. Güvenli bir eyalete yeni başkent kurabilirsiniz.'}
                    </span>
                  </div>
                </div>

                {country.capitalRelocation ? (
                  <BadgeChip tone="gold" className="font-mono-num">
                    Yeni Başkent: {provinceNameMap.get(country.capitalRelocation.targetProvinceId) || country.capitalRelocation.targetProvinceId} ({country.capitalRelocation.daysRemaining}g)
                  </BadgeChip>
                ) : controlledProvs.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <select
                      value={relocateTargetId || controlledProvs[0].id}
                      onChange={(e) => setRelocateTargetId(e.target.value)}
                      className="px-3 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-xs text-[var(--text-1)]"
                    >
                      {controlledProvs.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.name}
                        </option>
                      ))}
                    </select>
                    <ActionButton
                      size="sm"
                      variant="primary"
                      disabled={ppStats.current < 20 || country.money < 6000}
                      onClick={() =>
                        onAction({
                          type: 'RELOCATE_CAPITAL',
                          provinceId: relocateTargetId || controlledProvs[0].id,
                        })
                      }
                      className="font-mono-num"
                    >
                      Başkenti Taşı (20 SG · 6K)
                    </ActionButton>
                  </div>
                ) : null}
              </div>
            )}

            {country.demilitarizedUntilDay && state.day < country.demilitarizedUntilDay && (
              <div className="text-xs text-[var(--warn)] font-mono-num">
                Silahsızlanma Anlaşması: {country.demilitarizedUntilDay - state.day} gün boyunca yeni asker eğitilemez.
              </div>
            )}
          </SurfaceCard>
        )}

        {/* Active Event Chains */}
        {pendingEvents.length > 0 && (
          <SurfaceCard padding="sm" className="border-[#A98BE8]/45 flex flex-wrap items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 font-semibold" style={{ color: ACCENT }}>
              <Clock className="w-4 h-4" />
              Süren Olay Zincirleri:
            </span>
            {pendingEvents.map((ev) => (
              <BadgeChip key={ev.id} tone="custom" accentColor={ACCENT} className="font-mono-num">
                {ev.title} ({Math.max(1, ev.triggerDay - state.day)}g kaldı)
              </BadgeChip>
            ))}
          </SurfaceCard>
        )}

        {/* Sticky Tabs + Fixed Political Power Badge */}
        <div className="sticky top-0 z-20 -mx-5 px-5 pt-1 bg-[var(--bg-1)]/95 backdrop-blur-md">
          <TabStrip
            tabs={[
              {
                id: 'decisions',
                label: 'Siyasi Kararlar',
                icon: <Sparkles className="w-4 h-4" />,
                badge: POLITICAL_DECISIONS.length,
              },
              {
                id: 'ideology',
                label: `Yönetim Biçimi · ${IDEOLOGY_DETAILS[country.ideology].name}`,
              },
              {
                id: 'focus',
                label: 'Ulusal Odak Ağacı',
                badge: `${country.completedFocuses.length}/${FOCUS_TREE.length}`,
              },
              {
                id: 'formables',
                label: 'Ülke Dönüşümleri',
                icon: <Crown className="w-4 h-4" />,
                badge: formableEntries.length,
              },
            ]}
            activeTab={tab}
            onChange={setTab}
            accentColor={ACCENT}
            rightSlot={
              <div className="flex items-center gap-2 px-3 py-1 rounded-[6px] bg-[var(--bg-0)] border border-[#A98BE8]/50 font-mono-num text-xs">
                <IconPoliticalPower className="w-3.5 h-3.5 text-[#A98BE8]" />
                <span className="text-[var(--text-2)]">Siyasi Güç:</span>
                <strong className="text-[#A98BE8] text-sm">{Math.floor(ppStats.current)}</strong>
                <span className="text-[var(--ok)]">+{ppStats.daily}/g</span>
              </div>
            }
          />
        </div>

        {/* Tab 1: Political Decisions */}
        {tab === 'decisions' && (
          <div className="space-y-3.5">
            {/* Sticky Category Filter Bar */}
            <div className="sticky top-[49px] z-10 -mx-5 px-5 py-2.5 bg-[var(--bg-1)]/95 backdrop-blur-md border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {DECISION_CATEGORIES.map((cat) => {
                  const catAccent = cat.id === 'all' ? ACCENT : CATEGORY_META[cat.id].color;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      style={
                        categoryFilter === cat.id
                          ? {
                              backgroundColor: `${catAccent}24`,
                              borderColor: catAccent,
                              color: 'var(--text-1)',
                            }
                          : undefined
                      }
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        categoryFilter === cat.id
                          ? ''
                          : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]'
                      }`}
                    >
                      {cat.id !== 'all' && (
                        <span style={{ color: catAccent }}>{CATEGORY_META[cat.id].icon}</span>
                      )}
                      {cat.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-[var(--text-3)]">
                Uygulanabilir kararlar en üstte listelenir
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {evaluatedDecisions.map(({ spec, evalRes }) => {
                const isHovered = hoveredDecisionId === spec.id;
                const isCompletedOneTime = evalRes.status === 'completed_onetime';
                const isLocked = evalRes.status === 'locked';
                const isPending = evalRes.status === 'pending';
                const isCooldown = evalRes.status === 'cooldown';
                const catMeta = CATEGORY_META[spec.category];

                let buttonLabel = 'Uygula';
                if (isCompletedOneTime) buttonLabel = 'Tamamlandı';
                else if (isPending) buttonLabel = `Sürüyor (${evalRes.pendingDaysLeft}g)`;
                else if (isCooldown) buttonLabel = `Bekleme: ${evalRes.cooldownRemaining}g`;
                else if (isLocked) buttonLabel = 'Koşul Eksik';
                else if (evalRes.status === 'insufficient_resources') buttonLabel = 'Kaynak Yetersiz';

                return (
                  <SurfaceCard
                    key={spec.id}
                    accentColor={catMeta.color}
                    active={evalRes.canExecute}
                    onMouseEnter={() => setHoveredDecisionId(spec.id)}
                    onMouseLeave={() => setHoveredDecisionId((cur) => (cur === spec.id ? null : cur))}
                    style={{ borderLeftWidth: '4px', borderLeftColor: catMeta.color }}
                    className={`flex flex-col justify-between gap-3 ${
                      !evalRes.canExecute && !isCompletedOneTime ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                        <div className="flex items-center gap-2">
                          <BadgeChip
                            tone="custom"
                            accentColor={catMeta.color}
                            icon={catMeta.icon}
                          >
                            {DECISION_CATEGORY_LABELS[spec.category]}
                          </BadgeChip>
                          <span className="text-[var(--text-3)]">
                            {spec.oneTime ? 'Tek Seferlik' : `Bekleme ${spec.cooldownDays}g`}
                          </span>
                        </div>
                        {evalRes.uses > 0 && !spec.oneTime && (
                          <span className="text-[var(--warn)] font-semibold">
                            #{evalRes.uses} (Etki %{Math.round(evalRes.effectScale * 100)})
                          </span>
                        )}
                      </div>

                      <div>
                        <h4 className="text-sm font-bold text-[var(--text-1)] leading-snug">
                          {spec.name}
                        </h4>
                        <p className="text-[13px] text-[var(--text-2)] mt-1 leading-snug">
                          {spec.description}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--line)] text-xs">
                        <div className="space-y-0.5 p-2 rounded-[6px] bg-[#0F2119]/65 border border-[var(--ok)]/25">
                          <div className="font-semibold text-[var(--ok)]">Olumlu Etki</div>
                          {spec.positiveEffects.map((ef) => (
                            <div key={ef} className="text-[var(--text-1)] leading-snug">
                              + {ef}
                            </div>
                          ))}
                        </div>
                        <div className="space-y-0.5 p-2 rounded-[6px] bg-[#241013]/65 border border-[var(--bad)]/25">
                          <div className="font-semibold text-[var(--bad)]">Bedel / Risk</div>
                          {spec.negativeEffects.map((ef) => (
                            <div key={ef} className="text-[var(--text-2)] leading-snug">
                              − {ef}
                            </div>
                          ))}
                        </div>
                      </div>

                      {evalRes.lockReasons.length > 0 && (
                        <div className="px-3 py-2 border border-[var(--bad)]/40 bg-[#241013] rounded-[6px] text-xs text-[var(--bad)] flex items-start gap-2">
                          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{evalRes.lockReasons.join(' · ')}</span>
                        </div>
                      )}

                      {isHovered && evalRes.previewChanges.length > 0 && (
                        <div className="px-3 py-2 border border-[var(--line-gold)] bg-[var(--bg-0)] rounded-[6px] text-xs flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num">
                          <span className="text-[var(--gold-hi)] font-sans font-semibold">Önizleme:</span>
                          {evalRes.previewChanges.map((ch) => (
                            <span key={ch.label} className="text-[var(--text-2)]">
                              {ch.label}: {ch.before} →{' '}
                              <strong style={{ color: ch.positive ? 'var(--ok)' : 'var(--bad)' }}>
                                {ch.after}
                              </strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-num">
                        <span
                          className="px-2 py-0.5 rounded-[5px] bg-[var(--bg-0)] border border-[var(--line)] font-bold"
                          style={{
                            color: ppStats.current >= evalRes.scaledPpCost ? ACCENT : 'var(--bad)',
                          }}
                        >
                          {evalRes.scaledPpCost} SG
                        </span>
                        {evalRes.scaledMoneyCost > 0 && (
                          <span
                            className="px-2 py-0.5 rounded-[5px] bg-[var(--bg-0)] border border-[var(--line)]"
                            style={{
                              color: country.money >= evalRes.scaledMoneyCost ? 'var(--gold-hi)' : 'var(--bad)',
                            }}
                          >
                            {formatCompact(evalRes.scaledMoneyCost)} Para
                          </span>
                        )}
                        {evalRes.scaledDpCost > 0 && (
                          <span
                            className="px-2 py-0.5 rounded-[5px] bg-[var(--bg-0)] border border-[var(--line)]"
                            style={{
                              color: country.diplomacyPoints >= evalRes.scaledDpCost ? 'var(--info)' : 'var(--bad)',
                            }}
                          >
                            {evalRes.scaledDpCost} DP
                          </span>
                        )}
                      </div>

                      {isLocked ? (
                        <ActionButton
                          size="sm"
                          variant="locked"
                          lockReason={evalRes.lockReasons[0] || 'Koşul Eksik'}
                        />
                      ) : (
                        <ActionButton
                          size="sm"
                          variant={evalRes.canExecute ? 'primary' : 'secondary'}
                          disabled={!evalRes.canExecute}
                          onClick={() => {
                            if (spec.majorConfirm) {
                              setConfirmModal({
                                kind: 'decision',
                                spec,
                                pp: evalRes.scaledPpCost,
                                money: evalRes.scaledMoneyCost,
                                dp: evalRes.scaledDpCost,
                              });
                            } else {
                              onAction({ type: 'POLITICAL_DECISION', decisionId: spec.id });
                            }
                          }}
                        >
                          {buttonLabel}
                        </ActionButton>
                      )}
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 2: Ideologies */}
        {tab === 'ideology' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {IDEOLOGY_ORDER.map((id) => {
              const spec = IDEOLOGY_DETAILS[id];
              const isCurrent = country.ideology === id;
              const hasDiscount = country.completedFocuses.some(
                (fid) => FOCUS_TREE.find((f) => f.id === fid)?.effects.ideologyDiscount === id
              );
              const moneyCost = hasDiscount
                ? Math.round(spec.switchCostMoney * 0.5)
                : spec.switchCostMoney;
              const dipCost = hasDiscount
                ? Math.round(spec.switchCostDiplomacy * 0.5)
                : spec.switchCostDiplomacy;
              const canSwitch =
                !isCurrent && country.money >= moneyCost && country.diplomacyPoints >= dipCost;
              const dailyPpMod = id === 'democracy' ? '+0.25' : id === 'monarchy' ? '+0.20' : '+0.15';

              return (
                <SurfaceCard
                  key={id}
                  active={isCurrent}
                  accentColor={ACCENT}
                  className="flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
                      <span className="font-display text-xl font-bold uppercase tracking-wide text-[var(--text-1)]">
                        {spec.name}
                      </span>
                      {isCurrent && <BadgeChip tone="gold">Mevcut</BadgeChip>}
                    </div>
                    <p className="text-[13px] text-[var(--text-2)] leading-relaxed">
                      {spec.description}
                    </p>

                    <div className="divide-y divide-[var(--line)]/60 border-y border-[var(--line)] text-xs font-mono-num">
                      {[
                        { label: 'İnsangücü', val: fmtSignedPct(spec.manpowerMod), raw: spec.manpowerMod },
                        { label: 'Vergi Geliri', val: fmtSignedPct(spec.taxMod), raw: spec.taxMod },
                        { label: 'Araştırma', val: fmtSignedPct(spec.researchMod), raw: spec.researchMod },
                        { label: 'Saldırı Gücü', val: fmtSignedPct(spec.attackMod), raw: spec.attackMod },
                        { label: 'Savunma Gücü', val: fmtSignedPct(spec.defenseMod), raw: spec.defenseMod },
                        { label: 'Fabrika Verimi', val: fmtSignedPct(spec.factoryEfficiencyMod), raw: spec.factoryEfficiencyMod },
                        { label: 'Günlük Siyasi Güç', val: dailyPpMod, raw: 1 },
                      ].map((row) => (
                        <div key={row.label} className="py-1.5 flex items-center justify-between">
                          <span className="font-sans text-[var(--text-2)]">{row.label}</span>
                          <span
                            className="font-semibold"
                            style={{
                              color:
                                row.raw > 0
                                  ? 'var(--ok)'
                                  : row.raw < 0
                                  ? 'var(--bad)'
                                  : 'var(--text-3)',
                            }}
                          >
                            {row.val}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {!isCurrent && (
                    <ActionButton
                      variant={canSwitch ? 'primary' : 'secondary'}
                      fullWidth
                      disabled={!canSwitch}
                      onClick={() =>
                        setConfirmModal({
                          kind: 'ideology',
                          ideology: id,
                          money: moneyCost,
                          dp: dipCost,
                        })
                      }
                      className="font-mono-num"
                    >
                      Geçiş: {formatCompact(moneyCost)} · {dipCost} DP{hasDiscount ? ' (%50)' : ''}
                    </ActionButton>
                  )}
                </SurfaceCard>
              );
            })}
          </div>
        )}

        {/* Tab 3: National Focus Tree */}
        {tab === 'focus' && (
          <SurfaceCard className="relative">
            <svg
              viewBox="0 0 1000 360"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] z-0"
            >
              {FOCUS_TREE.map((node) => {
                const nx = (node.col - 0.5) * 200;
                const ny = (node.row - 0.5) * 120;
                const nodeDone = country.completedFocuses.includes(node.id);
                const nodePrereqsMet = node.prerequisites.every((p) =>
                  country.completedFocuses.includes(p)
                );

                return node.prerequisites.map((preId) => {
                  const pre = FOCUS_TREE.find((f) => f.id === preId);
                  if (!pre) return null;
                  const px = (pre.col - 0.5) * 200;
                  const py = (pre.row - 0.5) * 120;
                  const preDone = country.completedFocuses.includes(pre.id);
                  const stroke =
                    preDone && nodeDone
                      ? '#4FCB8A'
                      : preDone && nodePrereqsMet
                      ? '#A98BE8'
                      : 'rgba(131, 145, 168, 0.25)';
                  const strokeWidth = preDone ? 2.4 : 1.5;
                  const midY = (py + ny) * 0.5;
                  return (
                    <path
                      key={`${preId}->${node.id}`}
                      d={`M ${px} ${py + 28} C ${px} ${midY}, ${nx} ${midY}, ${nx} ${ny - 28}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={preDone ? undefined : '4 4'}
                    />
                  );
                });
              })}
            </svg>

            <div className="relative z-10 space-y-4">
              {[1, 2, 3].map((rowNum) => {
                const rowNodes = FOCUS_TREE.filter((f) => f.row === rowNum).sort(
                  (a, b) => a.col - b.col
                );
                return (
                  <div key={rowNum} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {rowNodes.map((node) => {
                      const completed = country.completedFocuses.includes(node.id);
                      const prereqsMet = node.prerequisites.every((p) =>
                        country.completedFocuses.includes(p)
                      );
                      const canComplete =
                        !completed && prereqsMet && country.diplomacyPoints >= node.costDiplomacy;

                      return (
                        <div
                          key={node.id}
                          className={`p-3.5 border rounded-[8px] flex flex-col justify-between gap-2.5 min-h-[120px] ${
                            completed
                              ? 'bg-[#0F2119] border-[var(--ok)]/55'
                              : prereqsMet
                              ? 'bg-[var(--bg-1)] border-[#A98BE8]/65'
                              : 'bg-[var(--bg-0)]/85 border-[var(--line)] opacity-65'
                          }`}
                        >
                          <div>
                            <div className="text-[13px] font-bold text-[var(--text-1)] leading-snug">
                              {node.name}
                            </div>
                            <p className="text-xs text-[var(--text-2)] mt-1 leading-snug">
                              {node.description}
                            </p>
                          </div>

                          {completed ? (
                            <BadgeChip tone="ok" icon={<Check className="w-3.5 h-3.5" />}>
                              Tamamlandı
                            </BadgeChip>
                          ) : !prereqsMet ? (
                            <ActionButton size="sm" variant="locked" fullWidth lockReason="Ön odak gerekli" />
                          ) : (
                            <ActionButton
                              size="sm"
                              variant={canComplete ? 'primary' : 'secondary'}
                              fullWidth
                              disabled={!canComplete}
                              onClick={() => onAction({ type: 'COMPLETE_FOCUS', focusId: node.id })}
                              className="font-mono-num"
                            >
                              Uygula ({node.costDiplomacy} DP)
                            </ActionButton>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </SurfaceCard>
        )}

        {/* Tab 4: Formable Nations */}
        {tab === 'formables' && (
          <div className="space-y-3.5">
            <SurfaceCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CountryFlag countryId={playerCountryId} state={state} className="w-8 h-5" />
                <span className="text-[13px] text-[var(--text-2)]">
                  Mevcut Devlet: <strong className="text-[var(--text-1)]">{display.name}</strong>
                </span>
              </div>
              <span className="text-xs text-[var(--text-2)]">
                Gerekli eyaletler sağlandığında yeni tarihî unvan, bayrak ve kalıcı güç bonuslarıyla devleti ilan edebilirsiniz.
              </span>
            </SurfaceCard>

            {formableEntries.length === 0 ? (
              <EmptyState
                icon={<Crown className="w-6 h-6" />}
                title="Tanımlı Devlet Dönüşümü Yok"
                description="Bu devlet için seçili harita üzerinde tanımlı bir tarihî ülke dönüşümü bulunmuyor."
                accentColor={ACCENT}
              />
            ) : (
              <div className="space-y-3.5">
                {formableEntries.map(({ spec, evalRes }) => {
                  const missingNames = evalRes.missingIds.map(
                    (id) => provinceNameMap.get(id) || id
                  );
                  const questEval = evaluateFormableQuestChain(
                    state,
                    mapData,
                    playerCountryId,
                    spec
                  );

                  const bonusEntries: string[] = [];
                  if (spec.modifiers.infantryAttack)
                    bonusEntries.push(`+${Math.round(spec.modifiers.infantryAttack * 100)}% Piyade`);
                  if (spec.modifiers.tankAttack)
                    bonusEntries.push(`+${Math.round(spec.modifiers.tankAttack * 100)}% Tank`);
                  if (spec.modifiers.defenseBonus)
                    bonusEntries.push(`+${Math.round(spec.modifiers.defenseBonus * 100)}% Savunma`);
                  if (spec.modifiers.taxBonus)
                    bonusEntries.push(`+${Math.round(spec.modifiers.taxBonus * 100)}% Vergi`);
                  if (spec.modifiers.factoryEfficiency)
                    bonusEntries.push(`+${Math.round(spec.modifiers.factoryEfficiency * 100)}% Sanayi`);
                  if (spec.modifiers.manpowerFactor)
                    bonusEntries.push(`+${Math.round(spec.modifiers.manpowerFactor * 100)}% İnsangücü`);
                  if (spec.modifiers.researchSpeed)
                    bonusEntries.push(`+${Math.round(spec.modifiers.researchSpeed * 100)}% Araştırma`);
                  if (spec.modifiers.diplomacyGain)
                    bonusEntries.push(`+${Math.round(spec.modifiers.diplomacyGain * 100)}% DP`);

                  return (
                    <SurfaceCard
                      key={spec.id}
                      active={evalRes.eligible}
                      accentColor={evalRes.alreadyFormed ? '#4FCB8A' : ACCENT}
                      className="space-y-3"
                    >
                      <div className="pb-3 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex items-center gap-1.5 shrink-0">
                            <CountryFlag countryId={playerCountryId} state={state} className="w-8 h-5" />
                            <span className="text-[var(--text-3)] text-sm">→</span>
                            <CountryFlag
                              countryId={playerCountryId}
                              scenarioId={state.scenarioId}
                              formableId={spec.id}
                              overrideSpec={{ label: spec.name }}
                              className="w-10 h-6"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-xl font-bold uppercase tracking-wide text-[var(--text-1)] leading-none">
                                {spec.name}
                              </h3>
                              <span className="text-xs text-[var(--text-2)]">· {spec.subtitle}</span>
                            </div>
                            <p className="text-[13px] text-[var(--text-2)] mt-1 leading-snug">
                              {spec.description}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {evalRes.alreadyFormed ? (
                            <BadgeChip tone="ok" icon={<Check className="w-3.5 h-3.5" />}>
                              İlan Edildi
                            </BadgeChip>
                          ) : (
                            <ActionButton
                              variant="primary"
                              disabled={!evalRes.eligible}
                              onClick={() => setConfirmModal({ kind: 'formable', spec })}
                              icon={<Crown className="w-4 h-4" />}
                            >
                              Devleti İlan Et
                            </ActionButton>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2.5 text-[13px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-[var(--text-2)]">
                            Toprak Hâkimiyeti:{' '}
                            <strong className="font-mono-num text-[var(--text-1)]">
                              {evalRes.controlledIds.length} / {evalRes.requiredIds.length} Eyalet (%{evalRes.progressPct})
                            </strong>
                            {spec.newCapitalProvinceId && (
                              <span className="text-[var(--text-3)] ml-2">
                                · Yeni Başkent: {provinceNameMap.get(spec.newCapitalProvinceId) || spec.newCapitalProvinceId}
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-mono-num text-[var(--gold-hi)] font-semibold">
                            Maliyet: {formatCompact(spec.moneyCost)} Para · {spec.diplomacyCost} DP
                          </span>
                        </div>

                        <ProgressBar value={evalRes.progressPct} accentColor={evalRes.progressPct >= 100 ? 'var(--ok)' : ACCENT} />

                        {missingNames.length > 0 ? (
                          <div className="text-xs text-[var(--text-2)] leading-relaxed">
                            <span className="text-[var(--bad)] font-semibold">Eksik Eyaletler: </span>
                            {missingNames.join(' · ')}
                          </div>
                        ) : (
                          <div className="text-xs text-[var(--ok)] font-semibold">
                            Tüm zorunlu eyaletler kontrolünüz altında.
                          </div>
                        )}

                        <div className="pt-2 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            {evalRes.checks.map((chk) => (
                              <span
                                key={chk.label}
                                className="flex items-center gap-1 font-mono-num"
                                style={{ color: chk.ok ? 'var(--ok)' : 'var(--text-2)' }}
                              >
                                {chk.ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5 text-[var(--bad)]" />}
                                <span>{chk.label}:</span>
                                <strong>{chk.detail}</strong>
                              </span>
                            ))}
                          </div>

                          {bonusEntries.length > 0 && (
                            <div className="text-xs text-[var(--gold-hi)] font-semibold">
                              Bonuslar: {bonusEntries.join(' · ')}
                            </div>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-[var(--line)] grid grid-cols-1 lg:grid-cols-12 gap-3">
                          <div className="lg:col-span-7 space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-3)]">
                              <span>Dönüşüm Görev Zinciri</span>
                              <span className="font-mono-num text-[var(--gold-hi)]">
                                {questEval.completedCount}/{questEval.steps.length} Aşama
                              </span>
                            </div>
                            <div className="divide-y divide-[var(--line)]/60 border border-[var(--line)] bg-[var(--bg-1)] rounded-[6px]">
                              {questEval.steps.map((st, idx) => (
                                <div
                                  key={st.step.id}
                                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex items-start gap-2 min-w-0">
                                    <span
                                      className="mt-0.5 shrink-0"
                                      style={{ color: st.completed ? 'var(--ok)' : 'var(--text-3)' }}
                                    >
                                      {st.completed ? (
                                        <Check className="w-3.5 h-3.5" />
                                      ) : (
                                        <span className="font-mono-num">{idx + 1}.</span>
                                      )}
                                    </span>
                                    <div className="min-w-0">
                                      <div
                                        className="font-semibold truncate"
                                        style={{ color: st.completed ? 'var(--ok)' : 'var(--text-1)' }}
                                      >
                                        {st.step.title}
                                      </div>
                                      <div className="text-xs text-[var(--text-2)] truncate">
                                        {st.step.description}
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className="font-mono-num text-xs shrink-0"
                                    style={{ color: st.completed ? 'var(--ok)' : 'var(--text-2)' }}
                                  >
                                    {st.detail}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="lg:col-span-5 p-3.5 border border-[var(--line-gold)] bg-[var(--bg-1)] rounded-[7px] flex flex-col justify-between gap-2">
                            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-hi)] flex items-center gap-1.5">
                              <Crown className="w-4 h-4" />
                              {questEval.specialMechanicTitle}
                            </div>
                            <p className="text-[13px] text-[var(--text-2)] leading-relaxed">
                              {questEval.specialMechanicDesc}
                            </p>
                          </div>
                        </div>
                      </div>
                    </SurfaceCard>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-[#05080D]/70 backdrop-blur-[3px] flex items-center justify-center p-4">
          <div className="w-full max-w-md cmd-panel rounded-[8px] p-5 space-y-4 text-[13px] animate-panel-in">
            <div className="flex items-center gap-2 text-[var(--gold-hi)] font-display text-lg font-bold uppercase tracking-wide border-b border-[var(--line)] pb-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {confirmModal.kind === 'decision'
                  ? confirmModal.spec.name
                  : confirmModal.kind === 'ideology'
                  ? `${IDEOLOGY_DETAILS[confirmModal.ideology].name} Rejimine Geçiş`
                  : `${confirmModal.spec.name} İlanı`}
              </span>
            </div>

            {confirmModal.kind === 'decision' && (
              <div className="space-y-2 text-[var(--text-2)]">
                <p>{confirmModal.spec.description}</p>
                <div className="text-xs font-mono-num text-[var(--gold-hi)]">
                  Maliyet: {confirmModal.pp} Siyasi Güç
                  {confirmModal.money > 0 ? ` · ${formatCompact(confirmModal.money)} Para` : ''}
                  {confirmModal.dp > 0 ? ` · ${confirmModal.dp} DP` : ''}
                </div>
                <div className="text-xs text-[var(--bad)]">
                  Yan Etkiler: {confirmModal.spec.negativeEffects.join(' · ')}
                </div>
              </div>
            )}

            {confirmModal.kind === 'ideology' && (
              <div className="space-y-2 text-[var(--text-2)]">
                <p>{IDEOLOGY_DETAILS[confirmModal.ideology].description}</p>
                <div className="text-xs font-mono-num text-[var(--gold-hi)]">
                  Maliyet: {formatCompact(confirmModal.money)} Para · {confirmModal.dp} DP
                </div>
                <div className="text-xs text-[var(--text-3)]">
                  Yeni Rejim Avantajları: {IDEOLOGY_DETAILS[confirmModal.ideology].bonusesText.join(' · ')}
                </div>
              </div>
            )}

            {confirmModal.kind === 'formable' && (
              <div className="space-y-2 text-[var(--text-2)]">
                <p>
                  Ülkeniz kalıcı olarak <strong className="text-[var(--text-1)]">{confirmModal.spec.name}</strong> unvanını ve yeni bayrağını alacak.
                </p>
                <div className="text-xs font-mono-num text-[var(--gold-hi)]">
                  Maliyet: {formatCompact(confirmModal.spec.moneyCost)} Para ·{' '}
                  {confirmModal.spec.diplomacyCost} DP
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--line)]">
              <ActionButton size="sm" variant="secondary" onClick={() => setConfirmModal(null)}>
                Vazgeç
              </ActionButton>
              <ActionButton size="sm" variant="primary" onClick={executeConfirmedAction}>
                Onayla
              </ActionButton>
            </div>
          </div>
        </div>
      )}
    </PanelShell>
  );
};
