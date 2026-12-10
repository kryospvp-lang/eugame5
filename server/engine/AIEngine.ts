import type {
  ClientAction,
  FrontlineOrder,
  GameState,
  LandUnitType,
  MapDataStatic,
} from '../../src/shared/types.ts';
import { LAND_UNITS, BUILDINGS } from '../../src/shared/data/units.ts';
import { TECH_TREE } from '../../src/shared/data/techTree.ts';
import {
  calculateWarScoreBreakdown,
  canEnterProvince,
  canPlayerSeeArmy,
  computeCountryPowerBreakdown,
  evaluateDiplomaticProposal,
  evaluateFormable,
  evaluatePoliticalDecision,
  getArmyTotal,
  getCountryAverageMorale,
  getCountryDisplay,
  getCountryModifiers,
  getExpansionThreatScore,
  getFormablesForCountry,
  getProvinceRepairCost,
  getProvinceStrategicValue,
  getProvinceTotalDamagedCount,
  getProvinceWarscoreCost,
  getRelation,
  getWarAllies,
  POLITICAL_DECISIONS,
} from '../../src/shared/utils/gameHelpers.ts';

function getCountryStrength(state: GameState, countryId: string): number {
  let sum = 0;
  for (const a of Object.values(state.armies)) {
    if (a.countryId === countryId) sum += getArmyTotal(a.units);
  }
  return sum;
}

function isPhoneyWarActiveForPair(state: GameState, myId: string, enemyId: string): boolean {
  if (state.scenarioId !== '1939_hist' || state.historicalMode === 'free' || state.day >= 252) {
    return false;
  }
  const westernSide = myId === 'FRA' || myId === 'UK';
  const germanSide = myId === 'GER';
  if (!(westernSide && enemyId === 'GER') && !(germanSide && (enemyId === 'FRA' || enemyId === 'UK'))) {
    return false;
  }
  const gerBelWar = Boolean(getRelation(state.relations, 'GER', 'BEL').atWar);
  const gerNedWar = Boolean(getRelation(state.relations, 'GER', 'NED').atWar);
  if (gerBelWar || gerNedWar) return false;
  const gerInFrance = Object.values(state.provinces).some(
    (p) => p.ownerId === 'FRA' && p.controllerId === 'GER'
  );
  if (gerInFrance) return false;
  return true;
}

export function tickAI(
  state: GameState,
  mapData: MapDataStatic,
  executeAction: (state: GameState, mapData: MapDataStatic, countryId: string, action: ClientAction) => void
) {
  // Difficulty controls AI decision speed (cadence) and day-0 starting setup only — never tactical IQ or cheating.
  const cadence = state.difficulty === 'hard' ? 2 : state.difficulty === 'normal' ? 4 : 6;
  const provById = new Map(mapData.provinces.map((p) => [p.id, p]));
  const countryIds = Object.keys(state.countries);

  for (let i = 0; i < countryIds.length; i++) {
    const cid = countryIds[i];
    const country = state.countries[cid];
    if (!country || country.isHuman || country.eliminated) continue;

    // Always resolve active dynamic events targeting this AI country regardless of cadence
    const pendingAiEvents = (state.activeEvents || []).filter((e) => e.countryId === cid);
    for (const ev of pendingAiEvents) {
      if (ev.choices.length === 0) continue;
      let picked = ev.choices[0];
      if ((country.society?.warWeariness || 0) >= 50 || (country.politics?.stability || 70) < 55) {
        const calmChoice = ev.choices.find(
          (c) => (c.outcomes.stabilityDelta || 0) > 0 || (c.outcomes.warWearinessDelta || 0) < 0
        );
        if (calmChoice) picked = calmChoice;
      } else if ((country.macro?.inflation || 0) >= 10) {
        const antiInflChoice = ev.choices.find((c) => (c.outcomes.inflationDelta || 0) < 0);
        if (antiInflChoice) picked = antiInflChoice;
      } else if (country.money < 6000) {
        const affordable = ev.choices.find((c) => (c.outcomes.moneyDelta || 0) >= -2000);
        if (affordable) picked = affordable;
      }
      executeAction(state, mapData, cid, {
        type: 'RESOLVE_EVENT',
        instanceId: ev.instanceId,
        choiceId: picked.id,
      });
    }

    if ((state.day + i) % cadence !== 0) continue;

    const ownedProvs = Object.values(state.provinces).filter((p) => p.controllerId === cid);
    if (ownedProvs.length === 0) continue;

    const atWarWith = new Set<string>();
    for (const rel of Object.values(state.relations)) {
      if (!rel.atWar) continue;
      if (rel.countryA === cid) atWarWith.add(rel.countryB);
      if (rel.countryB === cid) atWarWith.add(rel.countryA);
    }
    const isAtWar = atWarWith.size > 0;
    const myAvgMorale = getCountryAverageMorale(state, cid);
    const myWarWeariness = country.society?.warWeariness || 0;

    // 0a0. Relocate fallen capital if possible
    if (
      country.capitalFallen &&
      !country.capitalRelocation &&
      (country.politics?.politicalPower ?? 0) >= 20 &&
      country.money >= 6000
    ) {
      const safeChoices = [...ownedProvs].sort((a, b) => {
        const aOwn = a.ownerId === cid ? 1 : 0;
        const bOwn = b.ownerId === cid ? 1 : 0;
        if (aOwn !== bOwn) return bOwn - aOwn;
        return b.buildings.factory * 10 + b.population / 100000 - (a.buildings.factory * 10 + a.population / 100000);
      });
      if (safeChoices[0]) {
        executeAction(state, mapData, cid, {
          type: 'RELOCATE_CAPITAL',
          provinceId: safeChoices[0].id,
        });
      }
    }

    // 0a1. Suppress critical partisan resistance in occupied territories
    const highResOcc = ownedProvs
      .filter((p) => p.ownerId !== cid && (p.resistance || 0) >= 52)
      .sort((a, b) => (b.resistance || 0) - (a.resistance || 0));
    if (
      highResOcc.length > 0 &&
      (country.politics?.politicalPower ?? 0) >= 10 &&
      country.money >= 4500
    ) {
      executeAction(state, mapData, cid, {
        type: 'SUPPRESS_RESISTANCE',
        provinceId: highResOcc[0].id,
      });
    }

    // 0a2. Proactive AI Peace Diplomacy (warscore + morale + war weariness, including peace while ahead)
    if (isAtWar && country.diplomacyPoints >= 15) {
      for (const eid of atWarWith) {
        const enemy = state.countries[eid];
        if (!enemy || enemy.eliminated) continue;
        const alreadyOffered = (state.peaceOffers || []).some(
          (o) => o.fromCountryId === cid && o.toCountryId === eid
        );
        if (alreadyOffered) continue;

        const ws = calculateWarScoreBreakdown(state, mapData, cid, eid);
        const rel = getRelation(state.relations, cid, eid);
        const warAge = state.day - (rel.warStartDay ?? state.day);
        const enemyAvgMorale = getCountryAverageMorale(state, eid);
        const isExhausted =
          myWarWeariness >= 42 ||
          myAvgMorale < 58 ||
          Boolean(country.macro?.bankrupt) ||
          (atWarWith.size >= 2 && myWarWeariness >= 28);

        if (ws.scoreForA >= 44 || (enemy.capitalFallen && ws.scoreForA >= 30) || (enemyAvgMorale < 42 && ws.scoreForA >= 22)) {
          const occByUs = Object.values(state.provinces)
            .filter((p) => p.ownerId === eid && p.controllerId === cid)
            .sort(
              (a, b) =>
                getProvinceWarscoreCost(state, a.id, true, mapData) -
                getProvinceWarscoreCost(state, b.id, true, mapData)
            );
          let budget = Math.max(10, ws.sideAPoints);
          const demands: string[] = [];
          for (const p of occByUs) {
            const cost = getProvinceWarscoreCost(state, p.id, true, mapData);
            if (demands.length < occByUs.length && budget >= cost + 2) {
              demands.push(p.id);
              budget -= cost;
            }
          }
          if (demands.length > 0 || ws.scoreForA >= 55) {
            const { sideBAllies } = getWarAllies(state, cid, eid);
            const hasUnbeatenSideBAlly = sideBAllies.some(
              (aid) => !state.countries[aid]?.capitalFallen && !state.countries[aid]?.eliminated
            );
            executeAction(state, mapData, cid, {
              type: 'SEND_PEACE_OFFER',
              targetCountryId: eid,
              terms: {
                treatyType: 'negotiated',
                demandProvinceIds: demands,
                cedeProvinceIds: [],
                vassalizeTarget: false,
                becomeVassal: false,
                demandMoney: budget >= 8 ? Math.min(8000, Math.round(enemy.money * 0.25)) : 0,
                demandManpower: 0,
                reparationsPct: budget >= 10 ? 10 : 0,
                truceDays: 40,
                includeAllies: !hasUnbeatenSideBAlly,
              },
            });
            break;
          }
        } else if (warAge >= 12 && ws.scoreForA >= 8 && isExhausted) {
          // Even while winning, seek peace when exhausted / low morale / multi-front strained
          const occByUs = Object.values(state.provinces)
            .filter((p) => p.ownerId === eid && p.controllerId === cid)
            .sort(
              (a, b) =>
                getProvinceWarscoreCost(state, a.id, true, mapData) -
                getProvinceWarscoreCost(state, b.id, true, mapData)
            );
          const modestDemand =
            ws.scoreForA >= 16 && occByUs.length > 0 && myWarWeariness < 55
              ? [occByUs[0].id]
              : [];
          executeAction(state, mapData, cid, {
            type: 'SEND_PEACE_OFFER',
            targetCountryId: eid,
            terms: {
              treatyType: modestDemand.length > 0 ? 'negotiated' : 'white_peace',
              demandProvinceIds: modestDemand,
              cedeProvinceIds: [],
              vassalizeTarget: false,
              becomeVassal: false,
              demandMoney: modestDemand.length > 0 ? Math.min(4000, Math.round(enemy.money * 0.15)) : 0,
              demandManpower: 0,
              reparationsPct: 0,
              truceDays: 35,
              includeAllies: true,
            },
          });
          break;
        } else if (
          warAge >= 20 &&
          ((myWarWeariness >= 55 && Math.abs(ws.scoreForA) <= 20) ||
            (ws.surrenderProgressA >= 75 && ws.scoreForA <= -25) ||
            (myAvgMorale < 46 && ws.scoreForA <= -12))
        ) {
          const occByEnemy = Object.values(state.provinces)
            .filter((p) => p.ownerId === cid && p.controllerId === eid)
            .slice(0, 1)
            .map((p) => p.id);
          const offerConcession = ws.scoreForA <= -32 && ws.surrenderProgressA >= 70 && occByEnemy.length > 0;
          executeAction(state, mapData, cid, {
            type: 'SEND_PEACE_OFFER',
            targetCountryId: eid,
            terms: {
              treatyType: offerConcession ? 'negotiated' : 'white_peace',
              demandProvinceIds: [],
              cedeProvinceIds: offerConcession ? occByEnemy : [],
              vassalizeTarget: false,
              becomeVassal: false,
              demandMoney: 0,
              demandManpower: 0,
              truceDays: 35,
              includeAllies: true,
            },
          });
          break;
        }
      }
    }

    // 0a3. Wartime Ally Call-to-Arms & Legitimate Intel Gathering
    if (isAtWar && country.diplomacyPoints >= 15) {
      for (const eid of atWarWith) {
        if (!country.diplomacyCooldowns?.[`call_allies_${eid}`]) {
          const hasUnjoinedAlly = Object.values(state.relations).some((r) => {
            if (r.countryA !== cid && r.countryB !== cid) return false;
            const aid = r.countryA === cid ? r.countryB : r.countryA;
            if (aid === eid) return false;
            const ac = state.countries[aid];
            if (!ac || ac.eliminated || (ac.isHuman && ac.vassalOfId !== cid)) return false;
            if (!r.allied && ac.vassalOfId !== cid) return false;
            const rEnemy = getRelation(state.relations, aid, eid);
            return !rEnemy.atWar && !rEnemy.allied && !(rEnemy.truceUntilDay && state.day < rEnemy.truceUntilDay);
          });
          if (hasUnjoinedAlly) {
            executeAction(state, mapData, cid, {
              type: 'DIPLOMACY_ACTION',
              targetCountryId: eid,
              action: 'call_allies',
            });
            break;
          }
        }
      }

      if (country.diplomacyPoints >= 18 && country.money >= 10000) {
        for (const eid of atWarWith) {
          const intel = country.intelReports?.[eid];
          if (!intel || intel.revealedUntilDay <= state.day) {
            executeAction(state, mapData, cid, {
              type: 'GATHER_INTEL',
              targetCountryId: eid,
            });
            break;
          }
        }
      }
    }

    // 0a. Formable Nation Decision (AI Parity)
    const countryFormables = getFormablesForCountry(cid);
    const eligibleFormables = countryFormables
      .filter((spec) => evaluateFormable(state, mapData, cid, spec).eligible)
      .sort((a, b) => b.tier - a.tier);
    if (eligibleFormables.length > 0) {
      executeAction(state, mapData, cid, {
        type: 'FORM_NATION',
        formableId: eligibleFormables[0].id,
      });
    }

    // Build set of desired formable target provinces for strategic prioritization
    const desiredFormableTargetProvs = new Set<string>();
    for (const spec of countryFormables) {
      const ev = evaluateFormable(state, mapData, cid, spec);
      if (ev.mapSupported && !ev.alreadyFormed && ev.progressPct >= 30) {
        for (const pid of ev.missingIds) desiredFormableTargetProvs.add(pid);
      }
    }

    // 0. Fiscal & Social Policy + Debt Management + Crisis Decisions (uniform smart thresholds across all difficulties)
    if (country.policies && country.macro) {
      const desiredReserve = 5500;
      if (country.macro.debt > 1200 && country.money > desiredReserve + 3500) {
        executeAction(state, mapData, cid, {
          type: 'PAY_DEBT',
          amount: Math.min(country.macro.debt, country.money - desiredReserve),
        });
      }

      const policyPatch: Partial<typeof country.policies> = {};
      if (country.macro.debt > 7000 || country.economy.netIncome < -120) {
        if (country.policies.taxRate !== 'high') policyPatch.taxRate = 'high';
        if (!isAtWar && country.policies.defenseBudget === 'high') policyPatch.defenseBudget = 'medium';
        if (country.policies.infraInvestment === 'high') policyPatch.infraInvestment = 'medium';
      } else if (country.economy.netIncome > 350 && country.macro.debt === 0) {
        if (country.policies.taxRate === 'high') policyPatch.taxRate = 'medium';
        if (isAtWar && country.policies.defenseBudget !== 'high') policyPatch.defenseBudget = 'high';
        if (!isAtWar && country.policies.infraInvestment !== 'high') policyPatch.infraInvestment = 'high';
      }

      if (isAtWar && country.manpower < 9000 && country.policies.conscriptionLaw === 'volunteer') {
        policyPatch.conscriptionLaw = 'limited';
      } else if (isAtWar && country.manpower < 5000 && country.policies.conscriptionLaw === 'limited') {
        policyPatch.conscriptionLaw = 'extensive';
      } else if (!isAtWar && country.policies.conscriptionLaw === 'all_adults') {
        policyPatch.conscriptionLaw = 'limited';
      }

      if (Object.keys(policyPatch).length > 0) {
        executeAction(state, mapData, cid, { type: 'UPDATE_POLICIES', policies: policyPatch });
      }

      // Crisis, war weariness & strategic political decisions (shared evaluator parity)
      const crises = country.activeCrises || [];
      const tryDecision = (decisionId: (typeof POLITICAL_DECISIONS)[number]['id']) => {
        const spec = POLITICAL_DECISIONS.find((d) => d.id === decisionId);
        if (!spec) return false;
        if (!evaluatePoliticalDecision(state, cid, spec).canExecute) return false;
        executeAction(state, mapData, cid, { type: 'POLITICAL_DECISION', decisionId });
        return true;
      };

      if (crises.includes('inflation_spike')) {
        if (!tryDecision('currency_stabilization')) tryDecision('anti_inflation_package');
      } else if (crises.includes('unemployment_crisis')) tryDecision('public_works');
      else if (crises.includes('resource_shortage')) {
        if (!tryDecision('industrial_subsidy')) tryDecision('rationing_decree');
        if (country.money > 14000) {
          const shortRes = (['oil', 'iron', 'food'] as const).find((r) => (country.resources?.[r] ?? 0) <= 5);
          if (shortRes) {
            executeAction(state, mapData, cid, { type: 'MARKET_TRADE', resource: shortRes, side: 'buy', amount: 25 });
          }
        }
      } else if (crises.includes('debt_crisis')) tryDecision('austerity_budget');
      else if (myWarWeariness >= 56) {
        if (!tryDecision('war_exhaustion_relief') && !tryDecision('peace_demonstration_concession')) {
          tryDecision('civic_festival');
        }
      } else if (isAtWar && country.manpower < 5000) tryDecision('emergency_mobilization');
      else if ((country.politics?.stability ?? 70) < 52 && myWarWeariness >= 25) {
        if (!tryDecision('national_emergency_act')) tryDecision('civic_festival');
      } else if (highResOcc.length > 0 && (highResOcc[0].resistance || 0) >= 48) {
        if (!tryDecision('occupation_martial_law')) tryDecision('collaboration_administration');
      } else if (myWarWeariness >= 38) {
        if (!tryDecision('civic_festival')) tryDecision('propaganda_broadcast');
      } else if ((country.politics?.rulingSupport ?? 65) < 48) {
        if (!tryDecision('military_parade')) tryDecision('opposition_crackdown');
      } else if (!isAtWar && (country.politics?.politicalPower ?? 0) >= 95) {
        if (!tryDecision('university_grant')) tryDecision('trade_fair');
      }
    }

    // 1. Research: keep slots busy
    if (country.activeResearch.length < country.maxResearchSlots && country.money > 8000) {
      const available = TECH_TREE.filter(
        (t) =>
          !country.researchedTechs.includes(t.id) &&
          !country.activeResearch.some((r) => r.techId === t.id) &&
          t.cost <= country.money * 0.65 &&
          t.prerequisites.every((p) => country.researchedTechs.includes(p))
      );
      if (available.length > 0) {
        const pick =
          available.find((t) => ['infantry', 'economy', 'tank', 'artillery'].includes(t.category)) ||
          available[0];
        executeAction(state, mapData, cid, { type: 'START_RESEARCH', techId: pick.id });
      }
    }

    // 2. Repair bombed infrastructure first, then build factories, housing, or roads
    const damagedProv = ownedProvs.find((p) => getProvinceTotalDamagedCount(p) > 0);
    if (damagedProv) {
      const repairCost = getProvinceRepairCost(damagedProv);
      if (repairCost > 0 && country.money >= repairCost + 3000) {
        executeAction(state, mapData, cid, {
          type: 'REPAIR_INFRASTRUCTURE',
          provinceId: damagedProv.id,
        });
      }
    }

    const effectiveCapId = getCountryDisplay(state, cid).capitalProvinceId;
    const capitalProv =
      ownedProvs.find((p) => p.id === effectiveCapId) ||
      ownedProvs.find((p) => provById.get(p.id)?.isCapital) ||
      ownedProvs[0];

    if (country.money > 22000 && capitalProv.constructions.length < 2 && !(country.macro?.debt > 8000)) {
      if (country.manpower < 12000 && capitalProv.buildings.housing < BUILDINGS.housing.maxPerProvince) {
        executeAction(state, mapData, cid, {
          type: 'BUILD_STRUCTURE',
          provinceId: capitalProv.id,
          buildingType: 'housing',
        });
      } else if (capitalProv.buildings.factory < BUILDINGS.factory.maxPerProvince && Math.random() < 0.55) {
        executeAction(state, mapData, cid, {
          type: 'BUILD_STRUCTURE',
          provinceId: capitalProv.id,
          buildingType: 'factory',
        });
      } else if (capitalProv.buildings.road < 3) {
        executeAction(state, mapData, cid, {
          type: 'BUILD_STRUCTURE',
          provinceId: capitalProv.id,
          buildingType: 'road',
        });
      }
    }

    // 3. Recruit troops (uniform smart thresholds across all difficulties; respects demilitarization)
    const desiredReserve = 5000;
    const isDemilitarized = Boolean(country.demilitarizedUntilDay && state.day < country.demilitarizedUntilDay);
    if (
      !isDemilitarized &&
      country.money > desiredReserve &&
      country.manpower >= 2000 &&
      country.economy.netIncome > -150 &&
      !country.macro?.bankrupt &&
      country.trainingQueue.length < 3
    ) {
      const myArmiesAll = Object.values(state.armies).filter((a) => a.countryId === cid);
      const totalInf = myArmiesAll.reduce((s, a) => s + a.units.infantry, 0);
      const totalTank = myArmiesAll.reduce((s, a) => s + a.units.tank, 0);
      const totalArt = myArmiesAll.reduce((s, a) => s + a.units.artillery, 0);
      const totalAt = myArmiesAll.reduce((s, a) => s + a.units.antitank, 0);
      const totalAa = myArmiesAll.reduce((s, a) => s + a.units.antiair, 0);

      let unitToBuy: LandUnitType = 'infantry';
      if (country.researchedTechs.includes('tank_1') && totalTank < totalInf * 0.25 && country.money > 10000) {
        unitToBuy = 'tank';
      } else if (totalArt < totalInf * 0.2 && country.money > 7000) {
        unitToBuy = 'artillery';
      } else if (totalAt < totalInf * 0.18 && country.money > 6000) {
        unitToBuy = 'antitank';
      } else if (country.researchedTechs.includes('art_aa') && totalAa < totalInf * 0.12 && country.money > 5000) {
        unitToBuy = 'antiair';
      }

      if (country.money >= LAND_UNITS[unitToBuy].moneyCost) {
        executeAction(state, mapData, cid, {
          type: 'RECRUIT_UNIT',
          unitType: unitToBuy,
          provinceId: capitalProv.id,
        });
      }
    } else if (country.manpower < 3000 && country.money > 18000) {
      executeAction(state, mapData, cid, { type: 'BUY_MANPOWER_CAMPAIGN' });
    }

    // 4. Unlock & assign a commander if diplomacy points allow
    if (country.diplomacyPoints >= 65) {
      const lockedCmd = Object.values(country.commanders).find((c) => !c.unlocked);
      if (lockedCmd) {
        executeAction(state, mapData, cid, { type: 'UNLOCK_COMMANDER', commanderId: lockedCmd.id });
      }
    }
    const freeCmd = Object.values(country.commanders).find((c) => c.unlocked && !c.assignedArmyId);
    if (freeCmd) {
      const unassignedArmy = Object.values(state.armies)
        .filter((a) => a.countryId === cid && !a.commanderId)
        .sort((a, b) => getArmyTotal(b.units) - getArmyTotal(a.units))[0];
      if (unassignedArmy) {
        executeAction(state, mapData, cid, {
          type: 'ASSIGN_COMMANDER',
          commanderId: freeCmd.id,
          armyId: unassignedArmy.id,
        });
      }
    }

    // 5. Warfare: Frontline Assignment, Defense Line, Weak-Point Focus, Capital Protection & Anti-Encirclement Retreat
    if (atWarWith.size > 0) {
      const myFrontlines = Object.values(state.frontlines || {}).filter((f) => f.countryId === cid);
      const myPower = computeCountryPowerBreakdown(state, cid);
      const myCombatScore = myPower.army + myPower.air * 0.55;

      // 5a. Assign unassigned/interior AI armies across active frontlines (prioritize active non-Phoney fronts)
      if (myFrontlines.length > 0) {
        const unassignedForFront = Object.values(state.armies).filter(
          (a) =>
            a.countryId === cid &&
            getArmyTotal(a.units) >= 2 &&
            (!a.frontlineId || !state.frontlines?.[a.frontlineId])
        );
        for (const ua of unassignedForFront) {
          const activeNonPhoney = myFrontlines.filter((f) => !isPhoneyWarActiveForPair(state, cid, f.enemyCountryId));
          const pool = activeNonPhoney.length > 0 ? activeNonPhoney : myFrontlines;
          const chosenFl = [...pool].sort((a, b) => {
            const ratioA = a.assignedArmyIds.length / Math.max(1, a.provinceIds.length);
            const ratioB = b.assignedArmyIds.length / Math.max(1, b.provinceIds.length);
            return ratioA - ratioB;
          })[0];
          if (chosenFl) {
            executeAction(state, mapData, cid, {
              type: 'ASSIGN_ARMY_FRONTLINE',
              armyId: ua.id,
              frontlineId: chosenFl.id,
            });
          }
        }
      }

      // 5b. Set frontline posture (respect Phoney War, retreat if cut-off, attack when combat-superior, entrench when outmatched)
      for (const fl of myFrontlines) {
        const enemyPower = computeCountryPowerBreakdown(state, fl.enemyCountryId);
        const enemyCombatScore = Math.max(1, enemyPower.army + enemyPower.air * 0.55);
        const assignedArmies = fl.assignedArmyIds
          .map((aid) => state.armies[aid])
          .filter((a): a is NonNullable<typeof a> => Boolean(a));
        const encircledCount = assignedArmies.filter((a) => a.encircled || a.supply < 32).length;

        let desiredOrder: FrontlineOrder = 'defend';
        if (assignedArmies.length > 0 && encircledCount >= Math.ceil(assignedArmies.length * 0.5)) {
          desiredOrder = 'retreat';
        } else if (isPhoneyWarActiveForPair(state, cid, fl.enemyCountryId)) {
          desiredOrder = 'entrench';
        } else if (myCombatScore >= enemyCombatScore * 1.12 && myWarWeariness < 62) {
          desiredOrder = 'attack';
        } else if (myCombatScore < enemyCombatScore * 0.82) {
          desiredOrder = 'entrench';
        }

        if (fl.order !== desiredOrder) {
          executeAction(state, mapData, cid, {
            type: 'SET_FRONTLINE_ORDER',
            frontlineId: fl.id,
            order: desiredOrder,
          });
        }
      }

      // 5c. Live tactical battle decisions & emergency RETREAT_ARMY against encirclement / hopeless battles
      for (const battle of Object.values(state.battles)) {
        if (battle.attackerCountryId !== cid && battle.defenderCountryId !== cid) continue;
        const isAtk = battle.attackerCountryId === cid;
        const ourSideIds = isAtk ? battle.attacker.armyIds : battle.defender.armyIds;
        const losingBadly = isAtk ? battle.progress < 34 : battle.progress > 68;

        if (losingBadly) {
          let retreatedAny = false;
          for (const aid of [...ourSideIds]) {
            const bArmy = state.armies[aid];
            if (!bArmy || bArmy.countryId !== cid) continue;
            if (bArmy.encircled || bArmy.morale < 28 || bArmy.supply < 24) {
              executeAction(state, mapData, cid, { type: 'RETREAT_ARMY', armyId: aid });
              retreatedAny = true;
            }
          }
          if (retreatedAny) continue;
        }

        const lastDay = isAtk ? battle.tacticalDecision?.attackerDay : battle.tacticalDecision?.defenderDay;
        if (lastDay !== undefined && state.day - lastDay < 4) continue;
        if (!isAtk && battle.progress > 60 && battle.defender.currentStrength > 2) {
          executeAction(state, mapData, cid, { type: 'BATTLE_TACTICAL_CHOICE', battleId: battle.id, choice: 'hold_line' });
        } else if (isAtk && battle.progress >= 48 && battle.attacker.currentStrength >= battle.defender.currentStrength * 1.1) {
          executeAction(state, mapData, cid, { type: 'BATTLE_TACTICAL_CHOICE', battleId: battle.id, choice: 'counterattack' });
        }
      }

      // 5d. Naval convoy escort / raid / patrol sorties
      for (const fleet of Object.values(state.fleets)) {
        if (fleet.countryId !== cid || fleet.isAtSea || fleet.ships.length === 0) continue;
        const portMp = provById.get(fleet.locationId);
        const seaTarget = portMp?.seaNeighbors?.[0];
        if (!seaTarget) continue;
        const hasSubs = fleet.ships.some((s) => s.type === 'submarine');
        const hasWarships = fleet.ships.some(
          (s) => s.type === 'destroyer' || s.type === 'cruiser' || s.type === 'battleship' || s.type === 'carrier'
        );
        const mission = hasSubs && !hasWarships ? 'raid' : hasWarships ? 'patrol' : 'escort';
        executeAction(state, mapData, cid, {
          type: 'MOVE_FLEET',
          fleetId: fleet.id,
          targetSeaZoneId: seaTarget,
          mission,
        });
      }

      // 5e. Smart air wing war missions (focus on active battles first, then active non-Phoney frontline border targets)
      const activeBattleProvs = Object.values(state.battles)
        .filter((b) => b.attackerCountryId === cid || b.defenderCountryId === cid)
        .map((b) => b.provinceId);
      const activeFrontTargets = myFrontlines
        .filter((fl) => !isPhoneyWarActiveForPair(state, cid, fl.enemyCountryId))
        .flatMap((fl) => fl.targetProvinceIds);
      const highValueEnemyTargets = Object.values(state.provinces)
        .filter(
          (p) =>
            atWarWith.has(p.controllerId) &&
            !isPhoneyWarActiveForPair(state, cid, p.controllerId)
        )
        .sort((a, b) => (b.buildings.factory + (b.victoryPoints || 0)) - (a.buildings.factory + (a.victoryPoints || 0)))
        .map((p) => p.id);
      const tacticalAirTargets =
        activeBattleProvs.length > 0
          ? activeBattleProvs
          : activeFrontTargets.length > 0
            ? activeFrontTargets
            : highValueEnemyTargets;

      if (tacticalAirTargets.length > 0) {
        const myWings = Object.values(state.airWings).filter((w) => w.countryId === cid && w.count > 0);
        myWings.forEach((wing, wIdx) => {
          const desiredMission = wing.type === 'bomber' ? 'bombing' : wing.type === 'cas' ? 'cas' : 'air_superiority';
          const targetPool = wing.type === 'bomber' && highValueEnemyTargets.length > 0
            ? highValueEnemyTargets
            : tacticalAirTargets;
          const chosenTarget = targetPool[wIdx % targetPool.length];
          if (wing.mission !== desiredMission || wing.targetProvinceId !== chosenTarget) {
            executeAction(state, mapData, cid, {
              type: 'SET_AIR_MISSION',
              wingId: wing.id,
              mission: desiredMission,
              targetProvinceId: chosenTarget,
            });
          }
        });
      }
    }

    const myArmies = Object.values(state.armies).filter(
      (a) => a.countryId === cid && !a.inBattleId && a.path.length === 0 && getArmyTotal(a.units) > 0
    );

    if (atWarWith.size > 0) {
      // Respect fog-of-war parity: only inspect enemy armies visible via borders, allies, battles, or active intel reports
      const visibleEnemies = Object.values(state.armies).filter(
        (ea) =>
          atWarWith.has(ea.countryId) &&
          getArmyTotal(ea.units) > 0 &&
          canPlayerSeeArmy(state, mapData, cid, ea)
      );

      // Capital threat assessment
      const capId = capitalProv.id;
      const capMp = provById.get(capId);
      const capBorderExposed = Boolean(
        capMp?.neighbors.some((nb) => atWarWith.has(state.provinces[nb]?.controllerId || ''))
      );
      let capThreatStr = 0;
      for (const ea of visibleEnemies) {
        const isAtCap = ea.provinceId === capId;
        const isAdjacentCap = Boolean(capMp?.neighbors.includes(ea.provinceId));
        const isMarchingCap = ea.path.includes(capId);
        if (isAtCap || isAdjacentCap || isMarchingCap) {
          capThreatStr += getArmyTotal(ea.units);
        }
      }
      let capCoveredStr = Object.values(state.armies)
        .filter(
          (a) =>
            a.countryId === cid &&
            (a.provinceId === capId || a.path[a.path.length - 1] === capId)
        )
        .reduce((s, a) => s + getArmyTotal(a.units), 0);

      // Border provinces needing defense line coverage
      const ownBorderProvs = ownedProvs.filter((op) => {
        const sp = provById.get(op.id);
        return sp?.neighbors.some((nb) => atWarWith.has(state.provinces[nb]?.controllerId || ''));
      });
      const undefendedBorders = ownBorderProvs.filter(
        (bp) =>
          !Object.values(state.armies).some(
            (a) =>
              a.countryId === cid &&
              (a.provinceId === bp.id || a.path.includes(bp.id)) &&
              getArmyTotal(a.units) > 0
          )
      );

      // Evaluate global weak enemy border targets across our war fronts
      const weakTargetScores = new Map<string, number>();
      for (const op of ownBorderProvs) {
        const sp = provById.get(op.id);
        if (!sp) continue;
        for (const nb of sp.neighbors) {
          const nbProv = state.provinces[nb];
          if (!nbProv || !atWarWith.has(nbProv.controllerId) || !canEnterProvince(state, cid, nb)) continue;
          if (weakTargetScores.has(nb)) continue;
          const nbMp = provById.get(nb);
          const visDefStr = visibleEnemies
            .filter((ea) => ea.provinceId === nb)
            .reduce((s, ea) => s + getArmyTotal(ea.units), 0);
          const friendlyNbrs = (nbMp?.neighbors || []).filter(
            (nnb) => state.provinces[nnb]?.controllerId === cid
          ).length;
          const vpVal = getProvinceStrategicValue(state, mapData, nb);
          const score =
            (visDefStr === 0 ? 220 : -visDefStr * 14) -
            (nbProv.buildings.military_base || 0) * 18 +
            (nbProv.buildings.factory || 0) * 6 +
            vpVal * 18 +
            (nbMp?.isCapital ? 40 : 0) +
            friendlyNbrs * 16;
          weakTargetScores.set(nb, score);
        }
      }

      const sortedWeakTargets = [...weakTargetScores.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([pid]) => pid);

      // Priority 2 (Pre-pass): Dispatch nearest/interior reserve armies to defend threatened capital
      const assignedCapGuards = new Set<string>();
      const ownBorderSet = new Set(ownBorderProvs.map((bp) => bp.id));
      const requiredCapStr = Math.max(capBorderExposed ? 4 : 0, Math.ceil(capThreatStr * 1.15));
      if (capCoveredStr < requiredCapStr) {
        const capCandidates = [...myArmies]
          .filter(
            (a) =>
              getArmyTotal(a.units) >= 2 &&
              !a.encircled &&
              a.provinceId !== capId &&
              state.provinces[a.provinceId]?.controllerId === cid
          )
          .sort((a, b) => {
            const aAdjCap = capMp?.neighbors.includes(a.provinceId) ? 0 : 1;
            const bAdjCap = capMp?.neighbors.includes(b.provinceId) ? 0 : 1;
            if (aAdjCap !== bAdjCap) return aAdjCap - bAdjCap;
            const aBorder = ownBorderSet.has(a.provinceId) ? 1 : 0;
            const bBorder = ownBorderSet.has(b.provinceId) ? 1 : 0;
            if (aBorder !== bBorder) return aBorder - bBorder;
            const ap = provById.get(a.provinceId);
            const bp = provById.get(b.provinceId);
            const da = ap && capMp ? Math.hypot(ap.x - capMp.x, ap.y - capMp.y) : 9999;
            const db = bp && capMp ? Math.hypot(bp.x - capMp.x, bp.y - capMp.y) : 9999;
            return da - db;
          });
        for (const guard of capCandidates) {
          if (capCoveredStr >= requiredCapStr) break;
          capCoveredStr += getArmyTotal(guard.units);
          assignedCapGuards.add(guard.id);
          executeAction(state, mapData, cid, {
            type: 'MOVE_ARMY',
            armyId: guard.id,
            targetProvinceId: capId,
          });
        }
      }

      for (const army of myArmies) {
        if (assignedCapGuards.has(army.id)) continue;
        const str = getArmyTotal(army.units);
        if (str < 2) continue;

        const staticProv = provById.get(army.provinceId);
        if (!staticProv) continue;
        const curProvState = state.provinces[army.provinceId];

        // Priority 1: Anti-encirclement retreat if encircled, starved in hostile territory, or in isolated salient
        const friendlyNbrs = staticProv.neighbors.filter(
          (nb) =>
            state.provinces[nb]?.controllerId === cid ||
            getRelation(state.relations, cid, state.provinces[nb]?.controllerId || '').allied
        );
        const hostileNbrStr = visibleEnemies
          .filter((ea) => staticProv.neighbors.includes(ea.provinceId))
          .reduce((s, ea) => s + getArmyTotal(ea.units), 0);
        const inDangerousSalient =
          curProvState &&
          curProvState.controllerId !== cid &&
          (army.supply < 38 || (friendlyNbrs.length <= 1 && hostileNbrStr > str * 1.25));

        if (army.encircled || inDangerousSalient) {
          const safePullback =
            friendlyNbrs
              .filter((nb) => state.provinces[nb]?.controllerId === cid)
              .sort((a, b) => {
                const aNbrs = (provById.get(a)?.neighbors || []).filter((n) => state.provinces[n]?.controllerId === cid).length;
                const bNbrs = (provById.get(b)?.neighbors || []).filter((n) => state.provinces[n]?.controllerId === cid).length;
                return bNbrs - aNbrs;
              })[0] ||
            (army.provinceId !== capId ? capId : undefined);
          if (safePullback) {
            executeAction(state, mapData, cid, {
              type: 'MOVE_ARMY',
              armyId: army.id,
              targetProvinceId: safePullback,
            });
            continue;
          }
        }

        // Do not interrupt active non-encircled siege in hostile province
        if (
          curProvState &&
          curProvState.controllerId !== cid &&
          atWarWith.has(curProvState.controllerId)
        ) {
          continue;
        }

        // Priority 3: Plug undefended border gaps on the defense line when outnumbered or holding
        const myFl = army.frontlineId ? state.frontlines?.[army.frontlineId] : undefined;
        if (
          undefendedBorders.length > 0 &&
          (!myFl || myFl.order !== 'attack') &&
          !ownBorderProvs.some((bp) => bp.id === army.provinceId)
        ) {
          const gap = undefendedBorders.shift()!;
          executeAction(state, mapData, cid, {
            type: 'MOVE_ARMY',
            armyId: army.id,
            targetProvinceId: gap.id,
          });
          continue;
        }

        // Priority 3.5: Assign smart tactical doctrine stance per frontline role
        const desiredPlan =
          army.encircled || (myFl?.order === 'defend' || myFl?.order === 'entrench')
            ? 'hold'
            : (army.units.tank >= 2 || army.units.artillery >= 2) && myFl?.order === 'attack'
              ? 'breakthrough'
              : army.units.motorized >= 1 && myFl?.order === 'attack'
                ? 'encircle'
                : 'hold';
        if ((army.tacticalPlan || 'hold') !== desiredPlan) {
          executeAction(state, mapData, cid, {
            type: 'SET_ARMY_TACTICAL_PLAN',
            armyId: army.id,
            plan: desiredPlan,
          });
        }

        // Do not launch offensive marches while reorganizing after a defeat, on entrench posture, or across passive Phoney War lines
        if ((army.reorgDays || 0) > 0) continue;
        const isPhoneyFrontArmy = myFl ? isPhoneyWarActiveForPair(state, cid, myFl.enemyCountryId) : false;
        if (isPhoneyFrontArmy || myFl?.order === 'entrench') continue;

        const isAllowedOffensiveTarget = (pid: string) => {
          const ctrl = state.provinces[pid]?.controllerId;
          if (!ctrl || !atWarWith.has(ctrl)) return false;
          if (isPhoneyWarActiveForPair(state, cid, ctrl)) return false;
          return canEnterProvince(state, cid, pid);
        };

        // Priority 4: Attack or concentrate on the weakest adjacent / front target (avoid suicidal <0.75 power attacks)
        let targetId: string | null = null;
        let bestScore = -9999;
        const mods = getCountryModifiers(country);
        const myArmoredBoost = army.units.tank >= 3 && (mods.combinedArmsBonus || 0) >= 0.1 ? 1.15 : 1.0;

        for (const nbId of staticProv.neighbors) {
          if (!isAllowedOffensiveTarget(nbId)) continue;
          const nbProv = state.provinces[nbId];
          const defStr = visibleEnemies
            .filter((a) => a.provinceId === nbId)
            .reduce((s, a) => s + getArmyTotal(a.units), 0);
          const fortCount = nbProv.buildings.military_base || 0;
          const requiredRatio = fortCount >= 2 ? 1.25 : fortCount >= 1 ? 0.98 : 0.8;

          if (defStr === 0 || str * myArmoredBoost >= defStr * requiredRatio) {
            const baseWeak = weakTargetScores.get(nbId) ?? 0;
            const localAdvantage = defStr === 0 ? 500 : 350 + (str * myArmoredBoost - defStr) * 12;
            const score = localAdvantage + baseWeak;
            if (score > bestScore) {
              bestScore = score;
              targetId = nbId;
            }
          }
        }

        // If no favorable adjacent enemy target, converge on the highest-priority weak point on the front
        if (!targetId && sortedWeakTargets.length > 0) {
          for (const weakId of sortedWeakTargets.slice(0, 4)) {
            if (!isAllowedOffensiveTarget(weakId)) continue;
            const weakDef = visibleEnemies
              .filter((a) => a.provinceId === weakId)
              .reduce((s, a) => s + getArmyTotal(a.units), 0);
            if (weakDef === 0 || str * myArmoredBoost >= weakDef * 0.9) {
              targetId = weakId;
              break;
            }
          }
        }

        if (!targetId) {
          const visited = new Set<string>([army.provinceId]);
          const q: string[] = [army.provinceId];
          while (q.length > 0 && !targetId) {
            const cur = q.shift()!;
            const curMp = provById.get(cur);
            if (!curMp) continue;
            for (const nb of curMp.neighbors) {
              if (visited.has(nb)) continue;
              visited.add(nb);
              const nbProv = state.provinces[nb];
              if (nbProv && isAllowedOffensiveTarget(nb)) {
                targetId = nb;
                break;
              }
              if (nbProv && nbProv.controllerId === cid) {
                q.push(nb);
              }
            }
          }
        }

        if (targetId) {
          executeAction(state, mapData, cid, {
            type: 'MOVE_ARMY',
            armyId: army.id,
            targetProvinceId: targetId,
          });
        }
      }
    } else {
      // Peacetime: garrison high-resistance occupied provinces first, keep capital/borders guarded
      const ungarrisonedResProv = ownedProvs.find(
        (op) =>
          op.ownerId !== cid &&
          (op.resistance || 0) >= 45 &&
          !Object.values(state.armies).some(
            (a) => a.provinceId === op.id && a.countryId === cid && getArmyTotal(a.units) > 0
          )
      );
      if (ungarrisonedResProv && myArmies.length > 0) {
        const garrisonUnit = myArmies[0];
        executeAction(state, mapData, cid, {
          type: 'MOVE_ARMY',
          armyId: garrisonUnit.id,
          targetProvinceId: ungarrisonedResProv.id,
        });
      }

      const borderProvs = ownedProvs.filter((op) => {
        const sp = provById.get(op.id);
        return sp?.neighbors.some((nb) => state.provinces[nb]?.controllerId !== cid);
      });
      if (borderProvs.length > 0 && myArmies.length > 0) {
        for (const army of myArmies) {
          if (ungarrisonedResProv && army.id === myArmies[0].id) continue;
          const isOnBorder = borderProvs.some((bp) => bp.id === army.provinceId);
          if (!isOnBorder && Math.random() < 0.35) {
            const target = borderProvs[Math.floor(Math.random() * borderProvs.length)];
            executeAction(state, mapData, cid, {
              type: 'MOVE_ARMY',
              armyId: army.id,
              targetProvinceId: target.id,
            });
          }
        }
      }

      // Structured AI Diplomacy: Embargoes, Anti-Threat Coalitions, Trade Pacts & Expansion Wars
      if (state.day > 12 && country.diplomacyPoints >= 15) {
        const myStrength = getCountryStrength(state, cid);
        const neighborCountries = new Set<string>();
        for (const op of ownedProvs) {
          const sp = provById.get(op.id);
          for (const nb of sp?.neighbors || []) {
            const owner = state.provinces[nb]?.controllerId;
            if (owner && owner !== cid) neighborCountries.add(owner);
          }
        }

        // Include threatening powers beyond immediate borders for coalition & embargo responses
        const highThreatIds = Object.keys(state.countries).filter(
          (oid) => oid !== cid && !state.countries[oid]?.eliminated && getExpansionThreatScore(state, oid) >= 22
        );
        const diplomaticTargets = new Set<string>([...neighborCountries, ...highThreatIds]);
        const hasCapacity = (country.diplomaticCapacityUsed || 0) < (country.diplomaticCapacityMax || 6);
        let actedDiplomacy = false;

        // 1. Embargoes against high-threat / hostile powers (and lift if reconciled)
        for (const tid of diplomaticTargets) {
          if (actedDiplomacy) break;
          const tc = state.countries[tid];
          if (!tc || tc.eliminated || country.vassalOfId === tid || tc.vassalOfId === cid) continue;
          const rel = getRelation(state.relations, cid, tid);
          if (rel.atWar || rel.allied) continue;
          const isCountryA = rel.countryA === cid;
          const alreadyEmbargoed = isCountryA ? Boolean(rel.embargoedByA) : Boolean(rel.embargoedByB);
          const threatScore = getExpansionThreatScore(state, tid);
          const hasClaim = Boolean(rel.claimAB || rel.claimBA);

          if (
            !alreadyEmbargoed &&
            country.diplomacyPoints >= 12 &&
            (threatScore >= 24 || rel.opinion <= -45 || hasClaim)
          ) {
            executeAction(state, mapData, cid, {
              type: 'DIPLOMACY_ACTION',
              targetCountryId: tid,
              action: 'embargo',
            });
            actedDiplomacy = true;
          } else if (alreadyEmbargoed && threatScore < 18 && rel.opinion >= 15 && country.diplomacyPoints >= 6) {
            executeAction(state, mapData, cid, {
              type: 'DIPLOMACY_ACTION',
              targetCountryId: tid,
              action: 'lift_embargo',
            });
            actedDiplomacy = true;
          }
        }

        // 2. Anti-Threat Coalitions (Defensive Pact / Alliance among threatened countries) & Neighbor Diplomacy
        if (!actedDiplomacy && country.diplomacyPoints >= 25 && Math.random() < 0.22) {
          const coalitionPartners =
            highThreatIds.length > 0
              ? Object.keys(state.countries).filter(
                  (oid) =>
                    oid !== cid &&
                    !state.countries[oid]?.eliminated &&
                    !state.countries[oid]?.isHuman &&
                    !highThreatIds.includes(oid)
                )
              : [];
          const candidateList = Array.from(new Set([...neighborCountries, ...coalitionPartners.slice(0, 12)]));

          for (const nbCid of candidateList) {
            if (country.vassalOfId === nbCid) continue;
            const rel = getRelation(state.relations, cid, nbCid);
            if (rel.atWar) continue;
            const nbCountry = state.countries[nbCid];
            if (!nbCountry || nbCountry.eliminated || nbCountry.vassalOfId === cid) continue;
            const nbStrength = getCountryStrength(state, nbCid);
            const cd = country.diplomacyCooldowns || {};
            const isNeighbor = neighborCountries.has(nbCid);

            const holdsFormableTarget =
              isNeighbor &&
              Array.from(desiredFormableTargetProvs).some((pid) => state.provinces[pid]?.controllerId === nbCid);
            const truceActive = Boolean(rel.truceUntilDay && state.day < rel.truceUntilDay);
            const sharedThreatExists = highThreatIds.some((tid) => {
              if (tid === nbCid) return false;
              const rMe = getRelation(state.relations, cid, tid);
              const rPartner = getRelation(state.relations, nbCid, tid);
              return !rMe.allied && !rPartner.allied && rMe.opinion < 15 && rPartner.opinion < 15;
            });

            if (
              isNeighbor &&
              !truceActive &&
              !rel.allied &&
              !rel.nonAggression &&
              !rel.defensivePact &&
              country.diplomacyPoints >= 40 &&
              myStrength >= Math.max(12, nbStrength * (holdsFormableTarget ? 1.2 : 1.45)) &&
              (country.ideology !== 'democracy' || holdsFormableTarget) &&
              myWarWeariness < 35 &&
              Math.random() < 0.35
            ) {
              executeAction(state, mapData, cid, {
                type: 'DIPLOMACY_ACTION',
                targetCountryId: nbCid,
                action: 'declare_war',
              });
              break;
            } else if (
              !nbCountry.isHuman &&
              hasCapacity &&
              rel.defensivePact &&
              !rel.allied &&
              sharedThreatExists &&
              !cd[`form_alliance_${nbCid}`] &&
              country.diplomacyPoints >= 20 &&
              evaluateDiplomaticProposal(state, cid, nbCid, 'form_alliance').accept
            ) {
              executeAction(state, mapData, cid, {
                type: 'DIPLOMACY_ACTION',
                targetCountryId: nbCid,
                action: 'form_alliance',
              });
              break;
            } else if (
              !nbCountry.isHuman &&
              hasCapacity &&
              !rel.defensivePact &&
              !rel.allied &&
              !cd[`defensive_pact_${nbCid}`] &&
              (nbCountry.ideology === country.ideology || sharedThreatExists) &&
              evaluateDiplomaticProposal(state, cid, nbCid, 'defensive_pact').accept &&
              Math.random() < (sharedThreatExists ? 0.65 : 0.35)
            ) {
              executeAction(state, mapData, cid, {
                type: 'DIPLOMACY_ACTION',
                targetCountryId: nbCid,
                action: 'defensive_pact',
              });
              break;
            } else if (
              !nbCountry.isHuman &&
              isNeighbor &&
              hasCapacity &&
              !rel.tradeAgreement &&
              !rel.embargoedByA &&
              !rel.embargoedByB &&
              !cd[`trade_agreement_${nbCid}`] &&
              nbCountry.ideology === country.ideology &&
              evaluateDiplomaticProposal(state, cid, nbCid, 'trade_agreement').accept
            ) {
              executeAction(state, mapData, cid, {
                type: 'DIPLOMACY_ACTION',
                targetCountryId: nbCid,
                action: 'trade_agreement',
              });
              break;
            }
          }
        }
      }
    }
  }
}
