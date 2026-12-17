import { ENEMIES } from './content';
import type { BestiaryEntryProgress, EnemyTypeId, GameSettings, SaveProgress } from './types';

const SAVE_KEY = 'ashfall_vigil_save_v1';
const SETTINGS_KEY = 'ashfall_vigil_settings_v1';

export function createDefaultSettings(): GameSettings {
  return {
    crtScanlines: true,
    crtCurvature: true,
    crtBloom: true,
    scanlineIntensity: 0.65,
    glyphDensity: 'fine',
    microShake: true,
    masterVolume: 0.72,
    sfxVolume: 0.85,
    ambientVolume: 0.5,
    muted: false,
  };
}

export function createDefaultSave(): SaveProgress {
  const bestiary = {} as Record<EnemyTypeId, BestiaryEntryProgress>;
  for (const id of Object.keys(ENEMIES) as EnemyTypeId[]) {
    bestiary[id] = { seen: false, kills: 0 };
  }
  return {
    unlockedHunters: ['vesper', 'sable'],
    unlockedWeapons: ['revolver', 'scattergun'],
    highestDarknessUnlocked: 0,
    totalKills: 0,
    totalElementalProcs: 0,
    miniBossesSlain: 0,
    bestSurvivalSeconds: 0,
    bestiary,
    recentRuns: [],
  };
}

export function loadSettings(): GameSettings {
  const defaults = createDefaultSettings();
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...defaults,
      ...parsed,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadSaveProgress(): SaveProgress {
  const defaults = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const mergedBestiary = { ...defaults.bestiary };
    if (parsed.bestiary) {
      for (const id of Object.keys(ENEMIES) as EnemyTypeId[]) {
        if (parsed.bestiary[id]) {
          mergedBestiary[id] = {
            seen: Boolean(parsed.bestiary[id].seen),
            kills: Number(parsed.bestiary[id].kills) || 0,
          };
        }
      }
    }
    return {
      ...defaults,
      ...parsed,
      unlockedHunters: Array.from(
        new Set([...defaults.unlockedHunters, ...(parsed.unlockedHunters ?? [])])
      ),
      unlockedWeapons: Array.from(
        new Set([...defaults.unlockedWeapons, ...(parsed.unlockedWeapons ?? [])])
      ),
      bestiary: mergedBestiary,
      recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, 12) : [],
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(save: SaveProgress): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function resetSaveProgress(): SaveProgress {
  const fresh = createDefaultSave();
  saveProgress(fresh);
  return fresh;
}
