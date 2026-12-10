import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Compass,
  Copy,
  Factory,
  FolderOpen,
  Globe,
  MapPin,
  Play,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DifficultyLevel,
  HistoricalMode,
  MapId,
  MapProvinceStatic,
  PowerBreakdown,
  RegionGroup,
  RoomLobbyState,
  ScenarioId,
} from '../../shared/types.ts';
import { COUNTRIES, COUNTRY_LIST } from '../../shared/data/countries.ts';
import { SCENARIOS } from '../../shared/data/scenarios.ts';
import { IDEOLOGY_DETAILS } from '../../shared/data/focusTree.ts';
import { getCommandersForCountry } from '../../shared/data/commanders.ts';
import {
  computeLobbyPowerBreakdown,
  formatCompact,
  getCountryDisplay,
  STARTING_FORCES_1939,
} from '../../shared/utils/gameHelpers.ts';
import { CountryFlag } from './CountryFlag.tsx';
import { CommanderPortrait } from './CommanderPortrait.tsx';
import { deleteSaveApi, listSavesApi, type SaveMetaItem } from '../network/GameClient.ts';
import { ActionButton, BadgeChip, EmptyState, SurfaceCard, TabStrip, Tooltip } from './ui/index.ts';

interface TitleLobbyScreenProps {
  lobby: RoomLobbyState | null;
  playerId: string;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  selectedMapId: MapId;
  onChangeMapId: (mapId: MapId) => void;
  mapProvinces?: MapProvinceStatic[];
  availableCountryIds: Set<string>;
  selectedLobbyCountryId: string;
  onSelectLobbyCountryId: (cid: string) => void;
  lobbyScenarioId: ScenarioId;
  onChangeScenarioId: (sid: ScenarioId) => void;
  connected?: boolean;
  transportMode?: 'ws' | 'p2p' | 'local';
  isJoiningP2P?: boolean;
  onStartSingleplayer: (opts: {
    mapId: MapId;
    countryId: string;
    scenarioId: ScenarioId;
    historicalMode?: HistoricalMode;
    difficulty: DifficultyLevel;
    victoryThreshold: 75 | 80;
  }) => void;
  onCreateMultiplayerRoom: (opts: {
    mapId: MapId;
    scenarioId: ScenarioId;
    historicalMode?: HistoricalMode;
    difficulty: DifficultyLevel;
    victoryThreshold: 75 | 80;
    maxHumanPlayers: number;
    useServerWs?: boolean;
  }) => void;
  onJoinMultiplayerRoom: (code: string, useServerWs?: boolean) => void;
  onLoadSavedGame: (slotId: string) => void;
  onLobbySelectCountry: (countryId: string) => void;
  onLobbyToggleReady: () => void;
  onLobbyStartGame: () => void;
  onLobbyUpdateMap?: (mapId: MapId) => void;
  onLobbyUpdateHistoricalMode?: (mode: HistoricalMode) => void;
  onLeaveLobby: () => void;
  errorMessage: string | null;
}

const EUROPE_REGIONS: ('Tümü' | RegionGroup)[] = [
  'Tümü',
  'Avrupa',
  'Türkiye ve Kafkasya',
  'Orta Doğu',
  'Arap Yarımadası',
  'Kuzey Afrika',
];

const WORLD_REGIONS: ('Tümü' | RegionGroup)[] = [
  ...EUROPE_REGIONS,
  'Kuzey Amerika',
  'Güney Amerika',
  'Asya ve Pasifik',
  'Afrika',
];

const SCENARIO_CARDS: Array<{
  id: ScenarioId;
  title: string;
  era: string;
  badge: string;
  icon: React.ReactNode;
  accent: string;
  highlights: string[];
}> = [
  {
    id: '1939_alt',
    title: '1939 Alternatif Tarih',
    era: '1 Eylül 1939',
    badge: 'Özgür Denge',
    icon: <Compass className="w-4 h-4" />,
    accent: '#D4AF4F',
    highlights: ['Tüm ülkeler bağımsız', 'Açık diplomasi & ittifak', 'Dengeli başlangıç'],
  },
  {
    id: '1939_hist',
    title: '1939 Tarihsel Bloklar',
    era: '1 Eylül 1939',
    badge: 'II. Dünya Savaşı',
    icon: <Swords className="w-4 h-4" />,
    accent: '#E5645B',
    highlights: ['Tarihî cephe & olay zinciri', 'Mihver & Müttefik blokları', '1939–1945 kararları'],
  },
  {
    id: 'modern_2025',
    title: '2025 Modern Dünya',
    era: '1 Ocak 2025',
    badge: 'Güncel Çağ',
    icon: <Globe className="w-4 h-4" />,
    accent: '#5BA8F0',
    highlights: ['Güncel sınır & bayraklar', 'Modern lider & ittifaklar', 'Küresel güç yarışı'],
  },
];

interface CountryStartMetrics {
  provinces: number;
  factories: number;
  population: number;
  ports: number;
  powerScore: number;
  breakdown: PowerBreakdown;
  tierLabel: string;
  tierTone: 'gold' | 'info' | 'ok' | 'warn';
  strengths: string[];
  weaknesses: string[];
}

export const TitleLobbyScreen: React.FC<TitleLobbyScreenProps> = ({
  lobby,
  playerId,
  playerName,
  onChangePlayerName,
  selectedMapId,
  onChangeMapId,
  mapProvinces = [],
  availableCountryIds,
  selectedLobbyCountryId,
  onSelectLobbyCountryId,
  lobbyScenarioId,
  onChangeScenarioId,
  connected = false,
  transportMode = 'p2p',
  isJoiningP2P = false,
  onStartSingleplayer,
  onCreateMultiplayerRoom,
  onJoinMultiplayerRoom,
  onLoadSavedGame,
  onLobbySelectCountry,
  onLobbyToggleReady,
  onLobbyStartGame,
  onLobbyUpdateMap,
  onLobbyUpdateHistoricalMode,
  onLeaveLobby,
  errorMessage,
}) => {
  const [tab, setTab] = useState<'single' | 'multi' | 'saves'>('single');
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<'Tümü' | RegionGroup>('Tümü');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('normal');
  const [historicalMode, setHistoricalMode] = useState<HistoricalMode>('flexible');
  const [victoryThreshold, setVictoryThreshold] = useState<75 | 80>(75);
  const [maxHumanPlayers, setMaxHumanPlayers] = useState<number>(5);
  const [joinCode, setJoinCode] = useState('');
  const [useServerWs, setUseServerWs] = useState(false);
  const [saves, setSaves] = useState<SaveMetaItem[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  const effectiveMapId: MapId = lobby?.mapId || selectedMapId;
  const activeRegions = effectiveMapId === 'world' ? WORLD_REGIONS : EUROPE_REGIONS;

  useEffect(() => {
    if (!activeRegions.includes(regionFilter)) {
      setRegionFilter('Tümü');
    }
  }, [effectiveMapId, regionFilter, activeRegions]);

  useEffect(() => {
    if (tab === 'saves') {
      listSavesApi().then(setSaves);
    }
  }, [tab]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const p2pCode = params.get('p2p');
    const wsCode = params.get('room');
    if (p2pCode) {
      setTab('multi');
      setUseServerWs(false);
      setJoinCode(p2pCode.toUpperCase());
    } else if (wsCode) {
      setTab('multi');
      setUseServerWs(true);
      setJoinCode(wsCode.toUpperCase());
    }
  }, []);

  const effectiveScenarioId: ScenarioId = lobby?.scenarioId || lobbyScenarioId;
  const activeScenario = SCENARIOS[effectiveScenarioId] || SCENARIOS['1939_alt'];

  // Compute starting metrics for every country from the active map & scenario
  const countryMetricsMap = useMemo(() => {
    const map = new Map<string, CountryStartMetrics>();
    const overrides = activeScenario.provinceOwnerOverrides || {};
    const is1939 = effectiveScenarioId === '1939_hist' || effectiveScenarioId === '1939_alt';

    for (const p of mapProvinces) {
      const ownerId = overrides[p.id] || p.countryId;
      let cur = map.get(ownerId);
      if (!cur) {
        cur = {
          provinces: 0,
          factories: 0,
          population: 0,
          ports: 0,
          powerScore: 0,
          breakdown: {
            total: 0,
            army: 0,
            air: 0,
            navy: 0,
            industry: 0,
            tech: 0,
            readinessFactor: 0.75,
            tierLabel: 'Zorlu Başlangıç',
            tierTone: 'warn',
          },
          tierLabel: 'Küçük Devlet',
          tierTone: 'warn',
          strengths: [],
          weaknesses: [],
        };
        map.set(ownerId, cur);
      }
      cur.provinces += 1;
      cur.factories += p.baseFactories || 1;
      cur.population += p.basePop || 500;
      if (p.isPort) cur.ports += 1;
    }

    for (const [cid, cur] of map.entries()) {
      const cStatic = COUNTRIES[cid];
      const cIdeology =
        activeScenario.countryOverrides?.[cid]?.ideology ||
        activeScenario.ideologyOverrides?.[cid] ||
        cStatic?.ideology ||
        'democracy';
      const ideologyMod = IDEOLOGY_DETAILS[cIdeology];
      if (is1939 && STARTING_FORCES_1939.countries[cid]?.factoryTarget) {
        cur.factories = STARTING_FORCES_1939.countries[cid]!.factoryTarget!;
      }
      const breakdown = computeLobbyPowerBreakdown(cid, effectiveScenarioId, mapProvinces);
      cur.breakdown = breakdown;
      cur.powerScore = breakdown.total;
      cur.tierLabel = breakdown.tierLabel;
      cur.tierTone = breakdown.tierTone;

      const strengths: string[] = [];
      const weaknesses: string[] = [];
      if (cur.factories >= 12) strengths.push('Güçlü Sanayi Altyapısı');
      if (cur.provinces >= 6) strengths.push('Geniş Stratejik Derinlik');
      if (cur.ports >= 2) strengths.push('Çoklu Liman & Deniz Erişimi');
      else if (cur.ports === 0) weaknesses.push('Denize Çıkış Yok');
      if (cur.factories <= 3) weaknesses.push('Sınırlı Başlangıç Sanayisi');
      if (cur.provinces <= 2) weaknesses.push('Dar Savunma Hattı');
      if (ideologyMod.attackMod > 0) strengths.push(`Taarruz Avantajı (+%${Math.round(ideologyMod.attackMod * 100)})`);
      if (ideologyMod.taxMod > 0) strengths.push(`Yüksek Vergi Geliri (+%${Math.round(ideologyMod.taxMod * 100)})`);
      if (ideologyMod.researchMod > 0) strengths.push(`Hızlı Ar-Ge (+%${Math.round(ideologyMod.researchMod * 100)})`);
      if (ideologyMod.researchMod < 0) weaknesses.push(`Yavaş Ar-Ge (%${Math.round(ideologyMod.researchMod * 100)})`);

      if (strengths.length === 0) strengths.push('Esnek Diplomatik Konum');
      if (weaknesses.length === 0) weaknesses.push('Yüksek Cephe Bakım Yükü');

      cur.strengths = strengths.slice(0, 3);
      cur.weaknesses = weaknesses.slice(0, 2);
    }
    return map;
  }, [mapProvinces, activeScenario, effectiveScenarioId]);

  const playableCountryIds = useMemo(() => {
    if (mapProvinces.length === 0) return availableCountryIds;
    const overrides = activeScenario.provinceOwnerOverrides || {};
    const ids = new Set<string>();
    for (const p of mapProvinces) {
      ids.add(overrides[p.id] || p.countryId);
    }
    return ids;
  }, [mapProvinces, availableCountryIds, activeScenario]);

  const filteredCountries = useMemo(() => {
    return COUNTRY_LIST.filter((c) => {
      if (!playableCountryIds.has(c.id)) return false;
      const disp = getCountryDisplay(null, c.id, effectiveScenarioId);
      const matchRegion = regionFilter === 'Tümü' || c.region === regionFilter;
      const matchSearch =
        !search.trim() ||
        disp.name.toLowerCase().includes(search.toLowerCase()) ||
        disp.leader.toLowerCase().includes(search.toLowerCase());
      return matchRegion && matchSearch;
    }).sort((a, b) => {
      const ma = countryMetricsMap.get(a.id)?.powerScore || 0;
      const mb = countryMetricsMap.get(b.id)?.powerScore || 0;
      return mb - ma;
    });
  }, [playableCountryIds, effectiveScenarioId, regionFilter, search, countryMetricsMap]);

  const activeCountry =
    (playableCountryIds.has(selectedLobbyCountryId) ? COUNTRIES[selectedLobbyCountryId] : null) ||
    COUNTRIES.TUR;
  const activeCountryDisp = getCountryDisplay(null, activeCountry.id, effectiveScenarioId);
  const activeMetrics = countryMetricsMap.get(activeCountry.id);
  const leadCommander = useMemo(
    () => getCommandersForCountry(activeCountry.id, activeCountry.region)[0],
    [activeCountry.id, activeCountry.region]
  );
  const meInLobby = lobby?.players.find((p) => p.playerId === playerId);

  const handleCopyInvite = () => {
    if (!lobby) return;
    const queryKey = transportMode === 'ws' ? 'room' : 'p2p';
    const url = `${window.location.origin}${window.location.pathname}?${queryKey}=${lobby.roomCode}`;
    navigator.clipboard?.writeText(url);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2200);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between p-3 sm:p-5 lg:p-6 pointer-events-none">
      {/* Subtle perimeter scrim leaving slow-moving strategy map alive in the center/background */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(10,14,20,0.28) 0%, rgba(7,10,16,0.72) 65%, rgba(5,8,13,0.88) 100%)',
        }}
      />

      {/* Top Command Bar: Game Logo, Navigation Tabs, Map Switch & Commander Name */}
      <header className="relative z-10 w-full max-w-[1440px] mx-auto cmd-panel ops-grid-bg rounded-[10px] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 pointer-events-auto animate-panel-in">
        <span className="brass-corner brass-corner-tl rounded-tl-[10px]" />
        <span className="brass-corner brass-corner-tr rounded-tr-[10px]" />

        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-[9px] bg-[var(--gold)]/15 border border-[var(--gold)]/60 flex items-center justify-center text-[var(--gold-hi)] shadow-[0_0_20px_rgba(212,175,79,0.18)] shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-mono-num uppercase tracking-[0.18em] text-[var(--gold)] font-semibold flex items-center gap-2">
              <span>GENELKURMAY HAREKÂT MASASI</span>
              <span className="text-[var(--text-3)]">·</span>
              <span className="text-[var(--text-1)]">{activeScenario.startDate.toUpperCase()}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-[32px] font-bold tracking-[0.06em] uppercase text-[var(--text-1)] leading-none mt-1">
              {effectiveMapId === 'world' ? 'WORLD CONQUEST' : 'EUROPEAN CONQUEST'}{' '}
              <span className="text-[var(--gold-hi)]">
                {effectiveScenarioId === 'modern_2025' ? '2025' : '1939'}
              </span>
            </h1>
          </div>
        </div>

        {!lobby && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-[7px] overflow-hidden border border-[var(--line)] bg-[var(--bg-0)]">
              <button
                type="button"
                onClick={() => onChangeMapId('europe')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedMapId === 'europe'
                    ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
                }`}
              >
                Avrupa (67)
              </button>
              <button
                type="button"
                onClick={() => onChangeMapId('world')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedMapId === 'world'
                    ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
                }`}
              >
                Dünya (101)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)] hidden md:inline">
                Komutan
              </span>
              <input
                type="text"
                value={playerName}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Komutan Adı"
                maxLength={20}
                className="w-40 px-3 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] font-medium text-[var(--text-1)] focus:outline-none focus:border-[var(--gold)]"
              />
            </div>
          </div>
        )}
      </header>

      {/* Main Split Workspace */}
      <main className="relative z-10 w-full max-w-[1440px] mx-auto flex-1 min-h-0 my-3 flex flex-col justify-center">
        {errorMessage && (
          <div className="mb-3 px-4 py-2.5 rounded-[7px] bg-[#7F232C]/85 border border-[var(--bad)]/65 text-[13px] text-[var(--text-1)] pointer-events-auto">
            {errorMessage}
          </div>
        )}

        {isJoiningP2P && !lobby && (
          <div className="mb-3 px-4 py-2.5 rounded-[7px] bg-[var(--bg-1)]/95 border border-[var(--info)]/55 text-[13px] text-[var(--text-1)] flex items-center justify-between gap-3 pointer-events-auto">
            <span>P2P Online odaya bağlanılıyor... Kurucu bağlantısı doğrulanıyor.</span>
            <ActionButton size="sm" variant="secondary" onClick={onLeaveLobby}>
              İptal
            </ActionButton>
          </div>
        )}

        {lobby ? (
          /* Active Multiplayer Lobby */
          <div className="w-full max-w-[1040px] mx-auto cmd-panel ops-grid-bg rounded-[10px] p-6 space-y-5 max-h-[80vh] overflow-y-auto pointer-events-auto animate-panel-in">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
              <div className="flex items-center gap-3.5">
                <ActionButton
                  size="sm"
                  variant="secondary"
                  icon={<ArrowLeft className="w-4 h-4" />}
                  onClick={onLeaveLobby}
                >
                  Ayrıl
                </ActionButton>
                <div>
                  <div className="text-xs uppercase tracking-wider text-[var(--text-2)] flex items-center gap-2">
                    <span>{transportMode === 'ws' ? 'Yerel Sunucu' : 'P2P Çevrimiçi Oda'}</span>
                    <span>·</span>
                    <span>{effectiveMapId === 'world' ? 'Dünya Haritası' : 'Avrupa Haritası'}</span>
                    <span>·</span>
                    <BadgeChip
                      tone={connected ? 'ok' : 'warn'}
                      icon={connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    >
                      {connected ? 'Bağlı' : 'Sinyal Kuruluyor'}
                    </BadgeChip>
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-[var(--gold-hi)] tracking-[0.22em] mt-0.5">
                    {lobby.roomCode}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {meInLobby?.isHost && onLobbyUpdateMap && (
                  <div className="flex rounded-[6px] overflow-hidden border border-[var(--line)] bg-[var(--bg-0)]">
                    <button
                      type="button"
                      onClick={() => onLobbyUpdateMap('europe')}
                      className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        effectiveMapId === 'europe'
                          ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                          : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
                      }`}
                    >
                      Avrupa
                    </button>
                    <button
                      type="button"
                      onClick={() => onLobbyUpdateMap('world')}
                      className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        effectiveMapId === 'world'
                          ? 'bg-[var(--bg-3)] text-[var(--gold-hi)]'
                          : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
                      }`}
                    >
                      Dünya
                    </button>
                  </div>
                )}
                {lobby.scenarioId === '1939_hist' && meInLobby?.isHost && onLobbyUpdateHistoricalMode && (
                  <select
                    value={lobby.historicalMode || 'flexible'}
                    onChange={(e) => onLobbyUpdateHistoricalMode(e.target.value as HistoricalMode)}
                    className="px-3 py-1.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-xs font-semibold text-[var(--gold-hi)]"
                  >
                    <option value="strict">Tarihî Rota: Birebir</option>
                    <option value="flexible">Tarihî Rota: Uyarlamalı</option>
                    <option value="free">Tarihî Rota: Serbest</option>
                  </select>
                )}
                <ActionButton
                  variant="secondary"
                  accentColor="#D4AF4F"
                  icon={copiedCode ? <Check className="w-4 h-4 text-[var(--ok)]" /> : <Copy className="w-4 h-4 text-[var(--gold)]" />}
                  onClick={handleCopyInvite}
                >
                  {copiedCode ? 'Bağlantı Kopyalandı' : 'Davet Bağlantısı'}
                </ActionButton>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <SurfaceCard className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[var(--line)]">
                    <span className="font-semibold text-[var(--text-1)] flex items-center gap-1.5 uppercase tracking-wider">
                      <Users className="w-4 h-4 text-[var(--gold)]" />
                      Komutanlar ({lobby.players.length}/{lobby.maxHumanPlayers})
                    </span>
                    <BadgeChip tone="gold" className="font-mono-num">
                      Zafer: %{lobby.victoryThreshold}
                    </BadgeChip>
                  </div>

                  <div className="divide-y divide-[var(--line)]/60 max-h-60 overflow-y-auto mt-1">
                    {lobby.players.map((p) => (
                      <div key={p.playerId} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {p.countryId ? (
                            <CountryFlag countryId={p.countryId} className="w-8 h-5" />
                          ) : (
                            <div className="w-8 h-5 rounded-[3px] bg-[var(--bg-0)] border border-[var(--line)]" />
                          )}
                          <div className="truncate">
                            <div className="text-[13px] font-semibold text-[var(--text-1)] truncate">
                              {p.name} {p.isHost && '· Kurucu'}
                            </div>
                            <div className="text-xs text-[var(--text-2)]">
                              {p.countryId ? COUNTRIES[p.countryId]?.name : 'Devlet seçilmedi'}
                            </div>
                          </div>
                        </div>
                        <BadgeChip tone={p.ready ? 'ok' : 'warn'}>
                          {p.ready ? 'Hazır' : 'Bekliyor'}
                        </BadgeChip>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2.5 pt-3 border-t border-[var(--line)]">
                  <ActionButton
                    variant="secondary"
                    accentColor={meInLobby?.ready ? '#4FCB8A' : undefined}
                    onClick={onLobbyToggleReady}
                    className="flex-1"
                  >
                    {meInLobby?.ready ? 'Hazırım' : 'Hazır Ol'}
                  </ActionButton>
                  {meInLobby?.isHost && (
                    <ActionButton
                      variant="primary"
                      icon={<Play className="w-4 h-4 fill-current" />}
                      onClick={onLobbyStartGame}
                      className="flex-1"
                    >
                      Harekâtı Başlat
                    </ActionButton>
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="flex flex-col gap-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-1)]">
                  Devlet Seçimi ({filteredCountries.length})
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--text-3)] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Ülke ara..."
                    className="w-full pl-9 pr-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--gold)]"
                  />
                </div>
                <div className="divide-y divide-[var(--line)]/60 max-h-60 overflow-y-auto border-y border-[var(--line)]">
                  {filteredCountries.map((c) => {
                    const cDisp = getCountryDisplay(null, c.id, effectiveScenarioId);
                    const takenBy = lobby.players.find((p) => p.countryId === c.id && p.playerId !== playerId);
                    const isMine = meInLobby?.countryId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={Boolean(takenBy)}
                        onClick={() => onLobbySelectCountry(c.id)}
                        className={`w-full flex items-center justify-between px-3 py-2.5 text-left text-[13px] transition-colors cursor-pointer ${
                          isMine
                            ? 'bg-[var(--bg-3)] text-[var(--text-1)]'
                            : takenBy
                            ? 'text-[var(--text-3)] opacity-50 cursor-not-allowed'
                            : 'text-[var(--text-2)] hover:bg-[var(--bg-3)]/50 hover:text-[var(--text-1)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <CountryFlag countryId={c.id} scenarioId={effectiveScenarioId} className="w-7 h-4.5" />
                          <span className="font-semibold">{cDisp.name}</span>
                        </div>
                        <span className="text-xs text-[var(--text-3)]">{takenBy ? takenBy.name : c.region}</span>
                      </button>
                    );
                  })}
                </div>
              </SurfaceCard>
            </div>
          </div>
        ) : (
          /* Singleplayer / Multiplayer / Saves Full-Width Split Layout */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch max-h-[78vh]">
            {/* Left Command Column: Mode Tabs + Visual Scenario Cards + Rules */}
            <div className="lg:col-span-5 cmd-panel ops-grid-bg rounded-[10px] flex flex-col min-h-0 overflow-hidden pointer-events-auto animate-panel-in">
              <div className="px-4 bg-[var(--bg-1)]">
                <TabStrip
                  tabs={[
                    { id: 'single', label: 'Tek Oyunculu', icon: <Shield className="w-4 h-4" /> },
                    { id: 'multi', label: 'Çok Oyunculu', icon: <Users className="w-4 h-4" /> },
                    { id: 'saves', label: 'Kayıtlar', icon: <FolderOpen className="w-4 h-4" /> },
                  ]}
                  activeTab={tab}
                  onChange={setTab}
                  accentColor="#D4AF4F"
                />
              </div>

              {tab === 'single' && (
                <div className="p-4 space-y-4 overflow-y-auto flex-1">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs uppercase tracking-wider font-semibold text-[var(--text-3)]">
                        Harekât Senaryosu Seçimi
                      </span>
                      <span className="text-xs text-[var(--gold)] font-mono-num">{activeScenario.startDate}</span>
                    </div>

                    {/* Visual Scenario Cards */}
                    <div className="space-y-2">
                      {SCENARIO_CARDS.map((sc) => {
                        const active = lobbyScenarioId === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => onChangeScenarioId(sc.id)}
                            style={active ? { borderColor: sc.accent, boxShadow: `0 0 0 1px ${sc.accent}44` } : undefined}
                            className={`w-full text-left p-3 rounded-[8px] border transition-all cursor-pointer ${
                              active
                                ? 'bg-[var(--bg-3)] text-[var(--text-1)]'
                                : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text-3)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: `${sc.accent}20`, color: sc.accent }}
                                >
                                  {sc.icon}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-display text-base font-bold uppercase tracking-wide text-[var(--text-1)] truncate">
                                    {sc.title}
                                  </div>
                                  <div className="text-xs text-[var(--text-3)] font-mono-num">{sc.era}</div>
                                </div>
                              </div>
                              <BadgeChip tone="custom" accentColor={sc.accent}>
                                {sc.badge}
                              </BadgeChip>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {sc.highlights.map((h) => (
                                <span
                                  key={h}
                                  className="text-xs px-2 py-0.5 rounded-[4px] bg-[var(--bg-0)]/80 border border-[var(--line)] text-[var(--text-2)]"
                                >
                                  {h}
                                </span>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {lobbyScenarioId === '1939_hist' && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--line)]">
                      <span className="block text-xs uppercase tracking-wider font-semibold text-[var(--gold)]">
                        Tarihsel Olay Akışı (1939–1945)
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'flexible' as const, label: 'Uyarlamalı' },
                          { id: 'strict' as const, label: 'Birebir Tarihî' },
                          { id: 'free' as const, label: 'Serbest' },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setHistoricalMode(m.id)}
                            className={`px-2 py-2 rounded-[6px] border text-xs font-semibold transition-colors cursor-pointer ${
                              historicalMode === m.id
                                ? 'bg-[var(--bg-3)] border-[var(--gold)] text-[var(--gold-hi)]'
                                : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Difficulty & Victory Threshold */}
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--line)]">
                    <div>
                      <span className="block text-xs uppercase tracking-wider font-semibold text-[var(--text-3)] mb-1.5">
                        Zorluk Seviyesi
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['easy', 'normal', 'hard'] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setDifficulty(lvl)}
                            className={`py-1.5 rounded-[6px] border text-xs font-semibold cursor-pointer transition-colors ${
                              difficulty === lvl
                                ? 'bg-[var(--bg-3)] border-[var(--gold)] text-[var(--gold-hi)]'
                                : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)]'
                            }`}
                          >
                            {lvl === 'easy' ? 'Kolay' : lvl === 'normal' ? 'Normal' : 'Zor'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs uppercase tracking-wider font-semibold text-[var(--text-3)] mb-1.5">
                        Zafer Sınırı
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {([75, 80] as const).map((vt) => (
                          <button
                            key={vt}
                            type="button"
                            onClick={() => setVictoryThreshold(vt)}
                            className={`py-1.5 rounded-[6px] border text-xs font-mono-num font-semibold cursor-pointer transition-colors ${
                              victoryThreshold === vt
                                ? 'bg-[var(--bg-3)] border-[var(--gold)] text-[var(--gold-hi)]'
                                : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)]'
                            }`}
                          >
                            %{vt} VP
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'multi' && (
                <div className="p-4 space-y-4 overflow-y-auto flex-1">
                  <SurfaceCard className="space-y-3">
                    <h2 className="font-display text-lg font-bold uppercase tracking-wide text-[var(--text-1)] border-b border-[var(--line)] pb-1.5">
                      Yeni P2P Oda Kur
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[var(--text-3)] mb-1">
                          Oyuncu Sayısı
                        </label>
                        <select
                          value={maxHumanPlayers}
                          onChange={(e) => setMaxHumanPlayers(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)]"
                        >
                          <option value={5}>5 Oyuncu</option>
                          <option value={2}>2 Oyuncu</option>
                          <option value={8}>8 Oyuncu</option>
                          <option value={12}>12 Oyuncu</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[var(--text-3)] mb-1">
                          Senaryo
                        </label>
                        <select
                          value={lobbyScenarioId}
                          onChange={(e) => onChangeScenarioId(e.target.value as ScenarioId)}
                          className="w-full px-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)]"
                        >
                          <option value="modern_2025">2025 Modern</option>
                          <option value="1939_alt">1939 Alternatif</option>
                          <option value="1939_hist">1939 Tarihsel</option>
                        </select>
                      </div>
                    </div>
                    <ActionButton
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={() =>
                        onCreateMultiplayerRoom({
                          mapId: selectedMapId,
                          scenarioId: lobbyScenarioId,
                          historicalMode: lobbyScenarioId === '1939_hist' ? historicalMode : undefined,
                          difficulty,
                          victoryThreshold,
                          maxHumanPlayers,
                          useServerWs,
                        })
                      }
                    >
                      Oda Oluştur ve Link Al
                    </ActionButton>
                  </SurfaceCard>

                  <SurfaceCard className="space-y-3">
                    <h2 className="font-display text-lg font-bold uppercase tracking-wide text-[var(--text-1)] border-b border-[var(--line)] pb-1.5">
                      Oda Koduyla Katıl
                    </h2>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ÖR: A7K9M2"
                      maxLength={10}
                      className="w-full px-4 py-2.5 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] font-mono-num text-lg tracking-[0.25em] text-center text-[var(--gold-hi)] uppercase focus:outline-none focus:border-[var(--gold)]"
                    />
                    <ActionButton
                      variant="secondary"
                      accentColor="#D4AF4F"
                      size="md"
                      fullWidth
                      disabled={!joinCode.trim()}
                      onClick={() => onJoinMultiplayerRoom(joinCode, useServerWs)}
                    >
                      Odaya Bağlan
                    </ActionButton>
                  </SurfaceCard>

                  <label className="flex items-center gap-2 text-xs text-[var(--text-2)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useServerWs}
                      onChange={(e) => setUseServerWs(e.target.checked)}
                      className="rounded-[3px] border-[var(--line)] bg-[var(--bg-0)]"
                    />
                    <span>WebRTC yerine yerel sunucu WebSocket modu kullan</span>
                  </label>
                </div>
              )}

              {tab === 'saves' && (
                <div className="p-4 overflow-y-auto flex-1">
                  {saves.length === 0 ? (
                    <EmptyState
                      icon={<FolderOpen className="w-6 h-6" />}
                      title="Kayıtlı Harekât Bulunmuyor"
                      description="Sefer başladıktan sonra üst çubuktaki Kaydet butonunu kullanarak harekâtınızı burada saklayabilirsiniz."
                      actionLabel="Tek Oyunculu Sefer Seç"
                      onAction={() => setTab('single')}
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {saves.map((s) => (
                        <SurfaceCard key={s.slotId} padding="sm" className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {s.humanCountryIds[0] ? (
                              <CountryFlag countryId={s.humanCountryIds[0]} className="w-9 h-5.5" />
                            ) : (
                              <Globe className="w-6 h-6 text-[var(--text-3)]" />
                            )}
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-[var(--text-1)] truncate">{s.slotName}</div>
                              <div className="text-xs text-[var(--text-2)] font-mono-num truncate">
                                {s.mapId === 'world' ? 'Dünya' : 'Avrupa'} · Gün {s.day}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <ActionButton size="sm" variant="primary" onClick={() => onLoadSavedGame(s.slotId)}>
                              Yükle
                            </ActionButton>
                            <ActionButton
                              size="sm"
                              variant="danger"
                              onClick={async () => {
                                await deleteSaveApi(s.slotId);
                                setSaves((prev) => prev.filter((x) => x.slotId !== s.slotId));
                              }}
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                            >
                              Sil
                            </ActionButton>
                          </div>
                        </SurfaceCard>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Large Country Cards & Selected Nation Dossier */}
            <div className="lg:col-span-7 flex flex-col gap-3.5 min-h-0">
              {/* Selected Country Dossier Banner */}
              <div className="cmd-panel ops-grid-bg rounded-[10px] p-4 sm:p-5 pointer-events-auto animate-panel-in">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <CommanderPortrait commander={leadCommander} className="w-16 h-16 shrink-0 border-[var(--line-gold)]" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <CountryFlag
                          countryId={activeCountry.id}
                          scenarioId={effectiveScenarioId}
                          className="w-12 h-8"
                        />
                        <h2 className="font-display text-2xl sm:text-[28px] font-bold uppercase tracking-wide text-[var(--text-1)] leading-none truncate">
                          {activeCountryDisp.name}
                        </h2>
                        {activeMetrics && (
                          <BadgeChip tone={activeMetrics.tierTone}>{activeMetrics.tierLabel}</BadgeChip>
                        )}
                      </div>
                      <div className="text-[13px] text-[var(--text-2)] flex flex-wrap items-center gap-2">
                        <span>Devlet Başkanı: <strong className="text-[var(--text-1)]">{activeCountryDisp.leader}</strong></span>
                        <span className="text-[var(--text-3)]">·</span>
                        <span>
                          {
                            IDEOLOGY_DETAILS[
                              activeScenario.countryOverrides?.[activeCountry.id]?.ideology ||
                                activeScenario.ideologyOverrides?.[activeCountry.id] ||
                                activeCountry.ideology
                            ].name
                          }
                        </span>
                        <span className="text-[var(--text-3)]">·</span>
                        <span>{activeCountry.region}</span>
                      </div>
                    </div>
                  </div>

                  <ActionButton
                    variant="primary"
                    size="lg"
                    icon={<Play className="w-5 h-5 fill-current" />}
                    onClick={() =>
                      onStartSingleplayer({
                        mapId: selectedMapId,
                        countryId: activeCountry.id,
                        scenarioId: lobbyScenarioId,
                        historicalMode: lobbyScenarioId === '1939_hist' ? historicalMode : undefined,
                        difficulty,
                        victoryThreshold,
                      })
                    }
                    className="shrink-0 shadow-[0_0_24px_rgba(212,175,79,0.35)] px-6 py-3.5 text-base font-display tracking-wider"
                  >
                    SEFERBERLİĞİ BAŞLAT
                  </ActionButton>
                </div>

                {/* Dossier Quantitative Stats + Strengths/Weaknesses */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mt-4 pt-3.5 border-t border-[var(--line)]">
                  <div className="sm:col-span-6 grid grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)]">
                      <div className="text-xs text-[var(--text-3)] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> Eyalet
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[var(--text-1)] mt-0.5">
                        {activeMetrics?.provinces ?? '—'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)]">
                      <div className="text-xs text-[var(--text-3)] flex items-center gap-1">
                        <Factory className="w-3.5 h-3.5" /> Sanayi
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[var(--gold-hi)] mt-0.5">
                        {activeMetrics?.factories ?? '—'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)]">
                      <div className="text-xs text-[var(--text-3)] flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> Nüfus
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[var(--info)] mt-0.5">
                        {activeMetrics ? formatCompact(activeMetrics.population * 1000) : '—'}
                      </div>
                    </div>
                    <Tooltip
                      content={
                        activeMetrics ? (
                          <div className="space-y-0.5 font-mono-num">
                            <div className="font-bold text-[var(--gold-hi)]">Bileşik Güç Analizi</div>
                            <div>Ordu: {activeMetrics.breakdown.army} · Hava: {activeMetrics.breakdown.air}</div>
                            <div>Donanma: {activeMetrics.breakdown.navy} · Sanayi: {activeMetrics.breakdown.industry}</div>
                            <div>Teknoloji: {activeMetrics.breakdown.tech} · Hazırlık: %{Math.round(activeMetrics.breakdown.readinessFactor * 100)}</div>
                          </div>
                        ) : (
                          'Güç Skoru'
                        )
                      }
                      className="w-full"
                    >
                      <div className="w-full p-2.5 rounded-[7px] bg-[var(--bg-1)] border border-[var(--line)]">
                        <div className="text-xs text-[var(--text-3)] flex items-center gap-1">
                          <Swords className="w-3.5 h-3.5" /> Güç
                        </div>
                        <div className="font-mono-num text-lg font-bold text-[var(--ok)] mt-0.5">
                          {activeMetrics?.powerScore ?? '—'}
                        </div>
                      </div>
                    </Tooltip>
                  </div>

                  <div className="sm:col-span-6 flex flex-wrap items-center gap-1.5 content-center">
                    {activeMetrics?.strengths.map((st) => (
                      <BadgeChip key={st} tone="ok" icon={<Sparkles className="w-3 h-3" />}>
                        {st}
                      </BadgeChip>
                    ))}
                    {activeMetrics?.weaknesses.map((wk) => (
                      <BadgeChip key={wk} tone="warn">
                        {wk}
                      </BadgeChip>
                    ))}
                  </div>
                </div>
              </div>

              {/* Large Country Cards Picker */}
              <div className="cmd-panel ops-grid-bg rounded-[10px] p-4 flex flex-col gap-3 flex-1 min-h-0 pointer-events-auto animate-panel-in">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[var(--text-3)] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Ülke veya devlet başkanı ara (ör. Türkiye, Almanya, Kazakistan)..."
                      className="w-full pl-9 pr-3 py-2 rounded-[6px] bg-[var(--bg-0)] border border-[var(--line)] text-[13px] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--gold)]"
                    />
                  </div>
                  <span className="text-xs font-mono-num text-[var(--text-2)]">
                    {filteredCountries.length} Devlet · Haritadan da seçebilirsiniz
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 border-b border-[var(--line)] pb-2 text-xs">
                  {activeRegions.map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => setRegionFilter(reg)}
                      className={`px-2.5 py-1 rounded-[5px] font-semibold transition-colors cursor-pointer ${
                        regionFilter === reg
                          ? 'bg-[var(--bg-3)] text-[var(--gold-hi)] border border-[var(--gold)]/50'
                          : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
                      }`}
                    >
                      {reg}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 overflow-y-auto pr-1 flex-1 min-h-0">
                  {filteredCountries.map((c) => {
                    const active = c.id === activeCountry.id;
                    const cDisp = getCountryDisplay(null, c.id, effectiveScenarioId);
                    const met = countryMetricsMap.get(c.id);
                    const strengthPct = Math.min(100, Math.max(10, Math.round(((met?.powerScore || 20) / 700) * 100)));

                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectLobbyCountryId(c.id)}
                        className={`flex flex-col justify-between gap-2 p-3 rounded-[9px] border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[var(--bg-3)] border-[var(--gold)] text-[var(--text-1)] shadow-[0_0_0_1px_rgba(212,175,79,0.35)]'
                            : 'bg-[var(--bg-2)]/90 border-[var(--line)] text-[var(--text-2)] hover:border-[var(--gold)]/50 hover:bg-[var(--bg-3)]/70 hover:text-[var(--text-1)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CountryFlag
                            countryId={c.id}
                            scenarioId={effectiveScenarioId}
                            className="w-10 h-6.5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-bold truncate text-[var(--text-1)]">
                              {cDisp.name}
                            </div>
                            <div className="text-xs text-[var(--text-3)] truncate">{cDisp.leader}</div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                          <span className="text-[var(--text-2)]">
                            {met?.provinces || 1} Blg · {met?.factories || 1} Fab
                          </span>
                          <Tooltip
                            content={
                              met ? (
                                <div className="space-y-0.5 font-mono-num">
                                  <div className="font-bold text-[var(--gold-hi)]">Güç Skoru: {met.powerScore}</div>
                                  <div>Ordu: {met.breakdown.army} · Hava: {met.breakdown.air} · Donanma: {met.breakdown.navy}</div>
                                  <div>Sanayi: {met.breakdown.industry} · Teknoloji: {met.breakdown.tech}</div>
                                </div>
                              ) : (
                                `Güç Skoru: ${met?.powerScore || 20}`
                              )
                            }
                          >
                            <div className="w-16 h-1.5 rounded-full bg-[var(--bg-0)] border border-[var(--line)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${strengthPct}%`,
                                  backgroundColor:
                                    strengthPct >= 70 ? 'var(--gold)' : strengthPct >= 40 ? 'var(--info)' : 'var(--ok)',
                                }}
                              />
                            </div>
                          </Tooltip>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Controls Strip */}
      <footer className="relative z-10 w-full max-w-[1440px] mx-auto px-4 py-2 rounded-[8px] cmd-bar text-xs text-[var(--text-2)] flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <span className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-[var(--gold)]" />
          WASD / Sürükle: Haritada Gezin · Tekerlek: Yakınlaştır · Haritadan Doğrudan Ülke Seçilebilir
        </span>
        <span className="font-mono-num text-[var(--text-1)]">1 Saniye = 1 Gün (1x)</span>
      </footer>
    </div>
  );
};
