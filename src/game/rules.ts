import {
  DARKNESS_TIERS,
  getDarknessTier,
  getHunterById,
  getWeaponById,
  UPGRADES,
} from './content';
import type {
  ComputedBuildStats,
  EnemyTypeId,
  HunterId,
  SaveProgress,
  UpgradeNodeDef,
  UpgradeTreeId,
  WeaponId,
  WorldProp,
} from './types';

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round(28 + (safeLevel - 1) * 18 + Math.pow(safeLevel - 1, 1.45) * 6);
}

export function getOwnedTrees(ownedIds: string[]): Set<UpgradeTreeId> {
  const ownedSet = new Set(ownedIds);
  const trees = new Set<UpgradeTreeId>();
  for (const node of UPGRADES) {
    if (ownedSet.has(node.id)) {
      trees.add(node.tree);
    }
  }
  return trees;
}

export function getEligibleUpgrades(
  ownedIds: string[],
  weaponId: WeaponId,
  relicOnly = false
): UpgradeNodeDef[] {
  const owned = new Set(ownedIds);
  const ownedTrees = getOwnedTrees(ownedIds);

  return UPGRADES.filter((node) => {
    if (owned.has(node.id)) return false;

    if (relicOnly) {
      return Boolean(node.isRelic);
    }
    if (node.isRelic) return false;

    if (node.weaponId && node.weaponId !== weaponId) {
      return false;
    }

    if (node.synergyTrees) {
      const [treeA, treeB] = node.synergyTrees;
      return ownedTrees.has(treeA) && ownedTrees.has(treeB);
    }

    if (node.requires && node.requires.length > 0) {
      // Tier 2 requires Tier 1; Tier 3 requires at least ONE of its Tier 2 prerequisites
      return node.requires.some((reqId) => owned.has(reqId));
    }

    return true;
  });
}

export function draftUpgrades(
  ownedIds: string[],
  weaponId: WeaponId,
  count = 3,
  rng: () => number = Math.random,
  relicOnly = false
): UpgradeNodeDef[] {
  const eligible = getEligibleUpgrades(ownedIds, weaponId, relicOnly);
  if (eligible.length <= count) return [...eligible];

  // Slightly weight synergies and tier 2/3 evolutions so builds feel exciting
  const weightedPool = eligible.map((node) => {
    let weight = 1;
    if (node.tree === 'synergy') weight = 2.6;
    else if (node.tree === 'weapon_mod') weight = 1.65;
    else if (node.tier === 3) weight = 1.45;
    else if (node.tier === 2) weight = 1.25;
    return { node, weight };
  });

  const picked: UpgradeNodeDef[] = [];
  const remaining = [...weightedPool];

  while (picked.length < count && remaining.length > 0) {
    const totalWeight = remaining.reduce((sum, item) => sum + item.weight, 0);
    let roll = rng() * totalWeight;
    let chosenIdx = 0;
    for (let i = 0; i < remaining.length; i++) {
      roll -= remaining[i].weight;
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    picked.push(remaining[chosenIdx].node);
    remaining.splice(chosenIdx, 1);
  }

  return picked;
}

export function computeBuildStats(
  hunterId: HunterId,
  weaponId: WeaponId,
  ownedIds: string[],
  darknessTier = 0
): ComputedBuildStats {
  const hunter = getHunterById(hunterId);
  const weapon = getWeaponById(weaponId);
  const darkness = getDarknessTier(darknessTier);
  const owned = new Set(ownedIds);

  const stats: ComputedBuildStats = {
    maxHp: hunter.maxHp,
    moveSpeed: hunter.moveSpeed,
    damage: weapon.damage,
    fireCooldown: weapon.fireCooldown,
    magazineSize: weapon.magazineSize,
    reloadTime: weapon.reloadTime,
    pellets: weapon.pellets,
    spreadRad: weapon.spreadRad,
    projectileSpeed: weapon.projectileSpeed,
    pierce: weapon.pierce,
    knockback: weapon.knockback,
    critChance: weapon.critChance,
    critMult: weapon.critMult,
    pickupRadius: 56,
    lanternRadius: 112 * darkness.lanternMult,
    spotlightAngle: 0.56,
    spotlightRange: 255 * darkness.lanternMult,
    ricochetBounces: 0,
    fanBurstExtra: 0,
    bloodChamberBonus: 0,
    executionerBonus: 0,
    chainBoltRadius: 0,
    burnChance: 0,
    burnDps: 0,
    burnDuration: 3.0,
    burnExplodeOnDeath: false,
    frostChance: 0,
    frostSlow: 0.35,
    frostDuration: 3.0,
    frostShatterDamage: 0,
    lightningEveryNShots: 0,
    lightningDamage: 0,
    lightningChains: 1,
    ghostCount: 0,
    ghostFireRate: 1.0,
    ghostDamage: 14,
    wyrmActive: false,
    wyrmDamage: 24,
    wyrmBreathesFire: false,
    scytheCount: 0,
    scytheDamage: 22,
    scytheRadius: 52,
    scytheChills: false,
    reloadNovaDamage: 0,
    reloadNovaRadius: 78,
    reloadBulletStormCount: 0,
    reloadLightningArcs: 0,
    reloadKnockbackPulse: false,
    frostfireShatter: false,
    spectralVolley: false,
    reaperRime: false,
    xpGainMult: 1.0,
  };

  // --- HUNTER PASSIVES ---
  if (hunterId === 'vesper') {
    stats.pickupRadius *= 1.3;
    stats.xpGainMult *= 1.1;
  } else if (hunterId === 'sable') {
    stats.lightningEveryNShots = 4;
    stats.lightningDamage = 24;
    stats.lightningChains = 2;
  } else if (hunterId === 'marrow') {
    stats.burnChance += 0.25;
    stats.burnDps += 10;
    stats.burnDuration *= 1.5;
    stats.frostChance += 0.25;
    stats.frostDuration *= 1.5;
  } else if (hunterId === 'orin') {
    stats.spotlightAngle *= 1.32;
    stats.spotlightRange *= 1.15;
    stats.reloadKnockbackPulse = true;
  } else if (hunterId === 'nyx') {
    stats.ghostCount += 1;
    stats.ghostFireRate *= 1.25;
  }

  // --- PYRE ---
  if (owned.has('pyre_1')) {
    stats.burnChance += 0.4;
    stats.burnDps += 12;
  }
  if (owned.has('pyre_2a')) {
    stats.burnExplodeOnDeath = true;
  }
  if (owned.has('pyre_2b')) {
    stats.burnChance += 0.35;
    stats.burnDps += 16;
    stats.burnDuration += 1.5;
  }
  if (owned.has('pyre_3')) {
    stats.burnChance = 1.0;
    stats.burnDps += 30;
  }

  // --- RIME ---
  if (owned.has('rime_1')) {
    stats.frostChance += 0.45;
    stats.frostSlow = Math.max(stats.frostSlow, 0.35);
  }
  if (owned.has('rime_2a')) {
    stats.frostShatterDamage += 32;
  }
  if (owned.has('rime_2b')) {
    stats.frostSlow = Math.max(stats.frostSlow, 0.55);
    stats.frostDuration += 2.0;
  }
  if (owned.has('rime_3')) {
    stats.frostChance = 1.0;
    stats.frostShatterDamage = Math.max(stats.frostShatterDamage, 65);
  }

  // --- TEMPEST ---
  if (owned.has('tempest_1')) {
    stats.lightningEveryNShots =
      stats.lightningEveryNShots > 0 ? Math.min(stats.lightningEveryNShots, 3) : 3;
    stats.lightningDamage += 28;
  }
  if (owned.has('tempest_2a')) {
    stats.lightningChains += 2;
  }
  if (owned.has('tempest_2b')) {
    stats.lightningEveryNShots =
      stats.lightningEveryNShots > 0 ? Math.min(stats.lightningEveryNShots, 2) : 2;
    stats.lightningDamage += 18;
  }
  if (owned.has('tempest_3')) {
    stats.lightningEveryNShots = 1;
    stats.lightningChains += 3;
    stats.lightningDamage += 24;
  }

  // --- WRAITH ---
  if (owned.has('wraith_1')) {
    stats.ghostCount += 1;
  }
  if (owned.has('wraith_2a')) {
    stats.ghostCount += 1;
  }
  if (owned.has('wraith_2b')) {
    stats.ghostFireRate *= 1.55;
    stats.ghostDamage += 10;
  }
  if (owned.has('wraith_3')) {
    stats.ghostCount += 1;
    stats.ghostDamage += 16;
  }

  // --- BONE WYRM ---
  if (owned.has('wyrm_1')) {
    stats.wyrmActive = true;
  }
  if (owned.has('wyrm_2a')) {
    stats.wyrmDamage += 24;
  }
  if (owned.has('wyrm_2b')) {
    stats.wyrmBreathesFire = true;
  }
  if (owned.has('wyrm_3')) {
    stats.wyrmDamage += 40;
    stats.wyrmBreathesFire = true;
  }

  // --- REAPER SCYTHES ---
  if (owned.has('reaper_1')) {
    stats.scytheCount += 2;
  }
  if (owned.has('reaper_2a')) {
    stats.scytheCount += 2;
    stats.scytheRadius += 16;
  }
  if (owned.has('reaper_2b')) {
    stats.scytheDamage += 22;
  }
  if (owned.has('reaper_3')) {
    stats.scytheCount += 2;
    stats.scytheDamage += 30;
  }

  // --- RELOAD RITUAL ---
  if (owned.has('reload_1')) {
    stats.reloadNovaDamage += 48;
  }
  if (owned.has('reload_2a')) {
    stats.reloadBulletStormCount += 8;
  }
  if (owned.has('reload_2b')) {
    stats.reloadTime *= 0.72;
    stats.reloadNovaDamage += 30;
  }
  if (owned.has('reload_3')) {
    stats.reloadBulletStormCount += 6;
    stats.reloadNovaDamage += 65;
    stats.reloadNovaRadius += 32;
  }

  // --- MARKSMANSHIP & VITALITY ---
  if (owned.has('marksman_1')) {
    stats.damage *= 1.25;
    stats.projectileSpeed *= 1.15;
  }
  if (owned.has('marksman_2a')) {
    stats.pellets += 1;
    stats.pierce += 1;
    stats.spreadRad = Math.max(stats.spreadRad, 0.08);
  }
  if (owned.has('marksman_2b')) {
    stats.maxHp += 1;
    stats.moveSpeed *= 1.12;
  }
  if (owned.has('marksman_3')) {
    stats.critChance += 0.2;
    stats.fireCooldown *= 0.8;
    stats.magazineSize += 1;
  }

  // --- WEAPON MODS ---
  if (owned.has('mod_rev_fan')) {
    stats.fanBurstExtra += 1;
    stats.magazineSize += 2;
  }
  if (owned.has('mod_rev_piercer')) {
    stats.pierce += 2;
    stats.damage *= 1.22;
  }
  if (owned.has('mod_rev_ricochet')) {
    stats.ricochetBounces += 2;
  }
  if (owned.has('mod_rev_blood')) {
    stats.bloodChamberBonus += 0.85;
  }

  if (owned.has('mod_sg_choke')) {
    stats.pellets += 3;
    stats.spreadRad *= 0.78;
  }
  if (owned.has('mod_sg_dragon')) {
    stats.burnChance += 0.25;
    stats.burnDps = Math.max(stats.burnDps, 12);
    stats.damage *= 1.18;
  }
  if (owned.has('mod_sg_slug')) {
    stats.pierce += 2;
    stats.knockback *= 1.3;
    stats.magazineSize += 1;
  }
  if (owned.has('mod_sg_nova')) {
    stats.reloadBulletStormCount += 10;
    stats.reloadTime *= 0.8;
  }

  if (owned.has('mod_xb_twin')) {
    stats.pellets += 1;
    stats.magazineSize += 2;
    stats.spreadRad = Math.max(stats.spreadRad, 0.05);
  }
  if (owned.has('mod_xb_chain')) {
    stats.chainBoltRadius = 74;
  }
  if (owned.has('mod_xb_quiver')) {
    stats.reloadTime *= 0.7;
    stats.fireCooldown *= 0.8;
    stats.pierce += 1;
  }
  if (owned.has('mod_xb_exec')) {
    stats.critMult += 0.75;
    stats.executionerBonus += 0.35;
  }

  // --- CROSS-TREE SYNERGIES ---
  if (owned.has('syn_frostfire')) {
    stats.frostfireShatter = true;
  }
  if (owned.has('syn_stormreload')) {
    stats.reloadLightningArcs += 6;
  }
  if (owned.has('syn_ashenwyrm')) {
    stats.wyrmBreathesFire = true;
    stats.wyrmDamage += 22;
    stats.burnChance = Math.min(1, stats.burnChance + 0.25);
  }
  if (owned.has('syn_spectralvolley')) {
    stats.spectralVolley = true;
  }
  if (owned.has('syn_reaperrime')) {
    stats.reaperRime = true;
    stats.scytheChills = true;
  }

  // --- BOSS RELICS ---
  if (owned.has('relic_lantern_eye')) {
    stats.lanternRadius *= 1.45;
    stats.spotlightRange *= 1.3;
    stats.damage *= 1.2;
    stats.maxHp += 1;
  }
  if (owned.has('relic_ossuary_crown')) {
    stats.pellets += 2;
    stats.critChance += 0.25;
    stats.reloadTime *= 0.85;
  }
  if (owned.has('relic_bell_chime')) {
    stats.ghostCount += 1;
    stats.scytheCount += 2;
    stats.pickupRadius *= 1.3;
  }

  stats.burnChance = Math.min(1, stats.burnChance);
  stats.frostChance = Math.min(1, stats.frostChance);
  stats.critChance = Math.min(0.95, stats.critChance);
  stats.reloadTime = Math.max(0.28, stats.reloadTime);
  stats.fireCooldown = Math.max(0.08, stats.fireCooldown);

  return stats;
}

export interface WaveParams {
  spawnInterval: number;
  maxEnemies: number;
  hpScale: number;
  speedScale: number;
  packCount: number;
  weights: Array<{ type: EnemyTypeId; weight: number }>;
}

export function getWaveParameters(
  timeElapsed: number,
  darknessTier: number,
  endlessMode: boolean
): WaveParams {
  const darkness = getDarknessTier(darknessTier);
  const minutes = Math.max(0, timeElapsed / 60);
  const endlessExtra = endlessMode ? Math.max(0, minutes - 10) : 0;

  // Brief 5-second opening grace so players survive the start cleanly, then ramp hard
  const openingEase = timeElapsed < 5 ? 0.65 : 1.0;

  const baseInterval = Math.max(0.15, 0.98 - minutes * 0.1 - endlessExtra * 0.03);
  const spawnInterval = baseInterval / (darkness.spawnRateMult * openingEase);
  const maxEnemies = Math.min(
    155,
    Math.round((24 + minutes * 14 + endlessExtra * 8) * darkness.spawnRateMult)
  );
  const hpScale =
    (1 + minutes * 0.34 + Math.pow(minutes, 1.35) * 0.06 + endlessExtra * 0.48) *
    darkness.enemyHpMult;
  const speedScale =
    (1 + Math.min(0.55, minutes * 0.048 + endlessExtra * 0.03)) * darkness.enemySpeedMult;
  const packCount =
    timeElapsed < 20
      ? 1
      : timeElapsed < 75
        ? 2
        : timeElapsed < 200
          ? 3
          : Math.min(5, 3 + Math.floor(minutes / 3));

  const weights: Array<{ type: EnemyTypeId; weight: number }> = [
    { type: 'ghoul', weight: Math.max(16, 60 - minutes * 3.8) },
  ];

  if (timeElapsed >= 15) {
    weights.push({ type: 'wisp', weight: 18 + Math.min(16, minutes * 1.6) });
  }
  if (timeElapsed >= 45) {
    weights.push({ type: 'archer', weight: 15 + Math.min(16, minutes * 1.4) });
  }
  if (timeElapsed >= 85) {
    weights.push({ type: 'hound', weight: 14 + Math.min(18, minutes * 1.5) });
  }
  if (timeElapsed >= 135) {
    weights.push({ type: 'censer', weight: 11 + Math.min(14, minutes * 1.2) });
  }
  if (timeElapsed >= 195) {
    weights.push({ type: 'knight', weight: 10 + Math.min(16, minutes * 1.3) });
  }

  return {
    spawnInterval,
    maxEnemies,
    hpScale,
    speedScale,
    packCount,
    weights,
  };
}

export function pickWeightedEnemy(
  weights: Array<{ type: EnemyTypeId; weight: number }>,
  rng: () => number = Math.random
): EnemyTypeId {
  const total = weights.reduce((s, w) => s + w.weight, 0);
  let r = rng() * total;
  for (const item of weights) {
    r -= item.weight;
    if (r <= 0) return item.type;
  }
  return weights[0]?.type ?? 'ghoul';
}

// Deterministic hash for infinite scrolling graveyard chunks
function hash2d(x: number, y: number, salt: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

export const WORLD_CHUNK_SIZE = 320;
export const SPAWN_SAFE_RADIUS = 175;

export function generateChunkProps(cx: number, cy: number): WorldProp[] {
  const props: WorldProp[] = [];
  const baseX = cx * WORLD_CHUNK_SIZE;
  const baseY = cy * WORLD_CHUNK_SIZE;

  const count = 4 + Math.floor(hash2d(cx, cy, 11) * 4);
  for (let i = 0; i < count; i++) {
    const rx = hash2d(cx, cy, 31 + i * 7);
    const ry = hash2d(cx, cy, 73 + i * 13);
    const px = baseX + 26 + rx * (WORLD_CHUNK_SIZE - 52);
    const py = baseY + 26 + ry * (WORLD_CHUNK_SIZE - 52);

    // Guarantee wide open spawn clearing around (0, 0)
    if (Math.hypot(px, py) < SPAWN_SAFE_RADIUS) continue;

    // Ensure props inside chunk don't overlap tightly
    if (props.some((p) => Math.hypot(p.x - px, p.y - py) < 58)) continue;

    const kindRoll = hash2d(cx, cy, 131 + i * 19);
    let kind: WorldProp['kind'] = 'tombstone';
    let radius = 12;
    if (kindRoll < 0.38) {
      kind = 'tombstone';
      radius = 11;
    } else if (kindRoll < 0.72) {
      kind = 'tree';
      radius = 15;
    } else if (kindRoll < 0.9) {
      kind = 'fence';
      radius = 12;
    } else {
      kind = 'pillar';
      radius = 14;
    }

    props.push({
      id: `${cx}_${cy}_${i}`,
      x: px,
      y: py,
      kind,
      radius,
      variant: Math.floor(hash2d(cx, cy, 211 + i * 29) * 3),
    });
  }

  // Spawn an interactive Eldritch Shrine in roughly 1 of every 4 outer chunks
  const shrineRoll = hash2d(cx, cy, 509);
  if (shrineRoll < 0.26 && !(cx === 0 && cy === 0)) {
    const sx = baseX + WORLD_CHUNK_SIZE * (0.25 + hash2d(cx, cy, 601) * 0.5);
    const sy = baseY + WORLD_CHUNK_SIZE * (0.25 + hash2d(cx, cy, 701) * 0.5);
    if (Math.hypot(sx, sy) >= SPAWN_SAFE_RADIUS + 40) {
      const shrineKinds: Array<'vitality' | 'magnet' | 'tome'> = ['vitality', 'magnet', 'tome'];
      const shrineKind = shrineKinds[Math.floor(hash2d(cx, cy, 809) * shrineKinds.length)];
      props.push({
        id: `shrine_${cx}_${cy}`,
        x: sx,
        y: sy,
        kind: 'shrine',
        radius: 14,
        variant: 0,
        shrineKind,
        shrineProgress: 0,
        shrineUsed: false,
      });
    }
  }

  return props;
}

export interface UnlockEvaluationInput {
  timeSurvived: number;
  victory: boolean;
  darknessTier: number;
  killsThisRun: number;
  elementalProcsThisRun: number;
  miniBossesSlainThisRun: number;
}

export function evaluateUnlocks(
  prev: SaveProgress,
  input: UnlockEvaluationInput
): { next: SaveProgress; newlyUnlocked: string[] } {
  const next: SaveProgress = {
    ...prev,
    unlockedHunters: [...prev.unlockedHunters],
    unlockedWeapons: [...prev.unlockedWeapons],
    totalKills: prev.totalKills + input.killsThisRun,
    totalElementalProcs: prev.totalElementalProcs + input.elementalProcsThisRun,
    miniBossesSlain: prev.miniBossesSlain + input.miniBossesSlainThisRun,
    bestSurvivalSeconds: Math.max(prev.bestSurvivalSeconds, Math.floor(input.timeSurvived)),
    bestiary: { ...prev.bestiary },
    recentRuns: [...prev.recentRuns],
  };

  const newlyUnlocked: string[] = [];

  if (next.totalElementalProcs >= 120 && !next.unlockedHunters.includes('marrow')) {
    next.unlockedHunters.push('marrow');
    newlyUnlocked.push('Hunter Unlocked: Marrow (Plague Alchemist)');
  }

  if (input.timeSurvived >= 300 && !next.unlockedHunters.includes('orin')) {
    next.unlockedHunters.push('orin');
    newlyUnlocked.push('Hunter Unlocked: Orin (Crypt Hunter)');
  }

  if (next.miniBossesSlain >= 1 && !next.unlockedHunters.includes('nyx')) {
    next.unlockedHunters.push('nyx');
    newlyUnlocked.push('Hunter Unlocked: Nyx (Necro-Scribe)');
  }

  if (next.totalKills >= 200 && !next.unlockedWeapons.includes('crossbow')) {
    next.unlockedWeapons.push('crossbow');
    newlyUnlocked.push('Weapon Unlocked: Belfry Crossbow');
  }

  if (
    input.victory &&
    input.darknessTier >= next.highestDarknessUnlocked &&
    next.highestDarknessUnlocked < DARKNESS_TIERS.length - 1
  ) {
    next.highestDarknessUnlocked += 1;
    const tierDef = getDarknessTier(next.highestDarknessUnlocked);
    newlyUnlocked.push(`Difficulty Unlocked: ${tierDef.name}`);
  }

  return { next, newlyUnlocked };
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
