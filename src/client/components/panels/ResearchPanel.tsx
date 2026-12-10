import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Atom,
  Check,
  Factory,
  FlaskConical,
  Lock,
  Plane,
  Plus,
  Swords,
} from 'lucide-react';
import type { ClientAction, GameState, TechCategory, TechNode } from '../../../shared/types.ts';
import { TECH_TREE } from '../../../shared/data/techTree.ts';
import { formatCompact } from '../../../shared/utils/gameHelpers.ts';
import {
  ActionButton,
  BadgeChip,
  PanelShell,
  ProgressBar,
  SurfaceCard,
  TabStrip,
  Tooltip,
} from '../ui/index.ts';

interface ResearchPanelProps {
  state: GameState;
  playerCountryId: string;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const ACCENT = '#4FD1C5';
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

type TechTabId = 'land' | 'economy' | 'navy' | 'air' | 'nuclear';

const CATEGORY_COLOR: Record<TechCategory, string> = {
  infantry: '#4FCB8A',
  tank: '#F0A94A',
  artillery: '#E5645B',
  infrastructure: '#A98BE8',
  economy: '#D4AF4F',
  air: '#8FD3FF',
  navy: '#3E8EDE',
  radar: '#5BA8F0',
  rockets: '#F0A94A',
  nuclear: '#6FCF97',
};

function formatTechBonuses(tech: TechNode): string[] {
  const b = tech.bonuses;
  const out: string[] = [];
  if (b.infantryAttack) out.push(`+%${Math.round(b.infantryAttack * 100)} Piyade Saldırı`);
  if (b.infantryDefense) out.push(`+%${Math.round(b.infantryDefense * 100)} Piyade Savunma`);
  if (b.tankAttack) out.push(`+%${Math.round(b.tankAttack * 100)} Tank Saldırı`);
  if (b.tankDefense) out.push(`+%${Math.round(b.tankDefense * 100)} Tank Zırhı`);
  if (b.artilleryPower) out.push(`+%${Math.round(b.artilleryPower * 100)} Topçu Gücü`);
  if (b.antitankPower) out.push(`+%${Math.round(b.antitankPower * 100)} Anti-Tank`);
  if (b.antiairPower) out.push(`+%${Math.round(b.antiairPower * 100)} Hava Savunma`);
  if (b.factoryEfficiency) out.push(`+%${Math.round(b.factoryEfficiency * 100)} Fabrika Verimi`);
  if (b.taxIncome) out.push(`+%${Math.round(b.taxIncome * 100)} Vergi`);
  if (b.researchSpeed) out.push(`+%${Math.round(b.researchSpeed * 100)} Ar-Ge Hızı`);
  if (b.researchSlots) out.push(`+${b.researchSlots} Araştırma Yuvası`);
  if (b.supplyBonus) out.push(`+%${Math.round(b.supplyBonus * 100)} İkmal`);
  if (b.airPower) out.push(`+%${Math.round(b.airPower * 100)} Hava Gücü`);
  if (b.navalPower) out.push(`+%${Math.round(b.navalPower * 100)} Donanma Gücü`);
  if (b.rocketPower) out.push(`+%${Math.round(b.rocketPower * 100)} Roket Gücü`);
  if (b.unlocksUnit) out.push(`Yeni Birim Açılır`);
  if (b.unlocksBuilding) out.push(`Yeni Tesis Açılır`);
  if (b.nukeReady) out.push(`Atom Bombası Üretimi Açılır`);
  return out;
}

function TechArtwork({ techId, className = 'w-10 h-10' }: { techId: string; className?: string }) {
  switch (techId) {
    case 'art_1':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <circle cx="14" cy="27" r="6" fill="#57534e" stroke="#090d16" strokeWidth="2.2" />
          <circle cx="14" cy="27" r="2.2" fill="#cbd5e1" />
          <path d="M18 28L33 32" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 22L31 10" stroke="#a3e635" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      );
    case 'art_aa':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <rect x="8" y="27" width="24" height="6" rx="2" fill="#475569" stroke="#090d16" strokeWidth="2" />
          <path d="M15 27L24 9" stroke="#84cc16" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M21 27L30 11" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="20" cy="25" r="4" fill="#65a30d" stroke="#090d16" strokeWidth="1.8" />
        </svg>
      );
    case 'art_2':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <circle cx="15" cy="28" r="5.5" fill="#44403c" stroke="#090d16" strokeWidth="2" />
          <path d="M19 29L35 32" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          <path d="M10 21L34 14" stroke="#f59e0b" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M28 15.5L35 13.5" stroke="#ef4444" strokeWidth="4.2" strokeLinecap="round" />
        </svg>
      );
    case 'inf_1':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M8 29L27 10L31 14L12 33L8 29Z" fill="#a16207" stroke="#090d16" strokeWidth="2" />
          <path d="M25 12L33 7" stroke="#cbd5e1" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'inf_motorized':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <rect x="5" y="15" width="19" height="12" rx="2" fill="#65a30d" stroke="#090d16" strokeWidth="2" />
          <path d="M24 18H31L35 23V27H24V18Z" fill="#84cc16" stroke="#090d16" strokeWidth="2" />
          <circle cx="12" cy="29" r="3.5" fill="#334155" stroke="#090d16" strokeWidth="2" />
          <circle cx="29" cy="29" r="3.5" fill="#334155" stroke="#090d16" strokeWidth="2" />
        </svg>
      );
    case 'inf_2':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M8 23C8 14 13 9 20 9C27 9 32 14 32 23H8Z" fill="#65a30d" stroke="#090d16" strokeWidth="2.2" />
          <path d="M6 23H34" stroke="#ecfccb" strokeWidth="2" strokeLinecap="round" />
          <path d="M13 23L15 31H25L27 23" stroke="#d97706" strokeWidth="2.2" />
        </svg>
      );
    case 'inf_3':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M13 11H27L30 18L26 20V31H14V20L10 18L13 11Z" fill="#84cc16" stroke="#090d16" strokeWidth="2.2" />
          <rect x="16" y="18" width="8" height="4" rx="1" fill="#4d7c0f" stroke="#090d16" strokeWidth="1.4" />
          <rect x="15" y="25" width="10" height="4" rx="1" fill="#4d7c0f" stroke="#090d16" strokeWidth="1.4" />
        </svg>
      );
    case 'tank_1':
    case 'tank_2':
    case 'tank_3':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <rect x="5" y="22" width="30" height="8.5" rx="4" fill={techId === 'tank_3' ? '#475569' : '#4d7c0f'} stroke="#090d16" strokeWidth="2" />
          <path d="M10 22L14 13H26L29 22" fill={techId === 'tank_3' ? '#d97706' : '#84cc16'} stroke="#090d16" strokeWidth="2" />
          <line x1="25" y1="16.5" x2="37" y2="15.5" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="12" cy="26" r="1.8" fill="#cbd5e1" />
          <circle cx="20" cy="26" r="1.8" fill="#cbd5e1" />
          <circle cx="28" cy="26" r="1.8" fill="#cbd5e1" />
        </svg>
      );
    case 'eco_1':
    case 'eco_slots':
    case 'eco_2':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M6 32V18L14 23V18L22 23V10H34V32H6Z" fill={techId === 'eco_1' ? '#d97706' : '#fbbf24'} stroke="#090d16" strokeWidth="2" strokeLinejoin="round" />
          <rect x="26" y="16" width="4" height="4" fill="#38bdf8" />
        </svg>
      );
    case 'infra_logistics':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <line x1="12" y1="9" x2="12" y2="32" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
          <line x1="28" y1="9" x2="28" y2="32" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
          <line x1="8" y1="14" x2="32" y2="14" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
          <line x1="8" y1="21" x2="32" y2="21" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
          <line x1="8" y1="28" x2="32" y2="28" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'infra_forts':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M7 22H33L30 32H10L7 22Z" fill="#78716c" stroke="#090d16" strokeWidth="2" />
          <path d="M10 15H30L33 22H7L10 15Z" fill="#a8a29e" stroke="#090d16" strokeWidth="2" />
          <rect x="14" y="18" width="12" height="3.5" rx="1" fill="#090d16" />
        </svg>
      );
    case 'navy_submarine':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <rect x="5" y="22" width="30" height="8" rx="4" fill="#64748b" stroke="#090d16" strokeWidth="2" />
          <rect x="16" y="15" width="7" height="7" fill="#94a3b8" stroke="#090d16" strokeWidth="1.8" />
          <line x1="19" y1="15" x2="19" y2="10" stroke="#e2e8f0" strokeWidth="2" />
        </svg>
      );
    case 'navy_destroyer':
    case 'navy_cruiser':
    case 'navy_battleship':
    case 'navy_carrier':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M4 24H36L31 31H9L4 24Z" fill="#64748b" stroke="#090d16" strokeWidth="2" />
          <rect x="12" y="16" width="16" height="8" fill="#cbd5e1" stroke="#090d16" strokeWidth="1.8" />
          <line x1="27" y1="18" x2="36" y2="15" stroke="#fbbf24" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'radar_1':
    case 'radar_2':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M10 14C14 10 22 10 26 14L18 22L10 14Z" fill="#38bdf8" stroke="#090d16" strokeWidth="2" />
          <line x1="18" y1="22" x2="18" y2="33" stroke="#cbd5e1" strokeWidth="3" />
          <path d="M24 10C28 11 30 14 30 18" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'rocket_1':
    case 'rocket_2':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path d="M20 7C25 11 26 20 24 27H16C14 20 15 11 20 7Z" fill="#e2e8f0" stroke="#090d16" strokeWidth="2" />
          <path d="M15 24L11 31L16 28M25 24L29 31L24 28" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'air_fighter_1':
    case 'air_cas_1':
    case 'air_bomber_1':
    case 'air_jet':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <path
            d="M20 6L23.5 16L36 20L23.5 24L22.5 33L20 31L17.5 33L16.5 24L4 20L16.5 16L20 6Z"
            fill={techId === 'air_jet' ? '#38bdf8' : techId === 'air_bomber_1' ? '#d97706' : '#94a3b8'}
            stroke="#090d16"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'nuke_physics':
    case 'nuke_uranium':
    case 'nuke_facility':
    case 'nuke_advanced':
    case 'nuke_weapon':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none">
          <ellipse cx="20" cy="20" rx="13" ry="5.5" transform="rotate(30 20 20)" stroke="#facc15" strokeWidth="2.2" />
          <ellipse cx="20" cy="20" rx="13" ry="5.5" transform="rotate(-30 20 20)" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="20" cy="20" r="4" fill="#6FCF97" stroke="#090d16" strokeWidth="1.5" />
        </svg>
      );
    default:
      return <FlaskConical className={className} />;
  }
}

export const ResearchPanel: React.FC<ResearchPanelProps> = ({
  state,
  playerCountryId,
  onAction,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TechTabId>('land');
  const [selectedTechId, setSelectedTechId] = useState<string>('inf_1');

  const country = state.countries[playerCountryId];
  const techMap = useMemo(() => new Map(TECH_TREE.map((t) => [t.id, t])), []);

  if (!country) return null;

  const slotsFull = country.activeResearch.length >= country.maxResearchSlots;
  const selectedTech = techMap.get(selectedTechId) || TECH_TREE[0];

  const handleNodeDoubleClick = (tech: TechNode) => {
    const isDone = country.researchedTechs.includes(tech.id);
    const activeItem = country.activeResearch.find((r) => r.techId === tech.id);
    const prereqsMet = tech.prerequisites.every((p) => country.researchedTechs.includes(p));
    if (!isDone && !activeItem && prereqsMet && !slotsFull && country.money >= tech.cost) {
      onAction({ type: 'START_RESEARCH', techId: tech.id });
    }
  };

  const renderNodeCard = (techId: string) => {
    const tech = techMap.get(techId);
    if (!tech) return null;

    const isDone = country.researchedTechs.includes(tech.id);
    const activeItem = country.activeResearch.find((r) => r.techId === tech.id);
    const prereqsMet = tech.prerequisites.every((p) => country.researchedTechs.includes(p));
    const isSelected = selectedTechId === tech.id;
    const catColor = CATEGORY_COLOR[tech.category] || ACCENT;
    const pct = activeItem
      ? Math.max(5, Math.min(100, Math.round(((activeItem.totalDays - activeItem.daysRemaining) / activeItem.totalDays) * 100)))
      : 0;
    const ringR = 33;
    const ringCirc = 2 * Math.PI * ringR;
    const bonuses = formatTechBonuses(tech);

    const tooltipContent = (
      <div className="space-y-1">
        <div className="font-bold text-[var(--text-1)]">{tech.name}</div>
        <div className="font-mono-num text-[var(--gold-hi)]">
          Maliyet: {formatCompact(tech.cost)} Para · Süre: {tech.days} Gün
        </div>
        {bonuses.length > 0 && (
          <div className="text-[var(--ok)]">{bonuses.join(' · ')}</div>
        )}
        {tech.prerequisites.length > 0 && !prereqsMet && (
          <div className="text-[var(--bad)]">
            Önkoşul: {tech.prerequisites.map((p) => techMap.get(p)?.name || p).join(', ')}
          </div>
        )}
      </div>
    );

    return (
      <Tooltip key={tech.id} content={tooltipContent}>
        <div className="flex flex-col items-center relative z-10 select-none">
          <button
            type="button"
            onClick={() => setSelectedTechId(tech.id)}
            onDoubleClick={() => handleNodeDoubleClick(tech)}
            style={
              isDone
                ? { borderColor: '#4FCB8A', boxShadow: '0 0 18px rgba(79,203,138,0.28)' }
                : activeItem
                ? { borderColor: '#4FD1C5', boxShadow: '0 0 18px rgba(79,209,197,0.32)' }
                : prereqsMet
                ? { borderColor: '#D4AF4F' }
                : undefined
            }
            className={`relative w-[72px] h-[72px] rounded-[12px] border-2 flex flex-col items-center justify-center transition-all cursor-pointer ${
              isDone
                ? 'bg-[#0F2119]'
                : activeItem
                ? 'bg-[#132B2E]'
                : prereqsMet
                ? 'bg-[var(--bg-2)] animate-tech-pulse hover:-translate-y-0.5'
                : 'bg-[var(--bg-0)] border-[var(--line)]/60 opacity-55'
            } ${isSelected ? 'ring-2 ring-[var(--text-1)] ring-offset-2 ring-offset-[var(--bg-1)]' : ''}`}
          >
            {/* Circular SVG Progress Ring when actively researching */}
            {activeItem && (
              <svg viewBox="0 0 72 72" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
                <circle cx="36" cy="36" r={ringR} fill="none" stroke="rgba(79,209,197,0.2)" strokeWidth="3.5" />
                <circle
                  cx="36"
                  cy="36"
                  r={ringR}
                  fill="none"
                  stroke="#4FD1C5"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringCirc * (1 - pct / 100)}
                />
              </svg>
            )}

            {/* Category Indicator Corner Dot */}
            <span
              className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full"
              style={{ backgroundColor: catColor }}
            />

            <span className="font-display font-bold text-xs text-[var(--text-2)] leading-none mb-0.5">
              {ROMAN[tech.tier] || tech.tier}
            </span>
            <TechArtwork techId={tech.id} className="w-9 h-9" />

            {isDone && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[var(--ok)] flex items-center justify-center shadow">
                <Check className="w-3 h-3 text-[#0A0E14] stroke-[3]" />
              </span>
            )}
            {!isDone && !activeItem && !prereqsMet && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[var(--bg-1)] border border-[var(--line)] flex items-center justify-center">
                <Lock className="w-3 h-3 text-[var(--text-3)]" />
              </span>
            )}
          </button>

          <div className="mt-1.5 text-center max-w-[116px]">
            <div className="text-xs font-semibold text-[var(--text-1)] leading-tight truncate">
              {tech.name}
            </div>
            <div
              className={`mt-0.5 inline-block px-2 py-0.5 rounded-[4px] border text-xs font-mono-num font-bold ${
                isDone
                  ? 'bg-[#0F2119] border-[var(--ok)]/55 text-[var(--ok)]'
                  : activeItem
                  ? 'bg-[#132928] border-[#4FD1C5] text-[#4FD1C5]'
                  : prereqsMet
                  ? 'bg-[var(--bg-0)] border-[var(--line-gold)] text-[var(--gold-hi)]'
                  : 'bg-[var(--bg-0)] border-[var(--line)] text-[var(--text-3)]'
              }`}
            >
              {isDone ? 'Açık' : activeItem ? `%${pct}` : formatCompact(tech.cost)}
            </div>
          </div>
        </div>
      </Tooltip>
    );
  };

  // Vertical glowing SVG connector between stacked column items
  const VerticalBranchConnector = ({ ids }: { ids: string[] }) => (
    <svg
      viewBox={`0 0 24 ${ids.length * 130}`}
      className="pointer-events-none absolute top-9 bottom-12 left-1/2 -translate-x-1/2 w-6 h-[calc(100%-5.5rem)] z-0"
      preserveAspectRatio="none"
    >
      {ids.slice(0, -1).map((id, idx) => {
        const nextId = ids[idx + 1];
        const curDone = country.researchedTechs.includes(id);
        const nextDone = country.researchedTechs.includes(nextId);
        const y1 = (idx / Math.max(1, ids.length - 1)) * 100;
        const y2 = ((idx + 1) / Math.max(1, ids.length - 1)) * 100;
        const yMid = (y1 + y2) / 2;
        const h = ids.length * 130;
        const py1 = (y1 / 100) * h;
        const py2 = (y2 / 100) * h;
        const pyMid = (yMid / 100) * h;
        const activeFlow = curDone && !nextDone;

        return (
          <path
            key={`${id}-${nextId}`}
            d={`M 12 ${py1} C 4 ${pyMid}, 20 ${pyMid}, 12 ${py2}`}
            fill="none"
            stroke={nextDone ? '#4FCB8A' : curDone ? '#4FD1C5' : 'rgba(131,145,168,0.28)'}
            strokeWidth={curDone ? 2.6 : 1.6}
            className={activeFlow ? 'animate-cable-flow' : ''}
            strokeDasharray={activeFlow ? '6 4' : curDone ? undefined : '4 4'}
          />
        );
      })}
    </svg>
  );

  const selectedDone = country.researchedTechs.includes(selectedTech.id);
  const selectedActive = country.activeResearch.find((r) => r.techId === selectedTech.id);
  const selectedPrereqs = selectedTech.prerequisites.every((p) => country.researchedTechs.includes(p));
  const selectedCanStart =
    !selectedDone && !selectedActive && selectedPrereqs && !slotsFull && country.money >= selectedTech.cost;

  const footerContent = (
    <div className="space-y-3">
      {/* Large Prominent Research Slots Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {Array.from({ length: country.maxResearchSlots }).map((_, idx) => {
          const ar = country.activeResearch[idx];
          const tech = ar ? techMap.get(ar.techId) : null;
          const pct = ar
            ? Math.max(4, Math.min(100, Math.round(((ar.totalDays - ar.daysRemaining) / ar.totalDays) * 100)))
            : 0;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => tech && setSelectedTechId(tech.id)}
              className={`p-3 rounded-[9px] border flex items-center gap-3 text-left transition-all cursor-pointer ${
                ar
                  ? 'bg-[#122729] border-[#4FD1C5] shadow-[0_0_16px_rgba(79,209,197,0.16)]'
                  : 'bg-[var(--bg-2)] border-[var(--line)] border-dashed hover:border-[#4FD1C5]/60'
              }`}
            >
              <div className="w-11 h-11 rounded-[8px] bg-[var(--bg-0)] border border-[var(--line)] flex items-center justify-center shrink-0">
                {tech ? (
                  <TechArtwork techId={tech.id} className="w-8 h-8" />
                ) : (
                  <FlaskConical className="w-5 h-5 text-[var(--text-3)]" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span className="font-semibold text-[var(--text-1)] truncate">
                    {tech ? tech.name : `Araştırma Yuvası #${idx + 1}`}
                  </span>
                  {ar && (
                    <span className="font-mono-num font-bold text-[#4FD1C5] shrink-0">%{pct}</span>
                  )}
                </div>
                {ar ? (
                  <>
                    <ProgressBar value={pct} max={100} accentColor={ACCENT} heightClass="h-1.5" />
                    <div className="text-xs font-mono-num text-[var(--text-2)]">
                      {Math.ceil(ar.daysRemaining)} gün kaldı
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[var(--text-3)]">Boş yuva — yukarıdan seçin</div>
                )}
              </div>
            </button>
          );
        })}

        {country.maxResearchSlots < 4 && (
          <button
            type="button"
            onClick={() => {
              setActiveTab('economy');
              setSelectedTechId(!country.researchedTechs.includes('eco_slots') ? 'eco_slots' : 'eco_2');
            }}
            className="p-3 rounded-[9px] bg-[var(--bg-2)] hover:bg-[var(--bg-3)] border border-[var(--line)] hover:border-[#4FD1C5] flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <div className="w-11 h-11 rounded-[8px] bg-[var(--bg-0)] border border-[var(--line)] flex items-center justify-center shrink-0 text-[#4FD1C5]">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[var(--text-1)]">Ek Yuvayı Aç</div>
              <div className="text-xs text-[var(--text-2)]">Bilim Akademileri Ar-Ge</div>
            </div>
          </button>
        )}
      </div>

      {/* Selected Tech Command Bar */}
      <SurfaceCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-[8px] bg-[var(--bg-0)] border border-[var(--line)] flex items-center justify-center shrink-0">
            <TechArtwork techId={selectedTech.id} className="w-8 h-8" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-[var(--text-1)]">{selectedTech.name}</span>
              <BadgeChip tone="gold" className="font-mono-num">
                {formatCompact(selectedTech.cost)} Para · {selectedTech.days} Gün
              </BadgeChip>
              {formatTechBonuses(selectedTech).map((b) => (
                <BadgeChip key={b} tone="ok">{b}</BadgeChip>
              ))}
            </div>
            <div className="text-[13px] text-[var(--text-2)]">{selectedTech.description}</div>
            {selectedTech.prerequisites.length > 0 && !selectedPrereqs && (
              <div className="text-xs text-[var(--bad)]">
                Gereken Önkoşul: {selectedTech.prerequisites.map((pid) => techMap.get(pid)?.name || pid).join(', ')}
              </div>
            )}
          </div>
        </div>

        {selectedDone ? (
          <BadgeChip tone="ok" icon={<Check className="w-3.5 h-3.5" />}>Tamamlandı</BadgeChip>
        ) : selectedActive ? (
          <div className="w-40 shrink-0">
            <ProgressBar
              value={selectedActive.totalDays - selectedActive.daysRemaining}
              max={selectedActive.totalDays}
              label={`${Math.ceil(selectedActive.daysRemaining)}g kaldı`}
              showPercent
              accentColor={ACCENT}
            />
          </div>
        ) : (
          <ActionButton
            variant={!selectedPrereqs ? 'locked' : selectedCanStart ? 'primary' : 'secondary'}
            disabled={!selectedCanStart}
            lockReason={
              !selectedPrereqs
                ? 'Önkoşul Eksik'
                : slotsFull
                ? 'Tüm Yuvalar Dolu'
                : undefined
            }
            onClick={() => onAction({ type: 'START_RESEARCH', techId: selectedTech.id })}
          >
            {country.money < selectedTech.cost ? 'Yetersiz Para' : 'Araştırmayı Başlat'}
          </ActionButton>
        )}
      </SurfaceCard>
    </div>
  );

  return (
    <PanelShell
      title="Araştırma ve Teknoloji Enstitüsü"
      subtitle={`${country.researchedTechs.length}/${TECH_TREE.length} Teknoloji Açık · ${country.activeResearch.length}/${country.maxResearchSlots} Aktif Yuva`}
      icon={<FlaskConical className="w-5 h-5" />}
      accentColor={ACCENT}
      helpText="Kategori sekmelerinden teknoloji ağaçlarına geçin. Düğümlerin üzerine gelerek maliyet, süre ve net bonusları görün; çift tıklayarak anında araştırma başlatın."
      onClose={onClose}
      widthClass="max-w-[1140px]"
      footer={footerContent}
    >
      <div className="space-y-5">
        <TabStrip
          tabs={[
            { id: 'land', label: 'Kara Ordusu', icon: <Swords className="w-4 h-4" /> },
            { id: 'economy', label: 'Ekonomi & Altyapı', icon: <Factory className="w-4 h-4" /> },
            { id: 'navy', label: 'Deniz Kuvvetleri', icon: <Anchor className="w-4 h-4" /> },
            { id: 'air', label: 'Hava & Savunma', icon: <Plane className="w-4 h-4" /> },
            { id: 'nuclear', label: 'Nükleer Program', icon: <Atom className="w-4 h-4" /> },
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
          accentColor={ACCENT}
        />

        {activeTab === 'land' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start py-2">
            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#E5645B] mb-4 text-center">
                Topçu ve Anti-Tank
              </h3>
              <div className="relative flex flex-col items-center gap-5 w-full">
                <VerticalBranchConnector ids={['art_1', 'art_aa', 'art_2']} />
                {renderNodeCard('art_1')}
                {renderNodeCard('art_aa')}
                {renderNodeCard('art_2')}
              </div>
            </SurfaceCard>

            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#4FCB8A] mb-4 text-center">
                Piyade Doktrini
              </h3>
              <div className="relative flex flex-col items-center gap-4 w-full">
                <VerticalBranchConnector ids={['inf_1', 'inf_motorized', 'inf_2', 'inf_3']} />
                {renderNodeCard('inf_1')}
                {renderNodeCard('inf_motorized')}
                {renderNodeCard('inf_2')}
                {renderNodeCard('inf_3')}
              </div>
            </SurfaceCard>

            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#F0A94A] mb-4 text-center">
                Zırhlı Kuvvetler
              </h3>
              <div className="relative flex flex-col items-center gap-5 w-full">
                <VerticalBranchConnector ids={['tank_1', 'tank_2', 'tank_3']} />
                {renderNodeCard('tank_1')}
                {renderNodeCard('tank_2')}
                {renderNodeCard('tank_3')}
              </div>
            </SurfaceCard>
          </div>
        )}

        {activeTab === 'economy' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start py-2">
            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#D4AF4F] mb-4">
                Sanayi ve Bilim Akademileri
              </h3>
              <div className="relative flex flex-col items-center gap-5 w-full">
                <VerticalBranchConnector ids={['eco_1', 'eco_slots', 'eco_2']} />
                {renderNodeCard('eco_1')}
                {renderNodeCard('eco_slots')}
                {renderNodeCard('eco_2')}
              </div>
            </SurfaceCard>

            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#A98BE8] mb-4">
                Askerî Lojistik ve Tahkimat
              </h3>
              <div className="relative flex flex-col items-center gap-5 w-full">
                <VerticalBranchConnector ids={['infra_logistics', 'infra_forts']} />
                {renderNodeCard('infra_logistics')}
                {renderNodeCard('infra_forts')}
              </div>
            </SurfaceCard>
          </div>
        )}

        {activeTab === 'navy' && (
          <SurfaceCard className="flex flex-col items-center py-4">
            <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#3E8EDE] mb-4">
              Açık Deniz Filosu ve Tersane Teknolojisi
            </h3>
            <div className="flex flex-col items-center gap-4 relative w-full max-w-md">
              {renderNodeCard('navy_destroyer')}
              {/* Branching split SVG */}
              <svg viewBox="0 0 260 32" className="w-64 h-8 pointer-events-none">
                <path
                  d="M 130 0 C 130 16, 45 16, 45 32"
                  fill="none"
                  stroke={country.researchedTechs.includes('navy_submarine') ? '#4FCB8A' : country.researchedTechs.includes('navy_destroyer') ? '#4FD1C5' : 'rgba(131,145,168,0.3)'}
                  strokeWidth="2.4"
                  className={country.researchedTechs.includes('navy_destroyer') && !country.researchedTechs.includes('navy_submarine') ? 'animate-cable-flow' : ''}
                  strokeDasharray="6 4"
                />
                <path
                  d="M 130 0 C 130 16, 205 16, 205 32"
                  fill="none"
                  stroke={country.researchedTechs.includes('navy_cruiser') ? '#4FCB8A' : country.researchedTechs.includes('navy_destroyer') ? '#4FD1C5' : 'rgba(131,145,168,0.3)'}
                  strokeWidth="2.4"
                  className={country.researchedTechs.includes('navy_destroyer') && !country.researchedTechs.includes('navy_cruiser') ? 'animate-cable-flow' : ''}
                  strokeDasharray="6 4"
                />
              </svg>
              <div className="flex items-start justify-center gap-12 sm:gap-20 w-full">
                <div className="flex flex-col items-center">{renderNodeCard('navy_submarine')}</div>
                <div className="relative flex flex-col items-center gap-5">
                  <VerticalBranchConnector ids={['navy_cruiser', 'navy_battleship', 'navy_carrier']} />
                  {renderNodeCard('navy_cruiser')}
                  {renderNodeCard('navy_battleship')}
                  {renderNodeCard('navy_carrier')}
                </div>
              </div>
            </div>
          </SurfaceCard>
        )}

        {activeTab === 'air' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start py-2">
            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#5BA8F0] mb-4">
                Radar ve İletişim
              </h3>
              <div className="relative flex flex-col items-center gap-5 w-full">
                <VerticalBranchConnector ids={['radar_1', 'radar_2']} />
                {renderNodeCard('radar_1')}
                {renderNodeCard('radar_2')}
              </div>
            </SurfaceCard>

            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#8FD3FF] mb-4">
                Hava Filoları & Jetler
              </h3>
              <div className="relative flex flex-col items-center gap-4 w-full">
                <VerticalBranchConnector ids={['air_fighter_1', 'air_cas_1', 'air_bomber_1', 'air_jet']} />
                {renderNodeCard('air_fighter_1')}
                {renderNodeCard('air_cas_1')}
                {renderNodeCard('air_bomber_1')}
                {renderNodeCard('air_jet')}
              </div>
            </SurfaceCard>

            <SurfaceCard className="flex flex-col items-center">
              <h3 className="font-display font-bold tracking-wider uppercase text-base text-[#F0A94A] mb-4">
                Roket ve Füzeler
              </h3>
              <div className="relative flex flex-col items-center gap-5 w-full">
                <VerticalBranchConnector ids={['rocket_1', 'rocket_2']} />
                {renderNodeCard('rocket_1')}
                {renderNodeCard('rocket_2')}
              </div>
            </SurfaceCard>
          </div>
        )}

        {activeTab === 'nuclear' && (
          <SurfaceCard className="py-5">
            <div className="text-center mb-5">
              <h3 className="font-display font-bold tracking-wider uppercase text-lg text-[#6FCF97]">
                Stratejik Atom Enerjisi ve Nükleer Silah Zinciri
              </h3>
              <p className="text-xs text-[var(--text-2)] mt-0.5">
                Aşama 1 için Bilim Akademileri (Ekonomi), Aşama 4 için Telsiz Ağı, Aşama 5 için Ağır Bombardıman gereklidir.
              </p>
            </div>
            <div className="relative flex flex-wrap items-center justify-center gap-6">
              {renderNodeCard('nuke_physics')}
              {renderNodeCard('nuke_uranium')}
              {renderNodeCard('nuke_facility')}
              {renderNodeCard('nuke_advanced')}
              {renderNodeCard('nuke_weapon')}
            </div>
          </SurfaceCard>
        )}
      </div>
    </PanelShell>
  );
};
