import type {
  AchievementBadgeSpec,
  AirUnitType,
  Army,
  ArmyComposition,
  BuildingType,
  CommanderState,
  CommanderStatic,
  CommanderTraitId,
  ConscriptionLaw,
  CountryDoctrineModifiers,
  CountryState,
  CountryStatic,
  DiplomacyActionType,
  DiplomacyRelation,
  FormableQuestStep,
  FormableSpec,
  FrontlineOrder,
  FrontlineState,
  GameState,
  IdeologyType,
  MapDataStatic,
  MapProvinceStatic,
  NavalUnitType,
  PeaceTreatyTerms,
  PolicyLevel,
  PoliticalDecisionCategory,
  PoliticalDecisionId,
  PowerBreakdown,
  ProvinceState,
  ResourceMarketState,
  ResourceType,
  ScenarioId,
  ScenarioObjectiveSpec,
  TacticalPlanType,
} from '../types.ts';
import { TECH_TREE } from '../data/techTree.ts';
import { FOCUS_TREE, IDEOLOGY_DETAILS } from '../data/focusTree.ts';
import { COUNTRIES } from '../data/countries.ts';
import { FORMABLE_NATIONS } from '../data/formables.ts';
import { SCENARIOS } from '../data/scenarios.ts';
import { AIR_UNITS, BUILDINGS, LAND_UNITS, NAVAL_UNITS, TERRAIN_MODIFIERS } from '../data/units.ts';
import { COMMANDER_TRAIT_META, getCommandersForCountry } from '../data/commanders.ts';
import { ACHIEVEMENT_BADGES, SCENARIO_OBJECTIVES } from '../data/objectives.ts';
import balanceConfigJson from '../../../balanceConfig.json';
import startingForcesJson from '../../../data/scenarios/1939/startingForces.json';

export const BALANCE_CONFIG = balanceConfigJson;

export interface StartingForceArmySpec {
  name: string;
  provinceId: string;
  units: Partial<ArmyComposition>;
  experience?: number;
  morale?: number;
  supply?: number;
  readiness?: number;
  tacticalPlan?: TacticalPlanType;
}

export interface StartingForceAirWingSpec {
  type: AirUnitType;
  provinceId: string;
  count: number;
  mission?: 'air_superiority' | 'cas' | 'bombing' | 'recon' | 'idle';
  targetProvinceId?: string | null;
}

export interface StartingForceFleetSpec {
  name: string;
  provinceId: string;
  ships: { type: NavalUnitType; name?: string }[];
}

export interface StartingForceCountrySpec {
  money?: number;
  manpower?: number;
  maxManpower?: number;
  diplomacyPoints?: number;
  factoryTarget?: number;
  civilianRatio?: number;
  researchSlots?: number;
  mobilizationRate?: number;
  education?: number;
  livingStandard?: number;
  stability?: number;
  rulingSupport?: number;
  resources?: { iron: number; oil: number; food: number };
  researchedTechs?: string[];
  doctrine?: Partial<CountryDoctrineModifiers>;
  unlockedCommanders?: { id: string; level?: number; assignToArmyIndex?: number }[];
  armies?: StartingForceArmySpec[];
  airWings?: StartingForceAirWingSpec[];
  fleets?: StartingForceFleetSpec[];
  provinceBuildings?: Record<string, Partial<Record<BuildingType, number>>>;
}

export interface StartingForces1939Data {
  schemaVersion: number;
  scenarioIds: string[];
  minorDefaults: {
    default: {
      money: number;
      manpowerPerMillion: number;
      maxManpowerPerMillion: number;
      diplomacyPoints: number;
      researchSlots: number;
      mobilizationRate: number;
      civilianRatio: number;
      researchedTechs: string[];
      doctrine: CountryDoctrineModifiers;
      readiness: number;
      experience: number;
      morale: number;
      supply: number;
    };
    byRegion: Record<
      string,
      {
        researchedTechs?: string[];
        doctrine?: Partial<CountryDoctrineModifiers>;
      }
    >;
  };
  countries: Record<string, StartingForceCountrySpec>;
}

export const STARTING_FORCES_1939 = startingForcesJson as unknown as StartingForces1939Data;

export interface CountryDisplayInfo {
  id: string;
  name: string;
  leader: string;
  color: string;
  capitalProvinceId: string;
  flagColors: string[];
  flagLayout: CountryStatic['flagLayout'];
  flagSymbol?: string;
  formedNationId: string | null;
}

export function getCountryDisplay(
  state: GameState | null | undefined,
  countryId: string,
  scenarioId?: ScenarioId
): CountryDisplayInfo {
  const base = COUNTRIES[countryId];
  const cs = state?.countries?.[countryId];
  const resolvedScenarioId = state?.scenarioId || scenarioId || '1939_alt';
  const scenOverride = SCENARIOS[resolvedScenarioId]?.countryOverrides?.[countryId];
  const formed = cs?.formedNationId
    ? FORMABLE_NATIONS.find((f) => f.id === cs.formedNationId)
    : null;

  return {
    id: countryId,
    name: cs?.customName || formed?.name || scenOverride?.name || base?.name || countryId,
    leader: scenOverride?.leader || base?.leader || 'Devlet Konseyi',
    color: cs?.customColor || formed?.newColor || scenOverride?.color || base?.color || '#64748b',
    capitalProvinceId:
      cs?.customCapitalProvinceId ||
      formed?.newCapitalProvinceId ||
      scenOverride?.capitalProvinceId ||
      base?.capitalProvinceId ||
      '',
    flagColors:
      cs?.customFlag?.colors ||
      formed?.newFlag.colors ||
      scenOverride?.flagColors ||
      base?.flagColors || ['#334155', '#94a3b8'],
    flagLayout:
      cs?.customFlag?.layout ||
      formed?.newFlag.layout ||
      scenOverride?.flagLayout ||
      base?.flagLayout ||
      'horizontal',
    flagSymbol:
      cs?.customFlag?.symbol ??
      formed?.newFlag.symbol ??
      (scenOverride && 'flagSymbol' in scenOverride ? scenOverride.flagSymbol : base?.flagSymbol),
    formedNationId: cs?.formedNationId || null,
  };
}

export function getProvinceDisplayName(
  state: GameState | null | undefined,
  province: { id: string; name: string },
  scenarioId?: ScenarioId
): string {
  const resolvedScenarioId = state?.scenarioId || scenarioId || '1939_alt';
  return SCENARIOS[resolvedScenarioId]?.provinceNameOverrides?.[province.id] || province.name;
}

export function getFormablesForCountry(countryId: string): FormableSpec[] {
  return FORMABLE_NATIONS.filter((f) => f.allowedFrom.includes(countryId)).sort(
    (a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'tr')
  );
}

export function getFormableRequiredProvinces(spec: FormableSpec, mapData: MapDataStatic): string[] {
  const existingSet = new Set(mapData.provinces.map((p) => p.id));
  const rawList =
    mapData.mapId === 'world' && spec.worldRequiredProvinceIds
      ? spec.worldRequiredProvinceIds
      : spec.requiredProvinceIds;
  return rawList.filter((pid) => existingSet.has(pid));
}

export interface FormableEvaluation {
  eligible: boolean;
  alreadyFormed: boolean;
  mapSupported: boolean;
  requiredIds: string[];
  controlledIds: string[];
  missingIds: string[];
  progressPct: number;
  checks: { label: string; ok: boolean; detail: string }[];
}

export function evaluateFormable(
  state: GameState,
  mapData: MapDataStatic,
  countryId: string,
  spec: FormableSpec
): FormableEvaluation {
  const country = state.countries[countryId];
  const requiredIds = getFormableRequiredProvinces(spec, mapData);
  const mapSupported =
    requiredIds.length >= 2 &&
    (spec.allowedFrom.includes(countryId) || country?.formedNationId === spec.id);

  if (!country || country.eliminated || !mapSupported) {
    return {
      eligible: false,
      alreadyFormed: false,
      mapSupported,
      requiredIds,
      controlledIds: [],
      missingIds: requiredIds,
      progressPct: 0,
      checks: [{ label: 'Harita Uygunluğu', ok: false, detail: 'Bu haritada etkin değil' }],
    };
  }

  const alreadyFormed = country.formedNationId === spec.id;
  const controlledIds = requiredIds.filter((pid) => state.provinces[pid]?.controllerId === countryId);
  const missingIds = requiredIds.filter((pid) => state.provinces[pid]?.controllerId !== countryId);
  const progressPct = requiredIds.length > 0 ? Math.round((controlledIds.length / requiredIds.length) * 100) : 0;

  const armyStr = Object.values(state.armies)
    .filter((a) => a.countryId === countryId)
    .reduce((s, a) => s + getArmyTotal(a.units), 0);

  const factories = country.totalFactories || 0;

  const checks: { label: string; ok: boolean; detail: string }[] = [
    {
      label: 'Gerekli Eyaletler',
      ok: missingIds.length === 0,
      detail: `${controlledIds.length}/${requiredIds.length}`,
    },
  ];
  if (spec.minFactories) {
    checks.push({
      label: 'Asgarî Sanayi',
      ok: factories >= spec.minFactories,
      detail: `${factories}/${spec.minFactories} Fabrika`,
    });
  }
  if (spec.minArmyStrength) {
    checks.push({
      label: 'Ordu Gücü',
      ok: armyStr >= spec.minArmyStrength,
      detail: `${armyStr}K/${spec.minArmyStrength}K`,
    });
  }
  checks.push({
    label: 'Diplomasi & Hazine',
    ok: country.diplomacyPoints >= spec.diplomacyCost && country.money >= spec.moneyCost,
    detail: `${Math.floor(country.diplomacyPoints)}/${spec.diplomacyCost} DP · ${formatCompact(country.money)}/${formatCompact(spec.moneyCost)}`,
  });

  const eligible = !alreadyFormed && checks.every((c) => c.ok);
  return {
    eligible,
    alreadyFormed,
    mapSupported,
    requiredIds,
    controlledIds,
    missingIds,
    progressPct,
    checks,
  };
}

export const TAX_RATE_MOD: Record<PolicyLevel, number> = {
  low: 0.8,
  medium: 1.0,
  high: 1.28,
};

export const DEFENSE_BUDGET_CONFIG: Record<
  PolicyLevel,
  { upkeep: number; readinessTarget: number; moraleDrift: number; label: string }
> = {
  low: { upkeep: 0.78, readinessTarget: 70, moraleDrift: -0.15, label: 'Düşük' },
  medium: { upkeep: 1.0, readinessTarget: 88, moraleDrift: 0.15, label: 'Dengeli' },
  high: { upkeep: 1.28, readinessTarget: 100, moraleDrift: 0.45, label: 'Yüksek' },
};

export const EDUCATION_INVEST_CONFIG: Record<
  PolicyLevel,
  { costMult: number; researchBonus: number; eduDrift: number; label: string }
> = {
  low: { costMult: 0.45, researchBonus: -0.06, eduDrift: -0.08, label: 'Düşük' },
  medium: { costMult: 1.0, researchBonus: 0, eduDrift: 0.06, label: 'Orta' },
  high: { costMult: 1.65, researchBonus: 0.14, eduDrift: 0.22, label: 'Yüksek' },
};

export const INFRA_INVEST_CONFIG: Record<
  PolicyLevel,
  { costMult: number; factoryBonus: number; livingDrift: number; label: string }
> = {
  low: { costMult: 0.45, factoryBonus: -0.05, livingDrift: -0.07, label: 'Düşük' },
  medium: { costMult: 1.0, factoryBonus: 0.02, livingDrift: 0.06, label: 'Orta' },
  high: { costMult: 1.65, factoryBonus: 0.12, livingDrift: 0.2, label: 'Yüksek' },
};

export const CONSCRIPTION_LAW_CONFIG: Record<
  ConscriptionLaw,
  {
    label: string;
    manpowerFactor: number;
    workforcePenalty: number;
    warWearinessMult: number;
    readinessShift: number;
  }
> = {
  volunteer: {
    label: 'Gönüllü Ordu',
    manpowerFactor: 0.78,
    workforcePenalty: 0,
    warWearinessMult: 0.75,
    readinessShift: 5,
  },
  limited: {
    label: 'Sınırlı Seferberlik',
    manpowerFactor: 1.0,
    workforcePenalty: 0.04,
    warWearinessMult: 1.0,
    readinessShift: 0,
  },
  extensive: {
    label: 'Geniş Seferberlik',
    manpowerFactor: 1.35,
    workforcePenalty: 0.1,
    warWearinessMult: 1.25,
    readinessShift: -3,
  },
  all_adults: {
    label: 'Topyekûn Seferberlik',
    manpowerFactor: 1.75,
    workforcePenalty: 0.2,
    warWearinessMult: 1.55,
    readinessShift: -7,
  },
};

export const DECISION_CATEGORY_LABELS: Record<PoliticalDecisionCategory, string> = {
  economy: 'Ekonomi',
  military: 'Askerî',
  social: 'Toplum',
  diplomacy: 'Diplomasi',
  propaganda: 'Propaganda',
};

export interface PoliticalDecisionRequirements {
  minStability?: number;
  maxStability?: number;
  minWarWeariness?: number;
  minInflation?: number;
  minDebt?: number;
  minFactories?: number;
  minUnemployment?: number;
  minManpower?: number;
  minFood?: number;
  minOil?: number;
  minResourceStock?: number;
  maxRulingSupport?: number;
  minOccupiedProvinces?: number;
  capitalFallenOrExile?: boolean;
  minPortsOrTrade?: number;
  atWarOnly?: boolean;
  peaceOnly?: boolean;
  allowedIdeologies?: IdeologyType[];
  excludedIdeologies?: IdeologyType[];
}

export interface PoliticalDecisionSpec {
  id: PoliticalDecisionId;
  category: PoliticalDecisionCategory;
  name: string;
  description: string;
  ppCost: number;
  moneyCost: number;
  dpCost: number;
  cooldownDays: number;
  oneTime?: boolean;
  majorConfirm?: boolean;
  requirements?: PoliticalDecisionRequirements;
  positiveEffects: string[];
  negativeEffects: string[];
  effectSummary: string;
  eventChain?: {
    delayDays: number;
    title: string;
    summary: string;
  };
}

export const POLITICAL_DECISIONS: PoliticalDecisionSpec[] = [
  {
    id: 'anti_inflation_package',
    category: 'economy',
    name: 'Enflasyonla Mücadele Paketi',
    description: 'Para arzını sıkılaştırır, kredi hacmini daraltarak fiyatları dengeler.',
    ppCost: 14,
    moneyCost: 5500,
    dpCost: 6,
    cooldownDays: 25,
    requirements: { minInflation: 1.2 },
    positiveEffects: ['Enflasyon -%3.2', 'İstikrar +4'],
    negativeEffects: ['GSYH büyümesi -%1.2', 'Mutluluk -2'],
    effectSummary: 'Enflasyon -%3.2 · İstikrar +4 · GSYH -%1.2',
  },
  {
    id: 'public_works',
    category: 'economy',
    name: 'Kamu Altyapı Programı',
    description: 'Ulaşım ve bayındırlık yatırımlarıyla geniş çaplı istihdam açar.',
    ppCost: 16,
    moneyCost: 8000,
    dpCost: 6,
    cooldownDays: 25,
    requirements: { minUnemployment: 2.0 },
    positiveEffects: ['İşsizlik -%2.8', 'Refah +5', 'Mutluluk +5'],
    negativeEffects: ['Enflasyon +%0.9', 'Yüksek hazine maliyeti'],
    effectSummary: 'İşsizlik -%2.8 · Refah +5 · Enflasyon +%0.9',
  },
  {
    id: 'industrial_subsidy',
    category: 'economy',
    name: 'Sanayi Teşvik Kredisi',
    description: 'Ağır sanayi ve maden hatlarına devlet sermayesi aktarır.',
    ppCost: 15,
    moneyCost: 7500,
    dpCost: 6,
    cooldownDays: 25,
    requirements: { minFactories: 2 },
    positiveEffects: ['Demir +60', 'Petrol +45', 'GSYH +%2.5'],
    negativeEffects: ['Enflasyon +%1.1', 'Kamu Borcu +2.500'],
    effectSummary: 'Demir +60 · Petrol +45 · GSYH +%2.5 · Borç +2.5K',
  },
  {
    id: 'war_bonds',
    category: 'economy',
    name: 'Millî Savunma Tahvilleri',
    description: 'Yurttaşlardan iç borçlanma yoluyla acil hazine nakdi toplar.',
    ppCost: 18,
    moneyCost: 0,
    dpCost: 10,
    cooldownDays: 30,
    requirements: { minStability: 25 },
    positiveEffects: ['Hazine +14.000'],
    negativeEffects: ['Kamu Borcu +8.500', 'İktidar Desteği -4', 'Enflasyon +%1.2'],
    effectSummary: 'Hazine +14K · Borç +8.5K · Destek -4',
  },
  {
    id: 'austerity_budget',
    category: 'economy',
    name: 'Kemer Sıkma Bütçesi',
    description: 'Kamu harcamalarını kısarak borç yükünü hafifletir; sendika tepkisi doğurabilir.',
    ppCost: 22,
    moneyCost: 0,
    dpCost: 8,
    cooldownDays: 35,
    majorConfirm: true,
    requirements: { minDebt: 2500 },
    positiveEffects: ['Kamu Borcu -8.000', 'Enflasyon -%2.0'],
    negativeEffects: ['Mutluluk -7', 'Refah -4', 'İktidar Desteği -5'],
    effectSummary: 'Borç -8K · Enflasyon -%2.0 · Mutluluk -7',
    eventChain: {
      delayDays: 10,
      title: 'Kemer Sıkma Tepkileri',
      summary: '10 gün sonra piyasa güveni veya işçi grevi olayı sonuçlanır.',
    },
  },
  {
    id: 'trade_fair',
    category: 'diplomacy',
    name: 'Uluslararası Ticaret Fuarı',
    description: 'Komşu ülkelerle ihracat anlaşmaları kurar ve döviz girişi sağlar.',
    ppCost: 16,
    moneyCost: 5000,
    dpCost: 8,
    cooldownDays: 25,
    requirements: { peaceOnly: true },
    positiveEffects: ['Hazine +7.500', 'GSYH +%3.0', 'İşsizlik -%1.5'],
    negativeEffects: ['Barış dönemi şartı', 'Gıda Stoğu -25'],
    effectSummary: 'Hazine +7.5K · GSYH +%3 · İşsizlik -%1.5',
  },
  {
    id: 'secret_diplomatic_mission',
    category: 'diplomacy',
    name: 'Gizli Diplomatik Heyet',
    description: 'Tarafsız başkentlere gizli elçiler göndererek diplomatik nüfuz oluşturur.',
    ppCost: 24,
    moneyCost: 6000,
    dpCost: 0,
    cooldownDays: 30,
    requirements: { minStability: 30 },
    positiveEffects: ['Diplomasi Puanı +22', 'Komşu İlişkileri +8'],
    negativeEffects: ['Gizlilik Riski', 'İktidar Desteği -2'],
    effectSummary: 'DP +22 · İlişkiler +8 · 8 Günlük Olay Zinciri',
    eventChain: {
      delayDays: 8,
      title: 'Gizli Zirve Raporu',
      summary: '8 gün sonra diplomatik sızıntı veya stratejik mutabakat gerçekleşir.',
    },
  },
  {
    id: 'emergency_mobilization',
    category: 'military',
    name: 'Olağanüstü Seferberlik İlanı',
    description: 'Yedek sınıfları acilen silâhaltına çağırır ve birlikleri cepheye hazırlar.',
    ppCost: 28,
    moneyCost: 9000,
    dpCost: 8,
    cooldownDays: 35,
    majorConfirm: true,
    requirements: { atWarOnly: true },
    positiveEffects: ['İnsan Gücü +18.000', 'Ordu Hazırlığı +8'],
    negativeEffects: ['Savaş Yorgunluğu +8', 'Mutluluk -6', 'İş Gücü -%6'],
    effectSummary: 'İnsan Gücü +18K · Hazırlık +8 · Yorgunluk +8',
  },
  {
    id: 'military_parade',
    category: 'military',
    name: 'Büyük Askerî Geçit Töreni',
    description: 'Başkentte silahlı kuvvetlerin gövde gösterisiyle halk moralini yükseltir.',
    ppCost: 18,
    moneyCost: 4500,
    dpCost: 6,
    cooldownDays: 24,
    requirements: { minOil: 25 },
    positiveEffects: ['İktidar Desteği +6', 'Ordu Morali +8', 'İstikrar +3'],
    negativeEffects: ['Petrol -25', 'Enflasyon +%0.6'],
    effectSummary: 'Destek +6 · Ordu Morali +8 · Petrol -25',
  },
  {
    id: 'officer_academy',
    category: 'military',
    name: 'Harp Akademisi Seferberliği',
    description: 'Kurmay subay eğitimini hızlandırarak birlik deneyimini artırır.',
    ppCost: 20,
    moneyCost: 7000,
    dpCost: 10,
    cooldownDays: 30,
    requirements: { minManpower: 3000 },
    positiveEffects: ['Ordu Deneyimi +8', 'Ordu Hazırlığı +6', 'Eğitim +2'],
    negativeEffects: ['İnsan Gücü -2.000', 'Yüksek eğitim gideri'],
    effectSummary: 'Deneyim +8 · Hazırlık +6 · İnsan Gücü -2K',
  },
  {
    id: 'civic_festival',
    category: 'social',
    name: 'Ulusal Dayanışma Şenlikleri',
    description: 'Ülke genelinde kültürel etkinliklerle toplumsal gerilimi azaltır.',
    ppCost: 15,
    moneyCost: 4500,
    dpCost: 8,
    cooldownDays: 22,
    requirements: { minFood: 35 },
    positiveEffects: ['Mutluluk +8', 'Savaş Yorgunluğu -6', 'İstikrar +4'],
    negativeEffects: ['Gıda -35', 'Enflasyon +%0.7'],
    effectSummary: 'Mutluluk +8 · Yorgunluk -6 · Gıda -35',
    eventChain: {
      delayDays: 9,
      title: 'Dayanışma Yankıları',
      summary: '9 gün sonra halk seferberliği veya harcama eleştirisi doğar.',
    },
  },
  {
    id: 'rationing_decree',
    category: 'social',
    name: 'Stratejik Karne Düzeni',
    description: 'Temel tüketimi sınırlandırarak ordu ve sanayi için kritik stok biriktirir.',
    ppCost: 20,
    moneyCost: 2000,
    dpCost: 4,
    cooldownDays: 28,
    requirements: { minStability: 25 },
    positiveEffects: ['Gıda +85', 'Petrol +40'],
    negativeEffects: ['Mutluluk -7', 'Refah -5', 'İktidar Desteği -4'],
    effectSummary: 'Gıda +85 · Petrol +40 · Mutluluk -7 · Refah -5',
  },
  {
    id: 'university_grant',
    category: 'social',
    name: 'Bilim ve Üniversite Reformu',
    description: 'Akademik enstitüleri modernize ederek araştırma ve eğitim düzeyini sıçratır.',
    ppCost: 26,
    moneyCost: 11000,
    dpCost: 8,
    cooldownDays: 0,
    oneTime: true,
    majorConfirm: true,
    requirements: { minStability: 45 },
    positiveEffects: ['Eğitim +10 (Kalıcı)', 'Refah +6', 'Aktif Araştırma -3 gün'],
    negativeEffects: ['Kamu Borcu +2.000', 'İktidar Desteği -3', 'Tek seferlik'],
    effectSummary: 'Eğitim +10 · Refah +6 · Araştırma Hızlandırma',
  },
  {
    id: 'propaganda_broadcast',
    category: 'propaganda',
    name: 'Radyo & Basın Seferberliği',
    description: 'Devlet yayınlarıyla yönetime sadakati ve savaş direncini pekiştirir.',
    ppCost: 15,
    moneyCost: 3500,
    dpCost: 10,
    cooldownDays: 22,
    requirements: { maxRulingSupport: 94 },
    positiveEffects: ['İktidar Desteği +9', 'İstikrar +4', 'Savaş Yorgunluğu -4'],
    negativeEffects: ['Eğitim -1.5', 'Dış Diplomasi Puanı -4'],
    effectSummary: 'Destek +9 · İstikrar +4 · Eğitim -1.5',
  },
  {
    id: 'opposition_crackdown',
    category: 'propaganda',
    name: 'Muhalefeti Tasfiye Kararnamesi',
    description: 'Muhalif basın ve meclis odaklarını susturarak merkezi otoriteyi sertleştirir.',
    ppCost: 30,
    moneyCost: 3000,
    dpCost: 12,
    cooldownDays: 35,
    majorConfirm: true,
    requirements: { excludedIdeologies: ['democracy'] },
    positiveEffects: ['İktidar Desteği +14', 'İstikrar +6'],
    negativeEffects: ['Mutluluk -9', 'Diplomasi Puanı -12', 'Demokrasilerde Yasak'],
    effectSummary: 'Destek +14 · İstikrar +6 · Mutluluk -9 · DP -12',
  },
  {
    id: 'national_emergency_act',
    category: 'propaganda',
    name: 'Millî Bütünlük Kanunu',
    description: 'Ağır kriz veya uzun savaşta devlet aygıtını olağanüstü yetkilerle birleştirir.',
    ppCost: 35,
    moneyCost: 6000,
    dpCost: 15,
    cooldownDays: 0,
    oneTime: true,
    majorConfirm: true,
    requirements: { maxStability: 60, minWarWeariness: 20 },
    positiveEffects: ['İstikrar +15', 'Savaş Yorgunluğu -14', 'İktidar Desteği +10'],
    negativeEffects: ['Refah -6', 'Tek seferlik olağanüstü yetki'],
    effectSummary: 'İstikrar +15 · Yorgunluk -14 · Refah -6',
  },
  // --- FAZ 3: 12 Yeni Siyasi Karar ---
  {
    id: 'war_exhaustion_relief',
    category: 'social',
    name: 'Gaziler ve Cephe Gerisi Yardımı',
    description: 'Savaştan yorulan ailelere sosyal tazminat ve gıda yardımı dağıtarak tansiyonu düşürür.',
    ppCost: 22,
    moneyCost: 7500,
    dpCost: 4,
    cooldownDays: 28,
    requirements: { minWarWeariness: 22 },
    positiveEffects: ['Savaş Yorgunluğu -12', 'Mutluluk +7', 'İstikrar +4'],
    negativeEffects: ['Kamu Borcu +3.000', 'Enflasyon +%1.1'],
    effectSummary: 'Yorgunluk -12 · Mutluluk +7 · Borç +3K',
  },
  {
    id: 'peace_demonstration_concession',
    category: 'social',
    name: 'Barış Taleplerine Siyasi Taviz',
    description: 'İşçi grevleri ve barış mitinglerini yatıştırmak için meclis ve sendika haklarını genişletir.',
    ppCost: 18,
    moneyCost: 4000,
    dpCost: 10,
    cooldownDays: 30,
    majorConfirm: true,
    requirements: { minWarWeariness: 35 },
    positiveEffects: ['Savaş Yorgunluğu -16', 'İstikrar +7', 'Mutluluk +5'],
    negativeEffects: ['İktidar Desteği -8', 'Ordu Hazırlığı -6'],
    effectSummary: 'Yorgunluk -16 · İstikrar +7 · Destek -8 · Hazırlık -6',
  },
  {
    id: 'total_war_propaganda',
    category: 'propaganda',
    name: 'Vatan Savunması Topyekûn Çağrısı',
    description: 'Cephedeki askere sarsılmaz direnç aşılar ve son yedekleri çağırır; halk bedelini öder.',
    ppCost: 24,
    moneyCost: 5000,
    dpCost: 6,
    cooldownDays: 32,
    majorConfirm: true,
    requirements: { atWarOnly: true, minWarWeariness: 18 },
    positiveEffects: ['Ordu Morali +10', 'İnsan Gücü +10.000', 'İktidar Desteği +6'],
    negativeEffects: ['Savaş Yorgunluğu +6', 'Mutluluk -7', 'DP -8'],
    effectSummary: 'Morali +10 · +10K Asker · Yorgunluk +6 · Mutluluk -7',
  },
  {
    id: 'occupation_martial_law',
    category: 'military',
    name: 'İşgal Bölgelerinde Sıkıyönetim',
    description: 'İşgal altındaki tüm şehirlerde askerî mahkeme ve devriye ilan ederek partizan ağını kırar.',
    ppCost: 22,
    moneyCost: 6500,
    dpCost: 8,
    cooldownDays: 24,
    requirements: { minOccupiedProvinces: 1 },
    positiveEffects: ['Tüm İşgallerde Direniş -16', 'İstikrar +2'],
    negativeEffects: ['Savaş Yorgunluğu +5', 'Mutluluk -4', 'DP -10'],
    effectSummary: 'Direniş -16 · Yorgunluk +5 · DP -10',
  },
  {
    id: 'collaboration_administration',
    category: 'diplomacy',
    name: 'Yerel İşbirlikçi İdare Kurumu',
    description: 'İşgal topraklarında yerel sivil kurullar kurarak direnişi yatıştırır ve idare yükünü azaltır.',
    ppCost: 24,
    moneyCost: 5500,
    dpCost: 12,
    cooldownDays: 30,
    requirements: { minOccupiedProvinces: 1 },
    positiveEffects: ['Tüm İşgallerde Direniş -10', 'İstikrar +3', 'Hazine +2.500'],
    negativeEffects: ['İktidar Desteği -6', 'Yüksek DP & SG maliyeti'],
    effectSummary: 'Direniş -10 · İstikrar +3 · Destek -6',
  },
  {
    id: 'occupied_resource_requisition',
    category: 'economy',
    name: 'İşgal Topraklarından Müsadere',
    description: 'İşgal altındaki bölgelerin maden, yakıt ve tahıl stoklarına ordu adına el koyar.',
    ppCost: 18,
    moneyCost: 1500,
    dpCost: 6,
    cooldownDays: 25,
    majorConfirm: true,
    requirements: { minOccupiedProvinces: 1 },
    positiveEffects: ['Demir +75', 'Petrol +55', 'Gıda +65', 'Hazine +6.500'],
    negativeEffects: ['Tüm İşgallerde Direniş +16', 'İstikrar -4', 'DP -12'],
    effectSummary: '+75 Demir · +55 Petrol · +65 Gıda · Direniş +16',
  },
  {
    id: 'exile_resistance_network',
    category: 'military',
    name: 'Sürgün Yeraltı Sabotaj Ağı',
    description: 'Başkent düşmüşse işgal altındaki öz yurt şehirlerinde eşzamanlı partizan ayaklanması örgütler.',
    ppCost: 18,
    moneyCost: 5000,
    dpCost: 6,
    cooldownDays: 26,
    requirements: { capitalFallenOrExile: true },
    positiveEffects: ['İşgal Altındaki Öz Topraklarda Direniş +22', 'DP +16'],
    negativeEffects: ['Savaş Yorgunluğu +6', 'İstikrar -4'],
    effectSummary: 'Öz Toprakta Direniş +22 · DP +16 · Yorgunluk +6',
  },
  {
    id: 'allied_exile_charter',
    category: 'diplomacy',
    name: 'Müttefik Sürgün Hükûmeti Şartı',
    description: 'Müttefik finansmanı ve gönüllü tugaylarıyla sürgün devletinin direniş gücünü tazeler.',
    ppCost: 26,
    moneyCost: 0,
    dpCost: 14,
    cooldownDays: 34,
    requirements: { capitalFallenOrExile: true },
    positiveEffects: ['Hazine +12.000', 'İnsan Gücü +8.000', 'İstikrar +8'],
    negativeEffects: ['Enflasyon +%1.5', 'Refah -4', 'Borç +3.000'],
    effectSummary: 'Hazine +12K · +8K Asker · İstikrar +8 · Enflasyon +%1.5',
  },
  {
    id: 'strategic_stockpile_release',
    category: 'economy',
    name: 'Stratejik Devlet Rezervi Satışı',
    description: 'Depolardaki demir ve petrol fazlalarını açık pazara sürerek nakit ve fiyat dengesi sağlar.',
    ppCost: 14,
    moneyCost: 0,
    dpCost: 4,
    cooldownDays: 22,
    requirements: { minResourceStock: 60 },
    positiveEffects: ['Hazine +11.000', 'Enflasyon -%1.8'],
    negativeEffects: ['Demir -40', 'Petrol -30', 'İstikrar -2'],
    effectSummary: 'Hazine +11K · Enflasyon -%1.8 · Demir -40 · Petrol -30',
  },
  {
    id: 'mercantile_convoy_subsidy',
    category: 'economy',
    name: 'Tüccar Konvoyu ve İhracat Desteği',
    description: 'Liman ve ticaret filolarına yakıt desteği sağlayarak dış ticaret gelirini canlandırır.',
    ppCost: 16,
    moneyCost: 3500,
    dpCost: 8,
    cooldownDays: 24,
    requirements: { minPortsOrTrade: 1 },
    positiveEffects: ['Hazine +8.000', 'GSYH +%2.5', 'DP +6'],
    negativeEffects: ['Petrol -30', 'Enflasyon +%0.9', 'Borç +2.000'],
    effectSummary: 'Hazine +8K · GSYH +%2.5 · Petrol -30',
  },
  {
    id: 'currency_stabilization',
    category: 'economy',
    name: 'Altın Karşılığı ve Kur Reformu',
    description: 'Yüksek enflasyon dönemlerinde para birimini yeniden sabitler; kısa vadede daralma yaratır.',
    ppCost: 24,
    moneyCost: 10500,
    dpCost: 8,
    cooldownDays: 30,
    majorConfirm: true,
    requirements: { minInflation: 5.0 },
    positiveEffects: ['Enflasyon -%4.8', 'İstikrar +5'],
    negativeEffects: ['İşsizlik +%2.2', 'Mutluluk -4'],
    effectSummary: 'Enflasyon -%4.8 · İstikrar +5 · İşsizlik +%2.2',
  },
  {
    id: 'wartime_price_controls',
    category: 'economy',
    name: 'Savaş Ekonomisi Fiyat Denetimi',
    description: 'Vurgunculuğu yasaklar ve temel gıda tavan fiyatı koyar; serbest piyasa hacmini daraltır.',
    ppCost: 16,
    moneyCost: 2500,
    dpCost: 4,
    cooldownDays: 24,
    requirements: { atWarOnly: true },
    positiveEffects: ['Enflasyon -%2.8', 'Gıda +40', 'Mutluluk +3'],
    negativeEffects: ['İktidar Desteği -5', 'GSYH -%1.5', 'İşsizlik +%1.2'],
    effectSummary: 'Enflasyon -%2.8 · Gıda +40 · GSYH -%1.5 · Destek -5',
  },
];

export interface PoliticalPowerStats {
  current: number;
  max: number;
  daily: number;
  weekly: number;
  factors: { label: string; delta: number }[];
}

export function getPoliticalPowerStats(
  state: GameState,
  countryId: string
): PoliticalPowerStats {
  const country = state.countries[countryId];
  if (!country) {
    return { current: 0, max: 150, daily: 0, weekly: 0, factors: [] };
  }
  const stab = country.politics?.stability ?? 70;
  const sup = country.politics?.rulingSupport ?? 65;
  const isAtWar = Object.values(state.relations).some(
    (r) => r.atWar && (r.countryA === countryId || r.countryB === countryId)
  );
  const factors: { label: string; delta: number }[] = [{ label: 'Temel Yönetim Kapasitesi', delta: 0.95 }];

  const stabDelta = +((stab - 50) * 0.01).toFixed(2);
  if (stabDelta !== 0) factors.push({ label: 'Devlet İstikrarı', delta: stabDelta });

  const supDelta = +((sup - 55) * 0.008).toFixed(2);
  if (supDelta !== 0) factors.push({ label: 'İktidar Desteği', delta: supDelta });

  const ideolBonus =
    country.ideology === 'democracy' ? 0.15 : country.ideology === 'monarchy' ? 0.12 : 0.1;
  factors.push({ label: `${IDEOLOGY_DETAILS[country.ideology].name} Rejimi`, delta: ideolBonus });

  const focusBonus = +(Math.min(3, country.completedFocuses.length) * 0.06).toFixed(2);
  if (focusBonus > 0) factors.push({ label: 'Ulusal Odaklar', delta: focusBonus });

  const crisisPen = -((country.activeCrises?.length || 0) * 0.12);
  if (crisisPen < 0) factors.push({ label: 'Aktif Ekonomik Krizler', delta: +crisisPen.toFixed(2) });

  if (country.macro?.bankrupt) factors.push({ label: 'Malî İflas', delta: -0.45 });
  const ww = country.society?.warWeariness || 0;
  if (isAtWar && ww >= 40) {
    factors.push({ label: 'Yüksek Savaş Yorgunluğu', delta: ww >= 70 ? -0.42 : -0.25 });
  }

  const occupiedCount = Object.values(state.provinces).filter(
    (p) => p.controllerId === countryId && p.ownerId !== countryId
  ).length;
  if (occupiedCount > 0) {
    const occDrag = -Math.min(0.35, +(occupiedCount * 0.05).toFixed(2));
    factors.push({ label: `İşgal Yönetim Yükü (${occupiedCount})`, delta: occDrag });
  }

  // Political commanders contribute minor PP influence
  const cmdPool = getCommandersForCountry(countryId, COUNTRIES[countryId]?.region);
  let cmdPpBonus = 0;
  for (const cStatic of cmdPool) {
    const cState = country.commanders?.[cStatic.id];
    if (!cState?.unlocked) continue;
    const effTraits = getCommanderEffectiveTraits(cStatic, cState);
    const tMods = getCommanderTraitModifiers(effTraits);
    cmdPpBonus += tMods.dailyPpBonus;
  }
  if (cmdPpBonus > 0) {
    const cappedCmdPp = +Math.min(0.25, cmdPpBonus).toFixed(2);
    factors.push({ label: 'Kurmay Siyasi Nüfuzu', delta: cappedCmdPp });
  }

  const rawDaily = factors.reduce((s, f) => s + f.delta, 0);
  const daily = +Math.max(0.25, Math.min(2.2, rawDaily)).toFixed(2);
  const max = country.politics?.maxPoliticalPower || 150;
  const current = country.politics?.politicalPower ?? 35;

  return {
    current,
    max,
    daily,
    weekly: +(daily * 7).toFixed(1),
    factors,
  };
}

export interface SocietyMetricBreakdown {
  stability: { label: string; delta: number }[];
  rulingSupport: { label: string; delta: number }[];
  happiness: { label: string; delta: number }[];
  warWeariness: { label: string; delta: number }[];
}

export function getSocietyPoliticsBreakdown(
  state: GameState,
  countryId: string
): SocietyMetricBreakdown {
  const country = state.countries[countryId];
  if (!country) {
    return { stability: [], rulingSupport: [], happiness: [], warWeariness: [] };
  }
  const isAtWar = Object.values(state.relations).some(
    (r) => r.atWar && (r.countryA === countryId || r.countryB === countryId)
  );
  const crisesCount = country.activeCrises?.length || 0;
  const lawCfg = CONSCRIPTION_LAW_CONFIG[country.policies?.conscriptionLaw || 'limited'];

  return {
    stability: [
      { label: 'Halk Mutluluğu Etkisi', delta: Math.round((country.society.happiness - 50) * 0.4) },
      { label: 'Savaş Yorgunluğu Baskısı', delta: -Math.round(country.society.warWeariness * 0.35) },
      { label: 'Ekonomik Krizler', delta: -crisesCount * 5 },
      ...(country.macro.bankrupt ? [{ label: 'Malî İflas Durumu', delta: -15 }] : []),
    ],
    rulingSupport: [
      { label: 'Devlet İstikrarı', delta: Math.round((country.politics.stability - 50) * 0.45) },
      { label: 'Toplumsal Memnuniyet', delta: Math.round((country.society.happiness - 50) * 0.35) },
      { label: 'İdeoloji Tabanı', delta: country.ideology === 'democracy' ? 4 : 8 },
    ],
    happiness: [
      { label: 'Yaşam Standardı (Refah)', delta: Math.round((country.society.livingStandard - 50) * 0.65) },
      {
        label: 'Vergi Politikası',
        delta: country.policies.taxRate === 'low' ? 6 : country.policies.taxRate === 'high' ? -9 : 1,
      },
      { label: 'Savaş Yorgunluğu', delta: -Math.round(country.society.warWeariness * 0.42) },
      { label: 'Aktif Krizler', delta: -crisesCount * 4 },
    ],
    warWeariness: isAtWar
      ? [
          { label: 'Aktif Savaş Durumu', delta: +(0.16 * lawCfg.warWearinessMult).toFixed(2) },
          { label: `Askerlik Yasası (${lawCfg.label})`, delta: Math.round((lawCfg.warWearinessMult - 1) * 100) },
        ]
      : [{ label: 'Barış Dönemi Toparlanması', delta: -0.45 }],
  };
}

export interface PoliticalDecisionEvaluation {
  canExecute: boolean;
  status: 'available' | 'cooldown' | 'pending' | 'completed_onetime' | 'locked' | 'insufficient_resources';
  uses: number;
  scaledPpCost: number;
  scaledMoneyCost: number;
  scaledDpCost: number;
  effectScale: number;
  cooldownRemaining: number;
  pendingDaysLeft: number;
  lockReasons: string[];
  previewChanges: { label: string; before: string; after: string; positive: boolean }[];
}

export function evaluatePoliticalDecision(
  state: GameState,
  countryId: string,
  spec: PoliticalDecisionSpec
): PoliticalDecisionEvaluation {
  const country = state.countries[countryId];
  if (!country) {
    return {
      canExecute: false,
      status: 'locked',
      uses: 0,
      scaledPpCost: spec.ppCost,
      scaledMoneyCost: spec.moneyCost,
      scaledDpCost: spec.dpCost,
      effectScale: 1,
      cooldownRemaining: 0,
      pendingDaysLeft: 0,
      lockReasons: ['Ülke bulunamadı'],
      previewChanges: [],
    };
  }

  const uses = country.politics?.decisionUses?.[spec.id] || 0;
  const costMult = 1 + Math.min(1.5, uses * 0.25);
  const effectScale = +(1 / (1 + uses * 0.3)).toFixed(2);
  const scaledPpCost = Math.round(spec.ppCost * costMult);
  const scaledMoneyCost = Math.round(spec.moneyCost * costMult);
  const scaledDpCost = Math.round(spec.dpCost * costMult);

  const cooldownRemaining = country.politics?.decisionCooldowns?.[spec.id] || 0;
  const pendingEv = (country.politics?.pendingEvents || []).find((e) => e.decisionId === spec.id);
  const pendingDaysLeft = pendingEv ? Math.max(1, pendingEv.triggerDay - state.day) : 0;

  const isAtWar = Object.values(state.relations).some(
    (r) => r.atWar && (r.countryA === countryId || r.countryB === countryId)
  );

  const lockReasons: string[] = [];
  const req = spec.requirements;
  if (req) {
    if (req.allowedIdeologies && !req.allowedIdeologies.includes(country.ideology)) {
      lockReasons.push(
        `Gerekli İdeoloji: ${req.allowedIdeologies.map((i) => IDEOLOGY_DETAILS[i].name).join(' / ')}`
      );
    }
    if (req.excludedIdeologies && req.excludedIdeologies.includes(country.ideology)) {
      lockReasons.push(`${IDEOLOGY_DETAILS[country.ideology].name} rejiminde uygulanamaz`);
    }
    if (req.atWarOnly && !isAtWar) {
      lockReasons.push('Gerekli: Savaş hâli');
    }
    if (req.peaceOnly && isAtWar) {
      lockReasons.push('Gerekli: Barış dönemi');
    }
    if (req.minStability !== undefined && country.politics.stability < req.minStability) {
      lockReasons.push(`Gerekli: İstikrar ≥ %${req.minStability}`);
    }
    if (req.maxStability !== undefined && country.politics.stability > req.maxStability) {
      lockReasons.push(`Gerekli: İstikrar ≤ %${req.maxStability} (veya Yorgunluk ≥ %${req.minWarWeariness ?? 20})`);
    }
    if (req.minWarWeariness !== undefined && country.society.warWeariness < req.minWarWeariness) {
      if (req.maxStability !== undefined && country.politics.stability <= req.maxStability) {
        // Allow national_emergency_act if EITHER low stability OR high war weariness is true
        if (lockReasons[lockReasons.length - 1]?.startsWith('Gerekli: İstikrar ≤')) {
          lockReasons.pop();
        }
      } else if (req.maxStability === undefined) {
        lockReasons.push(`Gerekli: Savaş Yorgunluğu ≥ %${req.minWarWeariness}`);
      }
    }
    if (req.minInflation !== undefined && country.macro.inflation < req.minInflation) {
      lockReasons.push(`Gerekli: Enflasyon ≥ %${req.minInflation}`);
    }
    if (req.minDebt !== undefined && country.macro.debt < req.minDebt) {
      lockReasons.push(`Gerekli: Kamu Borcu ≥ ${formatCompact(req.minDebt)}`);
    }
    if (req.minFactories !== undefined && (country.totalFactories || 0) < req.minFactories) {
      lockReasons.push(`Gerekli: Fabrika ≥ ${req.minFactories}`);
    }
    if (req.minUnemployment !== undefined && country.macro.unemployment < req.minUnemployment) {
      lockReasons.push(`Gerekli: İşsizlik ≥ %${req.minUnemployment}`);
    }
    if (req.minManpower !== undefined && country.manpower < req.minManpower) {
      lockReasons.push(`Gerekli: İnsangücü ≥ ${formatCompact(req.minManpower)}`);
    }
    if (req.minFood !== undefined && (country.resources?.food ?? 0) < req.minFood) {
      lockReasons.push(`Gerekli: Gıda Stoğu ≥ ${req.minFood}`);
    }
    if (req.minOil !== undefined && (country.resources?.oil ?? 0) < req.minOil) {
      lockReasons.push(`Gerekli: Petrol Stoğu ≥ ${req.minOil}`);
    }
    if (
      req.minResourceStock !== undefined &&
      (country.resources?.iron ?? 0) + (country.resources?.oil ?? 0) < req.minResourceStock
    ) {
      lockReasons.push(`Gerekli: Demir+Petrol ≥ ${req.minResourceStock}`);
    }
    if (req.maxRulingSupport !== undefined && country.politics.rulingSupport > req.maxRulingSupport) {
      lockReasons.push(`Gerekli: İktidar Desteği ≤ %${req.maxRulingSupport}`);
    }
    if (req.minOccupiedProvinces !== undefined) {
      const occCount = Object.values(state.provinces).filter(
        (p) => p.controllerId === countryId && p.ownerId !== countryId
      ).length;
      if (occCount < req.minOccupiedProvinces) {
        lockReasons.push(`Gerekli: En az ${req.minOccupiedProvinces} işgal toprağı`);
      }
    }
    if (req.capitalFallenOrExile && !country.capitalFallen && !country.exileGovernment) {
      lockReasons.push('Gerekli: Başkent düşmüş veya sürgün hükûmeti');
    }
    if (req.minPortsOrTrade !== undefined) {
      const portsOrTrade =
        Object.values(state.provinces).filter(
          (p) => p.controllerId === countryId && (p.buildings.port || 0) > 0
        ).length +
        Object.values(state.relations).filter(
          (r) => r.tradeAgreement && !r.atWar && (r.countryA === countryId || r.countryB === countryId)
        ).length;
      if (portsOrTrade < req.minPortsOrTrade) {
        lockReasons.push('Gerekli: En az 1 liman veya ticaret anlaşması');
      }
    }
  }

  const pp = country.politics?.politicalPower ?? 35;
  const resourceMissing: string[] = [];
  if (pp < scaledPpCost) resourceMissing.push(`${scaledPpCost} Siyasi Güç`);
  if (country.money < scaledMoneyCost) resourceMissing.push(`${formatCompact(scaledMoneyCost)} Hazine`);
  if (country.diplomacyPoints < scaledDpCost) resourceMissing.push(`${scaledDpCost} DP`);

  // Build concise before -> after preview for hover inspection
  const previewChanges: { label: string; before: string; after: string; positive: boolean }[] = [];
  const sc = (val: number) => +(val * effectScale).toFixed(1);
  if (spec.id === 'anti_inflation_package') {
    previewChanges.push({
      label: 'Enflasyon',
      before: `%${country.macro.inflation.toFixed(1)}`,
      after: `%${Math.max(0.5, country.macro.inflation - sc(3.2)).toFixed(1)}`,
      positive: true,
    });
    previewChanges.push({
      label: 'İstikrar',
      before: `%${Math.round(country.politics.stability)}`,
      after: `%${Math.min(100, Math.round(country.politics.stability + sc(4)))}`,
      positive: true,
    });
  } else if (spec.id === 'public_works') {
    previewChanges.push({
      label: 'İşsizlik',
      before: `%${country.macro.unemployment.toFixed(1)}`,
      after: `%${Math.max(1.5, country.macro.unemployment - sc(2.8)).toFixed(1)}`,
      positive: true,
    });
    previewChanges.push({
      label: 'Mutluluk',
      before: `%${Math.round(country.society.happiness)}`,
      after: `%${Math.min(100, Math.round(country.society.happiness + sc(5)))}`,
      positive: true,
    });
  } else if (spec.id === 'austerity_budget') {
    previewChanges.push({
      label: 'Borç',
      before: formatCompact(country.macro.debt),
      after: formatCompact(Math.max(0, country.macro.debt - Math.round(8000 * effectScale))),
      positive: true,
    });
    previewChanges.push({
      label: 'Mutluluk',
      before: `%${Math.round(country.society.happiness)}`,
      after: `%${Math.max(5, Math.round(country.society.happiness - 7))}`,
      positive: false,
    });
  } else if (spec.id === 'emergency_mobilization') {
    previewChanges.push({
      label: 'İnsan Gücü',
      before: formatCompact(country.manpower),
      after: formatCompact(Math.min(country.maxManpower, country.manpower + Math.round(18000 * effectScale))),
      positive: true,
    });
    previewChanges.push({
      label: 'Savaş Yorgunluğu',
      before: `%${Math.round(country.society.warWeariness)}`,
      after: `%${Math.min(100, Math.round(country.society.warWeariness + 8))}`,
      positive: false,
    });
  } else if (spec.id === 'civic_festival') {
    previewChanges.push({
      label: 'Mutluluk',
      before: `%${Math.round(country.society.happiness)}`,
      after: `%${Math.min(100, Math.round(country.society.happiness + sc(8)))}`,
      positive: true,
    });
    previewChanges.push({
      label: 'Savaş Yorgunluğu',
      before: `%${Math.round(country.society.warWeariness)}`,
      after: `%${Math.max(0, Math.round(country.society.warWeariness - sc(6)))}`,
      positive: true,
    });
  } else if (spec.id === 'propaganda_broadcast') {
    previewChanges.push({
      label: 'İktidar Desteği',
      before: `%${Math.round(country.politics.rulingSupport)}`,
      after: `%${Math.min(100, Math.round(country.politics.rulingSupport + sc(9)))}`,
      positive: true,
    });
  } else if (spec.id === 'opposition_crackdown') {
    previewChanges.push({
      label: 'İktidar Desteği',
      before: `%${Math.round(country.politics.rulingSupport)}`,
      after: `%${Math.min(100, Math.round(country.politics.rulingSupport + sc(14)))}`,
      positive: true,
    });
    previewChanges.push({
      label: 'Mutluluk',
      before: `%${Math.round(country.society.happiness)}`,
      after: `%${Math.max(5, Math.round(country.society.happiness - 9))}`,
      positive: false,
    });
  } else if (spec.id === 'war_bonds') {
    previewChanges.push({
      label: 'Hazine',
      before: formatCompact(country.money),
      after: formatCompact(country.money + Math.round(14000 * effectScale)),
      positive: true,
    });
    previewChanges.push({
      label: 'Borç',
      before: formatCompact(country.macro.debt),
      after: formatCompact(country.macro.debt + 8500),
      positive: false,
    });
  } else if (spec.id === 'war_exhaustion_relief' || spec.id === 'peace_demonstration_concession') {
    const wwDelta = spec.id === 'war_exhaustion_relief' ? 12 : 16;
    previewChanges.push({
      label: 'Savaş Yorgunluğu',
      before: `%${Math.round(country.society.warWeariness)}`,
      after: `%${Math.max(0, Math.round(country.society.warWeariness - sc(wwDelta)))}`,
      positive: true,
    });
    previewChanges.push({
      label: 'İstikrar',
      before: `%${Math.round(country.politics.stability)}`,
      after: `%${Math.min(100, Math.round(country.politics.stability + sc(spec.id === 'war_exhaustion_relief' ? 4 : 7)))}`,
      positive: true,
    });
  } else if (spec.id === 'currency_stabilization' || spec.id === 'wartime_price_controls') {
    const infDrop = spec.id === 'currency_stabilization' ? 4.8 : 2.8;
    previewChanges.push({
      label: 'Enflasyon',
      before: `%${country.macro.inflation.toFixed(1)}`,
      after: `%${Math.max(0.5, country.macro.inflation - sc(infDrop)).toFixed(1)}`,
      positive: true,
    });
  } else {
    previewChanges.push({
      label: 'Siyasi Güç',
      before: `${Math.floor(pp)}`,
      after: `${Math.max(0, Math.floor(pp - scaledPpCost))}`,
      positive: false,
    });
  }

  let status: PoliticalDecisionEvaluation['status'] = 'available';
  if (spec.oneTime && uses > 0) status = 'completed_onetime';
  else if (pendingEv) status = 'pending';
  else if (cooldownRemaining > 0) status = 'cooldown';
  else if (lockReasons.length > 0) status = 'locked';
  else if (resourceMissing.length > 0) status = 'insufficient_resources';

  return {
    canExecute: status === 'available',
    status,
    uses,
    scaledPpCost,
    scaledMoneyCost,
    scaledDpCost,
    effectScale,
    cooldownRemaining,
    pendingDaysLeft,
    lockReasons,
    previewChanges,
  };
}

export function relationKey(a: string, b: string): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function getRelation(
  relations: Record<string, DiplomacyRelation>,
  a: string,
  b: string
): DiplomacyRelation {
  const key = relationKey(a, b);
  return (
    relations[key] || {
      countryA: a < b ? a : b,
      countryB: a < b ? b : a,
      opinion: 0,
      atWar: false,
      allied: false,
      nonAggression: false,
    }
  );
}

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

// Day 0 = Scenario start date (1 Eylül 1939 or 1 Ocak 2025)
export function formatGameDate(dayOffset: number, scenarioId: ScenarioId = '1939_alt'): string {
  const scen = SCENARIOS[scenarioId] || SCENARIOS['1939_alt'];
  const base = new Date(
    Date.UTC(scen.startYear ?? 1939, scen.startMonthIndex ?? 8, scen.startDayOfMonth ?? 1)
  );
  base.setUTCDate(base.getUTCDate() + Math.max(0, Math.floor(dayOffset)));
  const d = base.getUTCDate();
  const m = TURKISH_MONTHS[base.getUTCMonth()];
  const y = base.getUTCFullYear();
  return `${d} ${m} ${y}`;
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
}

export function getArmyTotal(units: ArmyComposition): number {
  return (
    units.infantry +
    units.tank +
    units.antitank +
    units.artillery +
    units.motorized +
    units.antiair
  );
}

export interface CountryComputedModifiers {
  infantryAttack: number;
  infantryDefense: number;
  tankAttack: number;
  tankDefense: number;
  artilleryPower: number;
  antitankPower: number;
  antiairPower: number;
  factoryEfficiency: number;
  taxIncome: number;
  researchSpeed: number;
  manpowerFactor: number;
  supplyBonus: number;
  airPower: number;
  navalPower: number;
  navalBuildSpeed: number;
  diplomacyGain: number;
  nukeReady: boolean;
  commandPenalty: number;
  combinedArmsBonus: number;
  commandEfficiency: number;
}

export function getCountryModifiers(country: CountryState): CountryComputedModifiers {
  const ideol = IDEOLOGY_DETAILS[country.ideology];
  const mods: CountryComputedModifiers = {
    infantryAttack: 1 + ideol.attackMod,
    infantryDefense: 1 + ideol.defenseMod,
    tankAttack: 1 + ideol.attackMod,
    tankDefense: 1 + ideol.defenseMod,
    artilleryPower: 1,
    antitankPower: 1,
    antiairPower: 1,
    factoryEfficiency: 1 + ideol.factoryEfficiencyMod,
    taxIncome: 1 + ideol.taxMod,
    researchSpeed: 1 + ideol.researchMod,
    manpowerFactor: 1 + ideol.manpowerMod,
    supplyBonus: 0,
    airPower: 1,
    navalPower: 1,
    navalBuildSpeed: 1,
    diplomacyGain: country.ideology === 'democracy' ? 1.1 : 1.0,
    nukeReady: false,
    commandPenalty: 0,
    combinedArmsBonus: 0,
    commandEfficiency: 1,
  };

  if (country.doctrineModifiers) {
    const dm = country.doctrineModifiers;
    if (dm.attackMult !== undefined) mods.infantryAttack *= dm.attackMult;
    if (dm.defenseMult !== undefined) {
      mods.infantryDefense *= dm.defenseMult;
      mods.tankDefense *= dm.defenseMult;
    }
    if (dm.tankMult !== undefined) mods.tankAttack *= dm.tankMult;
    if (dm.airMult !== undefined) mods.airPower *= dm.airMult;
    if (dm.combinedArmsBonus !== undefined) mods.combinedArmsBonus += dm.combinedArmsBonus;
    if (dm.commandEfficiency !== undefined) mods.commandEfficiency *= dm.commandEfficiency;
    if (dm.supplyMult !== undefined) mods.supplyBonus += dm.supplyMult - 1;
    if (dm.commandPenalty) mods.commandPenalty += dm.commandPenalty;
  }

  for (const techId of country.researchedTechs) {
    const t = TECH_TREE.find((n) => n.id === techId);
    if (!t) continue;
    const b = t.bonuses;
    if (b.infantryAttack) mods.infantryAttack += b.infantryAttack;
    if (b.infantryDefense) mods.infantryDefense += b.infantryDefense;
    if (b.tankAttack) mods.tankAttack += b.tankAttack;
    if (b.tankDefense) mods.tankDefense += b.tankDefense;
    if (b.artilleryPower) mods.artilleryPower += b.artilleryPower;
    if (b.antitankPower) mods.antitankPower += b.antitankPower;
    if (b.antiairPower) mods.antiairPower += b.antiairPower;
    if (b.factoryEfficiency) mods.factoryEfficiency += b.factoryEfficiency;
    if (b.taxIncome) mods.taxIncome += b.taxIncome;
    if (b.researchSpeed) mods.researchSpeed += b.researchSpeed;
    if (b.supplyBonus) mods.supplyBonus += b.supplyBonus;
    if (b.airPower) mods.airPower += b.airPower;
    if (b.navalPower) mods.navalPower += b.navalPower;
    if (b.nukeReady) mods.nukeReady = true;
  }

  for (const focusId of country.completedFocuses) {
    const f = FOCUS_TREE.find((n) => n.id === focusId);
    if (!f) continue;
    const e = f.effects;
    if (e.infantryAttack) mods.infantryAttack += e.infantryAttack;
    if (e.defenseBonus) {
      mods.infantryDefense += e.defenseBonus;
      mods.tankDefense += e.defenseBonus;
    }
    if (e.factoryEfficiency) mods.factoryEfficiency += e.factoryEfficiency;
    if (e.taxBonus) mods.taxIncome += e.taxBonus;
    if (e.researchSpeed) mods.researchSpeed += e.researchSpeed;
    if (e.manpowerFactor) mods.manpowerFactor += e.manpowerFactor;
    if (e.navalBuildSpeed) mods.navalBuildSpeed += e.navalBuildSpeed;
    if (e.diplomacyGain) mods.diplomacyGain += e.diplomacyGain;
  }

  if (country.formedNationId) {
    const formed = FORMABLE_NATIONS.find((f) => f.id === country.formedNationId);
    if (formed) {
      const m = formed.modifiers;
      if (m.infantryAttack) mods.infantryAttack += m.infantryAttack;
      if (m.tankAttack) mods.tankAttack += m.tankAttack;
      if (m.defenseBonus) {
        mods.infantryDefense += m.defenseBonus;
        mods.tankDefense += m.defenseBonus;
      }
      if (m.factoryEfficiency) mods.factoryEfficiency += m.factoryEfficiency;
      if (m.taxBonus) mods.taxIncome += m.taxBonus;
      if (m.researchSpeed) mods.researchSpeed += m.researchSpeed;
      if (m.manpowerFactor) mods.manpowerFactor += m.manpowerFactor;
      if (m.diplomacyGain) mods.diplomacyGain += m.diplomacyGain;
    }
  }

  for (const buff of country.formableBuffs || []) {
    if (buff === 'pact_mobilization') {
      mods.manpowerFactor += 0.08;
      mods.infantryDefense += 0.04;
    } else if (buff === 'winter_doctrine') {
      mods.infantryDefense += 0.06;
      mods.supplyBonus += 0.08;
    } else if (buff === 'energy_resilience') {
      mods.factoryEfficiency += 0.07;
      mods.taxIncome += 0.05;
    } else if (buff === 'supply_chain_sovereignty') {
      mods.factoryEfficiency += 0.08;
      mods.researchSpeed += 0.06;
    } else if (buff === 'ottoman_centralized') {
      mods.taxIncome += 0.1;
      mods.factoryEfficiency += 0.08;
    } else if (buff === 'ottoman_tolerance') {
      mods.diplomacyGain += 0.12;
      mods.manpowerFactor += 0.06;
    } else if (buff === 'ottoman_nizam') {
      mods.infantryAttack += 0.08;
      mods.manpowerFactor += 0.1;
    } else if (buff === 'turan_silkroad') {
      mods.taxIncome += 0.12;
      mods.researchSpeed += 0.08;
    } else if (buff === 'turan_legions') {
      mods.infantryAttack += 0.08;
      mods.tankAttack += 0.08;
    } else if (buff === 'german_staff') {
      mods.tankAttack += 0.1;
      mods.infantryAttack += 0.06;
    } else if (buff === 'german_mitteleuropa') {
      mods.factoryEfficiency += 0.12;
      mods.taxIncome += 0.08;
    } else if (buff === 'roman_imperium') {
      mods.infantryAttack += 0.08;
      mods.infantryDefense += 0.08;
      mods.tankDefense += 0.08;
    } else if (buff === 'roman_pax') {
      mods.taxIncome += 0.12;
      mods.diplomacyGain += 0.12;
    } else if (buff === 'euro_hegemony') {
      mods.factoryEfficiency += 0.1;
      mods.researchSpeed += 0.1;
    } else if (buff === 'euro_grande_armee') {
      mods.infantryAttack += 0.08;
      mods.artilleryPower += 0.08;
    } else if (buff === 'alt_free_trade') {
      mods.taxIncome += 0.08;
      mods.diplomacyGain += 0.08;
    }
  }

  const policies = country.policies;
  const macro = country.macro;
  const society = country.society;
  const politics = country.politics;
  const crises = country.activeCrises || [];

  if (policies) {
    mods.taxIncome *= TAX_RATE_MOD[policies.taxRate] || 1;
    const eduCfg = EDUCATION_INVEST_CONFIG[policies.educationInvestment];
    if (eduCfg) mods.researchSpeed += eduCfg.researchBonus;
    const infraCfg = INFRA_INVEST_CONFIG[policies.infraInvestment];
    if (infraCfg) mods.factoryEfficiency += infraCfg.factoryBonus;
    const lawCfg = CONSCRIPTION_LAW_CONFIG[policies.conscriptionLaw];
    if (lawCfg) {
      mods.manpowerFactor *= lawCfg.manpowerFactor;
      mods.factoryEfficiency -= lawCfg.workforcePenalty * 0.45;
    }
  }

  if (society) {
    mods.researchSpeed += (society.education - 50) * 0.002;
    mods.factoryEfficiency += (society.education - 50) * 0.0015;
    mods.factoryEfficiency += (society.happiness - 60) * 0.0015;
    if (society.warWeariness >= 30) {
      mods.factoryEfficiency -= (society.warWeariness - 25) * 0.0045;
      mods.manpowerFactor *= Math.max(0.55, 1 - (society.warWeariness - 30) * 0.0055);
    }
    if (society.warWeariness >= 55) {
      mods.infantryAttack -= Math.min(0.16, (society.warWeariness - 50) * 0.003);
      mods.infantryDefense -= Math.min(0.14, (society.warWeariness - 50) * 0.0025);
    }
  }

  if (politics) {
    const stabMod = 0.86 + (politics.stability / 100) * 0.24;
    mods.taxIncome *= stabMod;
    mods.diplomacyGain += (politics.stability - 55) * 0.004;
  }

  if (macro) {
    if (macro.inflation > 10) {
      mods.taxIncome *= Math.max(0.74, 1 - (macro.inflation - 10) * 0.008);
    }
    if (macro.bankrupt) {
      mods.factoryEfficiency *= 0.72;
      mods.researchSpeed *= 0.75;
    }
  }

  if (crises.includes('production_slump')) mods.factoryEfficiency -= 0.14;
  if (crises.includes('resource_shortage')) mods.factoryEfficiency -= 0.12;
  if (crises.includes('unemployment_crisis')) mods.taxIncome *= 0.9;
  if (crises.includes('debt_crisis')) mods.diplomacyGain *= 0.85;

  if (country.capitalFallen || country.exileGovernment) {
    mods.factoryEfficiency *= country.exileGovernment ? 0.68 : 0.76;
    mods.taxIncome *= country.exileGovernment ? 0.65 : 0.78;
    mods.commandPenalty = country.exileGovernment ? 0.15 : 0.1;
  }

  mods.factoryEfficiency = Math.max(0.3, mods.factoryEfficiency);
  mods.researchSpeed = Math.max(0.45, mods.researchSpeed);
  mods.taxIncome = Math.max(0.35, mods.taxIncome);
  mods.diplomacyGain = Math.max(0.4, mods.diplomacyGain);
  mods.commandPenalty = Math.max(0, Math.min(0.45, mods.commandPenalty));
  mods.commandEfficiency = Math.max(0.6, Math.min(1.4, mods.commandEfficiency));

  return mods;
}

export function getDiplomaticCapacityStats(
  state: GameState,
  countryId: string
): { used: number; max: number } {
  const country = state.countries[countryId];
  if (!country) return { used: 0, max: 4 };

  let used = 0;
  for (const rel of Object.values(state.relations)) {
    if (rel.countryA !== countryId && rel.countryB !== countryId) continue;
    const otherId = rel.countryA === countryId ? rel.countryB : rel.countryA;
    if (state.countries[otherId]?.eliminated) continue;

    if (rel.allied) {
      used += 2;
    } else if (rel.defensivePact) {
      used += 1.5;
    } else if (rel.nonAggression) {
      used += 0.5;
    }
    if (rel.tradeAgreement) used += 1;
    if (rel.militaryAccessAB || rel.militaryAccessBA) used += 0.5;
    if (
      (rel.countryA === countryId && rel.guaranteedByA) ||
      (rel.countryB === countryId && rel.guaranteedByB)
    ) {
      used += 1;
    }
  }

  for (const c of Object.values(state.countries)) {
    if (!c.eliminated && c.vassalOfId === countryId) used += 1;
  }

  const max = Math.max(
    4,
    Math.min(
      18,
      4 +
        Math.floor((country.totalFactories || 1) / 8) +
        (country.ideology === 'democracy' ? 2 : 0) +
        Math.floor((country.politics?.stability ?? 65) / 35) +
        (country.completedFocuses.length >= 2 ? 1 : 0)
    )
  );

  return { used: +used.toFixed(1), max };
}

export function getDiplomacyActionCost(action: DiplomacyActionType): number {
  switch (action) {
    case 'declare_war':
      return 20;
    case 'propose_peace':
      return 15;
    case 'form_alliance':
      return 15;
    case 'defensive_pact':
      return 12;
    case 'guarantee':
      return 10;
    case 'non_aggression':
      return 10;
    case 'military_access':
      return 8;
    case 'trade_agreement':
      return 8;
    case 'improve_relations':
      return 8;
    case 'justify_war':
      return 14;
    case 'ultimatum':
      return 24;
    case 'break_alliance':
    case 'revoke_guarantee':
      return 4;
    case 'embargo':
      return 8;
    case 'lift_embargo':
      return 2;
    case 'call_allies':
      return 15;
    default:
      return 0;
  }
}

export function getCountryAverageMorale(state: GameState, countryId: string): number {
  let totalStr = 0;
  let weightedMorale = 0;
  for (const a of Object.values(state.armies)) {
    if (a.countryId !== countryId) continue;
    const str = getArmyTotal(a.units);
    if (str <= 0) continue;
    totalStr += str;
    weightedMorale += str * a.morale;
  }
  if (totalStr <= 0) {
    return state.countries[countryId]?.politics?.stability ?? 65;
  }
  return +(weightedMorale / totalStr).toFixed(1);
}

export function getExpansionThreatScore(state: GameState, countryId: string): number {
  const c = state.countries[countryId];
  if (!c || c.eliminated) return 0;
  let atWarCount = 0;
  for (const r of Object.values(state.relations)) {
    if (r.atWar && (r.countryA === countryId || r.countryB === countryId)) atWarCount += 1;
  }
  const provCount = Object.values(state.provinces).filter((p) => p.controllerId === countryId).length;
  const capturedScore = (c.provincesCaptured || 0) * 6;
  const warScore = atWarCount * 10;
  const scaleBonus = provCount >= 18 ? 10 : provCount >= 12 ? 5 : 0;
  const nukeBonus = (c.nukes || 0) > 0 ? 10 : 0;
  return capturedScore + warScore + scaleBonus + nukeBonus;
}

export function evaluateDiplomaticProposal(
  state: GameState,
  actorId: string,
  targetId: string,
  action: DiplomacyActionType
): { accept: boolean; score: number; reasons: { label: string; delta: number }[] } {
  const actor = state.countries[actorId];
  const target = state.countries[targetId];
  if (!actor || !target || target.eliminated || actorId === targetId) {
    return { accept: false, score: -100, reasons: [{ label: 'Geçersiz ülke', delta: -100 }] };
  }
  const rel = getRelation(state.relations, actorId, targetId);
  const reasons: { label: string; delta: number }[] = [];

  if (rel.atWar) {
    return { accept: false, score: -100, reasons: [{ label: 'Savaş halindeyiz', delta: -100 }] };
  }

  const actorStr = Object.values(state.armies)
    .filter((a) => a.countryId === actorId)
    .reduce((s, a) => s + getArmyTotal(a.units), 0);
  const targetStr = Object.values(state.armies)
    .filter((a) => a.countryId === targetId)
    .reduce((s, a) => s + getArmyTotal(a.units), 0);

  let score = 0;

  // Base opinion contribution
  const opinionContrib = Math.round(rel.opinion * 0.45);
  score += opinionContrib;
  reasons.push({ label: 'İkili İlişkiler', delta: opinionContrib });

  // Ideology match/clash
  const ideolDelta =
    actor.ideology === target.ideology
      ? 22
      : (actor.ideology === 'communism' && target.ideology === 'fascism') ||
          (actor.ideology === 'fascism' && target.ideology === 'communism')
        ? -25
        : -6;
  score += ideolDelta;
  reasons.push({ label: 'İdeoloji Uyumu', delta: ideolDelta });

  // Relative military strength
  const ratio = actorStr / Math.max(1, targetStr);
  if (action === 'ultimatum') {
    const powerDelta = ratio >= 3.2 ? 48 : ratio >= 2.2 ? 25 : ratio >= 1.5 ? 5 : -45;
    score += powerDelta;
    reasons.push({ label: 'Askerî Caydırıcılık', delta: powerDelta });
  } else {
    const powerDelta = ratio >= 1.4 ? 14 : ratio >= 0.8 ? 6 : -8;
    score += powerDelta;
    reasons.push({ label: 'Askerî Güç Dengesi', delta: powerDelta });
  }

  // Mutual enemies or shared aggressive-expansion threat (coalition pressure)
  let mutualEnemy = false;
  let sharedThreat = false;
  for (const r of Object.values(state.relations)) {
    if (!r.atWar) continue;
    const enemyOfActor = r.countryA === actorId ? r.countryB : r.countryB === actorId ? r.countryA : null;
    if (enemyOfActor && getRelation(state.relations, targetId, enemyOfActor).atWar) {
      mutualEnemy = true;
      break;
    }
  }
  if (!mutualEnemy && (action === 'defensive_pact' || action === 'form_alliance')) {
    for (const [thirdId, thirdC] of Object.entries(state.countries)) {
      if (thirdId === actorId || thirdId === targetId || thirdC.eliminated) continue;
      if (getExpansionThreatScore(state, thirdId) < 24) continue;
      const rActor = getRelation(state.relations, actorId, thirdId);
      const rTarget = getRelation(state.relations, targetId, thirdId);
      if (!rActor.allied && !rTarget.allied && (rActor.opinion < 15 || rActor.atWar) && (rTarget.opinion < 15 || rTarget.atWar)) {
        sharedThreat = true;
        break;
      }
    }
  }
  if (mutualEnemy) {
    score += 24;
    reasons.push({ label: 'Ortak Düşman', delta: 24 });
  } else if (sharedThreat) {
    score += 18;
    reasons.push({ label: 'Ortak Tehdit ve Koalisyon Dengesi', delta: 18 });
  }

  // Target diplomatic capacity pressure
  const cap = getDiplomaticCapacityStats(state, targetId);
  if (cap.used >= cap.max && ['form_alliance', 'defensive_pact', 'trade_agreement', 'military_access'].includes(action)) {
    score -= 22;
    reasons.push({ label: 'Hedef Diplomatik Kapasite Dolu', delta: -22 });
  }

  if (action === 'trade_agreement') {
    score += 18;
    reasons.push({ label: 'Karşılıklı Ticaret Çıkarı', delta: 18 });
    if ((target.macro?.debt || 0) > 5000 || (target.activeCrises || []).length > 0) {
      score += 12;
      reasons.push({ label: 'Ekonomik İhtiyaç', delta: 12 });
    }
  } else if (action === 'non_aggression') {
    score += 14;
    reasons.push({ label: 'Sınır İstikrarı İsteği', delta: 14 });
  } else if (action === 'defensive_pact') {
    score += 6;
    reasons.push({ label: 'Savunma İşbirliği', delta: 6 });
  } else if (action === 'military_access') {
    if (rel.allied || rel.defensivePact) {
      score += 25;
      reasons.push({ label: 'Müttefik Geçiş Hakkı', delta: 25 });
    } else {
      score -= 8;
      reasons.push({ label: 'Askerî Geçiş Çekincesi', delta: -8 });
    }
  } else if (action === 'form_alliance') {
    score -= 4;
    reasons.push({ label: 'Resmî İttifak Yükümlülüğü', delta: -4 });
  } else if (action === 'ultimatum') {
    const wwBonus = Math.round((target.society?.warWeariness || 0) * 0.25);
    if (wwBonus > 0) {
      score += wwBonus;
      reasons.push({ label: 'Hedef Savaş Yorgunluğu', delta: wwBonus });
    }
    const isMajorThreat = COUNTRIES[targetId]?.isMajor ? -28 : 0;
    if (isMajorThreat < 0) {
      score += isMajorThreat;
      reasons.push({ label: 'Büyük Güç Direnci', delta: isMajorThreat });
    }
  }

  const threshold = action === 'ultimatum' ? 32 : action === 'form_alliance' ? 12 : 6;
  return {
    accept: score >= threshold,
    score: Math.round(score),
    reasons,
  };
}

export function canEnterProvince(
  state: GameState,
  movingCountryId: string,
  targetProvinceId: string
): boolean {
  const prov = state.provinces[targetProvinceId];
  if (!prov) return false;
  if (prov.controllerId === movingCountryId) return true;
  if (state.countries[prov.controllerId]?.vassalOfId === movingCountryId) return true;
  if (state.countries[movingCountryId]?.vassalOfId === prov.controllerId) return true;
  const rel = getRelation(state.relations, movingCountryId, prov.controllerId);
  const isMovingA = rel.countryA === movingCountryId;
  const hasMilitaryAccess = isMovingA
    ? Boolean(rel.militaryAccessAB || (rel.baseRightsAUntilDay !== undefined && rel.baseRightsAUntilDay >= state.day))
    : Boolean(rel.militaryAccessBA || (rel.baseRightsBUntilDay !== undefined && rel.baseRightsBUntilDay >= state.day));
  return rel.allied || rel.atWar || hasMilitaryAccess;
}

export interface ProvinceResistanceSummary {
  isOccupied: boolean;
  ownerId: string;
  controllerId: string;
  resistance: number;
  garrisonStrength: number;
  recommendedGarrison: number;
  dailyDelta: number;
  productionFactor: number;
  factors: { label: string; delta: number }[];
}

export function getProvinceResistanceSummary(
  state: GameState,
  mapData: MapDataStatic | undefined,
  provinceId: string
): ProvinceResistanceSummary {
  const prov = state.provinces[provinceId];
  if (!prov) {
    return {
      isOccupied: false,
      ownerId: '',
      controllerId: '',
      resistance: 0,
      garrisonStrength: 0,
      recommendedGarrison: 0,
      dailyDelta: 0,
      productionFactor: 1,
      factors: [],
    };
  }
  const isOccupied = prov.controllerId !== prov.ownerId;
  const garrisonStrength = Object.values(state.armies)
    .filter(
      (a) =>
        a.provinceId === provinceId &&
        !a.inBattleId &&
        (a.countryId === prov.controllerId ||
          getRelation(state.relations, a.countryId, prov.controllerId).allied)
    )
    .reduce((s, a) => s + getArmyTotal(a.units), 0);

  if (!isOccupied) {
    return {
      isOccupied: false,
      ownerId: prov.ownerId,
      controllerId: prov.controllerId,
      resistance: 0,
      garrisonStrength,
      recommendedGarrison: 0,
      dailyDelta: 0,
      productionFactor: 1,
      factors: [],
    };
  }

  const ownerCountry = state.countries[prov.ownerId];
  const ctrlCountry = state.countries[prov.controllerId];
  const ownerStatic = COUNTRIES[prov.ownerId];
  const ctrlStatic = COUNTRIES[prov.controllerId];
  void mapData;

  const factors: { label: string; delta: number }[] = [];
  const baseGrowth = 1.35;
  factors.push({ label: 'Temel Direniş Eğilimi', delta: baseGrowth });

  const popPressure = +Math.min(2.6, prov.population / 950_000).toFixed(2);
  factors.push({ label: 'Nüfus Yoğunluğu', delta: popPressure });

  const ideolMismatch =
    ownerCountry && ctrlCountry && ownerCountry.ideology !== ctrlCountry.ideology ? 1.25 : 0.35;
  factors.push({
    label: ideolMismatch > 0.5 ? 'İdeoloji Çatışması' : 'İdeoloji Benzerliği',
    delta: ideolMismatch,
  });

  const cultureMismatch =
    ownerStatic && ctrlStatic && ownerStatic.region !== ctrlStatic.region ? 1.15 : 0.25;
  factors.push({
    label: cultureMismatch > 0.5 ? 'Kültür / Bölge Farkı' : 'Bölgesel Yakınlık',
    delta: cultureMismatch,
  });

  const occDays = Math.max(0, state.day - (prov.occupiedSinceDay ?? state.day));
  const durationDelta = +Math.min(1.8, occDays * 0.035).toFixed(2);
  if (durationDelta > 0) {
    factors.push({ label: `İşgal Süresi (${occDays} gün)`, delta: durationDelta });
  }

  const lowStabPenalty = (ctrlCountry?.politics?.stability ?? 70) < 48 ? 0.75 : 0;
  if (lowStabPenalty > 0) {
    factors.push({ label: 'İşgalci İstikrarsızlığı', delta: lowStabPenalty });
  }

  const garrisonSupp = +(garrisonStrength * 0.95).toFixed(2);
  if (garrisonSupp > 0) {
    factors.push({ label: `Garnizon Bastırması (${garrisonStrength}K)`, delta: -garrisonSupp });
  }

  const baseSupp = +((prov.buildings.military_base || 0) * 0.85).toFixed(2);
  if (baseSupp > 0) {
    factors.push({ label: `Askerî Üs Kontrolü (Sv.${prov.buildings.military_base})`, delta: -baseSupp });
  }

  const occPolicy = prov.occupationPolicy || 'standard';
  const policyResDelta = occPolicy === 'exploit' ? 1.45 : occPolicy === 'lenient' ? -0.75 : 0;
  if (policyResDelta !== 0) {
    factors.push({
      label: occPolicy === 'exploit' ? 'Kaynak Sömürüsü (+%65 Hammadde)' : 'Yumuşak İdare (-%20 Çıktı)',
      delta: policyResDelta,
    });
  }

  const ctrlBuffs = ctrlCountry?.formableBuffs || [];
  const hasToleranceBuff =
    ctrlBuffs.includes('ottoman_tolerance') ||
    ctrlBuffs.includes('german_mitteleuropa') ||
    ctrlBuffs.includes('roman_pax');
  const buffResSupp = hasToleranceBuff ? 0.65 : 0;
  if (buffResSupp > 0) {
    factors.push({
      label: 'İmparatorluk İdari Hoşgörüsü',
      delta: -buffResSupp,
    });
  }

  const positiveSum = baseGrowth + popPressure + ideolMismatch + cultureMismatch + durationDelta + lowStabPenalty + (policyResDelta > 0 ? policyResDelta : 0);
  const negativeSum = garrisonSupp + baseSupp + buffResSupp + (policyResDelta < 0 ? Math.abs(policyResDelta) : 0);
  const dailyDelta = +(positiveSum - negativeSum).toFixed(2);
  const recommendedGarrison = Math.max(2, Math.ceil((positiveSum - baseSupp - buffResSupp) / 0.95));
  const resistance = Math.max(0, Math.min(100, prov.resistance ?? 0));
  const policyYieldMult = occPolicy === 'exploit' ? 1.2 : occPolicy === 'lenient' ? 0.8 : 1.0;
  const productionFactor = +(0.65 * policyYieldMult * Math.max(0.15, 1 - resistance * 0.0085)).toFixed(2);

  return {
    isOccupied: true,
    ownerId: prov.ownerId,
    controllerId: prov.controllerId,
    resistance,
    garrisonStrength,
    recommendedGarrison,
    dailyDelta,
    productionFactor,
    factors,
  };
}

export interface WarScoreBreakdown {
  scoreForA: number;
  scoreForB: number;
  sideAPoints: number;
  sideBPoints: number;
  occupationScoreA: number;
  capitalScoreA: number;
  battleScoreA: number;
  casualtyScoreA: number;
  durationScoreA: number;
  occupiedByACount: number;
  occupiedByBCount: number;
  battlesWonA: number;
  battlesWonB: number;
  surrenderProgressA: number;
  surrenderProgressB: number;
}

export function getProvinceWarscoreCost(
  state: GameState,
  provinceId: string,
  occupiedByDemanderOrAlly: boolean,
  mapData?: MapDataStatic
): number {
  const p = state.provinces[provinceId];
  const mp = mapData?.provinces.find((x) => x.id === provinceId);
  const ownerDisp = p ? getCountryDisplay(state, p.ownerId) : null;
  const isCap = Boolean((mp?.isCapital && ownerDisp?.capitalProvinceId === provinceId) || ownerDisp?.capitalProvinceId === provinceId);
  const base = 10 + (p?.buildings.factory || 0) * 2 + Math.floor((p?.population || 0) / 900_000) + (isCap ? 14 : 0);
  return occupiedByDemanderOrAlly ? Math.max(5, Math.round(base * 0.52)) : Math.max(8, base);
}

export function getWarAllies(
  state: GameState,
  countryAId: string,
  countryBId: string
): { sideAAllies: string[]; sideBAllies: string[] } {
  const sideAAllies: string[] = [];
  const sideBAllies: string[] = [];
  for (const c of Object.values(state.countries)) {
    if (c.eliminated || c.id === countryAId || c.id === countryBId) continue;
    const relA = getRelation(state.relations, c.id, countryAId);
    const relB = getRelation(state.relations, c.id, countryBId);
    if ((relA.allied || c.vassalOfId === countryAId) && relB.atWar) {
      sideAAllies.push(c.id);
    } else if ((relB.allied || c.vassalOfId === countryBId) && relA.atWar) {
      sideBAllies.push(c.id);
    }
  }
  return { sideAAllies, sideBAllies };
}

export function calculateWarScoreBreakdown(
  state: GameState,
  mapData: MapDataStatic | undefined,
  sideAId: string,
  sideBId: string
): WarScoreBreakdown {
  const rel = getRelation(state.relations, sideAId, sideBId);
  const isSideAFirst = rel.countryA === sideAId;
  const battlesWonA = isSideAFirst ? (rel.battlesWonA || 0) : (rel.battlesWonB || 0);
  const battlesWonB = isSideAFirst ? (rel.battlesWonB || 0) : (rel.battlesWonA || 0);
  const casInflictedByA = isSideAFirst ? (rel.casualtiesB || 0) : (rel.casualtiesA || 0);
  const casInflictedByB = isSideAFirst ? (rel.casualtiesA || 0) : (rel.casualtiesB || 0);

  const { sideAAllies, sideBAllies } = getWarAllies(state, sideAId, sideBId);
  const aCoalition = new Set([sideAId, ...sideAAllies]);
  const bCoalition = new Set([sideBId, ...sideBAllies]);

  let bTotalVal = 0;
  let bOccByAVal = 0;
  let aTotalVal = 0;
  let aOccByBVal = 0;
  let occupiedByACount = 0;
  let occupiedByBCount = 0;
  let aOwnedTotal = 0;
  let aOwnedLost = 0;
  let bOwnedTotal = 0;
  let bOwnedLost = 0;

  const bCapId = getCountryDisplay(state, sideBId).capitalProvinceId;
  const aCapId = getCountryDisplay(state, sideAId).capitalProvinceId;
  let aHoldsBCap = false;
  let bHoldsACap = false;

  for (const p of Object.values(state.provinces)) {
    const val = 8 + p.buildings.factory * 2 + (p.id === bCapId || p.id === aCapId ? 15 : 0);
    if (p.ownerId === sideBId) {
      bTotalVal += val;
      bOwnedTotal += 1;
      if (aCoalition.has(p.controllerId)) {
        bOccByAVal += val;
        occupiedByACount += 1;
        bOwnedLost += 1;
        if (p.id === bCapId) aHoldsBCap = true;
      } else if (p.controllerId !== sideBId) {
        bOwnedLost += 1;
      }
    } else if (p.ownerId === sideAId) {
      aTotalVal += val;
      aOwnedTotal += 1;
      if (bCoalition.has(p.controllerId)) {
        aOccByBVal += val;
        occupiedByBCount += 1;
        aOwnedLost += 1;
        if (p.id === aCapId) bHoldsACap = true;
      } else if (p.controllerId !== sideAId) {
        aOwnedLost += 1;
      }
    }
  }

  const aOccPct = bTotalVal > 0 ? bOccByAVal / bTotalVal : 0;
  const bOccPct = aTotalVal > 0 ? aOccByBVal / aTotalVal : 0;
  const occupationScoreA = Math.round((aOccPct - bOccPct) * 58);

  const capitalScoreA = (aHoldsBCap ? 22 : 0) - (bHoldsACap ? 22 : 0);
  const battleScoreA = Math.max(-20, Math.min(20, (battlesWonA - battlesWonB) * 4));
  const casTotal = Math.max(1, casInflictedByA + casInflictedByB);
  const casualtyScoreA =
    casInflictedByA + casInflictedByB > 0
      ? Math.round(((casInflictedByA - casInflictedByB) / casTotal) * 14)
      : 0;

  const countryA = state.countries[sideAId];
  const countryB = state.countries[sideBId];
  const warDays = Math.max(0, state.day - (rel.warStartDay ?? state.day));
  const durationFactor = Math.min(6, Math.floor(warDays / 12));
  const wwDelta = Math.round(((countryB?.society?.warWeariness || 0) - (countryA?.society?.warWeariness || 0)) * 0.12);
  const durationScoreA = Math.max(-12, Math.min(12, wwDelta + (aOccPct > bOccPct ? durationFactor : bOccPct > aOccPct ? -durationFactor : 0)));

  // Small fallback pressure from army strength ratio if no provinces changed hands yet
  const armyA = Object.values(state.armies)
    .filter((a) => a.countryId === sideAId)
    .reduce((s, a) => s + getArmyTotal(a.units), 0);
  const armyB = Object.values(state.armies)
    .filter((a) => a.countryId === sideBId)
    .reduce((s, a) => s + getArmyTotal(a.units), 0);
  const armyEdge = Math.round((armyA / Math.max(1, armyA + armyB) - 0.5) * 20);

  const rawScore = occupationScoreA + capitalScoreA + battleScoreA + casualtyScoreA + durationScoreA + armyEdge;
  const scoreForA = Math.max(-100, Math.min(100, rawScore));

  // Surrender progress (0..100): high when territory lost, capital fallen, stability & morale low
  const calcSurrender = (c: CountryState | undefined, lost: number, total: number, heldCap: boolean) => {
    if (!c) return 0;
    const lossPct = total > 0 ? (lost / total) * 75 : 75;
    const capBonus = c.capitalFallen || heldCap ? 22 : 0;
    const stabDrag = Math.max(0, (55 - (c.politics?.stability ?? 65)) * 0.35);
    const wwBoost = Math.max(0, ((c.society?.warWeariness ?? 0) - 35) * 0.25);
    return Math.max(0, Math.min(100, Math.round(lossPct + capBonus + stabDrag + wwBoost)));
  };

  void mapData;
  return {
    scoreForA,
    scoreForB: -scoreForA,
    sideAPoints: Math.max(0, scoreForA),
    sideBPoints: Math.max(0, -scoreForA),
    occupationScoreA,
    capitalScoreA,
    battleScoreA,
    casualtyScoreA,
    durationScoreA,
    occupiedByACount,
    occupiedByBCount,
    battlesWonA,
    battlesWonB,
    surrenderProgressA: calcSurrender(countryA, aOwnedLost, aOwnedTotal, bHoldsACap),
    surrenderProgressB: calcSurrender(countryB, bOwnedLost, bOwnedTotal, aHoldsBCap),
  };
}

export function calculatePeaceEvaluation(
  state: GameState,
  fromCountryId: string,
  toCountryId: string,
  terms: PeaceTreatyTerms,
  mapData?: MapDataStatic
): {
  warScore: number;
  treatyCost: number;
  willAiAccept: boolean;
  decision: 'accept' | 'counter_offer' | 'reject';
  counterTerms?: PeaceTreatyTerms;
  summaryText: string;
  breakdown: WarScoreBreakdown;
} {
  const breakdown = calculateWarScoreBreakdown(state, mapData, fromCountryId, toCountryId);
  const warScore = breakdown.scoreForA;
  const treatyType = terms.treatyType || 'negotiated';
  const toCountry = state.countries[toCountryId];
  const { sideAAllies } = getWarAllies(state, fromCountryId, toCountryId);
  const aCoalition = new Set([fromCountryId, ...sideAAllies]);

  let treatyCost = 0;
  if (treatyType === 'white_peace') {
    treatyCost = 0;
  } else if (treatyType === 'ceasefire') {
    treatyCost = 2;
  } else {
    treatyCost = 2;
    for (const pid of terms.demandProvinceIds || []) {
      const p = state.provinces[pid];
      const occupiedByUs = Boolean(p && aCoalition.has(p.controllerId));
      treatyCost += getProvinceWarscoreCost(state, pid, occupiedByUs, mapData);
    }
    for (const _pid of terms.cedeProvinceIds || []) {
      treatyCost -= 14;
    }
    if (terms.vassalizeTarget) treatyCost += 38;
    if (terms.becomeVassal) treatyCost -= 55;
    if (terms.demilitarizeTarget) treatyCost += 18;
    if (terms.changeRegime) treatyCost += 22;
    if (terms.baseRights) treatyCost += 12;
    if (terms.tradeTerms) treatyCost += 12;
    if ((terms.reparationsPct || 0) > 0) {
      treatyCost += Math.round((terms.reparationsPct || 0) * 0.65);
    }
    treatyCost += Math.round((terms.demandMoney || 0) / 3500);
    treatyCost += Math.round((terms.demandManpower || 0) / 1200);
  }

  // Target morale/stability/surrender pressure gives negotiation leverage
  const fromCountry = state.countries[fromCountryId];
  const targetWw = toCountry?.society?.warWeariness || 0;
  const fromWw = fromCountry?.society?.warWeariness || 0;
  const targetStab = toCountry?.politics?.stability ?? 65;
  const targetAvgMorale = getCountryAverageMorale(state, toCountryId);
  const fromAvgMorale = getCountryAverageMorale(state, fromCountryId);
  const moralePressure =
    targetAvgMorale < 65
      ? Math.round((65 - targetAvgMorale) * 0.28)
      : targetAvgMorale >= 82
        ? -4
        : 0;
  const pressureBonus =
    Math.round(targetWw * 0.16) +
    Math.max(0, Math.round((50 - targetStab) * 0.2)) +
    moralePressure +
    (toCountry?.capitalFallen ? 12 : 0) +
    (breakdown.surrenderProgressB >= 80 ? 15 : 0);

  const effectiveScore = warScore + pressureBonus;
  const deficit = treatyCost - effectiveScore;

  let decision: 'accept' | 'counter_offer' | 'reject' = 'reject';
  if (
    treatyType === 'white_peace' &&
    (warScore >= -12 || targetWw >= 28 || targetAvgMorale < 56 || fromWw >= 45 || fromAvgMorale < 50)
  ) {
    decision = 'accept';
  } else if (treatyType === 'ceasefire' && (warScore >= -15 || targetAvgMorale < 58 || targetWw >= 25)) {
    decision = 'accept';
  } else if (treatyType === 'surrender' && (terms.cedeProvinceIds.length > 0 || terms.becomeVassal || warScore <= 0)) {
    decision = 'accept';
  } else if (deficit <= 4) {
    decision = 'accept';
  } else if (deficit <= 34 && treatyType === 'negotiated' && warScore >= -10) {
    decision = 'counter_offer';
  }

  let counterTerms: PeaceTreatyTerms | undefined;
  if (decision === 'counter_offer') {
    const budget = Math.max(0, effectiveScore + 2);
    const trimmedProvs: string[] = [];
    let running = 2;
    const sortedDemands = [...(terms.demandProvinceIds || [])].sort((a, b) => {
      const occA = aCoalition.has(state.provinces[a]?.controllerId || '') ? 0 : 1;
      const occB = aCoalition.has(state.provinces[b]?.controllerId || '') ? 0 : 1;
      return occA - occB;
    });
    for (const pid of sortedDemands) {
      const c = getProvinceWarscoreCost(state, pid, aCoalition.has(state.provinces[pid]?.controllerId || ''), mapData);
      if (running + c <= budget) {
        trimmedProvs.push(pid);
        running += c;
      }
    }
    const allowVassal = Boolean(terms.vassalizeTarget && running + 38 <= budget);
    if (allowVassal) running += 38;
    const allowRep = terms.reparationsPct && running + 7 <= budget ? 10 : 0;
    if (allowRep) running += 7;
    const allowBase = Boolean(terms.baseRights && running + 12 <= budget);
    if (allowBase) running += 12;
    const allowTrade = Boolean(terms.tradeTerms && running + 12 <= budget);
    if (allowTrade) running += 12;

    counterTerms = {
      treatyType: trimmedProvs.length === 0 && !allowVassal && !allowBase && !allowTrade ? 'white_peace' : 'negotiated',
      demandProvinceIds: trimmedProvs,
      cedeProvinceIds: terms.cedeProvinceIds || [],
      vassalizeTarget: allowVassal,
      becomeVassal: false,
      demandMoney: running + 2 <= budget ? Math.min(terms.demandMoney || 0, 6000) : 0,
      demandManpower: 0,
      reparationsPct: allowRep,
      demilitarizeTarget: false,
      changeRegime: false,
      baseRights: allowBase,
      tradeTerms: allowTrade,
      truceDays: terms.truceDays || 35,
      includeAllies: terms.includeAllies,
    };
  }

  const willAiAccept = decision === 'accept';
  const summaryText =
    decision === 'accept'
      ? 'Şartlar savaş dengesine uygun — Karşı taraf antlaşmayı imzalamaya hazır.'
      : decision === 'counter_offer'
        ? `Talepler biraz ağır (Maliyet ${treatyCost} / Güç ${effectiveScore}) — Karşı taraf revize edilmiş karşı teklif sunmaya hazır.`
        : `Talepler çok ağır (Gereken Skor: ${treatyCost}, Etkili Skor: ${effectiveScore}). Savaş skoru artırın veya talepleri azaltın.`;

  return { warScore, treatyCost, willAiAccept, decision, counterTerms, summaryText, breakdown };
}

export function getEffectiveBuildingLevel(prov: ProvinceState, buildingType: BuildingType): number {
  const raw = prov.buildings[buildingType] || 0;
  const dmg = prov.damagedBuildings?.[buildingType] || 0;
  return Math.max(0, raw - dmg);
}

export function getProvinceTotalDamagedCount(prov: ProvinceState): number {
  if (!prov.damagedBuildings) return 0;
  let sum = 0;
  for (const val of Object.values(prov.damagedBuildings)) {
    sum += val || 0;
  }
  return sum;
}

export function getProvinceRepairCost(prov: ProvinceState, buildingType?: BuildingType): number {
  if (!prov.damagedBuildings) return 0;
  if (buildingType) {
    const dmg = Math.min(prov.buildings[buildingType] || 0, prov.damagedBuildings[buildingType] || 0);
    if (dmg <= 0) return 0;
    return Math.round(BUILDINGS[buildingType].cost * 0.42) * dmg;
  }
  let total = 0;
  for (const [bKey, count] of Object.entries(prov.damagedBuildings)) {
    const bt = bKey as BuildingType;
    const spec = BUILDINGS[bt];
    const dmg = Math.min(prov.buildings[bt] || 0, count || 0);
    if (spec && dmg > 0) {
      total += Math.round(spec.cost * 0.42) * dmg;
    }
  }
  return total;
}

function isFriendlySupplyController(
  state: GameState,
  countryId: string,
  controllerId: string
): boolean {
  if (controllerId === countryId) return true;
  if (state.countries[controllerId]?.vassalOfId === countryId) return true;
  if (state.countries[countryId]?.vassalOfId === controllerId) return true;
  return getRelation(state.relations, countryId, controllerId).allied;
}

export function computeSupplyNetwork(
  state: GameState,
  mapData: MapDataStatic
): {
  connectedByCountry: Record<string, Set<string>>;
  countryConvoyIntegrity: Record<string, number>;
} {
  const provById = new Map(mapData.provinces.map((p) => [p.id, p]));
  const seaById = new Map(mapData.seaZones.map((s) => [s.id, s]));

  const blockadedPortSet = new Set<string>();
  const hostileRaidSeasForCountry: Record<string, Set<string>> = {};
  const alliedEscortSeasForCountry: Record<string, Set<string>> = {};

  for (const seaStatus of Object.values(state.seaStates || {})) {
    for (const bp of seaStatus.blockadedPorts || []) {
      blockadedPortSet.add(bp);
    }
    for (const rCid of seaStatus.raidingCountries || []) {
      for (const c of Object.values(state.countries)) {
        if (!c.eliminated && getRelation(state.relations, c.id, rCid).atWar) {
          if (!hostileRaidSeasForCountry[c.id]) hostileRaidSeasForCountry[c.id] = new Set();
          hostileRaidSeasForCountry[c.id].add(seaStatus.seaZoneId);
        }
      }
    }
    for (const eCid of [...(seaStatus.escortingCountries || []), ...(seaStatus.patrollingCountries || [])]) {
      if (!alliedEscortSeasForCountry[eCid]) alliedEscortSeasForCountry[eCid] = new Set();
      alliedEscortSeasForCountry[eCid].add(seaStatus.seaZoneId);
    }
  }

  const connectedByCountry: Record<string, Set<string>> = {};
  const distByCountry: Record<string, Map<string, number>> = {};
  const sourceByCountry: Record<string, Map<string, string>> = {};
  const countryConvoyIntegrity: Record<string, number> = {};

  for (const country of Object.values(state.countries)) {
    if (country.eliminated) continue;
    const cid = country.id;
    const connected = new Set<string>();
    const distMap = new Map<string, number>();
    const sourceMap = new Map<string, string>();
    connectedByCountry[cid] = connected;
    distByCountry[cid] = distMap;
    sourceByCountry[cid] = sourceMap;

    const raidSeas = hostileRaidSeasForCountry[cid] || new Set<string>();
    const escortSeas = alliedEscortSeasForCountry[cid] || new Set<string>();
    let exposedRaids = 0;
    for (const rs of raidSeas) {
      if (!escortSeas.has(rs)) exposedRaids += 1;
    }
    countryConvoyIntegrity[cid] = Math.max(25, 100 - exposedRaids * 24);

    // Primary supply roots: effective capital + relocate fallback if fallen + major home un-blockaded ports
    const capId = getCountryDisplay(state, cid).capitalProvinceId;
    const roots: string[] = [];
    if (capId && state.provinces[capId] && isFriendlySupplyController(state, cid, state.provinces[capId].controllerId)) {
      roots.push(capId);
    } else {
      // Fallback: highest effective factory province controlled directly by country
      const fallback = Object.values(state.provinces)
        .filter((p) => p.controllerId === cid)
        .sort((a, b) => getEffectiveBuildingLevel(b, 'factory') - getEffectiveBuildingLevel(a, 'factory'))[0];
      if (fallback) roots.push(fallback.id);
    }

    // BFS over friendly/allied controlled territory + sea convoy links between unblockaded friendly ports
    const queue: { id: string; dist: number; src: string }[] = [];
    for (const rId of roots) {
      connected.add(rId);
      distMap.set(rId, 0);
      sourceMap.set(rId, rId);
      queue.push({ id: rId, dist: 0, src: rId });
    }

    while (queue.length > 0) {
      queue.sort((a, b) => a.dist - b.dist);
      const cur = queue.shift()!;
      const curStatic = provById.get(cur.id);
      const curState = state.provinces[cur.id];
      if (!curStatic || !curState) continue;

      const curRoad = getEffectiveBuildingLevel(curState, 'road');
      const curRail = getEffectiveBuildingLevel(curState, 'railway');
      const terrainDrag =
        curStatic.terrain === 'mountain' ? 0.55 : curStatic.terrain === 'desert' ? 0.4 : curStatic.terrain === 'forest' || curStatic.terrain === 'hills' ? 0.2 : 0;
      const stepCost = Math.max(0.35, 1.0 + terrainDrag - curRoad * 0.1 - curRail * 0.18);

      for (const nbId of curStatic.neighbors) {
        const nbState = state.provinces[nbId];
        if (!nbState || !isFriendlySupplyController(state, cid, nbState.controllerId)) continue;
        const nextDist = +(cur.dist + stepCost).toFixed(2);
        const prevBest = distMap.get(nbId);
        if (prevBest === undefined || nextDist < prevBest) {
          connected.add(nbId);
          distMap.set(nbId, nextDist);
          sourceMap.set(nbId, cur.src);
          queue.push({ id: nbId, dist: nextDist, src: cur.src });
        }
      }

      // Overseas sea convoy supply if current port isn't blockaded
      if (curStatic.isPort && getEffectiveBuildingLevel(curState, 'port') > 0 && !blockadedPortSet.has(cur.id)) {
        for (const seaId of curStatic.seaNeighbors) {
          const sea = seaById.get(seaId);
          if (!sea) continue;
          const reachableSeas = [sea, ...sea.neighbors.map((nid) => seaById.get(nid)).filter(Boolean)];
          for (const rSea of reachableSeas) {
            if (!rSea) continue;
            const seaStatus = state.seaStates?.[rSea.id];
            const enemyDominated =
              seaStatus?.dominantCountryId &&
              getRelation(state.relations, cid, seaStatus.dominantCountryId).atWar;
            if (enemyDominated) continue;

            const isRaidedUnescorted = raidSeas.has(rSea.id) && !escortSeas.has(rSea.id);
            const seaPenaltyCost = isRaidedUnescorted ? 3.5 : 1.4;

            for (const portId of rSea.portProvinces) {
              if (portId === cur.id || blockadedPortSet.has(portId)) continue;
              const portState = state.provinces[portId];
              if (!portState || !isFriendlySupplyController(state, cid, portState.controllerId)) continue;
              if (getEffectiveBuildingLevel(portState, 'port') <= 0) continue;
              const nextDist = +(cur.dist + seaPenaltyCost).toFixed(2);
              const prevBest = distMap.get(portId);
              if (prevBest === undefined || nextDist < prevBest) {
                connected.add(portId);
                distMap.set(portId, nextDist);
                sourceMap.set(portId, portId); // maritime depot
                queue.push({ id: portId, dist: nextDist, src: portId });
              }
            }
          }
        }
      }
    }
  }

  // Update every province's supply fields based on its controller's network
  for (const prov of Object.values(state.provinces)) {
    const cid = prov.controllerId;
    const country = state.countries[cid];
    const mods = country ? getCountryModifiers(country) : null;
    const connected = connectedByCountry[cid];
    const dist = distByCountry[cid]?.get(prov.id);
    const isConnected = Boolean(connected?.has(prov.id));
    const resPenalty = prov.controllerId !== prov.ownerId ? Math.round((prov.resistance || 0) * 0.3) : 0;
    const effRoad = getEffectiveBuildingLevel(prov, 'road');
    const effRail = getEffectiveBuildingLevel(prov, 'railway');
    const blockadeDrag = blockadedPortSet.has(prov.id) ? 16 : 0;

    prov.inSupply = isConnected;
    prov.supplyCut = !isConnected;
    prov.supplySourceId = sourceByCountry[cid]?.get(prov.id) ?? null;
    prov.supplyDistance = dist !== undefined ? Math.round(dist) : 99;

    if (isConnected) {
      const distanceDrag = Math.min(34, (dist || 0) * 4.2);
      const rawSupply =
        72 +
        effRoad * 9 +
        effRail * 16 +
        (mods ? mods.supplyBonus * 100 : 0) -
        distanceDrag -
        blockadeDrag -
        (prov.nuked ? 35 : 0) -
        resPenalty;
      prov.supplyLevel = Math.max(35, Math.min(100, Math.round(rawSupply)));
    } else {
      // Disconnected pocket: severe supply degradation
      prov.supplyLevel = Math.max(8, Math.min(26, 24 - Math.round(resPenalty * 0.5) - (prov.nuked ? 10 : 0)));
    }
  }

  return { connectedByCountry, countryConvoyIntegrity };
}

export function isArmyInSupplyNetwork(
  state: GameState,
  mapData: MapDataStatic,
  army: Army,
  connectedByCountry?: Record<string, Set<string>>
): boolean {
  const connSet =
    connectedByCountry?.[army.countryId] ??
    new Set(
      Object.values(state.provinces)
        .filter((p) => isFriendlySupplyController(state, army.countryId, p.controllerId) && p.inSupply !== false)
        .map((p) => p.id)
    );

  if (connSet.has(army.provinceId)) return true;

  const mp = mapData.provinces.find((p) => p.id === army.provinceId);
  if (!mp) return false;

  // Directly adjacent to connected friendly supply line (1-tile frontline spearhead)
  if (mp.neighbors.some((nb) => connSet.has(nb))) return true;

  // Allow up to 2-hop supply bridge through provinces where friendly/allied armies maintain a corridor
  for (const nb of mp.neighbors) {
    const hasFriendlyBridge = Object.values(state.armies).some(
      (a) =>
        a.provinceId === nb &&
        getArmyTotal(a.units) > 0 &&
        (a.countryId === army.countryId || getRelation(state.relations, army.countryId, a.countryId).allied)
    );
    if (!hasFriendlyBridge) continue;
    const nbMp = mapData.provinces.find((p) => p.id === nb);
    if (nbMp?.neighbors.some((nb2) => connSet.has(nb2))) return true;
  }

  return false;
}

export function computeFrontlinesForState(
  state: GameState,
  mapData: MapDataStatic
): Record<string, FrontlineState> {
  const prevFrontlines = state.frontlines || {};
  const nextFrontlines: Record<string, FrontlineState> = {};
  const provById = new Map(mapData.provinces.map((p) => [p.id, p]));

  // Active war pairs per country
  const warEnemiesByCountry: Record<string, string[]> = {};
  for (const rel of Object.values(state.relations)) {
    if (!rel.atWar) continue;
    const ca = state.countries[rel.countryA];
    const cb = state.countries[rel.countryB];
    if (!ca || !cb || ca.eliminated || cb.eliminated) continue;
    if (!warEnemiesByCountry[rel.countryA]) warEnemiesByCountry[rel.countryA] = [];
    if (!warEnemiesByCountry[rel.countryB]) warEnemiesByCountry[rel.countryB] = [];
    warEnemiesByCountry[rel.countryA].push(rel.countryB);
    warEnemiesByCountry[rel.countryB].push(rel.countryA);
  }

  for (const [cid, enemyIds] of Object.entries(warEnemiesByCountry)) {
    const ownProvs = Object.values(state.provinces).filter((p) => p.controllerId === cid);
    for (const enemyId of enemyIds) {
      const fId = `${cid}__${enemyId}`;
      const provinceSet = new Set<string>();
      const targetSet = new Set<string>();

      for (const p of ownProvs) {
        const mp = provById.get(p.id);
        if (!mp) continue;
        for (const nbId of mp.neighbors) {
          const nbProv = state.provinces[nbId];
          if (!nbProv) continue;
          if (
            nbProv.controllerId === enemyId ||
            (getRelation(state.relations, cid, nbProv.controllerId).atWar &&
              getRelation(state.relations, enemyId, nbProv.controllerId).allied)
          ) {
            provinceSet.add(p.id);
            targetSet.add(nbId);
          }
        }
      }

      if (provinceSet.size === 0 && targetSet.size === 0) continue;

      const prev = prevFrontlines[fId];
      const order: FrontlineOrder = prev?.order || 'defend';
      const assigned = new Set<string>();

      for (const army of Object.values(state.armies)) {
        if (army.countryId !== cid || getArmyTotal(army.units) <= 0) continue;
        if (army.frontlineId === fId) {
          assigned.add(army.id);
        } else if (
          army.frontlineId === undefined &&
          (provinceSet.has(army.provinceId) || targetSet.has(army.provinceId))
        ) {
          army.frontlineId = fId;
          assigned.add(army.id);
        }
      }

      nextFrontlines[fId] = {
        id: fId,
        countryId: cid,
        enemyCountryId: enemyId,
        order,
        provinceIds: [...provinceSet],
        targetProvinceIds: [...targetSet],
        assignedArmyIds: [...assigned],
      };
    }
  }

  // Clear stale frontlineId on armies if war ended
  for (const army of Object.values(state.armies)) {
    if (army.frontlineId && !nextFrontlines[army.frontlineId]) {
      army.frontlineId = undefined;
    }
  }

  return nextFrontlines;
}

export const STRATEGIC_STRAIT_IDS = new Set([
  'tur_istanbul',
  'tur_izmir',
  'uk_london',
  'uk_plymouth',
  'esp_sevilla',
  'egy_alexandria',
  'egy_cairo',
  'den_copenhagen',
  'nor_oslo',
  'gre_athens',
  'ita_naples',
  'ita_palermo',
  'pan_panama',
  'mal_singapore',
  'jpn_tokyo',
]);

export function getProvinceStrategicValue(
  state: GameState,
  mapData: MapDataStatic | undefined,
  provinceId: string
): number {
  const ps = state.provinces[provinceId];
  const mp = mapData?.provinces.find((p) => p.id === provinceId);
  if (!ps && !mp) return 1;

  let vp = 1; // base territory value

  // Capital (current or original/relocated capital)
  const ownerDisp = ps ? getCountryDisplay(state, ps.ownerId) : null;
  const ctrlDisp = ps ? getCountryDisplay(state, ps.controllerId) : null;
  if (
    mp?.isCapital ||
    ownerDisp?.capitalProvinceId === provinceId ||
    ctrlDisp?.capitalProvinceId === provinceId
  ) {
    vp += 2;
  }

  // Industrial hubs
  const effFactories = ps ? getEffectiveBuildingLevel(ps, 'factory') : mp?.baseFactories || 0;
  if (effFactories >= 5) vp += 2;
  else if (effFactories >= 2) vp += 1;

  // Maritime ports & naval bases
  if (mp?.isPort || (ps && getEffectiveBuildingLevel(ps, 'port') > 0)) {
    vp += 1;
  }

  // Resource-rich regions (oil deserts / ore mountains)
  if (mp?.terrain === 'desert' || mp?.terrain === 'mountain') {
    vp += 1;
  }

  // Naval straits / chokepoints
  if (STRATEGIC_STRAIT_IDS.has(provinceId)) {
    vp += 1;
  }

  return vp;
}

export function getEnemyZocProvinces(
  state: GameState,
  mapData: MapDataStatic,
  countryId: string
): Set<string> {
  const zoc = new Set<string>();
  const provById = new Map(mapData.provinces.map((p) => [p.id, p]));
  const friendlyStrByProv: Record<string, number> = {};
  const enemyArmies: { provinceId: string; str: number }[] = [];

  for (const a of Object.values(state.armies)) {
    const str = getArmyTotal(a.units);
    if (str <= 0) continue;
    if (
      a.countryId === countryId ||
      getRelation(state.relations, countryId, a.countryId).allied
    ) {
      friendlyStrByProv[a.provinceId] = (friendlyStrByProv[a.provinceId] || 0) + str;
    } else if (getRelation(state.relations, countryId, a.countryId).atWar) {
      enemyArmies.push({ provinceId: a.provinceId, str });
    }
  }

  for (const ea of enemyArmies) {
    if (ea.str < 2) continue;
    zoc.add(ea.provinceId);
    const mp = provById.get(ea.provinceId);
    if (!mp) continue;
    for (const nb of mp.neighbors) {
      const nbCtrl = state.provinces[nb]?.controllerId;
      if (!nbCtrl) continue;
      // Only project ZoC into provinces held by enemy/war-hostile forces or weakly held border tiles
      const friendlyHold = friendlyStrByProv[nb] || 0;
      if (friendlyHold < Math.max(4, ea.str * 0.55)) {
        if (
          nbCtrl !== countryId ||
          getRelation(state.relations, countryId, nbCtrl).atWar ||
          friendlyHold === 0
        ) {
          zoc.add(nb);
        }
      }
    }
  }

  return zoc;
}

// BFS pathfinding across allowed provinces (and naval port crossings if country has transport ships)
// Includes garrison & Zone-of-Control blocking + supply depth limit (max 2 hostile hops past friendly supply) to prevent capital-rush exploits
export function findProvincePath(
  state: GameState,
  mapData: MapDataStatic,
  countryId: string,
  fromId: string,
  toId: string
): string[] | null {
  if (fromId === toId) return [];
  const provById = new Map(mapData.provinces.map((p) => [p.id, p]));
  const seaById = new Map(mapData.seaZones.map((s) => [s.id, s]));

  // Check if country has transport ships (allows sea-port hopping across allied/contested ports)
  const hasTransport = Object.values(state.fleets).some(
    (f) => f.countryId === countryId && f.ships.some((s) => s.type === 'transport' && s.hp > 0)
  );

  // Precompute provinces containing hostile armies (cannot march THROUGH enemy garrisons without fighting!)
  const hostileGarrisonProvs = new Set<string>();
  for (const a of Object.values(state.armies)) {
    if (getArmyTotal(a.units) <= 0) continue;
    if (a.countryId !== countryId && getRelation(state.relations, countryId, a.countryId).atWar) {
      hostileGarrisonProvs.add(a.provinceId);
    }
  }

  // Track depth inside hostile territory along BFS path (friendly/allied resets depth to 0; enemy steps +1, max 2 hops)
  const isHostileTile = (pid: string): boolean => {
    const ctrl = state.provinces[pid]?.controllerId;
    if (!ctrl) return false;
    return !isFriendlySupplyController(state, countryId, ctrl) && getRelation(state.relations, countryId, ctrl).atWar;
  };

  const startHostileDepth = isHostileTile(fromId) ? 1 : 0;
  const bestHostileDepth = new Map<string, number>([[fromId, startHostileDepth]]);
  const parent = new Map<string, string>();
  const queue: { id: string; hostileDepth: number }[] = [{ id: fromId, hostileDepth: startHostileDepth }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.id === toId) {
      const path: string[] = [];
      let step: string | undefined = toId;
      while (step && step !== fromId) {
        path.unshift(step);
        step = parent.get(step);
      }
      return path;
    }

    // Cannot expand further through a hostile garrison — armies must engage on the line
    if (cur.id !== fromId && hostileGarrisonProvs.has(cur.id)) {
      continue;
    }

    const staticProv = provById.get(cur.id);
    if (!staticProv) continue;

    // Land neighbors
    for (const nb of staticProv.neighbors) {
      if (!canEnterProvince(state, countryId, nb)) continue;
      const nbHostile = isHostileTile(nb);
      const nextDepth = nbHostile ? cur.hostileDepth + 1 : 0;

      // Anti-capital-rush supply projection limit:
      // Allow up to 2 hostile hops past controlled friendly/allied territory (or 1 immediate step if already standing on enemy border)
      const isDirectStepFromCurrent = cur.id === fromId && nb === toId;
      if (nbHostile && nextDepth > 2 && !isDirectStepFromCurrent) continue;

      const prevDepth = bestHostileDepth.get(nb);
      if (prevDepth !== undefined && prevDepth <= nextDepth) continue;
      bestHostileDepth.set(nb, nextDepth);
      parent.set(nb, cur.id);
      queue.push({ id: nb, hostileDepth: nextDepth });
    }

    // Sea port neighbors (if transport ship available and current province is a friendly port)
    if (hasTransport && staticProv.isPort && state.provinces[cur.id]?.controllerId === countryId) {
      for (const seaId of staticProv.seaNeighbors) {
        const sea = seaById.get(seaId);
        if (!sea) continue;
        // Check adjacent sea zones + ports in same/adjacent sea
        const reachableSeas = [sea, ...sea.neighbors.map((nid) => seaById.get(nid)).filter(Boolean)];
        for (const rSea of reachableSeas) {
          if (!rSea) continue;
          const seaStatus = state.seaStates?.[rSea.id];
          const seaBlockedByEnemy =
            seaStatus?.dominantCountryId &&
            getRelation(state.relations, countryId, seaStatus.dominantCountryId).atWar;
          if (seaBlockedByEnemy) continue;

          for (const portId of rSea.portProvinces) {
            if (!canEnterProvince(state, countryId, portId)) continue;
            const nbHostile = isHostileTile(portId);
            const nextDepth = nbHostile ? 1 : 0;
            const prevDepth = bestHostileDepth.get(portId);
            if (prevDepth !== undefined && prevDepth <= nextDepth) continue;
            bestHostileDepth.set(portId, nextDepth);
            parent.set(portId, cur.id);
            queue.push({ id: portId, hostileDepth: nextDepth });
          }
        }
      }
    }
  }

  return null;
}

export function getArmiesInProvince(state: GameState, provinceId: string): Army[] {
  return Object.values(state.armies).filter((a) => a.provinceId === provinceId && getArmyTotal(a.units) > 0);
}

export function canPlayerSeeArmy(
  state: GameState,
  mapData: MapDataStatic,
  playerCountryId: string | null,
  army: Army
): boolean {
  if (!playerCountryId) return true;
  if (army.countryId === playerCountryId) return true;

  if (army.inBattleId) {
    const battle = state.battles[army.inBattleId];
    if (
      battle &&
      (battle.attackerCountryId === playerCountryId ||
        battle.defenderCountryId === playerCountryId)
    ) {
      return true;
    }
  }

  const rel = getRelation(state.relations, playerCountryId, army.countryId);
  if (rel.atWar || rel.allied || rel.defensivePact) return true;

  const intel = state.countries[playerCountryId]?.intelReports?.[army.countryId];
  if (intel && intel.revealedUntilDay >= state.day) return true;

  if (
    state.countries[army.countryId]?.vassalOfId === playerCountryId ||
    state.countries[playerCountryId]?.vassalOfId === army.countryId
  ) {
    return true;
  }

  const playerProvIds = new Set<string>();
  for (const p of Object.values(state.provinces)) {
    if (p.controllerId === playerCountryId) playerProvIds.add(p.id);
  }

  const borderNeighborCountries = new Set<string>();
  for (const mp of mapData.provinces) {
    if (!playerProvIds.has(mp.id)) continue;
    for (const nbId of mp.neighbors) {
      if (nbId === army.provinceId) return true;
      const nbOwner = state.provinces[nbId]?.controllerId;
      if (nbOwner && nbOwner !== playerCountryId) {
        borderNeighborCountries.add(nbOwner);
      }
    }
  }

  return borderNeighborCountries.has(army.countryId);
}

export function canPlayerSeeBattle(
  state: GameState,
  mapData: MapDataStatic,
  playerCountryId: string | null,
  battle: { provinceId: string; fromProvinceId: string; attackerCountryId: string; defenderCountryId: string }
): boolean {
  if (!playerCountryId) return true;
  if (
    battle.attackerCountryId === playerCountryId ||
    battle.defenderCountryId === playerCountryId
  ) {
    return true;
  }

  for (const cid of [battle.attackerCountryId, battle.defenderCountryId]) {
    const rel = getRelation(state.relations, playerCountryId, cid);
    if (rel.atWar || rel.allied || rel.defensivePact) return true;
    const intel = state.countries[playerCountryId]?.intelReports?.[cid];
    if (intel && intel.revealedUntilDay >= state.day) return true;
    if (
      state.countries[cid]?.vassalOfId === playerCountryId ||
      state.countries[playerCountryId]?.vassalOfId === cid
    ) {
      return true;
    }
  }

  const playerProvIds = new Set<string>();
  for (const p of Object.values(state.provinces)) {
    if (p.controllerId === playerCountryId) playerProvIds.add(p.id);
  }
  const borderCountries = new Set<string>();
  for (const mp of mapData.provinces) {
    if (!playerProvIds.has(mp.id)) continue;
    for (const nbId of mp.neighbors) {
      if (nbId === battle.provinceId || nbId === battle.fromProvinceId) return true;
      const nbOwner = state.provinces[nbId]?.controllerId;
      if (nbOwner && nbOwner !== playerCountryId) borderCountries.add(nbOwner);
    }
  }
  return (
    borderCountries.has(battle.attackerCountryId) ||
    borderCountries.has(battle.defenderCountryId)
  );
}

export function autoMergeStationaryArmies(
  state: GameState,
  countryId: string,
  provinceId: string,
  preferredPrimaryId?: string
): Army | null {
  const candidates = Object.values(state.armies).filter(
    (a) =>
      a.countryId === countryId &&
      a.provinceId === provinceId &&
      !a.inBattleId &&
      a.path.length === 0 &&
      getArmyTotal(a.units) > 0
  );
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  candidates.sort((a, b) => {
    const aHasCmd = a.commanderId ? 1 : 0;
    const bHasCmd = b.commanderId ? 1 : 0;
    if (aHasCmd !== bHasCmd) return bHasCmd - aHasCmd;
    if (preferredPrimaryId) {
      if (a.id === preferredPrimaryId && b.id !== preferredPrimaryId) return -1;
      if (b.id === preferredPrimaryId && a.id !== preferredPrimaryId) return 1;
    }
    return getArmyTotal(b.units) - getArmyTotal(a.units);
  });

  const primary = candidates[0];
  const country = state.countries[countryId];
  let totalStr = getArmyTotal(primary.units);
  let expSum = primary.experience * totalStr;
  let moraleSum = primary.morale * totalStr;
  let supplySum = primary.supply * totalStr;
  let readinessSum = (primary.readiness ?? 85) * totalStr;

  for (let i = 1; i < candidates.length; i++) {
    const sec = candidates[i];
    const secStr = getArmyTotal(sec.units);
    primary.units.infantry += sec.units.infantry;
    primary.units.tank += sec.units.tank;
    primary.units.antitank += sec.units.antitank;
    primary.units.artillery += sec.units.artillery;
    primary.units.motorized += sec.units.motorized;
    primary.units.antiair += sec.units.antiair;

    totalStr += secStr;
    expSum += sec.experience * secStr;
    moraleSum += sec.morale * secStr;
    supplySum += sec.supply * secStr;
    readinessSum += (sec.readiness ?? 85) * secStr;

    if (sec.commanderId && country?.commanders[sec.commanderId]) {
      if (!primary.commanderId) {
        primary.commanderId = sec.commanderId;
        country.commanders[sec.commanderId].assignedArmyId = primary.id;
      } else {
        country.commanders[sec.commanderId].assignedArmyId = null;
      }
    }
    delete state.armies[sec.id];
  }

  if (totalStr > 0) {
    primary.experience = Math.min(100, expSum / totalStr);
    primary.morale = Math.min(100, moraleSum / totalStr);
    primary.supply = Math.min(100, supplySum / totalStr);
    primary.readiness = Math.min(100, readinessSum / totalStr);
  }
  return primary;
}

export function createInitialResourceMarket(): ResourceMarketState {
  return {
    prices: { iron: 65, oil: 85, food: 45 },
    basePrices: { iron: 65, oil: 85, food: 45 },
    globalDemand: { iron: 100, oil: 100, food: 100 },
    globalSupply: { iron: 100, oil: 100, food: 100 },
    trend: { iron: 0, oil: 0, food: 0 },
  };
}

export function isCountryEmbargoedBy(
  relations: Record<string, DiplomacyRelation>,
  actorId: string,
  targetId: string
): boolean {
  const rel = getRelation(relations, actorId, targetId);
  return rel.countryA === targetId ? Boolean(rel.embargoedByA) : Boolean(rel.embargoedByB);
}

export function getMarketTradeQuote(
  state: GameState,
  countryId: string,
  resource: ResourceType,
  side: 'buy' | 'sell',
  amount: number
): { unitPricePer10: number; totalPrice: number; surchargePct: number } {
  const market = state.resourceMarket || createInitialResourceMarket();
  const baseUnit = market.prices[resource] || market.basePrices[resource] || 65;

  // Sea blockade / trade disruption surcharge on imports
  const country = state.countries[countryId];
  let embargoCount = 0;
  for (const c of Object.values(state.countries)) {
    if (!c.eliminated && c.id !== countryId && isCountryEmbargoedBy(state.relations, countryId, c.id)) {
      embargoCount += 1;
    }
  }
  const hasCrisis = Boolean(country?.activeCrises?.includes('trade_disruption'));
  const surchargePct =
    side === 'buy' ? Math.min(45, embargoCount * 8 + (hasCrisis ? 12 : 0)) : 0;

  const unitPricePer10 =
    side === 'buy'
      ? Math.round(baseUnit * (1 + surchargePct / 100))
      : Math.max(12, Math.round(baseUnit * 0.86));
  const totalPrice = Math.max(1, Math.round((unitPricePer10 * amount) / 10));
  return { unitPricePer10, totalPrice, surchargePct };
}

export function getCommanderEffectiveTraits(
  cmdStatic: CommanderStatic | null | undefined,
  cmdState: CommanderState | null | undefined
): CommanderTraitId[] {
  const base = cmdState?.traits && cmdState.traits.length > 0 ? cmdState.traits : cmdStatic?.traits || [];
  return Array.from(new Set(base));
}

export function getCommanderTraitModifiers(traits: CommanderTraitId[]) {
  let attackMod = 0;
  let defenseMod = 0;
  let tankMod = 0;
  let xpMod = 0;
  let casualtyReduction = 0;
  let moraleRecovery = 0;
  let dailyPpBonus = 0;
  let supplySaver = 0;

  for (const tid of traits) {
    const meta = COMMANDER_TRAIT_META[tid];
    if (!meta) continue;
    attackMod += meta.attackMod || 0;
    defenseMod += meta.defenseMod || 0;
    tankMod += meta.tankMod || 0;
    xpMod += meta.xpMod || 0;
    casualtyReduction += meta.casualtyReduction || 0;
    moraleRecovery += meta.moraleRecovery || 0;
    dailyPpBonus += meta.dailyPpBonus || 0;
    supplySaver += meta.supplySaver || 0;
  }

  return {
    attackMod,
    defenseMod,
    tankMod,
    xpMod,
    casualtyReduction: Math.min(0.3, casualtyReduction),
    moraleRecovery,
    dailyPpBonus,
    supplySaver: Math.min(0.3, supplySaver),
  };
}

export interface FormableQuestEvaluation {
  steps: { step: FormableQuestStep; completed: boolean; detail: string }[];
  specialMechanicTitle: string;
  specialMechanicDesc: string;
  completedCount: number;
}

export function evaluateFormableQuestChain(
  state: GameState,
  mapData: MapDataStatic,
  countryId: string,
  spec: FormableSpec
): FormableQuestEvaluation {
  const evalRes = evaluateFormable(state, mapData, countryId, spec);
  const country = state.countries[countryId];
  const armyStrength = Object.values(state.armies)
    .filter((a) => a.countryId === countryId)
    .reduce((sum, a) => sum + getArmyTotal(a.units), 0);
  const allyCount = Object.values(state.relations).filter(
    (r) => r.allied && (r.countryA === countryId || r.countryB === countryId)
  ).length;

  const stepsSource: FormableQuestStep[] =
    spec.questChain && spec.questChain.length > 0
      ? spec.questChain
      : [
          {
            id: `${spec.id}_q1`,
            title: 'Sanayi & Devlet Hazırlığı',
            description: `En az ${spec.minFactories || 8} aktif fabrikaya ulaş`,
            checkType: 'factories',
            targetValue: spec.minFactories || 8,
          },
          {
            id: `${spec.id}_q2`,
            title: 'Bölgesel Harekat',
            description: 'Gerekli eyaletlerin en az %60’ını kontrol et',
            checkType: 'provinces_pct',
            targetValue: 60,
          },
          {
            id: `${spec.id}_q3`,
            title: 'Tarihî Birlik İlanı',
            description: 'Tüm zorunlu eyaletleri birleştir',
            checkType: 'provinces_pct',
            targetValue: 100,
          },
        ];

  const steps = stepsSource.map((step) => {
    let completed = evalRes.alreadyFormed;
    let detail = '';
    if (step.checkType === 'provinces_pct') {
      completed = evalRes.alreadyFormed || evalRes.progressPct >= step.targetValue;
      detail = `%${evalRes.progressPct} / %${step.targetValue}`;
    } else if (step.checkType === 'factories') {
      const f = country?.totalFactories || 0;
      completed = evalRes.alreadyFormed || f >= step.targetValue;
      detail = `${f} / ${step.targetValue}`;
    } else if (step.checkType === 'army_strength') {
      completed = evalRes.alreadyFormed || armyStrength >= step.targetValue;
      detail = `${armyStrength}K / ${step.targetValue}K`;
    } else if (step.checkType === 'diplomacy_allies') {
      completed = evalRes.alreadyFormed || allyCount >= step.targetValue;
      detail = `${allyCount} / ${step.targetValue}`;
    } else if (step.checkType === 'stability') {
      const st = Math.round(country?.politics?.stability || 0);
      completed = evalRes.alreadyFormed || st >= step.targetValue;
      detail = `%${st} / %${step.targetValue}`;
    } else if (step.checkType === 'completed_focus') {
      const fc = country?.completedFocuses.length || 0;
      completed = evalRes.alreadyFormed || fc >= step.targetValue;
      detail = `${fc} / ${step.targetValue}`;
    }
    return { step, completed, detail };
  });

  return {
    steps,
    specialMechanicTitle: spec.specialMechanicTitle || 'Tarihî Birlik Fermanı',
    specialMechanicDesc:
      spec.specialMechanicDesc ||
      'Dönüşüm ilan edildiğinde yeni devlet stratejinizi belirleyen özel bir İlan Olayı tetiklenir ve kalıcı güç bonusları açılır.',
    completedCount: steps.filter((s) => s.completed).length,
  };
}

export interface EvaluatedObjective {
  spec: ScenarioObjectiveSpec;
  completed: boolean;
  progressText: string;
  progressPct: number;
}

export function evaluateScenarioObjectives(
  state: GameState,
  mapData: MapDataStatic,
  countryId: string
): EvaluatedObjective[] {
  const country = state.countries[countryId];
  if (!country) return [];

  const relevant = SCENARIO_OBJECTIVES.filter((o) => o.scenarioIds.includes(state.scenarioId));
  const occupiedProvs = Object.values(state.provinces).filter(
    (p) => p.controllerId === countryId && p.ownerId !== countryId
  );
  const managedOccCount = occupiedProvs.filter((p) => (p.resistance || 0) <= 45).length;
  const airSupCount = Object.values(state.airStates || {}).filter(
    (a) => a.superiorityCountryId === countryId
  ).length;
  const seaDomCount = Object.values(state.seaStates || {}).filter(
    (s) => s.dominantCountryId === countryId
  ).length;
  const allyCount = Object.values(state.relations).filter(
    (r) => r.allied && (r.countryA === countryId || r.countryB === countryId)
  ).length;
  const tradeCount = Object.values(state.relations).filter(
    (r) => r.tradeAgreement && !r.atWar && (r.countryA === countryId || r.countryB === countryId)
  ).length;
  const battlesWon = state.battleHistory.filter((b) => b.winnerCountryId === countryId).length;
  const alreadyClaimed = new Set(country.completedObjectives || []);

  void mapData;

  return relevant.map((spec) => {
    let cur = 0;
    let met = alreadyClaimed.has(spec.id);
    if (spec.checkType === 'formable') {
      cur = country.formedNationId ? 1 : 0;
      met = met || cur >= 1;
    } else if (spec.checkType === 'occupy_managed') {
      cur = managedOccCount;
      met = met || (occupiedProvs.length >= spec.targetValue && occupiedProvs.every((p) => (p.resistance || 0) <= 45));
    } else if (spec.checkType === 'white_peace') {
      cur = country.whitePeacesSigned || 0;
      met = met || cur >= spec.targetValue;
    } else if (spec.checkType === 'air_or_naval_sup') {
      cur = airSupCount + seaDomCount;
      met = met || cur >= spec.targetValue;
    } else if (spec.checkType === 'alliance_count') {
      cur = allyCount;
      met = met || cur >= spec.targetValue;
    } else if (spec.checkType === 'low_inflation_trade') {
      cur = country.macro.inflation <= 4.5 ? tradeCount : 0;
      met = met || (country.macro.inflation <= 4.5 && tradeCount >= spec.targetValue);
    } else if (spec.checkType === 'stable_power') {
      cur = country.totalFactories;
      met = met || (country.totalFactories >= spec.targetValue && country.politics.stability >= 70);
    } else if (spec.checkType === 'factories_min') {
      cur = country.totalFactories;
      met = met || cur >= spec.targetValue;
    } else if (spec.checkType === 'battles_won') {
      cur = battlesWon;
      met = met || cur >= spec.targetValue;
    } else if (spec.checkType === 'events_resolved') {
      cur = country.eventHistoryIds?.length || 0;
      met = met || cur >= spec.targetValue;
    }

    const progressPct = met ? 100 : Math.min(99, Math.round((cur / Math.max(1, spec.targetValue)) * 100));
    return {
      spec,
      completed: met,
      progressText: met ? 'Tamamlandı' : `${Math.min(cur, spec.targetValue)} / ${spec.targetValue}`,
      progressPct,
    };
  });
}

export function evaluateAchievements(
  state: GameState,
  countryId: string
): { spec: AchievementBadgeSpec; unlocked: boolean }[] {
  const country = state.countries[countryId];
  const storedSet = new Set(country?.unlockedAchievements || []);
  if (!country) return ACHIEVEMENT_BADGES.map((spec) => ({ spec, unlocked: false }));

  const occProvs = Object.values(state.provinces).filter(
    (p) => p.controllerId === countryId && p.ownerId !== countryId
  );
  const battlesWon = state.battleHistory.filter((b) => b.winnerCountryId === countryId).length;
  const hasWarHero = Object.values(country.commanders || {}).some((c) =>
    (c.traits || []).includes('war_hero')
  );
  const hasAirOrSea =
    Object.values(state.airStates || {}).some((a) => a.superiorityCountryId === countryId) ||
    Object.values(state.seaStates || {}).some((s) => s.dominantCountryId === countryId);
  const tradeCount = Object.values(state.relations).filter(
    (r) => r.tradeAgreement && !r.atWar && (r.countryA === countryId || r.countryB === countryId)
  ).length;

  return ACHIEVEMENT_BADGES.map((spec) => {
    let unlocked = storedSet.has(spec.id);
    if (!unlocked) {
      if (spec.id === 'ach_formable_founder') unlocked = Boolean(country.formedNationId);
      else if (spec.id === 'ach_peace_architect') unlocked = (country.whitePeacesSigned || 0) >= 1;
      else if (spec.id === 'ach_iron_administrator')
        unlocked = occProvs.length >= 10 && occProvs.every((p) => (p.resistance || 0) <= 45);
      else if (spec.id === 'ach_supreme_commander') unlocked = battlesWon >= 5 || hasWarHero;
      else if (spec.id === 'ach_sea_sky_dominion') unlocked = hasAirOrSea;
      else if (spec.id === 'ach_economic_miracle')
        unlocked = country.macro.inflation <= 4.5 && country.totalFactories >= 16 && tradeCount >= 2;
      else if (spec.id === 'ach_crisis_survivor') unlocked = (country.eventHistoryIds?.length || 0) >= 2;
      else if (spec.id === 'ach_world_hegemon')
        unlocked = Boolean(state.victory?.winnerIds.includes(countryId));
    }
    return { spec, unlocked };
  });
}

function classifyPowerTier(total: number, isMajorHint = false): {
  tierLabel: PowerBreakdown['tierLabel'];
  tierTone: PowerBreakdown['tierTone'];
} {
  if (isMajorHint || total >= 420) return { tierLabel: 'Büyük Güç', tierTone: 'gold' };
  if (total >= 190) return { tierLabel: 'Bölgesel Güç', tierTone: 'info' };
  if (total >= 80) return { tierLabel: 'Orta Ölçekli', tierTone: 'ok' };
  return { tierLabel: 'Zorlu Başlangıç', tierTone: 'warn' };
}

export function computeCountryPowerBreakdown(state: GameState, countryId: string): PowerBreakdown {
  const country = state.countries[countryId];
  if (!country || country.eliminated) {
    return {
      total: 0,
      army: 0,
      air: 0,
      navy: 0,
      industry: 0,
      tech: 0,
      readinessFactor: 0,
      tierLabel: 'Zorlu Başlangıç',
      tierTone: 'warn',
    };
  }

  const mods = getCountryModifiers(country);
  const cfg = BALANCE_CONFIG.combat;
  const ps = BALANCE_CONFIG.powerScore;

  let armyRaw = 0;
  let totalStr = 0;
  let readinessWeighted = 0;

  for (const a of Object.values(state.armies)) {
    if (a.countryId !== countryId) continue;
    const str = getArmyTotal(a.units);
    if (str <= 0) continue;
    totalStr += str;
    const rd = a.readiness ?? 85;
    readinessWeighted += rd * str;

    const unitScore =
      a.units.infantry * 12 +
      a.units.motorized * 16 +
      a.units.artillery * 18 +
      a.units.antitank * 14 +
      a.units.antiair * 11 +
      a.units.tank * 28;
    const rdFactor = cfg.readinessFloor + (rd / 100) * cfg.readinessScale;
    const morFactor = cfg.moraleBaseFloor + (a.morale / 100) * cfg.moraleScale;
    const supFactor = cfg.supplyBaseFloor + (a.supply / 100) * cfg.supplyScale;
    const expFactor = 1 + (a.experience / 100) * (cfg.experienceMaxBonus * 0.75);
    const qual = rdFactor * morFactor * supFactor * expFactor;
    armyRaw += unitScore * qual;
  }

  const armyDoctrineScale =
    mods.commandEfficiency *
    (1 - mods.commandPenalty) *
    ((mods.infantryAttack + mods.infantryDefense) * 0.5 + mods.combinedArmsBonus * 0.5);
  const army = Math.round((armyRaw * armyDoctrineScale) / Math.max(1, ps.armyPowerDivisor));

  let airRaw = 0;
  for (const w of Object.values(state.airWings)) {
    if (w.countryId !== countryId || w.count <= 0) continue;
    const spec = AIR_UNITS[w.type];
    airRaw += w.count * ((spec.airAttack + spec.groundSupport + spec.bombingPower * 0.5) / 55);
  }
  const air = Math.round(airRaw * mods.airPower * ps.airPowerWeight);

  let navyRaw = 0;
  for (const f of Object.values(state.fleets)) {
    if (f.countryId !== countryId) continue;
    for (const s of f.ships) {
      const spec = NAVAL_UNITS[s.type];
      const hpRatio = s.hp / Math.max(1, s.maxHp);
      navyRaw += spec.attack * hpRatio;
    }
  }
  const navy = Math.round(navyRaw * mods.navalPower * ps.navyPowerWeight);

  const industry = Math.round(country.totalFactories * mods.factoryEfficiency * ps.industryWeight);
  const tech = Math.round(country.researchedTechs.length * ps.techWeight);
  const readinessFactor = totalStr > 0 ? +(readinessWeighted / totalStr / 100).toFixed(2) : 0.85;
  const total = Math.max(1, army + air + navy + industry + tech);
  const tier = classifyPowerTier(total, Boolean(COUNTRIES[countryId]?.isMajor && total >= 280));

  return {
    total,
    army,
    air,
    navy,
    industry,
    tech,
    readinessFactor,
    ...tier,
  };
}

export function computeLobbyPowerBreakdown(
  countryId: string,
  scenarioId: ScenarioId,
  mapProvinces: MapProvinceStatic[]
): PowerBreakdown {
  const cStatic = COUNTRIES[countryId];
  const scenario = SCENARIOS[scenarioId] || SCENARIOS['1939_alt'];
  const overrides = scenario.provinceOwnerOverrides || {};
  const ownedMapProvs = mapProvinces.filter((p) => (overrides[p.id] || p.countryId) === countryId);
  const mapFactories = ownedMapProvs.reduce((s, p) => s + (p.baseFactories || 1), 0);
  const mapPorts = ownedMapProvs.filter((p) => p.isPort).length;
  const ps = BALANCE_CONFIG.powerScore;
  const cfg = BALANCE_CONFIG.combat;

  if (scenarioId === '1939_hist' || scenarioId === '1939_alt') {
    const spec = STARTING_FORCES_1939.countries[countryId];
    const def = STARTING_FORCES_1939.minorDefaults.default;
    const regDef = cStatic ? STARTING_FORCES_1939.minorDefaults.byRegion[cStatic.region] : undefined;
    const dm: CountryDoctrineModifiers = {
      ...def.doctrine,
      ...(regDef?.doctrine || {}),
      ...(spec?.doctrine || {}),
    };
    const factories = Math.max(1, spec?.factoryTarget ?? mapFactories);
    const techs = spec?.researchedTechs ?? regDef?.researchedTechs ?? def.researchedTechs;

    let armyRaw = 0;
    let totalStr = 0;
    let rdWeighted = 0;

    if (spec?.armies && spec.armies.length > 0) {
      for (const a of spec.armies) {
        const u = a.units || {};
        const str =
          (u.infantry || 0) +
          (u.tank || 0) +
          (u.antitank || 0) +
          (u.artillery || 0) +
          (u.motorized || 0) +
          (u.antiair || 0);
        if (str <= 0) continue;
        totalStr += str;
        const rd = a.readiness ?? def.readiness;
        rdWeighted += rd * str;
        const unitScore =
          (u.infantry || 0) * 12 +
          (u.motorized || 0) * 16 +
          (u.artillery || 0) * 18 +
          (u.antitank || 0) * 14 +
          (u.antiair || 0) * 11 +
          (u.tank || 0) * 28;
        const rdFactor = cfg.readinessFloor + (rd / 100) * cfg.readinessScale;
        const morFactor = cfg.moraleBaseFloor + ((a.morale ?? def.morale) / 100) * cfg.moraleScale;
        const supFactor = cfg.supplyBaseFloor + ((a.supply ?? def.supply) / 100) * cfg.supplyScale;
        const expFactor = 1 + ((a.experience ?? def.experience) / 100) * (cfg.experienceMaxBonus * 0.75);
        armyRaw += unitScore * rdFactor * morFactor * supFactor * expFactor;
      }
    } else {
      const estInf = Math.max(3, Math.min(14, factories * 2));
      const estArt = Math.max(1, Math.floor(factories / 2));
      totalStr = estInf + estArt + 1;
      rdWeighted = def.readiness * totalStr;
      armyRaw =
        (estInf * 12 + estArt * 18 + 14) *
        (cfg.readinessFloor + (def.readiness / 100) * cfg.readinessScale) *
        (cfg.moraleBaseFloor + (def.morale / 100) * cfg.moraleScale) *
        (cfg.supplyBaseFloor + (def.supply / 100) * cfg.supplyScale);
    }

    const docScale =
      (dm.commandEfficiency || 1) *
      (1 - (dm.commandPenalty || 0)) *
      (((dm.attackMult || 1) + (dm.defenseMult || 1)) * 0.5 + (dm.combinedArmsBonus || 0) * 0.5);
    const army = Math.round((armyRaw * docScale) / Math.max(1, ps.armyPowerDivisor));

    let airRaw = 0;
    for (const w of spec?.airWings || []) {
      const aspec = AIR_UNITS[w.type];
      airRaw += w.count * ((aspec.airAttack + aspec.groundSupport + aspec.bombingPower * 0.5) / 55);
    }
    const air = Math.round(airRaw * (dm.airMult || 1) * ps.airPowerWeight);

    let navyRaw = 0;
    if (spec?.fleets && spec.fleets.length > 0) {
      for (const f of spec.fleets) {
        for (const s of f.ships) {
          navyRaw += NAVAL_UNITS[s.type].attack;
        }
      }
    } else if (mapPorts > 0) {
      navyRaw = 4;
    }
    const navy = Math.round(navyRaw * ps.navyPowerWeight);
    const industry = Math.round(factories * ps.industryWeight);
    const tech = Math.round(techs.length * ps.techWeight);
    const readinessFactor = totalStr > 0 ? +(rdWeighted / totalStr / 100).toFixed(2) : 0.72;
    const total = Math.max(1, army + air + navy + industry + tech);
    const tier = classifyPowerTier(total, Boolean(cStatic?.isMajor && total >= 280));
    return { total, army, air, navy, industry, tech, readinessFactor, ...tier };
  }

  // Fallback for modern_2025 (untouched scenario mechanics)
  const factories = Math.max(1, mapFactories);
  const isMajor = Boolean(cStatic?.isMajor);
  const army = Math.round((isMajor ? 28 : Math.min(18, factories * 2 + 4)) * 6.2);
  const air = isMajor ? 22 : 4;
  const navy = mapPorts > 0 ? (isMajor ? 45 : 8) : 0;
  const industry = Math.round(factories * ps.industryWeight);
  const tech = Math.round((isMajor ? 3 : 1) * ps.techWeight);
  const total = Math.max(1, army + air + navy + industry + tech);
  const tier = classifyPowerTier(total, isMajor);
  return { total, army, air, navy, industry, tech, readinessFactor: isMajor ? 0.92 : 0.84, ...tier };
}



