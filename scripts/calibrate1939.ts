import fs from 'fs';
import path from 'path';
import type { GameState, MapDataStatic } from '../src/shared/types.ts';
import {
  applyClientAction,
  clearOrphanSystemPauses,
  createInitialGameState,
  tickGameDay,
} from '../server/engine/GameEngine.ts';
import {
  computeCountryPowerBreakdown,
  getArmyTotal,
  getRelation,
} from '../src/shared/utils/gameHelpers.ts';

const euMap: MapDataStatic = JSON.parse(
  fs.readFileSync(path.resolve('src/shared/data/mapData.json'), 'utf8')
);
const worldMap: MapDataStatic = JSON.parse(
  fs.readFileSync(path.resolve('src/shared/data/worldMapData.json'), 'utf8')
);

function stepDay(state: GameState, mapData: MapDataStatic) {
  state.paused = false;
  clearOrphanSystemPauses(state);
  if (state.pauseReasons) state.pauseReasons = [];
  tickGameDay(state, mapData);
  // Ensure no orphan pause stalls headless simulation
  state.paused = false;
  if (state.pauseReasons) state.pauseReasons = [];
}

function getControlledProvinces(state: GameState, cid: string): string[] {
  return Object.values(state.provinces)
    .filter((p) => p.controllerId === cid)
    .map((p) => p.id);
}

function getOwnedOriginally(state: GameState, cid: string): string[] {
  return Object.values(state.provinces)
    .filter((p) => p.ownerId === cid)
    .map((p) => p.id);
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function printInitialSnapshot() {
  const s = createInitialGameState({
    roomId: 'calib-snap-eu',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: {},
    historicalMode: 'strict',
    mapData: euMap,
  });
  console.log('\n=== DAY 0 COMPOSITE POWER & ECONOMY (1939_hist, Europe) ===');
  for (const cid of ['GER', 'POL', 'FRA', 'UK', 'RUS', 'ITA', 'FIN', 'GRE', 'TUR', 'ROM', 'BEL', 'NED']) {
    const c = s.countries[cid];
    if (!c) continue;
    const pb = computeCountryPowerBreakdown(s, cid);
    const totalTroops = Object.values(s.armies)
      .filter((a) => a.countryId === cid)
      .reduce((acc, a) => acc + getArmyTotal(a.units), 0);
    const totalAir = Object.values(s.airWings)
      .filter((w) => w.countryId === cid)
      .reduce((acc, w) => acc + w.count, 0);
    console.log(
      `${cid.padEnd(4)} | Power:${String(pb.total).padStart(4)} (Army:${String(pb.army).padStart(3)} Air:${String(pb.air).padStart(3)} Nav:${String(pb.navy).padStart(3)} Ind:${String(pb.industry).padStart(3)} Tech:${String(pb.tech).padStart(3)}) | Troops:${String(totalTroops).padStart(3)}K Air:${String(totalAir).padStart(3)} | NetInc:${String(c.economy.netIncome).padStart(5)} | Mob:${c.mobilizationRate}`
    );
  }

  const ws = createInitialGameState({
    roomId: 'calib-snap-world',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: {},
    historicalMode: 'strict',
    mapData: worldMap,
  });
  console.log('\n=== DAY 0 COMPOSITE POWER (1939_hist, World) ===');
  for (const cid of ['USA', 'JPN', 'CHN', 'GER', 'RUS', 'UK']) {
    const c = ws.countries[cid];
    if (!c) continue;
    const pb = computeCountryPowerBreakdown(ws, cid);
    console.log(
      `${cid.padEnd(4)} | Power:${String(pb.total).padStart(4)} (Army:${String(pb.army).padStart(3)} Air:${String(pb.air).padStart(3)} Nav:${String(pb.navy).padStart(3)} Ind:${String(pb.industry).padStart(3)} Tech:${String(pb.tech).padStart(3)}) | NetInc:${String(c.economy.netIncome).padStart(5)}`
    );
  }
}

interface SimSummary {
  label: string;
  runs: number;
  attackerWins: number;
  defenderHolds: number;
  stalemates: number;
  avgDays: number;
  avgWarsawDays?: number;
  avgAtkCas: number;
  avgDefCas: number;
}

function runGerVsPol(runs: number): SimSummary {
  let gerWins = 0;
  let polWins = 0;
  let stalemates = 0;
  const winDays: number[] = [];
  const warsawDays: number[] = [];
  const atkCas: number[] = [];
  const defCas: number[] = [];

  for (let r = 0; r < runs; r++) {
    const state = createInitialGameState({
      roomId: `ger-pol-${r}`,
      mode: 'singleplayer',
      scenarioId: '1939_hist',
      difficulty: 'normal',
      victoryThreshold: 75,
      humanAssignments: {},
      historicalMode: 'strict',
      mapData: euMap,
    });

    let warsawDay: number | null = null;
    let collapseDay: number | null = null;
    let polWinDay: number | null = null;

    for (let d = 0; d < 65; d++) {
      stepDay(state, euMap);

      const pol = state.countries['POL'];
      const ger = state.countries['GER'];
      const polOwned = getControlledProvinces(state, 'POL').filter((id) =>
        id.startsWith('pol_')
      );
      const warsawCtrl = state.provinces['pol_warsaw']?.controllerId;

      if (warsawDay === null && warsawCtrl && warsawCtrl !== 'POL') {
        warsawDay = state.day;
      }

      const collapsed =
        !pol ||
        pol.eliminated ||
        pol.exileGovernment ||
        polOwned.length === 0 ||
        (warsawCtrl === 'GER' && polOwned.length <= 1 && !getRelation(state.relations, 'GER', 'POL').atWar === false);

      if (collapseDay === null && (pol?.eliminated || pol?.exileGovernment || polOwned.length === 0 || (warsawCtrl !== 'POL' && polOwned.length <= 1))) {
        collapseDay = state.day;
        break;
      }

      if (ger?.eliminated || state.provinces['ger_berlin']?.controllerId === 'POL') {
        polWinDay = state.day;
        break;
      }
    }

    const gerCasualties = state.countries['GER']?.totalCasualtiesTaken || 0;
    const polCasualties = state.countries['POL']?.totalCasualtiesTaken || 0;
    atkCas.push(gerCasualties);
    defCas.push(polCasualties);

    if (collapseDay !== null) {
      gerWins++;
      winDays.push(collapseDay);
      if (warsawDay !== null) warsawDays.push(warsawDay);
    } else if (polWinDay !== null) {
      polWins++;
      winDays.push(polWinDay);
    } else {
      stalemates++;
      winDays.push(65);
      if (warsawDay !== null) warsawDays.push(warsawDay);
    }
  }

  return {
    label: 'GER vs POL (Eylul 1939, AI vs AI)',
    runs,
    attackerWins: gerWins,
    defenderHolds: polWins,
    stalemates,
    avgDays: +avg(winDays).toFixed(1),
    avgWarsawDays: warsawDays.length > 0 ? +avg(warsawDays).toFixed(1) : undefined,
    avgAtkCas: +avg(atkCas).toFixed(1),
    avgDefCas: +avg(defCas).toFixed(1),
  };
}

function runGerVsFraMay1940(runs: number): SimSummary {
  let gerWins = 0;
  let fraHolds = 0;
  let stalemates = 0;
  const days: number[] = [];
  const atkCas: number[] = [];
  const defCas: number[] = [];

  for (let r = 0; r < runs; r++) {
    const state = createInitialGameState({
      roomId: `ger-fra-${r}`,
      mode: 'singleplayer',
      scenarioId: '1939_hist',
      difficulty: 'normal',
      victoryThreshold: 75,
      humanAssignments: {},
      historicalMode: 'strict',
      mapData: euMap,
    });

    // Run organically through Phoney War + Fall Gelb (day 252 -> 340)
    let gerStartCas = 0;
    let fraStartCas = 0;
    let parisFallDay: number | null = null;
    let fraCollapseDay: number | null = null;

    for (let d = 0; d < 350; d++) {
      if (state.day === 251) {
        gerStartCas = state.countries['GER']?.totalCasualtiesTaken || 0;
        fraStartCas = state.countries['FRA']?.totalCasualtiesTaken || 0;
      }
      stepDay(state, euMap);

      if (state.day >= 252) {
        const fra = state.countries['FRA'];
        const fraProvs = getControlledProvinces(state, 'FRA').filter((id) =>
          id.startsWith('fra_')
        );
        const parisCtrl = state.provinces['fra_paris']?.controllerId;
        if (parisFallDay === null && parisCtrl === 'GER') {
          parisFallDay = state.day - 252;
        }
        if (
          fra?.eliminated ||
          fra?.exileGovernment ||
          (parisCtrl === 'GER' && fraProvs.length <= 3) ||
          !getRelation(state.relations, 'GER', 'FRA').atWar // Compiegne ceasefire
        ) {
          if (parisCtrl === 'GER' || fraProvs.length <= 4) {
            fraCollapseDay = Math.max(1, state.day - 252);
            break;
          }
        }
      }
    }

    atkCas.push(Math.max(0, (state.countries['GER']?.totalCasualtiesTaken || 0) - gerStartCas));
    defCas.push(Math.max(0, (state.countries['FRA']?.totalCasualtiesTaken || 0) - fraStartCas));

    if (fraCollapseDay !== null) {
      gerWins++;
      days.push(fraCollapseDay);
    } else {
      const fraCtrl = getControlledProvinces(state, 'FRA').filter((id) => id.startsWith('fra_')).length;
      if (fraCtrl >= 6) fraHolds++;
      else stalemates++;
      days.push(98);
    }
  }

  return {
    label: 'GER vs FRA (Fall Gelb, Mayis 1940)',
    runs,
    attackerWins: gerWins,
    defenderHolds: fraHolds,
    stalemates,
    avgDays: +avg(days).toFixed(1),
    avgAtkCas: +avg(atkCas).toFixed(1),
    avgDefCas: +avg(defCas).toFixed(1),
  };
}

function runDirectConflict(
  label: string,
  runs: number,
  mapData: MapDataStatic,
  attackerId: string,
  defenderId: string,
  maxDays: number,
  setupHook?: (state: GameState) => void
): SimSummary {
  let atkWins = 0;
  let defWins = 0;
  let stalemates = 0;
  const days: number[] = [];
  const atkCas: number[] = [];
  const defCas: number[] = [];

  for (let r = 0; r < runs; r++) {
    const state = createInitialGameState({
      roomId: `dir-${attackerId}-${defenderId}-${r}`,
      mode: 'singleplayer',
      scenarioId: '1939_hist',
      difficulty: 'normal',
      victoryThreshold: 75,
      humanAssignments: {},
      historicalMode: 'free', // isolate the specific war
      mapData,
    });

    // Clear POL-GER starting war if unrelated
    if (!(attackerId === 'GER' && defenderId === 'POL')) {
      const gp = getRelation(state.relations, 'GER', 'POL');
      gp.atWar = false;
    }

    if (setupHook) setupHook(state);

    // Declare war attacker -> defender
    state.countries[attackerId].diplomacyPoints = 100;
    applyClientAction(state, mapData, attackerId, {
      type: 'DIPLOMACY_ACTION',
      targetCountryId: defenderId,
      action: 'declare_war',
    });

    const defOrigCount = getOwnedOriginally(state, defenderId).length;
    let ended = false;

    for (let d = 0; d < maxDays; d++) {
      stepDay(state, mapData);
      const def = state.countries[defenderId];
      const atk = state.countries[attackerId];
      const defCoreLeft = getControlledProvinces(state, defenderId).filter((id) =>
        state.provinces[id]?.ownerId === defenderId
      ).length;

      if (def?.eliminated || def?.exileGovernment || defCoreLeft === 0 || (defCoreLeft <= Math.floor(defOrigCount * 0.25) && def.capitalFallen)) {
        atkWins++;
        days.push(state.day);
        ended = true;
        break;
      }
      if (atk?.eliminated || !getRelation(state.relations, attackerId, defenderId).atWar) {
        if (defCoreLeft >= Math.ceil(defOrigCount * 0.6)) defWins++;
        else stalemates++;
        days.push(state.day);
        ended = true;
        break;
      }
    }

    if (!ended) {
      const defCoreLeft = getControlledProvinces(state, defenderId).filter((id) =>
        state.provinces[id]?.ownerId === defenderId
      ).length;
      if (defCoreLeft >= defOrigCount) {
        defWins++;
      } else {
        stalemates++;
      }
      days.push(maxDays);
    }

    atkCas.push(state.countries[attackerId]?.totalCasualtiesTaken || 0);
    defCas.push(state.countries[defenderId]?.totalCasualtiesTaken || 0);
  }

  return {
    label,
    runs,
    attackerWins: atkWins,
    defenderHolds: defWins,
    stalemates,
    avgDays: +avg(days).toFixed(1),
    avgAtkCas: +avg(atkCas).toFixed(1),
    avgDefCas: +avg(defCas).toFixed(1),
  };
}

function runHumanPolandDefense(runs: number): SimSummary {
  let gerWins = 0;
  let polHolds = 0;
  let stalemates = 0;
  const days: number[] = [];
  const atkCas: number[] = [];
  const defCas: number[] = [];

  for (let r = 0; r < runs; r++) {
    const state = createInitialGameState({
      roomId: `human-pol-${r}`,
      mode: 'singleplayer',
      scenarioId: '1939_hist',
      difficulty: 'normal',
      victoryThreshold: 75,
      humanAssignments: { POL: 'human-player' },
      historicalMode: 'strict',
      mapData: euMap,
    });

    // Day 0 human preparation:
    // 1. Set recruit province to Warsaw & assign Sikorski to Warsaw army
    applyClientAction(state, euMap, 'POL', { type: 'SET_RECRUIT_PROVINCE', provinceId: 'pol_warsaw' });
    const warsawArmy = Object.values(state.armies).find(
      (a) => a.countryId === 'POL' && a.provinceId === 'pol_warsaw'
    );
    if (warsawArmy) {
      applyClientAction(state, euMap, 'POL', {
        type: 'ASSIGN_COMMANDER',
        armyId: warsawArmy.id,
        commanderId: 'cmd_pol_sikorski',
      });
    }
    // 2. Pull exposed Danzig/Corridor army back to Warsaw for strong Vistula defense
    for (const army of Object.values(state.armies)) {
      if (army.countryId !== 'POL') continue;
      if (army.provinceId === 'pol_danzig') {
        applyClientAction(state, euMap, 'POL', {
          type: 'MOVE_ARMY',
          armyId: army.id,
          targetProvinceId: 'pol_warsaw',
        });
      }
      applyClientAction(state, euMap, 'POL', {
        type: 'SET_ARMY_TACTICAL_PLAN',
        armyId: army.id,
        tacticalPlan: 'entrench',
      });
    }
    // 3. Create defensive entrench frontline order against GER
    const polArmies = Object.values(state.armies)
      .filter((a) => a.countryId === 'POL')
      .map((a) => a.id);
    applyClientAction(state, euMap, 'POL', {
      type: 'SET_FRONTLINE_ORDER',
      targetCountryId: 'GER',
      posture: 'entrench',
      armyIds: polArmies,
    });
    // 4. Build fortress in Warsaw & raise conscription law when possible
    applyClientAction(state, euMap, 'POL', {
      type: 'BUILD_PROVINCE',
      provinceId: 'pol_warsaw',
      building: 'military_base',
    });

    let collapsedAt: number | null = null;

    for (let d = 0; d < 90; d++) {
      // Human daily decisions: recruit AT & infantry in Warsaw, resolve events smartly, hold_line in battles
      const pol = state.countries['POL'];
      if (pol && !pol.eliminated) {
        for (const ev of (state.activeEvents || []).filter((e) => e.countryId === 'POL')) {
          const best = ev.choices[0];
          if (best) {
            applyClientAction(state, euMap, 'POL', {
              type: 'RESOLVE_EVENT',
              instanceId: ev.instanceId,
              choiceId: best.id,
            });
          }
        }
        if (pol.policies?.conscriptionLaw !== 'extensive' && (pol.politics?.politicalPower ?? 0) >= 22) {
          applyClientAction(state, euMap, 'POL', {
            type: 'SET_CONSCRIPTION_LAW',
            law: 'extensive',
          });
        }
        if (pol.money >= 2200 && pol.manpower >= 2000 && (pol.recruitmentQueue?.length || 0) < 3) {
          applyClientAction(state, euMap, 'POL', {
            type: 'RECRUIT_UNIT',
            unitType: d % 2 === 0 ? 'antitank' : 'infantry',
          });
        }
        for (const b of Object.values(state.battles)) {
          if (b.defenderCountryId === 'POL' && !b.defender.tacticalChoice) {
            applyClientAction(state, euMap, 'POL', {
              type: 'SET_BATTLE_TACTIC',
              battleId: b.id,
              tactic: 'hold_line',
            });
          }
        }
      }

      stepDay(state, euMap);

      const polAfter = state.countries['POL'];
      const polProvs = getControlledProvinces(state, 'POL').filter((id) => id.startsWith('pol_'));
      const warsawCtrl = state.provinces['pol_warsaw']?.controllerId;
      if (!polAfter || polAfter.eliminated || polAfter.exileGovernment || polProvs.length === 0 || (warsawCtrl !== 'POL' && polProvs.length <= 1)) {
        collapsedAt = state.day;
        break;
      }
    }

    atkCas.push(state.countries['GER']?.totalCasualtiesTaken || 0);
    defCas.push(state.countries['POL']?.totalCasualtiesTaken || 0);

    if (collapsedAt !== null) {
      gerWins++;
      days.push(collapsedAt);
    } else {
      const polProvs = getControlledProvinces(state, 'POL').filter((id) => id.startsWith('pol_'));
      if (polProvs.length >= 2) polHolds++;
      else stalemates++;
      days.push(90);
    }
  }

  return {
    label: 'GER vs Insan POL (Akilli Savunma, 90g)',
    runs,
    attackerWins: gerWins,
    defenderHolds: polHolds,
    stalemates,
    avgDays: +avg(days).toFixed(1),
    avgAtkCas: +avg(atkCas).toFixed(1),
    avgDefCas: +avg(defCas).toFixed(1),
  };
}

function main() {
  const t0 = Date.now();
  printInitialSnapshot();

  const results: SimSummary[] = [];
  results.push(runGerVsPol(70));
  results.push(runGerVsFraMay1940(20));
  results.push(runDirectConflict('RUS vs FIN (Kis Savasi, 90g)', 20, euMap, 'RUS', 'FIN', 90));
  results.push(
    runDirectConflict('ITA vs GRE (Balkan Daglari, 90g)', 20, euMap, 'ITA', 'GRE', 90, (state) => {
      // Simulate Italian-occupied Albania staging corridor
      const albRel = getRelation(state.relations, 'ITA', 'ALB');
      albRel.militaryAccess = true;
      albRel.nonAggression = true;
      const itaArmy = Object.values(state.armies).find((a) => a.countryId === 'ITA');
      if (itaArmy && state.provinces['alb_tirana']) {
        state.provinces['alb_tirana'].controllerId = 'ITA';
      }
    })
  );
  results.push(runDirectConflict('JPN vs CHN (Dunya Haritasi, 90g)', 20, worldMap, 'JPN', 'CHN', 90));
  results.push(runHumanPolandDefense(5));

  console.log('\n=== CALIBRATION SUMMARY ===');
  for (const r of results) {
    const atkPct = ((r.attackerWins / r.runs) * 100).toFixed(1);
    const defPct = ((r.defenderHolds / r.runs) * 100).toFixed(1);
    const stalePct = ((r.stalemates / r.runs) * 100).toFixed(1);
    console.log(
      `${r.label.padEnd(38)} | Runs:${String(r.runs).padStart(2)} | AtkWin:${String(r.attackerWins).padStart(2)} (${atkPct}%) | DefHold:${String(r.defenderHolds).padStart(2)} (${defPct}%) | Stale:${String(r.stalemates).padStart(2)} (${stalePct}%) | AvgDays:${String(r.avgDays).padStart(5)}${r.avgWarsawDays !== undefined ? ` (Warsaw:${r.avgWarsawDays}d)` : ''} | AvgCas Atk:${r.avgAtkCas}K Def:${r.avgDefCas}K`
    );
  }
  console.log(`Total elapsed: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main();
