import flagMapJson from '../../shared/data/flagMap.json';
import type { GameState, ScenarioId } from '../../shared/types.ts';

export interface CountryFlagMapEntry {
  countryId: string;
  name: string;
  iso2: string;
  modernFile: string;
  historical1939File: string;
}

export interface FormableFlagMapEntry {
  formableId: string;
  name: string;
  historical1939File: string;
  fallbackIso2: string;
}

export const FLAG_MAP = flagMapJson as {
  countries: Record<string, CountryFlagMapEntry>;
  formables: Record<string, FormableFlagMapEntry>;
};

let available1939Set: Set<string> = new Set();
let manifestLoaded = false;
let manifestPromise: Promise<Set<string>> | null = null;
const manifestListeners = new Set<() => void>();

export function subscribe1939FlagManifest(listener: () => void): () => void {
  manifestListeners.add(listener);
  return () => {
    manifestListeners.delete(listener);
  };
}

export async function initAvailable1939Flags(): Promise<Set<string>> {
  if (manifestLoaded) return available1939Set;
  if (manifestPromise) return manifestPromise;

  manifestPromise = (async () => {
    try {
      const apiRes = await fetch('/api/flags/1939-available');
      if (apiRes.ok) {
        const data = (await apiRes.json()) as { files?: string[] };
        available1939Set = new Set((data.files || []).map((f) => f.trim()));
        manifestLoaded = true;
        manifestListeners.forEach((fn) => fn());
        return available1939Set;
      }
    } catch {
      // Static build fallback
    }

    try {
      const staticRes = await fetch('/assets/flags/1939-manifest.json');
      if (staticRes.ok) {
        const data = (await staticRes.json()) as { files?: string[] };
        available1939Set = new Set((data.files || []).map((f) => f.trim()));
      }
    } catch {
      available1939Set = new Set();
    }

    manifestLoaded = true;
    manifestListeners.forEach((fn) => fn());
    return available1939Set;
  })();

  return manifestPromise;
}

export function getAvailable1939FlagsSnapshot(): Set<string> {
  return available1939Set;
}

export interface ResolvedFlagInfo {
  url: string | null;
  sourceKind: '1939' | 'modern' | 'missing';
  label: string;
}

/**
 * Bayrak çözümleme sırası:
 * 1) Senaryoya özel tarihî bayrak (assets/flags/1939/<dosya>) — eğer klasörde mevcutsa
 * 2) Modern ISO2 bayrağı (assets/flags/modern/<iso2>.svg)
 * 3) Bulunamazsa null -> Nötr gri "bayrak yok" simgesi (asla kodla bayrak çizilmez)
 */
export function resolveFlagSource(params: {
  countryId: string;
  scenarioId?: ScenarioId;
  state?: GameState | null;
  formableId?: string | null;
  available1939?: Set<string>;
}): ResolvedFlagInfo {
  const { countryId, state, available1939 = available1939Set } = params;
  const effectiveScenario: ScenarioId = params.scenarioId || state?.scenarioId || '1939_alt';
  const activeFormableId =
    params.formableId ?? (state?.countries?.[countryId]?.formedNationId || null);

  if (activeFormableId) {
    const fEntry = FLAG_MAP.formables[activeFormableId];
    if (fEntry) {
      if (fEntry.historical1939File && available1939.has(fEntry.historical1939File)) {
        return {
          url: `/assets/flags/1939/${fEntry.historical1939File}`,
          sourceKind: '1939',
          label: fEntry.name,
        };
      }
      if (fEntry.fallbackIso2) {
        return {
          url: `/assets/flags/modern/${fEntry.fallbackIso2}.svg`,
          sourceKind: 'modern',
          label: fEntry.name,
        };
      }
      return { url: null, sourceKind: 'missing', label: fEntry.name };
    }
  }

  const cEntry = FLAG_MAP.countries[countryId];
  if (!cEntry) {
    return { url: null, sourceKind: 'missing', label: countryId };
  }

  if (effectiveScenario !== 'modern_2025') {
    if (cEntry.historical1939File && available1939.has(cEntry.historical1939File)) {
      return {
        url: `/assets/flags/1939/${cEntry.historical1939File}`,
        sourceKind: '1939',
        label: cEntry.name,
      };
    }
  }

  if (cEntry.modernFile) {
    return {
      url: `/assets/flags/modern/${cEntry.modernFile}`,
      sourceKind: 'modern',
      label: cEntry.name,
    };
  }

  return { url: null, sourceKind: 'missing', label: cEntry.name };
}

// Crisp high-DPI HTMLCanvas rasterizer shared by Phaser TextureManager
const canvasTexturePromiseCache = new Map<string, Promise<HTMLCanvasElement | null>>();

export function rasterizeFlagToCanvas(
  url: string,
  width = 96,
  height = 64
): Promise<HTMLCanvasElement | null> {
  const cacheKey = `${url}__${width}x${height}`;
  const existing = canvasTexturePromiseCache.get(cacheKey);
  if (existing) return existing;

  const promise = new Promise<HTMLCanvasElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

  canvasTexturePromiseCache.set(cacheKey, promise);
  return promise;
}
