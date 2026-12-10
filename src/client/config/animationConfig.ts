export type AnimationLevel = 'off' | 'light' | 'full';
export type EventFrequency = 'low' | 'normal' | 'high';
export type AutoPauseMode = 'critical' | 'all' | 'none';
export type NotificationCategory = 'economy' | 'politics' | 'military' | 'diplomacy';

export interface UserSettings {
  animationLevel: AnimationLevel;
  cloudsEnabled: boolean;
  eventFrequency: EventFrequency;
  showEconomicNews: boolean;
  autoPauseMode: AutoPauseMode;
  categoriesEnabled: Record<NotificationCategory, boolean>;
  suppressedEventKeys: string[];
}

const SETTINGS_STORAGE_KEY = 'ec1939_user_settings_v1';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  animationLevel: 'full',
  cloudsEnabled: true,
  eventFrequency: 'low', // Varsayılan: Az (oyuncu boğulmasın)
  showEconomicNews: true,
  autoPauseMode: 'critical',
  categoriesEnabled: {
    economy: true,
    politics: true,
    military: true,
    diplomacy: true,
  },
  suppressedEventKeys: [],
};

export interface AnimationPreset {
  mode: AnimationLevel;
  map: {
    seaShimmerEnabled: boolean;
    seaShimmerAlpha: number;
    seaShimmerSpeed: number;
    coastGlowEnabled: boolean;
    coastGlowAlpha: number;
    cloudsEnabled: boolean;
    cloudDriftSpeedPxPerSec: number;
    cloudAlpha: number;
    provinceColorLerpMs: number;
    cameraZoomEaseMs: number;
    cameraZoomEasing: string;
    openingZoomInMs: number;
    mapModeCrossfadeMs: number;
  };
  armies: {
    moveLerpMs: number;
    moveEasePower: number;
    selectionScale: number;
    hoverLiftPx: number;
    marchDashSpeedPxPerSec: number;
    battleRingPulseMs: number;
    occupationRingEnabled: boolean;
  };
  fx: {
    clashSparksEnabled: boolean;
    clashDurationMs: number;
    bombingShockwaveEnabled: boolean;
    bombingDurationMs: number;
    nukePlumeEnabled: boolean;
    nukeDurationMs: number;
  };
  ui: {
    panelEnterMs: number;
    toastEnterMs: number;
    counterRollMs: number;
    decisionFlashMs: number;
    modalSafetyLockMs: number;
    importantCardDurationMs: number;
    toastDurationMs: number;
  };
}

export const ANIMATION_PRESETS: Record<AnimationLevel, AnimationPreset> = {
  off: {
    mode: 'off',
    map: {
      seaShimmerEnabled: false,
      seaShimmerAlpha: 0,
      seaShimmerSpeed: 0,
      coastGlowEnabled: false,
      coastGlowAlpha: 0,
      cloudsEnabled: false,
      cloudDriftSpeedPxPerSec: 0,
      cloudAlpha: 0,
      provinceColorLerpMs: 0,
      cameraZoomEaseMs: 0,
      cameraZoomEasing: 'Linear',
      openingZoomInMs: 0,
      mapModeCrossfadeMs: 0,
    },
    armies: {
      moveLerpMs: 0,
      moveEasePower: 1,
      selectionScale: 1.06,
      hoverLiftPx: 0,
      marchDashSpeedPxPerSec: 0,
      battleRingPulseMs: 0,
      occupationRingEnabled: true,
    },
    fx: {
      clashSparksEnabled: false,
      clashDurationMs: 0,
      bombingShockwaveEnabled: false,
      bombingDurationMs: 0,
      nukePlumeEnabled: false,
      nukeDurationMs: 0,
    },
    ui: {
      panelEnterMs: 0,
      toastEnterMs: 0,
      counterRollMs: 0,
      decisionFlashMs: 0,
      modalSafetyLockMs: 450,
      importantCardDurationMs: 25000,
      toastDurationMs: 5000,
    },
  },
  light: {
    mode: 'light',
    map: {
      seaShimmerEnabled: false,
      seaShimmerAlpha: 0,
      seaShimmerSpeed: 0,
      coastGlowEnabled: true,
      coastGlowAlpha: 0.14,
      cloudsEnabled: false,
      cloudDriftSpeedPxPerSec: 0,
      cloudAlpha: 0,
      provinceColorLerpMs: 320,
      cameraZoomEaseMs: 180,
      cameraZoomEasing: 'Cubic.easeOut',
      openingZoomInMs: 420,
      mapModeCrossfadeMs: 140,
    },
    armies: {
      moveLerpMs: 220,
      moveEasePower: 2,
      selectionScale: 1.1,
      hoverLiftPx: 2,
      marchDashSpeedPxPerSec: 18,
      battleRingPulseMs: 1100,
      occupationRingEnabled: true,
    },
    fx: {
      clashSparksEnabled: true,
      clashDurationMs: 420,
      bombingShockwaveEnabled: true,
      bombingDurationMs: 580,
      nukePlumeEnabled: true,
      nukeDurationMs: 1150,
    },
    ui: {
      panelEnterMs: 150,
      toastEnterMs: 180,
      counterRollMs: 280,
      decisionFlashMs: 420,
      modalSafetyLockMs: 450,
      importantCardDurationMs: 25000,
      toastDurationMs: 5000,
    },
  },
  full: {
    mode: 'full',
    map: {
      seaShimmerEnabled: true,
      seaShimmerAlpha: 0.055,
      seaShimmerSpeed: 0.55,
      coastGlowEnabled: true,
      coastGlowAlpha: 0.22,
      cloudsEnabled: true,
      cloudDriftSpeedPxPerSec: 6.5,
      cloudAlpha: 0.07,
      provinceColorLerpMs: 480,
      cameraZoomEaseMs: 220,
      cameraZoomEasing: 'Cubic.easeOut',
      openingZoomInMs: 650,
      mapModeCrossfadeMs: 200,
    },
    armies: {
      moveLerpMs: 300,
      moveEasePower: 2.3,
      selectionScale: 1.14,
      hoverLiftPx: 3,
      marchDashSpeedPxPerSec: 26,
      battleRingPulseMs: 900,
      occupationRingEnabled: true,
    },
    fx: {
      clashSparksEnabled: true,
      clashDurationMs: 520,
      bombingShockwaveEnabled: true,
      bombingDurationMs: 740,
      nukePlumeEnabled: true,
      nukeDurationMs: 1500,
    },
    ui: {
      panelEnterMs: 190,
      toastEnterMs: 220,
      counterRollMs: 420,
      decisionFlashMs: 560,
      modalSafetyLockMs: 450,
      importantCardDurationMs: 25000,
      toastDurationMs: 5000,
    },
  },
};

export const EVENT_PACING_BY_FREQUENCY: Record<
  EventFrequency,
  {
    modalCooldownMs: number;
    modalCooldownGameDays: number;
    maxModalsPerMonth: number;
    importantCardMs: number;
  }
> = {
  low: {
    modalCooldownMs: 55_000,
    modalCooldownGameDays: 5,
    maxModalsPerMonth: 2,
    importantCardMs: 25_000,
  },
  normal: {
    modalCooldownMs: 38_000,
    modalCooldownGameDays: 4,
    maxModalsPerMonth: 3,
    importantCardMs: 25_000,
  },
  high: {
    modalCooldownMs: 24_000,
    modalCooldownGameDays: 3,
    maxModalsPerMonth: 5,
    importantCardMs: 28_000,
  },
};

let currentSettings: UserSettings = loadUserSettings();
const settingsListeners = new Set<(settings: UserSettings) => void>();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getEffectiveAnimationLevel(settings: UserSettings = currentSettings): AnimationLevel {
  if (prefersReducedMotion() && settings.animationLevel === 'full') {
    return 'light';
  }
  return settings.animationLevel;
}

export function getAnimationPreset(settings: UserSettings = currentSettings): AnimationPreset {
  const effective = getEffectiveAnimationLevel(settings);
  const base = ANIMATION_PRESETS[effective];
  return {
    ...base,
    map: {
      ...base.map,
      cloudsEnabled: base.map.cloudsEnabled && settings.cloudsEnabled,
    },
  };
}

export function loadUserSettings(): UserSettings {
  if (typeof window === 'undefined') return DEFAULT_USER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
      categoriesEnabled: {
        ...DEFAULT_USER_SETTINGS.categoriesEnabled,
        ...(parsed.categoriesEnabled || {}),
      },
      suppressedEventKeys: Array.isArray(parsed.suppressedEventKeys)
        ? parsed.suppressedEventKeys.filter((k) => typeof k === 'string')
        : [],
    };
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

export function applyAnimationDomState(settings: UserSettings = currentSettings): void {
  if (typeof document === 'undefined') return;
  const effective = getEffectiveAnimationLevel(settings);
  document.documentElement.setAttribute('data-anim', effective);
}

export function getUserSettings(): UserSettings {
  return currentSettings;
}

export function saveUserSettings(next: UserSettings): UserSettings {
  currentSettings = {
    ...next,
    categoriesEnabled: { ...next.categoriesEnabled },
    suppressedEventKeys: Array.from(new Set(next.suppressedEventKeys)),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(currentSettings));
    } catch {
      // Ignore quota errors
    }
  }
  applyAnimationDomState(currentSettings);
  settingsListeners.forEach((fn) => fn(currentSettings));
  return currentSettings;
}

export function subscribeUserSettings(listener: (settings: UserSettings) => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

applyAnimationDomState(currentSettings);
