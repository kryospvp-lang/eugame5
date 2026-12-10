import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawMapData from './shared/data/mapData.json';
import rawWorldMapData from './shared/data/worldMapData.json';
import type {
  ActiveCountryEvent,
  BattleHistoryEntry,
  ClientAction,
  DifficultyLevel,
  GameNotification,
  GameSpeed,
  GameState,
  HistoricalMode,
  MapDataStatic,
  MapId,
  MapMode,
  NotificationCategory,
  RoomLobbyState,
  ScenarioId,
} from './shared/types.ts';
import { SCENARIOS } from './shared/data/scenarios.ts';
import {
  canEnterProvince,
  evaluateScenarioObjectives,
  findProvincePath,
  formatCompact,
  formatGameDate,
  getArmyTotal,
  getCountryDisplay,
  getProvinceDisplayName,
  getRelation,
} from './shared/utils/gameHelpers.ts';
import { PhaserMapCanvas } from './client/map/PhaserMapCanvas.tsx';
import type { StrategyMapScene } from './client/map/StrategyMapScene.ts';
import {
  createRoomApi,
  GameSocketClient,
  getLocalSave,
  getOrCreatePlayerId,
} from './client/network/GameClient.ts';
import {
  P2PGuestController,
  P2PHostController,
  type P2PClientTransport,
  type TransportCallbacks,
} from './client/network/P2PTransport.ts';
import { SoundEngine } from './client/audio/SoundEngine.ts';
import { TitleLobbyScreen } from './client/components/TitleLobbyScreen.tsx';
import { TopBar } from './client/components/TopBar.tsx';
import { SideMenus, type ActivePanelId } from './client/components/SideMenus.tsx';
import { ArmyPanel } from './client/components/panels/ArmyPanel.tsx';
import { ResearchPanel } from './client/components/panels/ResearchPanel.tsx';
import { GovernmentPanel } from './client/components/panels/GovernmentPanel.tsx';
import { EconomyPanel } from './client/components/panels/EconomyPanel.tsx';
import { DiplomacyPanel } from './client/components/panels/DiplomacyPanel.tsx';
import { ProductionPanel } from './client/components/panels/ProductionPanel.tsx';
import { AirForcePanel } from './client/components/panels/AirForcePanel.tsx';
import { NavyPanel } from './client/components/panels/NavyPanel.tsx';
import { IntelPanel } from './client/components/panels/IntelPanel.tsx';
import {
  BattlesPanel,
  LeaderboardPanel,
} from './client/components/panels/BattlesLeaderboardPanels.tsx';
import { ProvinceDrawer } from './client/components/ProvinceDrawer.tsx';
import { ArmyDetailModal } from './client/components/ArmyDetailModal.tsx';
import { BattleModal } from './client/components/BattleModal.tsx';
import { VictoryModal } from './client/components/VictoryModal.tsx';
import { TutorialOverlay } from './client/components/TutorialOverlay.tsx';
import { ArmyHotbar } from './client/components/ArmyHotbar.tsx';
import { PeaceTreatyModal } from './client/components/PeaceTreatyModal.tsx';
import { FrontlineBar } from './client/components/FrontlineBar.tsx';
import { BattleReportModal } from './client/components/BattleReportModal.tsx';
import { WorldNewsWidget } from './client/components/WorldNewsWidget.tsx';
import { EventModal } from './client/components/EventModal.tsx';
import { ObjectivesPanel } from './client/components/ObjectivesPanel.tsx';
import { SettingsModal } from './client/components/SettingsModal.tsx';
import { EventCenterModal, type ExpiredEventRecord } from './client/components/EventCenterModal.tsx';
import {
  ImportantEventCardStack,
  type ImportantCardEntry,
} from './client/components/ImportantEventCard.tsx';
import { ToastStack, type ToastItem } from './client/components/ToastStack.tsx';
import {
  EVENT_PACING_BY_FREQUENCY,
  getUserSettings,
  saveUserSettings,
  type UserSettings,
} from './client/config/animationConfig.ts';
import { initAvailable1939Flags } from './client/utils/flagResolver.ts';

const MAPS: Record<MapId, MapDataStatic> = {
  europe: { ...(rawMapData as unknown as MapDataStatic), mapId: 'europe' },
  world: { ...(rawWorldMapData as unknown as MapDataStatic), mapId: 'world' },
};

export default function App() {
  const playerId = useMemo(() => getOrCreatePlayerId(), []);
  const [playerName, setPlayerName] = useState<string>(
    () => localStorage.getItem('ec1939_player_name') || 'Başkomutan'
  );
  const [lobby, setLobby] = useState<RoomLobbyState | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [connected, setConnected] = useState(false);
  const [transportMode, setTransportMode] = useState<'ws' | 'p2p' | 'local'>('ws');
  const [isJoiningP2P, setIsJoiningP2P] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings>(() => getUserSettings());
  const [showSettings, setShowSettings] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [importantCards, setImportantCards] = useState<ImportantCardEntry[]>([]);
  const [deferredInboxEventIds, setDeferredInboxEventIds] = useState<string[]>([]);
  const [modalQueueIds, setModalQueueIds] = useState<string[]>([]);
  const [openModalEventId, setOpenModalEventId] = useState<string | null>(null);
  const [expiredEvents, setExpiredEvents] = useState<ExpiredEventRecord[]>([]);
  const [peaceButtonsLocked, setPeaceButtonsLocked] = useState(false);

  const [selectedMapId, setSelectedMapId] = useState<MapId>('europe');
  const [selectedLobbyCountryId, setSelectedLobbyCountryId] = useState<string>('TUR');
  const [lobbyScenarioId, setLobbyScenarioId] = useState<ScenarioId>('1939_alt');

  const [activePanel, setActivePanel] = useState<ActivePanelId>(null);
  const [mapMode, setMapMode] = useState<MapMode>('political');
  const [selectedProvinceId, setSelectedProvinceId] = useState<string | null>(null);
  const [hoveredProvinceId, setHoveredProvinceId] = useState<string | null>(null);
  const [selectedArmyId, setSelectedArmyId] = useState<string | null>(null);
  const [armedArmyId, setArmedArmyId] = useState<string | null>(null);
  const [targetingArmyId, setTargetingArmyId] = useState<string | null>(null);
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null);
  const [selectedReportEntry, setSelectedReportEntry] = useState<BattleHistoryEntry | null>(null);
  const [peaceTargetId, setPeaceTargetId] = useState<string | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [seenNotifCount, setSeenNotifCount] = useState(0);
  const [muted, setMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [screenFlash, setScreenFlash] = useState<'war' | 'peace' | 'conquest' | 'nuke' | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [persistedAchievements, setPersistedAchievements] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ec1939_achievements');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const sceneRef = useRef<StrategyMapScene | null>(null);
  const socketRef = useRef<GameSocketClient | null>(null);
  const p2pRef = useRef<P2PClientTransport | null>(null);
  const prevNotifIdRef = useRef<string | null>(null);
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const lastModalOpenedAtMsRef = useRef<number>(0);
  const lastModalOpenedDayRef = useRef<number>(-99);
  const modalWindowDaysRef = useRef<number[]>([]);
  const lastMapInteractionAtRef = useRef<number>(0);
  const prevPeaceOfferIdRef = useRef<string | null>(null);
  const orphanAutoPauseSinceRef = useRef<number | null>(null);
  const initializedReportRef = useRef(false);
  const lastSeenReportIdRef = useRef<string | null>(null);
  const autoJoinedRef = useRef(false);
  const userSettingsRef = useRef<UserSettings>(userSettings);
  userSettingsRef.current = userSettings;

  useEffect(() => {
    void initAvailable1939Flags();
  }, []);

  const updateSettings = useCallback((next: UserSettings) => {
    const saved = saveUserSettings(next);
    setUserSettings(saved);
  }, []);

  const activeMapId: MapId = gameState?.mapId || lobby?.mapId || selectedMapId;
  const activeMapData = MAPS[activeMapId] || MAPS.europe;

  const availableCountryIds = useMemo(
    () => new Set(activeMapData.provinces.map((p) => p.countryId)),
    [activeMapData]
  );

  useEffect(() => {
    if (!availableCountryIds.has(selectedLobbyCountryId)) {
      setSelectedLobbyCountryId('TUR');
    }
  }, [availableCountryIds, selectedLobbyCountryId]);

  useEffect(() => {
    localStorage.setItem('ec1939_player_name', playerName);
  }, [playerName]);

  const inferCategory = useCallback((n: GameNotification): NotificationCategory => {
    if (n.category) return n.category;
    if (n.type === 'war' || n.type === 'conquest' || n.type === 'nuke') return 'military';
    if (n.type === 'peace' || n.type === 'alliance') return 'diplomacy';
    return 'politics';
  }, []);

  const pushToastItem = useCallback(
    (item: Omit<ToastItem, 'id' | 'count'>, forceShow = false) => {
      const s = userSettingsRef.current;
      if (!forceShow && item.category !== 'confirm') {
        if (!s.showEconomicNews && item.category === 'economy') return;
        if (!s.categoriesEnabled[item.category]) return;
        if (item.suppressId && s.suppressedEventKeys.includes(item.suppressId)) return;
      }

      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const SUMMARY_TITLES: Record<NotificationCategory, string> = {
        economy: 'Ekonomi Özeti',
        politics: 'Siyasi Gelişmeler Özeti',
        military: 'Cephe ve Askerî Özet',
        diplomacy: 'Diplomasi Özeti',
      };

      setToasts((prev) => {
        if (item.category !== 'confirm') {
          const sameCatIdx = prev.findIndex((t) => t.category === item.category);
          if (sameCatIdx !== -1) {
            const existing = prev[sameCatIdx];
            const nextCount = existing.count + 1;
            const summaryTitle = SUMMARY_TITLES[item.category];
            const updated: ToastItem = {
              ...existing,
              count: nextCount,
              title: `${summaryTitle} (${nextCount} gelişme)`,
              message: item.title,
            };
            const clone = [...prev];
            clone[sameCatIdx] = updated;
            return clone;
          }
        }
        return [{ ...item, id, count: 1 }, ...prev].slice(0, 3);
      });

      window.setTimeout(() => {
        setToasts((cur) => cur.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const showToast = useCallback(
    (msg: string) => {
      pushToastItem({ title: msg, category: 'politics' }, true);
    },
    [pushToastItem]
  );

  const triggerScreenFlash = useCallback((kind: 'war' | 'peace' | 'conquest' | 'nuke') => {
    setScreenFlash(kind);
    window.setTimeout(() => {
      setScreenFlash((cur) => (cur === kind ? null : cur));
    }, 540);
  }, []);

  // Mutual exclusion helpers for unified, uncluttered UI
  const closeFloatingInspectors = useCallback(() => {
    setSelectedProvinceId(null);
    setSelectedArmyId(null);
    setTargetingArmyId(null);
    setSelectedBattleId(null);
    setPeaceTargetId(null);
    setShowNotifs(false);
  }, []);

  const openMainPanel = useCallback(
    (panel: ActivePanelId) => {
      if (panel !== null) {
        closeFloatingInspectors();
      }
      setActivePanel(panel);
    },
    [closeFloatingInspectors]
  );

  const openProvinceDrawer = useCallback((provId: string | null) => {
    setActivePanel(null);
    setSelectedArmyId(null);
    setSelectedBattleId(null);
    setPeaceTargetId(null);
    setShowNotifs(false);
    setSelectedProvinceId(provId);
  }, []);

  const openArmyModal = useCallback((armyId: string | null) => {
    setActivePanel(null);
    setSelectedProvinceId(null);
    setSelectedBattleId(null);
    setPeaceTargetId(null);
    setShowNotifs(false);
    setSelectedArmyId(armyId);
  }, []);

  const openBattleModal = useCallback((battleId: string | null) => {
    setActivePanel(null);
    setSelectedProvinceId(null);
    setSelectedArmyId(null);
    setPeaceTargetId(null);
    setShowNotifs(false);
    setSelectedBattleId(battleId);
  }, []);

  const transportCallbacks = useMemo<TransportCallbacks>(
    () => ({
      onConnectionChange: (ok) => setConnected(ok),
      onError: (msg) => {
        setIsJoiningP2P(false);
        setErrorMsg(msg);
        showToast(msg);
      },
      onSaveConfirmed: (slotName) => {
        SoundEngine.playResearchDone();
        showToast(`Oyun kaydedildi: ${slotName}`);
      },
      onSync: (nextLobby, nextState) => {
        setIsJoiningP2P(false);
        setLobby(nextLobby);
        setGameState(nextState);
        setErrorMsg(null);
        if (nextLobby?.mapId) {
          setSelectedMapId(nextLobby.mapId);
        }

        if (nextState) {
          const latest = nextState.notifications[0];
          if (latest && latest.id !== prevNotifIdRef.current) {
            prevNotifIdRef.current = latest.id;
            if (latest.type === 'war') {
              SoundEngine.playWarDeclared();
              triggerScreenFlash('war');
            } else if (latest.type === 'peace') {
              SoundEngine.playPeaceSigned();
              triggerScreenFlash('peace');
            } else if (latest.type === 'conquest') {
              SoundEngine.playOccupationDone();
              triggerScreenFlash('conquest');
            } else if (latest.type === 'nuke') {
              SoundEngine.playNukeStrike();
              triggerScreenFlash('nuke');
            } else if (latest.type === 'research') {
              SoundEngine.playResearchDone();
            } else {
              SoundEngine.playEventAlert();
            }
            const cat = inferCategory(latest);
            pushToastItem({
              title: latest.title,
              message: latest.message,
              category: cat,
              suppressId: latest.suppressId,
            });
          }
          if (nextState.victory) {
            SoundEngine.playVictory();
          }
        }
      },
    }),
    [inferCategory, pushToastItem, showToast, triggerScreenFlash]
  );

  // Initialize persistent WebSocket client
  useEffect(() => {
    const client = new GameSocketClient(playerId, playerName);
    client.onConnectionChange = transportCallbacks.onConnectionChange;
    client.onError = transportCallbacks.onError;
    client.onSaveConfirmed = transportCallbacks.onSaveConfirmed;
    client.onSync = transportCallbacks.onSync;

    socketRef.current = client;
    return () => {
      client.disconnect();
      p2pRef.current?.disconnect();
      p2pRef.current = null;
    };
  }, [playerId, transportCallbacks]);

  // Show beginner tutorial once on first game start
  useEffect(() => {
    if (gameState && !localStorage.getItem('ec1939_tutorial_seen')) {
      localStorage.setItem('ec1939_tutorial_seen', '1');
      setShowTutorial(true);
    }
  }, [gameState]);

  const myLobbyPlayer = lobby?.players.find((p) => p.playerId === playerId) || null;
  const playerCountryId = myLobbyPlayer?.countryId || null;
  const isHost = Boolean(myLobbyPlayer?.isHost);

  useEffect(() => {
    if (!gameState || !playerCountryId) return;
    const unlocked = gameState.countries[playerCountryId]?.unlockedAchievements || [];
    if (unlocked.length === 0) return;
    setPersistedAchievements((prev) => {
      const merged = Array.from(new Set([...prev, ...unlocked]));
      if (merged.length === prev.length) return prev;
      try {
        localStorage.setItem('ec1939_achievements', JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }
      return merged;
    });
  }, [gameState, playerCountryId]);

  // Adaptive peace/war ambient music & 3-tier Event Pacing Orchestrator
  const sendAction = useCallback((action: ClientAction) => {
    SoundEngine.playClick();
    if (p2pRef.current) {
      p2pRef.current.sendAction(action);
    } else {
      socketRef.current?.sendAction(action);
    }
  }, []);

  const isPlayerBusyOnMap = useCallback(() => {
    const hasActiveArmy = Boolean(
      targetingArmyId ||
        (selectedArmyId && gameState?.armies[selectedArmyId]?.countryId === playerCountryId) ||
        (armedArmyId && gameState?.armies[armedArmyId]?.countryId === playerCountryId)
    );
    const recentInteraction = Date.now() - lastMapInteractionAtRef.current < 4000;
    return hasActiveArmy || recentInteraction;
  }, [targetingArmyId, selectedArmyId, armedArmyId, gameState, playerCountryId]);

  useEffect(() => {
    if (!gameState || !playerCountryId) {
      SoundEngine.stopMusic();
      seenEventIdsRef.current.clear();
      setImportantCards([]);
      setDeferredInboxEventIds([]);
      setModalQueueIds([]);
      setOpenModalEventId(null);
      return;
    }
    const atWar = Object.values(gameState.relations).some(
      (r) => r.atWar && (r.countryA === playerCountryId || r.countryB === playerCountryId)
    );
    SoundEngine.setMusicTheme(atWar ? 'war' : 'peace');
    SoundEngine.startMusic();

    const activeList = (gameState.activeEvents || []).filter(
      (ev) => ev.countryId === playerCountryId
    );
    const activeIdSet = new Set(activeList.map((e) => e.instanceId));

    // Clean up stale UI entries once event resolved on server
    setImportantCards((prev) => prev.filter((c) => activeIdSet.has(c.event.instanceId)));
    setDeferredInboxEventIds((prev) => prev.filter((id) => activeIdSet.has(id)));
    setModalQueueIds((prev) => prev.filter((id) => activeIdSet.has(id)));
    setOpenModalEventId((cur) => (cur && activeIdSet.has(cur) ? cur : null));

    const pacing = EVENT_PACING_BY_FREQUENCY[userSettings.eventFrequency];
    const busy = isPlayerBusyOnMap();
    const isFastSpeed = gameState.speed >= 2;
    const now = Date.now();

    for (const ev of activeList) {
      if (seenEventIdsRef.current.has(ev.instanceId)) continue;
      seenEventIdsRef.current.add(ev.instanceId);
      SoundEngine.playEventAlert();

      const isCritical = ev.importance === 'critical';
      // Non-critical at 2x/4x speed OR any event while busy on map -> non-blocking Top-Right Card (never steal clicks or invisibly pause!)
      if ((!isCritical && isFastSpeed) || (!isCritical && busy)) {
        setImportantCards((prev) => {
          if (prev.some((c) => c.event.instanceId === ev.instanceId)) return prev;
          return [
            {
              event: ev,
              createdAtMs: now,
              expiresAtMs: now + pacing.importantCardMs,
            },
            ...prev,
          ];
        });
      } else if (!isCritical && !isFastSpeed) {
        // Non-critical at 1x -> Top-Right Card so player isn't overwhelmed
        setImportantCards((prev) => {
          if (prev.some((c) => c.event.instanceId === ev.instanceId)) return prev;
          return [
            {
              event: ev,
              createdAtMs: now,
              expiresAtMs: now + pacing.importantCardMs,
            },
            ...prev,
          ];
        });
      } else {
        // Critical event -> queue for 1-at-a-time modal (if busy, modal pump waits until idle)
        setModalQueueIds((prev) =>
          prev.includes(ev.instanceId) ? prev : [...prev, ev.instanceId]
        );
      }
    }
  }, [gameState, playerCountryId, userSettings, isPlayerBusyOnMap]);

  const closeEvent = useCallback(
    (instanceId: string | null, choiceId?: string | null) => {
      try {
        if (instanceId && choiceId && gameState) {
          const activeEv = (gameState.activeEvents || []).find(
            (ev) => ev.instanceId === instanceId && ev.countryId === playerCountryId
          );
          const chosen = activeEv?.choices.find((c) => c.id === choiceId);
          sendAction({ type: 'RESOLVE_EVENT', instanceId, choiceId });
          if (chosen) {
            pushToastItem(
              {
                title: `Karar Uygulandı: ${chosen.label}`,
                message: chosen.effectsLabel.slice(0, 3).join(' · '),
                category: 'confirm',
              },
              true
            );
          }
        }
      } catch (err) {
        console.error('[App] closeEvent error:', err);
        pushToastItem(
          {
            title: 'Olay kapatılırken hata oluştu, oyun akışı sürdürülüyor.',
            category: 'politics',
          },
          true
        );
      } finally {
        setOpenModalEventId(null);
        if (instanceId) {
          setImportantCards((prev) => prev.filter((c) => c.event.instanceId !== instanceId));
          setDeferredInboxEventIds((prev) => prev.filter((id) => id !== instanceId));
          setModalQueueIds((prev) => prev.filter((id) => id !== instanceId));
        }
        const canControlClock = Boolean(
          gameState && (gameState.mode === 'singleplayer' || isHost)
        );
        if (canControlClock) {
          sendAction({ type: 'SET_PAUSE', paused: false, reason: 'event' });
        }
      }
    },
    [gameState, playerCountryId, isHost, sendAction, pushToastItem]
  );

  // Sync 'event' pause reason strictly with whether a modal event is actually open
  useEffect(() => {
    if (!gameState || !playerCountryId) return;
    const canControlClock = gameState.mode === 'singleplayer' || isHost;
    if (!canControlClock) return;
    const reasons = gameState.pauseReasons || [];

    if (openModalEventId) {
      const openEv = (gameState.activeEvents || []).find(
        (e) => e.instanceId === openModalEventId && e.countryId === playerCountryId
      );
      if (!openEv) {
        setOpenModalEventId(null);
        if (reasons.includes('event')) {
          sendAction({ type: 'SET_PAUSE', paused: false, reason: 'event' });
        }
        return;
      }
      const isCritical = openEv.importance === 'critical';
      const shouldAutoPause =
        userSettings.autoPauseMode === 'all' ||
        (userSettings.autoPauseMode === 'critical' && isCritical);
      if (shouldAutoPause && !reasons.includes('event') && !gameState.victory) {
        sendAction({ type: 'SET_PAUSE', paused: true, reason: 'event' });
      }
    } else if (reasons.includes('event')) {
      sendAction({ type: 'SET_PAUSE', paused: false, reason: 'event' });
    }
  }, [gameState, playerCountryId, isHost, openModalEventId, userSettings.autoPauseMode, sendAction]);

  // 5-second Watchdog: if no modal is open, no 'user' pause reason is set, and game stays auto-paused > 5s, force resume
  useEffect(() => {
    if (!gameState) {
      orphanAutoPauseSinceRef.current = null;
      return;
    }
    const canControlClock = gameState.mode === 'singleplayer' || isHost;
    if (!canControlClock) return;

    const timer = window.setInterval(() => {
      const reasons = gameState.pauseReasons || [];
      const hasUserPause = reasons.includes('user');
      const hasModalOpen = Boolean(openModalEventId || showTutorial || gameState.victory);
      const isOrphanPaused = gameState.paused && !hasUserPause && !hasModalOpen;

      if (isOrphanPaused) {
        if (orphanAutoPauseSinceRef.current === null) {
          orphanAutoPauseSinceRef.current = Date.now();
        } else if (Date.now() - orphanAutoPauseSinceRef.current >= 5000) {
          console.warn(
            '[PauseWatchdog] Açık olay/menü olmadan oyun 5 sn+ duraklatılmış kaldı; kilitler temizlenip devam ettiriliyor.',
            reasons
          );
          orphanAutoPauseSinceRef.current = null;
          sendAction({ type: 'SET_PAUSE', paused: false, clearSystemLocks: true });
        }
      } else {
        orphanAutoPauseSinceRef.current = null;
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [gameState, isHost, openModalEventId, showTutorial, sendAction]);

  const [idlePumpTick, setIdlePumpTick] = useState(0);

  // Modal queue pump (max 1 modal open, respects real-time/game-day cooldown, monthly cap, & map interaction lock)
  useEffect(() => {
    if (!gameState || !playerCountryId || openModalEventId || modalQueueIds.length === 0) return;
    const busy = isPlayerBusyOnMap();
    if (busy) {
      const waitMs = Math.max(400, 4050 - (Date.now() - lastMapInteractionAtRef.current));
      const t = window.setTimeout(() => setIdlePumpTick((n) => n + 1), waitMs);
      return () => window.clearTimeout(t);
    }

    const pacing = EVENT_PACING_BY_FREQUENCY[userSettings.eventFrequency];
    const now = Date.now();
    const elapsedMs = now - lastModalOpenedAtMsRef.current;
    const elapsedDays = gameState.day - lastModalOpenedDayRef.current;
    const recentMonthModals = modalWindowDaysRef.current.filter((d) => gameState.day - d <= 30);
    modalWindowDaysRef.current = recentMonthModals;

    const nextId = modalQueueIds[0];
    const nextEv = (gameState.activeEvents || []).find((e) => e.instanceId === nextId);
    if (!nextEv) {
      setModalQueueIds((prev) => prev.slice(1));
      return;
    }

    const isCritical = nextEv.importance === 'critical';
    const cooldownBlocked =
      !isCritical &&
      (elapsedMs < pacing.modalCooldownMs ||
        elapsedDays < pacing.modalCooldownGameDays ||
        recentMonthModals.length >= pacing.maxModalsPerMonth);

    if (cooldownBlocked) {
      // Demote excess modal event cleanly to top-right card so player isn't blocked
      setModalQueueIds((prev) => prev.slice(1));
      setImportantCards((prev) => {
        if (prev.some((c) => c.event.instanceId === nextId)) return prev;
        return [
          { event: nextEv, createdAtMs: now, expiresAtMs: now + pacing.importantCardMs },
          ...prev,
        ];
      });
      return;
    }

    lastModalOpenedAtMsRef.current = now;
    lastModalOpenedDayRef.current = gameState.day;
    modalWindowDaysRef.current.push(gameState.day);
    setModalQueueIds((prev) => prev.slice(1));
    setOpenModalEventId(nextId);
  }, [gameState, playerCountryId, openModalEventId, modalQueueIds, userSettings.eventFrequency, isPlayerBusyOnMap, idlePumpTick]);

  // Important card 25s timer -> drops into Olaylar inbox, then auto-applies harmless default on full expiry
  useEffect(() => {
    if (!gameState || !playerCountryId) return;
    if (importantCards.length === 0 && deferredInboxEventIds.length === 0) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const expiredCards = importantCards.filter(
        (c) => now >= c.expiresAtMs && c.event.instanceId !== openModalEventId
      );
      if (expiredCards.length === 0) return;

      for (const card of expiredCards) {
        const ev = card.event;
        const defaultChoice =
          (ev.defaultChoiceId && ev.choices.find((ch) => ch.id === ev.defaultChoiceId)) ||
          ev.choices[0];
        const cat: NotificationCategory =
          ev.uiCategory ||
          (ev.category === 'economic_shock'
            ? 'economy'
            : ev.category === 'diplomacy' || ev.category === 'alliance_fracture'
              ? 'diplomacy'
              : ev.category === 'coup' || ev.category === 'assassination' || ev.category === 'formable'
                ? 'politics'
                : 'military');

        setExpiredEvents((prev) =>
          [
            {
              id: ev.instanceId,
              title: ev.title,
              category: cat,
              appliedChoiceLabel: defaultChoice?.label || 'Varsayılan',
              day: gameState.day,
            },
            ...prev,
          ].slice(0, 30)
        );
        sendAction({ type: 'EXPIRE_EVENT', instanceId: ev.instanceId });
      }
      const expIds = new Set(expiredCards.map((c) => c.event.instanceId));
      setImportantCards((prev) => prev.filter((c) => !expIds.has(c.event.instanceId)));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [gameState, playerCountryId, importantCards, deferredInboxEventIds, openModalEventId, sendAction]);

  // Peace offer 450ms safety lock when incoming offer changes
  useEffect(() => {
    const incoming = (gameState?.peaceOffers || []).find((o) => o.toCountryId === playerCountryId);
    if (incoming && incoming.id !== prevPeaceOfferIdRef.current) {
      prevPeaceOfferIdRef.current = incoming.id;
      setPeaceButtonsLocked(true);
      const t = window.setTimeout(() => setPeaceButtonsLocked(false), 450);
      return () => window.clearTimeout(t);
    } else if (!incoming) {
      prevPeaceOfferIdRef.current = null;
      setPeaceButtonsLocked(false);
    }
  }, [gameState?.peaceOffers, playerCountryId]);

  // Keyboard shortcuts during gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!gameState) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (gameState.mode === 'singleplayer' || isHost) {
          if (gameState.paused) {
            sendAction({ type: 'SET_PAUSE', paused: false, clearSystemLocks: !openModalEventId });
          } else {
            sendAction({ type: 'SET_PAUSE', paused: true, reason: 'user' });
          }
        }
      } else if (e.code === 'Escape') {
        if (selectedReportEntry) setSelectedReportEntry(null);
        else if (peaceTargetId) setPeaceTargetId(null);
        else if (showNotifs) setShowNotifs(false);
        else if (targetingArmyId) setTargetingArmyId(null);
        else if (selectedBattleId) setSelectedBattleId(null);
        else if (activePanel) setActivePanel(null);
        else if (selectedArmyId) setSelectedArmyId(null);
        else if (armedArmyId) setArmedArmyId(null);
        else if (selectedProvinceId) setSelectedProvinceId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    isHost,
    selectedReportEntry,
    peaceTargetId,
    showNotifs,
    targetingArmyId,
    selectedBattleId,
    activePanel,
    selectedArmyId,
    armedArmyId,
    selectedProvinceId,
    openModalEventId,
    sendAction,
  ]);

  // Auto-open BattleReportModal ONLY when idle & 1x speed (otherwise toast so it never steals army orders)
  useEffect(() => {
    if (!gameState) {
      initializedReportRef.current = false;
      lastSeenReportIdRef.current = null;
      return;
    }
    const latest = gameState.battleHistory[0] || null;
    if (!initializedReportRef.current) {
      initializedReportRef.current = true;
      lastSeenReportIdRef.current = latest?.id || null;
      return;
    }
    if (latest && latest.id !== lastSeenReportIdRef.current) {
      lastSeenReportIdRef.current = latest.id;
      if (
        playerCountryId &&
        (latest.attackerCountryId === playerCountryId ||
          latest.defenderCountryId === playerCountryId) &&
        !gameState.victory
      ) {
        if (gameState.speed >= 2 || isPlayerBusyOnMap()) {
          pushToastItem({
            title: `${latest.provinceName} Muharebesi Sonuçlandı`,
            message: `${getCountryDisplay(gameState, latest.winnerCountryId).name} galip geldi (Detaylar Savaşlar panelinde).`,
            category: 'military',
            suppressId: 'battle_report_summary',
          });
        } else {
          setSelectedReportEntry(latest);
        }
      }
    }
  }, [gameState, playerCountryId, isPlayerBusyOnMap, pushToastItem]);

  const disconnectAllTransports = useCallback(() => {
    p2pRef.current?.disconnect();
    p2pRef.current = null;
    socketRef.current?.disconnect();
  }, []);

  const handleStartSingleplayer = async (opts: {
    mapId: MapId;
    countryId: string;
    scenarioId: ScenarioId;
    historicalMode?: HistoricalMode;
    difficulty: DifficultyLevel;
    victoryThreshold: 75 | 80;
  }) => {
    disconnectAllTransports();
    setErrorMsg(null);
    setTransportMode('local');
    setSelectedMapId(opts.mapId);
    const localHost = new P2PHostController({
      mode: 'singleplayer',
      enableNetworkP2P: false,
      playerId,
      playerName,
      mapId: opts.mapId,
      scenarioId: opts.scenarioId,
      historicalMode: opts.historicalMode,
      difficulty: opts.difficulty,
      victoryThreshold: opts.victoryThreshold,
      maxHumanPlayers: 1,
      countryId: opts.countryId,
      maps: MAPS,
      callbacks: transportCallbacks,
    });
    p2pRef.current = localHost;
    localHost.sendAction({ type: 'START_GAME' });
  };

  const handleCreateMultiplayer = async (opts: {
    mapId: MapId;
    scenarioId: ScenarioId;
    historicalMode?: HistoricalMode;
    difficulty: DifficultyLevel;
    victoryThreshold: 75 | 80;
    maxHumanPlayers: number;
    useServerWs?: boolean;
  }) => {
    disconnectAllTransports();
    setErrorMsg(null);
    setSelectedMapId(opts.mapId);
    if (opts.useServerWs) {
      try {
        setTransportMode('ws');
        const { lobby: created } = await createRoomApi({
          mode: 'multiplayer',
          playerId,
          playerName,
          mapId: opts.mapId,
          scenarioId: opts.scenarioId,
          historicalMode: opts.historicalMode,
          difficulty: opts.difficulty,
          victoryThreshold: opts.victoryThreshold,
          maxHumanPlayers: opts.maxHumanPlayers,
        });
        socketRef.current?.connect(created.roomCode, playerName);
      } catch (err) {
        setErrorMsg((err as Error).message);
      }
      return;
    }

    setTransportMode('p2p');
    setConnected(false);
    const p2pHost = new P2PHostController({
      mode: 'multiplayer',
      enableNetworkP2P: true,
      playerId,
      playerName,
      mapId: opts.mapId,
      scenarioId: opts.scenarioId,
      historicalMode: opts.historicalMode,
      difficulty: opts.difficulty,
      victoryThreshold: opts.victoryThreshold,
      maxHumanPlayers: opts.maxHumanPlayers,
      maps: MAPS,
      callbacks: transportCallbacks,
    });
    p2pRef.current = p2pHost;
  };

  const handleJoinMultiplayer = useCallback(
    (code: string, useServerWs = false) => {
      const clean = code.trim().toUpperCase();
      if (!clean) return;
      disconnectAllTransports();
      setErrorMsg(null);
      if (useServerWs) {
        setTransportMode('ws');
        socketRef.current?.connect(clean, playerName);
        return;
      }
      setTransportMode('p2p');
      setConnected(false);
      setIsJoiningP2P(true);
      p2pRef.current = new P2PGuestController({
        roomCode: clean,
        playerId,
        playerName,
        callbacks: transportCallbacks,
      });
    },
    [disconnectAllTransports, playerId, playerName, transportCallbacks]
  );

  // Auto-join when opened via ?p2p=CODE or ?room=CODE invite URL
  useEffect(() => {
    if (autoJoinedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const p2pCode = params.get('p2p');
    const wsCode = params.get('room');
    if (p2pCode) {
      autoJoinedRef.current = true;
      handleJoinMultiplayer(p2pCode, false);
    } else if (wsCode) {
      autoJoinedRef.current = true;
      handleJoinMultiplayer(wsCode, true);
    }
  }, [handleJoinMultiplayer]);

  const handleLoadSave = async (slotId: string) => {
    disconnectAllTransports();
    setErrorMsg(null);
    const localRec = getLocalSave(slotId);
    if (localRec) {
      const isMp = localRec.mode === 'multiplayer';
      const saveMapId: MapId = localRec.mapId || localRec.state.mapId || 'europe';
      setSelectedMapId(saveMapId);
      setTransportMode(isMp ? 'p2p' : 'local');
      p2pRef.current = new P2PHostController({
        mode: localRec.mode,
        enableNetworkP2P: isMp,
        playerId,
        playerName,
        mapId: saveMapId,
        scenarioId: (localRec.state.scenarioId as ScenarioId) || '1939_alt',
        difficulty: localRec.state.difficulty,
        victoryThreshold: localRec.state.victoryThreshold,
        maxHumanPlayers: isMp ? 5 : 1,
        loadedState: localRec.state,
        maps: MAPS,
        callbacks: transportCallbacks,
      });
      return;
    }

    try {
      setTransportMode('ws');
      const { lobby: created } = await createRoomApi({
        mode: 'singleplayer',
        playerId,
        playerName,
        loadSlotId: slotId,
      });
      socketRef.current?.connect(created.roomCode, playerName);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleExitToMenu = () => {
    SoundEngine.stopMusic();
    disconnectAllTransports();
    setIsJoiningP2P(false);
    setLobby(null);
    setGameState(null);
    setActivePanel(null);
    setSelectedProvinceId(null);
    setSelectedArmyId(null);
    setArmedArmyId(null);
    setTargetingArmyId(null);
    setSelectedBattleId(null);
    setSelectedReportEntry(null);
    setPeaceTargetId(null);
    setShowNotifs(false);
    setSeenNotifCount(0);
    initializedReportRef.current = false;
    lastSeenReportIdRef.current = null;
    sceneRef.current?.resetCamera();
  };

  const issueArmyMarch = useCallback(
    (armyId: string, targetProvId: string) => {
      if (!gameState || !playerCountryId) return false;
      const army = gameState.armies[armyId];
      if (!army || army.countryId !== playerCountryId) return false;
      if (army.inBattleId) {
        showToast('Bu ordu şu an aktif bir muharebede!');
        return false;
      }
      if (!canEnterProvince(gameState, playerCountryId, targetProvId)) {
        showToast('Bu toprağa ilerlemek için önce Diplomasi ekranından savaş ilan etmelisiniz.');
        return false;
      }
      const path = findProvincePath(gameState, activeMapData, playerCountryId, army.provinceId, targetProvId);
      if (!path || path.length === 0) {
        showToast('Ulaşılabilir kara veya liman rotası bulunamadı (denizaşırı için Taşıma Gemisi gerekir).');
        return false;
      }

      const targetProvOwner = gameState.provinces[targetProvId]?.controllerId;
      const isWarTarget =
        targetProvOwner &&
        targetProvOwner !== playerCountryId &&
        getRelation(gameState.relations, playerCountryId, targetProvOwner).atWar;

      lastMapInteractionAtRef.current = Date.now();
      SoundEngine.playMarchOrder();
      if (p2pRef.current) {
        p2pRef.current.sendAction({
          type: 'MOVE_ARMY',
          armyId,
          targetProvinceId: targetProvId,
        });
      } else {
        socketRef.current?.sendAction({
          type: 'MOVE_ARMY',
          armyId,
          targetProvinceId: targetProvId,
        });
      }
      sceneRef.current?.spawnProvincePing(targetProvId, isWarTarget ? 0xef4444 : 0x38bdf8, 52);

      const provName = activeMapData.provinces.find((p) => p.id === targetProvId)?.name || targetProvId;
      showToast(
        isWarTarget
          ? `⚔️ ${army.name} (${getArmyTotal(army.units)}K) → ${provName} cephesine ilerliyor!`
          : `➜ ${army.name} → ${provName} bölgesine hareket ediyor.`
      );
      return true;
    },
    [gameState, activeMapData, playerCountryId, showToast]
  );

  const mapCallbacks = useMemo(
    () => ({
      onSelectProvince: (provId: string) => {
        if (!gameState) {
          const mp = activeMapData.provinces.find((p) => p.id === provId);
          if (mp) {
            const owner =
              SCENARIOS[lobbyScenarioId]?.provinceOwnerOverrides[mp.id] || mp.countryId;
            setSelectedLobbyCountryId(owner);
            if (lobby && lobby.status === 'lobby') {
              sendAction({ type: 'SELECT_COUNTRY', countryId: owner });
            }
          }
          return;
        }

        const activeMoveArmyId =
          targetingArmyId ||
          (selectedArmyId && gameState.armies[selectedArmyId]?.countryId === playerCountryId
            ? selectedArmyId
            : null) ||
          (armedArmyId && gameState.armies[armedArmyId]?.countryId === playerCountryId
            ? armedArmyId
            : null);

        if (activeMoveArmyId && playerCountryId && gameState.armies[activeMoveArmyId]) {
          const activeArmy = gameState.armies[activeMoveArmyId];
          if (activeArmy.provinceId !== provId) {
            if (canEnterProvince(gameState, playerCountryId, provId)) {
              issueArmyMarch(activeMoveArmyId, provId);
              if (targetingArmyId) setTargetingArmyId(null);
              return;
            }
            if (targetingArmyId) {
              issueArmyMarch(activeMoveArmyId, provId);
              setTargetingArmyId(null);
              return;
            }
            setSelectedArmyId(null);
            setArmedArmyId(null);
          }
        }

        lastMapInteractionAtRef.current = Date.now();
        SoundEngine.playClick();
        openProvinceDrawer(provId);

        if (playerCountryId) {
          const readyArmiesHere = Object.values(gameState.armies)
            .filter(
              (a) =>
                a.countryId === playerCountryId &&
                a.provinceId === provId &&
                !a.inBattleId &&
                getArmyTotal(a.units) > 0
            )
            .sort((a, b) => getArmyTotal(b.units) - getArmyTotal(a.units));

          if (readyArmiesHere.length > 0) {
            setArmedArmyId(readyArmiesHere[0].id);
          } else if (gameState.provinces[provId]?.controllerId !== playerCountryId) {
            setArmedArmyId(null);
          }
        }
      },
      onRightClickProvince: (provId: string) => {
        lastMapInteractionAtRef.current = Date.now();
        if (!gameState || !playerCountryId) return;
        const activeArmy = targetingArmyId || armedArmyId || selectedArmyId;
        if (activeArmy) {
          issueArmyMarch(activeArmy, provId);
        }
      },
      onSelectArmy: (armyId: string) => {
        lastMapInteractionAtRef.current = Date.now();
        SoundEngine.playClick();
        openArmyModal(armyId);
        if (gameState?.armies[armyId]?.countryId === playerCountryId) {
          setArmedArmyId(armyId);
        }
        setTargetingArmyId(null);
      },
      onSelectBattle: (battleId: string) => {
        lastMapInteractionAtRef.current = Date.now();
        SoundEngine.playClick();
        openBattleModal(battleId);
      },
      onSelectSeaZone: (seaZoneId: string) => {
        lastMapInteractionAtRef.current = Date.now();
        if (gameState) {
          const sz = activeMapData.seaZones.find((s) => s.id === seaZoneId);
          if (sz) showToast(`${sz.name} — Deniz Bölgesi`);
        }
      },
      onTargetProvinceChosen: (targetProvId: string) => {
        lastMapInteractionAtRef.current = Date.now();
        if (!targetingArmyId) return;
        issueArmyMarch(targetingArmyId, targetProvId);
        setTargetingArmyId(null);
      },
      onHoverProvince: (provId: string | null) => {
        setHoveredProvinceId(provId);
      },
    }),
    [
      gameState,
      activeMapData,
      lobby,
      lobbyScenarioId,
      armedArmyId,
      targetingArmyId,
      selectedArmyId,
      playerCountryId,
      issueArmyMarch,
      openProvinceDrawer,
      openArmyModal,
      openBattleModal,
      sendAction,
      showToast,
    ]
  );

  const playerCountryState =
    gameState && playerCountryId ? gameState.countries[playerCountryId] : null;
  const hasAvailableResearch = Boolean(
    playerCountryState &&
      playerCountryState.activeResearch.length < playerCountryState.maxResearchSlots
  );
  const pendingPlayerEvents = useMemo(
    () =>
      gameState && playerCountryId
        ? (gameState.activeEvents || []).filter((e) => e.countryId === playerCountryId)
        : [],
    [gameState, playerCountryId]
  );
  const pendingPlayerPeaceOffers = useMemo(
    () =>
      gameState && playerCountryId
        ? (gameState.peaceOffers || []).filter((o) => o.toCountryId === playerCountryId)
        : [],
    [gameState, playerCountryId]
  );
  const unreadNotifications = gameState
    ? Math.max(0, gameState.notifications.length - seenNotifCount) +
      pendingPlayerEvents.length +
      pendingPlayerPeaceOffers.length
    : 0;

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-slate-950"
      onPointerDown={() => {
        lastMapInteractionAtRef.current = Date.now();
      }}
    >
      {/* Persistent Phaser 2D Strategy Map */}
      <PhaserMapCanvas
        key={activeMapId}
        mapData={activeMapData}
        gameState={gameState}
        playerCountryId={playerCountryId}
        mapMode={mapMode}
        selectedProvinceId={selectedProvinceId}
        selectedArmyId={selectedArmyId || armedArmyId}
        targetingArmyId={targetingArmyId}
        highlightOwnTargets={Boolean(
          targetingArmyId ||
            (armedArmyId && gameState?.armies[armedArmyId]?.countryId === playerCountryId) ||
            (selectedArmyId && gameState?.armies[selectedArmyId]?.countryId === playerCountryId)
        )}
        lobbyScenarioId={lobbyScenarioId}
        isLobbyPan={!gameState}
        callbacks={mapCallbacks}
        sceneRefOut={sceneRef}
      />

      {/* Title & Multiplayer Lobby Overlay */}
      {!gameState && (
        <TitleLobbyScreen
          lobby={lobby}
          playerId={playerId}
          playerName={playerName}
          onChangePlayerName={setPlayerName}
          selectedMapId={activeMapId}
          onChangeMapId={setSelectedMapId}
          mapProvinces={activeMapData.provinces}
          availableCountryIds={availableCountryIds}
          selectedLobbyCountryId={selectedLobbyCountryId}
          onSelectLobbyCountryId={setSelectedLobbyCountryId}
          lobbyScenarioId={lobbyScenarioId}
          onChangeScenarioId={setLobbyScenarioId}
          connected={connected}
          transportMode={transportMode}
          isJoiningP2P={isJoiningP2P}
          onStartSingleplayer={handleStartSingleplayer}
          onCreateMultiplayerRoom={handleCreateMultiplayer}
          onJoinMultiplayerRoom={handleJoinMultiplayer}
          onLoadSavedGame={handleLoadSave}
          onLobbySelectCountry={(cid) => sendAction({ type: 'SELECT_COUNTRY', countryId: cid })}
          onLobbyToggleReady={() => sendAction({ type: 'TOGGLE_READY' })}
          onLobbyStartGame={() => sendAction({ type: 'START_GAME' })}
          onLobbyUpdateMap={(nextMap) =>
            sendAction({ type: 'UPDATE_SETTINGS', mapId: nextMap })
          }
          onLobbyUpdateHistoricalMode={(nextMode) =>
            sendAction({ type: 'UPDATE_SETTINGS', historicalMode: nextMode })
          }
          onLeaveLobby={handleExitToMenu}
          errorMessage={errorMsg}
        />
      )}

      {/* Active Gameplay HUD */}
      {gameState && (
        <>
          <TopBar
            state={gameState}
            playerCountryId={playerCountryId}
            isHost={isHost}
            connected={connected}
            muted={muted}
            unreadNotifications={unreadNotifications}
            notificationsOpen={showNotifs}
            onToggleNotifications={() => {
              const next = !showNotifs;
              if (next) {
                setActivePanel(null);
                closeFloatingInspectors();
                setSeenNotifCount(gameState.notifications.length);
              }
              setShowNotifs(next);
            }}
            onOpenPanel={(panel) => openMainPanel(activePanel === panel ? null : panel)}
            onTogglePause={() => {
              if (gameState.paused) {
                sendAction({
                  type: 'SET_PAUSE',
                  paused: false,
                  clearSystemLocks: !openModalEventId,
                });
              } else {
                sendAction({ type: 'SET_PAUSE', paused: true, reason: 'user' });
              }
            }}
            onSetSpeed={(spd: GameSpeed) => sendAction({ type: 'SET_SPEED', speed: spd })}
            onSaveGame={() => {
              const label = `${playerCountryId || 'Oyun'} - Gün ${gameState.day}`;
              sendAction({ type: 'SAVE_GAME', slotName: label });
            }}
            onToggleMute={() => {
              const next = !muted;
              setMuted(next);
              SoundEngine.setMuted(next);
            }}
            musicEnabled={musicEnabled}
            onToggleMusic={() => {
              const next = !musicEnabled;
              setMusicEnabled(next);
              SoundEngine.setMusicEnabled(next);
            }}
            onOpenTutorial={() => setShowTutorial(true)}
            onOpenLeaderboard={() => openMainPanel(activePanel === 'leaderboard' ? null : 'leaderboard')}
            onOpenSettings={() => {
              setActivePanel(null);
              closeFloatingInspectors();
              setShowSettings(true);
            }}
          />

          {/* Subtle Atmospheric Screen Feedback Vignette */}
          {screenFlash && (
            <div
              className={`pointer-events-none fixed inset-0 z-25 animate-screen-flash ${
                screenFlash === 'war'
                  ? 'shadow-[inset_0_0_95px_rgba(220,38,38,0.45)]'
                  : screenFlash === 'nuke'
                  ? 'bg-lime-300/10 shadow-[inset_0_0_120px_rgba(163,230,53,0.5)]'
                  : screenFlash === 'peace'
                  ? 'shadow-[inset_0_0_95px_rgba(52,211,153,0.4)]'
                  : 'shadow-[inset_0_0_85px_rgba(197,155,67,0.38)]'
              }`}
            />
          )}

          {(() => {
            const evalObjs = playerCountryId
              ? evaluateScenarioObjectives(gameState, activeMapData, playerCountryId)
              : [];
            return (
              <SideMenus
                activePanel={activePanel}
                onSelectPanel={(p) => {
                  SoundEngine.playClick();
                  openMainPanel(p);
                }}
                mapMode={mapMode}
                onChangeMapMode={setMapMode}
                onZoomIn={() => sceneRef.current?.zoomStep(1.22)}
                onZoomOut={() => sceneRef.current?.zoomStep(0.82)}
                onResetCam={() => sceneRef.current?.resetCamera()}
                onOpenTutorial={() => setShowTutorial(true)}
                onExitGame={handleExitToMenu}
                activeBattleCount={Object.keys(gameState.battles).length}
                hasAvailableResearch={hasAvailableResearch}
                completedObjectiveCount={evalObjs.filter((o) => o.completed).length}
                totalObjectiveCount={evalObjs.length}
              />
            );
          })()}

          {/* Bottom-Center Army Command Hotbar */}
          {playerCountryId && !activePanel && (
            <ArmyHotbar
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              selectedArmyId={selectedArmyId || armedArmyId}
              onSelectArmy={(aid, provId) => {
                SoundEngine.playClick();
                openArmyModal(aid);
                setArmedArmyId(aid);
                setTargetingArmyId(null);
                sceneRef.current?.focusProvince(provId);
              }}
              onOpenArmyPanel={() => {
                SoundEngine.playClick();
                openMainPanel('army');
              }}
            />
          )}

          {/* Multiplayer Room Badge */}
          {lobby && lobby.mode === 'multiplayer' && (
            <div className="fixed top-13 left-15 z-20 px-3 py-1.5 rounded-[6px] cmd-bar text-xs text-[var(--text-2)] flex items-center gap-2">
              <span className="font-mono-num font-bold text-[var(--ok)]">
                {transportMode === 'p2p' ? 'P2P' : 'WS'}
              </span>
              <span className="text-[var(--text-3)]">·</span>
              <span className="font-mono-num font-bold text-[var(--gold-hi)]">{lobby.roomCode}</span>
              <span className="text-[var(--text-2)] font-mono-num">
                · {lobby.players.filter((p) => p.connected).length}/{lobby.players.length} Aktif
              </span>
            </div>
          )}

          {/* Active Frontlines Command Strip */}
          {playerCountryId && !activePanel && (
            <FrontlineBar
              state={gameState}
              playerCountryId={playerCountryId}
              hasMpBadge={Boolean(lobby && lobby.mode === 'multiplayer')}
              onAction={sendAction}
              onFocusProvince={(pid) => sceneRef.current?.focusProvince(pid)}
            />
          )}

          {/* Armed / Targeting Banner */}
          {(targetingArmyId ||
            (selectedArmyId && gameState.armies[selectedArmyId]?.countryId === playerCountryId) ||
            (armedArmyId && gameState.armies[armedArmyId]?.countryId === playerCountryId)) &&
            !activePanel && (
              <div className="animate-banner-in fixed top-13 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-[7px] cmd-bar border border-[var(--line-gold)] text-[13px] flex items-center gap-3">
                <span className="text-[var(--gold-hi)] font-medium">
                  {targetingArmyId
                    ? 'Hedef eyaleti seçmek için haritaya tıklayın'
                    : (() => {
                        const activeObj = gameState.armies[(selectedArmyId || armedArmyId)!];
                        return activeObj
                          ? `${activeObj.name} · ${getArmyTotal(activeObj.units)}K — Kendi, müttefik veya düşman şehrine tıklayarak yürütün`
                          : '';
                      })()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTargetingArmyId(null);
                    setSelectedArmyId(null);
                    setArmedArmyId(null);
                  }}
                  className="px-2.5 py-1 rounded-[5px] bg-[var(--bg-2)] border border-[var(--line)] hover:border-[var(--gold)] text-[var(--text-1)] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Seçimi Kaldır
                </button>
              </div>
            )}

          {/* Top-Right Non-Blocking Important Event Cards (Önemli, 25s auto-expiry -> Olaylar inbox) */}
          {!showNotifs && (
            <ImportantEventCardStack
              cards={importantCards.filter(
                (c) =>
                  c.event.instanceId !== openModalEventId &&
                  !deferredInboxEventIds.includes(c.event.instanceId)
              )}
              onOpenCard={(ev) => {
                setOpenModalEventId(ev.instanceId);
              }}
              onMoveToInbox={(instanceId) => {
                setDeferredInboxEventIds((prev) =>
                  prev.includes(instanceId) ? prev : [...prev, instanceId]
                );
              }}
            />
          )}

          {/* Bottom-Right Non-Blocking Aggregated Info Toasts (4-6s) */}
          <ToastStack
            toasts={toasts}
            onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
            onSuppress={(suppressId, toastId) => {
              updateSettings({
                ...userSettings,
                suppressedEventKeys: [...userSettings.suppressedEventKeys, suppressId],
              });
              setToasts((prev) => prev.filter((t) => t.id !== toastId));
            }}
          />

          {/* Subtle Hover Province Readout (shows city buildings without cluttering map) */}
          {hoveredProvinceId && !activePanel && (() => {
            const mp = activeMapData.provinces.find((p) => p.id === hoveredProvinceId);
            const ps = gameState.provinces[hoveredProvinceId];
            if (!mp || !ps) return null;
            const ownerDisp = getCountryDisplay(gameState, ps.controllerId);
            const isOccupied = ps.controllerId !== ps.ownerId;
            const legalDisp = isOccupied ? getCountryDisplay(gameState, ps.ownerId) : null;
            return (
              <div className="pointer-events-none fixed bottom-3 right-16 z-20 px-3.5 py-2 rounded-[7px] cmd-bar text-xs text-[var(--text-1)] flex items-center gap-2.5">
                <span className="font-bold text-[var(--text-1)]">{getProvinceDisplayName(gameState, mp)}</span>
                {isOccupied && legalDisp ? (
                  <span className="text-[var(--warn)]">
                    · Sahip: {legalDisp.name} · İşgalci: {ownerDisp.name} (Direniş %{Math.round(ps.resistance || 0)})
                  </span>
                ) : (
                  <span className="text-[var(--text-2)]">· {ownerDisp.name}</span>
                )}
                <span className="font-mono-num text-[var(--gold-hi)]">
                  · Fabrika {ps.buildings.factory} · Üs {ps.buildings.military_base} · Hava {ps.buildings.airbase}
                  {mp.isPort ? ` · Liman ${ps.buildings.port}` : ''}
                </span>
              </div>
            );
          })()}

          {/* Olay Merkezi (Inbox: Bekleyenler / Geçmiş / Süresi Dolanlar) */}
          {showNotifs && (
            <EventCenterModal
              state={gameState}
              scenarioId={gameState.scenarioId}
              pendingEvents={pendingPlayerEvents}
              pendingPeaceOffers={pendingPlayerPeaceOffers}
              notifications={gameState.notifications}
              expiredEvents={expiredEvents}
              onOpenEvent={(ev) => {
                setShowNotifs(false);
                setOpenModalEventId(ev.instanceId);
              }}
              onOpenPeaceOffer={(offer) => {
                setShowNotifs(false);
                setPeaceTargetId(offer.fromCountryId);
              }}
              onClose={() => setShowNotifs(false)}
            />
          )}

          {/* Bildirim & Animasyon Ayarları Modal */}
          {showSettings && (
            <SettingsModal
              settings={userSettings}
              onChange={updateSettings}
              onClose={() => setShowSettings(false)}
            />
          )}

          {/* Active Strategy Panels (Mutually Exclusive) */}
          {playerCountryId && activePanel === 'army' && (
            <ArmyPanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'research' && (
            <ResearchPanel
              state={gameState}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'economy' && (
            <EconomyPanel
              state={gameState}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'government' && (
            <GovernmentPanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'diplomacy' && (
            <DiplomacyPanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onOpenPeaceModal={(tid) => {
                setActivePanel(null);
                setPeaceTargetId(tid);
              }}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'production' && (
            <ProductionPanel
              state={gameState}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onNavigatePanel={(p) => openMainPanel(p)}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'air' && (
            <AirForcePanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'navy' && (
            <NavyPanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'intel' && (
            <IntelPanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setActivePanel(null)}
            />
          )}

          {activePanel === 'battles' && (
            <BattlesPanel
              state={gameState}
              mapData={activeMapData}
              onSelectBattle={(bid) => openBattleModal(bid)}
              onSelectReport={(entry) => {
                setActivePanel(null);
                setSelectedReportEntry(entry);
              }}
              onClose={() => setActivePanel(null)}
            />
          )}

          {activePanel === 'leaderboard' && (
            <LeaderboardPanel
              state={gameState}
              mapData={activeMapData}
              onClose={() => setActivePanel(null)}
            />
          )}

          {playerCountryId && activePanel === 'objectives' && (
            <ObjectivesPanel
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              persistedAchievementIds={persistedAchievements}
              onClose={() => setActivePanel(null)}
            />
          )}

          {/* Province Inspector Drawer */}
          {selectedProvinceId && !activePanel && (
            <ProvinceDrawer
              provinceId={selectedProvinceId}
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              selectedArmyId={armedArmyId || selectedArmyId}
              onMarchSelectedArmy={(targetProvId) => {
                const aid = armedArmyId || selectedArmyId;
                if (aid) issueArmyMarch(aid, targetProvId);
              }}
              onAction={sendAction}
              onSelectArmy={(aid) => {
                setArmedArmyId(aid);
                openArmyModal(aid);
              }}
              onClose={() => setSelectedProvinceId(null)}
            />
          )}

          {/* Army Detail Modal */}
          {selectedArmyId && gameState.armies[selectedArmyId] && (
            <ArmyDetailModal
              armyId={selectedArmyId}
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              isTargeting={targetingArmyId === selectedArmyId}
              onStartTargeting={(aid) => setTargetingArmyId(aid)}
              onCancelTargeting={() => setTargetingArmyId(null)}
              onAction={sendAction}
              onClose={() => {
                setSelectedArmyId(null);
                setTargetingArmyId(null);
              }}
            />
          )}

          {/* Active Battle Modal */}
          {selectedBattleId && gameState.battles[selectedBattleId] && (
            <BattleModal
              battleId={selectedBattleId}
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              onAction={sendAction}
              onClose={() => setSelectedBattleId(null)}
            />
          )}

          {/* Post-Battle Report Summary Card */}
          {selectedReportEntry && (
            <BattleReportModal
              entry={selectedReportEntry}
              state={gameState}
              onClose={() => setSelectedReportEntry(null)}
            />
          )}

          {/* Peace Treaty Negotiation Modal */}
          {playerCountryId && peaceTargetId && gameState.countries[peaceTargetId] && (
            <PeaceTreatyModal
              state={gameState}
              mapData={activeMapData}
              playerCountryId={playerCountryId}
              targetCountryId={peaceTargetId}
              onSubmit={(terms) =>
                sendAction({
                  type: 'SEND_PEACE_OFFER',
                  targetCountryId: peaceTargetId,
                  terms,
                })
              }
              onClose={() => setPeaceTargetId(null)}
            />
          )}

          {/* Incoming Peace Offer / AI Counter-Offer Prompt (respects interaction lock & 450ms button protection) */}
          {playerCountryId &&
            !isPlayerBusyOnMap() &&
            (() => {
              const incomingOffer = (gameState.peaceOffers || []).find(
                (o) => o.toCountryId === playerCountryId
              );
              if (!incomingOffer) return null;
              const senderName = getCountryDisplay(gameState, incomingOffer.fromCountryId).name;
              const tType = incomingOffer.terms.treatyType || 'negotiated';
              const treatyTitle =
                tType === 'white_peace'
                  ? 'Beyaz Barış'
                  : tType === 'ceasefire'
                  ? 'Ateşkes'
                  : tType === 'surrender'
                  ? 'Teslimiyet'
                  : incomingOffer.isCounterOffer
                  ? 'Karşı Teklif'
                  : 'Barış Teklifi';
              return (
                <div className="animate-panel-in fixed bottom-24 right-5 z-50 w-[390px] max-w-[calc(100vw-2rem)] p-4 rounded-[8px] cmd-panel ops-grid-bg border border-[var(--line-gold)] space-y-3 text-[13px]">
                  <div className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[var(--gold-hi)] border-b border-[var(--line)] pb-2">
                    {treatyTitle}: {senderName}
                  </div>
                  {incomingOffer.note && (
                    <div className="text-xs text-[var(--text-2)] leading-snug">{incomingOffer.note}</div>
                  )}
                  <div className="divide-y divide-[var(--line)]/70 text-[var(--text-1)]">
                    {incomingOffer.terms.demandProvinceIds.length > 0 && (
                      <div className="py-1.5 flex justify-between">
                        <span className="text-[var(--text-2)]">
                          {incomingOffer.isCounterOffer ? 'Alınacak Toprak' : 'İstenen Toprak'}
                        </span>
                        <span className="font-mono-num font-semibold">
                          {incomingOffer.terms.demandProvinceIds.length} eyalet
                        </span>
                      </div>
                    )}
                    {incomingOffer.terms.cedeProvinceIds.length > 0 && (
                      <div className="py-1.5 flex justify-between">
                        <span className="text-[var(--text-2)]">Verilen Toprak</span>
                        <span className="font-mono-num font-semibold">
                          {incomingOffer.terms.cedeProvinceIds.length} eyalet
                        </span>
                      </div>
                    )}
                    {incomingOffer.terms.vassalizeTarget && (
                      <div className="py-1.5 text-[var(--bad)] font-semibold">
                        Vasallaştırma şartı içeriyor
                      </div>
                    )}
                    {incomingOffer.terms.becomeVassal && (
                      <div className="py-1.5 text-[var(--ok)] font-semibold">
                        Rakip vasalınız olmayı kabul ediyor
                      </div>
                    )}
                    {(incomingOffer.terms.reparationsPct || 0) > 0 && (
                      <div className="py-1.5 flex justify-between">
                        <span className="text-[var(--text-2)]">Savaş Tazminatı (60g)</span>
                        <span className="font-mono-num text-[var(--gold-hi)] font-semibold">
                          %{incomingOffer.terms.reparationsPct} günlük gelir
                        </span>
                      </div>
                    )}
                    {incomingOffer.terms.demilitarizeTarget && (
                      <div className="py-1.5 text-[var(--warn)] font-semibold">
                        Silahsızlanma şartı (45 gün)
                      </div>
                    )}
                    {incomingOffer.terms.changeRegime && (
                      <div className="py-1.5 text-[var(--warn)] font-semibold">
                        Rejim değişikliği şartı
                      </div>
                    )}
                    {incomingOffer.terms.baseRights && (
                      <div className="py-1.5 text-[var(--info)]">
                        Askerî üs ve geçiş hakkı (60g)
                      </div>
                    )}
                    {incomingOffer.terms.tradeTerms && (
                      <div className="py-1.5 text-[var(--info)]">
                        Zorunlu ticaret şartları (60g)
                      </div>
                    )}
                    {incomingOffer.terms.demandMoney > 0 && (
                      <div className="py-1.5 flex justify-between">
                        <span className="text-[var(--text-2)]">Peşin Tazminat</span>
                        <span className="font-mono-num font-semibold">
                          {formatCompact(incomingOffer.terms.demandMoney)}
                        </span>
                      </div>
                    )}
                    {incomingOffer.terms.demandManpower > 0 && (
                      <div className="py-1.5 flex justify-between">
                        <span className="text-[var(--text-2)]">İnsangücü</span>
                        <span className="font-mono-num font-semibold">
                          {formatCompact(incomingOffer.terms.demandManpower)}
                        </span>
                      </div>
                    )}
                    {incomingOffer.terms.truceDays && (
                      <div className="py-1.5 flex justify-between">
                        <span className="text-[var(--text-2)]">Ateşkes Süresi</span>
                        <span className="font-mono-num font-semibold">
                          {incomingOffer.terms.truceDays} gün
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={peaceButtonsLocked}
                      onClick={() => {
                        sendAction({ type: 'RESPOND_PEACE_OFFER', offerId: incomingOffer.id, accept: true });
                        pushToastItem({ title: 'Barış teklifi kabul edildi', category: 'confirm' }, true);
                      }}
                      className="py-2 rounded-[6px] bg-[var(--gold)] hover:bg-[var(--gold-hi)] text-[#0A0E14] font-bold transition-colors ui-btn-feedback disabled:opacity-65 cursor-pointer"
                    >
                      Kabul Et
                    </button>
                    <button
                      type="button"
                      disabled={peaceButtonsLocked}
                      onClick={() =>
                        sendAction({ type: 'RESPOND_PEACE_OFFER', offerId: incomingOffer.id, accept: false })
                      }
                      className="py-2 rounded-[6px] bg-[#7F232C] hover:bg-[#9B2B36] border border-[#E5645B]/55 text-[#EEF1F6] font-bold transition-colors ui-btn-feedback disabled:opacity-65 cursor-pointer"
                    >
                      Reddet
                    </button>
                  </div>
                </div>
              );
            })()}

          {/* Bottom-Left World News Live Ticker */}
          <WorldNewsWidget
            news={gameState.worldNews || []}
            scenarioId={gameState.scenarioId}
            activePanel={activePanel}
            state={gameState}
            onFocusCountry={(cid) => {
              const cap = getCountryDisplay(gameState, cid).capitalProvinceId;
              if (cap) sceneRef.current?.focusProvince(cap);
            }}
          />

          {/* Dynamic Event Decision Modal (1-at-a-time paced queue / player-opened from card/inbox) */}
          {playerCountryId &&
            !gameState.victory &&
            openModalEventId &&
            (() => {
              const activeEvent = (gameState.activeEvents || []).find(
                (ev) => ev.instanceId === openModalEventId && ev.countryId === playerCountryId
              );
              if (!activeEvent) return null;
              return (
                <EventModal
                  event={activeEvent}
                  scenarioId={gameState.scenarioId}
                  state={gameState}
                  onResolve={(instanceId, choiceId) => closeEvent(instanceId, choiceId)}
                />
              );
            })()}

          {/* Victory / Game End Modal */}
          {gameState.victory && (
            <VictoryModal
              victory={gameState.victory}
              scenarioId={gameState.scenarioId}
              onReturnToMenu={handleExitToMenu}
            />
          )}

          {/* Beginner Interactive Tutorial */}
          {showTutorial && (
            <TutorialOverlay
              onClose={() => setShowTutorial(false)}
              onOpenPanel={(panel) => {
                setShowTutorial(false);
                openMainPanel(panel);
              }}
              onFocusCapital={() => {
                setShowTutorial(false);
                if (playerCountryId) {
                  const cap = getCountryDisplay(gameState, playerCountryId).capitalProvinceId;
                  if (cap) {
                    sceneRef.current?.focusProvince(cap);
                    openProvinceDrawer(cap);
                  }
                }
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
