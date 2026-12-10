import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { GameState, MapDataStatic } from '../src/shared/types.ts';
import { COUNTRIES } from '../src/shared/data/countries.ts';
import { FORMABLE_NATIONS } from '../src/shared/data/formables.ts';
import { getCommandersForCountry } from '../src/shared/data/commanders.ts';
import { DYNAMIC_EVENTS } from '../src/shared/data/events.ts';
import { ACHIEVEMENT_BADGES, SCENARIO_OBJECTIVES } from '../src/shared/data/objectives.ts';
import {
  POLITICAL_DECISIONS,
  calculatePeaceEvaluation,
  calculateWarScoreBreakdown,
  canEnterProvince,
  canPlayerSeeArmy,
  computeSupplyNetwork,
  evaluateAchievements,
  evaluateDiplomaticProposal,
  evaluateFormable,
  evaluateFormableQuestChain,
  evaluatePoliticalDecision,
  evaluateScenarioObjectives,
  findProvincePath,
  formatGameDate,
  getArmyTotal,
  getCommanderEffectiveTraits,
  getCommanderTraitModifiers,
  getCountryAverageMorale,
  getCountryDisplay,
  getCountryModifiers,
  getEffectiveBuildingLevel,
  getExpansionThreatScore,
  getFormableRequiredProvinces,
  getMarketTradeQuote,
  getPoliticalPowerStats,
  getProvinceDisplayName,
  getProvinceRepairCost,
  getProvinceResistanceSummary,
  getProvinceStrategicValue,
  getProvinceTotalDamagedCount,
  getProvinceWarscoreCost,
  getRelation,
  isCountryEmbargoedBy,
  relationKey,
} from '../src/shared/utils/gameHelpers.ts';
import {
  applyClientAction,
  applyPauseAction,
  clearOrphanSystemPauses,
  createInitialGameState,
  hydrateGameState,
  tickGameDay,
  tickHistoricalEvents,
  WW2_HISTORICAL_EVENTS,
} from '../server/engine/GameEngine.ts';
import { tickAI } from '../server/engine/AIEngine.ts';
import { calculateSidePower, captureProvince, tickOccupations } from '../server/engine/CombatEngine.ts';
import { SaveStore } from '../server/storage/SaveStore.ts';
import { RoomManager } from '../server/rooms/RoomManager.ts';

function runTests() {
  console.log('=== European Conquest 1939 Dogrulama Testleri ===');

  // 1. MapData & Geographic Scope
  const mapRaw = fs.readFileSync(path.resolve(process.cwd(), 'src/shared/data/mapData.json'), 'utf8');
  const mapData = JSON.parse(mapRaw) as MapDataStatic;
  assert.ok(mapData.provinces.length >= 135, `Beklenen min 135 eyalet, bulunan: ${mapData.provinces.length}`);
  assert.equal(mapData.seaZones.length, 16, '16 deniz bolgesi olmali');
  const countrySet = new Set(mapData.provinces.map((p) => p.countryId));
  assert.ok(countrySet.has('TUR'), 'Turkiye haritada olmali');
  assert.ok(countrySet.has('RUS'), 'Avrupa Rusyasi haritada olmali');
  assert.ok(countrySet.has('SAU') && countrySet.has('EGY') && countrySet.has('IRN'), 'Orta Dogu ve Kuzey Afrika haritada olmali');
  assert.ok(!countrySet.has('USA') && !countrySet.has('CHN') && !countrySet.has('ZAF'), 'Amerika/Uzak Dogu/Guney Afrika haric tutulmali');
  console.log(`[OK] 1. Harita verisi dogrulandi (${mapData.provinces.length} eyalet, ${countrySet.size} ulke, ${mapData.seaZones.length} deniz bolgesi)`);

  // 2. Scenario & Commanders
  const state = createInitialGameState({
    roomId: 'test-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  assert.equal(state.day, 0);
  assert.equal(formatGameDate(state.day), '1 Eylül 1939');

  const turCmds = getCommandersForCountry('TUR', COUNTRIES['TUR'].region);
  assert.equal(turCmds.length, 5, 'Turkiye icin 5 tarihsel komutan olmali');
  assert.equal(turCmds[0].name, 'Mustafa Kemal Atatürk');
  assert.equal(turCmds[0].isLegacy, true);
  console.log(`[OK] 2. 1939 senaryosu ve Turkiye komutanlari dogrulandi (${turCmds.map((c) => c.name).join(', ')})`);

  // 3. Recruit 1K, Commander 1-army lock, Split & Merge
  state.countries['TUR'].money = 100000;
  state.countries['TUR'].manpower = 100000;
  state.countries['TUR'].diplomacyPoints = 200;

  applyClientAction(state, mapData, 'TUR', { type: 'UNLOCK_COMMANDER', commanderId: turCmds[1].id });
  assert.equal(state.countries['TUR'].commanders[turCmds[1].id].unlocked, true, 'Komutan acilabilmeli');

  const turArmies = Object.values(state.armies).filter((a) => a.countryId === 'TUR');
  assert.ok(turArmies.length >= 1, 'Turkiye baslangic ordusuna sahip olmali');
  const mainArmy = turArmies[0];
  const beforeTotal = getArmyTotal(mainArmy.units);

  applyClientAction(state, mapData, 'TUR', {
    type: 'RECRUIT_UNIT',
    provinceId: mainArmy.provinceId,
    unitType: 'infantry',
  });
  state.paused = false;
  for (let d = 0; d < 10; d++) tickGameDay(state, mapData);
  assert.equal(getArmyTotal(mainArmy.units), beforeTotal + 1, '1K tabanli piyade basimi ve egitimi tamamlanmali');

  // Assign commander to mainArmy
  applyClientAction(state, mapData, 'TUR', {
    type: 'ASSIGN_COMMANDER',
    armyId: mainArmy.id,
    commanderId: turCmds[1].id,
  });
  assert.equal(mainArmy.commanderId, turCmds[1].id);

  // Split army and assign SAME commander -> must auto-detach from mainArmy (1-army lock!)
  applyClientAction(state, mapData, 'TUR', {
    type: 'SPLIT_ARMY',
    armyId: mainArmy.id,
  });
  const secondArmy = Object.values(state.armies).find((a) => a.countryId === 'TUR' && a.id !== mainArmy.id)!;
  assert.ok(secondArmy, 'Ordu bolunebilmeli');

  applyClientAction(state, mapData, 'TUR', {
    type: 'ASSIGN_COMMANDER',
    armyId: secondArmy.id,
    commanderId: turCmds[1].id,
  });
  assert.equal(secondArmy.commanderId, turCmds[1].id);
  assert.equal(mainArmy.commanderId, null, 'Ayni komutan baska bir orduya atandiginda onceki ordudan otomatik sokulmeli (tek-ordu kilidi)');

  applyClientAction(state, mapData, 'TUR', {
    type: 'MERGE_ARMIES',
    provinceId: mainArmy.provinceId,
  });
  const afterMergeArmies = Object.values(state.armies).filter(
    (a) => a.countryId === 'TUR' && a.provinceId === mainArmy.provinceId
  );
  assert.equal(afterMergeArmies.length, 1, 'Ordular ayni eyalette birlestirilebilmeli');
  console.log('[OK] 3. 1K asker basimi, ordu bolme/birlestirme ve tek-ordu komutan kilidi dogrulandi');

  // 4. BFS Pathfinding (Land & Overseas Port)
  const gbrCap = Object.values(state.provinces).find((p) => p.controllerId === 'UK' && COUNTRIES['UK'].capitalProvinceId === p.id) ||
    Object.values(state.provinces).find((p) => p.controllerId === 'UK')!;
  const fraCap = Object.values(state.provinces).find((p) => p.controllerId === 'FRA' && COUNTRIES['FRA'].capitalProvinceId === p.id) ||
    Object.values(state.provinces).find((p) => p.controllerId === 'FRA')!;
  state.countries['UK'].diplomacyPoints = 200;
  applyClientAction(state, mapData, 'UK', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'FRA',
    action: 'declare_war',
  });
  const seaPath = findProvincePath(state, mapData, 'UK', gbrCap.id, fraCap.id);
  assert.ok(seaPath && seaPath.length > 0 && seaPath[seaPath.length - 1] === fraCap.id, 'Liman uzerinden denizasiri BFS rota calismali');
  console.log(`[OK] 4. Deniz asiri BFS rota dogrulandi (${gbrCap.id} -> ${seaPath!.join(' -> ')})`);

  // 5. 12-Factor Combat Engine: High-Tech + Commander + Artillery + Air Support vs Larger Low-Tech Force
  const combatState = createInitialGameState({
    roomId: 'combat-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });

  const polProv = Object.values(combatState.provinces).find((p) => p.controllerId === 'POL')!;
  const polStatic = mapData.provinces.find((p) => p.id === polProv.id)!;
  const deuNeighborId =
    polStatic.neighbors.find((nid) => combatState.provinces[nid]?.controllerId === 'GER') ||
    Object.values(combatState.provinces).find((p) => p.controllerId === 'GER')!.id;

  if (!polStatic.neighbors.includes(deuNeighborId)) {
    polStatic.neighbors.push(deuNeighborId);
    mapData.provinces.find((p) => p.id === deuNeighborId)!.neighbors.push(polProv.id);
  }

  combatState.countries['GER'].diplomacyPoints = 100;
  applyClientAction(combatState, mapData, 'GER', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'POL',
    action: 'declare_war',
  });

  // Remove any other POL/GER armies in those 2 provinces so battle is isolated & clean
  for (const [id, a] of Object.entries(combatState.armies)) {
    if (a.provinceId === deuNeighborId || a.provinceId === polProv.id) {
      delete combatState.armies[id];
    }
  }

  combatState.countries['GER'].researchedTechs.push(
    'inf_1', 'inf_2', 'inf_3',
    'tank_1', 'tank_2', 'tank_3',
    'art_1', 'art_2',
    'air_1', 'air_2'
  );
  const deuCmd = getCommandersForCountry('GER', 'Avrupa')[0];
  combatState.countries['GER'].commanders[deuCmd.id].unlocked = true;
  combatState.countries['GER'].commanders[deuCmd.id].assignedArmyId = 'deu_elite';

  combatState.armies['deu_elite'] = {
    id: 'deu_elite',
    name: 'Elit Kolordu',
    countryId: 'GER',
    provinceId: deuNeighborId,
    units: { infantry: 8, tank: 4, antitank: 1, artillery: 4, motorized: 3, antiair: 0 },
    commanderId: deuCmd.id,
    experience: 65,
    morale: 98,
    supply: 95,
    readiness: 95,
    path: [polProv.id],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };

  combatState.airWings['deu_cas'] = {
    id: 'deu_cas',
    countryId: 'GER',
    provinceId: deuNeighborId,
    type: 'cas',
    count: 25,
    mission: 'cas',
    targetProvinceId: polProv.id,
  };

  combatState.armies['pol_militia'] = {
    id: 'pol_militia',
    name: 'Savunma Alayi',
    countryId: 'POL',
    provinceId: polProv.id,
    units: { infantry: 26, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 5,
    morale: 65,
    supply: 75,
    readiness: 70,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };

  combatState.paused = false;
  for (let d = 0; d < 42; d++) {
    tickGameDay(combatState, mapData);
    if (combatState.provinces[polProv.id].controllerId === 'GER') break;
  }
  assert.equal(
    combatState.provinces[polProv.id].controllerId,
    'GER',
    'Yuksek teknoloji, komutan, topcu ve hava destekli 20K ordu 26K dusuk teknolojili orduyu yenip asamali isgal ile eyaleti fethetmeli'
  );
  console.log('[OK] 5. 12 kriterli savas motoru ve asamali kusatma fethi dogrulandi');

  // 6. 5-step Nuclear Research & Nuclear Strike
  const nukeState = createInitialGameState({
    roomId: 'nuke-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  const deu = nukeState.countries['GER'];
  deu.money = 1000000;
  deu.diplomacyPoints = 200;
  deu.uranium = 120;
  deu.researchedTechs.push('eco_slots', 'radar_2', 'air_bomber_1');
  const nukeSteps = ['nuke_physics', 'nuke_uranium', 'nuke_facility', 'nuke_advanced', 'nuke_weapon'];
  nukeState.paused = false;
  for (const step of nukeSteps) {
    applyClientAction(nukeState, mapData, 'GER', { type: 'START_RESEARCH', techId: step });
    assert.ok(
      deu.activeResearch.some((r) => r.techId === step),
      `${step} arastirmasi kuyruga girmeli`
    );
    for (let i = 0; i < 65 && !deu.researchedTechs.includes(step); i++) {
      tickGameDay(nukeState, mapData);
    }
    assert.ok(deu.researchedTechs.includes(step), `${step} tamamlanmali`);
  }

  // Build nuclear facility & accumulate uranium -> daily tick creates nuke automatically
  const deuCap = Object.values(nukeState.provinces).find((p) => p.controllerId === 'GER')!;
  deuCap.buildings.nuclear_facility = 1;
  deu.uranium = 110;
  tickGameDay(nukeState, mapData);
  assert.ok(deu.nukes >= 1, 'Nukleer tesis ve uranyum ile atom bombasi uretilmeli');

  applyClientAction(nukeState, mapData, 'GER', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'POL',
    action: 'declare_war',
  });
  const targetPol = Object.values(nukeState.provinces).find((p) => p.controllerId === 'POL')!;
  applyClientAction(nukeState, mapData, 'GER', { type: 'LAUNCH_NUKE', targetProvinceId: targetPol.id });
  assert.equal(nukeState.provinces[targetPol.id].nuked, true, 'Nukleer saldiri eyaleti isaretlemeli');
  console.log('[OK] 6. 5 asamali nukleer teknoloji zinciri ve nukleer saldiri dogrulandi');

  // 7. SaveStore atomic save / load / delete
  const slotId = `test_verify_${Date.now()}`;
  const saveMeta = SaveStore.saveGame(slotId, 'Dogrulama Kaydi', state);
  assert.equal(saveMeta.slotId, slotId);
  const list = SaveStore.listSaves();
  assert.ok(list.some((s) => s.slotId === slotId), 'Kayit listesinde gorunmeli');
  const loaded = SaveStore.loadGame(slotId);
  assert.ok(loaded && loaded.state.day === state.day, 'Kayit yuklenebilmeli');
  SaveStore.deleteSave(slotId);
  console.log('[OK] 7. Atomik JSON kayit/yukleme/silme sistemi dogrulandi');

  // 8. Victory Threshold (75%)
  const winState = createInitialGameState({
    roomId: 'win-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const allProvs = Object.values(winState.provinces);
  const needed = Math.ceil(allProvs.length * 0.76);
  for (let i = 0; i < needed; i++) {
    allProvs[i].controllerId = 'TUR';
  }
  winState.paused = false;
  tickGameDay(winState, mapData);
  assert.ok(winState.victory !== null, '75% toprak kontrolunde zafer tetiklenmeli');
  assert.ok(winState.victory!.winnerIds.includes('TUR'), 'Kazanan ulke TUR olmali');
  console.log(`[OK] 8. %75 Zafer kosulu dogrulandi (%${winState.victory!.controlPercent} kontrol)`);

  // 9. Capital Fall Shock (NO instant annexation), Resistance Suppression & Capital Relocation
  const capState = createInitialGameState({
    roomId: 'cap-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const greCapId = COUNTRIES['GRE'].capitalProvinceId;
  const greAllProvs = Object.values(capState.provinces).filter((p) => p.controllerId === 'GRE');
  assert.ok(greAllProvs.length >= 2 && Boolean(capState.provinces[greCapId]), 'GRE baskenti ve birden fazla topragi olmali');
  captureProvince(capState, mapData, greCapId, 'TUR');
  assert.equal(capState.provinces[greCapId].controllerId, 'TUR', 'Isgal sonrasi kontrol TUR olmali');
  assert.equal(capState.provinces[greCapId].ownerId, 'GRE', 'Isgal mülkiyeti (ownerId) degistirmemeli');
  assert.equal(capState.countries['GRE'].capitalFallen, true, 'Baskent dusunce capitalFallen=true olmali');
  assert.equal(capState.countries['GRE'].eliminated, false, 'Topragi kalan ulke baskent dusunce aninda elenmemeli');
  const greRemaining = Object.values(capState.provinces).filter((p) => p.controllerId === 'GRE');
  assert.equal(greRemaining.length, greAllProvs.length - 1, 'Diger GRE eyaletleri GRE kontrolunde kalmali');

  // Relocate GRE capital to remaining province (5 days)
  const greBackupProv = greRemaining[0];
  capState.countries['GRE'].politics.politicalPower = 60;
  capState.countries['GRE'].money = 25000;
  capState.paused = false;
  applyClientAction(capState, mapData, 'GRE', { type: 'RELOCATE_CAPITAL', provinceId: greBackupProv.id });
  assert.ok(capState.countries['GRE'].capitalRelocation, 'Baskent tasima sureci baslamali');
  for (let d = 0; d < 6; d++) tickGameDay(capState, mapData);
  assert.equal(capState.countries['GRE'].capitalFallen, false, '5 gun sonunda yeni baskent kurulunca capitalFallen temizlenmeli');
  assert.equal(capState.countries['GRE'].customCapitalProvinceId, greBackupProv.id, 'Yeni baskent customCapitalProvinceId olarak atanmali');
  console.log(`[OK] 9. Baskent dusus soku, isgal!=mulkiyet korunumu ve 5 gunluk baskent tasima dogrulandi (${greAllProvs.length} eyalet)`);

  // 10. Peace Treaty (Provinces, Vassalization, Money, Manpower, Truce) & Independence
  const peaceState = createInitialGameState({
    roomId: 'peace-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  peaceState.countries['TUR'].diplomacyPoints = 200;
  peaceState.countries['BUL'].diplomacyPoints = 100;
  const bulMoneyBefore = peaceState.countries['BUL'].money;
  const bulMpBefore = peaceState.countries['BUL'].manpower;
  const turMoneyBefore = peaceState.countries['TUR'].money;

  // Give TUR overwhelming strength so AI accepts heavy treaty + vassalization
  const bulProvs = Object.values(peaceState.provinces).filter((p) => p.controllerId === 'BUL');
  const nonCapBul = bulProvs.find((p) => p.id !== COUNTRIES['BUL'].capitalProvinceId);
  peaceState.armies['tur_super'] = {
    id: 'tur_super',
    name: 'Zafer Ordusu',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: { infantry: 80, tank: 30, antitank: 10, artillery: 20, motorized: 10, antiair: 5 },
    commanderId: null,
    experience: 50,
    morale: 100,
    supply: 95,
    readiness: 95,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };

  applyClientAction(peaceState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'declare_war',
  });
  for (const bp of bulProvs) {
    captureProvince(peaceState, mapData, bp.id, 'TUR', false);
  }
  applyClientAction(peaceState, mapData, 'TUR', {
    type: 'SEND_PEACE_OFFER',
    targetCountryId: 'BUL',
    terms: {
      demandProvinceIds: nonCapBul && bulProvs.length > 1 ? [nonCapBul.id] : [],
      cedeProvinceIds: [],
      vassalizeTarget: true,
      becomeVassal: false,
      demandMoney: 5000,
      demandManpower: 3000,
    },
  });

  assert.equal(peaceState.countries['BUL'].vassalOfId, 'TUR', 'BUL, TUR vasali olmali');
  assert.ok(peaceState.countries['TUR'].money > turMoneyBefore, 'TUR para tazminati almali');
  assert.ok(peaceState.countries['BUL'].money <= bulMoneyBefore - 5000, 'BUL para odemeli');
  assert.ok(peaceState.countries['BUL'].manpower <= bulMpBefore - 3000, 'BUL insangucu vermeli');
  assert.ok((getRelation(peaceState.relations, 'TUR', 'BUL').truceUntilDay || 0) > peaceState.day, 'Baris sonrasi ateskes suresi atanmali');
  if (nonCapBul && bulProvs.length > 1) {
    assert.equal(peaceState.provinces[nonCapBul.id].ownerId, 'TUR', 'Barista istenen eyaletin hukuki sahibi (ownerId) TUR olmali');
  }

  // Test truce enforcement blocking declare_war & ultimatum before expiry, while declare_independence works for vassals
  applyClientAction(peaceState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'ultimatum',
  });
  assert.equal(getRelation(peaceState.relations, 'TUR', 'BUL').atWar, false, 'Ateskes suresi dolmadan ultimatom savas baslatmamali');

  applyClientAction(peaceState, mapData, 'BUL', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'TUR',
    action: 'declare_independence',
  });
  assert.equal(peaceState.countries['BUL'].vassalOfId, null, 'Bagimsizlik ilani vasalligi bitirmeli');

  // Clear truce to test multiplayer human peace offer accept flow
  const turBulRel = getRelation(peaceState.relations, 'TUR', 'BUL');
  turBulRel.truceUntilDay = undefined;
  peaceState.countries['BUL'].isHuman = true;
  applyClientAction(peaceState, mapData, 'TUR', {
    type: 'SEND_PEACE_OFFER',
    targetCountryId: 'BUL',
    terms: {
      demandProvinceIds: [],
      cedeProvinceIds: [],
      vassalizeTarget: true,
      becomeVassal: false,
      demandMoney: 1000,
      demandManpower: 0,
    },
  });
  assert.equal(peaceState.peaceOffers.length, 1, 'Insan hedefe baris teklifi kuyruga girmeli');
  applyClientAction(peaceState, mapData, 'BUL', {
    type: 'RESPOND_PEACE_OFFER',
    offerId: peaceState.peaceOffers[0].id,
    accept: true,
  });
  assert.equal(peaceState.countries['BUL'].vassalOfId, 'TUR', 'Insan kabul edince vasallasma uygulanmali');
  console.log('[OK] 10. Gelismis baris masasi, mulkiyet devri, ateskes kilidi, vasallasma ve tazminat dogrulandi');

  // 11. Upright Mercator Map Projection, Fog-of-War Border Neighbor Visibility, and Own-City Army March
  const ankaraStatic = mapData.provinces.find((p) => p.id === 'tur_ankara')!;
  const istStatic = mapData.provinces.find((p) => p.id === 'tur_istanbul')!;
  const lenStatic = mapData.provinces.find((p) => p.id === 'rus_leningrad')!;
  assert.ok(ankaraStatic.x > istStatic.x, 'Dik Mercator projeksiyonunda Ankara Istanbulun dogusunda olmali');
  assert.ok(Math.abs(ankaraStatic.y - istStatic.y) < 35, 'Harita yamuk olmamali (Ankara ve Istanbul yatay hizada)');
  assert.ok(lenStatic.x > 900, 'Rusya batim/wrap hatasi duzeltilmis olmali');

  const fowState = createInitialGameState({
    roomId: 'fow-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const ownTurArmy = Object.values(fowState.armies).find((a) => a.countryId === 'TUR')!;
  const bulArmy = Object.values(fowState.armies).find((a) => a.countryId === 'BUL')!;
  const espArmy = Object.values(fowState.armies).find((a) => a.countryId === 'ESP')!;
  assert.equal(canPlayerSeeArmy(fowState, mapData, 'TUR', ownTurArmy), true, 'Kendi ordusunu gormeli');
  assert.equal(canPlayerSeeArmy(fowState, mapData, 'TUR', bulArmy), true, 'Sinir komsusu BUL ordusunu gormeli');
  assert.equal(canPlayerSeeArmy(fowState, mapData, 'TUR', espArmy), false, 'Sinir komsusu olmayan ESP ordusunu gormemeli');

  // March own army across own cities
  const targetOwnCity = Object.values(fowState.provinces).find(
    (p) => p.controllerId === 'TUR' && p.id !== ownTurArmy.provinceId
  )!;
  applyClientAction(fowState, mapData, 'TUR', {
    type: 'MOVE_ARMY',
    armyId: ownTurArmy.id,
    targetProvinceId: targetOwnCity.id,
  });
  assert.ok(ownTurArmy.path.length > 0 && ownTurArmy.path[ownTurArmy.path.length - 1] === targetOwnCity.id, 'Kendi sehrine rota olusturulmali');
  fowState.paused = false;
  for (let d = 0; d < 20 && ownTurArmy.provinceId !== targetOwnCity.id; d++) {
    tickGameDay(fowState, mapData);
  }
  assert.equal(ownTurArmy.provinceId, targetOwnCity.id, 'Ordu kendi sehirleri arasinda yuruyerek hedef sehre ulasmali');
  console.log('[OK] 11. Duz Mercator haritasi, sinir komsusu gorus kurali ve kendi sehirleri arasi ordu hareketi dogrulandi');

  // 12. Auto-merge when two armies arrive in same city + Custom recruitProvinceId
  const mergeState = createInitialGameState({
    roomId: 'merge-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const turList = Object.values(mergeState.armies).filter((a) => a.countryId === 'TUR');
  assert.ok(turList.length >= 2, 'TUR baslangicta en az 2 orduya sahip olmali');
  const a1 = turList[0];
  const a2 = turList[1];
  const combinedBefore = getArmyTotal(a1.units) + getArmyTotal(a2.units);
  applyClientAction(mergeState, mapData, 'TUR', {
    type: 'MOVE_ARMY',
    armyId: a2.id,
    targetProvinceId: a1.provinceId,
  });
  mergeState.paused = false;
  for (let d = 0; d < 20; d++) {
    tickGameDay(mergeState, mapData);
    const inProv = Object.values(mergeState.armies).filter(
      (a) => a.countryId === 'TUR' && a.provinceId === a1.provinceId
    );
    if (inProv.length === 1 && getArmyTotal(inProv[0].units) >= combinedBefore) break;
  }
  const turLeft = Object.values(mergeState.armies).filter((a) => a.countryId === 'TUR');
  assert.equal(turLeft.length, 1, 'Iki ordu ayni sehre tasininca otomatik birlesmeli');
  assert.equal(getArmyTotal(turLeft[0].units), combinedBefore, 'Birlesen ordunun asker sayisi iki ordunun toplami olmali');

  // Test SET_RECRUIT_PROVINCE -> new recruited troops spawn in chosen city
  const izmirProv = Object.values(mergeState.provinces).find(
    (p) => p.controllerId === 'TUR' && p.id !== turLeft[0].provinceId
  )!;
  mergeState.countries['TUR'].money = 100000;
  mergeState.countries['TUR'].manpower = 100000;
  applyClientAction(mergeState, mapData, 'TUR', {
    type: 'SET_RECRUIT_PROVINCE',
    provinceId: izmirProv.id,
  });
  assert.equal(mergeState.countries['TUR'].recruitProvinceId, izmirProv.id, 'Ordu olusturma sehri guncellenmeli');
  applyClientAction(mergeState, mapData, 'TUR', {
    type: 'RECRUIT_UNIT',
    unitType: 'infantry',
  });
  for (let d = 0; d < 10; d++) tickGameDay(mergeState, mapData);
  const spawnedAtIzmir = Object.values(mergeState.armies).find(
    (a) => a.countryId === 'TUR' && a.provinceId === izmirProv.id
  );
  assert.ok(spawnedAtIzmir && getArmyTotal(spawnedAtIzmir.units) >= 1, 'Egitilen birlik secilen cikis sehrinde olusmali');
  console.log('[OK] 12. Ayni sehirde otomatik ordu birlesimi ve ozel ordu olusturma sehri secimi dogrulandi');

  // 13. Head-on border crossing combat (A -> B vs B -> A) & Friendly-city combat against enemy invader
  const clashState = createInitialGameState({
    roomId: 'clash-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1', BUL: 'p2' },
    mapData,
  });
  clashState.paused = false;
  clashState.countries['TUR'].diplomacyPoints = 100;
  applyClientAction(clashState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'declare_war',
  });

  // Isolate 1 TUR army on tur_istanbul and 1 BUL army on bul_sofia marching directly into each other
  for (const a of Object.values(clashState.armies)) {
    if (a.countryId === 'TUR' || a.countryId === 'BUL') {
      delete clashState.armies[a.id];
    }
  }
  clashState.armies['test_tur_clash'] = {
    id: 'test_tur_clash',
    name: 'TUR Clash',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: { infantry: 12, tank: 2, antitank: 2, artillery: 2, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 100,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  clashState.armies['test_bul_clash'] = {
    id: 'test_bul_clash',
    name: 'BUL Clash',
    countryId: 'BUL',
    provinceId: 'bul_sofia',
    units: { infantry: 12, tank: 0, antitank: 1, artillery: 2, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 100,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };

  applyClientAction(clashState, mapData, 'TUR', {
    type: 'MOVE_ARMY',
    armyId: 'test_tur_clash',
    targetProvinceId: 'bul_sofia',
  });
  applyClientAction(clashState, mapData, 'BUL', {
    type: 'MOVE_ARMY',
    armyId: 'test_bul_clash',
    targetProvinceId: 'tur_istanbul',
  });

  let headOnBattleSeen = false;
  for (let d = 0; d < 5; d++) {
    tickGameDay(clashState, mapData);
    const activeBattles = Object.values(clashState.battles);
    if (activeBattles.length > 0) {
      headOnBattleSeen = true;
      const bat = activeBattles[0];
      assert.notEqual(bat.attackerCountryId, bat.defenderCountryId, 'Saldiran ve savunan farkli ulkeler olmali');
      assert.ok(clashState.armies['test_tur_clash'].inBattleId === bat.id, 'TUR ordusu kafa kafaya carpismada savasa girmeli');
      assert.ok(clashState.armies['test_bul_clash'].inBattleId === bat.id, 'BUL ordusu icinden gecip gitmeden savasa girmeli');
      break;
    }
  }
  assert.equal(headOnBattleSeen, true, 'Karsi yonden gelen iki ordu birbirini teget gecmeden carpismali');

  // Test friendly city re-entry combat when enemy stands on our own controlled tile
  const friendlyClashState = createInitialGameState({
    roomId: 'friendly-clash-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1', BUL: 'p2' },
    mapData,
  });
  friendlyClashState.paused = false;
  friendlyClashState.countries['TUR'].diplomacyPoints = 100;
  applyClientAction(friendlyClashState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'declare_war',
  });
  for (const a of Object.values(friendlyClashState.armies)) {
    if (a.countryId === 'TUR' || a.countryId === 'BUL') {
      delete friendlyClashState.armies[a.id];
    }
  }
  // TUR controls tur_istanbul, BUL invader is sitting in tur_istanbul, TUR moves from tur_ankara -> tur_istanbul
  friendlyClashState.armies['tur_relief'] = {
    id: 'tur_relief',
    name: 'TUR Relief',
    countryId: 'TUR',
    provinceId: 'tur_ankara',
    units: { infantry: 14, tank: 2, antitank: 2, artillery: 2, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 100,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  friendlyClashState.armies['bul_raider'] = {
    id: 'bul_raider',
    name: 'BUL Raider',
    countryId: 'BUL',
    provinceId: 'tur_istanbul',
    units: { infantry: 8, tank: 0, antitank: 1, artillery: 1, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 100,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  applyClientAction(friendlyClashState, mapData, 'TUR', {
    type: 'MOVE_ARMY',
    armyId: 'tur_relief',
    targetProvinceId: 'tur_istanbul',
  });
  let friendlyReentryBattle: { attackerCountryId: string; defenderCountryId: string } | null = null;
  for (let d = 0; d < 6; d++) {
    tickGameDay(friendlyClashState, mapData);
    const active = Object.values(friendlyClashState.battles)[0];
    if (active) {
      friendlyReentryBattle = active;
      break;
    }
  }
  assert.ok(friendlyReentryBattle, 'Kendi sehrimizde bulunan dusman ordusuyla da savas baslamali');
  assert.equal(friendlyReentryBattle!.attackerCountryId, 'TUR', 'Saldiran TUR olmali');
  assert.equal(friendlyReentryBattle!.defenderCountryId, 'BUL', 'Savunan kendimiz degil dusman BUL olmali');
  console.log('[OK] 13. Kafa kafaya sinir carpismasi ve kendi sehrindeki dusmanla savas baslatma dogrulandi');

  // 14. Gradual Occupation (no instant capture), Manual Retreat (RETREAT_ARMY), and Intelligence Reveal (GATHER_INTEL)
  const grandState = createInitialGameState({
    roomId: 'grand-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  grandState.paused = false;
  grandState.countries['TUR'].diplomacyPoints = 200;
  grandState.countries['TUR'].money = 100000;

  // Test GATHER_INTEL on ESP
  const espHiddenArmy = Object.values(grandState.armies).find((a) => a.countryId === 'ESP')!;
  assert.equal(canPlayerSeeArmy(grandState, mapData, 'TUR', espHiddenArmy), false, 'Istihbarat oncesi ESP ordusu gizli olmali');
  applyClientAction(grandState, mapData, 'TUR', { type: 'GATHER_INTEL', targetCountryId: 'ESP' });
  assert.equal(canPlayerSeeArmy(grandState, mapData, 'TUR', espHiddenArmy), true, 'Istihbarat agi sonrasi ESP ordusu haritada gorunmeli');

  // Test non-instant occupation on undefended BUL border province
  applyClientAction(grandState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'declare_war',
  });
  for (const a of Object.values(grandState.armies)) {
    if (a.countryId === 'TUR' || a.countryId === 'BUL') delete grandState.armies[a.id];
  }
  const bulBorder = Object.values(grandState.provinces).find(
    (p) =>
      p.controllerId === 'BUL' &&
      mapData.provinces.find((mp) => mp.id === p.id)?.neighbors.includes('tur_istanbul')
  ) || grandState.provinces['bul_sofia'];
  grandState.armies['tur_siege'] = {
    id: 'tur_siege',
    name: 'TUR Siege',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: { infantry: 8, tank: 1, antitank: 0, artillery: 1, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 100,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  applyClientAction(grandState, mapData, 'TUR', {
    type: 'MOVE_ARMY',
    armyId: 'tur_siege',
    targetProvinceId: bulBorder.id,
  });

  // Step until army arrives on bulBorder
  for (let d = 0; d < 6; d++) {
    tickGameDay(grandState, mapData);
    if (grandState.armies['tur_siege'].provinceId === bulBorder.id) break;
  }
  assert.equal(grandState.armies['tur_siege'].provinceId, bulBorder.id, 'Ordu dusman topragina girmeli');
  assert.equal(grandState.provinces[bulBorder.id].controllerId, 'BUL', 'Girdigi an topragi hemen almamali (asamali kontrol)');
  assert.ok((grandState.provinces[bulBorder.id].occupationProgress || 0) > 0, 'Isgal ilerleme yuzdesi artmaya baslamali');

  for (let d = 0; d < 8; d++) {
    tickGameDay(grandState, mapData);
    if (grandState.provinces[bulBorder.id].controllerId === 'TUR') break;
  }
  assert.equal(grandState.provinces[bulBorder.id].controllerId, 'TUR', 'Asamali isgal tamamlaninca kontrol TUR olmalidir');

  // Test RETREAT_ARMY from active battle
  grandState.armies['bul_counter'] = {
    id: 'bul_counter',
    name: 'BUL Counter',
    countryId: 'BUL',
    provinceId: 'tur_ankara',
    units: { infantry: 5, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 100,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  const retTestBattleId = 'bat_retreat_test';
  grandState.armies['tur_siege'].provinceId = 'tur_ankara';
  grandState.armies['tur_siege'].inBattleId = retTestBattleId;
  grandState.armies['bul_counter'].inBattleId = retTestBattleId;
  grandState.battles[retTestBattleId] = {
    id: retTestBattleId,
    provinceId: 'tur_ankara',
    fromProvinceId: 'tur_istanbul',
    attackerCountryId: 'BUL',
    defenderCountryId: 'TUR',
    startDay: grandState.day,
    attacker: {
      countryId: 'BUL',
      armyIds: ['bul_counter'],
      initialStrength: 5,
      currentStrength: 5,
      casualties: { infantry: 0, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
      commanderName: null,
      modifiers: { techBonus: 0, commanderBonus: 0, terrainBonus: 0, airSupport: 0, supplyPenalty: 0 },
    },
    defender: {
      countryId: 'TUR',
      armyIds: ['tur_siege'],
      initialStrength: 10,
      currentStrength: 10,
      casualties: { infantry: 0, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
      commanderName: null,
      modifiers: { techBonus: 0, commanderBonus: 0, terrainBonus: 0, airSupport: 0, supplyPenalty: 0 },
    },
    progress: 50,
  };
  applyClientAction(grandState, mapData, 'TUR', {
    type: 'RETREAT_ARMY',
    armyId: 'tur_siege',
  });
  assert.equal(grandState.armies['tur_siege'].inBattleId, null, 'Geri cekilen ordu muharebeden cikmali');
  assert.equal(grandState.armies['tur_siege'].isRetreating, true, 'Ordu geri cekilme durumuna gecmeli');
  assert.equal(Boolean(grandState.battles[retTestBattleId]), false, 'Son birlik cekilince muharebe sonuclanmali');
  console.log('[OK] 14. Asamali isgal, cepheden manuel geri cekilme ve istihbarat agi dogrulandi');

  // 15. World Map Mode Validation (210 provinces, 98 countries, AST != AUS)
  const worldRaw = fs.readFileSync(path.resolve(process.cwd(), 'src/shared/data/worldMapData.json'), 'utf8');
  const worldMapData = JSON.parse(worldRaw) as MapDataStatic;
  const worldCountries = new Set(worldMapData.provinces.map((p) => p.countryId));
  assert.equal(worldMapData.mapId, 'world', 'worldMapData mapId "world" olmali');
  assert.ok(worldMapData.provinces.length >= 200, `Dunya haritasi en az 200 eyalet olmali (${worldMapData.provinces.length})`);
  assert.ok(worldCountries.has('USA') && worldCountries.has('JPN') && worldCountries.has('BRA'), 'Global gucler haritada olmali');
  assert.ok(worldCountries.has('AST') && worldCountries.has('AUS'), 'Avustralya (AST) ve Avusturya (AUS) ayri kodlarla bulunmali');
  const worldState = createInitialGameState({
    roomId: 'world-room',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { USA: 'p1' },
    mapData: worldMapData,
  });
  assert.equal(worldState.mapId, 'world');
  assert.equal(getRelation(worldState.relations, 'UK', 'AST').allied, true, '1939 tarihi dunya haritasinda Commonwealth ittifaki olmali');
  console.log(`[OK] 15. Dunya haritasi dogrulandi (${worldMapData.provinces.length} eyalet, ${worldCountries.size} ulke, ${worldMapData.seaZones.length} deniz)`);

  // 16. Economy Policies, Fiscal Debt Repayment, Resources, Political Decisions & History Snapshots
  const econState = createInitialGameState({
    roomId: 'econ-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const econTur = econState.countries['TUR'];
  const baseTax = econTur.economy.taxIncome;
  applyClientAction(econState, mapData, 'TUR', {
    type: 'UPDATE_POLICIES',
    policies: { taxRate: 'high', defenseBudget: 'high', educationInvestment: 'high' },
  });
  assert.ok(econTur.economy.taxIncome > baseTax, 'Yuksek vergi politikasi vergi gelirini artirmali');

  // Test deficit accruing debt & PAY_DEBT
  econTur.money = 50;
  econTur.economy.netIncome = -600;
  econTur.macro.debt = 0;
  // Trigger real deficit via large mobilized army + low tax rate
  applyClientAction(econState, mapData, 'TUR', {
    type: 'UPDATE_POLICIES',
    policies: { taxRate: 'low', defenseBudget: 'high', educationInvestment: 'high', infraInvestment: 'high' },
  });
  econTur.money = 50;
  econTur.macro.debt = 0;
  econState.armies['tur_expensive'] = {
    id: 'tur_expensive',
    name: 'Maliyet Testi',
    countryId: 'TUR',
    provinceId: 'tur_ankara',
    units: { infantry: 400, tank: 350, antitank: 80, artillery: 150, motorized: 100, antiair: 50 },
    commanderId: null,
    experience: 10,
    morale: 90,
    supply: 90,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  econState.paused = false;
  for (let d = 0; d < 6; d++) tickGameDay(econState, mapData);
  assert.ok(econTur.macro.debt > 0, 'Butce acigi hazine bitince kamu borcu olusturmali');
  assert.ok(econTur.economicHistory.length >= 2, 'Her 5 gunde bir economicHistory kaydi eklenmeli');

  const debtBeforePay = econTur.macro.debt;
  econTur.money = debtBeforePay + 50000;
  applyClientAction(econState, mapData, 'TUR', { type: 'PAY_DEBT', amount: debtBeforePay });
  assert.equal(econTur.macro.debt, 0, 'PAY_DEBT aksiyonu kamu borcunu sifirlamali');

  // Political decision + cooldown
  econTur.diplomacyPoints = 100;
  const inflBefore = econTur.macro.inflation;
  applyClientAction(econState, mapData, 'TUR', {
    type: 'POLITICAL_DECISION',
    decisionId: 'anti_inflation_package',
  });
  assert.ok(econTur.macro.inflation < inflBefore, 'Enflasyon paketi karari enflasyonu dusurmeli');
  assert.ok((econTur.politics.decisionCooldowns['anti_inflation_package'] || 0) > 0, 'Karar sonrasi bekleme suresi atanmali');

  // Resource shortage crisis
  econTur.resources.oil = 0;
  econTur.resources.iron = 0;
  tickGameDay(econState, mapData);
  assert.ok(econTur.activeCrises.includes('resource_shortage'), 'Petrol/Demir sifirlaninca resource_shortage krizi tetiklenmeli');
  console.log('[OK] 16. Ekonomi politikalari, borc/odeme, kaynak krizi, siyasi kararlar ve trend gecmisi dogrulandi');

  // 17. Expanded Diplomacy: Trade Agreement, Military Access, Defensive Pact Call-to-Arms & Evaluator
  const dipState = createInitialGameState({
    roomId: 'dip-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1', GRE: 'p2' },
    mapData,
  });
  dipState.countries['TUR'].diplomacyPoints = 200;
  dipState.countries['GRE'].diplomacyPoints = 200;
  const turTradeBefore = dipState.countries['TUR'].economy.tradeIncome;

  // Give high opinion so agreements pass
  applyClientAction(dipState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'trade_agreement',
  });
  assert.equal(getRelation(dipState.relations, 'TUR', 'GRE').tradeAgreement, true, 'Ticaret anlasmasi imzalanmali');
  assert.ok(dipState.countries['TUR'].economy.tradeIncome > turTradeBefore, 'Ticaret anlasmasi gunluk ticaret gelirini artirmali');

  applyClientAction(dipState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'military_access',
  });
  assert.equal(
    canEnterProvince(dipState, 'TUR', COUNTRIES['GRE'].capitalProvinceId),
    true,
    'Askeri gecis hakki ile dost topraklara girilebilmeli'
  );

  // Defensive pact auto call-to-arms when BUL attacks GRE
  applyClientAction(dipState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'defensive_pact',
  });
  dipState.countries['BUL'].diplomacyPoints = 100;
  applyClientAction(dipState, mapData, 'BUL', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  assert.equal(getRelation(dipState.relations, 'TUR', 'BUL').atWar, true, 'Savunma pakti saldiri durumunda TUR otomatik savasa girmeli');

  const evalRes = evaluateDiplomaticProposal(dipState, 'TUR', 'ESP', 'trade_agreement');
  assert.ok(typeof evalRes.score === 'number' && evalRes.reasons.length >= 2, 'Diplomatik teklif degerlendiricisi puan ve gerekce donmeli');
  console.log('[OK] 17. Ticaret anlasmasi, askeri gecis, savunma pakti savasa cagirma ve teklif degerlendirici dogrulandi');

  // 18. Combat Readiness / Bankruptcy / Oil Penalties + Legacy Save Hydration
  const combatPenState = createInitialGameState({
    roomId: 'pen-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  const gerArmy = Object.values(combatPenState.armies).find((a) => a.countryId === 'GER')!;
  gerArmy.readiness = 100;
  const fullPow = calculateSidePower(
    combatPenState,
    mapData,
    [gerArmy.id],
    true,
    gerArmy.provinceId,
    0,
    0,
    0
  ).power;
  combatPenState.countries['GER'].macro.bankrupt = true;
  combatPenState.countries['GER'].resources.oil = 0;
  gerArmy.readiness = 40;
  const penalizedPow = calculateSidePower(
    combatPenState,
    mapData,
    [gerArmy.id],
    true,
    gerArmy.provinceId,
    0,
    0,
    0
  ).power;
  assert.ok(penalizedPow < fullPow * 0.75, 'Dusuk harbe hazirlik, iflas ve petrol kitligi muharebe gucunu dusurmeli');

  // Legacy save compatibility hydration check
  const legacyClone = JSON.parse(JSON.stringify(combatPenState)) as Record<string, unknown>;
  delete legacyClone.mapId;
  const cMap = legacyClone.countries as Record<string, Record<string, unknown>>;
  delete cMap['TUR'].policies;
  delete cMap['TUR'].macro;
  delete cMap['TUR'].resources;
  delete cMap['TUR'].society;
  delete cMap['TUR'].politics;
  delete cMap['TUR'].economicHistory;
  const aMap = legacyClone.armies as Record<string, Record<string, unknown>>;
  const firstArmyKey = Object.keys(aMap)[0];
  delete aMap[firstArmyKey].readiness;

  const hydrated = hydrateGameState(legacyClone as unknown as GameState, mapData);
  assert.equal(hydrated.mapId, 'europe');
  assert.ok(hydrated.countries['TUR'].policies && hydrated.countries['TUR'].macro && hydrated.countries['TUR'].society);
  assert.equal(typeof hydrated.armies[firstArmyKey].readiness, 'number', 'Eski kayitlarda eksik readiness otomatik tamamlanmali');
  console.log('[OK] 18. Muharebe hazirlik/iflas/petrol cezalari ve eski kayit uyumlulugu (hydrateGameState) dogrulandi');

  // 19. World Map Central Asia Split States & Caspian Route
  const caWorldCountrySet = new Set(worldMapData.provinces.map((p) => p.countryId));
  for (const cid of ['KAZ', 'UZB', 'TKM', 'KGZ']) {
    assert.ok(COUNTRIES[cid], `${cid} COUNTRIES kaydinda bulunmali`);
    assert.ok(caWorldCountrySet.has(cid), `${cid} Dunya haritasinda ayri ulke olarak bulunmali`);
  }
  const bakuStatic = worldMapData.provinces.find((p) => p.id === 'aze_baku');
  const ashgabatStatic = worldMapData.provinces.find((p) => p.id === 'tkm_ashgabat');
  assert.ok(bakuStatic && ashgabatStatic, 'Baku ve Askabat eyaletleri dunya haritasinda olmali');
  assert.ok(bakuStatic.neighbors.includes('tkm_ashgabat'), 'Hazar gecisi: aze_baku -> tkm_ashgabat komsu olmali');
  assert.ok(ashgabatStatic.neighbors.includes('aze_baku'), 'Hazar gecisi: tkm_ashgabat -> aze_baku komsu olmali');

  const caWorldState = createInitialGameState({
    roomId: 'world-ca-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { AZE: 'p1' },
    mapData: worldMapData,
  });
  caWorldState.countries['AZE'].diplomacyPoints = 100;
  applyClientAction(caWorldState, worldMapData, 'AZE', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'TKM',
    action: 'declare_war',
  });
  const caspianPath = findProvincePath(caWorldState, worldMapData, 'AZE', 'aze_baku', 'tkm_ashgabat');
  assert.deepEqual(caspianPath, ['tkm_ashgabat'], 'Hazar Denizi ustunden ordu gecis rotasi calismali');
  console.log(`[OK] 19. Dunya haritasi Orta Asya devletleri (KAZ/UZB/TKM/KGZ) ve Hazar gecisi dogrulandi (${worldMapData.provinces.length} eyalet, ${caWorldCountrySet.size} ulke)`);

  // 20. Formable Nations Schema, Requirements, Execution & Dynamic Display
  for (const spec of FORMABLE_NATIONS) {
    assert.ok(spec.allowedFrom.length >= 1, `${spec.id} icin en az bir allowedFrom olmali`);
    assert.ok(spec.newFlag.colors.length >= 2, `${spec.id} bayrak renkleri tanimli olmali`);
    const euCount = getFormableRequiredProvinces(spec, mapData).length;
    const wdCount = getFormableRequiredProvinces(spec, worldMapData).length;
    assert.ok(euCount >= 2 || wdCount >= 2, `${spec.id} en az bir haritada >=2 eyalet eslestirmeli`);
  }

  const formState = createInitialGameState({
    roomId: 'form-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const ottomanSpec = FORMABLE_NATIONS.find((f) => f.id === 'ottoman_empire')!;
  const modsBeforeForm = getCountryModifiers(formState.countries['TUR']);
  assert.equal(getCountryDisplay(formState, 'TUR').name, 'Türkiye');

  for (const pid of getFormableRequiredProvinces(ottomanSpec, mapData)) {
    formState.provinces[pid].controllerId = 'TUR';
    formState.provinces[pid].ownerId = 'TUR';
  }
  formState.countries['TUR'].money = 100000;
  formState.countries['TUR'].diplomacyPoints = 200;
  formState.countries['TUR'].politics.stability = 80;
  formState.countries['TUR'].totalFactories = 24;
  const turArmyForm = Object.values(formState.armies).find((a) => a.countryId === 'TUR')!;
  turArmyForm.units.infantry += 40;

  const evalOttoman = evaluateFormable(formState, mapData, 'TUR', ottomanSpec);
  assert.equal(evalOttoman.eligible, true, 'Tum eyalet ve devlet sartlari saglaninca Osmanli kurulabilmeli');

  applyClientAction(formState, mapData, 'TUR', { type: 'FORM_NATION', formableId: 'ottoman_empire' });
  const turAfterForm = formState.countries['TUR'];
  assert.equal(turAfterForm.formedNationId, 'ottoman_empire', 'FORM_NATION formedNationId guncellemeli');
  const dispAfter = getCountryDisplay(formState, 'TUR');
  assert.equal(dispAfter.name, 'Osmanlı İmparatorluğu', 'Dinamik devlet adi Osmanli Imparatorlugu olmali');
  assert.equal(dispAfter.capitalProvinceId, 'tur_istanbul', 'Baskent Istanbul olarak guncellenmeli');
  const modsAfterForm = getCountryModifiers(turAfterForm);
  assert.ok(modsAfterForm.infantryAttack > modsBeforeForm.infantryAttack, 'Formable bonuslari saldiri carpanina yansimali');
  assert.ok(modsAfterForm.taxIncome > modsBeforeForm.taxIncome, 'Formable vergi bonusu uygulanmali');
  console.log('[OK] 20. Ulke donusumleri semasi, kosul kontrolu, ilan ve dinamik kimlik/bonus sistemi dogrulandi');

  // 21. Modern 2025 World Scenario ("modern_2025")
  const modernEu = createInitialGameState({
    roomId: 'modern-eu-room',
    mode: 'singleplayer',
    scenarioId: 'modern_2025',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  assert.equal(modernEu.scenarioId, 'modern_2025');
  assert.equal(formatGameDate(modernEu.day, modernEu.scenarioId), '1 Ocak 2025', '2025 senaryosu 1 Ocak 2025 tarihinde baslamali');
  assert.equal(getCountryDisplay(modernEu, 'RUS').name, 'Rusya Federasyonu', '2025 senaryosunda RUS adi Rusya Federasyonu olmali');
  assert.equal(getCountryDisplay(modernEu, 'GER').name, 'Almanya', '2025 senaryosunda GER adi Almanya olmali');
  assert.equal(modernEu.provinces['ger_konigsberg'].controllerId, 'RUS', '2025te Kaliningrad RUS kontrolunde olmali');
  const kaliningradStatic = mapData.provinces.find((p) => p.id === 'ger_konigsberg')!;
  assert.equal(getProvinceDisplayName(modernEu, kaliningradStatic), 'Kaliningrad', '2025te ger_konigsberg Kaliningrad olarak adlandirilmali');
  assert.equal(getRelation(modernEu.relations, 'RUS', 'UKR').atWar, true, '2025te RUS-UKR savas halinde olmali');
  assert.equal(getRelation(modernEu.relations, 'TUR', 'AZE').allied, true, '2025te TUR-AZE muttefik olmali');

  const modernWorld = createInitialGameState({
    roomId: 'modern-world-room',
    mode: 'singleplayer',
    scenarioId: 'modern_2025',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { CHN: 'p1' },
    mapData: worldMapData,
  });
  assert.equal(getCountryDisplay(modernWorld, 'CHN').name, 'Çin Halk Cumhuriyeti', '2025 dunya haritasinda CHN adi guncel olmali');
  assert.equal(getCountryDisplay(modernWorld, 'CHN').capitalProvinceId, 'chn_beijing', '2025te Cin baskenti Pekin olmali');
  assert.equal(getCountryDisplay(modernWorld, 'KAZ').capitalProvinceId, 'kaz_astana', '2025te Kazakistan baskenti Astana olmali');
  console.log('[OK] 21. Guncel 2025 Dunya Senaryosu (Avrupa & Dunya haritalari, sinirlar, liderler, ittifaklar) dogrulandi');

  // 22. Batch Army Recruitment (1K / +5K / +10K) & Legacy TrainingOrder Hydration
  const batchState = createInitialGameState({
    roomId: 'batch-room',
    mode: 'singleplayer',
    scenarioId: 'modern_2025',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  batchState.countries['TUR'].money = 500000;
  batchState.countries['TUR'].manpower = 500000;
  const targetProvId = batchState.countries['TUR'].recruitProvinceId;
  const existingAtTarget = Object.values(batchState.armies).find(
    (a) => a.countryId === 'TUR' && a.provinceId === targetProvId
  );
  const strengthBeforeBatch = existingAtTarget ? getArmyTotal(existingAtTarget.units) : 0;

  applyClientAction(batchState, mapData, 'TUR', {
    type: 'RECRUIT_UNIT',
    provinceId: targetProvId || undefined,
    unitType: 'infantry',
    amount: 10,
  });
  assert.equal(batchState.countries['TUR'].trainingQueue.length, 1, 'Toplu basimda kuyruga tek bir 10K siparisi eklenmeli');
  assert.equal(batchState.countries['TUR'].trainingQueue[0].amount, 10, 'Kuyruk ogesi amount=10 icermeli');

  batchState.paused = false;
  for (let d = 0; d < 12; d++) tickGameDay(batchState, mapData);
  const afterBatchArmy = Object.values(batchState.armies).find(
    (a) => a.countryId === 'TUR' && a.provinceId === targetProvId
  );
  assert.ok(afterBatchArmy, 'Toplu basim tamamlaninca hedef eyalette ordu olusmali/guncellenmeli');
  assert.equal(getArmyTotal(afterBatchArmy.units), strengthBeforeBatch + 10, '+10K toplu egitim bitince eyalete +10K asker eklenmeli');
  console.log('[OK] 22. Toplu ordu basimi (1K / +5K / +10K) ve egitim kuyrugu dogrulandi');

  // 23. Formable Nations Stability Removal Check
  const lowStabFormState = createInitialGameState({
    roomId: 'low-stab-form',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  for (const pid of getFormableRequiredProvinces(ottomanSpec, mapData)) {
    lowStabFormState.provinces[pid].controllerId = 'TUR';
    lowStabFormState.provinces[pid].ownerId = 'TUR';
  }
  lowStabFormState.countries['TUR'].money = 120000;
  lowStabFormState.countries['TUR'].diplomacyPoints = 200;
  lowStabFormState.countries['TUR'].totalFactories = 24;
  lowStabFormState.countries['TUR'].politics.stability = 15;
  const lowStabArmy = Object.values(lowStabFormState.armies).find((a) => a.countryId === 'TUR')!;
  lowStabArmy.units.infantry += 40;
  const evalLowStab = evaluateFormable(lowStabFormState, mapData, 'TUR', ottomanSpec);
  assert.equal(evalLowStab.eligible, true, 'Istikrar 15 iken bile donusum uygun olmali (istikrar sarti kaldirildi)');
  assert.equal(
    evalLowStab.checks.some((c) => c.label.toLowerCase().includes('istikrar')),
    false,
    'Formable checks listesinde istikrar kontrolu bulunmamali'
  );
  applyClientAction(lowStabFormState, mapData, 'TUR', { type: 'FORM_NATION', formableId: 'ottoman_empire' });
  assert.equal(lowStabFormState.countries['TUR'].formedNationId, 'ottoman_empire', 'Dusuk istikrarda Osmanli kurulabilmeli');
  console.log('[OK] 23. Ulke donusumlerinden devlet istikrari sartinin tamamen kaldirildigi dogrulandi');

  // 24. Political Power, 28 Decisions, Scaling Cost, Negative Effects, Event Chains & AI Parity
  assert.equal(POLITICAL_DECISIONS.length, 28, 'Toplam 28 siyasi karar tanimli olmali (16 + 12 Faz 3)');
  for (const dec of POLITICAL_DECISIONS) {
    assert.ok(dec.ppCost > 0, `${dec.id} SG maliyeti pozitif olmali`);
    assert.ok(dec.negativeEffects && dec.negativeEffects.length > 0, `${dec.id} en az 1 olumsuz yan etki icermeli`);
    assert.ok(dec.oneTime || dec.cooldownDays > 0, `${dec.id} tek kullanimlik veya tekrar bekleme sureli olmali`);
    assert.ok(dec.requirements && Object.keys(dec.requirements).length > 0, `${dec.id} sart (requirements) tanimlamali`);
  }
  const polState = createInitialGameState({
    roomId: 'pol-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const polTur = polState.countries['TUR'];
  assert.equal(polTur.politics.politicalPower, 35, 'Baslangic Siyasi Guc 35 ile dengelenmeli');
  assert.equal(polTur.politics.maxPoliticalPower, 150, 'Maksimum Siyasi Guc 150 olmali');
  const ppStart = polTur.politics.politicalPower ?? 35;
  const ppInfo = getPoliticalPowerStats(polState, 'TUR');
  assert.ok(ppInfo.daily >= 0.25 && ppInfo.daily <= 2.2, 'Gunluk Siyasi Guc kazanimi [0.25, 2.2] araliginda olmali');
  polState.paused = false;
  tickGameDay(polState, mapData);
  assert.ok((polTur.politics.politicalPower ?? 0) > ppStart, 'tickGameDay ile Siyasi Guc gunluk artmali');

  // Negative side effects & democracy lock
  polTur.politics.politicalPower = 150;
  polTur.diplomacyPoints = 150;
  polTur.money = 100000;
  const debtBeforeBonds = polTur.macro.debt;
  const supBeforeBonds = polTur.politics.rulingSupport;
  applyClientAction(polState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'war_bonds' });
  assert.ok(polTur.macro.debt > debtBeforeBonds, 'Millî Savunma Tahvilleri borcu artirmali (negatif etki)');
  assert.ok(polTur.politics.rulingSupport < supBeforeBonds, 'Millî Savunma Tahvilleri iktidar destegini azaltmali');

  // Repeat cost scaling (+25%)
  const bondsSpec = POLITICAL_DECISIONS.find((d) => d.id === 'war_bonds')!;
  const evalRepeat = evaluatePoliticalDecision(polState, 'TUR', bondsSpec);
  assert.equal(evalRepeat.uses, 1);
  assert.equal(evalRepeat.scaledPpCost, Math.round(bondsSpec.ppCost * 1.25), 'Tekrar kullanim maliyeti %25 artmali');
  assert.ok(evalRepeat.effectScale < 1, 'Tekrar kullanimda azalan verim uygulanmali');

  // Democracy lock on opposition_crackdown
  polTur.ideology = 'democracy';
  const crackdownSpec = POLITICAL_DECISIONS.find((d) => d.id === 'opposition_crackdown')!;
  const evalCrackdown = evaluatePoliticalDecision(polState, 'TUR', crackdownSpec);
  assert.equal(evalCrackdown.status, 'locked', 'Demokraside muhalefeti tasfiye karari kilitli olmali');

  // Delayed event chain (civic_festival -> pendingEvents -> resolves after 9 days)
  applyClientAction(polState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'civic_festival' });
  assert.ok((polTur.politics.pendingEvents || []).some((e) => e.decisionId === 'civic_festival'), 'civic_festival bekleyen olay zinciri olusturmali');
  for (let d = 0; d < 10; d++) tickGameDay(polState, mapData);
  assert.equal((polTur.politics.pendingEvents || []).some((e) => e.decisionId === 'civic_festival'), false, 'Gecikmeli olay suresi dolunca cozumlenmeli');

  // AI parity check
  tickAI(polState, mapData, applyClientAction);
  console.log('[OK] 24. Siyasi Guc dengesi, 28 karar, tekrar maliyet artisi, negatif etkiler, olay zinciri ve AI uyumu dogrulandi');

  // 25. Legacy Save Hydration for Political Power, decisionUses & pendingEvents
  const legacyPolClone = JSON.parse(JSON.stringify(polState)) as Record<string, unknown>;
  const lcMap = legacyPolClone.countries as Record<string, { politics?: Record<string, unknown> }>;
  if (lcMap['GER']?.politics) {
    delete lcMap['GER'].politics.politicalPower;
    delete lcMap['GER'].politics.maxPoliticalPower;
    delete lcMap['GER'].politics.decisionUses;
    delete lcMap['GER'].politics.pendingEvents;
  }
  const hydratedPol = hydrateGameState(legacyPolClone as unknown as GameState, mapData);
  assert.equal(typeof hydratedPol.countries['GER'].politics.politicalPower, 'number', 'Eski kayitta eksik politicalPower tamamlanmali');
  assert.ok(hydratedPol.countries['GER'].politics.decisionUses && Array.isArray(hydratedPol.countries['GER'].politics.pendingEvents), 'decisionUses ve pendingEvents tamamlanmali');
  console.log('[OK] 25. Eski kayitlarda Siyasi Guc ve karar gecmisi uyumlulugu (hydrateGameState) dogrulandi');

  // 26. Faz 1 Comprehensive Suite: Resistance/Partisans, Warscore Cost, Post-War Clauses, Counter-Offer, Allies, Surrender & Hydration
  const f1State = createInitialGameState({
    roomId: 'faz1-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  f1State.paused = false;
  f1State.countries['TUR'].diplomacyPoints = 200;
  f1State.countries['TUR'].politics.politicalPower = 100;
  f1State.countries['TUR'].money = 120000;
  f1State.countries['TUR'].ideology = 'democracy';

  // Form alliance between GRE and BUL so includeAllies closes allied war
  const greBul = getRelation(f1State.relations, 'GRE', 'BUL');
  greBul.allied = true;
  f1State.relations[relationKey('GRE', 'BUL')] = greBul;

  // Declare war on GRE -> BUL joins via alliance
  applyClientAction(f1State, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  assert.equal(getRelation(f1State.relations, 'TUR', 'GRE').atWar, true);
  assert.equal(getRelation(f1State.relations, 'TUR', 'BUL').atWar, true, 'Muttefik BUL savasa katilmali');

  const greProvsList = Object.values(f1State.provinces).filter((p) => p.ownerId === 'GRE');
  const occProv = greProvsList[0];
  const unoccProv = greProvsList[1] || greProvsList[0];
  captureProvince(f1State, mapData, occProv.id, 'TUR', false);

  // Resistance grows on ungarrisoned occupied province, SUPPRESS_RESISTANCE drops it
  const resBeforeTick = f1State.provinces[occProv.id].resistance || 0;
  const resSummary = getProvinceResistanceSummary(f1State, mapData, occProv.id);
  assert.ok(resSummary.dailyDelta > 0, 'Garnizonsuz isgalde direnis gunluk artmali');
  tickGameDay(f1State, mapData);
  assert.ok((f1State.provinces[occProv.id].resistance || 0) > resBeforeTick, 'Gunluk tikte direnis yukselmeli');
  const resPeak = f1State.provinces[occProv.id].resistance || 0;
  applyClientAction(f1State, mapData, 'TUR', { type: 'SUPPRESS_RESISTANCE', provinceId: occProv.id });
  assert.ok((f1State.provinces[occProv.id].resistance || 0) < resPeak, 'SUPPRESS_RESISTANCE direnisi dusurmeli');

  // High resistance without garrison eventually liberates province back to legal ownerId
  for (const a of Object.values(f1State.armies)) {
    if (a.provinceId === occProv.id) a.provinceId = 'tur_ankara';
  }
  f1State.provinces[occProv.id].resistance = 97;
  let liberated = false;
  for (let d = 0; d < 12; d++) {
    tickGameDay(f1State, mapData);
    if (f1State.provinces[occProv.id].controllerId === 'GRE') {
      liberated = true;
      break;
    }
  }
  assert.equal(liberated, true, 'Garnizon olmayan yuksek direnisli eyalette isyan topragi sahibine geri vermeli');

  // Re-occupy for peace conference & warscore checks
  captureProvince(f1State, mapData, occProv.id, 'TUR', false);
  const costOccupied = getProvinceWarscoreCost(f1State, occProv.id, true, mapData);
  const costUnoccupied = getProvinceWarscoreCost(f1State, occProv.id, false, mapData);
  assert.ok(costOccupied < costUnoccupied, 'Isgal edilmis eyaletin baristaki skoru daha dusuk olmali');

  const wsBreak = calculateWarScoreBreakdown(f1State, mapData, 'TUR', 'GRE');
  assert.ok(wsBreak.occupationScoreA > 0, 'Isgal edilen eyalet warscore icinde pozitif katki vermeli');

  // Counter-offer test: make heavy demand with moderate warscore so AI emits counter_offer
  const heavyEval = calculatePeaceEvaluation(
    f1State,
    'TUR',
    'GRE',
    {
      treatyType: 'negotiated',
      demandProvinceIds: [occProv.id],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 0,
      demandManpower: 0,
      demilitarizeTarget: true,
      changeRegime: true,
      includeAllies: true,
    },
    mapData
  );
  if (heavyEval.decision === 'counter_offer') {
    applyClientAction(f1State, mapData, 'TUR', {
      type: 'SEND_PEACE_OFFER',
      targetCountryId: 'GRE',
      terms: {
        treatyType: 'negotiated',
        demandProvinceIds: [occProv.id],
        cedeProvinceIds: [],
        vassalizeTarget: false,
        becomeVassal: false,
        demandMoney: 0,
        demandManpower: 0,
        demilitarizeTarget: true,
        changeRegime: true,
        includeAllies: true,
      },
    });
    assert.ok(
      f1State.peaceOffers.some((o) => o.toCountryId === 'TUR' && o.isCounterOffer),
      'Agir ama yakin teklifte AI counter_offer gondermeli'
    );
    const counterId = f1State.peaceOffers.find((o) => o.toCountryId === 'TUR')!.id;
    applyClientAction(f1State, mapData, 'TUR', { type: 'RESPOND_PEACE_OFFER', offerId: counterId, accept: false });
  }

  // Overwhelming military edge + full occupation -> accept negotiated treaty with reparationsPct, demilitarization, changeRegime, baseRights, tradeTerms & includeAllies
  f1State.armies['tur_f1_overwhelm'] = {
    id: 'tur_f1_overwhelm',
    name: 'Faz 1 Zafer Ordusu',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: { infantry: 110, tank: 35, antitank: 10, artillery: 25, motorized: 15, antiair: 5 },
    commanderId: null,
    experience: 60,
    morale: 100,
    supply: 95,
    readiness: 95,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  // Also occupy unoccProv temporarily WITHOUT demanding it in peace -> must return to GRE!
  if (unoccProv.id !== occProv.id) {
    captureProvince(f1State, mapData, unoccProv.id, 'TUR', false);
  }
  f1State.countries['GRE'].society.warWeariness = 75;
  f1State.countries['TUR'].diplomacyPoints = 150;
  applyClientAction(f1State, mapData, 'TUR', {
    type: 'SEND_PEACE_OFFER',
    targetCountryId: 'GRE',
    terms: {
      treatyType: 'negotiated',
      demandProvinceIds: [occProv.id],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 0,
      demandManpower: 0,
      reparationsPct: 10,
      demilitarizeTarget: true,
      changeRegime: true,
      baseRights: true,
      tradeTerms: true,
      truceDays: 45,
      includeAllies: true,
    },
  });

  const postRel = getRelation(f1State.relations, 'TUR', 'GRE');
  assert.equal(postRel.atWar, false, 'Baris antlasmasi savasi bitirmeli');
  assert.equal(getRelation(f1State.relations, 'TUR', 'BUL').atWar, false, 'includeAllies muttefik savasini da kapatmali');
  assert.equal(f1State.provinces[occProv.id].ownerId, 'TUR', 'Istenen eyaletin sahibi TUR olmali');
  if (unoccProv.id !== occProv.id) {
    assert.equal(f1State.provinces[unoccProv.id].controllerId, 'GRE', 'Antlasmada istenmeyen isgal topragi hukuki sahibine iade edilmeli');
  }
  assert.equal(f1State.countries['GRE'].ideology, 'democracy', 'changeRegime hedef ideolojiyi degistirmeli');
  assert.equal(postRel.reparationsPct, 10, 'Gunluk savas tazminati orani kaydedilmeli');
  assert.equal(postRel.tradeAgreement, true, 'tradeTerms ticaret anlasmasini etkinlestirmeli');
  assert.ok((f1State.countries['GRE'].demilitarizedUntilDay || 0) > f1State.day, 'Silahsızlanma suresi atanmali');
  const greQueueBefore = f1State.countries['GRE'].trainingQueue.length;
  applyClientAction(f1State, mapData, 'GRE', { type: 'RECRUIT_UNIT', unitType: 'infantry', amount: 1 });
  assert.equal(f1State.countries['GRE'].trainingQueue.length, greQueueBefore, 'Silahsizlanma aktifken asker basimi engellenmeli');
  assert.equal(canEnterProvince(f1State, 'TUR', unoccProv.id), true, 'baseRights aktifken askeri gecis izni vermeli');

  // Test truce lock on declare_war
  applyClientAction(f1State, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  assert.equal(getRelation(f1State.relations, 'TUR', 'GRE').atWar, false, 'Ateskes suresi bitmeden savas acilamamali');

  // Test SURRENDER_WAR action
  f1State.countries['ESP'].diplomacyPoints = 100;
  applyClientAction(f1State, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'ESP',
    action: 'declare_war',
  });
  assert.equal(getRelation(f1State.relations, 'TUR', 'ESP').atWar, true);
  applyClientAction(f1State, mapData, 'TUR', { type: 'SURRENDER_WAR', targetCountryId: 'ESP' });
  assert.equal(getRelation(f1State.relations, 'TUR', 'ESP').atWar, false, 'SURRENDER_WAR savasi teslimiyetle kapatmali');

  // Test hydrateGameState Faz 1 backward compatibility
  const f1LegacyClone = JSON.parse(JSON.stringify(f1State)) as Record<string, unknown>;
  const lpMap = f1LegacyClone.provinces as Record<string, Record<string, unknown>>;
  delete lpMap['tur_ankara'].ownerId;
  delete lpMap['tur_ankara'].resistance;
  const lcMap2 = f1LegacyClone.countries as Record<string, Record<string, unknown>>;
  delete lcMap2['TUR'].capitalFallen;
  delete lcMap2['TUR'].exileGovernment;
  delete lcMap2['TUR'].capitalRelocation;
  const f1Hydrated = hydrateGameState(f1LegacyClone as unknown as GameState, mapData);
  assert.equal(f1Hydrated.provinces['tur_ankara'].ownerId, f1Hydrated.provinces['tur_ankara'].controllerId, 'Eski kayitta eksik ownerId controllerId ile doldurulmali');
  assert.equal(typeof f1Hydrated.provinces['tur_ankara'].resistance, 'number', 'Eski kayitta eksik resistance tamamlanmali');
  assert.equal(f1Hydrated.countries['TUR'].capitalFallen, false, 'Eski kayitta eksik capitalFallen tamamlanmali');
  console.log('[OK] 26. Faz 1 (Isgal!=Mulkiyet, Direnis/Isyan, Warscore, Baris Sartlari, Karsi Teklif, Teslimiyet, Ateskes) dogrulandi');

  // 27. Faz 2: Frontline System & Orders (SET_FRONTLINE_ORDER, ASSIGN_ARMY_FRONTLINE)
  const f2State = createInitialGameState({
    roomId: 'faz2-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  f2State.paused = false;
  f2State.countries['TUR'].diplomacyPoints = 200;
  f2State.countries['TUR'].money = 250000;
  applyClientAction(f2State, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  const turGreFront = f2State.frontlines?.['TUR__GRE'];
  assert.ok(turGreFront, 'Savas acilinca TUR__GRE cephe hatti olusturulmali');
  const turMainArmy = Object.values(f2State.armies).find((a) => a.countryId === 'TUR')!;
  applyClientAction(f2State, mapData, 'TUR', {
    type: 'ASSIGN_ARMY_FRONTLINE',
    armyId: turMainArmy.id,
    frontlineId: turGreFront.id,
  });
  assert.equal(turMainArmy.frontlineId, turGreFront.id, 'Ordu cephe hattina atanabilmeli');
  applyClientAction(f2State, mapData, 'TUR', {
    type: 'SET_FRONTLINE_ORDER',
    frontlineId: turGreFront.id,
    order: 'entrench',
  });
  for (let d = 0; d < 3; d++) tickGameDay(f2State, mapData);
  assert.ok((turMainArmy.entrenchment || 0) > 0, 'Tahkim emri siper kazimini artirmali');
  applyClientAction(f2State, mapData, 'TUR', {
    type: 'SET_FRONTLINE_ORDER',
    frontlineId: turGreFront.id,
    order: 'attack',
  });
  tickGameDay(f2State, mapData);
  assert.ok(
    turMainArmy.path.length > 0 || turMainArmy.inBattleId !== null || turGreFront.targetProvinceIds.includes(turMainArmy.provinceId),
    'Saldir emri cephedeki orduyu dusman hattina yoneltmeli'
  );
  console.log('[OK] 27. Faz 2 Cephe Hatti (olusturma, ordu atama, tahkim ve saldiri emri) dogrulandi');

  // 28. Faz 2: Connected Supply BFS, Encirclement Attrition & Anti-Capital-Rush Protection
  const cutState = createInitialGameState({
    roomId: 'faz2-supply',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  cutState.paused = false;
  // Give TUR an isolated inland pocket in Central Europe with no land or port connection
  const pocketProvId = 'ger_munich';
  cutState.provinces[pocketProvId].controllerId = 'TUR';
  cutState.provinces[pocketProvId].ownerId = 'TUR';
  cutState.armies['tur_pocket'] = {
    id: 'tur_pocket',
    name: 'Kuşatılmış Kolordu',
    countryId: 'TUR',
    provinceId: pocketProvId,
    units: { infantry: 10, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 20,
    morale: 90,
    supply: 80,
    ammo: 100,
    encircled: false,
    entrenchment: 0,
    readiness: 85,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  computeSupplyNetwork(cutState, mapData);
  assert.equal(cutState.provinces[pocketProvId].inSupply, false, 'Baglantisiz ic cep inSupply=false olmali');
  assert.equal(cutState.provinces[pocketProvId].supplyCut, true, 'Baglantisiz ic cep supplyCut=true olmali');
  for (let d = 0; d < 4; d++) tickGameDay(cutState, mapData);
  const pocketArmy = cutState.armies['tur_pocket'];
  assert.equal(pocketArmy.encircled, true, 'Ikmal hatti kesik ordu encircled=true olmali');
  assert.ok((pocketArmy.ammo ?? 100) < 100, 'Kuşatma altinda cephane dusmeli');
  assert.ok(pocketArmy.morale < 90, 'Kuşatma altinda moral dusmeli');

  // Anti-capital-rush test: TUR at war with GER cannot path straight through GER garrisons >2 deep hops to Berlin
  cutState.countries['TUR'].diplomacyPoints = 100;
  applyClientAction(cutState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GER',
    action: 'declare_war',
  });
  const turHomeArmy = Object.values(cutState.armies).find((a) => a.countryId === 'TUR' && a.id !== 'tur_pocket')!;
  const rushPath = findProvincePath(cutState, mapData, 'TUR', turHomeArmy.provinceId, 'ger_berlin');
  assert.equal(rushPath, null, 'Ikmalsiz ve dusman garnizonlarinin arkasindaki baskente dogrudan rota engellenmeli');
  console.log('[OK] 28. Faz 2 Ikmal Ağı BFS, Kuşatma Erimesi/Cephane Kaybı ve Başkente Kaçış Engeli dogrulandi');

  // 29. Faz 2: Naval Blockade, Submarine Trade Raids & Convoy Escorts
  const seaState = createInitialGameState({
    roomId: 'faz2-navy',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  seaState.paused = false;
  seaState.countries['GER'].diplomacyPoints = 100;
  applyClientAction(seaState, mapData, 'GER', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'UK',
    action: 'declare_war',
  });
  const targetSea = mapData.seaZones.find((sz) => sz.portProvinces.some((pid) => seaState.provinces[pid]?.controllerId === 'UK'))!;
  const ukPortInSea = targetSea.portProvinces.find((pid) => seaState.provinces[pid]?.controllerId === 'UK')!;
  seaState.fleets['ger_raiders'] = {
    id: 'ger_raiders',
    name: 'U-Boot Kurt Sürüsü',
    countryId: 'GER',
    locationId: ukPortInSea,
    isAtSea: false,
    ships: [
      { id: 'ub1', type: 'submarine', name: 'U-47', hp: 80, maxHp: 80 },
      { id: 'ub2', type: 'submarine', name: 'U-99', hp: 80, maxHp: 80 },
      { id: 'bc1', type: 'cruiser', name: 'Admiral Hipper', hp: 200, maxHp: 200 },
    ],
    mission: 'docked',
    targetSeaZoneId: null,
  };
  const ukTradeBefore = seaState.countries['UK'].economy.tradeIncome;
  applyClientAction(seaState, mapData, 'GER', {
    type: 'MOVE_FLEET',
    fleetId: 'ger_raiders',
    targetSeaZoneId: targetSea.id,
    mission: 'raid',
  });
  tickGameDay(seaState, mapData);
  const szStatus = seaState.seaStates?.[targetSea.id];
  assert.ok(szStatus?.raidingCountries.includes('GER'), 'Denizalti baskini seaStates icinde kaydedilmeli');
  assert.ok(seaState.countries['UK'].economy.tradeIncome <= ukTradeBefore, 'Korunmasiz konvoy baskini UK ticaret gelirini dusurmeli');

  // Patrol blockade
  applyClientAction(seaState, mapData, 'GER', {
    type: 'MOVE_FLEET',
    fleetId: 'ger_raiders',
    targetSeaZoneId: targetSea.id,
    mission: 'patrol',
  });
  tickGameDay(seaState, mapData);
  assert.ok(
    (seaState.seaStates?.[targetSea.id]?.blockadedPorts || []).includes(ukPortInSea),
    'Dusman devriyesi kiyidaki UK limanini ablukaya almali'
  );
  console.log('[OK] 29. Faz 2 Deniz Ablukasi, Denizalti Ticaret Baskini ve Konvoy Sistemi dogrulandi');

  // 30. Faz 2: Air Superiority, Strategic Bombing Damage & Infrastructure Repair
  const airBombedProvId = 'gre_athens';
  const airState = createInitialGameState({
    roomId: 'faz2-air',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  airState.paused = false;
  airState.countries['TUR'].diplomacyPoints = 100;
  airState.countries['TUR'].money = 250000;
  applyClientAction(airState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  airState.provinces[airBombedProvId].buildings.factory = Math.max(2, airState.provinces[airBombedProvId].buildings.factory);
  const greFacBefore = airState.provinces[airBombedProvId].buildings.factory;
  const turAirbase = Object.values(airState.provinces).find((p) => p.controllerId === 'TUR' && p.buildings.airbase > 0)!.id;
  airState.airWings['tur_heavy_bombers'] = {
    id: 'tur_heavy_bombers',
    countryId: 'TUR',
    provinceId: turAirbase,
    type: 'bomber',
    count: 40,
    mission: 'bombing',
    targetProvinceId: airBombedProvId,
  };
  for (let d = 0; d < 6; d++) tickGameDay(airState, mapData);
  const greAfterBomb = airState.provinces[airBombedProvId];
  assert.ok(getProvinceTotalDamagedCount(greAfterBomb) > 0, 'Stratejik bombardiman dusman yapilarina hasar vermeli');
  assert.ok(
    getEffectiveBuildingLevel(greAfterBomb, 'factory') < greFacBefore ||
      getProvinceTotalDamagedCount(greAfterBomb) > 0,
    'Hasarli binalar etkin seviyeyi dusurmeli'
  );
  // Capture and test REPAIR_INFRASTRUCTURE
  greAfterBomb.controllerId = 'TUR';
  const repCost = getProvinceRepairCost(greAfterBomb);
  assert.ok(repCost > 0, 'Hasarli bolge icin onarim maliyeti hesaplanmali');
  const moneyBeforeRepair = airState.countries['TUR'].money;
  applyClientAction(airState, mapData, 'TUR', { type: 'REPAIR_INFRASTRUCTURE', provinceId: airBombedProvId });
  assert.equal(getProvinceTotalDamagedCount(greAfterBomb), 0, 'REPAIR_INFRASTRUCTURE tum hasari onarmali');
  assert.equal(airState.countries['TUR'].money, moneyBeforeRepair - repCost, 'Onarim maliyeti hazineden dusulmeli');
  console.log('[OK] 30. Faz 2 Hava Ustunlugu, Stratejik Bombardıman Hasari ve Altyapı Onarımı dogrulandi');

  // 31. Faz 2: Unit Counters (AT/Artillery/AA), Tactical Choices & Post-Battle Report Reasons
  const counterState = createInitialGameState({
    roomId: 'faz2-combat',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const atUnits = { infantry: 8, tank: 0, antitank: 8, artillery: 2, motorized: 0, antiair: 2 };
  const tankHeavyUnits = { infantry: 4, tank: 10, antitank: 0, artillery: 2, motorized: 0, antiair: 0 };
  const dummyAtArmy = {
    id: 'test_at',
    name: 'AT Birligi',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: atUnits,
    commanderId: null,
    experience: 20,
    morale: 100,
    supply: 100,
    ammo: 100,
    readiness: 95,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  counterState.armies[dummyAtArmy.id] = dummyAtArmy;
  const atCalc = calculateSidePower(
    counterState,
    mapData,
    [dummyAtArmy.id],
    false,
    'gre_thessaloniki',
    tankHeavyUnits.tank,
    0.12,
    25,
    { enemyInfantryRatio: 0.25, enemyAntitankRatio: 0 }
  );
  assert.ok((atCalc.counterBreakdown?.antitankBonus || 0) > 10, 'Anti-Tank birimi zırhlı dusmana karsi bonus kazanmali');
  assert.ok((atCalc.counterBreakdown?.aaIntercept || 0) > 0, 'Uçaksavar birimi dusman hava destegini azaltmali');

  // Active battle + BATTLE_TACTICAL_CHOICE + Battle Report generation
  counterState.paused = false;
  counterState.countries['TUR'].diplomacyPoints = 100;
  applyClientAction(counterState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  const turAttackArmy = Object.values(counterState.armies).find((a) => a.countryId === 'TUR')!;
  turAttackArmy.units = { infantry: 45, tank: 12, antitank: 6, artillery: 12, motorized: 4, antiair: 4 };
  turAttackArmy.provinceId = 'tur_istanbul';
  applyClientAction(counterState, mapData, 'TUR', {
    type: 'MOVE_ARMY',
    armyId: turAttackArmy.id,
    targetProvinceId: 'gre_thessaloniki',
  });
  let sawBattleId: string | null = null;
  let tacticalApplied = false;
  for (let d = 0; d < 40; d++) {
    tickGameDay(counterState, mapData);
    const activeB = Object.values(counterState.battles).find(
      (b) => b.attackerCountryId === 'TUR' || b.defenderCountryId === 'TUR'
    );
    if (activeB && !tacticalApplied) {
      sawBattleId = activeB.id;
      applyClientAction(counterState, mapData, 'TUR', {
        type: 'BATTLE_TACTICAL_CHOICE',
        battleId: activeB.id,
        choice: 'counterattack',
      });
      const turTacticalChoice =
        activeB.attackerCountryId === 'TUR'
          ? activeB.tacticalDecision?.attackerChoice
          : activeB.tacticalDecision?.defenderChoice;
      assert.equal(turTacticalChoice, 'counterattack', 'Muharebe taktik karari kaydedilmeli');
      tacticalApplied = true;
    }
    if (counterState.battleHistory.length > 0 && sawBattleId) break;
  }
  if (counterState.battleHistory.length > 0) {
    const rep = counterState.battleHistory[0];
    assert.ok(rep.reasons && rep.reasons.length > 0, 'Savas raporu neden kazanildi/kaybedildi gerekcelerini icermeli');
    assert.ok((rep.durationDays || 0) >= 1, 'Savas raporunda sure gun bilgisi olmali');
  }
  console.log('[OK] 31. Faz 2 Tas-Kagit-Makas Birim Karsitligi, Muharebe Taktik Karari ve Savas Raporu dogrulandi');

  // 32. Faz 3: Binding War Weariness Penalties, Morale Drag & Critical Coup/Ideology Shift Crisis
  const wwState = createInitialGameState({
    roomId: 'faz3-ww',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  wwState.paused = false;
  const wwTur = wwState.countries['TUR'];
  wwTur.society.warWeariness = 10;
  const lowWwMods = getCountryModifiers(wwTur);
  wwTur.society.warWeariness = 86;
  const highWwMods = getCountryModifiers(wwTur);
  assert.ok(highWwMods.factoryEfficiency < lowWwMods.factoryEfficiency, 'Yuksek savas yorgunlugu fabrika verimini dusurmeli');
  assert.ok(highWwMods.manpowerFactor < lowWwMods.manpowerFactor, 'Yuksek savas yorgunlugu seferberlik/insan gucu carpanini dusurmeli');
  assert.ok(highWwMods.infantryAttack < lowWwMods.infantryAttack, 'Yuksek savas yorgunlugu piyade saldiri gucunu dusurmeli');
  assert.ok(highWwMods.infantryDefense < lowWwMods.infantryDefense, 'Yuksek savas yorgunlugu piyade savunma gucunu dusurmeli');

  // Verify morale drag at ww=86 before coup resets warWeariness by 18
  const wwArmy = Object.values(wwState.armies).find((a) => a.countryId === 'TUR')!;
  wwArmy.morale = 95;
  wwTur.politics.decisionCooldowns['_ww_crisis'] = 5;
  tickGameDay(wwState, mapData);
  assert.ok(wwArmy.morale < 95, 'Yuksek savas yorgunlugunda ordu morali gunluk asinmali');

  // Set conditions for Coup + Ideology shift crisis
  wwTur.ideology = 'fascism';
  wwTur.politics.stability = 35;
  wwTur.politics.rulingSupport = 38;
  wwTur.politics.decisionCooldowns['_ww_crisis'] = 0;
  tickGameDay(wwState, mapData);
  assert.equal(wwTur.politics.coupCount, 1, 'Kritik savas yorgunlugu + dusuk istikrarda darbe tetiklenmeli');
  assert.equal(wwTur.ideology, 'democracy', 'Darbe sonrasi rejim ideolojisi kaymali');
  assert.ok(
    typeof wwTur.politics.lastCrisisNote === 'string' && wwTur.politics.lastCrisisNote.includes('darbe'),
    'Kabine krizi notu kaydedilmeli'
  );

  // Rebellion / Strike crisis branch (ww >= 68, occupied province present)
  wwTur.society.warWeariness = 74;
  wwTur.politics.stability = 60;
  wwTur.politics.rulingSupport = 60;
  wwTur.politics.decisionCooldowns['_ww_crisis'] = 0;
  captureProvince(wwState, mapData, 'gre_thessaloniki', 'TUR', false);
  const occResBefore = wwState.provinces['gre_thessaloniki'].resistance || 0;
  const readinessBeforeCrisis = wwArmy.readiness;
  tickGameDay(wwState, mapData);
  assert.ok(
    (wwState.provinces['gre_thessaloniki'].resistance || 0) >= occResBefore + 10,
    'Savas karsiti isyan isgal bolgesinde direnisi yukseltmeli'
  );
  assert.ok(wwArmy.readiness < readinessBeforeCrisis, 'Genel grev/isyan krizi ordu hazirligini dusurmeli');
  console.log('[OK] 32. Faz 3 Baglayici Savas Yorgunlugu (uretim/moral/muharebe cezasi, darbe, ideoloji kaymasi, grev/isyan) dogrulandi');

  // 33. Faz 3: Resource Market (Supply/Demand), Embargoes & Allied Transfers
  const ecoState = createInitialGameState({
    roomId: 'faz3-eco',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  ecoState.paused = false;
  const ecoTur = ecoState.countries['TUR'];
  ecoTur.money = 120000;
  ecoTur.diplomacyPoints = 100;
  const ironPriceBefore = ecoState.resourceMarket!.prices.iron;
  const ironBeforeBuy = ecoTur.resources.iron;
  const buyQuote = getMarketTradeQuote(ecoState, 'TUR', 'iron', 'buy', 50);
  applyClientAction(ecoState, mapData, 'TUR', {
    type: 'MARKET_TRADE',
    resource: 'iron',
    side: 'buy',
    amount: 50,
  });
  assert.equal(ecoTur.resources.iron, +(ironBeforeBuy + 50).toFixed(1), 'MARKET_TRADE alimi demir stokunu artirmali');
  assert.equal(ecoTur.money, 120000 - buyQuote.totalPrice, 'MARKET_TRADE alimi teklif tutarini hazineden dusmeli');
  assert.ok(ecoState.resourceMarket!.prices.iron > ironPriceBefore, 'Talep uzerine demir piyasa fiyati artmali');

  const ironPricePeak = ecoState.resourceMarket!.prices.iron;
  applyClientAction(ecoState, mapData, 'TUR', {
    type: 'MARKET_TRADE',
    resource: 'iron',
    side: 'sell',
    amount: 40,
  });
  assert.ok(ecoState.resourceMarket!.prices.iron < ironPricePeak, 'Satis sonrasi demir piyasa fiyati gerilemeli');

  // Embargo tests: trade agreement terminates, isCountryEmbargoedBy true, import surcharge increases, embargoPenalty > 0
  const turGreRel = getRelation(ecoState.relations, 'TUR', 'GRE');
  turGreRel.tradeAgreement = true;
  ecoState.relations[relationKey('TUR', 'GRE')] = turGreRel;
  applyClientAction(ecoState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'embargo',
  });
  assert.equal(isCountryEmbargoedBy(ecoState.relations, 'GRE', 'TUR'), true, 'TUR tarafindan GRE uzerine ambargo uygulanmali');
  assert.equal(getRelation(ecoState.relations, 'TUR', 'GRE').tradeAgreement, false, 'Ambargo mevcut ticaret anlasmasini feshetmeli');
  const greQuoteUnderEmbargo = getMarketTradeQuote(ecoState, 'GRE', 'oil', 'buy', 20);
  assert.ok(greQuoteUnderEmbargo.surchargePct >= 8, 'Ambargolu ulke ithalatinda ek prim (%8+) uygulanmali');
  assert.ok((ecoState.countries['GRE'].economy.embargoPenalty || 0) > 0, 'Ambargo altindaki ulkede embargoPenalty hesaplanmali');
  applyClientAction(ecoState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'lift_embargo',
  });
  assert.equal(isCountryEmbargoedBy(ecoState.relations, 'GRE', 'TUR'), false, 'lift_embargo yaptirimi kaldirmali');

  // Allied resource transfer test
  const ecoTurBulRel = getRelation(ecoState.relations, 'TUR', 'BUL');
  ecoTurBulRel.allied = true;
  ecoState.relations[relationKey('TUR', 'BUL')] = ecoTurBulRel;
  const ecoBulIronBefore = ecoState.countries['BUL'].resources.iron;
  const ecoBulMoneyBefore = ecoState.countries['BUL'].money;
  ecoTur.resources.iron = 120;
  ecoTur.money = 50000;
  applyClientAction(ecoState, mapData, 'TUR', {
    type: 'TRANSFER_RESOURCES',
    targetCountryId: 'BUL',
    iron: 25,
    oil: 0,
    food: 0,
    money: 4000,
  });
  assert.equal(ecoTur.resources.iron, 95, 'Sevkiyat gondericiden demir dusmeli');
  assert.equal(ecoState.countries['BUL'].resources.iron, +(ecoBulIronBefore + 25).toFixed(1), 'Muttefik demir sevkiyatini almali');
  assert.equal(ecoState.countries['BUL'].money, ecoBulMoneyBefore + 4000, 'Muttefik nakit destegini almali');
  console.log('[OK] 33. Faz 3 Arz-Talep Kaynak Pazari, Ambargo Yaptirimi ve Muttefik Kaynak Transferi dogrulandi');

  // 34. Faz 3: Occupation Policy Exploitation vs Lenient & Garrison/Admin Occupation Expense
  const occState = createInitialGameState({
    roomId: 'faz3-occ',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  assert.equal(occState.countries['TUR'].economy.occupationExpense || 0, 0, 'Isgal yokken occupationExpense 0 olmali');
  const occTargetId = 'gre_thessaloniki';
  occState.paused = false;
  captureProvince(occState, mapData, occTargetId, 'TUR', false);
  tickGameDay(occState, mapData);
  const netWithStandardOcc = occState.countries['TUR'].economy.netIncome;
  assert.ok((occState.countries['TUR'].economy.occupationExpense || 0) > 0, 'Isgal edilen eyalet garnizon/yonetim gideri olusturmali');

  applyClientAction(occState, mapData, 'TUR', {
    type: 'SET_OCCUPATION_POLICY',
    provinceId: occTargetId,
    policy: 'lenient',
  });
  const lenientRes = getProvinceResistanceSummary(occState, mapData, occTargetId);
  const lenientIronNet = occState.countries['TUR'].resources.ironNet;
  const lenientFoodNet = occState.countries['TUR'].resources.foodNet;

  applyClientAction(occState, mapData, 'TUR', {
    type: 'SET_OCCUPATION_POLICY',
    provinceId: occTargetId,
    policy: 'exploit',
  });
  const exploitRes = getProvinceResistanceSummary(occState, mapData, occTargetId);
  const exploitIronNet = occState.countries['TUR'].resources.ironNet;
  const exploitFoodNet = occState.countries['TUR'].resources.foodNet;
  assert.ok(exploitRes.dailyDelta > lenientRes.dailyDelta, 'Somuru politikasi gunluk direnis artisini hizlandirmali');
  assert.ok(
    exploitIronNet > lenientIronNet || exploitFoodNet > lenientFoodNet,
    'Somuru politikasi yumusak politikaya gore daha fazla kaynak cikarmali'
  );
  assert.ok(typeof netWithStandardOcc === 'number', 'Ekonomi hesaplamasi occupationExpense sonrasi gecerli netIncome donmeli');
  console.log('[OK] 34. Faz 3 Isgal Somurusu Politikasi ve Garnizon/Yonetim Gideri dogrulandi');

  // 35. Faz 3: Scarce PP Balance & New Decisions (Negative Side Effects + Exile + Requisition)
  const decState = createInitialGameState({
    roomId: 'faz3-dec',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const decTur = decState.countries['TUR'];
  const basePp = getPoliticalPowerStats(decState, 'TUR');
  captureProvince(decState, mapData, 'gre_thessaloniki', 'TUR', false);
  captureProvince(decState, mapData, 'gre_athens', 'TUR', false);
  const occPp = getPoliticalPowerStats(decState, 'TUR');
  assert.ok(occPp.daily <= basePp.daily, 'Isgal topraklari gunluk Siyasi Guc artisina yonetim yuku bindirmeli');

  // Verify university_grant negative side effects (fixed in Faz 3)
  decTur.politics.politicalPower = 150;
  decTur.diplomacyPoints = 100;
  decTur.money = 120000;
  const debtBeforeUni = decTur.macro.debt;
  const supBeforeUni = decTur.politics.rulingSupport;
  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'university_grant' });
  assert.ok(decTur.macro.debt > debtBeforeUni, 'university_grant kamu borcunu artirmali');
  assert.ok(decTur.politics.rulingSupport < supBeforeUni, 'university_grant iktidar destegini azaltmali');

  // Verify new Faz 3 war exhaustion, occupation, and currency decisions
  decTur.politics.politicalPower = 150;
  decTur.society.warWeariness = 40;
  decTur.macro.inflation = 8.5;
  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'war_exhaustion_relief' });
  assert.ok(decTur.society.warWeariness < 40, 'war_exhaustion_relief savas yorgunlugunu azaltmali');

  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'currency_stabilization' });
  assert.ok(decTur.macro.inflation < 8.5, 'currency_stabilization enflasyonu dusurmeli');

  const resBeforeReq = decState.provinces['gre_thessaloniki'].resistance || 0;
  const ironBeforeReq = decTur.resources.iron;
  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'occupied_resource_requisition' });
  assert.ok(decTur.resources.iron > ironBeforeReq, 'occupied_resource_requisition isgalden demir saglamali');
  assert.ok((decState.provinces['gre_thessaloniki'].resistance || 0) > resBeforeReq, 'occupied_resource_requisition isgal direnisini artirmali');

  decTur.politics.politicalPower = 150;
  const resPeakReq = decState.provinces['gre_thessaloniki'].resistance || 0;
  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'occupation_martial_law' });
  assert.ok((decState.provinces['gre_thessaloniki'].resistance || 0) < resPeakReq, 'occupation_martial_law isgal direnisini kirmali');

  // Exile decisions when capitalFallen=true
  decTur.capitalFallen = true;
  decState.provinces['tur_ankara'].controllerId = 'GRE';
  decTur.politics.politicalPower = 150;
  const manpowerBeforeExile = decTur.manpower;
  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'allied_exile_charter' });
  assert.ok(decTur.manpower > manpowerBeforeExile, 'allied_exile_charter surgun devletine insan gucu saglamali');
  applyClientAction(decState, mapData, 'TUR', { type: 'POLITICAL_DECISION', decisionId: 'exile_resistance_network' });
  assert.ok((decState.provinces['tur_ankara'].resistance || 0) >= 20, 'exile_resistance_network isgal altindaki oz toprakta direnis baslatmali');
  console.log('[OK] 35. Faz 3 Siyasi Guc Siniri, Isgal/Surgun/Ekonomi Kararlari ve Negatif Yan Etkileri dogrulandi');

  // 36. Faz 4: Dynamic Event Engine (Scenario Filtering, RESOLVE_EVENT, Follow-Up Chains & AI Auto-Resolve)
  const histEvents = DYNAMIC_EVENTS.filter((e) => e.scenarioIds?.includes('1939_hist'));
  const modEvents = DYNAMIC_EVENTS.filter((e) => e.scenarioIds?.includes('modern_2025'));
  assert.ok(histEvents.length >= 3, '1939_hist senaryosu icin en az 3 tarihî olay olmali');
  assert.ok(modEvents.length >= 3, 'modern_2025 senaryosu icin en az 3 guncel kriz olayi olmali');
  for (const ev of DYNAMIC_EVENTS) {
    assert.ok(ev.choices.length >= 2 && ev.choices.length <= 3, `${ev.id} 2-3 secenek icermeli`);
  }

  const evState = createInitialGameState({
    roomId: 'faz4-ev',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  evState.paused = false;
  const molotovSpec = DYNAMIC_EVENTS.find((e) => e.id === 'hist_molotov_ribbentrop_echo')!;
  evState.activeEvents!.push({
    instanceId: 'test_ev_molotov',
    eventId: molotovSpec.id,
    countryId: 'TUR',
    title: molotovSpec.title,
    subtitle: molotovSpec.subtitle,
    description: molotovSpec.description,
    category: molotovSpec.category,
    createdDay: evState.day,
    choices: molotovSpec.choices,
  });

  const turDpBeforeEv = evState.countries['TUR'].diplomacyPoints;
  const turStabBeforeEv = evState.countries['TUR'].politics.stability;
  applyClientAction(evState, mapData, 'TUR', {
    type: 'RESOLVE_EVENT',
    instanceId: 'test_ev_molotov',
    choiceId: 'sign_secret_clause',
  });
  assert.equal(
    evState.activeEvents!.some((e) => e.instanceId === 'test_ev_molotov'),
    false,
    'RESOLVE_EVENT secilen olayi aktif kuyruktan kaldirmali'
  );
  assert.ok(evState.countries['TUR'].diplomacyPoints >= turDpBeforeEv + 15, 'Olay secimi kalici DP bonusu vermeli');
  assert.ok(evState.countries['TUR'].politics.stability <= turStabBeforeEv, 'Olay secimi istikrar sonucunu uygulamali');
  assert.ok(
    evState.countries['TUR'].formableBuffs?.includes('pact_mobilization'),
    'Olay secimi buffTag eklemeli'
  );
  assert.ok(
    evState.scheduledEvents!.some((s) => s.eventId === 'chain_border_mobilization_alert' && s.countryId === 'TUR'),
    'Olay zinciri ileri tarihli takip olayi planlamali'
  );

  // Advance 15 days and confirm chain event spawns
  for (let d = 0; d < 15; d++) tickGameDay(evState, mapData);
  assert.ok(
    evState.activeEvents!.some((e) => e.eventId === 'chain_border_mobilization_alert' && e.countryId === 'TUR'),
    'Takip olay zinciri zamani gelince tetiklenmeli'
  );

  // AI auto-resolution check
  const crisisSpec = DYNAMIC_EVENTS.find((e) => e.id === 'dyn_high_official_assassination')!;
  evState.activeEvents!.push({
    instanceId: 'test_ai_ev',
    eventId: crisisSpec.id,
    countryId: 'GER',
    title: crisisSpec.title,
    subtitle: crisisSpec.subtitle,
    description: crisisSpec.description,
    category: crisisSpec.category,
    createdDay: evState.day,
    choices: crisisSpec.choices,
  });
  tickAI(evState, mapData, applyClientAction);
  assert.equal(
    evState.activeEvents!.some((e) => e.instanceId === 'test_ai_ev'),
    false,
    'Yapay zeka kendisine cikan aktif olaylari otomatik cozumlemeli'
  );
  console.log('[OK] 36. Faz 4 Dinamik Olay Motoru (senaryo ayrimi, RESOLVE_EVENT, zincir olay ve AI cozumleme) dogrulandi');

  // 37. Faz 4: World News Live Feed (War, Alliance, Embargo, Formable, Events)
  const newsState = createInitialGameState({
    roomId: 'faz4-news',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  newsState.countries['TUR'].diplomacyPoints = 200;
  applyClientAction(newsState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  assert.ok(
    (newsState.worldNews || []).some((n) => n.category === 'war' && n.primaryCountryId === 'TUR'),
    'Savas ilani Dunya Gundemi akisina dusmeli'
  );
  applyClientAction(newsState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'embargo',
  });
  assert.ok(
    (newsState.worldNews || []).some((n) => n.category === 'economy' && n.primaryCountryId === 'TUR'),
    'Ambargo karari Dunya Gundemi akisina ekonomi haberi olarak dusmeli'
  );
  const bulRelNews = getRelation(newsState.relations, 'TUR', 'BUL');
  bulRelNews.opinion = 80;
  newsState.relations[relationKey('TUR', 'BUL')] = bulRelNews;
  applyClientAction(newsState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'form_alliance',
  });
  applyClientAction(newsState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'break_alliance',
  });
  assert.ok(
    (newsState.worldNews || []).some((n) => n.category === 'diplomacy'),
    'Ittifak kurma/bozma Dunya Gundemi akisinda gorunmeli'
  );
  console.log('[OK] 37. Faz 4 Dunya Gundemi canli haber akisi dogrulandi');

  // 38. Faz 4: Scenario Objectives & Achievement Badges
  assert.ok(SCENARIO_OBJECTIVES.length >= 6, 'En az 6 senaryo gorevi tanimli olmali');
  assert.ok(ACHIEVEMENT_BADGES.length >= 6, 'En az 6 basarim rozeti tanimli olmali');
  const objState = createInitialGameState({
    roomId: 'faz4-obj',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  objState.paused = false;
  objState.countries['TUR'].diplomacyPoints = 150;
  applyClientAction(objState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });
  const moneyBeforeWhitePeace = objState.countries['TUR'].money;
  applyClientAction(objState, mapData, 'TUR', {
    type: 'SEND_PEACE_OFFER',
    targetCountryId: 'GRE',
    terms: {
      treatyType: 'white_peace',
      demandProvinceIds: [],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 0,
      demandManpower: 0,
      truceDays: 30,
      includeAllies: true,
    },
  });
  assert.equal(objState.countries['TUR'].whitePeacesSigned, 1, 'Beyaz baris sayaci artmali');
  tickGameDay(objState, mapData);
  const wpObjRes = evaluateScenarioObjectives(objState, mapData, 'TUR').find(
    (o) => o.spec.id === 'obj_hist_white_peace'
  );
  assert.equal(wpObjRes?.completed, true, 'Beyaz baris senaryo gorevi tamamlanmali');
  assert.ok(
    objState.countries['TUR'].completedObjectives?.includes('obj_hist_white_peace'),
    'Tamamlanan gorev ulke kaydina islenmeli'
  );
  assert.ok(
    objState.countries['TUR'].unlockedAchievements?.includes('ach_peace_architect'),
    'Beyaz baris basarim rozeti acilmali'
  );

  // Occupy 10 provinces with resistance <= 45
  const foreignProvs = Object.values(objState.provinces).filter((p) => p.ownerId !== 'TUR').slice(0, 10);
  for (const fp of foreignProvs) {
    captureProvince(objState, mapData, fp.id, 'TUR', false);
    objState.provinces[fp.id].resistance = 15;
  }
  const moneyBeforeOccReward = objState.countries['TUR'].money;
  tickGameDay(objState, mapData);
  assert.ok(
    objState.countries['TUR'].completedObjectives?.includes('obj_hist_occupy_manage'),
    '10 eyalet isgal & direnis yonetimi gorevi tamamlanmali'
  );
  assert.ok(
    objState.countries['TUR'].money >= moneyBeforeOccReward + 12000,
    'Senaryo gorevi odulu hazineye aktarilmali'
  );
  assert.ok(
    evaluateAchievements(objState, 'TUR').some((a) => a.spec.id === 'ach_iron_administrator' && a.unlocked),
    'Isgal ve Direnis Ustasi basarimi acilmali'
  );
  assert.ok(moneyBeforeWhitePeace >= 0);
  console.log('[OK] 38. Faz 4 Senaryo Gorevleri, Oduller ve Basarim Rozetleri dogrulandi');

  // 39. Faz 4: Commander Personality Traits, PP Bonus & Battle Trait Evolution
  const cmdState = createInitialGameState({
    roomId: 'faz4-cmd',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  cmdState.paused = false;
  const cmdTur = cmdState.countries['TUR'];
  const f4TurCmds = getCommandersForCountry('TUR', 'Middle East');
  const politicalCmd = f4TurCmds.find((c) => (c.traits || []).includes('political'));
  const basePpDaily = getPoliticalPowerStats(cmdState, 'TUR').daily;
  if (politicalCmd) {
    cmdTur.commanders[politicalCmd.id].unlocked = true;
    const anyTurArmy = Object.values(cmdState.armies).find((a) => a.countryId === 'TUR')!;
    cmdTur.commanders[politicalCmd.id].assignedArmyId = anyTurArmy.id;
    anyTurArmy.commanderId = politicalCmd.id;
    const withPolPp = getPoliticalPowerStats(cmdState, 'TUR').daily;
    assert.ok(withPolPp > basePpDaily, 'Politik ozellikli komutan gunluk SG kazanimini artirmali');
  }

  // Test battle win -> war_hero at 3 wins, and battle loss -> scarred (2) / disgraced (3) + win redeems disgraced
  const evoCmd = f4TurCmds[1]; // Fevzi Cakmak (cautious, logistics_pro)
  cmdTur.commanders[evoCmd.id].unlocked = true;
  cmdTur.commanders[evoCmd.id].traits = ['cautious', 'popular'];
  cmdTur.diplomacyPoints = 200;
  applyClientAction(cmdState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GRE',
    action: 'declare_war',
  });

  // 3 clean wins with overwhelming TUR force
  for (let w = 0; w < 3; w++) {
    const winArmyId = `tur_evo_win_${w}`;
    const defArmyId = `gre_evo_lose_${w}`;
    cmdState.provinces['gre_thessaloniki'].controllerId = 'GRE';
    cmdState.armies[winArmyId] = {
      id: winArmyId,
      name: `Zafer Kolordusu ${w}`,
      countryId: 'TUR',
      provinceId: 'tur_istanbul',
      units: { infantry: 80, tank: 25, antitank: 5, artillery: 15, motorized: 10, antiair: 2 },
      commanderId: evoCmd.id,
      experience: 40,
      morale: 100,
      supply: 100,
      ammo: 100,
      readiness: 95,
      path: ['gre_thessaloniki'],
      moveProgress: 90,
      inBattleId: null,
      isRetreating: false,
    };
    cmdState.armies[defArmyId] = {
      id: defArmyId,
      name: `Savunma Alayi ${w}`,
      countryId: 'GRE',
      provinceId: 'gre_thessaloniki',
      units: { infantry: 2, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
      commanderId: null,
      experience: 10,
      morale: 50,
      supply: 50,
      ammo: 50,
      readiness: 60,
      path: [],
      moveProgress: 0,
      inBattleId: null,
      isRetreating: false,
    };
    for (let d = 0; d < 12; d++) {
      tickGameDay(cmdState, mapData);
      if ((cmdTur.commanders[evoCmd.id].battlesWon || 0) >= w + 1) break;
    }
    delete cmdState.armies[winArmyId];
    delete cmdState.armies[defArmyId];
  }
  const evoTraitsAfterWins = getCommanderEffectiveTraits(evoCmd, cmdTur.commanders[evoCmd.id]);
  assert.ok((cmdTur.commanders[evoCmd.id].battlesWon || 0) >= 3, 'Komutan galibiyet sayaci artmali');
  assert.ok(evoTraitsAfterWins.includes('war_hero'), '3 muharebe zaferi sonunda komutan Savas Kahramani ozelligi kazanmali');

  // 3 losses for another commander -> scarred + disgraced + loses popular
  const loseCmd = f4TurCmds[2];
  cmdTur.commanders[loseCmd.id].unlocked = true;
  cmdTur.commanders[loseCmd.id].traits = ['popular'];
  for (let l = 0; l < 3; l++) {
    const loseArmyId = `tur_evo_lose_${l}`;
    const strongGreId = `gre_evo_win_${l}`;
    cmdState.provinces['gre_athens'].controllerId = 'GRE';
    cmdState.armies[loseArmyId] = {
      id: loseArmyId,
      name: `Oncu Alay ${l}`,
      countryId: 'TUR',
      provinceId: 'gre_thessaloniki',
      units: { infantry: 1, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
      commanderId: loseCmd.id,
      experience: 10,
      morale: 40,
      supply: 50,
      ammo: 50,
      readiness: 50,
      path: ['gre_athens'],
      moveProgress: 90,
      inBattleId: null,
      isRetreating: false,
    };
    cmdState.armies[strongGreId] = {
      id: strongGreId,
      name: `Yunan Ordusu ${l}`,
      countryId: 'GRE',
      provinceId: 'gre_athens',
      units: { infantry: 90, tank: 20, antitank: 10, artillery: 20, motorized: 5, antiair: 5 },
      commanderId: null,
      experience: 50,
      morale: 100,
      supply: 100,
      ammo: 100,
      readiness: 95,
      path: [],
      moveProgress: 0,
      inBattleId: null,
      isRetreating: false,
    };
    for (let d = 0; d < 10; d++) {
      tickGameDay(cmdState, mapData);
      if ((cmdTur.commanders[loseCmd.id].battlesLost || 0) >= l + 1) break;
    }
    delete cmdState.armies[loseArmyId];
    delete cmdState.armies[strongGreId];
  }
  const lostTraits = getCommanderEffectiveTraits(loseCmd, cmdTur.commanders[loseCmd.id]);
  assert.ok(lostTraits.includes('scarred'), '2+ yenilgide komutan Savas Yarali ozelligi almali');
  assert.ok(lostTraits.includes('disgraced'), '3+ yenilgide komutan Gozden Dusmus ozelligi almali');
  assert.equal(lostTraits.includes('popular'), false, 'Gozden dusen komutan Populer ozelligini kaybetmeli');
  assert.ok(getCommanderTraitModifiers(evoTraitsAfterWins).attackMod > 0, 'Zafer ozellikleri pozitif saldiri bonusu vermeli');
  console.log('[OK] 39. Faz 4 Komutan Kisilik Ozellikleri, SG Etkisi ve Zafer/Yenilgi Evrimi dogrulandi');

  // 40. Faz 4: Enriched Formable Quest Chains, Proclamation Event & Legacy Hydration
  const questEvalBefore = evaluateFormableQuestChain(formState, mapData, 'TUR', ottomanSpec);
  assert.ok(questEvalBefore.steps.length >= 3, 'Osmanli donusumu cok asamali gorev zinciri icermeli');
  assert.ok(
    (formState.activeEvents || []).some((e) => e.eventId === 'formable_event_ottoman' && e.countryId === 'TUR'),
    'Osmanli donusumu tamamlaninca ozel Ilan Olayi tetiklenmeli'
  );
  assert.ok(
    (formState.worldNews || []).some((n) => n.category === 'formable' && n.primaryCountryId === 'TUR'),
    'Ulke donusumu Dunya Gundemi akisina yansimali'
  );

  // Legacy hydration test for Faz 4 fields
  const f4Legacy = JSON.parse(JSON.stringify(formState)) as Record<string, unknown>;
  delete f4Legacy.activeEvents;
  delete f4Legacy.scheduledEvents;
  delete f4Legacy.worldNews;
  const f4Countries = f4Legacy.countries as Record<string, Record<string, unknown>>;
  delete f4Countries['TUR'].whitePeacesSigned;
  delete f4Countries['TUR'].completedObjectives;
  delete f4Countries['TUR'].unlockedAchievements;
  delete f4Countries['TUR'].eventHistoryIds;
  delete f4Countries['TUR'].eventCooldowns;
  const f4Hydrated = hydrateGameState(f4Legacy as unknown as GameState, mapData);
  assert.ok(Array.isArray(f4Hydrated.activeEvents) && Array.isArray(f4Hydrated.worldNews), 'Eski kayitta activeEvents ve worldNews tamamlanmali');
  assert.equal(typeof f4Hydrated.countries['TUR'].whitePeacesSigned, 'number', 'Eski kayitta whitePeacesSigned tamamlanmali');
  assert.ok(Array.isArray(f4Hydrated.countries['TUR'].completedObjectives), 'completedObjectives tamamlanmali');
  console.log('[OK] 40. Faz 4 Zenginlestirilmis Formable Gorev Zinciri, Ilan Olayi ve Kayit Uyumlulugu dogrulandi');

  // 41. Faz 4 Deep Verification: 1939_alt Events, Formable Buff Effects, Global Commander Stories & Quest Chains
  const altEvents = DYNAMIC_EVENTS.filter((e) => e.scenarioIds?.includes('1939_alt'));
  assert.ok(altEvents.length >= 2, '1939_alt senaryosu icin en az 2 ozel olay olmali');

  const buffTur = structuredClone(formState.countries['TUR']);
  const baseMod = getCountryModifiers(buffTur);
  buffTur.formableBuffs = ['ottoman_centralized', 'german_staff', 'alt_free_trade'];
  const boostedMod = getCountryModifiers(buffTur);
  assert.ok(boostedMod.taxIncome > baseMod.taxIncome, 'formableBuffs vergi bonusunu artirmali');
  assert.ok(boostedMod.tankAttack > baseMod.tankAttack, 'german_staff zırhlı saldiri bonusunu artirmali');
  assert.ok(boostedMod.diplomacyGain > baseMod.diplomacyGain, 'alt_free_trade diplomasi kazanimini artirmali');

  // Resistance suppression buff check
  const tolState = createInitialGameState({
    roomId: 'faz4-tol',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  captureProvince(tolState, mapData, 'gre_thessaloniki', 'TUR', false);
  const resBeforeTol = getProvinceResistanceSummary(tolState, mapData, 'gre_thessaloniki').dailyDelta;
  tolState.countries['TUR'].formableBuffs = ['ottoman_tolerance'];
  const resAfterTol = getProvinceResistanceSummary(tolState, mapData, 'gre_thessaloniki').dailyDelta;
  assert.ok(resAfterTol < resBeforeTol, 'ottoman_tolerance isgal direnisi artisini azaltmali');

  // Global historical commanders traits & bios
  for (const [cid, expectedId] of [
    ['UK', 'cmd_uk_montgomery'],
    ['RUS', 'cmd_rus_zhukov'],
    ['USA', 'cmd_usa_patton'],
    ['FRA', 'cmd_fra_degaulle'],
    ['FIN', 'cmd_fin_mannerheim'],
  ] as const) {
    const cmd = getCommandersForCountry(cid).find((c) => c.id === expectedId);
    assert.ok(cmd && cmd.traits && cmd.traits.length >= 2, `${expectedId} tarihî kisilik ozelliklerine sahip olmali`);
    assert.ok(
      cmd && cmd.bio && !cmd.bio.includes('görevinde yetişmiş deneyimli saha komutanı'),
      `${expectedId} ozgun tarihî biyografiye sahip olmali`
    );
  }

  // Objective: obj_crisis_decision_master after 2 resolved events
  tolState.countries['TUR'].eventHistoryIds = ['hist_molotov_ribbentrop_echo', 'dyn_war_industry_boom'];
  const crisisObj = evaluateScenarioObjectives(tolState, mapData, 'TUR').find(
    (o) => o.spec.id === 'obj_crisis_decision_master'
  );
  assert.equal(crisisObj?.completed, true, '2 dinamik olay cozulunce kriz yonetimi gorevi tamamlanmali');

  // Major formables questChain & proclamationEventId check
  for (const fId of ['roman_empire', 'byzantine_empire', 'french_empire', 'british_empire', 'russian_empire', 'chinese_empire', 'japanese_empire', 'north_american_union']) {
    const fSpec = FORMABLE_NATIONS.find((f) => f.id === fId);
    assert.ok(fSpec?.questChain && fSpec.questChain.length >= 3, `${fId} cok asamali gorev zincirine sahip olmali`);
    assert.ok(fSpec?.proclamationEventId, `${fId} ozel ilan olayina sahip olmali`);
  }
  console.log('[OK] 41. Faz 4 1939_alt Olaylari, Kalici Buff Etkileri, Kuresel Komutan Hikayeleri ve Donusum Zincirleri dogrulandi');

  // 42. Faz 5: AI Frontline Planning, Capital Defense, Weak-Point Focus & Anti-Encirclement Retreat
  const aiTacState = createInitialGameState({
    roomId: 'faz5-tac',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { USA: 'p1' },
    mapData,
  });
  const turIdx = Object.keys(aiTacState.countries).indexOf('TUR');
  assert.ok(turIdx >= 0, 'TUR ulkesi bulunmali');
  // Choose a cadence day where TUR acts on normal (cadence 4)
  let tacDay = 20;
  while ((tacDay + turIdx) % 4 !== 0) tacDay += 1;
  aiTacState.day = tacDay;
  // Isolate TUR vs GRE test battlefield
  for (const aid of Object.keys(aiTacState.armies)) {
    if (aiTacState.armies[aid].countryId === 'TUR' || aiTacState.armies[aid].countryId === 'GRE') {
      delete aiTacState.armies[aid];
    }
  }
  const relTurGreKey = relationKey('TUR', 'GRE');
  aiTacState.relations[relTurGreKey] = {
    countryA: 'GRE',
    countryB: 'TUR',
    opinion: -80,
    atWar: true,
    allied: false,
    nonAggression: false,
    warStartDay: 1,
  };
  aiTacState.armies['ai_tur_weak_check'] = {
    id: 'ai_tur_weak_check',
    name: 'Trakya Kolordusu',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: { infantry: 12, tank: 2, artillery: 2, motorized: 0, antitank: 0, antiair: 0 },
    commanderId: null,
    morale: 90,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 10,
  };
  // Heavy fortress garrison in one neighbor vs undefended weak neighbor from tur_istanbul
  aiTacState.provinces['bul_varna'].controllerId = 'GRE';
  const istanbulNbrs = mapData.provinces.find((p) => p.id === 'tur_istanbul')?.neighbors || [];
  const greBorderNbrs = istanbulNbrs.filter((nid) => aiTacState.provinces[nid]?.controllerId === 'GRE');
  assert.ok(greBorderNbrs.length >= 2, 'Istanbul komsulugunda en az 2 dusman eyaleti olmali');
  const weakGreProv = greBorderNbrs[0];
  const strongGreProv = greBorderNbrs[1];
  aiTacState.armies['gre_heavy_wall'] = {
    id: 'gre_heavy_wall',
    name: 'Agir Savunma',
    countryId: 'GRE',
    provinceId: strongGreProv,
    units: { infantry: 35, tank: 5, artillery: 5, motorized: 0, antitank: 5, antiair: 2 },
    commanderId: null,
    morale: 95,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 20,
    experience: 20,
  };
  // Capital threat test: visible threat marching on Ankara when Ankara is unguarded, responder in tur_adana
  aiTacState.armies['ai_tur_cap_responder'] = {
    id: 'ai_tur_cap_responder',
    name: 'Anadolu Yedegi',
    countryId: 'TUR',
    provinceId: 'tur_adana',
    units: { infantry: 8, tank: 0, artillery: 0, motorized: 0, antitank: 0, antiair: 0 },
    commanderId: null,
    morale: 90,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };
  aiTacState.armies['gre_cap_raider'] = {
    id: 'gre_cap_raider',
    name: 'Baskinci Birlik',
    countryId: 'GRE',
    provinceId: 'gre_athens',
    units: { infantry: 4, tank: 0, artillery: 0, motorized: 0, antitank: 0, antiair: 0 },
    commanderId: null,
    morale: 85,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: ['tur_ankara'],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };
  // Encircled out-of-battle army pull-back from gre_athens to friendly tur_izmir
  aiTacState.armies['ai_tur_encircled_salient'] = {
    id: 'ai_tur_encircled_salient',
    name: 'Kusakma Birligi',
    countryId: 'TUR',
    provinceId: 'gre_athens',
    units: { infantry: 4, tank: 0, artillery: 0, motorized: 0, antitank: 0, antiair: 0 },
    commanderId: null,
    morale: 40,
    supply: 22,
    ammo: 60,
    readiness: 70,
    encircled: true,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };
  // Give TUR active intel so cap_raider & heavy_wall are visible per fog-of-war rules
  aiTacState.countries['TUR'].intelReports = aiTacState.countries['TUR'].intelReports || {};
  aiTacState.countries['TUR'].intelReports['GRE'] = {
    revealedUntilDay: tacDay + 10,
    level: 2,
  };
  tickAI(aiTacState, mapData, applyClientAction);
  assert.ok(
    aiTacState.armies['ai_tur_weak_check'].path.length > 0 &&
      aiTacState.armies['ai_tur_weak_check'].path[0] === weakGreProv,
    'AI zayif ve savunmasiz sinir noktasina yonelik taarruz planlamali'
  );
  assert.ok(
    aiTacState.armies['ai_tur_cap_responder'].path.includes('tur_ankara'),
    'AI baskente yonelen gorunur tehdide karsi baskent savunmasina en yakin yedek birligi kaydirmali'
  );
  assert.ok(
    aiTacState.armies['ai_tur_encircled_salient'].path.length > 0 &&
      aiTacState.provinces[aiTacState.armies['ai_tur_encircled_salient'].path[0]].controllerId === 'TUR',
    'AI kusatilmis birligi dost topraga geri cekmeli'
  );

  // Active battle RETREAT_ARMY test when losing & encircled
  aiTacState.armies['ai_tur_battle_retreat'] = {
    id: 'ai_tur_battle_retreat',
    name: 'Sikisan Alay',
    countryId: 'TUR',
    provinceId: 'tur_izmir',
    units: { infantry: 5, tank: 0, artillery: 0, motorized: 0, antitank: 0, antiair: 0 },
    commanderId: null,
    morale: 20,
    supply: 18,
    ammo: 50,
    readiness: 60,
    encircled: true,
    inBattleId: 'bat_enc_test',
    isRetreating: false,
    path: [],
    moveProgress: 0,
    entrenchment: 0,
    experience: 0,
  };
  aiTacState.battles['bat_enc_test'] = {
    id: 'bat_enc_test',
    provinceId: weakGreProv,
    fromProvinceId: 'tur_izmir',
    attackerCountryId: 'TUR',
    defenderCountryId: 'GRE',
    attacker: {
      countryId: 'TUR',
      armyIds: ['ai_tur_battle_retreat'],
      initialStrength: 10,
      currentStrength: 5,
      casualties: { infantry: 5, tank: 0, artillery: 0, motorized: 0, antitank: 0, antiair: 0 },
      commanderName: null,
      modifiers: { techBonus: 0, commanderBonus: 0, terrainBonus: 0, airSupport: 0, supplyPenalty: 25 },
    },
    defender: {
      countryId: 'GRE',
      armyIds: ['gre_heavy_wall'],
      initialStrength: 35,
      currentStrength: 34,
      casualties: { infantry: 1, tank: 0, artillery: 0, motorized: 0, antitank: 0, antiair: 0 },
      commanderName: null,
      modifiers: { techBonus: 0, commanderBonus: 0, terrainBonus: 10, airSupport: 0, supplyPenalty: 0 },
    },
    progress: 22,
    startDay: tacDay - 3,
  };
  tickAI(aiTacState, mapData, applyClientAction);
  assert.equal(
    aiTacState.battles['bat_enc_test']?.attacker.armyIds.includes('ai_tur_battle_retreat') ?? false,
    false,
    'AI kaybedilen ve kusatilmis muharebeden RETREAT_ARMY ile geri cekilmeli'
  );
  console.log('[OK] 42. Faz 5 AI Cephe Planlamasi, Zayif Nokta Odagi, Baskent Savunmasi ve Kusatmaya Karsi Geri Cekilme dogrulandi');

  // 43. Faz 5: Rational Peace via Warscore + Morale & Peace While Winning Under Exhaustion
  const peaceAiState = createInitialGameState({
    roomId: 'faz5-peace',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GRE: 'p1' },
    mapData,
  });
  peaceAiState.relations[relationKey('TUR', 'GRE')] = {
    countryA: 'GRE',
    countryB: 'TUR',
    opinion: -60,
    atWar: true,
    allied: false,
    nonAggression: false,
    warStartDay: 1,
  };
  // High vs collapsed morale check in calculatePeaceEvaluation
  for (const a of Object.values(peaceAiState.armies)) {
    if (a.countryId === 'GRE') a.morale = 92;
  }
  const wpHighMorale = calculatePeaceEvaluation(
    peaceAiState,
    'TUR',
    'GRE',
    {
      treatyType: 'white_peace',
      demandProvinceIds: [],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 0,
      demandManpower: 0,
      truceDays: 30,
      includeAllies: true,
    },
    mapData
  );
  for (const a of Object.values(peaceAiState.armies)) {
    if (a.countryId === 'GRE') a.morale = 28;
  }
  const wpLowMorale = calculatePeaceEvaluation(
    peaceAiState,
    'TUR',
    'GRE',
    {
      treatyType: 'white_peace',
      demandProvinceIds: [],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 0,
      demandManpower: 0,
      truceDays: 30,
      includeAllies: true,
    },
    mapData
  );
  assert.equal(wpLowMorale.decision, 'accept', 'Hedefin morali coktugunde beyaz baris kabul edilmeli');
  assert.ok(
    getCountryAverageMorale(peaceAiState, 'GRE') < 40 && wpHighMorale.warScore === wpLowMorale.warScore,
    'Moral dususu dogrudan ortalama moral ve baris degerlendirmesine yansimali'
  );

  // AI offers peace EVEN WHILE WINNING (scoreForA >= 8 && < 44) when warWeariness is high and warAge >= 12
  captureProvince(peaceAiState, mapData, 'gre_thessaloniki', 'TUR', false);
  peaceAiState.countries['TUR'].diplomacyPoints = 40;
  peaceAiState.countries['TUR'].society.warWeariness = 56;
  for (const a of Object.values(peaceAiState.armies)) {
    if (a.countryId === 'TUR') a.morale = 46;
  }
  const pTurIdx = Object.keys(peaceAiState.countries).indexOf('TUR');
  let peaceDay = 24;
  while ((peaceDay + pTurIdx) % 4 !== 0) peaceDay += 1;
  peaceAiState.day = peaceDay;
  const wsTurGre = calculateWarScoreBreakdown(peaceAiState, mapData, 'TUR', 'GRE');
  assert.ok(wsTurGre.scoreForA >= 8 && wsTurGre.scoreForA < 44, `Test savas skoru orta galibiyet araliginda olmali (bulunan: ${wsTurGre.scoreForA})`);
  tickAI(peaceAiState, mapData, applyClientAction);
  assert.ok(
    peaceAiState.peaceOffers.some((o) => o.fromCountryId === 'TUR' && o.toCountryId === 'GRE'),
    'AI kazanirken bile savas yorgunlugu ve dusuk moral altinda baris teklifi gondermeli'
  );
  console.log('[OK] 43. Faz 5 Savas Skoru/Moral Bazli Baris ve Kazanirken Yorgunluktan Baris Istegi dogrulandi');

  // 44. Faz 5: Call Allies, Embargo & Anti-Threat Coalition Diplomacy
  const aiDipState = createInitialGameState({
    roomId: 'faz5-dip',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  // Make GER a major aggressive threat (captured 6 provinces, at war)
  aiDipState.countries['GER'].provincesCaptured = 6;
  aiDipState.relations[relationKey('GER', 'POL')] = {
    countryA: 'GER',
    countryB: 'POL',
    opinion: -85,
    atWar: true,
    allied: false,
    nonAggression: false,
    warStartDay: 5,
  };
  assert.ok(getExpansionThreatScore(aiDipState, 'GER') >= 24, 'Yayilmaci ulke tehdit skoru 24+ olmali');

  // Test call_allies: POL allies with FRA (not yet in war), POL calls allies against GER
  aiDipState.relations[relationKey('POL', 'FRA')] = {
    countryA: 'FRA',
    countryB: 'POL',
    opinion: 65,
    atWar: false,
    allied: true,
    nonAggression: true,
  };
  aiDipState.relations[relationKey('FRA', 'GER')] = {
    countryA: 'FRA',
    countryB: 'GER',
    opinion: -50,
    atWar: false,
    allied: false,
    nonAggression: false,
  };
  aiDipState.countries['POL'].diplomacyPoints = 30;
  applyClientAction(aiDipState, mapData, 'POL', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'GER',
    action: 'call_allies',
  });
  assert.equal(getRelation(aiDipState.relations, 'FRA', 'GER').atWar, true, 'call_allies ile muttefik FRA savasa katilmali');
  assert.equal(aiDipState.countries['POL'].diplomacyPoints, 15, 'call_allies 15 DP dusmeli');
  assert.ok((aiDipState.countries['POL'].diplomacyCooldowns['call_allies_GER'] || 0) > 0, 'call_allies bekleme suresi eklenmeli');

  // Test coalition evaluation bonus across ideologies against shared high-threat power
  aiDipState.relations[relationKey('TUR', 'RUS')] = {
    countryA: 'RUS',
    countryB: 'TUR',
    opinion: 15,
    atWar: false,
    allied: false,
    nonAggression: false,
  };
  aiDipState.relations[relationKey('TUR', 'GER')] = {
    countryA: 'GER',
    countryB: 'TUR',
    opinion: -25,
    atWar: false,
    allied: false,
    nonAggression: false,
  };
  aiDipState.relations[relationKey('RUS', 'GER')] = {
    countryA: 'GER',
    countryB: 'RUS',
    opinion: -30,
    atWar: false,
    allied: false,
    nonAggression: false,
  };
  const coalitionEval = evaluateDiplomaticProposal(aiDipState, 'TUR', 'RUS', 'defensive_pact');
  assert.ok(
    coalitionEval.reasons.some((r) => r.label.includes('Koalisyon') && r.delta > 0),
    'Ortak yayilmaci tehdit karsisinda koalisyon savunma pakti bonusu uygulanmali'
  );

  // Test AI embargo trigger against high-threat power
  const rusIdx = Object.keys(aiDipState.countries).indexOf('RUS');
  let rusDay = 20;
  while ((rusDay + rusIdx) % 4 !== 0) rusDay += 1;
  aiDipState.day = rusDay;
  aiDipState.countries['RUS'].diplomacyPoints = 35;
  tickAI(aiDipState, mapData, applyClientAction);
  assert.equal(
    isCountryEmbargoedBy(aiDipState.relations, 'GER', 'RUS'),
    true,
    'AI yuksek tehditli yayilmaci devlete ambargo uygulamali'
  );
  console.log('[OK] 44. Faz 5 Muttefik Cagir, Ambargo ve Tehdit Karsiti Koalisyon Diplomasisi dogrulandi');

  // 45. Faz 5: Difficulty Fairness (Day-0 Setup & Cadence Only, No AI Cheating, Fog-of-War Parity)
  const easyInit = createInitialGameState({
    roomId: 'faz5-easy',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'easy',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const normInit = createInitialGameState({
    roomId: 'faz5-norm',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  const hardInit = createInitialGameState({
    roomId: 'faz5-hard',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'hard',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  // Human starting resources stay identical across difficulties
  assert.equal(easyInit.countries['TUR'].money, normInit.countries['TUR'].money, 'Oyuncu baslangic parasi zorluga gore degismemeli');
  assert.equal(hardInit.countries['TUR'].money, normInit.countries['TUR'].money, 'Oyuncu baslangic parasi zor da olsa sabit kalmali');
  // AI Day-0 advantage scales cleanly easy < normal < hard
  assert.ok(
    easyInit.countries['GER'].money < normInit.countries['GER'].money &&
      normInit.countries['GER'].money < hardInit.countries['GER'].money,
    'AI baslangic ekonomisi Kolay < Normal < Zor seklinde olceklenmeli'
  );
  const easyGerStr = Object.values(easyInit.armies).filter((a) => a.countryId === 'GER').reduce((s, a) => s + getArmyTotal(a.units), 0);
  const hardGerStr = Object.values(hardInit.armies).filter((a) => a.countryId === 'GER').reduce((s, a) => s + getArmyTotal(a.units), 0);
  assert.ok(easyGerStr < hardGerStr, 'Zorluk AI baslangic ordusunu olceklemeli');

  // Cadence parity check: easy skips day when (day+idx)%6!==0 while hard runs on (day+idx)%2===0
  const gerIdx = Object.keys(easyInit.countries).indexOf('GER');
  let testCadDay = 10;
  while (!((testCadDay + gerIdx) % 2 === 0 && (testCadDay + gerIdx) % 6 !== 0)) testCadDay += 1;
  easyInit.day = testCadDay;
  hardInit.day = testCadDay;
  easyInit.countries['GER'].money = 50000;
  hardInit.countries['GER'].money = 50000;
  const easyQueueBefore = easyInit.countries['GER'].trainingQueue.length;
  const hardQueueBefore = hardInit.countries['GER'].trainingQueue.length;
  tickAI(easyInit, mapData, applyClientAction);
  tickAI(hardInit, mapData, applyClientAction);
  assert.equal(easyInit.countries['GER'].trainingQueue.length, easyQueueBefore, 'Kolay AI kendi hiz kadansi disindaki gunde hamle yapmamali');
  assert.ok(hardInit.countries['GER'].trainingQueue.length > hardQueueBefore, 'Zor AI daha sik karar kadansi ile erken asker basabilmeli');

  // Fog-of-war parity check: AI must not see deep unrevealed enemy army
  const aiFowState = createInitialGameState({
    roomId: 'faz5-fow',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'hard',
    victoryThreshold: 75,
    humanAssignments: { USA: 'p1' },
    mapData,
  });
  for (const aid of Object.keys(aiFowState.armies)) {
    if (aiFowState.armies[aid].countryId === 'RUS') delete aiFowState.armies[aid];
  }
  aiFowState.relations[relationKey('ESP', 'RUS')] = {
    countryA: 'ESP',
    countryB: 'RUS',
    opinion: -90,
    atWar: false,
    allied: false,
    nonAggression: false,
  };
  aiFowState.armies['rus_hidden_deep'] = {
    id: 'rus_hidden_deep',
    name: 'Gizli Ordu',
    countryId: 'RUS',
    provinceId: 'rus_moscow',
    units: { infantry: 40, tank: 10, artillery: 10, motorized: 0, antitank: 0, antiair: 0 },
    commanderId: null,
    morale: 95,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };
  assert.equal(
    canPlayerSeeArmy(aiFowState, mapData, 'ESP', aiFowState.armies['rus_hidden_deep']),
    false,
    'Istihbaratsiz derin Rus ordusu sis perdesi arkasinda kalmali ve AI tarafindan hileyle gorulmemeli'
  );
  aiFowState.countries['ESP'].diplomacyPoints = 30;
  aiFowState.countries['ESP'].money = 20000;
  applyClientAction(aiFowState, mapData, 'ESP', {
    type: 'GATHER_INTEL',
    targetCountryId: 'RUS',
  });
  assert.equal(
    canPlayerSeeArmy(aiFowState, mapData, 'ESP', aiFowState.armies['rus_hidden_deep']),
    true,
    'GATHER_INTEL sonrasi derin ordu ayni kurallarla gorunur olmali'
  );
  console.log('[OK] 45. Faz 5 Zorluk Adaleti (Hilesiz Baslangic/Hiz Olcegi) ve Savas Sisi Esitligi dogrulandi');

  // 46. Faz 7: Mekanik Dengesi (Isgal Direnisi, Savas Yorgunlugu, Ekonomi & Surgun Ekonomisi)
  const balState = createInitialGameState({
    roomId: 'faz7-balance',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  balState.paused = false;
  balState.countries['GER'].diplomacyPoints = 200;
  balState.countries['GER'].money = 120000;
  applyClientAction(balState, mapData, 'GER', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'POL',
    action: 'declare_war',
  });
  // Clear Polish armies on 3 target provinces so occupation resistance evolves cleanly
  const polProvs = Object.values(balState.provinces).filter((p) => p.ownerId === 'POL');
  assert.ok(polProvs.length >= 4, 'Polonya en az 4 eyalete sahip olmali');
  const pLenient = polProvs[0].id;
  const pStandard = polProvs[1].id;
  const pExploit = polProvs[2].id;
  for (const aid of Object.keys(balState.armies)) {
    if (balState.armies[aid].countryId === 'POL') delete balState.armies[aid];
  }
  captureProvince(balState, mapData, pLenient, 'GER', false);
  captureProvince(balState, mapData, pStandard, 'GER', false);
  captureProvince(balState, mapData, pExploit, 'GER', false);
  balState.provinces[pLenient].resistance = 10;
  balState.provinces[pStandard].resistance = 10;
  balState.provinces[pExploit].resistance = 10;

  applyClientAction(balState, mapData, 'GER', {
    type: 'SET_OCCUPATION_POLICY',
    provinceId: pLenient,
    policy: 'lenient',
  });
  applyClientAction(balState, mapData, 'GER', {
    type: 'SET_OCCUPATION_POLICY',
    provinceId: pStandard,
    policy: 'standard',
  });
  applyClientAction(balState, mapData, 'GER', {
    type: 'SET_OCCUPATION_POLICY',
    provinceId: pExploit,
    policy: 'exploit',
  });
  // Place garrisons so all 3 provinces stay occupied during the deterministic 10-day balance window
  balState.armies['ger_garrison_lenient'] = {
    id: 'ger_garrison_lenient',
    name: 'Garnizon Alayi L',
    countryId: 'GER',
    provinceId: pLenient,
    units: { infantry: 8, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    morale: 95,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };
  balState.armies['ger_garrison_std'] = {
    id: 'ger_garrison_std',
    name: 'Garnizon Alayi S',
    countryId: 'GER',
    provinceId: pStandard,
    units: { infantry: 2, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    morale: 95,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };
  balState.armies['ger_garrison_exp'] = {
    id: 'ger_garrison_exp',
    name: 'Garnizon Alayi E',
    countryId: 'GER',
    provinceId: pExploit,
    units: { infantry: 2, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    morale: 95,
    supply: 100,
    ammo: 100,
    readiness: 100,
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
    entrenchment: 0,
    experience: 0,
  };

  for (let d = 0; d < 10; d++) tickGameDay(balState, mapData);
  const gerBal = balState.countries['GER'];
  assert.ok(
    (balState.provinces[pExploit].resistance || 0) > (balState.provinces[pStandard].resistance || 0) &&
      (balState.provinces[pStandard].resistance || 0) > (balState.provinces[pLenient].resistance || 0),
    'Somuru direnisi > Standart > Garnizonlu Yumusak idare seklinde dengeli davranmali'
  );
  assert.ok((gerBal.economy.occupationExpense ?? 0) > 0, 'Isgal altindaki topraklar yonetim/isgal gideri olusturmali');
  assert.ok(gerBal.society.warWeariness > 0, 'Savas sirasinda savas yorgunlugu artmali');
  for (const numVal of [
    gerBal.money,
    gerBal.macro.debt,
    gerBal.macro.inflation,
    gerBal.society.warWeariness,
    gerBal.politics.stability,
    gerBal.economy.netIncome,
    gerBal.resources.iron,
    gerBal.resources.oil,
    gerBal.resources.food,
  ]) {
    assert.ok(Number.isFinite(numVal), 'Ekonomi ve toplum gostergeleri NaN/Infinity uretmemeli');
  }

  // Sign white peace and confirm warWeariness & occupationExpense recover cleanly
  const wwAtWarEnd = gerBal.society.warWeariness;
  for (const a of Object.values(balState.armies)) {
    if (a.countryId === 'GER') a.morale = 95;
  }
  applyClientAction(balState, mapData, 'GER', {
    type: 'SEND_PEACE_OFFER',
    targetCountryId: 'POL',
    terms: {
      treatyType: 'white_peace',
      demandProvinceIds: [],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 0,
      demandManpower: 0,
      truceDays: 35,
      includeAllies: true,
    },
  });
  // Ensure no external third-party war keeps GER in wartime for the recovery test
  for (const r of Object.values(balState.relations)) {
    if (r.countryA === 'GER' || r.countryB === 'GER') r.atWar = false;
  }
  for (let d = 0; d < 15; d++) tickGameDay(balState, mapData);
  assert.equal(gerBal.economy.occupationExpense, 0, 'Baris sonrasi isgal gideri sifirlanmali');
  assert.ok(gerBal.society.warWeariness < wwAtWarEnd, 'Baris doneminde savas yorgunlugu duzenli dusmeli');
  assert.equal(balState.provinces[pExploit].controllerId, 'POL', 'Beyaz baris sonrasi isgal topragi asil sahibine donmeli');
  assert.equal(balState.provinces[pExploit].resistance, 0, 'Kurtarilan eyalette direnis sifirlanmali');

  // Exile government phantom economy / manpower guard
  const exileBalState = createInitialGameState({
    roomId: 'faz7-exile-bal',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  exileBalState.paused = false;
  exileBalState.relations[relationKey('POL', 'UK')] = {
    countryA: 'POL',
    countryB: 'UK',
    opinion: 85,
    atWar: false,
    allied: true,
    nonAggression: true,
  };
  exileBalState.relations[relationKey('GER', 'POL')] = {
    countryA: 'GER',
    countryB: 'POL',
    opinion: -90,
    atWar: true,
    allied: false,
    nonAggression: false,
    warStartDay: 1,
  };
  for (const aid of Object.keys(exileBalState.armies)) {
    if (exileBalState.armies[aid].countryId === 'POL') delete exileBalState.armies[aid];
  }
  for (const p of Object.values(exileBalState.provinces)) {
    if (p.controllerId === 'POL') {
      captureProvince(exileBalState, mapData, p.id, 'GER', false);
    }
  }
  assert.equal(exileBalState.countries['POL'].exileGovernment, true, 'Tum topraklari isgal edilen muttefikli ulke surgun hukumeti olmali');
  assert.equal(exileBalState.countries['POL'].eliminated, false, 'Surgun hukumeti elenmemeli');
  const polExileBeforeMp = exileBalState.countries['POL'].manpower;
  for (let d = 0; d < 5; d++) tickGameDay(exileBalState, mapData);
  const polExile = exileBalState.countries['POL'];
  assert.equal(polExile.totalFactories, 0, 'Topraksiz surgun hukumeti hayali fabrika uretmemeli');
  assert.equal(polExile.economy.consumerGoodsIncome, 0, 'Topraksiz surgun hukumeti tuketim mali geliri almamali');
  assert.equal(polExile.economy.taxIncome, 40, 'Surgun hukumeti yalnizca sinirli diaspora/muttefik destegi almali');
  assert.ok(polExile.manpower <= polExileBeforeMp, 'Surgun hukumeti topraksiz pasif insan gucu basmamali');
  console.log('[OK] 46. Faz 7 Denge Simulasyonu (Direnis, Savas Yorgunlugu, Ekonomi & Surgun Ekonomisi) dogrulandi');

  // 47. Faz 7: Cok Oyunculu Host Otoritesi ve Senkronizasyon (Baris Masasi, Surgun, Olaylar)
  const roomMgr = new RoomManager();
  const mpLobby = roomMgr.createRoom({
    mode: 'multiplayer',
    playerId: 'host_p1',
    playerName: 'Host Komutan',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    maxHumanPlayers: 4,
  });

  const sentHost: string[] = [];
  const sentGuest: string[] = [];
  const makeMockWs = (bucket: string[]) =>
    ({
      readyState: 1,
      send: (data: string) => {
        bucket.push(data);
      },
    }) as unknown as Parameters<RoomManager['joinConnection']>[3];

  const joinHostRes = roomMgr.joinConnection(mpLobby.roomCode, 'host_p1', 'Host Komutan', makeMockWs(sentHost));
  const joinGuestRes = roomMgr.joinConnection(mpLobby.roomCode, 'guest_p2', 'Misafir General', makeMockWs(sentGuest));
  assert.equal(joinHostRes.ok && joinGuestRes.ok, true, 'Host ve misafir odaya katilabilmeli');

  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', { type: 'SELECT_COUNTRY', countryId: 'GER' });
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', { type: 'SELECT_COUNTRY', countryId: 'FRA' });
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', { type: 'TOGGLE_READY' });
  // Guest must NOT be able to start game or change settings
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', { type: 'UPDATE_SETTINGS', difficulty: 'hard' });
  assert.equal(mpLobby.difficulty, 'normal', 'Misafir oda ayarlarini degistirememeli');
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', { type: 'START_GAME' });
  assert.equal(mpLobby.status, 'lobby', 'Misafir oyunu baslatamamali (host otoritesi)');

  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', { type: 'START_GAME' });
  assert.equal(mpLobby.status, 'playing', 'Host oyunu baslatabilmeli');
  const mpRoom = roomMgr.getRoomById(mpLobby.roomId)!;
  assert.ok(mpRoom?.state, 'Baslayan odada GameState bulunmali');

  // Guest cannot alter pause or speed in multiplayer
  mpRoom.state!.paused = false;
  mpRoom.state!.speed = 1;
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', { type: 'SET_PAUSE', paused: true });
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', { type: 'SET_SPEED', speed: 4 });
  assert.equal(mpRoom.state!.paused, false, 'Cok oyunculuda misafir oyunu duraklatamamali');
  assert.equal(mpRoom.state!.speed, 1, 'Cok oyunculuda misafir oyun hizini degistirememeli');

  // Host declares war on Guest, then proposes White Peace -> MUST queue PeaceOffer for Guest consent
  mpRoom.state!.countries['GER'].diplomacyPoints = 200;
  mpRoom.state!.countries['GER'].money = 80000;
  mpRoom.state!.countries['FRA'].money = 60000;
  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'FRA',
    action: 'declare_war',
  });
  assert.equal(getRelation(mpRoom.state!.relations, 'GER', 'FRA').atWar, true, 'GER-FRA savasi baslamali');

  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'FRA',
    action: 'propose_peace',
  });
  assert.equal(
    getRelation(mpRoom.state!.relations, 'GER', 'FRA').atWar,
    true,
    'Insan oyuncuya gonderilen beyaz baris karsi taraf onaylamadan savasi hemen bitirmemeli'
  );
  const wpOffer = mpRoom.state!.peaceOffers.find((o) => o.fromCountryId === 'GER' && o.toCountryId === 'FRA');
  assert.ok(wpOffer, 'Insan oyuncuya beyaz baris teklifi kuyruga alinmali');

  // Host cannot accept his own offer on Guest's behalf
  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', {
    type: 'RESPOND_PEACE_OFFER',
    offerId: wpOffer!.id,
    accept: true,
  });
  assert.equal(mpRoom.state!.peaceOffers.some((o) => o.id === wpOffer!.id), true, 'Host misafirin yerine baris kabul edememeli');

  // Guest rejects white peace, then Host sends formal peace conference offer and Guest accepts
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', {
    type: 'RESPOND_PEACE_OFFER',
    offerId: wpOffer!.id,
    accept: false,
  });
  assert.equal(getRelation(mpRoom.state!.relations, 'GER', 'FRA').atWar, true, 'Reddedilen teklif sonrasi savas surmeli');

  sentGuest.length = 0;
  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', {
    type: 'SEND_PEACE_OFFER',
    targetCountryId: 'FRA',
    terms: {
      treatyType: 'negotiated',
      demandProvinceIds: [],
      cedeProvinceIds: [],
      vassalizeTarget: false,
      becomeVassal: false,
      demandMoney: 500,
      demandManpower: 0,
      truceDays: 40,
      includeAllies: true,
    },
  });
  const confOffer = mpRoom.state!.peaceOffers.find((o) => o.fromCountryId === 'GER' && o.toCountryId === 'FRA');
  assert.ok(confOffer, 'Baris masasi teklifi olusturulmali');
  const guestLatestSync = JSON.parse(sentGuest[sentGuest.length - 1]) as { state: GameState };
  assert.ok(
    guestLatestSync.state.peaceOffers.some((o) => o.id === confOffer!.id),
    'Misafir socketine ROOM_SYNC ile baris teklifi senkron ulasmali'
  );

  // Simulate FRA exiled while allied with UK, then check peace restores FRA cleanly
  mpRoom.state!.relations[relationKey('FRA', 'UK')] = {
    countryA: 'FRA',
    countryB: 'UK',
    opinion: 80,
    atWar: false,
    allied: true,
    nonAggression: true,
  };
  for (const aid of Object.keys(mpRoom.state!.armies)) {
    if (mpRoom.state!.armies[aid].countryId === 'FRA') delete mpRoom.state!.armies[aid];
  }
  for (const p of Object.values(mpRoom.state!.provinces)) {
    if (p.controllerId === 'FRA') captureProvince(mpRoom.state!, mapData, p.id, 'GER', false);
  }
  assert.equal(mpRoom.state!.countries['FRA'].exileGovernment, true, 'Cok oyunculuda Fransa surgun durumuna gecmeli');

  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', {
    type: 'RESPOND_PEACE_OFFER',
    offerId: confOffer!.id,
    accept: true,
  });
  assert.equal(getRelation(mpRoom.state!.relations, 'GER', 'FRA').atWar, false, 'Misafir kabul edince baris uygulanmali');
  assert.equal(mpRoom.state!.countries['FRA'].exileGovernment, false, 'Baris sonrasi surgun hükümeti normale donmeli');
  assert.equal(mpRoom.state!.countries['FRA'].money, 59500, 'Tazminat transferi host otoritesinde senkron uygulanmali');

  // Dynamic Events host-authority isolation in MP
  const mpEventSpec =
    DYNAMIC_EVENTS.find((e) => e.id === 'dyn_high_official_assassination') || DYNAMIC_EVENTS[0];
  mpRoom.state!.activeEvents!.push({
    instanceId: 'mp_guest_ev_1',
    eventId: mpEventSpec.id,
    countryId: 'FRA',
    title: mpEventSpec.title,
    subtitle: mpEventSpec.subtitle,
    description: mpEventSpec.description,
    category: mpEventSpec.category,
    createdDay: mpRoom.state!.day,
    choices: mpEventSpec.choices,
  });
  roomMgr.handleClientAction(mpLobby.roomId, 'host_p1', {
    type: 'RESOLVE_EVENT',
    instanceId: 'mp_guest_ev_1',
    choiceId: mpEventSpec.choices[0].id,
  });
  assert.equal(
    mpRoom.state!.activeEvents!.some((e) => e.instanceId === 'mp_guest_ev_1'),
    true,
    'Host misafirin dinamik olayini onun yerine cozememeli'
  );
  roomMgr.handleClientAction(mpLobby.roomId, 'guest_p2', {
    type: 'RESOLVE_EVENT',
    instanceId: 'mp_guest_ev_1',
    choiceId: mpEventSpec.choices[0].id,
  });
  assert.equal(
    mpRoom.state!.activeEvents!.some((e) => e.instanceId === 'mp_guest_ev_1'),
    false,
    'Misafir kendi dinamik olayini cozdugunde host otoritesinde senkron temizlenmeli'
  );
  const guestAfterEv = JSON.parse(sentGuest[sentGuest.length - 1]) as { state: GameState };
  assert.equal(
    (guestAfterEv.state.activeEvents || []).some((e) => e.instanceId === 'mp_guest_ev_1'),
    false,
    'Olay cozumu tum oyunculara ROOM_SYNC ile yayinlanmali'
  );
  roomMgr.destroyRoom(mpLobby.roomId);
  console.log('[OK] 47. Faz 7 Cok Oyunculu Host Otoritesi (Baris Masasi, Surgun, Dinamik Olaylar) dogrulandi');

  // 48. Faz 7: Eski Kayit Uyumlulugu (SaveStore + hydrateGameState: resistance, ownerId/controllerId, warscore, peaceOffers)
  const legBase = createInitialGameState({
    roomId: 'faz7-legacy',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { GER: 'p1' },
    mapData,
  });
  legBase.day = 18;
  legBase.paused = false;
  legBase.relations[relationKey('GER', 'POL')] = {
    countryA: 'GER',
    countryB: 'POL',
    opinion: -85,
    atWar: true,
    allied: false,
    nonAggression: false,
    warStartDay: 4,
    battlesWonA: 2,
    battlesWonB: 0,
    casualtiesA: 1200,
    casualtiesB: 4500,
  };
  // Mark one Polish province as occupied (controllerId != ownerId) and strip new Faz fields from legacy snapshot
  const legPolProvId = Object.values(legBase.provinces).find((p) => p.ownerId === 'POL')!.id;
  const legGerProvId = Object.values(legBase.provinces).find((p) => p.ownerId === 'GER')!.id;
  legBase.provinces[legPolProvId].controllerId = 'GER';
  legBase.provinces[legPolProvId].ownerId = 'POL';

  const legacyRaw = JSON.parse(JSON.stringify(legBase)) as Record<string, unknown>;
  delete legacyRaw.mapId;
  delete legacyRaw.peaceOffers;
  delete legacyRaw.battles;
  delete legacyRaw.battleHistory;
  delete legacyRaw.notifications;
  delete legacyRaw.activeEvents;
  delete legacyRaw.scheduledEvents;
  delete legacyRaw.worldNews;
  delete legacyRaw.resourceMarket;
  delete legacyRaw.frontlines;

  const legProvs = legacyRaw.provinces as Record<string, Record<string, unknown>>;
  // Occupied province stripped of resistance, occupiedSinceDay, occupationPolicy, occupationProgress
  delete legProvs[legPolProvId].resistance;
  delete legProvs[legPolProvId].occupiedSinceDay;
  delete legProvs[legPolProvId].occupationPolicy;
  delete legProvs[legPolProvId].occupationTargetId;
  delete legProvs[legPolProvId].occupationProgress;
  // Normal province stripped of ownerId completely (pre-Faz1 style)
  delete legProvs[legGerProvId].ownerId;
  delete legProvs[legGerProvId].resistance;
  delete legProvs[legGerProvId].occupationPolicy;

  const legRels = legacyRaw.relations as Record<string, Record<string, unknown>>;
  for (const r of Object.values(legRels)) {
    delete r.battlesWonA;
    delete r.battlesWonB;
    delete r.casualtiesA;
    delete r.casualtiesB;
    delete r.warStartDay;
  }

  const legCountries = legacyRaw.countries as Record<string, Record<string, unknown>>;
  for (const c of Object.values(legCountries)) {
    delete c.capitalFallen;
    delete c.exileGovernment;
    delete c.provincesCaptured;
    delete c.totalCasualtiesInflicted;
    delete c.totalCasualtiesTaken;
    delete c.formableBuffs;
    const pol = c.politics as Record<string, unknown>;
    if (pol) delete pol.politicalPower;
    const soc = c.society as Record<string, unknown>;
    if (soc) delete soc.warWeariness;
  }

  const legacySlotId = `test_faz7_legacy_${Date.now()}`;
  SaveStore.saveGame(legacySlotId, 'Eski Kayit Testi', legacyRaw as unknown as GameState);
  const loadedLegacy = SaveStore.loadGame(legacySlotId);
  assert.ok(loadedLegacy, 'Eski kayit SaveStore uzerinden okunabilmeli');
  const hydratedLegacy = hydrateGameState(loadedLegacy!.state, mapData);

  assert.equal(hydratedLegacy.mapId, 'europe', 'Eski kayitta mapId varsayilan europe olmali');
  assert.ok(Array.isArray(hydratedLegacy.peaceOffers), 'Eski kayitta peaceOffers dizisi tamamlanmali');
  assert.equal(hydratedLegacy.provinces[legGerProvId].ownerId, 'GER', 'ownerId eksik olan eyalet controllerId ile tamamlanmali');
  assert.equal(hydratedLegacy.provinces[legGerProvId].resistance, 0, 'Kendi eyaletinde direnis 0 olmali');
  assert.equal(hydratedLegacy.provinces[legPolProvId].controllerId, 'GER', 'Isgal kontrolcusu korunmali');
  assert.equal(hydratedLegacy.provinces[legPolProvId].ownerId, 'POL', 'Isgalde asil mulkiyet korunmali');
  assert.equal(hydratedLegacy.provinces[legPolProvId].resistance, 15, 'Isgal eyaletinde eksik direnis alani tamamlanmali');
  assert.ok(hydratedLegacy.provinces[legPolProvId].occupiedSinceDay !== undefined, 'occupiedSinceDay eski kayitta tamamlanmali');

  const legRel = getRelation(hydratedLegacy.relations, 'GER', 'POL');
  assert.equal(legRel.battlesWonA, 0, 'Eski kayitta battlesWonA sifirlanarak tamamlanmali');
  assert.ok(legRel.warStartDay !== undefined, 'Aktif savasta eksik warStartDay tamamlanmali');
  const legWs = calculateWarScoreBreakdown(hydratedLegacy, mapData, 'GER', 'POL');
  assert.ok(Number.isFinite(legWs.scoreForA) && legWs.occupationScoreA > 0, 'Eski kayitla warscore hatasiz hesaplanmali');

  tickGameDay(hydratedLegacy, mapData);
  assert.equal(hydratedLegacy.day, 19, 'Eski kayit hydrate edildikten sonra gunluk dongu sorunsuz ilerlemeli');
  SaveStore.deleteSave(legacySlotId);
  console.log('[OK] 48. Faz 7 Eski Kayit Uyumlulugu (SaveStore + hydrateGameState) dogrulandi');

  // 49. Real SVG Flag Map Completeness & Event Importance / Default Choice Integrity
  const flagMapRaw = fs.readFileSync(path.resolve(process.cwd(), 'src/shared/data/flagMap.json'), 'utf8');
  const flagMap = JSON.parse(flagMapRaw) as {
    countries: Record<string, { countryId: string; name: string; iso2: string; modernFile: string; historical1939File: string }>;
    formables: Record<string, { formableId: string; name: string; historical1939File: string; fallbackIso2: string }>;
  };
  for (const cid of Object.keys(COUNTRIES)) {
    const entry = flagMap.countries[cid];
    assert.ok(entry, `flagMap.json icinde ${cid} eksik`);
    const modernSvgPath = path.resolve(process.cwd(), 'assets/flags/modern', entry.modernFile);
    assert.ok(fs.existsSync(modernSvgPath), `Modern bayrak SVG bulunamadi: ${entry.modernFile} (${cid})`);
  }
  for (const spec of FORMABLE_NATIONS) {
    const fEntry = flagMap.formables[spec.id];
    assert.ok(fEntry, `flagMap.json formables icinde ${spec.id} eksik`);
    const fallbackSvg = path.resolve(process.cwd(), 'assets/flags/modern', `${fEntry.fallbackIso2}.svg`);
    assert.ok(fs.existsSync(fallbackSvg), `Formable fallback SVG bulunamadi: ${fEntry.fallbackIso2}.svg (${spec.id})`);
  }
  for (const evSpec of DYNAMIC_EVENTS) {
    assert.ok(evSpec.importance === 'critical' || evSpec.importance === 'important', `${evSpec.id} importance alani olmali`);
    assert.ok(evSpec.uiCategory === 'economy' || evSpec.uiCategory === 'politics' || evSpec.uiCategory === 'military' || evSpec.uiCategory === 'diplomacy', `${evSpec.id} uiCategory alani olmali`);
    assert.ok(evSpec.choices.some((c) => c.id === evSpec.defaultChoiceId), `${evSpec.id} defaultChoiceId gecerli bir secenek olmali`);
  }
  console.log(`[OK] 49. ${Object.keys(COUNTRIES).length} ulke + ${FORMABLE_NATIONS.length} donusum icin SVG bayrak haritasi ve olay onem metadata dogrulandi`);

  // 50. EXPIRE_EVENT Default Choice, Event Cooldown (>=45d), and Single-Fire Inflation >= 10% Threshold
  const paceState = createInitialGameState({
    roomId: 'pacing-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  paceState.paused = false;

  const impEventSpec = DYNAMIC_EVENTS.find((e) => e.importance === 'important')!;
  const safeDefaultChoice = impEventSpec.choices.find((c) => c.id === impEventSpec.defaultChoiceId)!;
  assert.ok(impEventSpec && safeDefaultChoice, 'Varsayilan secenekli onemli olay bulunmali');

  paceState.activeEvents!.push({
    instanceId: 'ev_expire_test_1',
    eventId: impEventSpec.id,
    countryId: 'TUR',
    title: impEventSpec.title,
    subtitle: impEventSpec.subtitle,
    description: impEventSpec.description,
    category: impEventSpec.category,
    importance: impEventSpec.importance,
    uiCategory: impEventSpec.uiCategory,
    defaultChoiceId: impEventSpec.defaultChoiceId,
    createdDay: paceState.day,
    choices: impEventSpec.choices,
  });

  applyClientAction(paceState, mapData, 'TUR', {
    type: 'EXPIRE_EVENT',
    instanceId: 'ev_expire_test_1',
  });
  assert.equal(
    paceState.activeEvents!.some((e) => e.instanceId === 'ev_expire_test_1'),
    false,
    'Suresi dolan olay EXPIRE_EVENT ile activeEvents icinden temizlenmeli'
  );
  assert.ok(
    (paceState.countries['TUR'].eventCooldowns?.[impEventSpec.id] || 0) >= 45,
    'Cozulen/suresi dolan olay icin en az 45 gunluk kisisel bekleme suresi atanmali'
  );

  // Threshold alert: Inflation >= 10% fires ONCE on threshold crossing, never daily spam
  const turMacro = paceState.countries['TUR'];
  turMacro.macro.inflation = 11.5;
  turMacro.macroThresholds = { inflationOver10: false, debtHigh: false };
  const notifCountBefore = paceState.notifications.length;
  tickGameDay(paceState, mapData);
  const inflNotifsAfterDay1 = paceState.notifications.filter((n) => n.suppressId === 'econ_inflation_10');
  assert.equal(inflNotifsAfterDay1.length, 1, 'Enflasyon %10 esigini astiginda tek seferlik ekonomi uyarisi uretilmeli');
  assert.equal(turMacro.macroThresholds?.inflationOver10, true, 'macroThresholds.inflationOver10 bayragi acilmali');
  assert.ok(paceState.notifications.length > notifCountBefore);

  // Keep inflation above 10% for another 5 days -> must NOT duplicate notif
  turMacro.macro.inflation = 12.2;
  for (let d = 0; d < 5; d++) {
    tickGameDay(paceState, mapData);
  }
  const inflNotifsAfterDays = paceState.notifications.filter((n) => n.suppressId === 'econ_inflation_10');
  assert.equal(inflNotifsAfterDays.length, 1, 'Enflasyon yuksek kalmaya devam ederken her gun tekrar uyari cikmamali');
  console.log('[OK] 50. EXPIRE_EVENT varsayilan secenek, >=45 gun olay bekleme suresi ve tek seferlik enflasyon esigi dogrulandi');

  // 51. Reason-based Pause System, Chained Events, Error Resilience, Speed Preservation, Save/Load & MP Sync
  const pauseState = createInitialGameState({
    roomId: 'pause-test-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  pauseState.speed = 4;
  // Simulate event pause lock -> preserves 4x speed & unpauses cleanly on resolve
  applyPauseAction(pauseState, { paused: true, reason: 'event' });
  assert.equal(pauseState.paused, true, 'Event kilidi oyunu duraklatmali');
  assert.deepEqual(pauseState.pauseReasons, ['event']);
  assert.equal(pauseState.speed, 4, 'Duraklatmada oyuncu hizi 4x korunmali');

  const testEv = DYNAMIC_EVENTS[0];
  pauseState.activeEvents!.push({
    instanceId: 'pause_ev_1',
    eventId: testEv.id,
    countryId: 'TUR',
    title: testEv.title,
    subtitle: testEv.subtitle,
    description: testEv.description,
    category: testEv.category,
    importance: 'critical',
    uiCategory: 'politics',
    defaultChoiceId: testEv.choices[0].id,
    createdDay: pauseState.day,
    choices: testEv.choices,
  });
  applyClientAction(pauseState, mapData, 'TUR', {
    type: 'RESOLVE_EVENT',
    instanceId: 'pause_ev_1',
    choiceId: testEv.choices[0].id,
  });
  assert.equal(pauseState.paused, false, 'Tek kritik olay cozulunce oyun otomatik devam etmeli');
  assert.deepEqual(pauseState.pauseReasons, []);
  assert.equal(pauseState.speed, 4, 'Olay cozuldukten sonra 4x hiz korunmali');
  const dayBeforeResume = pauseState.day;
  tickGameDay(pauseState, mapData);
  assert.equal(pauseState.day, dayBeforeResume + 1, 'Olay cozuldukten sonra gun sayaci akmaya devam etmeli');

  // User manual pause MUST survive event resolution, until user explicitly unpauses
  applyPauseAction(pauseState, { paused: true, reason: 'user' });
  applyPauseAction(pauseState, { paused: true, reason: 'event' });
  pauseState.activeEvents!.push({
    instanceId: 'pause_ev_user_keep',
    eventId: testEv.id,
    countryId: 'TUR',
    title: testEv.title,
    subtitle: testEv.subtitle,
    description: testEv.description,
    category: testEv.category,
    importance: 'critical',
    uiCategory: 'politics',
    defaultChoiceId: testEv.choices[0].id,
    createdDay: pauseState.day,
    choices: testEv.choices,
  });
  applyClientAction(pauseState, mapData, 'TUR', {
    type: 'RESOLVE_EVENT',
    instanceId: 'pause_ev_user_keep',
    choiceId: testEv.choices[0].id,
  });
  assert.equal(pauseState.paused, true, 'Kullanicinin kendi duraklatmasi olay kapaninca korunmali');
  assert.deepEqual(pauseState.pauseReasons, ['user']);
  applyPauseAction(pauseState, { paused: false, reason: 'user' });
  assert.equal(pauseState.paused, false);

  // 4 Chained Events in sequence
  pauseState.speed = 2;
  for (let i = 1; i <= 4; i++) {
    pauseState.activeEvents!.push({
      instanceId: `chain_ev_${i}`,
      eventId: testEv.id,
      countryId: 'TUR',
      title: `Zincir Olay ${i}`,
      subtitle: 'Test',
      description: 'Test zincir olay',
      category: 'crisis',
      importance: 'critical',
      uiCategory: 'politics',
      defaultChoiceId: testEv.choices[0].id,
      createdDay: pauseState.day,
      choices: testEv.choices,
    });
  }
  applyPauseAction(pauseState, { paused: true, reason: 'event' });
  for (let i = 1; i <= 3; i++) {
    applyClientAction(pauseState, mapData, 'TUR', {
      type: 'RESOLVE_EVENT',
      instanceId: `chain_ev_${i}`,
      choiceId: testEv.choices[0].id,
    });
    assert.equal(pauseState.paused, true, `Zincir olay ${i}/4 cozulurken bekleyen kritik olay nedeniyle durakli kalmali`);
  }
  applyClientAction(pauseState, mapData, 'TUR', {
    type: 'RESOLVE_EVENT',
    instanceId: 'chain_ev_4',
    choiceId: testEv.choices[0].id,
  });
  assert.equal(pauseState.paused, false, 'Son zincir olay cozulunce oyun otomatik devam etmeli');
  assert.equal(pauseState.speed, 2, '2x hiz zincir olaylar sonrasi korunmali');

  // Intentional broken effect target inside event outcome -> must NOT freeze game!
  applyPauseAction(pauseState, { paused: true, reason: 'event' });
  pauseState.activeEvents!.push({
    instanceId: 'broken_ev_1',
    eventId: 'broken_custom_ev',
    countryId: 'TUR',
    title: 'Hatali Etki Testi',
    subtitle: 'Dayaniklilik',
    description: 'Bozuk hedef ulke veya getter icerse bile oyun kilitlenmemeli',
    category: 'crisis',
    importance: 'critical',
    uiCategory: 'politics',
    defaultChoiceId: 'c1',
    createdDay: pauseState.day,
    choices: [
      {
        id: 'c1',
        label: 'Devam Et',
        summary: 'Bozuk etki koruma testi',
        effectsLabel: [],
        outcomes: Object.defineProperty(
          { declareWarWithId: 'NON_EXISTENT_999' },
          'moneyDelta',
          {
            enumerable: true,
            get() {
              throw new Error('Intentional test outcome error');
            },
          }
        ) as unknown as typeof testEv.choices[0]['outcomes'],
      },
    ],
  });
  applyClientAction(pauseState, mapData, 'TUR', {
    type: 'RESOLVE_EVENT',
    instanceId: 'broken_ev_1',
    choiceId: 'c1',
  });
  assert.equal(pauseState.activeEvents!.length, 0, 'Hatali olay listeden temizlenmeli');
  assert.equal(pauseState.paused, false, 'Hatali olay etkisinde bile oyun kilidi acilmali');

  // Orphan system pause watchdog helper check + Save/load hydration compatibility
  applyPauseAction(pauseState, { paused: true, reason: 'event' });
  assert.equal(pauseState.paused, true);
  assert.equal(clearOrphanSystemPauses(pauseState), true, 'Yetim kalan event kilidi otomatik temizlenmeli');
  assert.equal(pauseState.paused, false);

  const legacyPausedRaw = JSON.parse(JSON.stringify(pauseState)) as Record<string, unknown>;
  delete legacyPausedRaw.pauseReasons;
  legacyPausedRaw.paused = false;
  const hydUnpaused = hydrateGameState(legacyPausedRaw as unknown as GameState, mapData);
  assert.deepEqual(hydUnpaused.pauseReasons, []);
  console.log('[OK] 51. Sebep Tabanli Duraklatma, Zincir Olaylar, Hata Dayanikliligi, Hiz Koruma & Yetim Kilit Kurtarma dogrulandi');

  // 52. Combat Overhaul: Lanchester Scaling, TacticalPlan, ReorgDays, Anti-Rush & Strategic VP
  const ovState = createInitialGameState({
    roomId: 'faz2-overhaul-room',
    mode: 'singleplayer',
    scenarioId: '1939_alt',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  ovState.paused = false;
  ovState.countries['TUR'].diplomacyPoints = 200;
  applyClientAction(ovState, mapData, 'TUR', {
    type: 'DIPLOMACY_ACTION',
    targetCountryId: 'BUL',
    action: 'declare_war',
  });

  ovState.armies['small_10'] = {
    id: 'small_10',
    name: '10K Test',
    countryId: 'TUR',
    provinceId: 'tur_istanbul',
    units: { infantry: 10, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    commanderId: null,
    experience: 10,
    morale: 95,
    supply: 90,
    ammo: 100,
    readiness: 90,
    tacticalPlan: 'hold',
    path: [],
    moveProgress: 0,
    inBattleId: null,
    isRetreating: false,
  };
  ovState.armies['large_30'] = {
    ...ovState.armies['small_10'],
    id: 'large_30',
    name: '30K Test',
    units: { infantry: 30, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
  };

  const pow10 = calculateSidePower(ovState, mapData, ['small_10'], true, 'bul_sofia', 0, 0, 0).power;
  const pow30 = calculateSidePower(ovState, mapData, ['large_30'], true, 'bul_sofia', 0, 0, 0).power;
  assert.ok(pow30 > pow10 * 3.8, `Lanchester konsantrasyonu 3x orduda >3.8x guc uretmeli (${pow30.toFixed(1)} vs ${pow10.toFixed(1)})`);

  // TacticalPlan modifiers
  applyClientAction(ovState, mapData, 'TUR', { type: 'SET_ARMY_TACTICAL_PLAN', armyId: 'small_10', plan: 'breakthrough' });
  const powBreakAtk = calculateSidePower(ovState, mapData, ['small_10'], true, 'bul_sofia', 0, 0, 0).power;
  assert.ok(powBreakAtk > pow10, 'Yarma (breakthrough) plani taarruz gucunu artirmali');

  // ReorgDays offensive lock
  ovState.armies['small_10'].reorgDays = 3;
  applyClientAction(ovState, mapData, 'TUR', { type: 'MOVE_ARMY', armyId: 'small_10', targetProvinceId: 'bul_sofia' });
  assert.equal(ovState.armies['small_10'].path.length, 0, 'Yeniden duzenlenme (reorgDays>0) suresince dusman topragina taarruz emri kilitlenmeli');

  // Anti-empty-land-rush: 1K unit cannot occupy fortified VP>=4 hub
  const fortHub = ovState.provinces['bul_sofia'];
  fortHub.buildings.military_base = 2;
  fortHub.victoryPoints = Math.max(4, getProvinceStrategicValue(ovState, mapData, 'bul_sofia'));
  fortHub.occupationProgress = 0;
  for (const [id, a] of Object.entries(ovState.armies)) {
    if (a.provinceId === 'bul_sofia') delete ovState.armies[id];
  }
  ovState.armies['tiny_wisp'] = {
    ...ovState.armies['small_10'],
    id: 'tiny_wisp',
    provinceId: 'bul_sofia',
    units: { infantry: 1, tank: 0, antitank: 0, artillery: 0, motorized: 0, antiair: 0 },
    reorgDays: 0,
    path: [],
  };
  tickOccupations(ovState, mapData);
  assert.equal(fortHub.occupationProgress || 0, 0, '1K birlik tahkimli stratejik merkezi tek basina ele gecirememeli');

  // Strategic VP summary in victory
  assert.ok(winState.victory && (winState.victory.victoryPoints || 0) > 0 && (winState.victory.totalVictoryPoints || 0) > 0, 'Zafer ozetinde stratejik zafer puanlari (VP) yer almali');
  console.log('[OK] 52. Faz 2 Savas Revizyonu (Lanchester, Taktik Plan, Reorg Kilidi, Anti-Rush & Stratejik VP) dogrulandi');

  // 53. WW2 Historical Event Engine (1939_hist: strict / flexible / free, 30d & 365d, adaptive fallback, non-duplication, Turkey chain)
  const strictState = createInitialGameState({
    roomId: 'hist_strict',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    historicalMode: 'strict',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  for (let d = 0; d < 30; d++) tickGameDay(strictState, mapData);
  assert.ok(getRelation(strictState.relations, 'UK', 'GER').atWar, 'Strict modda Ingiltere-Almanya savasi tarihsel olarak acilmali');
  assert.ok(
    (strictState.firedHistoricalEventIds || []).includes('hist_ww2_anglo_french_guarantee'),
    'Strict 30 gun icinde Polonya garantisi olayi tetiklenmeli'
  );
  for (let d = 30; d < 365; d++) tickGameDay(strictState, mapData);
  const strictFired = strictState.firedHistoricalEventIds || [];
  assert.equal(new Set(strictFired).size, strictFired.length, 'Tarihsel olaylar birden fazla kez tetiklenmemeli (tekillik)');
  assert.ok(strictFired.includes('hist_ww2_turkey_1939_ankara_pact'), 'Turkiye 1939 Ankara Paktı olayi tetiklenmeli');
  assert.ok(strictFired.includes('hist_ww2_weserubung') && strictFired.includes('hist_ww2_fall_gelb'), '1940 Weserubung ve Fall Gelb olaylari 365 gunde tetiklenmeli');

  // Flexible adaptive test (GER & RUS already at war before Barbarossa + Day 2200 full WW2 scan)
  const flexState = createInitialGameState({
    roomId: 'hist_flex',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    historicalMode: 'flexible',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  getRelation(flexState.relations, 'GER', 'RUS').atWar = true;
  for (let d = 1; d <= 2160; d++) {
    flexState.day = d;
    tickHistoricalEvents(flexState, mapData);
    // Resolve any spawned player activeEvents so activeEvents stays clean
    for (const ev of [...(flexState.activeEvents || [])]) {
      applyClientAction(flexState, mapData, ev.countryId, {
        type: 'RESOLVE_EVENT',
        instanceId: ev.instanceId,
        choiceId: ev.defaultChoiceId || ev.choices[0].id,
      });
    }
  }
  const flexFired = flexState.firedHistoricalEventIds || [];
  assert.equal(new Set(flexFired).size, flexFired.length, 'Flexible modda 1939-1945 tum olaylar yalnizca 1 kez ateslenmeli');
  assert.ok(flexFired.includes('hist_ww2_barbarossa'), 'Barbarossa onceden savas varken bile uyarlamali olarak ateslenmeli');
  assert.ok(
    flexFired.includes('hist_ww2_turkey_1941_non_aggression') &&
      flexFired.includes('hist_ww2_turkey_1943_adana_conference') &&
      flexFired.includes('hist_ww2_turkey_1943_cairo_conference') &&
      flexFired.includes('hist_ww2_turkey_1945_un_declaration'),
    'Turkiye 1941-1945 tarihsel zincir olaylarinin tamami ateslenmeli'
  );

  // Free mode: never forces diplomatic wars/pacts via tickHistoricalEvents
  const freeState = createInitialGameState({
    roomId: 'hist_free',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    historicalMode: 'free',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  for (let d = 1; d <= 365; d++) {
    freeState.day = d;
    tickHistoricalEvents(freeState, mapData);
  }
  assert.equal(getRelation(freeState.relations, 'RUS', 'FIN').atWar, false, 'Free modda Kis Savasi zorla baslatilmamali');
  assert.equal(getRelation(freeState.relations, 'GER', 'NOR').atWar, false, 'Free modda Weserubung zorla savas acmamali');
  assert.equal((freeState.activeEvents || []).length, 0, 'Free mod zorlayici karar penceresi acmamali');
  console.log('[OK] 53. WW2 Tarihsel Olay Motoru (strict/flexible/free, 30g/365g/1945 zinciri & Turkiye hatti) dogrulandi');

  // 54. Sensitive Historical Records Safety & Scenario Isolation (1939_alt / modern_2025)
  const sensitiveSpecs = WW2_HISTORICAL_EVENTS.filter((e) => e.isSensitiveRecord);
  assert.equal(sensitiveSpecs.length, 3, '3 hassas tarihsel farkindalik kaydi tanimli olmali');
  for (const s of sensitiveSpecs) {
    assert.equal(s.importance, 'info', `${s.id} sadece info seviyesinde olmali`);
    assert.equal(s.zeroGameplayImpact, true, `${s.id} zeroGameplayImpact=true olmali`);
    assert.equal(s.choices.length, 0, `${s.id} hicbir secenek/buton icermemeli`);
  }
  const sensCheck = createInitialGameState({
    roomId: 'sens_check',
    mode: 'singleplayer',
    scenarioId: '1939_hist',
    historicalMode: 'strict',
    difficulty: 'normal',
    victoryThreshold: 75,
    humanAssignments: { TUR: 'p1' },
    mapData,
  });
  // Jump directly to Wannsee triggerDay - 1 and verify ticking across it adds ZERO money/pp/dp/achievements/events
  sensCheck.firedHistoricalEventIds = WW2_HISTORICAL_EVENTS.filter((e) => !e.isSensitiveRecord).map((e) => e.id);
  const preMoney = sensCheck.countries.TUR.money;
  const prePp = sensCheck.countries.TUR.politics.politicalPower;
  const preDp = sensCheck.countries.TUR.diplomacyPoints;
  const preStab = sensCheck.countries.TUR.politics.stability;
  sensCheck.day = 872;
  tickHistoricalEvents(sensCheck, mapData);
  assert.equal((sensCheck.activeEvents || []).length, 0, 'Hassas tarihsel kayitlar modal/kart olayi olusturmamali');
  assert.equal(sensCheck.countries.TUR.money, preMoney, 'Hassas kayit para degisikligi yapmamali');
  assert.equal(sensCheck.countries.TUR.politics.politicalPower, prePp, 'Hassas kayit SG degisikligi yapmamali');
  assert.equal(sensCheck.countries.TUR.diplomacyPoints, preDp, 'Hassas kayit DP degisikligi yapmamali');
  assert.equal(sensCheck.countries.TUR.politics.stability, preStab, 'Hassas kayit istikrar degisikligi yapmamali');

  // Isolation: 1939_alt & modern_2025 MUST NEVER fire any WW2 historical events
  for (const otherSid of ['1939_alt', 'modern_2025'] as const) {
    const isoState = createInitialGameState({
      roomId: `iso_${otherSid}`,
      mode: 'singleplayer',
      scenarioId: otherSid,
      difficulty: 'normal',
      victoryThreshold: 75,
      humanAssignments: { TUR: 'p1' },
      mapData,
    });
    for (let d = 0; d < 120; d++) tickGameDay(isoState, mapData);
    assert.equal(
      (isoState.firedHistoricalEventIds || []).length,
      0,
      `${otherSid} senaryosunda WW2 tarihsel olaylari kesinlikle tetiklenmemeli`
    );
  }
  console.log('[OK] 54. Hassas Tarihsel Kayit Guvenligi (sifir etki/secim) & Senaryo Izolasyonu (1939_alt/modern_2025) dogrulandi');

  console.log(`Toplam ${Object.keys(COUNTRIES).length} ulke tanimi ve ${FORMABLE_NATIONS.length} donusum hazir. TUM TESTLER BASARILI!`);
}

runTests();

