import Phaser from 'phaser';
import type {
  Army,
  Battle,
  GameState,
  MapDataStatic,
  MapMode,
  MapProvinceStatic,
  ScenarioId,
} from '../../shared/types.ts';
import { COUNTRIES } from '../../shared/data/countries.ts';
import { SCENARIOS } from '../../shared/data/scenarios.ts';
import {
  canEnterProvince,
  canPlayerSeeArmy,
  canPlayerSeeBattle,
  getArmyTotal,
  getCountryDisplay,
  getProvinceDisplayName,
  getProvinceStrategicValue,
  getProvinceTotalDamagedCount,
  getRelation,
} from '../../shared/utils/gameHelpers.ts';
import {
  getAnimationPreset,
  subscribeUserSettings,
  type AnimationPreset,
} from '../config/animationConfig.ts';
import {
  getAvailable1939FlagsSnapshot,
  rasterizeFlagToCanvas,
  resolveFlagSource,
  subscribe1939FlagManifest,
} from '../utils/flagResolver.ts';

export interface MapCallbacks {
  onSelectProvince: (provinceId: string) => void;
  onRightClickProvince?: (provinceId: string) => void;
  onSelectArmy: (armyId: string) => void;
  onSelectBattle: (battleId: string) => void;
  onSelectSeaZone: (seaZoneId: string) => void;
  onTargetProvinceChosen: (provinceId: string) => void;
  onHoverProvince?: (provinceId: string | null) => void;
}

interface EffectBurst {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: number;
  maxRadius: number;
  kind?: 'ring' | 'nuke' | 'bombing' | 'occupation';
}

interface ClassifiedEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  provIds: string[];
}

interface BBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface CityLodItem {
  province: MapProvinceStatic;
  dot: Phaser.GameObjects.Image;
  text: Phaser.GameObjects.Text;
  isCap: boolean;
  isMajor: boolean;
  isPort: boolean;
  alpha: number;
  targetAlpha: number;
  baseWidth: number;
  baseHeight: number;
}

interface BuildingLodItem {
  sprite: Phaser.GameObjects.Image;
  provinceId: string;
  x: number;
  y: number;
  alpha: number;
  targetAlpha: number;
}

interface CurvedCountryLabelItem {
  countryId: string;
  image: Phaser.GameObjects.Image;
  texKey: string;
  cx: number;
  cy: number;
  worldW: number;
  worldH: number;
  area: number;
  alpha: number;
  targetAlpha: number;
}

interface PooledArmyBadge {
  armyId: string | null;
  container: Phaser.GameObjects.Container;
  selRing: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Graphics;
  bg: Phaser.GameObjects.Graphics;
  flagShadow: Phaser.GameObjects.Graphics;
  flagImg: Phaser.GameObjects.Image;
  flagFrame: Phaser.GameObjects.Graphics;
  flagKey: string;
  countryId: string;
  emblem: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  moraleBar: Phaser.GameObjects.Rectangle;
  supplyBar: Phaser.GameObjects.Rectangle;
  cmdStar: Phaser.GameObjects.Image;
  hitZone: Phaser.GameObjects.Rectangle;
  alpha: number;
  targetAlpha: number;
  isHovered: boolean;
  lastStyleKey: string;
}

interface PooledClusterBadge {
  clusterKey: string | null;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Graphics;
  bg: Phaser.GameObjects.Graphics;
  flagShadow: Phaser.GameObjects.Graphics;
  flagImg: Phaser.GameObjects.Image;
  flagFrame: Phaser.GameObjects.Graphics;
  flagKey: string;
  countryId: string;
  emblem: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  hitZone: Phaser.GameObjects.Rectangle;
  focusProvinceId: string | null;
  targetX: number;
  targetY: number;
  alpha: number;
  targetAlpha: number;
  isHovered: boolean;
  lastStyleKey: string;
}

interface CloudPuff {
  sprite: Phaser.GameObjects.Image;
  speedScale: number;
  driftY: number;
  baseAlpha: number;
}

interface BattleFlagSlot {
  countryId: string;
  sprite: Phaser.GameObjects.Image;
}

function pointInPolygon(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distPointToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 100;
  const g = parseInt(clean.slice(2, 4), 16) || 116;
  const b = parseInt(clean.slice(4, 6), 16) || 139;
  return [r, g, b];
}

// Gently desaturate & balance bright colors into refined HOI4 cartographic tones
function harmonizeHexToRgba(hex: string, alpha = 1, desaturate = 0.2): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const nr = Math.round(r * (1 - desaturate) + lum * desaturate);
  const ng = Math.round(g * (1 - desaturate) + lum * desaturate);
  const nb = Math.round(b * (1 - desaturate) + lum * desaturate);
  return `rgba(${nr},${ng},${nb},${alpha})`;
}

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return (
    '#' +
    ((1 << 24) + (r << 16) + (g << 8) + b)
      .toString(16)
      .slice(1)
  );
}

function hash2d(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    val += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.08;
    amp *= 0.5;
  }
  return val;
}

const MAJOR_RIVERS: [number, number][][] = [
  [[885, 758], [867, 738], [860, 712], [848, 682], [838, 650], [818, 636]],
  [[892, 740], [928, 738], [964, 742], [998, 756], [1018, 774], [1048, 804], [1085, 816], [1124, 814], [1152, 800]],
  [[956, 685], [935, 656], [916, 628], [892, 594]],
  [[1024, 675], [1038, 646], [1036, 616], [1028, 588]],
  [[814, 742], [794, 728], [776, 716], [750, 704]],
  [[804, 772], [774, 756], [744, 748], [712, 748]],
  [[854, 768], [838, 792], [835, 822], [832, 838]],
  [[862, 795], [892, 794], [922, 792], [944, 794]],
  [[1160, 608], [1152, 645], [1166, 686], [1182, 725], [1165, 766]],
  [[1242, 652], [1262, 688], [1264, 725], [1246, 755]],
  [[1245, 520], [1305, 542], [1345, 592], [1342, 658], [1355, 716], [1372, 752]],
  [[1288, 922], [1306, 956], [1335, 992], [1378, 1026], [1406, 1054]],
  [[1322, 916], [1348, 952], [1372, 994], [1396, 1036]],
  [[1226, 1185], [1228, 1138], [1228, 1094], [1226, 1068]],
];

function boxesOverlap(a: BBox, b: BBox): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

export class StrategyMapScene extends Phaser.Scene {
  private mapData!: MapDataStatic;
  private callbacks!: MapCallbacks;
  private gameState: GameState | null = null;
  private playerCountryId: string | null = null;
  private mapMode: MapMode = 'political';
  private selectedProvinceId: string | null = null;
  private hoveredProvinceId: string | null = null;
  private selectedArmyId: string | null = null;
  private targetingArmyId: string | null = null;
  private highlightOwnTargets = false;
  private lobbyScenarioId: ScenarioId = '1939_alt';
  private isLobbyPan = true;

  private mapCanvasTex!: Phaser.Textures.CanvasTexture;
  private reliefCanvas!: HTMLCanvasElement;
  private mapImage!: Phaser.GameObjects.Image;
  private seaWaveGfx!: Phaser.GameObjects.Graphics;
  private borderGfx!: Phaser.GameObjects.Graphics;
  private cloudLayer!: Phaser.GameObjects.Container;
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private arrowGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private countryLabelLayer!: Phaser.GameObjects.Container;
  private seaLabelLayer!: Phaser.GameObjects.Container;
  private cityLayer!: Phaser.GameObjects.Container;
  private buildingLayer!: Phaser.GameObjects.Container;
  private fleetLayer!: Phaser.GameObjects.Container;
  private clusterLayer!: Phaser.GameObjects.Container;
  private armyLayer!: Phaser.GameObjects.Container;
  private battleLayer!: Phaser.GameObjects.Container;
  private floatingLayer!: Phaser.GameObjects.Container;

  private animPreset: AnimationPreset = getAnimationPreset();
  private unsubSettings?: () => void;
  private unsubFlags?: () => void;
  private cloudPuffs: CloudPuff[] = [];
  private loadingFlagKeys: Set<string> = new Set();
  private battleFlagSlots: BattleFlagSlot[] = [];

  private provBBoxes: Map<string, { minX: number; minY: number; maxX: number; maxY: number }> = new Map();
  private provById: Map<string, MapProvinceStatic> = new Map();
  private classifiedEdges: ClassifiedEdge[] = [];
  private provLastHex: Map<string, string> = new Map();
  private provColorTweens: Map<string, { fromHex: string; toHex: string; elapsed: number; duration: number }> = new Map();
  private provLerpRefreshTimer = 0;

  private cityItems: Map<string, CityLodItem> = new Map();
  private buildingItems: BuildingLodItem[] = [];
  private seaLabels: Phaser.GameObjects.Text[] = [];
  private curvedCountryLabels: CurvedCountryLabelItem[] = [];

  private armyPool: PooledArmyBadge[] = [];
  private activeArmyBadges: Map<string, PooledArmyBadge> = new Map();
  private clusterPool: PooledClusterBadge[] = [];
  private activeClusterBadges: Map<string, PooledClusterBadge> = new Map();

  private armyVisualPos: Map<string, { x: number; y: number }> = new Map();
  private prevArmyTotals: Map<string, number> = new Map();
  private effectBursts: EffectBurst[] = [];
  private prevControllers: Map<string, string> = new Map();
  private prevNuked: Set<string> = new Set();
  private prevDamaged: Map<string, number> = new Map();
  private seaWaveTimer = 0;

  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartX = 0;
  private camStartY = 0;
  private dragDist = 0;
  private downButton = 0;
  private lastMarkerDownTime = 0;
  private pulseTime = 0;
  private selectionFade = 0;
  private lastOwnersHash = '';
  private lastBorderZoom = -1;
  private lastLodEvalZoom = -1;
  private lastLodCamX = -99999;
  private lastLodCamY = -99999;
  private lodDirty = true;
  private pressedKeys: Set<string> = new Set();

  // Smooth Zoom State
  private targetZoom = 0.9;
  private zoomFocusScreen: { x: number; y: number } | null = null;

  constructor() {
    super({ key: 'StrategyMapScene' });
  }

  initData(mapData: MapDataStatic, callbacks: MapCallbacks) {
    this.mapData = mapData;
    this.callbacks = callbacks;
    this.provById = new Map(mapData.provinces.map((p) => [p.id, p]));
  }

  create() {
    const W = this.mapData.width;
    const H = this.mapData.height;

    this.game.canvas.oncontextmenu = (e) => e.preventDefault();

    for (const p of this.mapData.provinces) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const poly of p.polygons) {
        for (const [x, y] of poly) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
      this.provBBoxes.set(p.id, { minX, minY, maxX, maxY });
    }

    // Generate 3x Retina crisp vector icon & NATO emblem sprites
    this.ensureVectorSprites();

    // Classify every polygon segment into Coastline vs Internal Provincial vs International
    this.buildClassifiedEdges();

    // Build terrain-anchored sculpted relief bump canvas
    this.buildReliefOverlayCanvas(W, H);

    // 1. Ocean Bathymetry Layer (clean maritime gradient, gentle waves, NO grid boxes)
    const oceanGfx = this.add.graphics();
    oceanGfx.fillGradientStyle(0x0c2036, 0x0e253e, 0x081628, 0x06101d, 1);
    oceanGfx.fillRect(-700, -700, W + 1400, H + 1400);

    // Subtle deep-sea wave contours & sea lanes
    oceanGfx.lineStyle(1, 0x7aa2c7, 0.035);
    for (let y = -120; y <= H + 120; y += 90) {
      oceanGfx.beginPath();
      oceanGfx.moveTo(-400, y);
      for (let x = -300; x <= W + 400; x += 120) {
        oceanGfx.lineTo(x, y + Math.sin(x * 0.008 + y * 0.02) * 8);
      }
      oceanGfx.strokePath();
    }

    oceanGfx.lineStyle(1, 0x7aa2c7, 0.075);
    const seaMap = new Map(this.mapData.seaZones.map((s) => [s.id, s]));
    for (const sz of this.mapData.seaZones) {
      for (const nbId of sz.neighbors) {
        const nb = seaMap.get(nbId);
        if (nb && sz.id < nb.id) {
          oceanGfx.lineBetween(sz.x, sz.y, nb.x, nb.y);
        }
      }
    }

    const isWorld = this.mapData.mapId === 'world';
    this.drawCompassRose(oceanGfx, isWorld ? 640 : 430, isWorld ? 960 : 945);
    this.seaWaveGfx = this.add.graphics();

    // 2. Political/Relief Landmass CanvasTexture
    this.mapCanvasTex = this.textures.createCanvas('political-map', W, H)!;
    this.mapCanvasTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.mapImage = this.add.image(0, 0, 'political-map').setOrigin(0, 0);

    // 3. Separated Crisp Vector & Interaction Layers
    this.borderGfx = this.add.graphics();
    this.cloudLayer = this.add.container(0, 0);
    this.overlayGfx = this.add.graphics();
    this.arrowGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
    this.seaLabelLayer = this.add.container(0, 0);
    this.countryLabelLayer = this.add.container(0, 0);
    this.cityLayer = this.add.container(0, 0);
    this.buildingLayer = this.add.container(0, 0);
    this.fleetLayer = this.add.container(0, 0);
    this.clusterLayer = this.add.container(0, 0);
    this.armyLayer = this.add.container(0, 0);
    this.battleLayer = this.add.container(0, 0);
    this.floatingLayer = this.add.container(0, 0);

    this.initCloudsLayer(W, H);

    // Italic, low-opacity cartographic sea labels
    for (const sz of this.mapData.seaZones) {
      const lbl = this.add
        .text(sz.x, sz.y, sz.name.toUpperCase(), {
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: '9.5px',
          color: '#9fbdd8',
          fontStyle: 'italic',
          letterSpacing: 2.5,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setAlpha(0.18);
      lbl.setInteractive({ useHandCursor: true });
      lbl.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        this.lastMarkerDownTime = performance.now();
        this.isDragging = false;
        this.callbacks.onSelectSeaZone(sz.id);
      });
      this.seaLabelLayer.add(lbl);
      this.seaLabels.push(lbl);
    }

    // Build crisp city sprites, labels (positioned cleanly right of dot), and province building sprites
    for (const p of this.mapData.provinces) {
      const isMajor = p.isCapital || p.baseFactories >= 3 || p.basePop >= 1400 || p.isPort;
      const iconKey = p.isCapital ? 'icon_capital' : isMajor ? 'icon_city_major' : 'icon_city_minor';
      const dot = this.add.image(p.x, p.y, iconKey).setOrigin(0.5).setScale(0.333);

      const txt = this.add
        .text(p.x + (p.isCapital ? 8.5 : 6.5), p.y, p.name, {
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: p.isCapital ? '10px' : isMajor ? '9px' : '8px',
          fontStyle: p.isCapital ? 'bold' : 'normal',
          color: p.isCapital ? '#f7e3a8' : isMajor ? '#e2e8f0' : '#cbd5e1',
          stroke: '#060a12',
          strokeThickness: 2.6,
          resolution: 2,
        })
        .setOrigin(0, 0.5);
      txt.setShadow(0, 1, 'rgba(0,0,0,0.55)', 1.5, false, true);

      this.cityLayer.add([dot, txt]);
      this.cityItems.set(p.id, {
        province: p,
        dot,
        text: txt,
        isCap: p.isCapital,
        isMajor,
        isPort: p.isPort,
        alpha: p.isCapital ? 1 : 0,
        targetAlpha: p.isCapital ? 1 : 0,
        baseWidth: txt.width,
        baseHeight: txt.height,
      });

      // Pre-create building sprite slots per province (shown in matching map modes or very close zoom)
      const bTypes: Array<{ key: string; dx: number; dy: number }> = [
        { key: 'icon_milbase', dx: -11, dy: 9 },
        { key: 'icon_factory', dx: 0, dy: 11 },
        { key: 'icon_airbase', dx: 11, dy: 9 },
        { key: 'icon_port', dx: -12, dy: -2 },
      ];
      for (const bt of bTypes) {
        const sp = this.add.image(p.x + bt.dx, p.y + bt.dy, bt.key).setOrigin(0.5).setScale(0.333);
        sp.setVisible(false).setAlpha(0);
        sp.setData('bkey', bt.key);
        this.buildingLayer.add(sp);
        this.buildingItems.push({
          sprite: sp,
          provinceId: p.id,
          x: p.x + bt.dx,
          y: p.y + bt.dy,
          alpha: 0,
          targetAlpha: 0,
        });
      }
    }

    const cam = this.cameras.main;
    const initZoom = isWorld ? 0.56 : 0.9;
    cam.setBounds(-260, -200, W + 520, H + 400);
    cam.centerOn(isWorld ? 1300 : 1050, isWorld ? 700 : 710);
    cam.setZoom(initZoom);
    this.targetZoom = initZoom;

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.isDragging = true;
      this.dragStartX = pointer.x;
      this.dragStartY = pointer.y;
      this.camStartX = cam.scrollX;
      this.camStartY = cam.scrollY;
      this.dragDist = 0;
      this.downButton = pointer.button;
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isDragging && pointer.isDown && this.downButton !== 2) {
        const dx = pointer.x - this.dragStartX;
        const dy = pointer.y - this.dragStartY;
        this.dragDist = Math.hypot(dx, dy);
        cam.scrollX = this.camStartX - dx / cam.zoom;
        cam.scrollY = this.camStartY - dy / cam.zoom;
        this.lodDirty = true;
      } else if (!this.isLobbyPan) {
        const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
        const hit = this.findProvinceAt(worldPt.x, worldPt.y);
        if (hit !== this.hoveredProvinceId) {
          this.hoveredProvinceId = hit;
          this.callbacks.onHoverProvince?.(hit);
          this.redrawOverlays();
        }
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const wasClick = this.dragDist < 8;
      const btn = this.downButton;
      this.isDragging = false;
      if (performance.now() - this.lastMarkerDownTime < 450) return;
      if (!wasClick) return;

      const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
      const hit = this.findProvinceAt(worldPt.x, worldPt.y);
      if (!hit) return;

      if (btn === 2) {
        this.callbacks.onRightClickProvince?.(hit);
        return;
      }

      if (this.targetingArmyId) {
        this.callbacks.onTargetProvinceChosen(hit);
      } else {
        this.callbacks.onSelectProvince(hit);
      }
    });

    this.input.on(
      'wheel',
      (
        pointer: Phaser.Input.Pointer,
        _currentlyOver: unknown,
        _deltaX: number,
        deltaY: number
      ) => {
        const minZ = this.mapData.mapId === 'world' ? 0.34 : 0.45;
        const factor = deltaY > 0 ? 0.875 : 1.14;
        this.targetZoom = Phaser.Math.Clamp(this.targetZoom * factor, minZ, 3.2);
        this.zoomFocusScreen = { x: pointer.x, y: pointer.y };
      }
    );

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        this.pressedKeys.add(e.code);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      this.pressedKeys.delete(e.code);
    };
    const handleBlur = () => {
      this.pressedKeys.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    this.unsubSettings = subscribeUserSettings((settings) => {
      const prevCoast = this.animPreset.map.coastGlowEnabled;
      this.animPreset = getAnimationPreset(settings);
      if (prevCoast !== this.animPreset.map.coastGlowEnabled && this.mapCanvasTex) {
        this.redrawMapTexture();
      }
      if (!this.animPreset.map.seaShimmerEnabled && this.seaWaveGfx) {
        this.seaWaveGfx.clear();
      }
      this.syncCloudVisibility();
    });

    this.unsubFlags = subscribe1939FlagManifest(() => {
      this.refreshAllBadgeFlags();
    });

    const cleanupKeys = () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      this.pressedKeys.clear();
      this.unsubSettings?.();
      this.unsubFlags?.();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanupKeys);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanupKeys);

    this.lastOwnersHash = this.computeOwnerHash();
    this.redrawMapTexture();
    this.redrawVectorBorders(true);
    this.rebuildCurvedCountryLabels();
    this.redrawOverlays();
    this.redrawArrowsAndFrontlines();
    this.syncArmyAndBattleObjects();
    this.refreshCityLabelsText();
    this.evaluateLodAndCollisions(true);
  }

  private ensureVectorSprites() {
    const mkTex = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) return;
      const scale = 3; // 3x high-DPI supersampling for crisp vector quality
      const tex = this.textures.createCanvas(key, w * scale, h * scale)!;
      const ctx = tex.getContext();
      ctx.scale(scale, scale);
      draw(ctx);
      tex.refresh();
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    };

    // Capital Gold Star inside dark badge (thin refined border)
    mkTex('icon_capital', 18, 18, (ctx) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 1.5;
      ctx.beginPath();
      ctx.arc(9, 9, 5.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0c1320';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#e8c468';
      ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 4.0 : 1.7;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = 9 + Math.cos(ang) * r;
        const py = 9 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#f5d77f';
      ctx.fill();
      ctx.restore();
    });

    // Major City Ring (thin refined border)
    mkTex('icon_city_major', 14, 14, (ctx) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 1.4;
      ctx.beginPath();
      ctx.arc(7, 7, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0c1320';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(7, 7, 1.7, 0, Math.PI * 2);
      ctx.fillStyle = '#e8c468';
      ctx.fill();
      ctx.restore();
    });

    // Minor City Dot
    mkTex('icon_city_minor', 10, 10, (ctx) => {
      ctx.beginPath();
      ctx.arc(5, 5, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = '#090e18';
      ctx.stroke();
    });

    // Port Anchor
    mkTex('icon_port', 16, 16, (ctx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(8, 8, 5.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(11, 23, 39, 0.92)';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(8, 4.6, 1.1, 0, Math.PI * 2);
      ctx.moveTo(8, 5.7);
      ctx.lineTo(8, 11.2);
      ctx.moveTo(6.1, 7.6);
      ctx.lineTo(9.9, 7.6);
      ctx.moveTo(5, 9.6);
      ctx.quadraticCurveTo(8, 13, 11, 9.6);
      ctx.stroke();
      ctx.restore();
    });

    // Airbase Plane
    mkTex('icon_airbase', 16, 16, (ctx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(8, 8, 5.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 24, 38, 0.92)';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#7dd3fc';
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(8, 3.8);
      ctx.lineTo(9, 7.2);
      ctx.lineTo(12.2, 8.8);
      ctx.lineTo(12.2, 9.7);
      ctx.lineTo(8.9, 9.0);
      ctx.lineTo(8.7, 11.2);
      ctx.lineTo(10.1, 12.2);
      ctx.lineTo(5.9, 12.2);
      ctx.lineTo(7.3, 11.2);
      ctx.lineTo(7.1, 9.0);
      ctx.lineTo(3.8, 9.7);
      ctx.lineTo(3.8, 8.8);
      ctx.lineTo(7.0, 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Factory Gear
    mkTex('icon_factory', 16, 16, (ctx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(8, 8, 5.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 17, 11, 0.92)';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#d4a843';
      ctx.stroke();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(8, 8, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(8 + Math.cos(a) * 2.9, 8 + Math.sin(a) * 2.9);
        ctx.lineTo(8 + Math.cos(a) * 4.2, 8 + Math.sin(a) * 4.2);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Military Base Shield
    mkTex('icon_milbase', 16, 16, (ctx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(8, 8, 5.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30, 12, 16, 0.92)';
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = '#f87171';
      ctx.stroke();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.moveTo(8, 4.2);
      ctx.lineTo(11, 5.5);
      ctx.lineTo(10.5, 9.1);
      ctx.lineTo(8, 11.8);
      ctx.lineTo(5.5, 9.1);
      ctx.lineTo(5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Commander Star Pip
    mkTex('icon_cmd_star', 10, 10, (ctx) => {
      ctx.beginPath();
      ctx.moveTo(5, 1);
      ctx.lineTo(8.5, 5);
      ctx.lineTo(5, 9);
      ctx.lineTo(1.5, 5);
      ctx.closePath();
      ctx.fillStyle = '#f5d77f';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#070a12';
      ctx.stroke();
    });

    // Army NATO Vector Emblems (14x11 crisp badges)
    const drawNatoBase = (ctx: CanvasRenderingContext2D, stroke: string) => {
      ctx.fillStyle = '#141f31';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(1, 1, 12, 9, 1.8);
      ctx.fill();
      ctx.stroke();
    };

    mkTex('emblem_infantry', 14, 11, (ctx) => {
      drawNatoBase(ctx, '#94a3b8');
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(2.4, 2.2);
      ctx.lineTo(11.6, 8.8);
      ctx.moveTo(11.6, 2.2);
      ctx.lineTo(2.4, 8.8);
      ctx.stroke();
    });

    mkTex('emblem_tank', 14, 11, (ctx) => {
      drawNatoBase(ctx, '#e8c468');
      ctx.strokeStyle = '#f5d77f';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(2.6, 3.1, 8.8, 4.8, 2.3);
      ctx.stroke();
    });

    mkTex('emblem_artillery', 14, 11, (ctx) => {
      drawNatoBase(ctx, '#fb923c');
      ctx.fillStyle = '#fdba74';
      ctx.beginPath();
      ctx.arc(7, 5.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    mkTex('emblem_motorized', 14, 11, (ctx) => {
      drawNatoBase(ctx, '#7dd3fc');
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(2.4, 2.2);
      ctx.lineTo(11.6, 8.6);
      ctx.moveTo(11.6, 2.2);
      ctx.lineTo(2.4, 8.6);
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(4.4, 8.6, 1.15, 0, Math.PI * 2);
      ctx.arc(9.6, 8.6, 1.15, 0, Math.PI * 2);
      ctx.fill();
    });

    mkTex('emblem_cluster', 14, 11, (ctx) => {
      drawNatoBase(ctx, '#e8c468');
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(3.3, 8.4);
      ctx.lineTo(10.5, 2.5);
      ctx.moveTo(10.7, 8.4);
      ctx.lineTo(3.5, 2.5);
      ctx.stroke();
    });

    // Neutral gray "bayrak yok" fallback texture (asla uydurma bayrak çizilmez)
    if (!this.textures.exists('flag_missing')) {
      const fTex = this.textures.createCanvas('flag_missing', 64, 44)!;
      const fCtx = fTex.getContext();
      fCtx.fillStyle = '#334155';
      fCtx.fillRect(0, 0, 64, 44);
      fCtx.strokeStyle = '#64748b';
      fCtx.lineWidth = 2;
      fCtx.strokeRect(2, 2, 60, 40);
      fCtx.strokeStyle = '#94a3b8';
      fCtx.lineWidth = 3;
      fCtx.lineCap = 'round';
      fCtx.beginPath();
      fCtx.moveTo(22, 12);
      fCtx.lineTo(42, 32);
      fCtx.moveTo(42, 12);
      fCtx.lineTo(22, 32);
      fCtx.stroke();
      fTex.refresh();
      fTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    // Soft atmospheric cloud / mist texture for slow drifting layer
    if (!this.textures.exists('mist_puff')) {
      const mTex = this.textures.createCanvas('mist_puff', 256, 128)!;
      const mCtx = mTex.getContext();
      const grad = mCtx.createRadialGradient(128, 64, 8, 128, 64, 120);
      grad.addColorStop(0, 'rgba(226, 238, 250, 0.9)');
      grad.addColorStop(0.5, 'rgba(203, 224, 244, 0.42)');
      grad.addColorStop(1, 'rgba(180, 210, 238, 0)');
      mCtx.fillStyle = grad;
      mCtx.fillRect(0, 0, 256, 128);
      mTex.refresh();
      mTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }

  private initCloudsLayer(W: number, H: number) {
    if (!this.cloudLayer) return;
    this.cloudPuffs = [];
    for (let i = 0; i < 12; i++) {
      const x = ((i * 317) % (W + 400)) - 200;
      const y = ((i * 193) % H);
      const sx = 1.6 + (i % 4) * 0.65;
      const sy = 1.1 + (i % 3) * 0.45;
      const baseAlpha = 0.55 + (i % 3) * 0.2;
      const sprite = this.add.image(x, y, 'mist_puff').setScale(sx, sy).setAlpha(0);
      this.cloudLayer.add(sprite);
      this.cloudPuffs.push({
        sprite,
        speedScale: 0.72 + (i % 5) * 0.16,
        driftY: ((i % 3) - 1) * 0.35,
        baseAlpha,
      });
    }
    this.syncCloudVisibility();
  }

  private syncCloudVisibility() {
    const enabled = this.animPreset.map.cloudsEnabled;
    if (!this.cloudLayer) return;
    this.cloudLayer.setVisible(enabled);
    for (const c of this.cloudPuffs) {
      c.sprite.setAlpha(enabled ? this.animPreset.map.cloudAlpha * c.baseAlpha : 0);
    }
  }

  private getFlagTextureKey(countryId: string): string {
    const resolved = resolveFlagSource({
      countryId,
      scenarioId: this.gameState?.scenarioId || this.lobbyScenarioId,
      state: this.gameState,
      available1939: getAvailable1939FlagsSnapshot(),
    });
    if (resolved.sourceKind === 'missing' || !resolved.url) {
      return 'flag_missing';
    }
    const texKey = `svgflag_${resolved.url.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    if (this.textures.exists(texKey)) {
      return texKey;
    }
    if (!this.loadingFlagKeys.has(texKey)) {
      this.loadingFlagKeys.add(texKey);
      void rasterizeFlagToCanvas(resolved.url, 64, 44).then((canvas) => {
        this.loadingFlagKeys.delete(texKey);
        if (!canvas || !this.scene.isActive()) return;
        if (!this.textures.exists(texKey)) {
          const tex = this.textures.addCanvas(texKey, canvas);
          tex?.setFilter(Phaser.Textures.FilterMode.LINEAR);
        }
        this.refreshAllBadgeFlags();
      });
    }
    return 'flag_missing';
  }

  private refreshAllBadgeFlags() {
    for (const badge of this.activeArmyBadges.values()) {
      if (!badge.countryId) continue;
      const k = this.getFlagTextureKey(badge.countryId);
      if (badge.flagKey !== k && this.textures.exists(k)) {
        badge.flagKey = k;
        badge.flagImg.setTexture(k).setDisplaySize(14, 9.5);
      }
    }
    for (const cl of this.activeClusterBadges.values()) {
      if (!cl.countryId) continue;
      const k = this.getFlagTextureKey(cl.countryId);
      if (cl.flagKey !== k && this.textures.exists(k)) {
        cl.flagKey = k;
        cl.flagImg.setTexture(k).setDisplaySize(14, 9.5);
      }
    }
    for (const slot of this.battleFlagSlots) {
      if (!slot.sprite.scene) continue;
      const k = this.getFlagTextureKey(slot.countryId);
      if (slot.sprite.texture.key !== k && this.textures.exists(k)) {
        slot.sprite.setTexture(k).setDisplaySize(13, 9);
      }
    }
  }

  private drawCompassRose(gfx: Phaser.GameObjects.Graphics, cx: number, cy: number) {
    gfx.lineStyle(1, 0x7aa2c7, 0.14);
    gfx.strokeCircle(cx, cy, 34);
    gfx.lineStyle(0.7, 0x7aa2c7, 0.1);
    gfx.strokeCircle(cx, cy, 24);
    gfx.lineBetween(cx - 42, cy, cx + 42, cy);
    gfx.lineBetween(cx, cy - 42, cx, cy + 42);
    gfx.lineStyle(0.7, 0x7aa2c7, 0.08);
    gfx.lineBetween(cx - 26, cy - 26, cx + 26, cy + 26);
    gfx.lineBetween(cx - 26, cy + 26, cx + 26, cy - 26);
    gfx.fillStyle(0xd4a843, 0.22);
    gfx.fillTriangle(cx, cy - 36, cx - 4.5, cy - 8, cx + 4.5, cy - 8);
  }

  private buildClassifiedEdges() {
    const q = (v: number) => Math.round(v * 4);
    const edgeMap = new Map<string, ClassifiedEdge>();

    for (const p of this.mapData.provinces) {
      for (const poly of p.polygons) {
        if (poly.length < 3) continue;
        for (let i = 0; i < poly.length; i++) {
          const [x1, y1] = poly[i];
          const [x2, y2] = poly[(i + 1) % poly.length];
          if (Math.abs(x1 - x2) < 0.05 && Math.abs(y1 - y2) < 0.05) continue;
          const k1 = `${q(x1)},${q(y1)}`;
          const k2 = `${q(x2)},${q(y2)}`;
          const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
          const existing = edgeMap.get(key);
          if (existing) {
            if (!existing.provIds.includes(p.id)) existing.provIds.push(p.id);
          } else {
            edgeMap.set(key, { x1, y1, x2, y2, provIds: [p.id] });
          }
        }
      }
    }

    for (const edge of edgeMap.values()) {
      if (edge.provIds.length >= 2) continue;
      const p = this.provById.get(edge.provIds[0]);
      if (!p) continue;
      const mx = (edge.x1 + edge.x2) * 0.5;
      const my = (edge.y1 + edge.y2) * 0.5;

      for (const nbId of p.neighbors) {
        const nb = this.provById.get(nbId);
        const bb = this.provBBoxes.get(nbId);
        if (!nb || !bb) continue;
        if (mx < bb.minX - 3 || mx > bb.maxX + 3 || my < bb.minY - 3 || my > bb.maxY + 3) continue;

        let matched = false;
        for (const poly of nb.polygons) {
          for (let i = 0; i < poly.length; i++) {
            const [ax, ay] = poly[i];
            const [bx, by] = poly[(i + 1) % poly.length];
            if (distPointToSegmentSq(mx, my, ax, ay, bx, by) < 1.6) {
              matched = true;
              break;
            }
          }
          if (matched) break;
        }
        if (matched) {
          edge.provIds.push(nbId);
          break;
        }
      }
    }

    this.classifiedEdges = Array.from(edgeMap.values());
  }

  private buildReliefOverlayCanvas(W: number, H: number) {
    const scale = 1.5;
    const sw = Math.ceil(W / scale);
    const sh = Math.ceil(H / scale);
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d')!;

    const mountainSeeds: Array<{ x: number; y: number; rSq: number; weight: number }> = [];
    for (const p of this.mapData.provinces) {
      if (p.terrain === 'mountain' || p.terrain === 'hills') {
        const bb = this.provBBoxes.get(p.id);
        const span = bb ? Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) : 40;
        const rad = Math.max(22, span * 0.55) / scale;
        mountainSeeds.push({
          x: p.x / scale,
          y: p.y / scale,
          rSq: rad * rad,
          weight: p.terrain === 'mountain' ? 0.92 : 0.4,
        });
      }
    }

    const elev = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const nx = x * 0.025;
        const ny = y * 0.025;
        const h = fbm(nx, ny) * 0.45 + fbm(nx * 2.4 + 13.7, ny * 2.4 + 7.1) * 0.25;
        let ridgeBoost = 0;
        for (let i = 0; i < mountainSeeds.length; i++) {
          const s = mountainSeeds[i];
          const dx = x - s.x;
          const dy = y - s.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < s.rSq) {
            const falloff = 1 - dSq / s.rSq;
            ridgeBoost += falloff * falloff * s.weight;
          }
        }
        const ridge = 1 - Math.abs(fbm(nx * 2.9 + 5.2, ny * 2.9 + 9.4) * 2 - 1);
        elev[y * sw + x] = h + Math.min(1.15, ridgeBoost) * (0.45 + ridge * 0.65);
      }
    }

    const img = ctx.createImageData(sw, sh);
    const data = img.data;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const c = elev[y * sw + x];
        const rx = elev[y * sw + Math.min(sw - 1, x + 1)];
        const dy = elev[Math.min(sh - 1, y + 1) * sw + x];
        const slope = (c - rx) * 4.8 + (c - dy) * 4.8;
        const shade = Math.max(66, Math.min(244, Math.round(147 + slope * 108 + (c - 0.55) * 34)));
        const idx = (y * sw + x) * 4;
        data[idx] = shade;
        data[idx + 1] = shade;
        data[idx + 2] = Math.min(255, shade + 5);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.reliefCanvas = canvas;
  }

  spawnProvincePing(
    provinceId: string,
    color = 0xd4a843,
    maxRadius = 44,
    kind: 'ring' | 'nuke' | 'bombing' | 'occupation' = 'ring',
    maxAge = 0.72
  ) {
    if (this.animPreset.mode === 'off') return;
    if (kind === 'nuke' && !this.animPreset.fx.nukePlumeEnabled) return;
    if (kind === 'bombing' && !this.animPreset.fx.bombingShockwaveEnabled) return;
    if (kind === 'ring' && !this.animPreset.fx.clashSparksEnabled) return;
    const p = this.provById.get(provinceId);
    if (!p) return;
    this.effectBursts.push({
      x: p.x,
      y: p.y,
      age: 0,
      maxAge,
      color,
      maxRadius,
      kind,
    });
  }

  spawnNukeEffect(provinceId: string) {
    const dur = (this.animPreset.fx.nukeDurationMs || 1450) / 1000;
    this.spawnProvincePing(provinceId, 0xa3e635, 96, 'nuke', dur);
  }

  spawnBombingEffect(provinceId: string) {
    const dur = (this.animPreset.fx.bombingDurationMs || 740) / 1000;
    this.spawnProvincePing(provinceId, 0xf59e0b, 38, 'bombing', dur);
  }

  spawnOccupationEffect(provinceId: string, color = 0xd4a843) {
    this.spawnProvincePing(provinceId, color, 58, 'occupation', 0.85);
  }

  private spawnFloatingCasualty(x: number, y: number, lossK: number) {
    if (!this.floatingLayer || lossK <= 0 || this.animPreset.mode === 'off') return;
    const txt = this.add
      .text(x + (Math.random() - 0.5) * 12, y - 14, `-${lossK}K`, {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fda4af',
        stroke: '#070a12',
        strokeThickness: 2.5,
        resolution: 2,
      })
      .setOrigin(0.5);
    this.floatingLayer.add(txt);
    this.tweens.add({
      targets: txt,
      y: txt.y - 24,
      alpha: 0,
      duration: this.animPreset.mode === 'light' ? 680 : 900,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  update(_time: number, delta: number) {
    const dtSec = Math.min(0.08, delta / 1000);
    this.pulseTime += dtSec * 3.0;
    const cam = this.cameras.main;

    // Smooth camera zoom interpolation anchored to cursor world point (respects animation preset)
    if (Math.abs(cam.zoom - this.targetZoom) > 0.001) {
      const focus = this.zoomFocusScreen || { x: cam.width * 0.5, y: cam.height * 0.5 };
      const worldBefore = cam.getWorldPoint(focus.x, focus.y);
      if (this.animPreset.map.cameraZoomEaseMs <= 0) {
        cam.setZoom(this.targetZoom);
      } else {
        const rate = 2600 / Math.max(80, this.animPreset.map.cameraZoomEaseMs);
        const nextZoom = cam.zoom + (this.targetZoom - cam.zoom) * Math.min(1, dtSec * rate);
        cam.setZoom(Math.abs(nextZoom - this.targetZoom) < 0.002 ? this.targetZoom : nextZoom);
      }
      const worldAfter = cam.getWorldPoint(focus.x, focus.y);
      cam.scrollX += worldBefore.x - worldAfter.x;
      cam.scrollY += worldBefore.y - worldAfter.y;
      this.lodDirty = true;
      this.redrawVectorBorders(false);
    } else if (this.zoomFocusScreen) {
      this.zoomFocusScreen = null;
    }

    // Smooth WASD / Arrow camera pan
    let panX = 0;
    let panY = 0;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) panX -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) panX += 1;
    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) panY -= 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) panY += 1;

    if (panX !== 0 || panY !== 0) {
      const mag = Math.hypot(panX, panY) || 1;
      const panSpeed = (680 / Math.max(0.45, cam.zoom)) * dtSec;
      cam.scrollX += (panX / mag) * panSpeed;
      cam.scrollY += (panY / mag) * panSpeed;
      this.lodDirty = true;
    } else if (this.isLobbyPan && !this.isDragging && this.animPreset.mode !== 'off') {
      cam.scrollX += Math.sin(this.pulseTime * 0.11) * 0.25;
      cam.scrollY += Math.cos(this.pulseTime * 0.08) * 0.13;
      this.lodDirty = true;
    }

    // Smooth province territory color lerp transitions (only active briefly when territory changes owner)
    if (this.provColorTweens.size > 0) {
      for (const [pid, tw] of this.provColorTweens.entries()) {
        tw.elapsed += dtSec * 1000;
        if (tw.elapsed >= tw.duration) {
          this.provColorTweens.delete(pid);
        }
      }
      this.provLerpRefreshTimer += dtSec;
      if (this.provLerpRefreshTimer >= 0.032 || this.provColorTweens.size === 0) {
        this.provLerpRefreshTimer = 0;
        this.redrawMapTexture();
      }
    }

    // Re-evaluate LOD & Screen-Space Collisions when zoom/pan moved meaningfully
    if (
      this.lodDirty ||
      Math.abs(cam.zoom - this.lastLodEvalZoom) > 0.025 ||
      Math.abs(cam.scrollX - this.lastLodCamX) > 36 ||
      Math.abs(cam.scrollY - this.lastLodCamY) > 36
    ) {
      this.evaluateLodAndCollisions(false);
    }

    // Smooth ~180ms exponential alpha transitions for LOD labels, icons, clusters & armies
    this.tickSmoothFades(dtSec);

    if (this.selectedProvinceId) {
      this.selectionFade =
        this.animPreset.mode === 'off' ? 1 : Math.min(1, this.selectionFade + dtSec * 5.5);
      this.redrawOverlays();
    } else if (this.selectionFade > 0) {
      this.selectionFade = 0;
    }

    if (this.gameState) {
      this.animateArmiesAndClusters(dtSec);
    }

    this.redrawArrowsAndFrontlines();
    this.updateEffectBursts(dtSec);

    // Optional drifting clouds layer (viewport-culled, 60 FPS)
    if (this.animPreset.map.cloudsEnabled && this.cloudPuffs.length > 0) {
      const W = this.mapData.width;
      const H = this.mapData.height;
      const view = cam.worldView;
      const driftBase = this.animPreset.map.cloudDriftSpeedPxPerSec * dtSec;
      for (const c of this.cloudPuffs) {
        c.sprite.x += driftBase * c.speedScale;
        c.sprite.y += c.driftY * dtSec;
        if (c.sprite.x > W + 300) c.sprite.x = -300;
        if (c.sprite.y > H + 150) c.sprite.y = -150;
        if (c.sprite.y < -150) c.sprite.y = H + 150;
        const inView =
          c.sprite.x >= view.x - 280 &&
          c.sprite.x <= view.right + 280 &&
          c.sprite.y >= view.y - 180 &&
          c.sprite.y <= view.bottom + 180;
        c.sprite.setVisible(inView);
      }
    }

    if (this.animPreset.map.seaShimmerEnabled) {
      this.seaWaveTimer += dtSec;
      if (this.seaWaveTimer >= 0.04) {
        this.seaWaveTimer = 0;
        this.redrawAnimatedSeaWaves();
      }
    }
  }

  private redrawAnimatedSeaWaves() {
    if (!this.seaWaveGfx || !this.cameras?.main) return;
    if (!this.animPreset.map.seaShimmerEnabled) {
      this.seaWaveGfx.clear();
      return;
    }
    const view = this.cameras.main.worldView;
    const zoom = this.cameras.main.zoom;
    this.seaWaveGfx.clear();
    const stepY = zoom < 0.7 ? 120 : 88;
    const startY = Math.floor(view.y / stepY) * stepY;
    const endY = view.bottom + stepY;
    const startX = Math.floor((view.x - 60) / 80) * 80;
    const endX = view.right + 80;
    const phase = this.pulseTime * this.animPreset.map.seaShimmerSpeed;

    this.seaWaveGfx.lineStyle(
      Math.max(0.8, 1.1 / Math.sqrt(Math.max(0.4, zoom))),
      0x8bc0e8,
      this.animPreset.map.seaShimmerAlpha
    );
    for (let y = startY; y <= endY; y += stepY) {
      this.seaWaveGfx.beginPath();
      let first = true;
      for (let x = startX; x <= endX; x += 64) {
        const wy = y + Math.sin(x * 0.012 + phase + y * 0.03) * 4.5;
        if (first) {
          this.seaWaveGfx.moveTo(x, wy);
          first = false;
        } else {
          this.seaWaveGfx.lineTo(x, wy);
        }
      }
      this.seaWaveGfx.strokePath();
    }
  }

  private getBadgeScreenScale(): number {
    const zoom = this.cameras?.main?.zoom || 0.9;
    return Phaser.Math.Clamp(0.84 / Math.pow(zoom, 0.78), 0.42, 1.32);
  }

  private getIconScreenScale(): number {
    const zoom = this.cameras?.main?.zoom || 0.9;
    return Phaser.Math.Clamp(0.88 / Math.pow(zoom, 0.62), 0.44, 1.24);
  }

  private tickSmoothFades(dtSec: number) {
    const step = Math.min(1, dtSec * 11.5); // ~180ms exponential transition
    const zoom = this.cameras.main.zoom;
    const view = this.cameras.main.worldView;
    const pad = 120 / Math.max(0.3, zoom);
    const vx1 = view.x - pad;
    const vy1 = view.y - pad;
    const vx2 = view.right + pad;
    const vy2 = view.bottom + pad;

    const iconComp = this.getIconScreenScale();
    const spriteScale = 0.333 * iconComp;
    const textScale = Phaser.Math.Clamp(0.92 / Math.pow(zoom, 0.56), 0.44, 1.24);

    // 1. Country curved labels smooth fade
    for (const cl of this.curvedCountryLabels) {
      const inView = cl.cx + cl.worldW >= vx1 && cl.cx - cl.worldW <= vx2 && cl.cy + cl.worldH >= vy1 && cl.cy - cl.worldH <= vy2;
      if (!inView) {
        cl.image.setVisible(false);
        continue;
      }
      cl.alpha += (cl.targetAlpha - cl.alpha) * step;
      if (cl.alpha < 0.02) {
        cl.image.setVisible(false);
      } else {
        cl.image.setVisible(true);
        cl.image.setAlpha(cl.alpha);
      }
    }

    // 2. Sea labels viewport culling
    for (const sl of this.seaLabels) {
      const inView = sl.x >= vx1 - 80 && sl.x <= vx2 + 80 && sl.y >= vy1 - 40 && sl.y <= vy2 + 40;
      sl.setVisible(inView);
      if (inView) sl.setScale(textScale);
    }

    // 3. City icons & labels smooth fade + culling (labels cleanly right-of-dot)
    for (const item of this.cityItems.values()) {
      const px = item.province.x;
      const py = item.province.y;
      const inView = px >= vx1 && px <= vx2 && py >= vy1 && py <= vy2;
      if (!inView) {
        item.dot.setVisible(false);
        item.text.setVisible(false);
        continue;
      }
      item.alpha += (item.targetAlpha - item.alpha) * step;
      if (item.alpha < 0.02) {
        item.dot.setVisible(false);
        item.text.setVisible(false);
      } else {
        item.dot.setVisible(true).setAlpha(item.alpha).setScale(spriteScale);
        item.text.setVisible(true).setAlpha(item.alpha).setScale(textScale);
        item.text.setPosition(px + (item.isCap ? 8.5 : 6.5) * iconComp, py);
      }
    }

    // 4. Building sprites smooth fade + culling
    for (const bi of this.buildingItems) {
      const inView = bi.x >= vx1 && bi.x <= vx2 && bi.y >= vy1 && bi.y <= vy2;
      if (!inView) {
        bi.sprite.setVisible(false);
        continue;
      }
      bi.alpha += (bi.targetAlpha - bi.alpha) * step;
      if (bi.alpha < 0.02) {
        bi.sprite.setVisible(false);
      } else {
        bi.sprite.setVisible(true).setAlpha(bi.alpha).setScale(spriteScale * 0.9);
      }
    }

    // 5. Army & cluster badge smooth fade, scale compensation, selection pulse & hover lift
    const badgeScale = this.getBadgeScreenScale();
    const selScale = this.animPreset.armies.selectionScale;
    const hoverLift = this.animPreset.armies.hoverLiftPx;
    const selPulse =
      this.animPreset.mode === 'off' ? 0.95 : 0.76 + 0.24 * Math.sin(this.pulseTime * 2.2);
    for (const badge of this.activeArmyBadges.values()) {
      const bx = badge.container.x;
      const by = badge.container.y;
      const inView = bx >= vx1 && bx <= vx2 && by >= vy1 && by <= vy2;
      if (!inView) {
        badge.container.setVisible(false);
        continue;
      }
      const isSelected = Boolean(
        badge.armyId && (badge.armyId === this.selectedArmyId || badge.armyId === this.targetingArmyId)
      );
      const wantAlpha = badge.targetAlpha === 0 ? 0 : badge.isHovered || isSelected ? 1.0 : 0.86;
      badge.alpha += (wantAlpha - badge.alpha) * (this.animPreset.mode === 'off' ? 1 : step);
      const hoverBoost = isSelected ? selScale : badge.isHovered ? Math.max(1.08, selScale * 0.96) : 1.0;
      if (isSelected) {
        badge.selRing.setAlpha(selPulse);
      }
      if (badge.alpha < 0.02) {
        badge.container.setVisible(false);
      } else {
        badge.container.setVisible(true).setAlpha(badge.alpha).setScale(badgeScale * hoverBoost);
        if (badge.isHovered && hoverLift > 0) {
          badge.container.y -= hoverLift;
        }
      }
    }
    for (const cluster of this.activeClusterBadges.values()) {
      const cx = cluster.container.x;
      const cy = cluster.container.y;
      const inView = cx >= vx1 && cx <= vx2 && cy >= vy1 && cy <= vy2;
      if (!inView) {
        cluster.container.setVisible(false);
        continue;
      }
      const wantAlpha = cluster.targetAlpha === 0 ? 0 : cluster.isHovered ? 1.0 : 0.88;
      cluster.alpha += (wantAlpha - cluster.alpha) * (this.animPreset.mode === 'off' ? 1 : step);
      const hoverBoost = cluster.isHovered ? Math.max(1.06, selScale * 0.96) : 1.0;
      if (cluster.alpha < 0.02) {
        cluster.container.setVisible(false);
      } else {
        cluster.container.setVisible(true).setAlpha(cluster.alpha).setScale(badgeScale * 1.04 * hoverBoost);
        cluster.container.y = cluster.targetY - (cluster.isHovered ? hoverLift : 0);
      }
    }
  }

  private evaluateLodAndCollisions(immediate: boolean) {
    const cam = this.cameras.main;
    const zoom = cam.zoom;
    const view = cam.worldView;
    const pad = 90 / Math.max(0.3, zoom);
    const vx1 = view.x - pad;
    const vy1 = view.y - pad;
    const vx2 = view.right + pad;
    const vy2 = view.bottom + pad;

    this.lodDirty = false;
    this.lastLodEvalZoom = zoom;
    this.lastLodCamX = cam.scrollX;
    this.lastLodCamY = cam.scrollY;

    // 3-Tier LOD thresholds:
    // Far (< 0.72): country regions, curved country labels, clustered armies
    // Mid (0.72 .. 1.38): capitals, major cities, clustered armies (split on click or zoom >= 1.38)
    // Close (>= 1.38): all cities (up to viewport cap), province hairlines, individual army counters
    const isFar = zoom < 0.72;
    const isMid = zoom >= 0.72 && zoom < 1.38;
    const isClose = zoom >= 1.38;
    const MAX_VISIBLE_ICONS = 30;
    let visibleIconCount = 0;

    const occupiedBoxes: BBox[] = [];
    const textScale = Phaser.Math.Clamp(0.92 / Math.pow(zoom, 0.56), 0.44, 1.24);
    const iconScale = this.getIconScreenScale();

    // Priority 1: Country Curved Labels (subtle, smaller, wide-spaced, fades smoothly as zoom increases)
    const countryTargetAlpha = zoom >= 1.85 ? 0.16 : zoom >= 1.35 ? 0.30 : 0.46;
    for (const cl of this.curvedCountryLabels) {
      cl.targetAlpha = countryTargetAlpha;
      if (immediate) cl.alpha = countryTargetAlpha;
      if (zoom < 1.45 && cl.cx >= vx1 && cl.cx <= vx2 && cl.cy >= vy1 && cl.cy <= vy2) {
        occupiedBoxes.push({
          x1: cl.cx - cl.worldW * 0.44,
          y1: cl.cy - cl.worldH * 0.38,
          x2: cl.cx + cl.worldW * 0.44,
          y2: cl.cy + cl.worldH * 0.38,
        });
      }
    }

    // Priority 2 -> 4: Capitals > Major Cities > Minor Cities (Collision Checked + Viewport Cap)
    const orderedCities = Array.from(this.cityItems.values()).sort((a, b) => {
      const pa = a.isCap ? 0 : a.isMajor ? 1 : 2;
      const pb = b.isCap ? 0 : b.isMajor ? 1 : 2;
      return pa - pb || b.province.basePop - a.province.basePop;
    });

    for (const item of orderedCities) {
      const px = item.province.x;
      const py = item.province.y;
      if (px < vx1 || px > vx2 || py < vy1 || py > vy2) {
        item.targetAlpha = 0;
        continue;
      }

      const tierAllowed =
        (item.isCap && zoom >= 0.52) ||
        (item.isMajor && (isMid || isClose)) ||
        isClose;

      if (!tierAllowed || (visibleIconCount >= MAX_VISIBLE_ICONS && !item.isCap)) {
        item.targetAlpha = 0;
        if (immediate) item.alpha = 0;
        continue;
      }

      const w = Math.max(26, item.baseWidth * textScale);
      const h = Math.max(11, item.baseHeight * textScale);
      const labelLeft = px + (item.isCap ? 8.5 : 6.5) * iconScale;
      const box: BBox = {
        x1: px - 7 * iconScale,
        y1: py - Math.max(7 * iconScale, h * 0.62),
        x2: labelLeft + w + 6 * iconScale,
        y2: py + Math.max(7 * iconScale, h * 0.62),
      };

      const collides = occupiedBoxes.some((b) => boxesOverlap(box, b));
      if (collides && !item.isCap) {
        item.targetAlpha = 0;
      } else {
        item.targetAlpha = item.isCap && isFar ? 0.78 : 1;
        occupiedBoxes.push(box);
        visibleIconCount++;
      }
      if (immediate) item.alpha = item.targetAlpha;
    }

    // Priority 5: Building Icons — Hidden in default 'political' view (1 icon per city default).
    // Only shown in dedicated infrastructure map modes (economic -> factories, transport -> ports & airbases, military -> bases)
    const allowBuildingsForMode =
      Boolean(this.gameState) &&
      zoom >= 1.0 &&
      (this.mapMode === 'economic' || this.mapMode === 'transport' || this.mapMode === 'military');

    for (const bi of this.buildingItems) {
      if (!allowBuildingsForMode || !this.gameState || visibleIconCount >= MAX_VISIBLE_ICONS) {
        bi.targetAlpha = 0;
        if (immediate) bi.alpha = 0;
        continue;
      }
      const ps = this.gameState.provinces[bi.provinceId];
      const bkey = bi.sprite.getData('bkey') as string;
      const modeMatchesKey =
        (this.mapMode === 'economic' && bkey === 'icon_factory') ||
        (this.mapMode === 'transport' && (bkey === 'icon_port' || bkey === 'icon_airbase')) ||
        (this.mapMode === 'military' && bkey === 'icon_milbase');

      const hasBld =
        modeMatchesKey &&
        ps &&
        ((bkey === 'icon_milbase' && ps.buildings.military_base > 0) ||
          (bkey === 'icon_factory' && ps.buildings.factory > 0) ||
          (bkey === 'icon_airbase' && ps.buildings.airbase > 0) ||
          (bkey === 'icon_port' && ps.buildings.port > 0));

      if (!hasBld || bi.x < vx1 || bi.x > vx2 || bi.y < vy1 || bi.y > vy2) {
        bi.targetAlpha = 0;
        if (immediate) bi.alpha = 0;
        continue;
      }

      const box: BBox = {
        x1: bi.x - 6.5 * iconScale,
        y1: bi.y - 6.5 * iconScale,
        x2: bi.x + 6.5 * iconScale,
        y2: bi.y + 6.5 * iconScale,
      };
      const collides = occupiedBoxes.some((b) => boxesOverlap(box, b));
      bi.targetAlpha = collides ? 0 : 0.92;
      if (bi.targetAlpha > 0) {
        occupiedBoxes.push(box);
        visibleIconCount++;
      }
      if (immediate) bi.alpha = bi.targetAlpha;
    }

    // Group nearby armies per country in BOTH Far & Mid zoom (< 1.38)
    const useClusters = zoom < 1.38;
    for (const badge of this.activeArmyBadges.values()) {
      const inBattle = Boolean(
        badge.armyId && this.gameState?.armies[badge.armyId]?.inBattleId
      );
      const isClusteredOut = useClusters && !inBattle && badge.container.getData('clustered') === true;
      badge.targetAlpha = isClusteredOut ? 0 : 0.80;
      if (immediate) badge.alpha = badge.targetAlpha;
    }
    for (const cl of this.activeClusterBadges.values()) {
      cl.targetAlpha = useClusters ? 0.84 : 0;
      if (immediate) cl.alpha = cl.targetAlpha;
    }
  }

  private animateArmiesAndClusters(dtSec: number) {
    const gs = this.gameState;
    if (!gs) return;
    const moveMs = this.animPreset.armies.moveLerpMs;
    const lerpSpeed = moveMs <= 0 ? 1 : Math.min(1, (dtSec * 2400) / Math.max(80, moveMs));
    const badgeScale = this.getBadgeScreenScale();

    const byProv: Record<string, Army[]> = {};
    for (const army of Object.values(gs.armies)) {
      if (getArmyTotal(army.units) <= 0) continue;
      if (!canPlayerSeeArmy(gs, this.mapData, this.playerCountryId, army)) continue;
      if (!byProv[army.provinceId]) byProv[army.provinceId] = [];
      byProv[army.provinceId].push(army);
    }

    for (const [provId, list] of Object.entries(byProv)) {
      const mp = this.provById.get(provId);
      if (!mp) continue;

      list.forEach((army, idx) => {
        // Lift badges clearly above city dot and left-center so right-side city labels stay readable
        let targetX = mp.x - 4 * badgeScale;
        let targetY = mp.y - 24 * badgeScale;
        let clashOffsetX = 0;
        let clashOffsetY = 0;

        if (army.inBattleId && gs.battles[army.inBattleId]) {
          const battle = gs.battles[army.inBattleId];
          const fromP = this.provById.get(battle.fromProvinceId);
          const toP = this.provById.get(battle.provinceId);
          if (fromP && toP) {
            const dx = toP.x - fromP.x;
            const dy = toP.y - fromP.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / len;
            const uy = dy / len;
            const px = -uy;
            const py = ux;
            const isAttacker = army.countryId === battle.attackerCountryId;
            const sideSign = isAttacker ? -1 : 1;
            const spread = (idx - (list.length - 1) / 2) * (16 * badgeScale);

            targetX = toP.x + sideSign * ux * 22 + px * spread;
            targetY = toP.y + sideSign * uy * 22 + py * spread - 14;

            if (this.animPreset.mode !== 'off') {
              const strikeWave = Math.pow(
                Math.max(0, Math.sin(this.pulseTime * 2.8 + (isAttacker ? 0 : Math.PI) + idx * 0.5)),
                4
              );
              const lungeDir = isAttacker ? 1 : -1;
              clashOffsetX = lungeDir * ux * strikeWave * 7.5;
              clashOffsetY = lungeDir * uy * strikeWave * 7.5;
            }
          }
        } else if (army.path.length > 0 && army.moveProgress > 0) {
          const nextMp = this.provById.get(army.path[0]);
          if (nextMp) {
            const t = Math.min(0.92, army.moveProgress / 100);
            targetX = mp.x + (nextMp.x - mp.x) * t - 4 * badgeScale;
            targetY = mp.y + (nextMp.y - mp.y) * t - 24 * badgeScale;
          }
        } else if (list.length > 1) {
          // Clean upward stagger above the city dot so city dots and right-hand labels stay clear
          const col = list.length >= 4 ? idx % 2 : 0;
          const row = list.length >= 4 ? Math.floor(idx / 2) : idx;
          const colShift = list.length >= 4 ? (col === 0 ? -24 : 20) * badgeScale : -4 * badgeScale;
          targetX = mp.x + colShift;
          targetY = mp.y - (24 + row * 21) * badgeScale;
        }

        const cur = this.armyVisualPos.get(army.id) || { x: targetX, y: targetY };
        cur.x += (targetX - cur.x) * lerpSpeed;
        cur.y += (targetY - cur.y) * lerpSpeed;
        this.armyVisualPos.set(army.id, cur);

        const badge = this.activeArmyBadges.get(army.id);
        if (badge) {
          const bob =
            this.animPreset.mode === 'full' && army.path.length > 0 && !army.inBattleId
              ? Math.sin(this.pulseTime * 2.3 + idx) * 1.2
              : 0;
          badge.container.setPosition(cur.x + clashOffsetX, cur.y + clashOffsetY + bob);
        }
      });
    }
  }

  private updateEffectBursts(dtSec: number) {
    this.fxGfx.clear();
    const view = this.cameras?.main?.worldView;
    const vx1 = view ? view.x - 140 : -9999;
    const vy1 = view ? view.y - 140 : -9999;
    const vx2 = view ? view.right + 140 : 99999;
    const vy2 = view ? view.bottom + 140 : 99999;

    if (this.gameState) {
      // Occupation fill progress arcs on sieged provinces (viewport-culled)
      if (this.animPreset.armies.occupationRingEnabled) {
        for (const ps of Object.values(this.gameState.provinces)) {
          if (!ps.occupationTargetId || !ps.occupationProgress || ps.occupationProgress <= 0) continue;
          const mp = this.provById.get(ps.id);
          if (!mp || mp.x < vx1 || mp.x > vx2 || mp.y < vy1 || mp.y > vy2) continue;
          const occHex = getCountryDisplay(this.gameState, ps.occupationTargetId).color || '#d4a843';
          const occCol = parseInt(occHex.replace('#', ''), 16) || 0xd4a843;
          const endAngle = -Math.PI / 2 + (Math.PI * 2 * Math.min(100, ps.occupationProgress)) / 100;
          this.fxGfx.lineStyle(2.4, occCol, 0.85);
          this.fxGfx.beginPath();
          this.fxGfx.arc(mp.x, mp.y, 13, -Math.PI / 2, endAngle, false);
          this.fxGfx.strokePath();
        }
      }

      // Pulsing combat beacon rings & clash tracers (viewport-culled)
      const pulseMs = this.animPreset.armies.battleRingPulseMs;
      for (const battle of Object.values(this.gameState.battles)) {
        if (!canPlayerSeeBattle(this.gameState, this.mapData, this.playerCountryId, battle)) continue;
        const from = this.provById.get(battle.fromProvinceId);
        const to = this.provById.get(battle.provinceId);
        if (!to || to.x < vx1 || to.x > vx2 || to.y < vy1 || to.y > vy2) continue;

        const dx = from ? to.x - from.x : 1;
        const dy = from ? to.y - from.y : 0;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const px = -uy;
        const py = ux;

        const pushFrac = (battle.progress - 50) / 100;
        const lineCx = to.x + ux * (pushFrac * 16);
        const lineCy = to.y + uy * (pushFrac * 16) - 5;

        this.fxGfx.lineStyle(3.2, 0xb91c1c, 0.58);
        this.fxGfx.lineBetween(lineCx - px * 17, lineCy - py * 17, lineCx + px * 17, lineCy + py * 17);
        this.fxGfx.lineStyle(1.4, 0xe8c468, 0.9);
        this.fxGfx.lineBetween(lineCx - px * 14, lineCy - py * 14, lineCx + px * 14, lineCy + py * 14);

        if (pulseMs > 0) {
          const ringPeriod = 1000 / Math.max(300, pulseMs);
          const ringPhase = (this.pulseTime * ringPeriod * 0.45 + battle.startDay * 0.2) % 1;
          this.fxGfx.lineStyle(1.6, 0xef4444, (1 - ringPhase) * 0.62);
          this.fxGfx.strokeCircle(to.x, to.y - 4, 12 + ringPhase * 15);
        }

        if (this.animPreset.fx.clashSparksEnabled) {
          const atkBaseX = to.x - ux * 20;
          const atkBaseY = to.y - uy * 20 - 5;
          const defBaseX = to.x + ux * 18;
          const defBaseY = to.y + uy * 18 - 5;

          for (let r = 0; r < 2; r++) {
            const lateral = (r - 0.5) * 8;
            const phaseA = (this.pulseTime * 1.9 + r * 0.45) % 1;
            const phaseD = (this.pulseTime * 1.9 + r * 0.45 + 0.5) % 1;

            const ax0 = atkBaseX + px * lateral;
            const ay0 = atkBaseY + py * lateral;
            const ax1 = defBaseX + px * lateral;
            const ay1 = defBaseY + py * lateral;
            const txA = ax0 + (ax1 - ax0) * phaseA;
            const tyA = ay0 + (ay1 - ay0) * phaseA;
            this.fxGfx.lineStyle(1.6, 0xfde68a, 0.85);
            this.fxGfx.lineBetween(txA - ux * 4.5, tyA - uy * 4.5, txA, tyA);

            const txD = ax1 + (ax0 - ax1) * phaseD;
            const tyD = ay1 + (ay0 - ay1) * phaseD;
            this.fxGfx.lineStyle(1.5, 0x93c5fd, 0.78);
            this.fxGfx.lineBetween(txD + ux * 4.5, tyD + uy * 4.5, txD, tyD);
          }

          const blastPhase = (this.pulseTime * 1.4 + battle.startDay) % 1;
          const ringR = 6 + blastPhase * 18;
          this.fxGfx.lineStyle(1.6, 0xd97706, (1 - blastPhase) * 0.65);
          this.fxGfx.strokeCircle(lineCx, lineCy, ringR);
        }

        const clashBeat =
          this.animPreset.mode === 'off'
            ? 0.9
            : 0.72 + 0.28 * Math.sin(this.pulseTime * 4.2 + battle.startDay);
        const cr = 7.5 * clashBeat;
        this.fxGfx.lineStyle(2.0, 0xfef08a, 0.9);
        this.fxGfx.lineBetween(lineCx - cr, lineCy - cr, lineCx + cr, lineCy + cr);
        this.fxGfx.lineBetween(lineCx - cr, lineCy + cr, lineCx + cr, lineCy - cr);
      }
    }

    for (let i = this.effectBursts.length - 1; i >= 0; i--) {
      const b = this.effectBursts[i];
      b.age += dtSec;
      if (b.age >= b.maxAge) {
        this.effectBursts.splice(i, 1);
        continue;
      }
      if (b.x < vx1 || b.x > vx2 || b.y < vy1 || b.y > vy2) continue;

      const p = b.age / b.maxAge;
      const radius = 8 + p * b.maxRadius;
      const alpha = (1 - p) * 0.88;

      if (b.kind === 'nuke') {
        const coreAlpha = Math.max(0, 1 - p * 1.5);
        this.fxGfx.fillStyle(0xfef9c3, coreAlpha * 0.82);
        this.fxGfx.fillCircle(b.x, b.y, 16 * (1 - p * 0.35));
        this.fxGfx.lineStyle(3.6 * (1 - p) + 1.0, 0xa3e635, alpha);
        this.fxGfx.strokeCircle(b.x, b.y, radius);
        this.fxGfx.lineStyle(2.2 * (1 - p) + 0.6, 0xfacc15, alpha * 0.9);
        this.fxGfx.strokeCircle(b.x, b.y, radius * 0.68);
        // Rising smoke plume
        this.fxGfx.fillStyle(0x334155, (1 - p) * 0.42);
        this.fxGfx.fillCircle(b.x, b.y - p * 26, 12 + p * 16);
      } else if (b.kind === 'bombing') {
        for (let k = 0; k < 3; k++) {
          const lp = Math.max(0, Math.min(1, (p - k * 0.16) / 0.68));
          if (lp <= 0 || lp >= 1) continue;
          const ox = Math.cos(k * 2.1 + b.x) * 12;
          const oy = Math.sin(k * 2.4 + b.y) * 10;
          const r = 4 + lp * (b.maxRadius * 0.62);
          this.fxGfx.lineStyle(2.0 * (1 - lp) + 0.6, 0xf97316, (1 - lp) * 0.9);
          this.fxGfx.strokeCircle(b.x + ox, b.y + oy, r);
          this.fxGfx.fillStyle(0xfef08a, (1 - lp) * 0.35);
          this.fxGfx.fillCircle(b.x + ox, b.y + oy, r * 0.4);
        }
      } else if (b.kind === 'occupation') {
        this.fxGfx.lineStyle(2.8 * (1 - p) + 0.9, 0xe8c468, alpha);
        this.fxGfx.strokeCircle(b.x, b.y, radius * 0.85);
        this.fxGfx.lineStyle(2.2 * (1 - p) + 0.8, b.color, alpha);
        this.fxGfx.strokeCircle(b.x, b.y, radius);
        this.fxGfx.fillStyle(b.color, alpha * 0.18);
        this.fxGfx.fillCircle(b.x, b.y, radius * 0.52);
      } else {
        this.fxGfx.lineStyle(2.4 * (1 - p) + 0.8, b.color, alpha);
        this.fxGfx.strokeCircle(b.x, b.y, radius);
        this.fxGfx.fillStyle(b.color, alpha * 0.14);
        this.fxGfx.fillCircle(b.x, b.y, radius * 0.6);
      }
    }
  }

  private refreshCityLabelsText() {
    for (const item of this.cityItems.values()) {
      const name = getProvinceDisplayName(this.gameState, item.province, this.lobbyScenarioId);
      if (item.text.text !== name) {
        item.text.setText(name);
        item.baseWidth = item.text.width;
        item.baseHeight = item.text.height;
      }
      const ownerId = this.getProvinceOwner(item.province);
      const dispCap = getCountryDisplay(this.gameState, ownerId, this.lobbyScenarioId).capitalProvinceId;
      const isCap = item.province.id === dispCap || (item.province.isCapital && ownerId === item.province.countryId);
      if (item.isCap !== isCap) {
        item.isCap = isCap;
        item.dot.setTexture(isCap ? 'icon_capital' : item.isMajor ? 'icon_city_major' : 'icon_city_minor');
        item.text.setColor(isCap ? '#f7e3a8' : item.isMajor ? '#e2e8f0' : '#cbd5e1');
      }
    }
  }

  syncState(params: {
    gameState: GameState | null;
    playerCountryId: string | null;
    mapMode: MapMode;
    selectedProvinceId: string | null;
    selectedArmyId: string | null;
    targetingArmyId: string | null;
    highlightOwnTargets?: boolean;
    lobbyScenarioId: ScenarioId;
    isLobbyPan: boolean;
  }) {
    const wasLobby = !this.gameState;
    const modeChanged = this.mapMode !== params.mapMode;
    const scenarioChanged = this.lobbyScenarioId !== params.lobbyScenarioId;
    const playerChanged = this.playerCountryId !== params.playerCountryId;
    const selectionChanged = this.selectedProvinceId !== params.selectedProvinceId;

    if (params.gameState) {
      for (const p of Object.values(params.gameState.provinces)) {
        const prev = this.prevControllers.get(p.id);
        if (prev && prev !== p.controllerId) {
          const hex = getCountryDisplay(params.gameState, p.controllerId).color;
          const colorNum = parseInt(hex.replace('#', ''), 16) || 0xd4a843;
          this.spawnOccupationEffect(p.id, colorNum);
        }
        this.prevControllers.set(p.id, p.controllerId);

        if (p.nuked && !this.prevNuked.has(p.id)) {
          if (this.prevNuked.size > 0 || prev !== undefined) {
            this.spawnNukeEffect(p.id);
          }
          this.prevNuked.add(p.id);
        } else if (!p.nuked) {
          this.prevNuked.delete(p.id);
        }

        const dmg = getProvinceTotalDamagedCount(p);
        const prevDmg = this.prevDamaged.get(p.id);
        if (prevDmg !== undefined && dmg > prevDmg) {
          this.spawnBombingEffect(p.id);
        }
        this.prevDamaged.set(p.id, dmg);
      }

      for (const army of Object.values(params.gameState.armies)) {
        const curTotal = getArmyTotal(army.units);
        const prevTotal = this.prevArmyTotals.get(army.id);
        if (
          prevTotal !== undefined &&
          curTotal < prevTotal &&
          army.inBattleId &&
          canPlayerSeeArmy(params.gameState, this.mapData, params.playerCountryId, army)
        ) {
          const pos = this.armyVisualPos.get(army.id) || this.provById.get(army.provinceId);
          if (pos) this.spawnFloatingCasualty(pos.x, pos.y, prevTotal - curTotal);
        }
        this.prevArmyTotals.set(army.id, curTotal);
      }
    } else {
      this.prevControllers.clear();
      this.prevNuked.clear();
      this.prevDamaged.clear();
      this.prevArmyTotals.clear();
      this.provColorTweens.clear();
    }

    this.gameState = params.gameState;
    this.playerCountryId = params.playerCountryId;
    this.mapMode = params.mapMode;
    this.selectedProvinceId = params.selectedProvinceId;
    if (selectionChanged) this.selectionFade = 0;
    this.selectedArmyId = params.selectedArmyId;
    this.targetingArmyId = params.targetingArmyId;
    this.highlightOwnTargets = Boolean(params.highlightOwnTargets || params.targetingArmyId);
    this.lobbyScenarioId = params.lobbyScenarioId;
    this.isLobbyPan = params.isLobbyPan;

    if (!this.mapCanvasTex) return;

    // Opening match zoom-in flourish when entering active gameplay from Lobby
    if (wasLobby && params.gameState && this.cameras?.main && this.animPreset.map.openingZoomInMs > 0) {
      const capId =
        params.playerCountryId &&
        getCountryDisplay(params.gameState, params.playerCountryId, params.lobbyScenarioId).capitalProvinceId;
      const capProv = capId ? this.provById.get(capId) : null;
      const isWorld = this.mapData.mapId === 'world';
      const baseZoom = isWorld ? 0.62 : 0.96;
      this.cameras.main.setZoom(baseZoom * 0.86);
      this.targetZoom = baseZoom;
      if (capProv) {
        this.cameras.main.pan(capProv.x, capProv.y, this.animPreset.map.openingZoomInMs, 'Cubic.easeOut');
      }
    }

    const ownerHash = this.computeOwnerHash();
    if (ownerHash !== this.lastOwnersHash || modeChanged || scenarioChanged || playerChanged) {
      this.lastOwnersHash = ownerHash;

      // Queue smooth territory color transitions on political/diplomacy color shifts
      const lerpMs = this.animPreset.map.provinceColorLerpMs;
      if (!modeChanged && !scenarioChanged && lerpMs > 0 && this.provLastHex.size > 0) {
        for (const p of this.mapData.provinces) {
          const ps = this.gameState?.provinces[p.id];
          const isOcc = Boolean(this.mapMode === 'political' && ps && ps.ownerId && ps.controllerId !== ps.ownerId);
          const nextHex =
            isOcc && ps
              ? getCountryDisplay(this.gameState, ps.ownerId, this.lobbyScenarioId).color
              : this.getProvinceFillColor(p);
          const oldHex = this.provLastHex.get(p.id);
          if (oldHex && oldHex !== nextHex) {
            this.provColorTweens.set(p.id, {
              fromHex: oldHex,
              toHex: nextHex,
              elapsed: 0,
              duration: lerpMs,
            });
          }
        }
      }

      this.redrawMapTexture();
      this.redrawVectorBorders(true);
      this.rebuildCurvedCountryLabels();
      this.refreshCityLabelsText();

      if (modeChanged && this.mapImage && this.animPreset.map.mapModeCrossfadeMs > 0) {
        this.mapImage.setAlpha(0.62);
        this.tweens.add({
          targets: this.mapImage,
          alpha: 1,
          duration: this.animPreset.map.mapModeCrossfadeMs,
          ease: 'Cubic.easeOut',
        });
      }
    }

    this.redrawOverlays();
    this.redrawArrowsAndFrontlines();
    this.syncArmyAndBattleObjects();
    this.evaluateLodAndCollisions(false);
  }

  zoomStep(mult: number) {
    if (!this.cameras?.main) return;
    const minZ = this.mapData.mapId === 'world' ? 0.34 : 0.45;
    this.targetZoom = Phaser.Math.Clamp(this.targetZoom * mult, minZ, 3.2);
    this.zoomFocusScreen = { x: this.cameras.main.width * 0.5, y: this.cameras.main.height * 0.5 };
  }

  focusProvince(provinceId: string) {
    const p = this.provById.get(provinceId);
    if (!p || !this.cameras?.main) return;
    const dur = this.animPreset.map.cameraZoomEaseMs > 0 ? Math.max(260, this.animPreset.map.cameraZoomEaseMs * 1.6) : 0;
    if (dur <= 0) {
      this.cameras.main.centerOn(p.x, p.y);
    } else {
      this.cameras.main.pan(p.x, p.y, dur, this.animPreset.map.cameraZoomEasing || 'Cubic.easeOut');
    }
    this.lodDirty = true;
  }

  resetCamera() {
    if (!this.cameras?.main) return;
    const isWorld = this.mapData.mapId === 'world';
    const dur = this.animPreset.map.cameraZoomEaseMs > 0 ? Math.max(260, this.animPreset.map.cameraZoomEaseMs * 1.6) : 0;
    if (dur <= 0) {
      this.cameras.main.centerOn(isWorld ? 1300 : 1050, isWorld ? 700 : 710);
    } else {
      this.cameras.main.pan(isWorld ? 1300 : 1050, isWorld ? 700 : 710, dur, this.animPreset.map.cameraZoomEasing || 'Cubic.easeOut');
    }
    this.targetZoom = isWorld ? 0.56 : 0.9;
    this.zoomFocusScreen = { x: this.cameras.main.width * 0.5, y: this.cameras.main.height * 0.5 };
    this.lodDirty = true;
  }

  private computeOwnerHash(): string {
    if (!this.gameState) return `lobby_${this.lobbyScenarioId}_${this.mapMode}`;
    const provPart = Object.values(this.gameState.provinces)
      .map(
        (p) =>
          `${p.id}:${p.ownerId}:${p.controllerId}:${Math.floor((p.resistance || 0) / 15)}:${p.supplyLevel}:${p.supplyCut ? 1 : 0}:${getProvinceTotalDamagedCount(p)}:${p.nuked ? 1 : 0}:${p.occupationTargetId || ''}:${Math.floor(
            (p.occupationProgress || 0) / 14
          )}:${p.buildings.factory}:${p.buildings.military_base}:${p.buildings.railway}`
      )
      .join('|');
    const formPart = Object.values(this.gameState.countries)
      .filter((c) => c.formedNationId)
      .map((c) => `${c.id}:${c.formedNationId}`)
      .join(',');
    const frontPart = Object.values(this.gameState.frontlines || {})
      .filter((f) => f.countryId === this.playerCountryId)
      .map((f) => `${f.id}:${f.order}`)
      .join(',');
    if (this.mapMode === 'military') {
      const battlePart = Object.keys(this.gameState.battles).length;
      const armyPart = Object.keys(this.gameState.armies).length;
      return `${provPart}#F${formPart}#FL${frontPart}#M${battlePart}_${armyPart}`;
    }
    return `${provPart}#F${formPart}#FL${frontPart}`;
  }

  private getProvinceOwner(p: MapProvinceStatic): string {
    if (this.gameState?.provinces[p.id]) {
      return this.gameState.provinces[p.id].controllerId;
    }
    const scen = SCENARIOS[this.lobbyScenarioId];
    return scen?.provinceOwnerOverrides[p.id] || p.countryId;
  }

  private getProvinceFillColor(p: MapProvinceStatic): string {
    const ownerId = this.getProvinceOwner(p);
    if (this.mapMode === 'terrain') {
      const tColors: Record<string, string> = {
        plains: '#677d4d',
        forest: '#3e6346',
        hills: '#8c6f46',
        mountain: '#6a727d',
        desert: '#b38b52',
        urban: '#545d6b',
      };
      return tColors[p.terrain] || '#64748b';
    }

    if (this.mapMode === 'supply' && this.gameState?.provinces[p.id]) {
      const ps = this.gameState.provinces[p.id];
      if (ps.supplyCut || ps.inSupply === false) return '#8f242b';
      const sup = ps.supplyLevel;
      if (sup >= 82) return '#2f856b';
      if (sup >= 60) return '#4d7c58';
      return '#9c7f34';
    }

    if (this.mapMode === 'economic' && this.gameState?.provinces[p.id]) {
      const ps = this.gameState.provinces[p.id];
      const score = ps.buildings.factory * 14 + Math.min(20, ps.population / 180000);
      if (score >= 46) return '#b58438';
      if (score >= 28) return '#8c8a46';
      if (score >= 16) return '#3e7370';
      return '#303b4d';
    }

    if (this.mapMode === 'transport' && this.gameState?.provinces[p.id]) {
      const ps = this.gameState.provinces[p.id];
      if (ps.buildings.port > 0 || ps.buildings.airbase > 0) return '#2f6d8f';
      if (ps.buildings.railway > 0 || ps.buildings.road >= 2) return '#4b7f6e';
      if (p.isPort) return '#3c5a73';
      return '#2d3748';
    }

    if (this.mapMode === 'military' && this.gameState?.provinces[p.id]) {
      const ps = this.gameState.provinces[p.id];
      const inBattle = Object.values(this.gameState.battles).some((b) => b.provinceId === p.id);
      if (inBattle || (ps.occupationProgress || 0) > 0) return '#a13838';
      const armyHere = Object.values(this.gameState.armies).some(
        (a) =>
          a.provinceId === p.id &&
          getArmyTotal(a.units) > 0 &&
          canPlayerSeeArmy(this.gameState!, this.mapData, this.playerCountryId, a)
      );
      if (armyHere) return '#437855';
      if (ps.buildings.military_base > 0 || ps.defenseLevel >= 35) return '#8c6232';
      return '#263142';
    }

    if (this.mapMode === 'diplomacy' && this.gameState && this.playerCountryId) {
      if (ownerId === this.playerCountryId) return '#437855';
      const rel = getRelation(this.gameState.relations, this.playerCountryId, ownerId);
      if (rel.atWar) return '#9e3838';
      if (rel.allied) return '#466f9e';
      if (rel.nonAggression) return '#437370';
      return '#3f4959';
    }

    return getCountryDisplay(this.gameState, ownerId, this.lobbyScenarioId).color;
  }

  private redrawMapTexture() {
    const ctx = this.mapCanvasTex.getContext();
    const W = this.mapData.width;
    const H = this.mapData.height;
    ctx.clearRect(0, 0, W, H);

    const buildLandPaths = () => {
      ctx.beginPath();
      for (const p of this.mapData.provinces) {
        for (const poly of p.polygons) {
          if (poly.length < 3) continue;
          ctx.moveTo(poly[0][0], poly[0][1]);
          for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
          ctx.closePath();
        }
      }
    };

    // 1. Multi-layered coastal continental shelf glow (governed by animationConfig)
    if (this.animPreset.map.coastGlowEnabled && this.animPreset.map.coastGlowAlpha > 0) {
      const glowScale = this.animPreset.map.coastGlowAlpha / 0.22;
      ctx.save();
      ctx.lineJoin = 'round';
      buildLandPaths();
      ctx.strokeStyle = `rgba(42, 96, 146, ${(0.16 * glowScale).toFixed(3)})`;
      ctx.lineWidth = 20;
      ctx.stroke();
      ctx.strokeStyle = `rgba(66, 134, 186, ${(0.2 * glowScale).toFixed(3)})`;
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(125, 186, 232, ${(0.26 * glowScale).toFixed(3)})`;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Sculpted terrain hillshade clipped onto landmasses
    ctx.save();
    buildLandPaths();
    ctx.clip();
    ctx.drawImage(this.reliefCanvas, 0, 0, W, H);

    // 3. Desaturated, balanced cartographic nation/mode fill (with optional color transition lerp)
    for (const p of this.mapData.provinces) {
      const ps = this.gameState?.provinces[p.id];
      const isOccupiedPolitical = Boolean(
        this.mapMode === 'political' && ps && ps.ownerId && ps.controllerId !== ps.ownerId
      );
      const targetHex = isOccupiedPolitical && ps
        ? getCountryDisplay(this.gameState, ps.ownerId, this.lobbyScenarioId).color
        : this.getProvinceFillColor(p);
      this.provLastHex.set(p.id, targetHex);
      const tw = this.provColorTweens.get(p.id);
      const baseColor = tw
        ? lerpHexColor(tw.fromHex, tw.toHex, Math.min(1, tw.elapsed / Math.max(1, tw.duration)))
        : targetHex;
      const nuked = ps?.nuked;
      const fillAlpha = this.mapMode === 'political' ? 0.67 : 0.74;
      ctx.fillStyle = nuked
        ? 'rgba(56, 56, 62, 0.88)'
        : harmonizeHexToRgba(baseColor, fillAlpha, this.mapMode === 'political' ? 0.18 : 0.08);

      for (const poly of p.polygons) {
        if (poly.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
        ctx.closePath();
        ctx.fill();
      }

      // Occupied Territory Diagonal Stripes (Owner base color + Occupier diagonal hatching)
      if (isOccupiedPolitical && ps && !nuked) {
        const ctrlHex = getCountryDisplay(this.gameState, ps.controllerId, this.lobbyScenarioId).color || '#e2bd6b';
        const bb = this.provBBoxes.get(p.id);
        if (bb) {
          ctx.save();
          ctx.beginPath();
          for (const poly of p.polygons) {
            if (poly.length < 3) continue;
            ctx.moveTo(poly[0][0], poly[0][1]);
            for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
            ctx.closePath();
          }
          ctx.clip();
          ctx.strokeStyle = harmonizeHexToRgba(ctrlHex, 0.86, 0.12);
          ctx.lineWidth = 4.2;
          const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) + 32;
          for (let d = -span; d <= span * 2; d += 9) {
            ctx.beginPath();
            ctx.moveTo(bb.minX + d, bb.minY - 8);
            ctx.lineTo(bb.minX + d - span, bb.minY + span + 8);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Topographic mountain & hill hachures
      if (p.terrain === 'mountain' || p.terrain === 'hills') {
        const ridgeCount = p.terrain === 'mountain' ? 4 : 2;
        ctx.save();
        ctx.strokeStyle = p.terrain === 'mountain' ? 'rgba(15, 23, 38, 0.24)' : 'rgba(15, 23, 38, 0.14)';
        ctx.lineWidth = 0.85;
        ctx.lineCap = 'round';
        for (let r = 0; r < ridgeCount; r++) {
          const rx = p.x + (r - (ridgeCount - 1) / 2) * 8;
          const ry = p.y + (r % 2 === 0 ? -4 : 5);
          ctx.beginPath();
          ctx.moveTo(rx - 5, ry + 3);
          ctx.lineTo(rx, ry - 2.5);
          ctx.lineTo(rx + 5, ry + 3);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Active Siege Diagonal Hatching (opposite angle from occupation stripes)
      if (ps && ps.occupationTargetId && (ps.occupationProgress || 0) > 0) {
        const occHex = getCountryDisplay(this.gameState, ps.occupationTargetId).color || '#d4a843';
        const occAlpha = Math.min(0.62, 0.24 + ((ps.occupationProgress || 0) / 100) * 0.38);
        const bb = this.provBBoxes.get(p.id);
        if (bb) {
          ctx.save();
          ctx.beginPath();
          for (const poly of p.polygons) {
            if (poly.length < 3) continue;
            ctx.moveTo(poly[0][0], poly[0][1]);
            for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
            ctx.closePath();
          }
          ctx.clip();
          ctx.strokeStyle = harmonizeHexToRgba(occHex, occAlpha, 0.1);
          ctx.lineWidth = 2.6;
          const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) + 32;
          for (let d = -span; d <= span * 2; d += 10) {
            ctx.beginPath();
            ctx.moveTo(bb.minX + d, bb.minY - 8);
            ctx.lineTo(bb.minX + d + span, bb.minY + span + 8);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Disconnected Supply Pocket Warning Stripes (Supply Map Mode) & Strategic Bombing Scorch Overlay
      const dmgCount = ps ? getProvinceTotalDamagedCount(ps) : 0;
      if (
        ps &&
        ((this.mapMode === 'supply' && (ps.supplyCut || ps.inSupply === false)) || dmgCount > 0)
      ) {
        const bb = this.provBBoxes.get(p.id);
        if (bb) {
          ctx.save();
          ctx.beginPath();
          for (const poly of p.polygons) {
            if (poly.length < 3) continue;
            ctx.moveTo(poly[0][0], poly[0][1]);
            for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
            ctx.closePath();
          }
          ctx.clip();
          if (this.mapMode === 'supply' && (ps.supplyCut || ps.inSupply === false)) {
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
            ctx.lineWidth = 2.4;
            const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) + 28;
            for (let d = -span; d <= span * 2; d += 11) {
              ctx.beginPath();
              ctx.moveTo(bb.minX + d, bb.minY - 6);
              ctx.lineTo(bb.minX + d - span, bb.minY + span + 6);
              ctx.stroke();
            }
          }
          if (dmgCount > 0) {
            ctx.fillStyle = `rgba(245, 158, 11, ${Math.min(0.24, 0.08 + dmgCount * 0.05)})`;
            ctx.fillRect(bb.minX, bb.minY, bb.maxX - bb.minX, bb.maxY - bb.minY);
          }
          ctx.restore();
        }
      }
    }

    // 4. Cartographic Major Rivers (Europe projection)
    if (this.mapData.mapId !== 'world') {
      ctx.save();
      ctx.strokeStyle = 'rgba(46, 112, 166, 0.56)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const river of MAJOR_RIVERS) {
        if (river.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(river[0][0], river[0][1]);
        for (let i = 1; i < river.length - 1; i++) {
          const xc = (river[i][0] + river[i + 1][0]) * 0.5;
          const yc = (river[i][1] + river[i + 1][1]) * 0.5;
          ctx.quadraticCurveTo(river[i][0], river[i][1], xc, yc);
        }
        const last = river[river.length - 1];
        ctx.lineTo(last[0], last[1]);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
    this.mapCanvasTex.refresh();
  }

  // Crisp WebGL Vector Borders that adapt thickness and internal-province visibility cleanly to zoom
  private redrawVectorBorders(force: boolean) {
    if (!this.borderGfx || !this.cameras?.main) return;
    const zoom = this.cameras.main.zoom;
    if (!force && this.lastBorderZoom > 0 && Math.abs(zoom - this.lastBorderZoom) / this.lastBorderZoom < 0.04) {
      return;
    }
    this.lastBorderZoom = zoom;
    this.borderGfx.clear();

    const invScale = 1 / Math.sqrt(Math.max(0.35, zoom));

    // 1. Internal Provincial Borders (subtle thin lines, fade in progressively from Mid to Close zoom)
    const provAlpha = Phaser.Math.Clamp((zoom - 0.62) / 0.55, 0, 1) * 0.26;
    if (provAlpha > 0.03) {
      this.borderGfx.lineStyle(Math.max(0.38, 0.62 * invScale), 0x090e18, provAlpha);
      this.borderGfx.beginPath();
      for (const edge of this.classifiedEdges) {
        if (edge.provIds.length < 2) continue;
        const pA = this.provById.get(edge.provIds[0]);
        const pB = this.provById.get(edge.provIds[1]);
        if (!pA || !pB) continue;
        if (this.getProvinceOwner(pA) === this.getProvinceOwner(pB)) {
          this.borderGfx.moveTo(edge.x1, edge.y1);
          this.borderGfx.lineTo(edge.x2, edge.y2);
        }
      }
      this.borderGfx.strokePath();
    }

    // 2. Crisp Coastlines
    this.borderGfx.lineStyle(Math.max(0.7, 1.35 * invScale), 0x070b13, 0.88);
    this.borderGfx.beginPath();
    for (const edge of this.classifiedEdges) {
      if (edge.provIds.length === 1) {
        this.borderGfx.moveTo(edge.x1, edge.y1);
        this.borderGfx.lineTo(edge.x2, edge.y2);
      }
    }
    this.borderGfx.strokePath();

    // 3. International Borders (prominent outer shadow + crisp bold inner border line)
    const intlEdges: ClassifiedEdge[] = [];
    const warEdges: ClassifiedEdge[] = [];
    for (const edge of this.classifiedEdges) {
      if (edge.provIds.length < 2) continue;
      const pA = this.provById.get(edge.provIds[0]);
      const pB = this.provById.get(edge.provIds[1]);
      if (!pA || !pB) continue;
      const ownerA = this.getProvinceOwner(pA);
      const ownerB = this.getProvinceOwner(pB);
      if (ownerA !== ownerB) {
        intlEdges.push(edge);
        if (this.gameState && getRelation(this.gameState.relations, ownerA, ownerB).atWar) {
          warEdges.push(edge);
        }
      }
    }

    if (intlEdges.length > 0) {
      this.borderGfx.lineStyle(Math.max(1.6, 3.8 * invScale), 0x070a12, 0.36);
      this.borderGfx.beginPath();
      for (const edge of intlEdges) {
        this.borderGfx.moveTo(edge.x1, edge.y1);
        this.borderGfx.lineTo(edge.x2, edge.y2);
      }
      this.borderGfx.strokePath();

      this.borderGfx.lineStyle(Math.max(1.05, 2.0 * invScale), 0x090d16, 0.96);
      this.borderGfx.beginPath();
      for (const edge of intlEdges) {
        this.borderGfx.moveTo(edge.x1, edge.y1);
        this.borderGfx.lineTo(edge.x2, edge.y2);
      }
      this.borderGfx.strokePath();
    }

    // 4. Active War Frontline Connected Glow + Crisp Dashed Anchors (colored by player frontline strategic order)
    if (warEdges.length > 0) {
      this.borderGfx.lineStyle(Math.max(2.6, 5.2 * invScale), 0x05080f, 0.58);
      this.borderGfx.beginPath();
      for (const edge of warEdges) {
        this.borderGfx.moveTo(edge.x1, edge.y1);
        this.borderGfx.lineTo(edge.x2, edge.y2);
      }
      this.borderGfx.strokePath();

      for (const edge of warEdges) {
        let lineColor = 0xdc2626;
        if (this.gameState && this.playerCountryId && edge.provIds.length >= 2) {
          const pA = this.provById.get(edge.provIds[0]);
          const pB = this.provById.get(edge.provIds[1]);
          if (pA && pB) {
            const ownerA = this.getProvinceOwner(pA);
            const ownerB = this.getProvinceOwner(pB);
            const enemyId =
              ownerA === this.playerCountryId
                ? ownerB
                : ownerB === this.playerCountryId
                ? ownerA
                : null;
            if (enemyId) {
              const fl = this.gameState.frontlines?.[`${this.playerCountryId}__${enemyId}`];
              if (fl?.order === 'attack') lineColor = 0xef4444;
              else if (fl?.order === 'defend') lineColor = 0x38bdf8;
              else if (fl?.order === 'entrench') lineColor = 0xf59e0b;
              else if (fl?.order === 'retreat') lineColor = 0x94a3b8;
            }
          }
        }
        this.borderGfx.lineStyle(Math.max(1.4, 2.6 * invScale), lineColor, 0.94);
        const dx = edge.x2 - edge.x1;
        const dy = edge.y2 - edge.y1;
        const len = Math.hypot(dx, dy);
        if (len < 3) {
          this.borderGfx.lineBetween(edge.x1, edge.y1, edge.x2, edge.y2);
          continue;
        }
        const dash = 6 * invScale;
        const gap = 3 * invScale;
        const ux = dx / len;
        const uy = dy / len;
        let d = 0;
        while (d < len) {
          const dEnd = Math.min(len, d + dash);
          this.borderGfx.lineBetween(
            edge.x1 + ux * d,
            edge.y1 + uy * d,
            edge.x1 + ux * dEnd,
            edge.y1 + uy * dEnd
          );
          d += dash + gap;
        }
      }
    }
  }

  // HOI4-Style Curved Country Typography rendered into crisp 2x Textures per territory cluster
  private rebuildCurvedCountryLabels() {
    for (const item of this.curvedCountryLabels) {
      item.image.destroy();
      if (this.textures.exists(item.texKey)) this.textures.remove(item.texKey);
    }
    this.curvedCountryLabels = [];

    const visited = new Set<string>();
    interface CountryCluster {
      countryId: string;
      provinces: MapProvinceStatic[];
      sumX: number;
      sumY: number;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      area: number;
    }
    const clustersByCountry: Record<string, CountryCluster[]> = {};

    for (const p of this.mapData.provinces) {
      if (visited.has(p.id)) continue;
      const ownerId = this.getProvinceOwner(p);
      const queue: MapProvinceStatic[] = [p];
      visited.add(p.id);
      const compProvs: MapProvinceStatic[] = [];
      let sumX = 0, sumY = 0;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

      while (queue.length > 0) {
        const cur = queue.shift()!;
        compProvs.push(cur);
        sumX += cur.x;
        sumY += cur.y;
        const bb = this.provBBoxes.get(cur.id);
        if (bb) {
          minX = Math.min(minX, bb.minX);
          maxX = Math.max(maxX, bb.maxX);
          minY = Math.min(minY, bb.minY);
          maxY = Math.max(maxY, bb.maxY);
        }
        for (const nbId of cur.neighbors) {
          if (visited.has(nbId)) continue;
          const nb = this.provById.get(nbId);
          if (nb && this.getProvinceOwner(nb) === ownerId) {
            visited.add(nbId);
            queue.push(nb);
          }
        }
      }

      const spanW = Math.max(12, maxX - minX);
      const spanH = Math.max(12, maxY - minY);
      const cluster: CountryCluster = {
        countryId: ownerId,
        provinces: compProvs,
        sumX,
        sumY,
        minX,
        maxX,
        minY,
        maxY,
        area: spanW * spanH,
      };
      if (!clustersByCountry[ownerId]) clustersByCountry[ownerId] = [];
      clustersByCountry[ownerId].push(cluster);
    }

    const targetClusters: CountryCluster[] = [];
    for (const list of Object.values(clustersByCountry)) {
      list.sort((a, b) => b.provinces.length - a.provinces.length || b.area - a.area);
      list.forEach((c, idx) => {
        if (idx === 0 || (c.provinces.length >= 4 && c.area >= 9000)) {
          targetClusters.push(c);
        }
      });
    }
    targetClusters.sort((a, b) => b.area - a.area);

    const placedBoxes: BBox[] = [];
    let labelSeq = 0;

    for (const c of targetClusters) {
      if (!COUNTRIES[c.countryId] && !this.gameState?.countries[c.countryId]) continue;
      const countryDisp = getCountryDisplay(this.gameState, c.countryId, this.lobbyScenarioId);
      const spanW = Math.max(20, c.maxX - c.minX);
      const spanH = Math.max(18, c.maxY - c.minY);
      if (spanW < 34 && c.provinces.length === 1) continue;

      let cx = c.sumX / c.provinces.length;
      let cy = c.sumY / c.provinces.length;
      const insideAny = c.provinces.some((pr) =>
        pr.polygons.some((poly) => pointInPolygon(cx, cy, poly))
      );
      if (!insideAny) {
        let bestProv = c.provinces[0];
        let bestDist = Infinity;
        for (const pr of c.provinces) {
          const d = Math.hypot(pr.x - cx, pr.y - cy);
          if (d < bestDist) {
            bestDist = d;
            bestProv = pr;
          }
        }
        cx = bestProv.x;
        cy = bestProv.y;
      }

      // Compute graceful principal-axis direction + gentle HOI4 Bezier curvature
      let angleRad = 0;
      if (c.provinces.length >= 2) {
        let sxx = 0, syy = 0, sxy = 0;
        for (const pr of c.provinces) {
          const dx = pr.x - cx;
          const dy = pr.y - cy;
          sxx += dx * dx;
          syy += dy * dy;
          sxy += dx * dy;
        }
        const rawAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        if (Math.abs(rawAngle) <= 0.52) {
          angleRad = rawAngle * 0.62;
        }
      }

      const displayName = countryDisp.name.toUpperCase();
      let fontSize = Math.min(
        13.5,
        Math.max(
          7.5,
          Math.floor(Math.min((spanW * 0.48) / Math.max(4, displayName.length * 0.72), spanH * 0.24))
        )
      );

      const dpr = 2;
      const measureCanvas = document.createElement('canvas');
      const mctx = measureCanvas.getContext('2d')!;
      const letterSpace = fontSize >= 11.5 ? 3.2 : fontSize >= 9 ? 2.1 : 1.2;

      const measureSpacedWidth = (fs: number, lsp: number) => {
        mctx.font = `600 ${fs}px Georgia, "Times New Roman", serif`;
        let total = 0;
        for (let i = 0; i < displayName.length; i++) {
          total += mctx.measureText(displayName[i]).width + (i < displayName.length - 1 ? lsp : 0);
        }
        return total;
      };

      let textW = measureSpacedWidth(fontSize, letterSpace);
      while (textW > spanW * 0.66 && fontSize > 7.5) {
        fontSize -= 0.7;
        textW = measureSpacedWidth(fontSize, letterSpace);
      }
      if (textW > spanW * 1.1 && spanW < 64) continue;

      const curveArc = Math.min(13, Math.max(2.5, textW * 0.07)) * (angleRad >= 0 ? -1 : 1);
      const texW = Math.ceil(textW + fontSize * 2.2);
      const texH = Math.ceil(fontSize * 2.2 + Math.abs(curveArc) * 1.5);

      // Avoid colliding with already placed larger country labels
      const boxHalfW = (texW * 0.44) * Math.cos(angleRad) + (texH * 0.34) * Math.abs(Math.sin(angleRad));
      const boxHalfH = (texH * 0.40) * Math.cos(angleRad) + (texW * 0.24) * Math.abs(Math.sin(angleRad));
      const tryYOffsets = [0, -10, 10, -20, 20];
      let chosenY = cy;
      let canPlace = false;
      for (const dy of tryYOffsets) {
        const py = cy + dy;
        const candidate: BBox = {
          x1: cx - boxHalfW,
          y1: py - boxHalfH,
          x2: cx + boxHalfW,
          y2: py + boxHalfH,
        };
        if (!placedBoxes.some((b) => boxesOverlap(candidate, b))) {
          placedBoxes.push(candidate);
          chosenY = py;
          canPlace = true;
          break;
        }
      }
      if (!canPlace) continue;

      const texKey = `clabel_${labelSeq++}_${c.countryId}`;
      const tex = this.textures.createCanvas(texKey, texW * dpr, texH * dpr)!;
      const ctx = tex.getContext();
      ctx.scale(dpr, dpr);
      ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      // Quadratic Bezier spine across label texture center
      const p0x = texW * 0.5 - textW * 0.5;
      const p0y = texH * 0.5;
      const p1x = texW * 0.5;
      const p1y = texH * 0.5 + curveArc;
      const p2x = texW * 0.5 + textW * 0.5;
      const p2y = texH * 0.5;

      let cursor = 0;
      for (let i = 0; i < displayName.length; i++) {
        const ch = displayName[i];
        const cw = ctx.measureText(ch).width;
        const centerDist = cursor + cw * 0.5;
        const t = textW > 0 ? Phaser.Math.Clamp(centerDist / textW, 0, 1) : 0.5;
        const mt = 1 - t;

        const bx = mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x;
        const by = mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y;
        const dxdt = 2 * mt * (p1x - p0x) + 2 * t * (p2x - p1x);
        const dydt = 2 * mt * (p1y - p0y) + 2 * t * (p2y - p1y);
        const tangent = Math.atan2(dydt, dxdt);

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(tangent);
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 1.8;
        ctx.shadowOffsetY = 0.8;
        ctx.lineWidth = Math.max(1.0, fontSize * 0.11);
        ctx.strokeStyle = 'rgba(6, 10, 18, 0.48)';
        ctx.strokeText(ch, 0, 0);
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = 'rgba(232, 239, 248, 0.54)';
        ctx.fillText(ch, 0, 0);
        ctx.restore();

        cursor += cw + letterSpace;
      }

      tex.refresh();
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);

      const img = this.add
        .image(cx, chosenY, texKey)
        .setOrigin(0.5)
        .setScale(1 / dpr)
        .setRotation(angleRad)
        .setAlpha(0.46);
      this.countryLabelLayer.add(img);

      this.curvedCountryLabels.push({
        countryId: c.countryId,
        image: img,
        texKey,
        cx,
        cy: chosenY,
        worldW: boxHalfW * 2,
        worldH: boxHalfH * 2,
        area: c.area,
        alpha: 0.46,
        targetAlpha: 0.46,
      });
    }
  }

  private redrawOverlays() {
    this.overlayGfx.clear();

    const drawHighlight = (
      provId: string,
      color: number,
      width: number,
      fillAlpha = 0,
      strokeAlpha = 0.92
    ) => {
      const p = this.provById.get(provId);
      if (!p) return;
      if (fillAlpha > 0) this.overlayGfx.fillStyle(color, fillAlpha);
      this.overlayGfx.lineStyle(width, color, strokeAlpha);
      for (const poly of p.polygons) {
        if (poly.length < 3) continue;
        this.overlayGfx.beginPath();
        this.overlayGfx.moveTo(poly[0][0], poly[0][1]);
        for (let i = 1; i < poly.length; i++) this.overlayGfx.lineTo(poly[i][0], poly[i][1]);
        this.overlayGfx.closePath();
        if (fillAlpha > 0) this.overlayGfx.fillPath();
        this.overlayGfx.strokePath();
      }
    };

    const armedArmyId = this.targetingArmyId || this.selectedArmyId;
    if (armedArmyId && this.gameState && this.playerCountryId) {
      const army = this.gameState.armies[armedArmyId];
      if (army && army.countryId === this.playerCountryId) {
        for (const p of this.mapData.provinces) {
          if (p.id === army.provinceId) continue;
          const owner = this.gameState.provinces[p.id]?.controllerId;
          if (!owner) continue;
          const rel = getRelation(this.gameState.relations, army.countryId, owner);
          if (owner !== army.countryId && rel.atWar) {
            drawHighlight(p.id, 0xdc2626, 1.5, 0.16, 0.78);
          } else if (
            (this.targetingArmyId || this.highlightOwnTargets) &&
            canEnterProvince(this.gameState, army.countryId, p.id)
          ) {
            drawHighlight(p.id, 0x38bdf8, 1.2, 0.1, 0.65);
          }
        }
      }
    }

    if (this.gameState && this.playerCountryId) {
      const myCountry = this.gameState.countries[this.playerCountryId];
      const recruitId =
        myCountry?.recruitProvinceId &&
        this.gameState.provinces[myCountry.recruitProvinceId]?.controllerId === this.playerCountryId
          ? myCountry.recruitProvinceId
          : null;
      if (recruitId) {
        const rp = this.provById.get(recruitId);
        if (rp) {
          this.overlayGfx.lineStyle(1.6, 0x34d399, 0.85);
          this.overlayGfx.strokeCircle(rp.x, rp.y, 9);
        }
      }
    }

    // Highlight key Strategic VP >= 4 capitals & naval straits subtly on map
    if (this.gameState) {
      for (const mp of this.mapData.provinces) {
        const vp = this.gameState.provinces[mp.id]?.victoryPoints ?? getProvinceStrategicValue(this.gameState, this.mapData, mp.id);
        if (vp >= 4) {
          this.overlayGfx.lineStyle(1.2, 0xd4af4f, 0.7);
          this.overlayGfx.strokeCircle(mp.x, mp.y, 6);
        }
      }
    }

    if (this.hoveredProvinceId && this.hoveredProvinceId !== this.selectedProvinceId) {
      drawHighlight(this.hoveredProvinceId, 0xf8fafc, 1.4, 0.08, 0.52);
    }

    if (this.selectedProvinceId) {
      const selProv = this.provById.get(this.selectedProvinceId);
      const breathe = 0.78 + 0.22 * Math.sin(this.pulseTime * 1.4);
      const fade = this.selectionFade || 1;
      if (selProv) {
        const selOwner = this.getProvinceOwner(selProv);
        for (const p of this.mapData.provinces) {
          if (p.id !== this.selectedProvinceId && this.getProvinceOwner(p) === selOwner) {
            drawHighlight(p.id, 0xe8c468, 0.6, 0.045 * fade, 0.22 * fade);
          }
        }
      }
      drawHighlight(
        this.selectedProvinceId,
        0xe8c468,
        2.1,
        0.15 * fade * breathe,
        0.92 * fade * breathe
      );
    }
  }

  private redrawArrowsAndFrontlines() {
    this.arrowGfx.clear();
    if (!this.gameState) return;

    for (const army of Object.values(this.gameState.armies)) {
      if (army.path.length === 0) continue;
      if (!canPlayerSeeArmy(this.gameState, this.mapData, this.playerCountryId, army)) continue;
      const start = this.provById.get(army.provinceId);
      if (!start) continue;

      const vis = this.armyVisualPos.get(army.id) || { x: start.x, y: start.y };
      const isMine = army.countryId === this.playerCountryId;
      const lastTarget = this.provById.get(army.path[army.path.length - 1]);
      const targetOwner = lastTarget ? this.gameState.provinces[lastTarget.id]?.controllerId : null;
      const isAttack =
        targetOwner &&
        targetOwner !== army.countryId &&
        getRelation(this.gameState.relations, army.countryId, targetOwner).atWar;

      const color = isAttack ? 0xdc2626 : isMine ? 0x60a5fa : 0xcbd5e1;
      this.arrowGfx.lineStyle(isMine ? 2.6 : 1.8, color, isMine ? 0.86 : 0.55);

      let prevX = vis.x;
      let prevY = vis.y + 7;
      const marchSpeed = this.animPreset.armies.marchDashSpeedPxPerSec;
      const dashOffset = marchSpeed > 0 ? (this.pulseTime * (marchSpeed / 3)) % 14 : 0;
      for (const nextId of army.path) {
        const nextP = this.provById.get(nextId);
        if (!nextP) continue;
        const dx = nextP.x - prevX;
        const dy = nextP.y - prevY;
        const segLen = Math.hypot(dx, dy);
        if (segLen > 1) {
          const ux = dx / segLen;
          const uy = dy / segLen;
          this.arrowGfx.lineStyle(isMine ? 2.5 : 1.8, color, isMine ? 0.86 : 0.55);
          let d = dashOffset;
          const dashLen = 8.5;
          const gapLen = 5.5;
          if (dashOffset > gapLen) {
            this.arrowGfx.lineBetween(prevX, prevY, prevX + ux * Math.min(segLen, dashOffset - gapLen), prevY + uy * Math.min(segLen, dashOffset - gapLen));
          }
          while (d < segLen) {
            const dEnd = Math.min(segLen, d + dashLen);
            this.arrowGfx.lineBetween(prevX + ux * d, prevY + uy * d, prevX + ux * dEnd, prevY + uy * dEnd);
            d += dashLen + gapLen;
          }
        }

        prevX = nextP.x;
        prevY = nextP.y;
      }

      if (army.path.length > 0) {
        const dest = this.provById.get(army.path[army.path.length - 1]);
        const prev =
          army.path.length > 1
            ? this.provById.get(army.path[army.path.length - 2])
            : { x: vis.x, y: vis.y + 7 };
        if (dest && prev) {
          const angle = Math.atan2(dest.y - prev.y, dest.x - prev.x);
          const headLen = 10;
          this.arrowGfx.fillStyle(color, 0.92);
          this.arrowGfx.fillTriangle(
            dest.x,
            dest.y,
            dest.x - headLen * Math.cos(angle - Math.PI / 6),
            dest.y - headLen * Math.sin(angle - Math.PI / 6),
            dest.x - headLen * Math.cos(angle + Math.PI / 6),
            dest.y - headLen * Math.sin(angle + Math.PI / 6)
          );
        }
      }
    }

    // Supply Arteries & Sea Raid Contested Rings when in Supply Map Mode or active sea warfare
    if (this.mapMode === 'supply') {
      const targetCid = this.playerCountryId;
      for (const mp of this.mapData.provinces) {
        const ps = this.gameState.provinces[mp.id];
        if (!ps || !ps.inSupply) continue;
        if (targetCid && ps.controllerId !== targetCid && !getRelation(this.gameState.relations, targetCid, ps.controllerId).allied) {
          continue;
        }
        if ((ps.supplyDistance ?? 99) === 0) {
          this.arrowGfx.fillStyle(0xfbbf24, 0.9);
          this.arrowGfx.fillCircle(mp.x, mp.y, 4.5);
          continue;
        }
        let bestNb: MapProvinceStatic | null = null;
        let bestDist = ps.supplyDistance ?? 99;
        for (const nbId of mp.neighbors) {
          const nbPs = this.gameState.provinces[nbId];
          if (!nbPs || !nbPs.inSupply || nbPs.controllerId !== ps.controllerId) continue;
          const d = nbPs.supplyDistance ?? 99;
          if (d < bestDist) {
            bestDist = d;
            bestNb = this.provById.get(nbId) || null;
          }
        }
        if (bestNb) {
          const hasRail = ps.buildings.railway > 0 || (this.gameState.provinces[bestNb.id]?.buildings.railway ?? 0) > 0;
          this.arrowGfx.lineStyle(hasRail ? 2.4 : 1.4, hasRail ? 0x38bdf8 : 0x34d399, hasRail ? 0.72 : 0.45);
          this.arrowGfx.lineBetween(mp.x, mp.y, bestNb.x, bestNb.y);
        }
      }
    }

    // Sea Zone Blockade / Submarine Raid Contested Halos
    for (const sz of this.mapData.seaZones) {
      const seaSt = this.gameState.seaStates?.[sz.id];
      if (!seaSt) continue;
      if (seaSt.raidingCountries.length > 0 || seaSt.blockadedPorts.length > 0 || seaSt.contested) {
        const col = seaSt.raidingCountries.length > 0 ? 0xf43f5e : seaSt.blockadedPorts.length > 0 ? 0xf59e0b : 0x60a5fa;
        this.arrowGfx.lineStyle(1.6, col, 0.65);
        this.arrowGfx.strokeCircle(sz.x, sz.y, 20);
      }
    }

    for (const battle of Object.values(this.gameState.battles)) {
      if (!canPlayerSeeBattle(this.gameState, this.mapData, this.playerCountryId, battle)) continue;
      const from = this.provById.get(battle.fromProvinceId);
      const to = this.provById.get(battle.provinceId);
      if (from && to) {
        this.arrowGfx.lineStyle(3.0, 0xd97706, 0.62);
        this.arrowGfx.lineBetween(from.x, from.y, to.x, to.y);
      }
    }
  }

  private acquireArmyBadge(): PooledArmyBadge {
    const reused = this.armyPool.pop();
    if (reused) {
      reused.isHovered = false;
      reused.container.setVisible(true);
      return reused;
    }

    const counterW = 50;
    const counterH = 20;
    const container = this.add.container(0, 0);
    const selRing = this.add.graphics();
    selRing.lineStyle(1.35, 0xe8c468, 0.96);
    selRing.fillStyle(0xd4a843, 0.16);
    selRing.fillRoundedRect(-counterW / 2 - 2.8, -counterH / 2 - 2.8, counterW + 5.6, counterH + 5.6, 3.5);
    selRing.strokeRoundedRect(-counterW / 2 - 2.8, -counterH / 2 - 2.8, counterW + 5.6, counterH + 5.6, 3.5);

    const shadow = this.add.graphics();
    shadow.fillStyle(0x000000, 0.44);
    shadow.fillRoundedRect(-counterW / 2 + 1, -counterH / 2 + 1.5, counterW, counterH, 2.5);

    const bg = this.add.graphics();
    const flagShadow = this.add.graphics();
    flagShadow.fillStyle(0x000000, 0.55);
    flagShadow.fillRoundedRect(-21.5, -5.5, 14, 9.5, 1.2);
    const flagImg = this.add.image(-15, -1.5, 'flag_missing').setOrigin(0.5).setDisplaySize(14, 9.5);
    const flagFrame = this.add.graphics();
    flagFrame.lineStyle(0.7, 0xffffff, 0.4);
    flagFrame.strokeRect(-22, -6.25, 14, 9.5);

    const emblem = this.add.image(-2, -1.5, 'emblem_infantry').setOrigin(0.5).setScale(0.24);
    const label = this.add
      .text(14, -1.5, '0K', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#f1f5f9',
        resolution: 2,
      })
      .setOrigin(0.5);

    const barW = counterW - 6;
    const moraleBar = this.add.rectangle(-counterW / 2 + 3, 6.4, barW, 1.4, 0x34d399, 0.92).setOrigin(0, 0.5);
    const supplyBar = this.add.rectangle(-counterW / 2 + 3, 8.2, barW, 1.2, 0x60a5fa, 0.85).setOrigin(0, 0.5);
    const cmdStar = this.add.image(counterW / 2 - 1, -counterH / 2 + 1, 'icon_cmd_star').setOrigin(0.5).setScale(0.31);

    const hitZone = this.add.rectangle(0, 0, counterW, counterH, 0x000000, 0);
    hitZone.setInteractive({ useHandCursor: true });

    container.add([
      selRing,
      shadow,
      bg,
      flagShadow,
      flagImg,
      flagFrame,
      emblem,
      label,
      moraleBar,
      supplyBar,
      cmdStar,
      hitZone,
    ]);
    this.armyLayer.add(container);

    const badge: PooledArmyBadge = {
      armyId: null,
      container,
      selRing,
      shadow,
      bg,
      flagShadow,
      flagImg,
      flagFrame,
      flagKey: 'flag_missing',
      countryId: '',
      emblem,
      label,
      moraleBar,
      supplyBar,
      cmdStar,
      hitZone,
      alpha: 0.86,
      targetAlpha: 0.86,
      isHovered: false,
      lastStyleKey: '',
    };

    hitZone.on('pointerover', () => {
      badge.isHovered = true;
      badge.container.setDepth(50);
    });
    hitZone.on('pointerout', () => {
      badge.isHovered = false;
      badge.container.setDepth(0);
    });
    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      this.lastMarkerDownTime = performance.now();
      this.isDragging = false;
      if (badge.armyId) {
        this.callbacks.onSelectArmy(badge.armyId);
      }
    });

    return badge;
  }

  private releaseArmyBadge(badge: PooledArmyBadge) {
    badge.armyId = null;
    badge.countryId = '';
    badge.isHovered = false;
    badge.container.setVisible(false);
    this.armyPool.push(badge);
  }

  private acquireClusterBadge(): PooledClusterBadge {
    const reused = this.clusterPool.pop();
    if (reused) {
      reused.isHovered = false;
      reused.container.setVisible(true);
      return reused;
    }

    const w = 84;
    const h = 21;
    const container = this.add.container(0, 0);
    const shadow = this.add.graphics();
    shadow.fillStyle(0x000000, 0.45);
    shadow.fillRoundedRect(-w / 2 + 1, -h / 2 + 1.5, w, h, 3);

    const bg = this.add.graphics();
    const flagShadow = this.add.graphics();
    flagShadow.fillStyle(0x000000, 0.55);
    flagShadow.fillRoundedRect(-w / 2 + 4.5, -4, 14, 9.5, 1.2);
    const flagImg = this.add.image(-w / 2 + 11, 0, 'flag_missing').setOrigin(0.5).setDisplaySize(14, 9.5);
    const flagFrame = this.add.graphics();
    flagFrame.lineStyle(0.7, 0xffffff, 0.4);
    flagFrame.strokeRect(-w / 2 + 4, -4.75, 14, 9.5);

    const emblem = this.add.image(-w / 2 + 24.5, 0, 'emblem_cluster').setOrigin(0.5).setScale(0.26);
    const label = this.add
      .text(13, 0, '2 · 40K', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#f8fafc',
        resolution: 2,
      })
      .setOrigin(0.5);

    const hitZone = this.add.rectangle(0, 0, w, h, 0x000000, 0);
    hitZone.setInteractive({ useHandCursor: true });

    container.add([shadow, bg, flagShadow, flagImg, flagFrame, emblem, label, hitZone]);
    this.clusterLayer.add(container);

    const clBadge: PooledClusterBadge = {
      clusterKey: null,
      container,
      shadow,
      bg,
      flagShadow,
      flagImg,
      flagFrame,
      flagKey: 'flag_missing',
      countryId: '',
      emblem,
      label,
      hitZone,
      focusProvinceId: null,
      targetX: 0,
      targetY: 0,
      alpha: 0,
      targetAlpha: 0,
      isHovered: false,
      lastStyleKey: '',
    };

    hitZone.on('pointerover', () => {
      clBadge.isHovered = true;
      clBadge.container.setDepth(50);
    });
    hitZone.on('pointerout', () => {
      clBadge.isHovered = false;
      clBadge.container.setDepth(0);
    });
    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      this.lastMarkerDownTime = performance.now();
      this.isDragging = false;
      if (clBadge.focusProvinceId) {
        const minZ = this.mapData.mapId === 'world' ? 0.34 : 0.45;
        this.focusProvince(clBadge.focusProvinceId);
        this.targetZoom = Phaser.Math.Clamp(Math.max(1.52, this.cameras.main.zoom * 1.65), minZ, 3.2);
        this.zoomFocusScreen = { x: this.cameras.main.width * 0.5, y: this.cameras.main.height * 0.5 };
      }
    });

    return clBadge;
  }

  private releaseClusterBadge(badge: PooledClusterBadge) {
    badge.clusterKey = null;
    badge.countryId = '';
    badge.container.setVisible(false);
    this.clusterPool.push(badge);
  }

  private syncArmyAndBattleObjects() {
    this.battleLayer.removeAll(true);
    this.fleetLayer.removeAll(true);
    this.battleFlagSlots = [];

    if (!this.gameState) {
      for (const b of this.activeArmyBadges.values()) this.releaseArmyBadge(b);
      this.activeArmyBadges.clear();
      for (const cl of this.activeClusterBadges.values()) this.releaseClusterBadge(cl);
      this.activeClusterBadges.clear();
      this.armyVisualPos.clear();
      return;
    }

    const visibleArmies: Army[] = [];
    for (const army of Object.values(this.gameState.armies)) {
      if (getArmyTotal(army.units) <= 0) continue;
      if (!canPlayerSeeArmy(this.gameState, this.mapData, this.playerCountryId, army)) continue;
      visibleArmies.push(army);
    }

    const activeIds = new Set(visibleArmies.map((a) => a.id));
    for (const [id, badge] of this.activeArmyBadges.entries()) {
      if (!activeIds.has(id)) {
        this.releaseArmyBadge(badge);
        this.activeArmyBadges.delete(id);
        this.armyVisualPos.delete(id);
      }
    }

    // Frontline-aware & Spatial Clustering (for Far/Mid strategic overview)
    const clusterGridSize = this.mapData.mapId === 'world' ? 120 : 140;
    const clusterBuckets: Record<
      string,
      { countryId: string; isFrontline: boolean; armies: Army[]; sumX: number; sumY: number; totalK: number; repProv: string }
    > = {};

    for (const army of visibleArmies) {
      if (army.inBattleId) continue;
      const mp = this.provById.get(army.provinceId);
      if (!mp) continue;

      let bKey = '';
      let isFrontline = false;
      if (army.frontlineId) {
        const flKey = `fl_${army.countryId}_${army.frontlineId}`;
        const existing = clusterBuckets[flKey];
        if (!existing) {
          bKey = flKey;
          isFrontline = true;
        } else {
          const avgX = existing.sumX / existing.armies.length;
          const avgY = existing.sumY / existing.armies.length;
          if (Math.hypot(mp.x - avgX, mp.y - avgY) <= 260) {
            bKey = flKey;
            isFrontline = true;
          }
        }
      }

      if (!bKey) {
        const gx = Math.floor(mp.x / clusterGridSize);
        const gy = Math.floor(mp.y / clusterGridSize);
        bKey = `${army.countryId}_${gx}_${gy}`;
      }

      if (!clusterBuckets[bKey]) {
        clusterBuckets[bKey] = {
          countryId: army.countryId,
          isFrontline,
          armies: [],
          sumX: 0,
          sumY: 0,
          totalK: 0,
          repProv: mp.id,
        };
      }
      const b = clusterBuckets[bKey];
      b.armies.push(army);
      b.sumX += mp.x;
      b.sumY += mp.y;
      b.totalK += getArmyTotal(army.units);
    }

    const clusteredArmyIds = new Set<string>();
    const activeClusterKeys = new Set<string>();
    for (const [bKey, bucket] of Object.entries(clusterBuckets)) {
      if (bucket.armies.length < 2) continue;
      activeClusterKeys.add(bKey);
      for (const a of bucket.armies) clusteredArmyIds.add(a.id);

      let clBadge = this.activeClusterBadges.get(bKey);
      if (!clBadge) {
        clBadge = this.acquireClusterBadge();
        clBadge.clusterKey = bKey;
        this.activeClusterBadges.set(bKey, clBadge);
      }

      const cx = bucket.sumX / bucket.armies.length - 4;
      const cy = bucket.sumY / bucket.armies.length - 24;
      clBadge.targetX = cx;
      clBadge.targetY = cy;
      clBadge.container.setPosition(cx, cy);
      clBadge.focusProvinceId = bucket.repProv;
      clBadge.countryId = bucket.countryId;

      const flagTex = this.getFlagTextureKey(bucket.countryId);
      if (clBadge.flagKey !== flagTex && this.textures.exists(flagTex)) {
        clBadge.flagKey = flagTex;
        clBadge.flagImg.setTexture(flagTex).setDisplaySize(14, 9.5);
      }

      const isMine = bucket.countryId === this.playerCountryId;
      const rel =
        this.playerCountryId && !isMine
          ? getRelation(this.gameState.relations, this.playerCountryId, bucket.countryId)
          : null;
      const isAlly = Boolean(rel?.allied || rel?.defensivePact);
      const isEnemy = Boolean(rel?.atWar);
      const countryColor = getCountryDisplay(this.gameState, bucket.countryId).color;
      const colorNum = parseInt(countryColor.replace('#', ''), 16) || 0x64748b;
      const borderCol = isMine ? 0xe8c468 : isAlly ? 0x38bdf8 : isEnemy ? 0xef4444 : 0x64748b;
      const fillCol = isMine ? 0x0c1d33 : isAlly ? 0x0a2234 : isEnemy ? 0x2e0d14 : 0x0c1320;
      const styleKey = `${colorNum}_${borderCol}_${fillCol}`;
      if (clBadge.lastStyleKey !== styleKey) {
        clBadge.lastStyleKey = styleKey;
        clBadge.bg.clear();
        clBadge.bg.fillStyle(fillCol, 0.95);
        clBadge.bg.lineStyle(isMine ? 1.35 : 1.0, borderCol, 0.96);
        clBadge.bg.fillRoundedRect(-42, -10.5, 84, 21, 3);
        clBadge.bg.strokeRoundedRect(-42, -10.5, 84, 21, 3);
      }
      clBadge.label.setText(
        bucket.isFrontline
          ? `C·${bucket.armies.length} (${bucket.totalK}K)`
          : `${bucket.armies.length} Ordu · ${bucket.totalK}K`
      );
    }

    for (const [cKey, clBadge] of this.activeClusterBadges.entries()) {
      if (!activeClusterKeys.has(cKey)) {
        this.releaseClusterBadge(clBadge);
        this.activeClusterBadges.delete(cKey);
      }
    }

    // Individual Pooled Army Badges
    const byProvince: Record<string, Army[]> = {};
    for (const army of visibleArmies) {
      if (!byProvince[army.provinceId]) byProvince[army.provinceId] = [];
      byProvince[army.provinceId].push(army);
    }

    const gs = this.gameState;
    const badgeScale = this.getBadgeScreenScale();
    for (const [provId, list] of Object.entries(byProvince)) {
      const mp = this.provById.get(provId);
      if (!mp) continue;

      list.forEach((army, idx) => {
        const total = getArmyTotal(army.units);
        const col = list.length >= 4 ? idx % 2 : 0;
        const row = list.length >= 4 ? Math.floor(idx / 2) : idx;
        const colShift = list.length >= 4 ? (col === 0 ? -24 : 20) * badgeScale : -4 * badgeScale;
        const basePos = this.armyVisualPos.get(army.id) || {
          x: mp.x + colShift,
          y: mp.y - (24 + row * 21) * badgeScale,
        };
        if (!this.armyVisualPos.has(army.id)) {
          this.armyVisualPos.set(army.id, basePos);
        }

        let badge = this.activeArmyBadges.get(army.id);
        if (!badge) {
          badge = this.acquireArmyBadge();
          badge.armyId = army.id;
          badge.container.setPosition(basePos.x, basePos.y);
          this.activeArmyBadges.set(army.id, badge);
        }

        badge.container.setData('clustered', clusteredArmyIds.has(army.id));
        badge.countryId = army.countryId;
        const flagTex = this.getFlagTextureKey(army.countryId);
        if (badge.flagKey !== flagTex && this.textures.exists(flagTex)) {
          badge.flagKey = flagTex;
          badge.flagImg.setTexture(flagTex).setDisplaySize(14, 9.5);
        }

        const isMine = army.countryId === this.playerCountryId;
        const rel =
          this.playerCountryId && !isMine
            ? getRelation(gs.relations, this.playerCountryId, army.countryId)
            : null;
        const isAlly = Boolean(rel?.allied || rel?.defensivePact);
        const isEnemy = Boolean(rel?.atWar);
        const isSelected = army.id === this.selectedArmyId || army.id === this.targetingArmyId;
        const countryColor = getCountryDisplay(this.gameState, army.countryId).color;
        const colorNum = parseInt(countryColor.replace('#', ''), 16) || 0x64748b;
        const borderCol = army.encircled
          ? 0xf43f5e
          : army.isRetreating
          ? 0xd97706
          : army.inBattleId || isEnemy
          ? 0xef4444
          : isMine
          ? 0xe8c468
          : isAlly
          ? 0x38bdf8
          : 0x64748b;
        const fillCol = army.encircled
          ? 0x3b0d16
          : isMine
          ? 0x0c1d33
          : isAlly
          ? 0x0a2234
          : isEnemy
          ? 0x2e0d14
          : 0x0c1320;

        badge.selRing.setVisible(isSelected);

        const styleKey = `${colorNum}_${borderCol}_${fillCol}_${isMine ? 1 : 0}`;
        if (badge.lastStyleKey !== styleKey) {
          badge.lastStyleKey = styleKey;
          badge.bg.clear();
          badge.bg.fillStyle(fillCol, 0.94);
          badge.bg.lineStyle(isMine || army.encircled ? 1.3 : 0.9, borderCol, 0.95);
          badge.bg.fillRoundedRect(-25, -10, 50, 20, 2.5);
          badge.bg.strokeRoundedRect(-25, -10, 50, 20, 2.5);
        }

        const isTankHeavy = army.units.tank >= Math.max(2, army.units.infantry * 0.35);
        const isArtHeavy =
          !isTankHeavy && army.units.artillery >= Math.max(2, army.units.infantry * 0.35);
        const isMotHeavy =
          !isTankHeavy &&
          !isArtHeavy &&
          army.units.motorized >= Math.max(2, army.units.infantry * 0.35);

        const emblemKey = isTankHeavy
          ? 'emblem_tank'
          : isArtHeavy
          ? 'emblem_artillery'
          : isMotHeavy
          ? 'emblem_motorized'
          : 'emblem_infantry';
        if (badge.emblem.texture.key !== emblemKey) {
          badge.emblem.setTexture(emblemKey);
        }

        badge.label.setText(
          army.isRetreating ? `↺${total}K` : army.encircled ? `⚠${total}K` : `${total}K`
        );
        badge.label.setColor(
          army.encircled
            ? '#fda4af'
            : army.isRetreating
            ? '#fcd34d'
            : army.inBattleId
            ? '#fda4af'
            : '#f1f5f9'
        );

        const barW = 44;
        const moraleFrac = Math.max(0.1, Math.min(1, army.morale / 100));
        const supplyFrac = Math.max(0.1, Math.min(1, army.supply / 100));
        badge.moraleBar.width = barW * moraleFrac;
        badge.moraleBar.setFillStyle(army.morale >= 50 ? 0x34d399 : 0xe11d48, 0.92);
        badge.supplyBar.width = barW * supplyFrac;
        badge.supplyBar.setFillStyle(army.encircled ? 0xef4444 : 0x60a5fa, 0.9);
        badge.cmdStar.setVisible(Boolean(army.commanderId));
      });
    }

    // Active province Siege Progress tags
    for (const ps of Object.values(this.gameState.provinces)) {
      if (!ps.occupationTargetId || !ps.occupationProgress || ps.occupationProgress <= 0) continue;
      if (
        this.gameState.battles &&
        Object.values(this.gameState.battles).some((b) => b.provinceId === ps.id)
      )
        continue;
      const mp = this.provById.get(ps.id);
      if (!mp) continue;
      const occHex = getCountryDisplay(this.gameState, ps.occupationTargetId).color || '#d4a843';
      const occCol = parseInt(occHex.replace('#', ''), 16) || 0xd4a843;
      const cont = this.add.container(mp.x, mp.y + 16).setScale(badgeScale);
      const box = this.add.graphics();
      box.fillStyle(0x0c1320, 0.94);
      box.lineStyle(1, occCol, 0.9);
      box.fillRoundedRect(-20, -6.5, 40, 13, 2.5);
      box.strokeRoundedRect(-20, -6.5, 40, 13, 2.5);
      const progTxt = this.add
        .text(0, 0, `%${Math.round(ps.occupationProgress)}`, {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '8.5px',
          fontStyle: 'bold',
          color: '#f5dfa0',
          resolution: 2,
        })
        .setOrigin(0.5);
      cont.add([box, progTxt]);
      this.battleLayer.add(cont);
    }

    // Two-sided Battle Clash Indicators with real SVG mini flags
    const seaMap = new Map(this.mapData.seaZones.map((s) => [s.id, s]));
    for (const battle of Object.values(this.gameState.battles) as Battle[]) {
      if (!canPlayerSeeBattle(this.gameState, this.mapData, this.playerCountryId, battle)) continue;
      const mp = this.provById.get(battle.provinceId);
      if (!mp) continue;

      const atkHex = getCountryDisplay(this.gameState, battle.attackerCountryId).color || '#b91c1c';
      const defHex = getCountryDisplay(this.gameState, battle.defenderCountryId).color || '#3b82f6';
      const atkColor = parseInt(atkHex.replace('#', ''), 16) || 0xb91c1c;
      const defColor = parseInt(defHex.replace('#', ''), 16) || 0x3b82f6;

      const cont = this.add.container(mp.x, mp.y - 34).setScale(badgeScale);
      const badgeW = 104;
      const badge = this.add.graphics();
      badge.fillStyle(0x0c1320, 0.96);
      badge.lineStyle(1.2, 0xd4a843, 0.92);
      badge.fillRoundedRect(-badgeW / 2, -10, badgeW, 20, 3);
      badge.strokeRoundedRect(-badgeW / 2, -10, badgeW, 20, 3);

      const atkFlagKey = this.getFlagTextureKey(battle.attackerCountryId);
      const defFlagKey = this.getFlagTextureKey(battle.defenderCountryId);
      const leftFlag = this.add.image(-badgeW / 2 + 10, -1, atkFlagKey).setOrigin(0.5).setDisplaySize(13, 9);
      const rightFlag = this.add.image(badgeW / 2 - 10, -1, defFlagKey).setOrigin(0.5).setDisplaySize(13, 9);
      this.battleFlagSlots.push(
        { countryId: battle.attackerCountryId, sprite: leftFlag },
        { countryId: battle.defenderCountryId, sprite: rightFlag }
      );

      const progW = badgeW - 8;
      const atkFrac = Math.max(0.08, Math.min(0.92, battle.progress / 100));
      const barBg = this.add.rectangle(-progW / 2, 7.2, progW, 2.2, defColor, 0.85).setOrigin(0, 0.5);
      const barAtk = this.add
        .rectangle(-progW / 2, 7.2, progW * atkFrac, 2.2, atkColor, 0.95)
        .setOrigin(0, 0.5);

      const txt = this.add
        .text(0, -1.5, `${battle.attacker.currentStrength}K ⚔ ${battle.defender.currentStrength}K`, {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '8.5px',
          fontStyle: 'bold',
          color: '#f1f5f9',
          resolution: 2,
        })
        .setOrigin(0.5);

      const hit = this.add.rectangle(0, 0, badgeW, 20, 0x000000, 0);
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        this.lastMarkerDownTime = performance.now();
        this.isDragging = false;
        this.callbacks.onSelectBattle(battle.id);
      });

      cont.add([badge, leftFlag, rightFlag, barBg, barAtk, txt, hit]);
      this.battleLayer.add(cont);
    }

    // Fleets at sea with mission tag
    for (const fleet of Object.values(this.gameState.fleets)) {
      if (!fleet.isAtSea || fleet.ships.length === 0) continue;
      const sz = seaMap.get(fleet.locationId);
      if (!sz) continue;
      const mTag = fleet.mission === 'raid' ? '⚡' : fleet.mission === 'escort' ? '🛡' : '⚓';
      const borderCol =
        fleet.mission === 'raid' ? 0xf43f5e : fleet.mission === 'escort' ? 0x34d399 : 0x60a5fa;
      const cont = this.add.container(sz.x, sz.y + 16).setScale(badgeScale);
      const bg = this.add.graphics();
      bg.fillStyle(0x0b2239, 0.94);
      bg.lineStyle(1, borderCol, 0.9);
      bg.fillRoundedRect(-22, -7.5, 44, 15, 3);
      bg.strokeRoundedRect(-22, -7.5, 44, 15, 3);
      const txt = this.add
        .text(0, 0, `${mTag} ${fleet.ships.length}`, {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '9px',
          color: '#bfdbfe',
          resolution: 2,
        })
        .setOrigin(0.5);
      cont.add([bg, txt]);
      this.fleetLayer.add(cont);
    }
  }

  private findProvinceAt(x: number, y: number): string | null {
    for (const p of this.mapData.provinces) {
      const bb = this.provBBoxes.get(p.id);
      if (!bb || x < bb.minX || x > bb.maxX || y < bb.minY || y > bb.maxY) continue;
      for (const poly of p.polygons) {
        if (pointInPolygon(x, y, poly)) return p.id;
      }
    }
    return null;
  }
}
