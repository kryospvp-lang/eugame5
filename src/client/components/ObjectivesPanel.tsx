import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Award,
  Check,
  Crown,
  Globe,
  Handshake,
  Shield,
  Star,
  Swords,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { AchievementBadgeSpec, GameState, MapDataStatic } from '../../shared/types.ts';
import { evaluateAchievements, evaluateScenarioObjectives } from '../../shared/utils/gameHelpers.ts';
import {
  BadgeChip,
  EmptyState,
  PanelShell,
  ProgressBar,
  SurfaceCard,
  TabStrip,
} from './ui/index.ts';

interface ObjectivesPanelProps {
  state: GameState;
  mapData: MapDataStatic;
  playerCountryId: string;
  persistedAchievementIds: string[];
  onClose: () => void;
}

const ACCENT = '#D4AF4F';

function renderBadgeIcon(iconKey: AchievementBadgeSpec['iconKey'], unlocked: boolean) {
  const cls = `w-5 h-5 ${unlocked ? 'text-[var(--gold-hi)]' : 'text-[var(--text-3)]'}`;
  switch (iconKey) {
    case 'crown':
      return <Crown className={cls} />;
    case 'handshake':
      return <Handshake className={cls} />;
    case 'shield':
      return <Shield className={cls} />;
    case 'swords':
      return <Swords className={cls} />;
    case 'anchor':
      return <Anchor className={cls} />;
    case 'trending':
      return <TrendingUp className={cls} />;
    case 'globe':
      return <Globe className={cls} />;
    default:
      return <Star className={cls} />;
  }
}

export const ObjectivesPanel: React.FC<ObjectivesPanelProps> = ({
  state,
  mapData,
  playerCountryId,
  persistedAchievementIds,
  onClose,
}) => {
  const [tab, setTab] = useState<'objectives' | 'achievements'>('objectives');

  const objectives = useMemo(
    () => evaluateScenarioObjectives(state, mapData, playerCountryId),
    [state, mapData, playerCountryId]
  );

  const achievements = useMemo(() => {
    const persisted = new Set(persistedAchievementIds);
    return evaluateAchievements(state, playerCountryId).map((item) => ({
      ...item,
      unlocked: item.unlocked || persisted.has(item.spec.id),
    }));
  }, [state, playerCountryId, persistedAchievementIds]);

  const completedCount = objectives.filter((o) => o.completed).length;
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <PanelShell
      title="Senaryo Görevleri ve Başarımlar"
      subtitle="Stratejik sefer hedefleri ve kalıcı komutanlık rozetleri"
      icon={<Target className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Bulunduğunuz senaryoya özel stratejik hedefleri tamamladığınızda hazine, Siyasi Güç veya Diplomasi Puanı ödülü otomatik olarak aktarılır. Başarım rozetleri ise tarayıcınızda kalıcı olarak saklanır."
      onClose={onClose}
      widthClass="max-w-[920px]"
    >
      <div className="space-y-4">
        <TabStrip
          tabs={[
            {
              id: 'objectives',
              label: 'Senaryo Görevleri',
              icon: <Target className="w-4 h-4" />,
              badge: `${completedCount}/${objectives.length}`,
            },
            {
              id: 'achievements',
              label: 'Başarım Rozetleri',
              icon: <Award className="w-4 h-4" />,
              badge: `${unlockedCount}/${achievements.length}`,
            },
          ]}
          activeTab={tab}
          onChange={setTab}
          accentColor={ACCENT}
        />

        {tab === 'objectives' ? (
          <div className="space-y-3">
            {objectives.length === 0 ? (
              <EmptyState
                icon={<Target className="w-6 h-6" />}
                title="Tanımlı Görev Bulunmuyor"
                description="Bu senaryo için özel stratejik görev listesi tanımlanmamış."
                accentColor={ACCENT}
              />
            ) : (
              objectives.map(({ spec, completed, progressText, progressPct }) => (
                <SurfaceCard
                  key={spec.id}
                  accentColor={completed ? '#4FCB8A' : ACCENT}
                  className={`space-y-3 ${completed ? 'bg-[#0F2019]/80 border-[#4FCB8A]/40' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {completed && <Check className="w-4 h-4 text-[var(--ok)] shrink-0" />}
                        <h4 className="text-[15px] font-bold text-[var(--text-1)]">{spec.title}</h4>
                        {completed && <BadgeChip tone="ok">Tamamlandı</BadgeChip>}
                      </div>
                      <p className="text-[13px] text-[var(--text-2)] leading-snug">
                        {spec.description}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs text-[var(--text-3)] uppercase tracking-wider font-semibold">
                        Ödül
                      </div>
                      <div className="font-mono-num text-sm font-bold text-[var(--gold-hi)]">
                        {spec.rewardLabel}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono-num">
                      <span className={completed ? 'text-[var(--ok)] font-semibold' : 'text-[var(--text-2)]'}>
                        {completed ? 'Görev Tamamlandı' : 'İlerleme'}
                      </span>
                      <span className={completed ? 'text-[var(--ok)] font-bold' : 'text-[var(--text-1)]'}>
                        {progressText}
                      </span>
                    </div>
                    <ProgressBar
                      value={progressPct}
                      max={100}
                      accentColor={completed ? '#4FCB8A' : ACCENT}
                      heightClass="h-1.5"
                    />
                  </div>
                </SurfaceCard>
              ))
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {achievements.map(({ spec, unlocked }) => (
              <SurfaceCard
                key={spec.id}
                accentColor={unlocked ? ACCENT : undefined}
                className={`flex items-start gap-3.5 ${
                  unlocked ? 'border-[var(--line-gold)] bg-[#1A160B]/75' : 'opacity-70'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-[8px] border flex items-center justify-center shrink-0 ${
                    unlocked
                      ? 'border-[var(--line-gold)] bg-[var(--gold)]/15'
                      : 'border-[var(--line)] bg-[var(--bg-1)]'
                  }`}
                >
                  {renderBadgeIcon(spec.iconKey, unlocked)}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4
                      className={`text-sm font-bold ${
                        unlocked ? 'text-[var(--gold-hi)]' : 'text-[var(--text-1)]'
                      }`}
                    >
                      {spec.title}
                    </h4>
                    <BadgeChip tone={unlocked ? 'ok' : 'neutral'}>
                      {unlocked ? 'Kazanıldı' : 'Kilitli'}
                    </BadgeChip>
                  </div>
                  <p className="text-[13px] text-[var(--text-2)] leading-snug">{spec.description}</p>
                </div>
              </SurfaceCard>
            ))}
          </div>
        )}
      </div>
    </PanelShell>
  );
};
