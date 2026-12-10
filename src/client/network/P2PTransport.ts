import { Peer, type DataConnection } from 'peerjs';
import type {
  ClientAction,
  DifficultyLevel,
  GameState,
  HistoricalMode,
  MapDataStatic,
  MapId,
  RoomLobbyState,
  RoomPlayer,
  ScenarioId,
} from '../../shared/types.ts';
import {
  applyClientAction,
  applyPauseAction,
  clearOrphanSystemPauses,
  createInitialGameState,
  hydrateGameState,
  tickGameDay,
} from '../../../server/engine/GameEngine.ts';

const PEER_PREFIX = 'ec1939-';
const LOCAL_SAVES_KEY = 'ec1939_local_saves_v1';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export interface LocalSaveRecord {
  slotId: string;
  slotName: string;
  savedAt: string;
  day: number;
  mapId?: MapId;
  scenarioId: string;
  humanCountryIds: string[];
  mode: 'singleplayer' | 'multiplayer';
  state: GameState;
}

export function generateP2PRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function listLocalSaves(): LocalSaveRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_SAVES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSlot(slotId: string, slotName: string, state: GameState): void {
  try {
    const saves = listLocalSaves().filter((s) => s.slotId !== slotId);
    const humanCountryIds = Object.values(state.countries)
      .filter((c) => c.isHuman)
      .map((c) => c.id);
    const rec: LocalSaveRecord = {
      slotId,
      slotName,
      savedAt: new Date().toISOString(),
      day: state.day,
      mapId: state.mapId || 'europe',
      scenarioId: state.scenarioId,
      humanCountryIds,
      mode: state.mode,
      state: structuredClone(state),
    };
    saves.unshift(rec);
    // Keep up to 6 browser slots cleanly within localStorage limits
    if (saves.length > 6) saves.length = 6;
    localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(saves));
  } catch {
    // ignore quota errors
  }
}

export function deleteLocalSave(slotId: string): void {
  try {
    const filtered = listLocalSaves().filter((s) => s.slotId !== slotId);
    localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
}

export function getLocalSave(slotId: string): LocalSaveRecord | undefined {
  return listLocalSaves().find((s) => s.slotId === slotId);
}

export interface TransportCallbacks {
  onSync?: (lobby: RoomLobbyState, state: GameState | null) => void;
  onError?: (message: string) => void;
  onSaveConfirmed?: (slotName: string) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export interface P2PClientTransport {
  sendAction: (action: ClientAction) => void;
  disconnect: () => void;
  readonly isP2P: boolean;
  readonly isP2PHost: boolean;
}

function encodePacket(payload: unknown): string {
  return JSON.stringify(payload);
}

function decodePacket(raw: unknown): Record<string, unknown> | null {
  try {
    if (typeof raw === 'string') return JSON.parse(raw);
    if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
    return null;
  } catch {
    return null;
  }
}

export class P2PHostController implements P2PClientTransport {
  readonly isP2P: boolean;
  readonly isP2PHost = true;

  private peer: Peer | null = null;
  private conns = new Map<string, DataConnection>();
  private tickTimer: number | null = null;
  private destroyed = false;

  private lobby: RoomLobbyState;
  private state: GameState | null;
  private maps: Record<MapId, MapDataStatic>;
  private hostPlayerId: string;
  private callbacks: TransportCallbacks;

  constructor(params: {
    mode: 'singleplayer' | 'multiplayer';
    enableNetworkP2P: boolean;
    playerId: string;
    playerName: string;
    mapId?: MapId;
    scenarioId: ScenarioId;
    historicalMode?: HistoricalMode;
    difficulty: DifficultyLevel;
    victoryThreshold: 75 | 80;
    maxHumanPlayers: number;
    countryId?: string | null;
    loadedState?: GameState;
    maps: Record<MapId, MapDataStatic>;
    callbacks: TransportCallbacks;
  }) {
    this.isP2P = params.enableNetworkP2P;
    this.hostPlayerId = params.playerId;
    this.maps = params.maps;
    this.callbacks = params.callbacks;

    const roomCode = generateP2PRoomCode();
    const roomId = `p2p_${Date.now()}_${roomCode}`;

    const hostPlayer: RoomPlayer = {
      playerId: params.playerId,
      name: params.playerName || 'Başkomutan',
      countryId: params.countryId || null,
      ready: params.mode === 'singleplayer',
      connected: true,
      isHost: true,
    };

    const resolvedMapId: MapId = params.loadedState?.mapId || params.mapId || 'europe';
    const activeMap = this.maps[resolvedMapId] || this.maps.europe;

    this.state = params.loadedState ? hydrateGameState(structuredClone(params.loadedState), activeMap) : null;
    if (this.state) {
      this.state.roomId = roomId;
      this.state.mode = params.mode;
      const preferredCid =
        params.countryId && this.state.countries[params.countryId]
          ? params.countryId
          : Object.values(this.state.countries).find((c) => c.isHuman)?.id || null;
      for (const c of Object.values(this.state.countries)) {
        if (c.id === preferredCid) {
          c.isHuman = true;
          c.playerId = params.playerId;
        } else {
          c.isHuman = false;
          c.playerId = null;
        }
      }
      if (preferredCid) {
        hostPlayer.countryId = preferredCid;
      }
    }

    this.lobby = {
      roomId,
      roomCode,
      mapId: resolvedMapId,
      mode: params.mode,
      status: this.state ? 'playing' : 'lobby',
      maxHumanPlayers: params.maxHumanPlayers,
      scenarioId: this.state?.scenarioId || params.scenarioId,
      historicalMode: this.state?.historicalMode || params.historicalMode || 'flexible',
      difficulty: this.state?.difficulty || params.difficulty,
      victoryThreshold: this.state?.victoryThreshold || params.victoryThreshold,
      players: [hostPlayer],
    };

    if (params.enableNetworkP2P) {
      this.initPeer(roomCode, 0);
    } else {
      this.callbacks.onConnectionChange?.(true);
      this.broadcastSync();
      if (this.state) {
        this.scheduleNextTick();
      }
    }
  }

  private initPeer(roomCode: string, attempt: number) {
    if (this.destroyed) return;
    this.lobby.roomCode = roomCode;
    const peer = new Peer(`${PEER_PREFIX}${roomCode}`, {
      config: { iceServers: ICE_SERVERS },
      debug: 0,
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onConnectionChange?.(true);
      this.broadcastSync();
      if (this.state) {
        this.scheduleNextTick();
      }
    });

    peer.on('disconnected', () => {
      if (!this.destroyed && this.peer && !this.peer.destroyed) {
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
    });

    peer.on('connection', (conn) => {
      this.attachIncomingConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      if (err.type === 'unavailable-id' && attempt < 3) {
        peer.destroy();
        this.initPeer(generateP2PRoomCode(), attempt + 1);
        return;
      }
      this.callbacks.onError?.(
        `P2P sunucu hatası (${err.type || 'bağlantı'}). İnternet bağlantınızı kontrol edin.`
      );
      this.callbacks.onConnectionChange?.(false);
    });
  }

  private attachIncomingConnection(conn: DataConnection) {
    let boundPlayerId: string | null = null;

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      const msg = decodePacket(raw);
      if (!msg) return;

      if (msg.type === 'JOIN_ROOM') {
        const pid = String(msg.playerId || '');
        const pname = String(msg.playerName || 'Komutan');
        if (!pid) return;

        const existing = this.lobby.players.find((p) => p.playerId === pid);
        if (existing) {
          existing.connected = true;
          if (pname) existing.name = pname;
          if (this.state && existing.countryId && this.state.countries[existing.countryId]) {
            this.state.countries[existing.countryId].isHuman = true;
            this.state.countries[existing.countryId].playerId = pid;
          }
        } else {
          if (this.lobby.status !== 'lobby') {
            conn.send(
              encodePacket({
                type: 'ERROR',
                message: 'Bu P2P oyuna katılım süresi dolmuş (oyun zaten başladı).',
              })
            );
            return;
          }
          if (this.lobby.players.length >= this.lobby.maxHumanPlayers) {
            conn.send(
              encodePacket({
                type: 'ERROR',
                message: `P2P oda dolu (Maksimum ${this.lobby.maxHumanPlayers} oyuncu).`,
              })
            );
            return;
          }
          this.lobby.players.push({
            playerId: pid,
            name: pname || `Oyuncu ${this.lobby.players.length + 1}`,
            countryId: null,
            ready: false,
            connected: true,
            isHost: false,
          });
        }

        boundPlayerId = pid;
        this.conns.set(pid, conn);
        this.broadcastSync();
        return;
      }

      if (msg.type === 'ACTION' && boundPlayerId && msg.action) {
        this.handleAction(boundPlayerId, msg.action as ClientAction);
      }
    });

    conn.on('close', () => {
      if (!boundPlayerId) return;
      const current = this.conns.get(boundPlayerId);
      if (current === conn) {
        this.conns.delete(boundPlayerId);
        const p = this.lobby.players.find((pl) => pl.playerId === boundPlayerId);
        if (p) {
          p.connected = false;
          this.broadcastSync();
        }
      }
    });
  }

  sendAction(action: ClientAction): void {
    this.handleAction(this.hostPlayerId, action);
  }

  private handleAction(playerId: string, action: ClientAction) {
    if (this.destroyed) return;
    const player = this.lobby.players.find((p) => p.playerId === playerId);
    if (!player) return;

    if (action.type === 'SELECT_COUNTRY') {
      if (this.lobby.status !== 'lobby') return;
      const taken = this.lobby.players.some(
        (p) => p.playerId !== playerId && p.countryId === action.countryId
      );
      if (taken) {
        this.sendToPlayer(playerId, {
          type: 'ERROR',
          message: 'Bu ülke başka bir oyuncu tarafından seçilmiş.',
        });
        return;
      }
      player.countryId = action.countryId;
      this.broadcastSync();
      return;
    }

    if (action.type === 'TOGGLE_READY') {
      if (this.lobby.status !== 'lobby') return;
      player.ready = !player.ready;
      this.broadcastSync();
      return;
    }

    if (action.type === 'UPDATE_SETTINGS') {
      if (!player.isHost || this.lobby.status !== 'lobby') return;
      if (action.mapId) {
        this.lobby.mapId = action.mapId;
        const activeMap = this.maps[action.mapId] || this.maps.europe;
        const validSet = new Set(activeMap.provinces.map((p) => p.countryId));
        for (const pl of this.lobby.players) {
          if (pl.countryId && !validSet.has(pl.countryId)) {
            pl.countryId = null;
            pl.ready = false;
          }
        }
      }
      if (action.scenarioId) this.lobby.scenarioId = action.scenarioId;
      if (action.historicalMode) this.lobby.historicalMode = action.historicalMode;
      if (action.difficulty) this.lobby.difficulty = action.difficulty;
      if (action.victoryThreshold) this.lobby.victoryThreshold = action.victoryThreshold;
      if (
        action.maxHumanPlayers &&
        action.maxHumanPlayers >= 2 &&
        action.maxHumanPlayers <= 16
      ) {
        this.lobby.maxHumanPlayers = action.maxHumanPlayers;
      }
      this.broadcastSync();
      return;
    }

    if (action.type === 'START_GAME') {
      if (!player.isHost || this.lobby.status !== 'lobby') return;
      const missingCountry = this.lobby.players.some((p) => !p.countryId);
      if (missingCountry) {
        this.sendToPlayer(playerId, {
          type: 'ERROR',
          message: 'Başlamak için tüm oyuncular bir ülke seçmelidir.',
        });
        return;
      }
      const humanAssignments: Record<string, string> = {};
      for (const p of this.lobby.players) {
        if (p.countryId) humanAssignments[p.countryId] = p.playerId;
      }
      const activeMap = this.maps[this.lobby.mapId] || this.maps.europe;
      this.state = createInitialGameState({
        roomId: this.lobby.roomId,
        mode: this.lobby.mode,
        scenarioId: this.lobby.scenarioId,
        historicalMode: this.lobby.historicalMode,
        difficulty: this.lobby.difficulty,
        victoryThreshold: this.lobby.victoryThreshold,
        humanAssignments,
        mapData: activeMap,
      });
      this.lobby.status = 'playing';
      this.broadcastSync();
      this.scheduleNextTick();
      return;
    }

    const state = this.state;
    if (!state) return;

    if (action.type === 'SET_PAUSE') {
      if (this.lobby.mode === 'multiplayer' && !player.isHost) return;
      applyPauseAction(state, action);
      this.broadcastSync();
      return;
    }

    if (action.type === 'SET_SPEED') {
      if (this.lobby.mode === 'multiplayer' && !player.isHost) return;
      state.speed = action.speed;
      this.broadcastSync();
      this.scheduleNextTick();
      return;
    }

    if (action.type === 'SAVE_GAME') {
      const slotId = `local_${this.lobby.mode}_${player.countryId || 'game'}_${Date.now()}`;
      saveLocalSlot(slotId, action.slotName, state);
      this.sendToPlayer(playerId, {
        type: 'SAVE_CONFIRMED',
        slotName: action.slotName,
      });
      return;
    }

    if (action.type === 'SURRENDER_TO_AI') {
      if (player.countryId && state.countries[player.countryId]) {
        state.countries[player.countryId].isHuman = false;
        state.countries[player.countryId].playerId = null;
      }
      player.countryId = null;
      this.broadcastSync();
      return;
    }

    if (!player.countryId) return;
    const activeMap = this.maps[this.lobby.mapId] || this.maps.europe;
    try {
      applyClientAction(state, activeMap, player.countryId, action);
    } catch (err) {
      console.error(`[P2PHost] Action ${action.type} failed:`, err);
      this.sendToPlayer(playerId, {
        type: 'ERROR',
        message: 'İşlem uygulanırken beklenmeyen bir hata oluştu.',
      });
    }
    this.broadcastSync();
  }

  private scheduleNextTick() {
    if (this.tickTimer !== null) {
      window.clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.destroyed || !this.state || this.state.victory) return;

    const delay =
      this.state.speed === 4 ? 250 : this.state.speed === 2 ? 500 : 1000;

    this.tickTimer = window.setTimeout(() => {
      if (this.destroyed || !this.state) return;
      try {
        if (this.state.paused && clearOrphanSystemPauses(this.state)) {
          this.broadcastSync();
        }
        if (!this.state.paused && !this.state.victory) {
          const activeMap = this.maps[this.lobby.mapId] || this.maps.europe;
          tickGameDay(this.state, activeMap);
          if (this.state.day > 0 && this.state.day % 30 === 0) {
            saveLocalSlot(
              `local_autosave_${this.lobby.roomCode}`,
              `Otomatik Kayıt (${this.lobby.roomCode}) - Gün ${this.state.day}`,
              this.state
            );
          }
          if (this.state.victory) {
            this.lobby.status = 'finished';
          }
          this.broadcastSync();
        }
      } catch (err) {
        console.error('[P2PHost] tickGameDay error:', err);
      } finally {
        this.scheduleNextTick();
      }
    }, delay);
  }

  private sendToPlayer(playerId: string, payload: Record<string, unknown>) {
    if (playerId === this.hostPlayerId) {
      if (payload.type === 'ERROR') {
        this.callbacks.onError?.(String(payload.message || 'Hata'));
      } else if (payload.type === 'SAVE_CONFIRMED') {
        this.callbacks.onSaveConfirmed?.(String(payload.slotName || 'Kayıt'));
      }
      return;
    }
    const conn = this.conns.get(playerId);
    if (conn && conn.open) {
      conn.send(encodePacket(payload));
    }
  }

  private broadcastSync() {
    if (this.destroyed) return;
    const lobbyCopy = structuredClone(this.lobby);
    const stateCopy = this.state ? structuredClone(this.state) : null;
    this.callbacks.onSync?.(lobbyCopy, stateCopy);

    if (this.conns.size > 0) {
      const encoded = encodePacket({
        type: 'ROOM_SYNC',
        lobby: lobbyCopy,
        state: stateCopy,
      });
      for (const conn of this.conns.values()) {
        if (conn.open) {
          conn.send(encoded);
        }
      }
    }
  }

  disconnect(): void {
    this.destroyed = true;
    if (this.tickTimer !== null) {
      window.clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
    for (const conn of this.conns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.conns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.callbacks.onConnectionChange?.(false);
  }
}

export class P2PGuestController implements P2PClientTransport {
  readonly isP2P = true;
  readonly isP2PHost = false;

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private connectTimeout: number | null = null;
  private retryTimer: number | null = null;
  private gotFirstSync = false;
  private destroyed = false;
  private callbacks: TransportCallbacks;

  constructor(params: {
    roomCode: string;
    playerId: string;
    playerName: string;
    callbacks: TransportCallbacks;
  }) {
    this.callbacks = params.callbacks;
    const cleanCode = params.roomCode.trim().toUpperCase().replace(/^EC1939-/i, '');

    const peer = new Peer({
      config: { iceServers: ICE_SERVERS },
      debug: 0,
    });
    this.peer = peer;

    this.connectTimeout = window.setTimeout(() => {
      if (!this.destroyed && !this.gotFirstSync) {
        this.callbacks.onError?.(
          `P2P odaya (${cleanCode}) ulaşılamadı. Kurucunun oyunu açık tuttuğundan ve kodun doğru olduğundan emin olun.`
        );
        this.callbacks.onConnectionChange?.(false);
      }
    }, 15_000);

    peer.on('open', () => {
      if (this.destroyed) return;
      const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
        reliable: true,
      });
      this.conn = conn;

      const sendJoin = () => {
        if (this.destroyed || !conn.open) return;
        conn.send(
          encodePacket({
            type: 'JOIN_ROOM',
            roomCode: cleanCode,
            playerId: params.playerId,
            playerName: params.playerName,
          })
        );
      };

      conn.on('open', () => {
        if (this.destroyed) return;
        this.callbacks.onConnectionChange?.(true);
        sendJoin();
        this.retryTimer = window.setInterval(() => {
          if (this.gotFirstSync || this.destroyed) {
            if (this.retryTimer !== null) {
              window.clearInterval(this.retryTimer);
              this.retryTimer = null;
            }
            return;
          }
          sendJoin();
        }, 1200);
      });

      conn.on('data', (raw) => {
        if (this.destroyed) return;
        const msg = decodePacket(raw);
        if (!msg) return;
        if (msg.type === 'ROOM_SYNC') {
          this.gotFirstSync = true;
          if (this.connectTimeout !== null) {
            window.clearTimeout(this.connectTimeout);
            this.connectTimeout = null;
          }
          if (this.retryTimer !== null) {
            window.clearInterval(this.retryTimer);
            this.retryTimer = null;
          }
          this.callbacks.onSync?.(
            msg.lobby as RoomLobbyState,
            (msg.state as GameState | null) || null
          );
        } else if (msg.type === 'ERROR') {
          this.callbacks.onError?.(String(msg.message || 'Bağlantı hatası'));
        } else if (msg.type === 'SAVE_CONFIRMED') {
          this.callbacks.onSaveConfirmed?.(String(msg.slotName || 'Kayıt'));
        }
      });

      conn.on('close', () => {
        if (this.destroyed) return;
        this.callbacks.onConnectionChange?.(false);
        this.callbacks.onError?.('P2P kurucu ile bağlantı kesildi.');
      });

      conn.on('error', () => {
        if (this.destroyed) return;
        this.callbacks.onConnectionChange?.(false);
      });
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      if (this.connectTimeout !== null) {
        window.clearTimeout(this.connectTimeout);
        this.connectTimeout = null;
      }
      if (err.type === 'peer-unavailable') {
        this.callbacks.onError?.(
          `P2P oda bulunamadı (${cleanCode}). Kurucunun lobi ekranında olduğundan emin olun.`
        );
      } else {
        this.callbacks.onError?.(
          `P2P bağlantı hatası (${err.type || 'ağ'}).`
        );
      }
      this.callbacks.onConnectionChange?.(false);
    });
  }

  sendAction(action: ClientAction): void {
    if (this.conn && this.conn.open) {
      this.conn.send(encodePacket({ type: 'ACTION', action }));
    }
  }

  disconnect(): void {
    this.destroyed = true;
    if (this.connectTimeout !== null) {
      window.clearTimeout(this.connectTimeout);
      this.connectTimeout = null;
    }
    if (this.retryTimer !== null) {
      window.clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.callbacks.onConnectionChange?.(false);
  }
}
