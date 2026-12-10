export type IdeologyType = 'communism' | 'democracy' | 'fascism' | 'monarchy';

export type TerrainType = 'plains' | 'forest' | 'hills' | 'mountain' | 'desert' | 'urban';

export type MapId = 'europe' | 'world';

export type PauseReason = 'event' | 'peace' | 'menu' | 'user';

export type RegionGroup =
  | 'Avrupa'
  | 'Türkiye ve Kafkasya'
  | 'Orta Doğu'
  | 'Arap Yarımadası'
  | 'Kuzey Afrika'
  | 'Kuzey Amerika'
  | 'Güney Amerika'
  | 'Asya ve Pasifik'
  | 'Afrika';

export type LandUnitType =
  | 'infantry'
  | 'tank'
  | 'antitank'
  | 'artillery'
  | 'motorized'
  | 'antiair';

export type AirUnitType = 'fighter' | 'bomber' | 'cas' | 'recon';

export type NavalUnitType =
  | 'transport'
  | 'destroyer'
  | 'cruiser'
  | 'battleship'
  | 'carrier'
  | 'submarine';

export type BuildingType =
  | 'factory'
  | 'housing'
  | 'road'
  | 'railway'
  | 'military_base'
  | 'airbase'
  | 'port'
  | 'radar'
  | 'nuclear_facility';

export type ProductionItemType =
  | 'infantry_gear'
  | 'tank_parts'
  | 'antitank_weapons'
  | 'artillery_guns'
  | 'consumer_goods'
  | 'fighters'
  | 'bombers'
  | 'warships'
  | 'submarines';

export type AirMissionType = 'air_superiority' | 'cas' | 'bombing' | 'recon' | 'idle';

export type FrontlineOrder = 'attack' | 'defend' | 'entrench' | 'retreat';

export type BattleTacticalChoice = 'counterattack' | 'hold_line' | 'tactical_retreat';

export type DifficultyLevel = 'easy' | 'normal' | 'hard';

export type GameSpeed = 1 | 2 | 4;

export type MapMode = 'political' | 'military' | 'economic' | 'transport' | 'diplomacy' | 'supply' | 'terrain';

export type ScenarioId = '1939_alt' | '1939_hist' | 'modern_2025';

export type HistoricalMode = 'strict' | 'flexible' | 'free';

export interface MapProvinceStatic {
  id: string;
  name: string;
  countryId: string;
  isCapital: boolean;
  isPort: boolean;
  terrain: TerrainType;
  basePop: number;
  baseFactories: number;
  x: number;
  y: number;
  polygons: [number, number][][];
  neighbors: string[];
  seaNeighbors: string[];
}

export interface SeaZoneStatic {
  id: string;
  name: string;
  x: number;
  y: number;
  neighbors: string[];
  portProvinces: string[];
}

export interface MapDataStatic {
  mapId?: MapId;
  width: number;
  height: number;
  source: string;
  provinces: MapProvinceStatic[];
  seaZones: SeaZoneStatic[];
}

export interface FormableModifiers {
  taxBonus?: number;
  manpowerFactor?: number;
  factoryEfficiency?: number;
  infantryAttack?: number;
  defenseBonus?: number;
  tankAttack?: number;
  diplomacyGain?: number;
  researchSpeed?: number;
}

export interface FormableFlagConfig {
  colors: string[];
  layout: CountryStatic['flagLayout'];
  symbol?: string;
}

export interface FormableQuestStep {
  id: string;
  title: string;
  description: string;
  checkType: 'provinces_pct' | 'factories' | 'army_strength' | 'diplomacy_allies' | 'stability' | 'completed_focus';
  targetValue: number;
}

export interface FormableSpec {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  allowedFrom: string[];
  tier: number;
  minFactories?: number;
  minArmyStrength?: number;
  diplomacyCost: number;
  moneyCost: number;
  requiredProvinceIds: string[];
  worldRequiredProvinceIds?: string[];
  minTotalProvinces?: number;
  newColor: string;
  newCapitalProvinceId?: string;
  newFlag: FormableFlagConfig;
  modifiers: FormableModifiers;
  questChain?: FormableQuestStep[];
  specialMechanicTitle?: string;
  specialMechanicDesc?: string;
  proclamationEventId?: string;
}

export interface CountryStatic {
  id: string;
  name: string;
  region: RegionGroup;
  color: string;
  leader: string;
  ideology: IdeologyType;
  capitalProvinceId: string;
  isMajor: boolean;
  flagColors: string[];
  flagLayout: 'horizontal' | 'vertical' | 'cross' | 'nordic' | 'canton' | 'crescent' | 'bicolor' | 'eagle';
  flagSymbol?: string;
}

export interface ConstructionItem {
  id: string;
  buildingType: BuildingType;
  daysRemaining: number;
  totalDays: number;
}

export interface ProvinceState {
  id: string;
  ownerId: string;
  controllerId: string;
  occupationTargetId?: string | null;
  occupationProgress?: number; // 0..100 gradual occupation progress
  occupiedSinceDay?: number;
  resistance?: number; // 0..100 partisan resistance while occupied
  occupationPolicy?: 'lenient' | 'standard' | 'exploit';
  population: number;
  buildings: Record<BuildingType, number>;
  damagedBuildings?: Partial<Record<BuildingType, number>>;
  constructions: ConstructionItem[];
  supplyLevel: number; // 0..100
  inSupply?: boolean;
  supplyCut?: boolean;
  supplySourceId?: string | null;
  supplyDistance?: number;
  defenseLevel: number;
  nuked: boolean;
  victoryPoints?: number;
}

export interface ArmyComposition {
  infantry: number;
  tank: number;
  antitank: number;
  artillery: number;
  motorized: number;
  antiair: number;
}

export type TacticalPlanType = 'breakthrough' | 'encircle' | 'hold' | 'feint';

export interface Army {
  id: string;
  name: string;
  countryId: string;
  provinceId: string;
  units: ArmyComposition; // each integer = 1K troops
  commanderId: string | null;
  experience: number; // 0..100
  morale: number; // 0..100
  supply: number; // 0..100
  ammo?: number; // 0..100
  encircled?: boolean;
  entrenchment?: number; // 0..40
  frontlineId?: string | null;
  readiness: number; // 0..100
  reorgDays?: number; // battle defeat reorganization lock days
  fatigue?: number; // 0..100 battle fatigue
  tacticalPlan?: TacticalPlanType; // tactical doctrine stance
  path: string[]; // queued provinceIds to move through
  moveProgress: number; // 0..100 towards path[0]
  inBattleId: string | null;
  isRetreating: boolean;
}

export interface TrainingOrder {
  id: string;
  unitType: LandUnitType;
  targetProvinceId: string;
  daysRemaining: number;
  totalDays: number;
  amount?: number;
}

export interface AirWing {
  id: string;
  countryId: string;
  provinceId: string; // airbase province
  type: AirUnitType;
  count: number;
  mission: AirMissionType;
  targetProvinceId: string | null;
}

export interface ShipInstance {
  id: string;
  type: NavalUnitType;
  name: string;
  hp: number;
  maxHp: number;
}

export interface Fleet {
  id: string;
  name: string;
  countryId: string;
  locationId: string; // provinceId (docked) or seaZoneId (at sea)
  isAtSea: boolean;
  ships: ShipInstance[];
  mission: 'docked' | 'patrol' | 'escort' | 'raid';
  targetSeaZoneId: string | null;
}

export interface ShipBuildOrder {
  id: string;
  provinceId: string;
  shipType: NavalUnitType;
  daysRemaining: number;
  totalDays: number;
}

export type CommanderTraitId =
  | 'brave'
  | 'cautious'
  | 'popular'
  | 'political'
  | 'armored_ace'
  | 'logistics_pro'
  | 'scarred'
  | 'disgraced'
  | 'war_hero';

export interface CommanderStatic {
  id: string;
  countryId: string; // 'GENERIC' for fallback pool
  name: string;
  title: string;
  isLegacy?: boolean;
  unlockCost: number;
  attackBonus: number; // e.g. 0.08 = +8%
  defenseBonus: number;
  tankBonus: number;
  infantryBonus: number;
  xpBonus: number;
  traits?: CommanderTraitId[];
  bio?: string;
  portraitStyle: {
    skin: string;
    hair: string;
    uniform: string;
    hat: 'peak' | 'beret' | 'fez' | 'none' | 'helmet';
    mustache: 'none' | 'handlebar' | 'chevron' | 'trimmed';
    glasses?: boolean;
  };
}

export interface CommanderState {
  id: string;
  unlocked: boolean;
  assignedArmyId: string | null;
  level: number;
  xp: number;
  traits?: CommanderTraitId[];
  battlesWon?: number;
  battlesLost?: number;
}

export type TechCategory =
  | 'infantry'
  | 'tank'
  | 'artillery'
  | 'infrastructure'
  | 'economy'
  | 'air'
  | 'navy'
  | 'radar'
  | 'rockets'
  | 'nuclear';

export interface TechNode {
  id: string;
  category: TechCategory;
  name: string;
  description: string;
  cost: number;
  days: number;
  tier: number;
  prerequisites: string[];
  bonuses: {
    infantryAttack?: number;
    infantryDefense?: number;
    tankAttack?: number;
    tankDefense?: number;
    artilleryPower?: number;
    antitankPower?: number;
    antiairPower?: number;
    factoryEfficiency?: number;
    taxIncome?: number;
    researchSpeed?: number;
    researchSlots?: number;
    supplyBonus?: number;
    airPower?: number;
    navalPower?: number;
    rocketPower?: number;
    nukeReady?: boolean;
    unlocksUnit?: LandUnitType | AirUnitType | NavalUnitType;
    unlocksBuilding?: BuildingType;
    unlocksProduction?: ProductionItemType;
  };
}

export interface ActiveResearch {
  techId: string;
  daysRemaining: number;
  totalDays: number;
}

export interface FocusNode {
  id: string;
  name: string;
  description: string;
  branch: IdeologyType | 'center';
  row: number;
  col: number;
  costDiplomacy: number;
  prerequisites: string[];
  effects: {
    diplomacyGain?: number;
    manpowerFactor?: number;
    factoryEfficiency?: number;
    taxBonus?: number;
    attackVsIdeology?: { ideology: IdeologyType; bonus: number };
    navalBuildSpeed?: number;
    researchSpeed?: number;
    infantryAttack?: number;
    defenseBonus?: number;
    ideologyDiscount?: IdeologyType;
  };
}

export interface DiplomacyRelation {
  countryA: string;
  countryB: string;
  opinion: number; // -100..100
  atWar: boolean;
  allied: boolean;
  nonAggression: boolean;
  defensivePact?: boolean;
  militaryAccessAB?: boolean;
  militaryAccessBA?: boolean;
  tradeAgreement?: boolean;
  guaranteedByA?: boolean;
  guaranteedByB?: boolean;
  claimAB?: boolean;
  claimBA?: boolean;
  claimUntilDay?: number;
  warStartDay?: number;
  battlesWonA?: number;
  battlesWonB?: number;
  casualtiesA?: number;
  casualtiesB?: number;
  truceUntilDay?: number;
  baseRightsAUntilDay?: number;
  baseRightsBUntilDay?: number;
  forcedTradeUntilDay?: number;
  forcedTradeBeneficiary?: string;
  reparationsPayerId?: string;
  reparationsReceiverId?: string;
  reparationsPct?: number;
  reparationsUntilDay?: number;
  embargoedByA?: boolean;
  embargoedByB?: boolean;
}

export type PeaceTreatyType = 'negotiated' | 'white_peace' | 'ceasefire' | 'surrender';

export interface PeaceTreatyTerms {
  treatyType?: PeaceTreatyType;
  demandProvinceIds: string[];
  cedeProvinceIds: string[];
  vassalizeTarget: boolean;
  becomeVassal: boolean;
  demandMoney: number;
  demandManpower: number;
  reparationsPct?: number; // 0 | 10 | 20 | 30 daily income tribute for 60 days
  demilitarizeTarget?: boolean; // disband 50% forces + 45-day recruit ban
  changeRegime?: boolean; // align target ideology with winner
  baseRights?: boolean; // 60-day basing & military access rights
  tradeTerms?: boolean; // 60-day forced favorable trade terms
  truceDays?: number;
  includeAllies?: boolean;
}

export interface PeaceOffer {
  id: string;
  fromCountryId: string;
  toCountryId: string;
  terms: PeaceTreatyTerms;
  createdDay: number;
  isCounterOffer?: boolean;
  note?: string;
}

export interface BattleCounterBreakdown {
  antitankBonus: number;
  artilleryBonus: number;
  armorBreakthrough: number;
  aaIntercept: number;
}

export interface BattleSideSummary {
  countryId: string;
  armyIds: string[];
  initialStrength: number;
  currentStrength: number;
  casualties: ArmyComposition;
  commanderName: string | null;
  modifiers: {
    techBonus: number;
    commanderBonus: number;
    terrainBonus: number;
    airSupport: number;
    supplyPenalty: number;
  };
  counterBreakdown?: BattleCounterBreakdown;
  ammoPenalty?: number;
  encirclementPenalty?: number;
  entrenchmentBonus?: number;
  tacticalLabel?: string;
}

export interface BattleTacticalState {
  attackerChoice?: BattleTacticalChoice;
  defenderChoice?: BattleTacticalChoice;
  attackerDay?: number;
  defenderDay?: number;
}

export interface Battle {
  id: string;
  provinceId: string;
  fromProvinceId: string;
  attackerCountryId: string;
  defenderCountryId: string;
  startDay: number;
  attacker: BattleSideSummary;
  defender: BattleSideSummary;
  progress: number; // 0..100 (50 balanced, 100 attacker wins, 0 defender wins)
  tacticalDecision?: BattleTacticalState;
}

export interface BattleHistoryEntry {
  id: string;
  provinceId: string;
  provinceName: string;
  attackerCountryId: string;
  defenderCountryId: string;
  winnerCountryId: string;
  attackerLosses: number;
  defenderLosses: number;
  day: number;
  durationDays?: number;
  attackerInitial?: number;
  defenderInitial?: number;
  attackerCasualtiesByUnit?: ArmyComposition;
  defenderCasualtiesByUnit?: ArmyComposition;
  reasons?: string[];
}

export interface FrontlineState {
  id: string;
  countryId: string;
  enemyCountryId: string;
  order: FrontlineOrder;
  provinceIds: string[];
  targetProvinceIds: string[];
  assignedArmyIds: string[];
}

export interface SeaZoneStatus {
  seaZoneId: string;
  blockadedPorts: string[];
  raidingCountries: string[];
  escortingCountries: string[];
  patrollingCountries: string[];
  contested: boolean;
  dominantCountryId: string | null;
}

export interface AirZoneStatus {
  provinceId: string;
  superiorityCountryId: string | null;
  attackerAirPower: number;
  defenderAirPower: number;
  bombedDamageToday?: number;
}

export type PolicyLevel = 'low' | 'medium' | 'high';
export type ConscriptionLaw = 'volunteer' | 'limited' | 'extensive' | 'all_adults';
export type ResourceType = 'iron' | 'oil' | 'food';
export type EconomicCrisisId =
  | 'inflation_spike'
  | 'unemployment_crisis'
  | 'production_slump'
  | 'trade_disruption'
  | 'debt_crisis'
  | 'resource_shortage';

export type PoliticalDecisionCategory =
  | 'economy'
  | 'military'
  | 'social'
  | 'diplomacy'
  | 'propaganda';

export type OccupationPolicy = 'lenient' | 'standard' | 'exploit';

export interface ResourceMarketState {
  prices: Record<ResourceType, number>;
  basePrices: Record<ResourceType, number>;
  globalDemand: Record<ResourceType, number>;
  globalSupply: Record<ResourceType, number>;
  trend: Record<ResourceType, number>; // daily % delta
}

export interface TradeRouteSummary {
  partnerId: string;
  partnerName: string;
  dailyIncome: number;
  maritimeExposed: boolean;
  embargoed: boolean;
}

export type PoliticalDecisionId =
  | 'anti_inflation_package'
  | 'public_works'
  | 'industrial_subsidy'
  | 'war_bonds'
  | 'civic_festival'
  | 'propaganda_broadcast'
  | 'trade_fair'
  | 'austerity_budget'
  | 'emergency_mobilization'
  | 'military_parade'
  | 'officer_academy'
  | 'rationing_decree'
  | 'university_grant'
  | 'secret_diplomatic_mission'
  | 'opposition_crackdown'
  | 'national_emergency_act'
  | 'war_exhaustion_relief'
  | 'peace_demonstration_concession'
  | 'total_war_propaganda'
  | 'occupation_martial_law'
  | 'collaboration_administration'
  | 'occupied_resource_requisition'
  | 'exile_resistance_network'
  | 'allied_exile_charter'
  | 'strategic_stockpile_release'
  | 'mercantile_convoy_subsidy'
  | 'currency_stabilization'
  | 'wartime_price_controls';

export interface PendingDecisionEvent {
  id: string;
  decisionId: PoliticalDecisionId;
  title: string;
  triggerDay: number;
  createdDay: number;
}

export interface CountryPolicies {
  taxRate: PolicyLevel;
  defenseBudget: PolicyLevel;
  educationInvestment: PolicyLevel;
  infraInvestment: PolicyLevel;
  conscriptionLaw: ConscriptionLaw;
}

export interface CountryResources {
  iron: number;
  oil: number;
  food: number;
  ironNet: number;
  oilNet: number;
  foodNet: number;
}

export interface CountryMacroStats {
  debt: number;
  inflation: number; // %
  unemployment: number; // %
  gdp: number;
  bankrupt: boolean;
}

export interface CountrySocietyStats {
  population: number; // thousands
  growthRate: number; // annual %
  workforce: number; // thousands
  happiness: number; // 0..100
  education: number; // 0..100
  livingStandard: number; // 0..100
  warWeariness: number; // 0..100
}

export interface CountryPoliticsStats {
  stability: number; // 0..100
  rulingSupport: number; // 0..100
  politicalPower?: number; // 0..200
  maxPoliticalPower?: number;
  dailyPoliticalPower?: number;
  decisionCooldowns: Record<string, number>;
  decisionUses?: Record<string, number>;
  pendingEvents?: PendingDecisionEvent[];
  lastCrisisNote?: string;
  coupCount?: number;
}

export interface EconomicHistoryPoint {
  day: number;
  treasury: number;
  netIncome: number;
  debt: number;
  inflation: number;
  unemployment: number;
  gdp: number;
  stability: number;
  happiness: number;
}

export interface CountryEconomyStats {
  taxIncome: number;
  consumerGoodsIncome: number;
  tradeIncome: number;
  armyUpkeep: number;
  navyUpkeep: number;
  airUpkeep: number;
  interestExpense: number;
  educationExpense: number;
  infraExpense: number;
  occupationExpense?: number;
  embargoPenalty?: number;
  activeTradeRoutes?: TradeRouteSummary[];
  otherUpkeep: number;
  netIncome: number;
  factoryEfficiency: number;
  totalFactories: number;
  civilianFactories: number;
  militaryFactories: number;
}

export interface CountryState {
  id: string;
  isHuman: boolean;
  playerId: string | null;
  ideology: IdeologyType;
  money: number;
  manpower: number;
  maxManpower: number;
  uranium: number;
  nukes: number;
  diplomacyPoints: number;
  maxDiplomacyPoints: number;
  diplomaticCapacityUsed: number;
  diplomaticCapacityMax: number;
  diplomacyCooldowns: Record<string, number>;
  totalFactories: number;
  productionAllocations: Record<ProductionItemType, number>; // weights/factories
  stockpiles: Record<ProductionItemType, number>;
  dailyProduction: Record<ProductionItemType, number>;
  researchedTechs: string[];
  activeResearch: ActiveResearch[];
  maxResearchSlots: number;
  completedFocuses: string[];
  trainingQueue: TrainingOrder[];
  shipQueue: ShipBuildOrder[];
  recruitProvinceId?: string | null;
  commanders: Record<string, CommanderState>;
  economy: CountryEconomyStats;
  policies: CountryPolicies;
  resources: CountryResources;
  macro: CountryMacroStats;
  activeCrises: EconomicCrisisId[];
  society: CountrySocietyStats;
  politics: CountryPoliticsStats;
  economicHistory: EconomicHistoryPoint[];
  provincesCaptured: number;
  totalCasualtiesInflicted: number;
  totalCasualtiesTaken: number;
  vassalOfId: string | null;
  eliminated: boolean;
  intelReports?: Record<string, { revealedUntilDay: number; level: number }>;
  formedNationId?: string | null;
  customName?: string;
  customColor?: string;
  customCapitalProvinceId?: string;
  customFlag?: FormableFlagConfig;
  coreProvinceIds?: string[];
  capitalFallen?: boolean;
  exileGovernment?: boolean;
  capitalRelocation?: { targetProvinceId: string; daysRemaining: number; totalDays: number } | null;
  demilitarizedUntilDay?: number;
  whitePeacesSigned?: number;
  completedObjectives?: string[];
  unlockedAchievements?: string[];
  eventHistoryIds?: string[];
  eventCooldowns?: Record<string, number>;
  formableBuffs?: string[];
  macroThresholds?: {
    inflationOver10?: boolean;
    debtHigh?: boolean;
  };
  doctrineModifiers?: CountryDoctrineModifiers;
  mobilizationRate?: number;
  civilianFactoryRatio?: number;
}

export interface CountryDoctrineModifiers {
  attackMult: number;
  defenseMult: number;
  tankMult: number;
  airMult: number;
  combinedArmsBonus: number;
  commandEfficiency: number;
  supplyMult: number;
  commandPenalty?: number;
}

export interface PowerBreakdown {
  total: number;
  army: number;
  air: number;
  navy: number;
  industry: number;
  tech: number;
  readinessFactor: number;
  tierLabel: 'Büyük Güç' | 'Bölgesel Güç' | 'Orta Ölçekli' | 'Zorlu Başlangıç';
  tierTone: 'gold' | 'info' | 'ok' | 'warn';
}

export type EventImportance = 'critical' | 'important' | 'info';
export type NotificationCategory = 'economy' | 'politics' | 'military' | 'diplomacy';

export type DynamicEventCategory =
  | 'historical'
  | 'modern'
  | 'crisis'
  | 'diplomacy'
  | 'assassination'
  | 'coup'
  | 'alliance_fracture'
  | 'formable'
  | 'economic_shock';

export interface EventChoiceOutcome {
  moneyDelta?: number;
  dpDelta?: number;
  ppDelta?: number;
  stabilityDelta?: number;
  supportDelta?: number;
  happinessDelta?: number;
  warWearinessDelta?: number;
  manpowerDelta?: number;
  inflationDelta?: number;
  debtDelta?: number;
  ideologyShift?: IdeologyType;
  armyMoraleDelta?: number;
  armyReadinessDelta?: number;
  breakAlliances?: boolean;
  formAllianceWithId?: string;
  declareWarWithId?: string;
  directWarWithId?: string;
  nonAggressionWithId?: string;
  defensivePactWithId?: string;
  peaceWithId?: string;
  transferProvinces?: { fromId: string; toId: string; provinceIds: string[] };
  spawnResistanceOccupied?: number;
  followUpEventId?: string;
  followUpDelayDays?: number;
  buffTag?: string;
}

export interface EventChoiceSpec {
  id: string;
  label: string;
  summary: string;
  effectsLabel: string[];
  outcomes: EventChoiceOutcome;
}

export interface DynamicEventSpec {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: DynamicEventCategory;
  importance?: 'critical' | 'important';
  uiCategory?: NotificationCategory;
  defaultChoiceId?: string;
  isSensitiveRecord?: boolean;
  historicalDateLabel?: string;
  scenarioIds?: ScenarioId[];
  minDay?: number;
  targetCountryIds?: string[];
  repeatable?: boolean;
  cooldownDays?: number;
  choices: EventChoiceSpec[];
}

export interface HistoricalEventCondition {
  allCountriesAlive?: string[];
  requireAtWar?: [string, string];
  requireNotAtWar?: [string, string];
  requireController?: { provinceId: string; countryId: string };
}

export interface HistoricalEventSpec {
  id: string;
  title: string;
  subtitle: string;
  historicalDateLabel: string;
  description: string;
  adaptiveTitle?: string;
  adaptiveDescription?: string;
  triggerDay: number;
  expiryDay?: number;
  uiCategory: NotificationCategory;
  importance: EventImportance;
  isSensitiveRecord?: boolean;
  zeroGameplayImpact?: boolean;
  targetCountryIds: string[];
  aiChoiceId?: string;
  defaultChoiceId?: string;
  freeModeFlavorOnly?: boolean;
  condition?: HistoricalEventCondition;
  autoWorldEffects?: EventChoiceOutcome & { actorCountryId?: string };
  choices: EventChoiceSpec[];
}

export interface ActiveCountryEvent {
  instanceId: string;
  eventId: string;
  countryId: string;
  title: string;
  subtitle: string;
  description: string;
  category: DynamicEventCategory;
  importance?: 'critical' | 'important';
  uiCategory?: NotificationCategory;
  defaultChoiceId?: string;
  isSensitiveRecord?: boolean;
  historicalDateLabel?: string;
  createdDay: number;
  relatedCountryId?: string;
  relatedCommanderId?: string;
  customFormableId?: string;
  choices: EventChoiceSpec[];
}

export interface ScheduledChainEvent {
  id: string;
  eventId: string;
  countryId: string;
  triggerDay: number;
  relatedCountryId?: string;
  relatedCommanderId?: string;
}

export type WorldNewsCategory = 'war' | 'peace' | 'diplomacy' | 'crisis' | 'economy' | 'formable' | 'event';

export interface WorldNewsItem {
  id: string;
  day: number;
  category: WorldNewsCategory;
  headline: string;
  detail: string;
  primaryCountryId?: string;
  secondaryCountryId?: string;
}

export interface ScenarioObjectiveSpec {
  id: string;
  scenarioIds: ScenarioId[];
  title: string;
  description: string;
  rewardLabel: string;
  rewardMoney?: number;
  rewardPp?: number;
  rewardDp?: number;
  checkType:
    | 'formable'
    | 'occupy_managed'
    | 'white_peace'
    | 'air_or_naval_sup'
    | 'stable_power'
    | 'alliance_count'
    | 'low_inflation_trade'
    | 'factories_min'
    | 'battles_won'
    | 'events_resolved';
  targetValue: number;
}

export interface AchievementBadgeSpec {
  id: string;
  title: string;
  description: string;
  iconKey: 'crown' | 'shield' | 'handshake' | 'star' | 'trending' | 'globe' | 'swords' | 'anchor';
}

export interface VictorySummary {
  winnerType: 'country' | 'coalition';
  winnerIds: string[];
  winnerNames: string[];
  controlPercent: number;
  thresholdPercent: number;
  victoryPoints?: number;
  totalVictoryPoints?: number;
  day: number;
  rankings: {
    countryId: string;
    name: string;
    color: string;
    provinces: number;
    controlPercent: number;
    victoryPoints?: number;
    casualtiesInflicted: number;
    casualtiesTaken: number;
    isHuman: boolean;
  }[];
}

export interface GameNotification {
  id: string;
  day: number;
  type: 'war' | 'peace' | 'alliance' | 'conquest' | 'research' | 'nuke' | 'info';
  title: string;
  message: string;
  importance?: EventImportance;
  category?: NotificationCategory;
  groupKey?: string;
  suppressId?: string;
  relatedCountryId?: string;
}

export interface GameState {
  roomId: string;
  mapId: MapId;
  mode: 'singleplayer' | 'multiplayer';
  scenarioId: ScenarioId;
  historicalMode?: HistoricalMode;
  difficulty: DifficultyLevel;
  victoryThreshold: 75 | 80;
  day: number; // 0 = Senaryo başlangıç tarihi
  paused: boolean;
  pauseReasons?: PauseReason[];
  speed: GameSpeed;
  countries: Record<string, CountryState>;
  provinces: Record<string, ProvinceState>;
  armies: Record<string, Army>;
  airWings: Record<string, AirWing>;
  fleets: Record<string, Fleet>;
  relations: Record<string, DiplomacyRelation>; // key sorted `A__B`
  peaceOffers: PeaceOffer[];
  battles: Record<string, Battle>;
  battleHistory: BattleHistoryEntry[];
  frontlines?: Record<string, FrontlineState>;
  seaStates?: Record<string, SeaZoneStatus>;
  airStates?: Record<string, AirZoneStatus>;
  resourceMarket?: ResourceMarketState;
  activeEvents?: ActiveCountryEvent[];
  scheduledEvents?: ScheduledChainEvent[];
  firedHistoricalEventIds?: string[];
  worldNews?: WorldNewsItem[];
  notifications: GameNotification[];
  victory: VictorySummary | null;
}

export interface RoomPlayer {
  playerId: string;
  name: string;
  countryId: string | null;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomLobbyState {
  roomId: string;
  roomCode: string;
  mapId: MapId;
  mode: 'singleplayer' | 'multiplayer';
  status: 'lobby' | 'playing' | 'finished';
  maxHumanPlayers: number;
  scenarioId: ScenarioId;
  historicalMode?: HistoricalMode;
  difficulty: DifficultyLevel;
  victoryThreshold: 75 | 80;
  players: RoomPlayer[];
}

export type DiplomacyActionType =
  | 'declare_war'
  | 'propose_peace'
  | 'form_alliance'
  | 'break_alliance'
  | 'non_aggression'
  | 'defensive_pact'
  | 'guarantee'
  | 'revoke_guarantee'
  | 'military_access'
  | 'trade_agreement'
  | 'improve_relations'
  | 'justify_war'
  | 'ultimatum'
  | 'send_aid'
  | 'embargo'
  | 'lift_embargo'
  | 'release_vassal'
  | 'declare_independence'
  | 'call_allies';

export type ClientAction =
  | { type: 'SELECT_COUNTRY'; countryId: string }
  | { type: 'TOGGLE_READY' }
  | { type: 'UPDATE_SETTINGS'; mapId?: MapId; scenarioId?: ScenarioId; historicalMode?: HistoricalMode; difficulty?: DifficultyLevel; victoryThreshold?: 75 | 80; maxHumanPlayers?: number }
  | { type: 'START_GAME' }
  | { type: 'SET_PAUSE'; paused: boolean; reason?: PauseReason; clearSystemLocks?: boolean }
  | { type: 'SET_SPEED'; speed: GameSpeed }
  | { type: 'RECRUIT_UNIT'; unitType: LandUnitType; provinceId?: string; amount?: number }
  | { type: 'SET_RECRUIT_PROVINCE'; provinceId: string }
  | { type: 'BUY_MANPOWER_CAMPAIGN' }
  | { type: 'BUILD_STRUCTURE'; provinceId: string; buildingType: BuildingType }
  | { type: 'SET_PRODUCTION_ALLOCATION'; item: ProductionItemType; factories: number }
  | { type: 'START_RESEARCH'; techId: string }
  | { type: 'UNLOCK_COMMANDER'; commanderId: string }
  | { type: 'ASSIGN_COMMANDER'; commanderId: string; armyId: string | null }
  | { type: 'SWITCH_IDEOLOGY'; ideology: IdeologyType }
  | { type: 'COMPLETE_FOCUS'; focusId: string }
  | { type: 'UPDATE_POLICIES'; policies: Partial<CountryPolicies> }
  | { type: 'PAY_DEBT'; amount: number }
  | { type: 'POLITICAL_DECISION'; decisionId: PoliticalDecisionId }
  | { type: 'DIPLOMACY_ACTION'; targetCountryId: string; action: DiplomacyActionType; demandProvinces?: boolean }
  | { type: 'SEND_PEACE_OFFER'; targetCountryId: string; terms: PeaceTreatyTerms }
  | { type: 'RESPOND_PEACE_OFFER'; offerId: string; accept: boolean }
  | { type: 'MOVE_ARMY'; armyId: string; targetProvinceId: string }
  | { type: 'RETREAT_ARMY'; armyId: string; targetProvinceId?: string }
  | { type: 'SPLIT_ARMY'; armyId: string }
  | { type: 'MERGE_ARMIES'; provinceId: string }
  | { type: 'GATHER_INTEL'; targetCountryId: string }
  | { type: 'BUILD_AIR_WING'; provinceId: string; airType: AirUnitType }
  | { type: 'SET_AIR_MISSION'; wingId: string; mission: AirMissionType; targetProvinceId: string | null }
  | { type: 'BUILD_SHIP'; provinceId: string; shipType: NavalUnitType }
  | { type: 'MOVE_FLEET'; fleetId: string; targetSeaZoneId: string; mission: 'patrol' | 'escort' | 'raid' | 'docked' }
  | { type: 'LAUNCH_NUKE'; targetProvinceId: string }
  | { type: 'FORM_NATION'; formableId: string }
  | { type: 'SUPPRESS_RESISTANCE'; provinceId: string }
  | { type: 'RELOCATE_CAPITAL'; provinceId: string }
  | { type: 'SURRENDER_WAR'; targetCountryId: string }
  | { type: 'SAVE_GAME'; slotName: string }
  | { type: 'SURRENDER_TO_AI' }
  | { type: 'SET_FRONTLINE_ORDER'; frontlineId: string; order: FrontlineOrder }
  | { type: 'ASSIGN_ARMY_FRONTLINE'; armyId: string; frontlineId: string | null }
  | { type: 'REPAIR_INFRASTRUCTURE'; provinceId: string; buildingType?: BuildingType }
  | { type: 'BATTLE_TACTICAL_CHOICE'; battleId: string; choice: BattleTacticalChoice }
  | { type: 'MARKET_TRADE'; resource: ResourceType; side: 'buy' | 'sell'; amount: number }
  | { type: 'TRANSFER_RESOURCES'; targetCountryId: string; iron?: number; oil?: number; food?: number; money?: number }
  | { type: 'SET_OCCUPATION_POLICY'; provinceId: string; policy: OccupationPolicy }
  | { type: 'RESOLVE_EVENT'; instanceId: string; choiceId: string }
  | { type: 'EXPIRE_EVENT'; instanceId: string }
  | { type: 'SET_ARMY_TACTICAL_PLAN'; armyId: string; plan: TacticalPlanType };
