import type {
  Army,
  ArmyComposition,
  Battle,
  BattleCounterBreakdown,
  BattleTacticalChoice,
  GameState,
  LandUnitType,
  MapDataStatic,
  WorldNewsItem,
} from '../../src/shared/types.ts';
import { AIR_UNITS, LAND_UNITS, TERRAIN_MODIFIERS } from '../../src/shared/data/units.ts';
import { COMMANDER_TRAIT_META, HISTORICAL_COMMANDERS } from '../../src/shared/data/commanders.ts';
import {
  autoMergeStationaryArmies,
  BALANCE_CONFIG,
  CONSCRIPTION_LAW_CONFIG,
  DEFENSE_BUDGET_CONFIG,
  getArmyTotal,
  getCommanderEffectiveTraits,
  getCommanderTraitModifiers,
  getCountryDisplay,
  getCountryModifiers,
  getEffectiveBuildingLevel,
  getProvinceResistanceSummary,
  getProvinceStrategicValue,
  getRelation,
  relationKey,
} from '../../src/shared/utils/gameHelpers.ts';

function pushCombatNews(state: GameState, item: Omit<WorldNewsItem, 'id' | 'day'>) {
  if (!state.worldNews) state.worldNews = [];
  state.worldNews.unshift({
    id: `news_${state.day}_${Math.random().toString(36).slice(2, 7)}`,
    day: state.day,
    ...item,
  });
  if (state.worldNews.length > 60) state.worldNews.length = 60;
}

function getCommanderData(countryId: string, commanderId: string | null) {
  if (!commanderId) return null;
  const found = HISTORICAL_COMMANDERS.find((c) => c.id === commanderId);
  if (found) return found;
  const slotMatch = commanderId.match(/_staff_(\d+)$/);
  const slot = slotMatch ? Number(slotMatch[1]) : 1;
  return {
    id: commanderId,
    countryId,
    name: `Komutan #${slot}`,
    attackBonus: 0.04 + (slot % 3) * 0.02,
    defenseBonus: 0.05 + ((slot + 1) % 3) * 0.02,
    tankBonus: 0.04 + (slot % 2) * 0.03,
    infantryBonus: 0.05 + ((slot + 1) % 2) * 0.03,
    xpBonus: 0.05 + (slot % 3) * 0.02,
  };
}

function emptyComp(): ArmyComposition {
  return { infantry: 0, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 };
}

function getRawAirContributionForSide(
  state: GameState,
  mapData: MapDataStatic,
  armyIds: string[],
  provinceId: string
): { groundPower: number; fighterPower: number; totalAirPower: number } {
  const provStatic = mapData.provinces.find((p) => p.id === provinceId);
  if (!provStatic) return { groundPower: 0, fighterPower: 0, totalAirPower: 0 };
  const sideCountryIds = new Set(armyIds.map((id) => state.armies[id]?.countryId).filter(Boolean));
  let groundPower = 0;
  let fighterPower = 0;
  for (const wing of Object.values(state.airWings)) {
    if (!sideCountryIds.has(wing.countryId) || wing.count <= 0) continue;
    if (wing.mission === 'idle') continue;
    const inRange =
      wing.targetProvinceId === provinceId ||
      wing.provinceId === provinceId ||
      provStatic.neighbors.includes(wing.provinceId);
    if (!inRange) continue;
    const spec = AIR_UNITS[wing.type];
    const mods = getCountryModifiers(state.countries[wing.countryId]);
    if (wing.mission === 'cas' || wing.mission === 'bombing') {
      groundPower += wing.count * spec.groundSupport * mods.airPower;
    } else if (wing.mission === 'air_superiority' || wing.mission === 'recon') {
      fighterPower += wing.count * (spec.airAttack + spec.reconBonus * 0.6) * mods.airPower;
    }
  }
  return {
    groundPower,
    fighterPower,
    totalAirPower: groundPower + fighterPower * 0.75,
  };
}

const TACTICAL_LABELS: Record<BattleTacticalChoice, string> = {
  counterattack: 'Karşı Saldırı',
  hold_line: 'Mevziyi Tut',
  tactical_retreat: 'Kontrollü Çekilme',
};

export function calculateSidePower(
  state: GameState,
  mapData: MapDataStatic,
  armyIds: string[],
  isAttacker: boolean,
  provinceId: string,
  enemyHasTanks: number,
  enemyArtilleryRatio: number,
  enemyAirPower: number,
  options?: {
    enemyInfantryRatio?: number;
    enemyAntitankRatio?: number;
    tacticalChoice?: BattleTacticalChoice;
  }
) {
  const provStatic = mapData.provinces.find((p) => p.id === provinceId)!;
  const provState = state.provinces[provinceId];
  const terrain = TERRAIN_MODIFIERS[provStatic.terrain];

  let rawPower = 0;
  let totalStrength = 0;
  let totalAaPower = 0;
  let commanderBonusSum = 0;
  let techBonusSum = 0;
  let supplySum = 0;
  let ammoSum = 0;
  let encircledStr = 0;
  let entrenchmentSum = 0;
  let commanderCount = 0;
  let atContributionWeighted = 0;
  let artContributionWeighted = 0;
  let armorBreakthroughWeighted = 0;

  const enemyInfRatio = options?.enemyInfantryRatio ?? 0.5;
  const enemyAtRatio = options?.enemyAntitankRatio ?? 0;
  const isOpenArmorTerrain = provStatic.terrain === 'plains' || provStatic.terrain === 'desert';
  const isBadArmorTerrain = provStatic.terrain === 'mountain' || provStatic.terrain === 'urban';

  const cfg = BALANCE_CONFIG.combat;
  const ampTech = (val: number) => 1 + (val - 1) * cfg.techBonusAmplifier;

  for (const aid of armyIds) {
    const army = state.armies[aid];
    if (!army) continue;
    const str = getArmyTotal(army.units);
    if (str <= 0) continue;
    totalStrength += str;

    const country = state.countries[army.countryId];
    const mods = getCountryModifiers(country);
    const cmd = getCommanderData(army.countryId, army.commanderId);
    const cmdState = army.commanderId ? country.commanders[army.commanderId] : null;
    const cmdLevelScale = cmdState ? 1 + (cmdState.level - 1) * 0.12 : 1;
    const effTraits = getCommanderEffectiveTraits(cmd as any, cmdState);
    const tMods = getCommanderTraitModifiers(effTraits);

    const cmdInf = cmd ? cmd.infantryBonus * cmdLevelScale : 0;
    const cmdTank = (cmd ? cmd.tankBonus * cmdLevelScale : 0) + tMods.tankMod;
    const cmdGen =
      (cmd ? (isAttacker ? cmd.attackBonus : cmd.defenseBonus) * cmdLevelScale : 0) +
      (isAttacker ? tMods.attackMod : tMods.defenseMod);
    if (cmd) {
      commanderBonusSum += (cmdGen + (cmdInf + cmdTank) * 0.5) * str;
      commanderCount++;
    }

    const ammoVal = army.ammo ?? 100;
    const expFactor = 1 + (army.experience / 100) * cfg.experienceMaxBonus;
    const moraleFactor = cfg.moraleBaseFloor + (army.morale / 100) * cfg.moraleScale;
    const supplyFactor = cfg.supplyBaseFloor + (army.supply / 100) * cfg.supplyScale;
    const ammoFactor = ammoVal <= 10 ? 0.5 : ammoVal < 40 ? 0.76 : 1.0;
    const encircleFactor = army.encircled ? 0.58 : 1.0;
    const entrenchmentVal = army.entrenchment ?? 0;
    const entrenchMult = !isAttacker
      ? 1 + Math.min(cfg.entrenchmentMaxBonus, entrenchmentVal * cfg.entrenchmentPerPoint)
      : 1.0;
    const fatigueFactor = Math.max(0.8, 1 - (army.fatigue ?? 0) * 0.0022);
    const reorgFactor = (army.reorgDays ?? 0) > 0 ? 0.85 : 1.0;

    // Army-level tactical doctrine stance modifier (only active when explicitly set)
    const tPlan = army.tacticalPlan;
    let planMult = 1.0;
    if (tPlan === 'breakthrough') planMult = isAttacker ? 1.16 : 0.94;
    else if (tPlan === 'hold') planMult = !isAttacker ? 1.12 : 1.0;
    else if (tPlan === 'encircle') planMult = 1.08;
    else if (tPlan === 'feint') planMult = 0.94;

    // Frontline posture modifier
    const fl = army.frontlineId ? state.frontlines?.[army.frontlineId] : undefined;
    let postureMult = 1.0;
    if (fl) {
      if (fl.order === 'attack') postureMult = isAttacker ? 1.12 : 0.92;
      else if (fl.order === 'defend') postureMult = isAttacker ? 0.96 : 1.14;
      else if (fl.order === 'entrench') postureMult = isAttacker ? 0.85 : 1.24;
      else if (fl.order === 'retreat') postureMult = 0.82;
    }

    const readinessFactor = cfg.readinessFloor + ((army.readiness ?? 85) / 100) * cfg.readinessScale;
    const defenseBudgetMult =
      country.policies?.defenseBudget === 'high'
        ? 1.07
        : country.policies?.defenseBudget === 'low'
          ? 0.92
          : 1.0;
    const bankruptMult = country.macro?.bankrupt ? 0.78 : 1.0;
    const oilShortage = (country.resources?.oil ?? 50) <= 0 ? 0.78 : 1.0;
    void DEFENSE_BUDGET_CONFIG;
    supplySum += army.supply * str;
    ammoSum += ammoVal * str;
    if (army.encircled) encircledStr += str;
    if (!isAttacker) entrenchmentSum += entrenchmentVal * str;

    const infPower =
      army.units.infantry *
      (isAttacker ? LAND_UNITS.infantry.attack : LAND_UNITS.infantry.defense) *
      ampTech(isAttacker ? mods.infantryAttack : mods.infantryDefense) *
      (1 + cmdInf);

    const motPower =
      army.units.motorized *
      (isAttacker ? LAND_UNITS.motorized.attack : LAND_UNITS.motorized.defense) *
      ampTech(isAttacker ? mods.infantryAttack : mods.infantryDefense) *
      (1 + cmdInf) *
      oilShortage;

    // Tank breakthrough vs infantry on open ground, countered by enemy AT & tough terrain
    const armorTerrainMod = isOpenArmorTerrain
      ? cfg.armorOpenTerrainMult
      : isBadArmorTerrain
        ? cfg.armorBadTerrainMult
        : 1.0;
    const lowAtBonus =
      enemyAtRatio < cfg.armorVsLowAtThreshold
        ? Math.min(
            cfg.armorVsLowAtBonusMax,
            ((cfg.armorVsLowAtThreshold - enemyAtRatio) / Math.max(0.01, cfg.armorVsLowAtThreshold)) *
              cfg.armorVsLowAtBonusMax
          )
        : 0;
    const armorVsAtPenalty = Math.max(
      cfg.armorVsAtPenaltyFloor,
      1 - enemyAtRatio * cfg.armorVsAtPenaltySlope
    );
    const tankBreakthroughMult = armorTerrainMod * armorVsAtPenalty * (1 + lowAtBonus);
    if (army.units.tank > 0 && isOpenArmorTerrain && enemyAtRatio < cfg.armorVsLowAtThreshold) {
      armorBreakthroughWeighted += army.units.tank * 24;
    }

    const tankPower =
      army.units.tank *
      (isAttacker ? LAND_UNITS.tank.attack : LAND_UNITS.tank.defense) *
      ampTech(isAttacker ? mods.tankAttack : mods.tankDefense) *
      (1 + cmdTank) *
      oilShortage *
      tankBreakthroughMult;

    // Anti-tank shines strongly against enemy tanks (rock-paper-scissors counter)
    const atMultiplier = 1 + Math.min(2.2, enemyHasTanks * 0.14);
    if (army.units.antitank > 0 && enemyHasTanks > 0) {
      atContributionWeighted += army.units.antitank * Math.min(45, enemyHasTanks * 6);
    }
    const atPower =
      army.units.antitank *
      (isAttacker ? LAND_UNITS.antitank.attack : LAND_UNITS.antitank.defense) *
      ampTech(mods.antitankPower) *
      atMultiplier;

    // Artillery deals heavy soft attack against infantry clusters + suppresses forts
    const artSoftMult = enemyInfRatio > 0.35 ? 1 + Math.min(0.6, enemyInfRatio * 0.62) : 1.0;
    if (army.units.artillery > 0 && (enemyInfRatio > 0.35 || (isAttacker && (provState?.buildings.military_base || 0) > 0))) {
      artContributionWeighted += army.units.artillery * 18;
    }
    const artPower =
      army.units.artillery *
      (isAttacker ? LAND_UNITS.artillery.attack : LAND_UNITS.artillery.defense) *
      ampTech(mods.artilleryPower) *
      artSoftMult;

    const aaPower = army.units.antiair * LAND_UNITS.antiair.defense * ampTech(mods.antiairPower);
    totalAaPower += army.units.antiair * LAND_UNITS.antiair.antiAir * ampTech(mods.antiairPower);

    // Combined arms doctrine synergy (infantry/motorized + armor + artillery)
    const hasInfCore = army.units.infantry + army.units.motorized >= Math.max(2, str * cfg.combinedArmsThreshold);
    const hasArmorArt = army.units.tank >= 1 && army.units.artillery >= 1;
    const hasPartialSupport = !hasArmorArt && (army.units.artillery >= 2 || army.units.tank >= 2);
    const armyCombinedBonus = hasInfCore
      ? hasArmorArt
        ? Math.min(cfg.combinedArmsMaxBonus, 0.1 + (mods.combinedArmsBonus || 0))
        : hasPartialSupport
          ? Math.min(cfg.combinedArmsMaxBonus, 0.04 + (mods.combinedArmsBonus || 0) * 0.5)
          : 0
      : 0;
    const combinedArmsMult = 1 + armyCombinedBonus;

    const armyBase = infPower + motPower + tankPower + atPower + artPower + aaPower;
    const cmdEffMult = mods.commandEfficiency || 1;
    const cmdPenaltyMult = 1 - (mods.commandPenalty || 0);
    const qualityProd =
      expFactor *
      moraleFactor *
      supplyFactor *
      ammoFactor *
      encircleFactor *
      entrenchMult *
      fatigueFactor *
      reorgFactor *
      planMult *
      postureMult *
      readinessFactor *
      defenseBudgetMult *
      bankruptMult *
      cmdEffMult *
      cmdPenaltyMult *
      combinedArmsMult;
    rawPower += armyBase * (1 + cmdGen) * Math.max(cfg.qualityPowerFloor, qualityProd);

    const avgTech =
      ((mods.infantryAttack + mods.infantryDefense + mods.tankAttack + mods.artilleryPower) / 4 - 1) * 100;
    techBonusSum += avgTech * str;
  }

  if (totalStrength <= 0) {
    return {
      power: 0,
      strength: 0,
      techBonusPct: 0,
      commanderBonusPct: 0,
      terrainBonusPct: 0,
      airSupportPct: 0,
      supplyPenaltyPct: 0,
      ammoPenaltyPct: 0,
      encirclementPenaltyPct: 0,
      entrenchmentBonusPct: 0,
      counterBreakdown: { antitankBonus: 0, artilleryBonus: 0, armorBreakthrough: 0, aaIntercept: 0 } as BattleCounterBreakdown,
      aaPowerRaw: 0,
    };
  }

  // Terrain & effective fortification (accounting for bombed buildings, artillery & armor breakthrough)
  let terrainMult = isAttacker ? terrain.attackMod : terrain.defenseMod;
  let artFortBreakPct = 0;
  if (!isAttacker && provState) {
    const effBase = getEffectiveBuildingLevel(provState, 'military_base');
    const fortBonus = effBase * cfg.fortBonusPerLevel;
    const armorBreak =
      provStatic.terrain !== 'mountain'
        ? Math.min(0.32, enemyHasTanks * 0.016) * cfg.fortArmorBreakthroughSuppression
        : 0;
    const suppressionFactor = Math.max(
      cfg.fortMinSuppressionFactor,
      1 - enemyArtilleryRatio * cfg.fortArtillerySuppressionSlope - armorBreak
    );
    const suppressedFort = fortBonus * suppressionFactor;
    terrainMult += suppressedFort;
    if (effBase > 0 && (enemyArtilleryRatio > 0.05 || armorBreak > 0.05)) {
      artFortBreakPct = Math.round((1 - suppressionFactor) * 100);
    }
  }

  // Air support vs enemy Radar & AA mitigation, plus ground penalty under hostile air supremacy
  const effRadar = provState ? getEffectiveBuildingLevel(provState, 'radar') : 0;
  const radarMitigation = !isAttacker ? 0 : Math.min(0.45, effRadar * 0.14);
  const aaMitigation = Math.min(0.75, totalAaPower / Math.max(80, enemyAirPower * 3.2 + 80));

  const ownAir = getRawAirContributionForSide(state, mapData, armyIds, provinceId);
  const airDenial = enemyAirPower > 0 ? Math.min(cfg.airDenialMax, enemyAirPower * cfg.airDenialSlope) : 0;
  const airRaw =
    (ownAir.groundPower * cfg.airGroundPowerScale + Math.min(0.24, ownAir.fighterPower * cfg.airFighterPowerScale)) *
    (1 - airDenial) *
    (1 - radarMitigation) *
    (1 - aaMitigation * 0.65);
  const airSuperiorityMult = 1 + Math.min(cfg.airSuperiorityMaxBonus, airRaw);
  const ownAirTotal = ownAir.groundPower + ownAir.fighterPower * 0.75;
  const airGap = Math.max(0, enemyAirPower - ownAirTotal * 1.15);
  const airInferiorityPenalty =
    airGap > 120
      ? Math.min(cfg.airInferiorityGroundPenaltyMax, ((airGap - 120) / 1400) * (1 - aaMitigation * 0.7))
      : 0;
  const airMult = airSuperiorityMult * (1 - airInferiorityPenalty);

  // Live tactical battle decision multiplier
  let tacticalMult = 1.0;
  if (options?.tacticalChoice === 'counterattack') tacticalMult = 1.28;
  else if (options?.tacticalChoice === 'hold_line') tacticalMult = isAttacker ? 1.1 : 1.15;
  else if (options?.tacticalChoice === 'tactical_retreat') tacticalMult = 0.82;

  // Lanchester concentration law (~N^1.32 effective combat power scaling)
  const lanchesterConc = Math.pow(Math.max(1, totalStrength / 10), cfg.lanchesterExponent);
  const finalPower = rawPower * terrainMult * airMult * tacticalMult * lanchesterConc;
  const avgSupply = supplySum / totalStrength;
  const avgAmmo = ammoSum / totalStrength;
  const aaInterceptPct = enemyAirPower > 0 ? Math.round(aaMitigation * 100) : 0;

  return {
    power: finalPower,
    strength: totalStrength,
    techBonusPct: Math.round(techBonusSum / totalStrength),
    commanderBonusPct: commanderCount > 0 ? Math.round((commanderBonusSum / totalStrength) * 100) : 0,
    terrainBonusPct: Math.round((terrainMult - 1) * 100),
    airSupportPct: Math.round((airMult - 1) * 100),
    supplyPenaltyPct: Math.round((1 - avgSupply / 100) * 100),
    ammoPenaltyPct: Math.round((1 - avgAmmo / 100) * 100),
    encirclementPenaltyPct: encircledStr > 0 ? Math.round((encircledStr / totalStrength) * 35) : 0,
    entrenchmentBonusPct: !isAttacker ? Math.round((entrenchmentSum / totalStrength) * 0.9) : 0,
    counterBreakdown: {
      antitankBonus: Math.round(Math.min(120, atContributionWeighted / totalStrength)),
      artilleryBonus: Math.round(Math.min(85, artContributionWeighted / totalStrength + artFortBreakPct * 0.35)),
      armorBreakthrough: Math.round(Math.min(80, armorBreakthroughWeighted / totalStrength)),
      aaIntercept: aaInterceptPct,
    } as BattleCounterBreakdown,
    aaPowerRaw: totalAaPower,
  };
}

function applyCasualtiesToArmies(
  state: GameState,
  armyIds: string[],
  totalLossK: number,
  lossAccumulator: ArmyComposition
): number {
  if (totalLossK <= 0) return 0;
  const activeArmies = armyIds
    .map((id) => state.armies[id])
    .filter((a) => a && getArmyTotal(a.units) > 0);
  const sumStr = activeArmies.reduce((acc, a) => acc + getArmyTotal(a.units), 0);
  if (sumStr <= 0) return 0;

  const unitTypes: LandUnitType[] = ['infantry', 'motorized', 'tank', 'antitank', 'artillery', 'antiair'];
  let remainingLoss = Math.min(sumStr, Math.max(1, Math.round(totalLossK)));
  let totalApplied = 0;

  for (const army of activeArmies) {
    if (remainingLoss <= 0) break;
    const armyStr = getArmyTotal(army.units);
    const rawShare = Math.max(1, Math.round((armyStr / sumStr) * remainingLoss));
    const cmdSpec = getCommanderData(army.countryId, army.commanderId);
    const cmdState = army.commanderId ? state.countries[army.countryId]?.commanders[army.commanderId] : null;
    const tMods = getCommanderTraitModifiers(getCommanderEffectiveTraits(cmdSpec as any, cmdState));
    const reducedShare =
      tMods.casualtyReduction > 0 && rawShare > 1
        ? Math.max(1, Math.round(rawShare * (1 - tMods.casualtyReduction)))
        : rawShare;
    let leftForArmy = Math.min(armyStr, reducedShare);

    while (leftForArmy > 0) {
      let deducted = false;
      for (const ut of unitTypes) {
        if (leftForArmy <= 0) break;
        if (army.units[ut] > 0) {
          army.units[ut] -= 1;
          lossAccumulator[ut] += 1;
          leftForArmy -= 1;
          remainingLoss -= 1;
          totalApplied += 1;
          deducted = true;
        }
      }
      if (!deducted) break;
    }

    const cmdBonus = army.commanderId ? 1.15 : 1.0;
    army.experience = Math.min(100, army.experience + 1.2 * cmdBonus);
    army.morale = Math.max(15, army.morale - 2.2);

    if (cmdState) {
      const xpGain = Math.max(4, Math.round(12 * (1 + tMods.xpMod)));
      cmdState.xp += xpGain;
      if (cmdState.xp >= cmdState.level * 100) {
        cmdState.xp -= cmdState.level * 100;
        cmdState.level = Math.min(10, cmdState.level + 1);
      }
    }
  }
  return totalApplied;
}

export function startOrJoinBattle(
  state: GameState,
  mapData: MapDataStatic,
  attackerArmy: Army,
  fromProvinceId: string,
  targetProvinceId: string
) {
  const defenderArmies = Object.values(state.armies).filter(
    (a) =>
      a.provinceId === targetProvinceId &&
      a.countryId !== attackerArmy.countryId &&
      getArmyTotal(a.units) > 0 &&
      getRelation(state.relations, attackerArmy.countryId, a.countryId).atWar
  );

  if (defenderArmies.length === 0) return null;

  const existing = Object.values(state.battles).find((b) => b.provinceId === targetProvinceId);
  if (existing) {
    const isAtkSide =
      existing.attackerCountryId === attackerArmy.countryId ||
      getRelation(state.relations, attackerArmy.countryId, existing.attackerCountryId).allied;
    const isDefSide =
      existing.defenderCountryId === attackerArmy.countryId ||
      getRelation(state.relations, attackerArmy.countryId, existing.defenderCountryId).allied;

    if (isAtkSide) {
      if (!existing.attacker.armyIds.includes(attackerArmy.id)) {
        existing.attacker.armyIds.push(attackerArmy.id);
        existing.attacker.initialStrength += getArmyTotal(attackerArmy.units);
      }
      attackerArmy.inBattleId = existing.id;
      attackerArmy.moveProgress = 0;
    } else if (isDefSide) {
      if (!existing.defender.armyIds.includes(attackerArmy.id)) {
        existing.defender.armyIds.push(attackerArmy.id);
        existing.defender.initialStrength += getArmyTotal(attackerArmy.units);
      }
      attackerArmy.inBattleId = existing.id;
      attackerArmy.moveProgress = 0;
    }
    return existing;
  }

  const defCountryId = defenderArmies[0].countryId;
  if (defCountryId === attackerArmy.countryId) return null;
  const battleId = `bat_${targetProvinceId}_${state.day}_${Math.random().toString(36).slice(2, 6)}`;
  const atkStrength = getArmyTotal(attackerArmy.units);
  const defStrength = defenderArmies.reduce((acc, a) => acc + getArmyTotal(a.units), 0);

  const atkCmd = attackerArmy.commanderId
    ? HISTORICAL_COMMANDERS.find((c) => c.id === attackerArmy.commanderId)?.name || 'Komutan'
    : null;
  const defWithCmd = defenderArmies.find((a) => a.commanderId);
  const defCmd = defWithCmd?.commanderId
    ? HISTORICAL_COMMANDERS.find((c) => c.id === defWithCmd.commanderId)?.name || 'Komutan'
    : null;

  const battle: Battle = {
    id: battleId,
    provinceId: targetProvinceId,
    fromProvinceId,
    attackerCountryId: attackerArmy.countryId,
    defenderCountryId: defCountryId,
    startDay: state.day,
    attacker: {
      countryId: attackerArmy.countryId,
      armyIds: [attackerArmy.id],
      initialStrength: atkStrength,
      currentStrength: atkStrength,
      casualties: emptyComp(),
      commanderName: atkCmd,
      modifiers: { techBonus: 0, commanderBonus: 0, terrainBonus: 0, airSupport: 0, supplyPenalty: 0 },
      counterBreakdown: { antitankBonus: 0, artilleryBonus: 0, armorBreakthrough: 0, aaIntercept: 0 },
    },
    defender: {
      countryId: defCountryId,
      armyIds: defenderArmies.map((a) => a.id),
      initialStrength: defStrength,
      currentStrength: defStrength,
      casualties: emptyComp(),
      commanderName: defCmd,
      modifiers: { techBonus: 0, commanderBonus: 0, terrainBonus: 0, airSupport: 0, supplyPenalty: 0 },
      counterBreakdown: { antitankBonus: 0, artilleryBonus: 0, armorBreakthrough: 0, aaIntercept: 0 },
    },
    progress: 50,
  };

  attackerArmy.inBattleId = battleId;
  attackerArmy.moveProgress = 0;
  for (const d of defenderArmies) {
    d.inBattleId = battleId;
    d.moveProgress = 0;
  }
  state.battles[battleId] = battle;

  const provName = mapData.provinces.find((p) => p.id === targetProvinceId)?.name || targetProvinceId;
  state.notifications.unshift({
    id: `notif_${Date.now()}_${Math.random()}`,
    day: state.day,
    type: 'war',
    importance: 'info',
    category: 'military',
    groupKey: 'military_summary',
    suppressId: 'battle_started',
    title: `${provName} Muharebesi Başladı`,
    message: `${getCountryDisplay(state, attackerArmy.countryId).name} (${atkStrength}K) ile ${getCountryDisplay(state, defCountryId).name} (${defStrength}K) çatışıyor.`,
  });
  if (state.notifications.length > 40) state.notifications.length = 40;

  return battle;
}

function getActiveChoice(
  state: GameState,
  battle: Battle,
  side: 'attacker' | 'defender'
): BattleTacticalChoice | undefined {
  const td = battle.tacticalDecision;
  if (!td) return undefined;
  const choice = side === 'attacker' ? td.attackerChoice : td.defenderChoice;
  const dayChosen = side === 'attacker' ? td.attackerDay : td.defenderDay;
  if (!choice || dayChosen === undefined) return undefined;
  if (state.day - dayChosen > 3) return undefined;
  return choice;
}

export function tickBattles(state: GameState, mapData: MapDataStatic) {
  for (const battleId of Object.keys(state.battles)) {
    const battle = state.battles[battleId];
    if (!battle) continue;

    battle.attacker.armyIds = battle.attacker.armyIds.filter(
      (id) => state.armies[id] && getArmyTotal(state.armies[id].units) > 0
    );
    battle.defender.armyIds = battle.defender.armyIds.filter(
      (id) => state.armies[id] && getArmyTotal(state.armies[id].units) > 0
    );

    const sumComp = (ids: string[], key: LandUnitType) =>
      ids.reduce((acc, id) => acc + (state.armies[id]?.units[key] || 0), 0);

    const atkTanks = sumComp(battle.attacker.armyIds, 'tank');
    const defTanks = sumComp(battle.defender.armyIds, 'tank');
    const atkStrNow = battle.attacker.armyIds.reduce(
      (acc, id) => acc + getArmyTotal(state.armies[id].units),
      0
    );
    const defStrNow = battle.defender.armyIds.reduce(
      (acc, id) => acc + getArmyTotal(state.armies[id].units),
      0
    );

    const atkArtRatio = atkStrNow > 0 ? sumComp(battle.attacker.armyIds, 'artillery') / atkStrNow : 0;
    const defArtRatio = defStrNow > 0 ? sumComp(battle.defender.armyIds, 'artillery') / defStrNow : 0;
    const atkInfRatio = atkStrNow > 0 ? (sumComp(battle.attacker.armyIds, 'infantry') + sumComp(battle.attacker.armyIds, 'motorized')) / atkStrNow : 0;
    const defInfRatio = defStrNow > 0 ? (sumComp(battle.defender.armyIds, 'infantry') + sumComp(battle.defender.armyIds, 'motorized')) / defStrNow : 0;
    const atkAtRatio = atkStrNow > 0 ? sumComp(battle.attacker.armyIds, 'antitank') / atkStrNow : 0;
    const defAtRatio = defStrNow > 0 ? sumComp(battle.defender.armyIds, 'antitank') / defStrNow : 0;

    const atkAir = getRawAirContributionForSide(state, mapData, battle.attacker.armyIds, battle.provinceId);
    const defAir = getRawAirContributionForSide(state, mapData, battle.defender.armyIds, battle.provinceId);

    const atkChoice = getActiveChoice(state, battle, 'attacker');
    const defChoice = getActiveChoice(state, battle, 'defender');

    const atkStats = calculateSidePower(
      state,
      mapData,
      battle.attacker.armyIds,
      true,
      battle.provinceId,
      defTanks,
      defArtRatio,
      defAir.totalAirPower,
      {
        enemyInfantryRatio: defInfRatio,
        enemyAntitankRatio: defAtRatio,
        tacticalChoice: atkChoice,
      }
    );
    const defStats = calculateSidePower(
      state,
      mapData,
      battle.defender.armyIds,
      false,
      battle.provinceId,
      atkTanks,
      atkArtRatio,
      atkAir.totalAirPower,
      {
        enemyInfantryRatio: atkInfRatio,
        enemyAntitankRatio: atkAtRatio,
        tacticalChoice: defChoice,
      }
    );

    battle.attacker.currentStrength = atkStats.strength;
    battle.defender.currentStrength = defStats.strength;
    battle.attacker.modifiers = {
      techBonus: atkStats.techBonusPct,
      commanderBonus: atkStats.commanderBonusPct,
      terrainBonus: atkStats.terrainBonusPct,
      airSupport: atkStats.airSupportPct,
      supplyPenalty: atkStats.supplyPenaltyPct,
    };
    battle.attacker.counterBreakdown = atkStats.counterBreakdown;
    battle.attacker.ammoPenalty = atkStats.ammoPenaltyPct;
    battle.attacker.encirclementPenalty = atkStats.encirclementPenaltyPct;
    battle.attacker.entrenchmentBonus = atkStats.entrenchmentBonusPct;
    battle.attacker.tacticalLabel = atkChoice ? TACTICAL_LABELS[atkChoice] : undefined;

    battle.defender.modifiers = {
      techBonus: defStats.techBonusPct,
      commanderBonus: defStats.commanderBonusPct,
      terrainBonus: defStats.terrainBonusPct,
      airSupport: defStats.airSupportPct,
      supplyPenalty: defStats.supplyPenaltyPct,
    };
    battle.defender.counterBreakdown = defStats.counterBreakdown;
    battle.defender.ammoPenalty = defStats.ammoPenaltyPct;
    battle.defender.encirclementPenalty = defStats.encirclementPenaltyPct;
    battle.defender.entrenchmentBonus = defStats.entrenchmentBonusPct;
    battle.defender.tacticalLabel = defChoice ? TACTICAL_LABELS[defChoice] : undefined;

    if (atkStats.strength <= 0 || defStats.strength <= 0) {
      resolveBattleEnd(
        state,
        mapData,
        battle,
        defStats.strength <= 0 ? battle.attackerCountryId : battle.defenderCountryId
      );
      continue;
    }

    // AA shoot-down of opposing air wings supporting this province
    const applyAaPlaneLoss = (enemySideIds: string[], aaPower: number) => {
      if (aaPower < 25) return;
      const sideCountries = new Set(enemySideIds.map((id) => state.armies[id]?.countryId).filter(Boolean));
      const killBudget = Math.min(3, Math.floor(aaPower / 32));
      if (killBudget <= 0) return;
      for (const wing of Object.values(state.airWings)) {
        if (sideCountries.has(wing.countryId) && wing.count > 0 && wing.mission !== 'idle' && wing.targetProvinceId === battle.provinceId) {
          wing.count = Math.max(0, wing.count - killBudget);
          break;
        }
      }
    };
    applyAaPlaneLoss(battle.attacker.armyIds, defStats.aaPowerRaw || 0);
    applyAaPlaneLoss(battle.defender.armyIds, atkStats.aaPowerRaw || 0);

    // Daily ammo consumption, battle fatigue accumulation & artillery entrenchment erosion
    for (const id of battle.attacker.armyIds) {
      const a = state.armies[id];
      if (!a) continue;
      const ammoDrain = 4 + (a.encircled ? 3 : 0) + (atkChoice === 'counterattack' ? 4 : 0);
      a.ammo = Math.max(0, (a.ammo ?? 100) - ammoDrain);
      const fatigueGain = 2.8 + (a.tacticalPlan === 'breakthrough' || atkChoice === 'counterattack' ? 1.4 : 0);
      a.fatigue = Math.min(100, +((a.fatigue ?? 0) + fatigueGain).toFixed(1));
      a.entrenchment = 0;
    }
    for (const id of battle.defender.armyIds) {
      const a = state.armies[id];
      if (!a) continue;
      const ammoDrain = 3.5 + (a.encircled ? 3 : 0) + (defChoice === 'counterattack' ? 4 : 0);
      a.ammo = Math.max(0, (a.ammo ?? 100) - ammoDrain);
      const fatigueGain = 2.2 + (defChoice === 'counterattack' ? 1.4 : 0);
      a.fatigue = Math.min(100, +((a.fatigue ?? 0) + fatigueGain).toFixed(1));
      if (atkArtRatio > 0.1) {
        a.entrenchment = Math.max(0, (a.entrenchment ?? 0) - 3);
      }
    }

    // Daily casualty exchange scaled by combat power superiority ratio + tactical choice risk/reward
    const totalPower = Math.max(1, atkStats.power + defStats.power);
    const atkShare = atkStats.power / totalPower;
    const defShare = defStats.power / totalPower;
    const powerRatio = atkStats.power / Math.max(1, defStats.power);
    const ratioFactor = Math.pow(Math.max(0.25, Math.min(4, powerRatio)), 0.72);

    const baseIntensity = Math.max(
      1,
      Math.min(10, Math.round((atkStats.strength + defStats.strength) * BALANCE_CONFIG.combat.casualtyBaseRate))
    );
    const rawDefLosses = Math.max(1, Math.round(baseIntensity * Math.min(2.6, 0.18 + atkShare * 1.75 * ratioFactor)));
    const rawAtkLosses = Math.max(
      1,
      Math.round(baseIntensity * Math.min(2.6, 0.24 + (defShare * 1.85) / Math.sqrt(ratioFactor)))
    );
    let defLosses = Math.max(1, Math.min(Math.max(2, Math.ceil(defStats.strength * 0.14)), rawDefLosses));
    let atkLosses = Math.max(1, Math.min(Math.max(2, Math.ceil(atkStats.strength * 0.12)), rawAtkLosses));

    const atkFeint = battle.attacker.armyIds.some((id) => state.armies[id]?.tacticalPlan === 'feint');
    const defFeint = battle.defender.armyIds.some((id) => state.armies[id]?.tacticalPlan === 'feint');
    if (atkFeint) atkLosses = Math.max(1, Math.round(atkLosses * 0.85));
    if (defFeint) defLosses = Math.max(1, Math.round(defLosses * 0.85));

    if (atkChoice === 'counterattack') {
      defLosses = Math.round(defLosses * 1.2);
      atkLosses = Math.round(atkLosses * 1.2);
    } else if (atkChoice === 'hold_line') {
      atkLosses = Math.max(1, Math.round(atkLosses * 0.75));
    } else if (atkChoice === 'tactical_retreat') {
      atkLosses = Math.max(1, Math.round(atkLosses * 0.58));
    }

    if (defChoice === 'counterattack') {
      atkLosses = Math.round(atkLosses * 1.18);
      defLosses = Math.round(defLosses * 1.18);
    } else if (defChoice === 'hold_line') {
      defLosses = Math.max(1, Math.round(defLosses * 0.75));
    } else if (defChoice === 'tactical_retreat') {
      defLosses = Math.max(1, Math.round(defLosses * 0.58));
    }

    const actualDefLosses = applyCasualtiesToArmies(state, battle.defender.armyIds, defLosses, battle.defender.casualties);
    const actualAtkLosses = applyCasualtiesToArmies(state, battle.attacker.armyIds, atkLosses, battle.attacker.casualties);

    const atkCountry = state.countries[battle.attackerCountryId];
    const defCountry = state.countries[battle.defenderCountryId];
    atkCountry.totalCasualtiesInflicted += actualDefLosses;
    atkCountry.totalCasualtiesTaken += actualAtkLosses;
    defCountry.totalCasualtiesInflicted += actualAtkLosses;
    defCountry.totalCasualtiesTaken += actualDefLosses;

    const warRelKey = relationKey(battle.attackerCountryId, battle.defenderCountryId);
    const warRel = state.relations[warRelKey];
    if (warRel) {
      if (warRel.countryA === battle.attackerCountryId) {
        warRel.casualtiesA = (warRel.casualtiesA || 0) + actualAtkLosses;
        warRel.casualtiesB = (warRel.casualtiesB || 0) + actualDefLosses;
      } else {
        warRel.casualtiesB = (warRel.casualtiesB || 0) + actualAtkLosses;
        warRel.casualtiesA = (warRel.casualtiesA || 0) + actualDefLosses;
      }
    }

    if (atkCountry.society) {
      const atkWwMult = CONSCRIPTION_LAW_CONFIG[atkCountry.policies?.conscriptionLaw || 'limited'].warWearinessMult;
      atkCountry.society.warWeariness = Math.min(100, atkCountry.society.warWeariness + actualAtkLosses * 0.14 * atkWwMult);
      atkCountry.society.population = Math.max(100, atkCountry.society.population - actualAtkLosses * 0.7);
    }
    if (defCountry.society) {
      const defWwMult = CONSCRIPTION_LAW_CONFIG[defCountry.policies?.conscriptionLaw || 'limited'].warWearinessMult;
      defCountry.society.warWeariness = Math.min(100, defCountry.society.warWeariness + actualDefLosses * 0.14 * defWwMult);
      defCountry.society.population = Math.max(100, defCountry.society.population - actualDefLosses * 0.7);
    }

    // Shift battle progress bar (with tactical swings and bounded operational variance)
    const cbCfg = BALANCE_CONFIG.combat;
    const opVariance = 0.86 + Math.random() * 0.28;
    let delta = Math.max(
      -cbCfg.progressStepMax,
      Math.min(cbCfg.progressStepMax, (atkShare - 0.5) * cbCfg.progressStepBase * 4.4 * opVariance)
    );
    if (atkChoice === 'counterattack') delta += 5;
    if (defChoice === 'counterattack') delta -= 5;
    if (atkChoice === 'tactical_retreat') delta -= 12;
    if (defChoice === 'tactical_retreat') delta += 12;
    battle.progress = Math.max(0, Math.min(100, battle.progress + delta));

    // Recompute strength after casualties
    const atkLeft = battle.attacker.armyIds.reduce(
      (acc, id) => acc + (state.armies[id] ? getArmyTotal(state.armies[id].units) : 0),
      0
    );
    const defLeft = battle.defender.armyIds.reduce(
      (acc, id) => acc + (state.armies[id] ? getArmyTotal(state.armies[id].units) : 0),
      0
    );
    battle.attacker.currentStrength = atkLeft;
    battle.defender.currentStrength = defLeft;

    if (defLeft <= 0 || battle.progress >= 98) {
      resolveBattleEnd(state, mapData, battle, battle.attackerCountryId);
    } else if (atkLeft <= 0 || battle.progress <= 2) {
      resolveBattleEnd(state, mapData, battle, battle.defenderCountryId);
    }
  }
}

function buildBattleReasons(
  battle: Battle,
  winnerCountryId: string
): string[] {
  const isAtkWin = winnerCountryId === battle.attackerCountryId;
  const win = isAtkWin ? battle.attacker : battle.defender;
  const lose = isAtkWin ? battle.defender : battle.attacker;
  const reasons: string[] = [];

  if (win.initialStrength > lose.initialStrength * 1.25) {
    reasons.push(`Sayısal ve ateş gücü üstünlüğü (${win.initialStrength}K vs ${lose.initialStrength}K).`);
  }
  if ((lose.encirclementPenalty || 0) >= 15 || (lose.modifiers.supplyPenalty || 0) >= 28 || (lose.ammoPenalty || 0) >= 28) {
    reasons.push('Kaybeden tarafın ikmal hattı zayıfladı / cephane ve kuşatma baskısı oluştu.');
  }
  if ((win.counterBreakdown?.antitankBonus || 0) >= 14) {
    reasons.push('Anti-tank bataryaları düşman zırhlı birliklerini ağır kayba uğrattı.');
  }
  if ((win.counterBreakdown?.armorBreakthrough || 0) >= 12) {
    reasons.push('Tank birlikleri açık arazide düşman savunmasını yardı.');
  }
  if ((win.counterBreakdown?.artilleryBonus || 0) >= 12) {
    reasons.push('Topçu ateşi düşman tahkimatlarını ve piyade hatlarını ezdi.');
  }
  if ((win.modifiers.airSupport || 0) >= 10) {
    reasons.push(`Yakın hava desteği ve hava üstünlüğü (+%${win.modifiers.airSupport}) cepheyi belirledi.`);
  }
  if ((win.counterBreakdown?.aaIntercept || 0) >= 20) {
    reasons.push('Uçaksavar savunması düşman hava akınlarını büyük ölçüde etkisizleştirdi.');
  }
  if (!isAtkWin && (win.modifiers.terrainBonus >= 15 || (win.entrenchmentBonus || 0) >= 10)) {
    reasons.push(`Arazi savunması ve siper tahkimatı (+%${win.modifiers.terrainBonus + (win.entrenchmentBonus || 0)}) saldırıyı kırdı.`);
  }
  if (win.modifiers.commanderBonus > lose.modifiers.commanderBonus + 6 && win.commanderName) {
    reasons.push(`${win.commanderName} komutasındaki birlikler üstün taktik sevk uyguladı.`);
  }
  if (win.tacticalLabel) {
    reasons.push(`"${win.tacticalLabel}" muharebe içi taktik kararı sonucu hızlandırdı.`);
  }
  if (reasons.length === 0) {
    reasons.push('Daha yüksek birlik morali, muharebe hazırlığı ve düzenli ateş değişimi zaferi getirdi.');
  }
  return reasons.slice(0, 4);
}

function resolveBattleEnd(
  state: GameState,
  mapData: MapDataStatic,
  battle: Battle,
  winnerCountryId: string
) {
  const provStatic = mapData.provinces.find((p) => p.id === battle.provinceId);
  const provName = provStatic?.name || battle.provinceId;
  const reasons = buildBattleReasons(battle, winnerCountryId);

  // Snapshot participating commanders and tank counts before wiped armies are removed
  const atkCommanders: { countryId: string; commanderId: string }[] = [];
  const defCommanders: { countryId: string; commanderId: string }[] = [];
  let atkTankTotal = 0;
  let defTankTotal = 0;
  for (const aid of battle.attacker.armyIds) {
    const a = state.armies[aid];
    if (!a) continue;
    atkTankTotal += a.units.tank || 0;
    if (a.commanderId) atkCommanders.push({ countryId: a.countryId, commanderId: a.commanderId });
  }
  for (const aid of battle.defender.armyIds) {
    const a = state.armies[aid];
    if (!a) continue;
    defTankTotal += a.units.tank || 0;
    if (a.commanderId) defCommanders.push({ countryId: a.countryId, commanderId: a.commanderId });
  }

  // Release all participating armies from battle lock
  for (const id of [...battle.attacker.armyIds, ...battle.defender.armyIds]) {
    const army = state.armies[id];
    if (!army) continue;
    army.inBattleId = null;
    if (getArmyTotal(army.units) <= 0) {
      if (army.commanderId && state.countries[army.countryId]?.commanders[army.commanderId]) {
        state.countries[army.countryId].commanders[army.commanderId].assignedArmyId = null;
      }
      delete state.armies[id];
    }
  }

  if (winnerCountryId === battle.attackerCountryId) {
    for (const defId of battle.defender.armyIds) {
      const defArmy = state.armies[defId];
      if (!defArmy) continue;
      const retreatProv = provStatic?.neighbors.find(
        (nb) => state.provinces[nb]?.controllerId === defArmy.countryId
      );
      if (retreatProv) {
        defArmy.provinceId = retreatProv;
        defArmy.path = [];
        defArmy.moveProgress = 0;
        defArmy.morale = Math.max(20, +(defArmy.morale - 22).toFixed(1));
        defArmy.reorgDays = defArmy.morale < 35 ? 4 : 3;
        defArmy.entrenchment = 0;
        const dStr = getArmyTotal(defArmy.units);
        if (dStr > 3 && battle.progress >= 80) {
          applyCasualtiesToArmies(state, [defId], Math.max(1, Math.round(dStr * 0.08)), battle.defender.casualties);
        }
      } else {
        if (defArmy.commanderId && state.countries[defArmy.countryId]?.commanders[defArmy.commanderId]) {
          state.countries[defArmy.countryId].commanders[defArmy.commanderId].assignedArmyId = null;
        }
        delete state.armies[defId];
      }
    }

    for (const atkId of battle.attacker.armyIds) {
      const atkArmy = state.armies[atkId];
      if (!atkArmy) continue;
      atkArmy.provinceId = battle.provinceId;
      atkArmy.moveProgress = 0;
      atkArmy.isRetreating = false;
      atkArmy.reorgDays = 0;
      atkArmy.morale = Math.min(100, +(atkArmy.morale + 6).toFixed(1));
      atkArmy.entrenchment = 0;
      if (atkArmy.path[0] === battle.provinceId) {
        atkArmy.path.shift();
      }
    }

    const contestedProv = state.provinces[battle.provinceId];
    if (contestedProv && contestedProv.controllerId !== battle.attackerCountryId) {
      contestedProv.occupationTargetId = battle.attackerCountryId;
      contestedProv.occupationProgress = Math.max(contestedProv.occupationProgress || 0, 62);
    }
    autoMergeStationaryArmies(state, battle.attackerCountryId, battle.provinceId);
  } else {
    for (const defId of battle.defender.armyIds) {
      const defArmy = state.armies[defId];
      if (!defArmy) continue;
      defArmy.morale = Math.min(100, +(defArmy.morale + 5).toFixed(1));
      defArmy.reorgDays = 0;
    }
    for (const atkId of battle.attacker.armyIds) {
      const atkArmy = state.armies[atkId];
      if (!atkArmy) continue;
      if (atkArmy.provinceId === battle.provinceId) {
        const retreatProv = provStatic?.neighbors.find(
          (nb) => state.provinces[nb]?.controllerId === atkArmy.countryId
        );
        if (retreatProv) {
          atkArmy.provinceId = retreatProv;
          atkArmy.isRetreating = true;
        }
      }
      atkArmy.morale = Math.max(20, +(atkArmy.morale - 20).toFixed(1));
      atkArmy.reorgDays = atkArmy.morale < 35 ? 4 : 3;
      const aStr = getArmyTotal(atkArmy.units);
      if (aStr > 3 && battle.progress <= 20) {
        applyCasualtiesToArmies(state, [atkId], Math.max(1, Math.round(aStr * 0.08)), battle.attacker.casualties);
      }
      atkArmy.path = [];
      atkArmy.moveProgress = 0;
    }
  }

  const atkLosses = getArmyTotal(battle.attacker.casualties);
  const defLosses = getArmyTotal(battle.defender.casualties);

  // Commander Story & Trait Evolution on Battle Victory / Defeat
  const isAtkWinner = winnerCountryId === battle.attackerCountryId;
  const winCmds = isAtkWinner ? atkCommanders : defCommanders;
  const loseCmds = isAtkWinner ? defCommanders : atkCommanders;
  const winLosses = isAtkWinner ? atkLosses : defLosses;
  const loseLosses = isAtkWinner ? defLosses : atkLosses;
  const winTankTotal = isAtkWinner ? atkTankTotal : defTankTotal;

  const seenWin = new Set<string>();
  for (const { countryId, commanderId } of winCmds) {
    const key = `${countryId}:${commanderId}`;
    if (seenWin.has(key)) continue;
    seenWin.add(key);
    const cs = state.countries[countryId]?.commanders[commanderId];
    if (!cs) continue;
    const cmdSpec = getCommanderData(countryId, commanderId);
    cs.battlesWon = (cs.battlesWon || 0) + 1;
    cs.traits = getCommanderEffectiveTraits(cmdSpec as any, cs);

    if (cs.traits.includes('disgraced')) {
      cs.traits = cs.traits.filter((t) => t !== 'disgraced');
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_redeem_${state.day}_${commanderId}`,
          day: state.day,
          type: 'info',
          title: `${cmdSpec?.name || 'Komutan'} İtibarını Geri Kazandı`,
          message: `${provName} zaferiyle Gözden Düşmüş niteliği silindi.`,
        });
      }
    }
    if (cs.battlesWon >= 3 && !cs.traits.includes('war_hero')) {
      cs.traits = [...cs.traits, 'war_hero'];
      pushCombatNews(state, {
        category: 'war',
        headline: `${cmdSpec?.name || 'Cephe Komutanı'} "Savaş Kahramanı" İlan Edildi`,
        detail: `${getCountryDisplay(state, countryId).name} komutanı ${provName} zaferiyle 3. muharebe galibiyetine ulaştı.`,
        primaryCountryId: countryId,
      });
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_hero_${state.day}_${commanderId}`,
          day: state.day,
          type: 'info',
          title: `Yeni Komutan Özelliği: ${COMMANDER_TRAIT_META.war_hero.name}`,
          message: `${cmdSpec?.name || 'Komutan'} zaferleriyle "Savaş Kahramanı" unvanını kazandı!`,
        });
      }
    } else if (winTankTotal >= 5 && !cs.traits.includes('armored_ace')) {
      cs.traits = [...cs.traits, 'armored_ace'];
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_armor_${state.day}_${commanderId}`,
          day: state.day,
          type: 'info',
          title: `Yeni Komutan Özelliği: ${COMMANDER_TRAIT_META.armored_ace.name}`,
          message: `${cmdSpec?.name || 'Komutan'}, ${provName} zırhlı yarma harekâtıyla "Zırhlı Ustası" unvanını kazandı.`,
        });
      }
    } else if (
      !isAtkWinner &&
      winLosses < loseLosses * 0.7 &&
      !cs.traits.includes('cautious') &&
      !cs.traits.includes('brave')
    ) {
      cs.traits = [...cs.traits, 'cautious'];
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_cautious_${state.day}_${commanderId}`,
          day: state.day,
          type: 'info',
          title: `Yeni Komutan Özelliği: ${COMMANDER_TRAIT_META.cautious.name}`,
          message: `${cmdSpec?.name || 'Komutan'} az kayıplı savunma başarısıyla "Temkinli" niteliğini kazandı.`,
        });
      }
    } else if (
      isAtkWinner &&
      winLosses < loseLosses * 0.75 &&
      !cs.traits.includes('brave') &&
      !cs.traits.includes('cautious')
    ) {
      cs.traits = [...cs.traits, 'brave'];
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_brave_${state.day}_${commanderId}`,
          day: state.day,
          type: 'info',
          title: `Yeni Komutan Özelliği: ${COMMANDER_TRAIT_META.brave.name}`,
          message: `${cmdSpec?.name || 'Komutan'} kararlı taarruzuyla "Cesur" niteliğini kazandı.`,
        });
      }
    }
  }

  const seenLose = new Set<string>();
  for (const { countryId, commanderId } of loseCmds) {
    const key = `${countryId}:${commanderId}`;
    if (seenLose.has(key)) continue;
    seenLose.add(key);
    const cs = state.countries[countryId]?.commanders[commanderId];
    if (!cs) continue;
    const cmdSpec = getCommanderData(countryId, commanderId);
    cs.battlesLost = (cs.battlesLost || 0) + 1;
    cs.traits = getCommanderEffectiveTraits(cmdSpec as any, cs);

    if (loseLosses > winLosses * 1.4 && loseLosses >= 5 && cs.traits.includes('brave')) {
      cs.traits = cs.traits.filter((t) => t !== 'brave');
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_unbrave_${state.day}_${commanderId}`,
          day: state.day,
          type: 'war',
          title: `${cmdSpec?.name || 'Komutan'} Cephe Sarsıntısı Yaşadı`,
          message: `${provName} ağır kayıpları nedeniyle "Cesur" niteliğini kaybetti.`,
        });
      }
    }
    if (cs.battlesLost >= 2 && !cs.traits.includes('scarred')) {
      cs.traits = [...cs.traits, 'scarred'];
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_scarred_${state.day}_${commanderId}`,
          day: state.day,
          type: 'war',
          title: `Komutan Özelliği: ${COMMANDER_TRAIT_META.scarred.name}`,
          message: `${cmdSpec?.name || 'Komutan'} art arda yaşanan kayıplar sonrası "Savaş Yaralı" oldu.`,
        });
      }
    }
    if (cs.battlesLost >= 3 && !cs.traits.includes('disgraced')) {
      cs.traits = cs.traits.filter((t) => t !== 'popular');
      cs.traits.push('disgraced');
      pushCombatNews(state, {
        category: 'war',
        headline: `${cmdSpec?.name || 'Komutan'} Ağır Yenilgi Sonrası Gözden Düştü`,
        detail: `${getCountryDisplay(state, countryId).name} cephesindeki ${provName} bozgunu kurmay kadroda sarsıntı yarattı.`,
        primaryCountryId: countryId,
      });
      if (state.countries[countryId]?.isHuman) {
        state.notifications.unshift({
          id: `notif_cmd_disgraced_${state.day}_${commanderId}`,
          day: state.day,
          type: 'war',
          title: `Komutan Özelliği Kaybı & ${COMMANDER_TRAIT_META.disgraced.name}`,
          message: `${cmdSpec?.name || 'Komutan'} 3. yenilgiyle "Gözden Düşmüş" sayıldı; yeni zaferlerle itibarını geri kazanabilir.`,
        });
      }
    }
  }

  const warRel = state.relations[relationKey(battle.attackerCountryId, battle.defenderCountryId)];
  if (warRel) {
    if (warRel.countryA === winnerCountryId) {
      warRel.battlesWonA = (warRel.battlesWonA || 0) + 1;
    } else if (warRel.countryB === winnerCountryId) {
      warRel.battlesWonB = (warRel.battlesWonB || 0) + 1;
    }
  }

  state.battleHistory.unshift({
    id: battle.id,
    provinceId: battle.provinceId,
    provinceName: provName,
    attackerCountryId: battle.attackerCountryId,
    defenderCountryId: battle.defenderCountryId,
    winnerCountryId,
    attackerLosses: atkLosses,
    defenderLosses: defLosses,
    day: state.day,
    durationDays: Math.max(1, state.day - battle.startDay),
    attackerInitial: battle.attacker.initialStrength,
    defenderInitial: battle.defender.initialStrength,
    attackerCasualtiesByUnit: { ...battle.attacker.casualties },
    defenderCasualtiesByUnit: { ...battle.defender.casualties },
    reasons,
  });
  if (state.battleHistory.length > 50) state.battleHistory.length = 50;

  delete state.battles[battle.id];
}

export function captureProvince(
  state: GameState,
  mapData: MapDataStatic,
  provinceId: string,
  newControllerId: string,
  transferOwnership = false
) {
  const prov = state.provinces[provinceId];
  if (!prov) return;
  if (prov.controllerId === newControllerId && (!transferOwnership || prov.ownerId === newControllerId)) {
    return;
  }

  const prevControllerId = prov.controllerId;
  const legalOwnerId = prov.ownerId;
  prov.controllerId = newControllerId;
  prov.occupationTargetId = null;
  prov.occupationProgress = 0;

  if (transferOwnership) {
    prov.ownerId = newControllerId;
    prov.resistance = 0;
    prov.occupiedSinceDay = undefined;
  } else if (newControllerId === legalOwnerId) {
    prov.resistance = 0;
    prov.occupiedSinceDay = undefined;
  } else {
    prov.occupiedSinceDay = state.day;
    prov.resistance = Math.max(prov.resistance || 0, 12);
  }

  const attacker = state.countries[newControllerId];
  const prevController = state.countries[prevControllerId];
  if (attacker && prevControllerId !== newControllerId) {
    attacker.provincesCaptured += 1;
  }

  const provName = mapData.provinces.find((p) => p.id === provinceId)?.name || provinceId;
  const prevDisplay = getCountryDisplay(state, prevControllerId);
  const atkDisplay = getCountryDisplay(state, newControllerId);
  const legalOwnerDisplay = getCountryDisplay(state, legalOwnerId);

  // Check if a fallen capital was liberated back by its legal owner
  if (
    !transferOwnership &&
    newControllerId === legalOwnerId &&
    attacker &&
    legalOwnerDisplay.capitalProvinceId === provinceId &&
    attacker.capitalFallen
  ) {
    attacker.capitalFallen = false;
    attacker.exileGovernment = false;
    attacker.capitalRelocation = null;
    if (attacker.politics) {
      attacker.politics.stability = Math.min(100, +(attacker.politics.stability + 8).toFixed(1));
    }
    state.notifications.unshift({
      id: `notif_cap_lib_${Date.now()}_${Math.random()}`,
      day: state.day,
      type: 'conquest',
      title: `Başkent Kurtarıldı: ${provName}!`,
      message: `${atkDisplay.name} başkenti geri aldı; komuta ve üretim cezaları kalktı.`,
    });
    pushCombatNews(state, {
      category: 'war',
      headline: `${atkDisplay.name} Başkenti ${provName} Şehri Kurtarıldı`,
      detail: 'Ulusal hükûmet merkeze dönerek komuta düzenini yeniden sağladı.',
      primaryCountryId: newControllerId,
    });
    if (state.notifications.length > 40) state.notifications.length = 40;
    return;
  }

  // Capital Occupation = Shock & Exile Mechanics (NOT instant country deletion!)
  const isCapitalFall =
    !transferOwnership &&
    prevController &&
    !prevController.eliminated &&
    prevDisplay.capitalProvinceId === provinceId &&
    prevControllerId !== newControllerId;

  if (isCapitalFall && prevController) {
    prevController.capitalFallen = true;
    prevController.capitalRelocation = null;
    if (prevController.politics) {
      prevController.politics.stability = Math.max(5, +(prevController.politics.stability - 18).toFixed(1));
      prevController.politics.rulingSupport = Math.max(10, +(prevController.politics.rulingSupport - 14).toFixed(1));
    }
    if (prevController.society) {
      prevController.society.warWeariness = Math.min(100, +(prevController.society.warWeariness + 14).toFixed(1));
    }
    for (const a of Object.values(state.armies)) {
      if (a.countryId === prevControllerId) {
        a.morale = Math.max(15, +(a.morale - 18).toFixed(1));
        a.readiness = Math.max(20, (a.readiness ?? 85) - 12);
      }
    }

    const remainingControlled = Object.values(state.provinces).filter(
      (p) => p.controllerId === prevControllerId
    ).length;

    if (remainingControlled === 0) {
      const hasFightingAlly = Object.values(state.relations).some((r) => {
        if (!r.allied) return false;
        const allyId = r.countryA === prevControllerId ? r.countryB : r.countryB === prevControllerId ? r.countryA : null;
        return Boolean(
          allyId &&
            !state.countries[allyId]?.eliminated &&
            Object.values(state.provinces).some((p) => p.controllerId === allyId)
        );
      });
      if (hasFightingAlly) {
        prevController.exileGovernment = true;
      }
    }

    state.notifications.unshift({
      id: `notif_cap_fall_${Date.now()}_${Math.random()}`,
      day: state.day,
      type: 'conquest',
      importance: 'critical',
      category: 'military',
      relatedCountryId: prevControllerId,
      title: `Başkent İşgal Edildi: ${provName}!`,
      message: `${prevDisplay.name} başkenti ${atkDisplay.name} tarafından işgal edildi! İstikrar ve üretim ağır darbe aldı; hükümet yeni başkent seçebilir.`,
    });
    pushCombatNews(state, {
      category: 'war',
      headline: `${prevDisplay.name} Başkenti ${provName} Düştü!`,
      detail: `${atkDisplay.name} birlikleri başkent kontrolünü ele geçirdi.`,
      primaryCountryId: newControllerId,
      secondaryCountryId: prevControllerId,
    });
    if (state.notifications.length > 40) state.notifications.length = 40;
    return;
  }

  // Check if previous controller lost all controlled provinces
  if (prevController && !prevController.eliminated) {
    const remainingControlled = Object.values(state.provinces).filter(
      (p) => p.controllerId === prevControllerId
    ).length;
    if (remainingControlled === 0) {
      const hasFightingAlly = Object.values(state.relations).some((r) => {
        if (!r.allied) return false;
        const allyId = r.countryA === prevControllerId ? r.countryB : r.countryB === prevControllerId ? r.countryA : null;
        return Boolean(
          allyId &&
            !state.countries[allyId]?.eliminated &&
            Object.values(state.provinces).some((p) => p.controllerId === allyId)
        );
      });
      if (hasFightingAlly) {
        prevController.exileGovernment = true;
        prevController.capitalFallen = true;
        state.notifications.unshift({
          id: `notif_exile_${Date.now()}_${Math.random()}`,
          day: state.day,
          type: 'conquest',
          title: `${prevDisplay.name} Sürgün Hükümetine Çekildi`,
          message: 'Tüm toprakları işgal edildi ancak müttefik cephesinden direnişi sürdürüyor.',
        });
      } else if (transferOwnership) {
        // Truly lost all owned land in peace treaty
        prevController.eliminated = true;
        prevController.vassalOfId = null;
        for (const c of Object.values(state.countries)) {
          if (c.vassalOfId === prevControllerId) c.vassalOfId = null;
        }
        for (const a of Object.values(state.armies)) {
          if (a.countryId === prevControllerId) delete state.armies[a.id];
        }
        for (const f of Object.values(state.fleets)) {
          if (f.countryId === prevControllerId) delete state.fleets[f.id];
        }
        for (const w of Object.values(state.airWings)) {
          if (w.countryId === prevControllerId) delete state.airWings[w.id];
        }
      }
      if (state.notifications.length > 40) state.notifications.length = 40;
    }
  }

  state.notifications.unshift({
    id: `notif_cap_${Date.now()}_${Math.random()}`,
    day: state.day,
    type: 'conquest',
    importance: 'info',
    category: 'military',
    groupKey: 'military_summary',
    suppressId: 'province_captured',
    title: transferOwnership ? `${provName} İlhak Edildi` : `${provName} İşgal Altında`,
    message: transferOwnership
      ? `${atkDisplay.name} antlaşmayla mülkiyeti devraldı.`
      : `${atkDisplay.name} fiilî kontrolü aldı (mülkiyet hâlâ ${legalOwnerDisplay.name} üzerinde).`,
  });
  if (state.notifications.length > 40) state.notifications.length = 40;
}

export function retreatArmyFromBattle(
  state: GameState,
  mapData: MapDataStatic,
  armyId: string,
  preferredTargetId?: string
): boolean {
  const army = state.armies[armyId];
  if (!army || !army.inBattleId) return false;
  const battle = state.battles[army.inBattleId];
  if (!battle) {
    army.inBattleId = null;
    return false;
  }

  const provStatic = mapData.provinces.find((p) => p.id === battle.provinceId);
  const canRetreatTo = (pid: string | undefined) => {
    if (!pid || pid === battle.provinceId) return false;
    const ps = state.provinces[pid];
    if (!ps) return false;
    if (ps.controllerId === army.countryId) return true;
    return getRelation(state.relations, army.countryId, ps.controllerId).allied;
  };

  let retreatProv: string | undefined;
  if (preferredTargetId && provStatic?.neighbors.includes(preferredTargetId) && canRetreatTo(preferredTargetId)) {
    retreatProv = preferredTargetId;
  } else if (army.countryId === battle.attackerCountryId && canRetreatTo(battle.fromProvinceId)) {
    retreatProv = battle.fromProvinceId;
  } else if (canRetreatTo(army.provinceId)) {
    retreatProv = army.provinceId;
  } else {
    retreatProv = provStatic?.neighbors.find((nb) => canRetreatTo(nb));
  }

  if (!retreatProv) return false;

  battle.attacker.armyIds = battle.attacker.armyIds.filter((id) => id !== armyId);
  battle.defender.armyIds = battle.defender.armyIds.filter((id) => id !== armyId);

  army.inBattleId = null;
  army.isRetreating = true;
  army.provinceId = retreatProv;
  army.path = [];
  army.moveProgress = 0;
  army.morale = Math.max(15, army.morale - 12);

  if (battle.attacker.armyIds.length === 0) {
    resolveBattleEnd(state, mapData, battle, battle.defenderCountryId);
  } else if (battle.defender.armyIds.length === 0) {
    resolveBattleEnd(state, mapData, battle, battle.attackerCountryId);
  }
  return true;
}

export function tickOccupations(state: GameState, mapData: MapDataStatic) {
  const armiesByProv: Record<string, Army[]> = {};
  for (const army of Object.values(state.armies)) {
    if (army.inBattleId || army.isRetreating || getArmyTotal(army.units) <= 0) continue;
    if (!armiesByProv[army.provinceId]) armiesByProv[army.provinceId] = [];
    armiesByProv[army.provinceId].push(army);
  }

  for (const prov of Object.values(state.provinces)) {
    if (state.countries[prov.controllerId]?.eliminated) continue;
    const mp = mapData.provinces.find((p) => p.id === prov.id);
    if (!mp) continue;

    // If an active battle is raging here, pause passive occupation decay/progress until battle concludes
    const activeBattleHere = Object.values(state.battles).some((b) => b.provinceId === prov.id);
    if (activeBattleHere) continue;

    const occupyingArmies = (armiesByProv[prov.id] || []).filter(
      (a) =>
        a.countryId !== prov.controllerId &&
        getRelation(state.relations, a.countryId, prov.controllerId).atWar
    );

    if (occupyingArmies.length === 0) {
      if ((prov.occupationProgress || 0) > 0) {
        prov.occupationProgress = Math.max(0, (prov.occupationProgress || 0) - 20);
        if (prov.occupationProgress === 0) prov.occupationTargetId = null;
      } else if (prov.occupationTargetId) {
        prov.occupationTargetId = null;
      }
      continue;
    }

    // Group by strongest occupier country
    const leadArmy = [...occupyingArmies].sort((a, b) => getArmyTotal(b.units) - getArmyTotal(a.units))[0];
    const occupierId = leadArmy.countryId;
    const sameSide = occupyingArmies.filter(
      (a) => a.countryId === occupierId || getRelation(state.relations, a.countryId, occupierId).allied
    );

    let totalStr = 0;
    let mobileUnits = 0;
    let supplySum = 0;
    for (const a of sameSide) {
      const s = getArmyTotal(a.units);
      totalStr += s;
      mobileUnits += a.units.tank + a.units.motorized + a.units.artillery * 0.6;
      supplySum += a.supply * s;
    }

    // Anti-empty-land-rush: strategic hubs & fortified cities require minimal occupation strength
    const vp = getProvinceStrategicValue(state, mapData, prov.id);
    const effFort = getEffectiveBuildingLevel(prov, 'military_base');
    const minOccupyStr = vp >= 4 && effFort >= 2 ? 3 : vp >= 2 || effFort >= 1 ? 2 : 1;
    if (totalStr < minOccupyStr) {
      if ((prov.occupationProgress || 0) > 0) {
        prov.occupationProgress = Math.max(0, (prov.occupationProgress || 0) - 5);
        if (prov.occupationProgress === 0) prov.occupationTargetId = null;
      }
      continue;
    }

    const avgSupply = totalStr > 0 ? supplySum / totalStr : 60;
    const supplyFactor = 0.58 + (avgSupply / 100) * 0.42;
    const terrainMod = TERRAIN_MODIFIERS[mp.terrain];
    const vpDrag = Math.max(0, vp - 1) * 0.14;
    const defenseDrag = 1 + Math.max(0, terrainMod.defenseMod - 1) * 0.65 + effFort * 0.28 + vpDrag;

    const airSupport = Object.values(state.airWings).some(
      (w) =>
        w.countryId === occupierId &&
        w.count > 0 &&
        w.mission !== 'idle' &&
        (w.targetProvinceId === prov.id || mp.neighbors.includes(w.provinceId))
    )
      ? 10
      : 0;

    const rawDaily = 16 + Math.min(18, totalStr * 0.9) + Math.min(14, mobileUnits * 1.4) + airSupport * 0.7;
    const dailyGain = Math.max(10, Math.min(40, Math.round((rawDaily * supplyFactor) / defenseDrag)));

    if (prov.occupationTargetId && prov.occupationTargetId !== occupierId) {
      prov.occupationProgress = 0;
    }
    prov.occupationTargetId = occupierId;
    prov.occupationProgress = Math.min(100, (prov.occupationProgress || 0) + dailyGain);

    if (prov.occupationProgress >= 100) {
      captureProvince(state, mapData, prov.id, occupierId, false);
      autoMergeStationaryArmies(state, occupierId, prov.id);
    }
  }

  // Resistance & Partisan Uprising tick on all occupied provinces (controllerId !== ownerId)
  for (const prov of Object.values(state.provinces)) {
    if (prov.controllerId === prov.ownerId) {
      if ((prov.resistance || 0) > 0) prov.resistance = 0;
      continue;
    }

    const activeBattleHere = Object.values(state.battles).some((b) => b.provinceId === prov.id);
    if (activeBattleHere) continue;

    const legalOwner = state.countries[prov.ownerId];
    if (!legalOwner || legalOwner.eliminated) {
      if ((prov.resistance || 0) > 0) {
        prov.resistance = Math.max(0, +((prov.resistance || 0) - 0.5).toFixed(1));
      }
      continue;
    }

    const mp = mapData.provinces.find((p) => p.id === prov.id);
    const provName = mp?.name || prov.id;
    const summary = getProvinceResistanceSummary(state, mapData, prov.id);
    prov.resistance = Math.max(0, Math.min(100, +((prov.resistance || 0) + summary.dailyDelta).toFixed(1)));

    if (prov.resistance >= 78) {
      const revoltChance = prov.resistance >= 95 ? 0.55 : prov.resistance >= 86 ? 0.28 : 0.12;
      if (Math.random() < revoltChance) {
        if (summary.garrisonStrength <= 0) {
          const occupierDisp = getCountryDisplay(state, prov.controllerId);
          const ownerDisp = getCountryDisplay(state, prov.ownerId);
          prov.controllerId = prov.ownerId;
          prov.resistance = 0;
          prov.occupiedSinceDay = undefined;
          prov.occupationTargetId = null;
          prov.occupationProgress = 0;

          if (!legalOwner.eliminated) {
            const militiaId = `partisan_${prov.id}_${state.day}_${Math.random().toString(36).slice(2, 5)}`;
            state.armies[militiaId] = {
              id: militiaId,
              name: `${provName} Partizanları`,
              countryId: prov.ownerId,
              provinceId: prov.id,
              units: { infantry: 2, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
              commanderId: null,
              experience: 10,
              morale: 85,
              supply: 75,
              readiness: 80,
              path: [],
              moveProgress: 0,
              inBattleId: null,
              isRetreating: false,
            };
          }

          state.notifications.unshift({
            id: `notif_revolt_lib_${state.day}_${prov.id}`,
            day: state.day,
            type: 'war',
            title: `İsyan! ${provName} Kurtarıldı`,
            message: `Garnizon bırakılmadığı için partizanlar ${occupierDisp.name} işgalini kırdı ve toprağı ${ownerDisp.name} kontrolüne geri verdi.`,
          });
          if (state.notifications.length > 40) state.notifications.length = 40;
        } else {
          const garrisons = Object.values(state.armies).filter(
            (a) =>
              a.provinceId === prov.id &&
              !a.inBattleId &&
              (a.countryId === prov.controllerId ||
                getRelation(state.relations, a.countryId, prov.controllerId).allied) &&
              getArmyTotal(a.units) > 0
          );
          const targetArmy = garrisons[0];
          if (targetArmy) {
            if (targetArmy.units.infantry > 1) targetArmy.units.infantry -= 1;
            else if (targetArmy.units.motorized > 1) targetArmy.units.motorized -= 1;
            targetArmy.morale = Math.max(20, +(targetArmy.morale - 8).toFixed(1));
          }
          prov.resistance = Math.max(20, +(prov.resistance - 28).toFixed(1));
          state.notifications.unshift({
            id: `notif_revolt_clash_${state.day}_${prov.id}`,
            day: state.day,
            type: 'war',
            title: `${provName} Partizan Çatışması`,
            message: 'İşgal bölgesindeki ayaklanma garnizon tarafından bastırıldı; birlikler kayıp verdi.',
          });
          if (state.notifications.length > 40) state.notifications.length = 40;
        }
      }
    }
  }
}
