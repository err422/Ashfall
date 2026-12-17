export type GameScreenState =
  | 'title'
  | 'armory'
  | 'playing'
  | 'levelup'
  | 'paused'
  | 'bestiary'
  | 'settings'
  | 'victory'
  | 'gameover';

export type HunterId = 'vesper' | 'sable' | 'marrow' | 'orin' | 'nyx';
export type WeaponId = 'revolver' | 'scattergun' | 'crossbow';

export type UpgradeTreeId =
  | 'pyre'
  | 'rime'
  | 'tempest'
  | 'wraith'
  | 'wyrm'
  | 'reaper'
  | 'reload'
  | 'marksman'
  | 'weapon_mod'
  | 'synergy'
  | 'relic';

export type EnemyTypeId =
  | 'ghoul'
  | 'wisp'
  | 'archer'
  | 'hound'
  | 'censer'
  | 'knight'
  | 'boss_bellkeeper'
  | 'boss_weaver'
  | 'boss_dawn';

export interface HunterDef {
  id: HunterId;
  name: string;
  title: string;
  maxHp: number;
  moveSpeed: number;
  passiveName: string;
  passiveDesc: string;
  accentColor: string;
  unlockedByDefault: boolean;
  unlockRequirementText: string;
  asciiPortrait: string[];
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  archetype: string;
  damage: number;
  fireCooldown: number;
  magazineSize: number;
  reloadTime: number;
  pellets: number;
  spreadRad: number;
  projectileSpeed: number;
  pierce: number;
  knockback: number;
  critChance: number;
  critMult: number;
  unlockedByDefault: boolean;
  unlockRequirementText: string;
  description: string;
  asciiArt: string[];
  modIds: string[];
}

export interface UpgradeNodeDef {
  id: string;
  name: string;
  tree: UpgradeTreeId;
  tier: 1 | 2 | 3;
  weaponId?: WeaponId;
  requires?: string[];
  synergyTrees?: [UpgradeTreeId, UpgradeTreeId];
  glyph: string;
  accent: 'crimson' | 'cyan' | 'amber' | 'bone' | 'violet';
  shortEffect: string;
  description: string;
  isRelic?: boolean;
}

export interface EnemyDef {
  id: EnemyTypeId;
  name: string;
  role: string;
  behavior: string;
  isBoss: boolean;
  baseHp: number;
  speed: number;
  radius: number;
  xpValue: number;
  color: string;
  eyeColor: string;
  asciiArt: string[];
  lore: string;
}

export interface DarknessTierDef {
  tier: number;
  name: string;
  summary: string;
  enemyHpMult: number;
  enemySpeedMult: number;
  spawnRateMult: number;
  lanternMult: number;
  bossHpMult: number;
  extraBossSpeed: number;
}

export interface GameSettings {
  crtScanlines: boolean;
  crtCurvature: boolean;
  crtBloom: boolean;
  scanlineIntensity: number; // 0..1
  glyphDensity: 'medium' | 'fine' | 'micro';
  microShake: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambientVolume: number; // 0..1
  muted: boolean;
}

export interface BestiaryEntryProgress {
  seen: boolean;
  kills: number;
}

export interface RunRecord {
  id: string;
  dateIso: string;
  hunterId: HunterId;
  weaponId: WeaponId;
  darknessTier: number;
  victory: boolean;
  endless: boolean;
  timeSurvived: number;
  kills: number;
  level: number;
  dps: number;
}

export interface SaveProgress {
  unlockedHunters: HunterId[];
  unlockedWeapons: WeaponId[];
  highestDarknessUnlocked: number;
  totalKills: number;
  totalElementalProcs: number;
  miniBossesSlain: number;
  bestSurvivalSeconds: number;
  bestiary: Record<EnemyTypeId, BestiaryEntryProgress>;
  recentRuns: RunRecord[];
}

export interface ComputedBuildStats {
  maxHp: number;
  moveSpeed: number;
  damage: number;
  fireCooldown: number;
  magazineSize: number;
  reloadTime: number;
  pellets: number;
  spreadRad: number;
  projectileSpeed: number;
  pierce: number;
  knockback: number;
  critChance: number;
  critMult: number;
  pickupRadius: number;
  lanternRadius: number;
  spotlightAngle: number;
  spotlightRange: number;
  ricochetBounces: number;
  fanBurstExtra: number;
  bloodChamberBonus: number;
  executionerBonus: number;
  chainBoltRadius: number;
  burnChance: number;
  burnDps: number;
  burnDuration: number;
  burnExplodeOnDeath: boolean;
  frostChance: number;
  frostSlow: number;
  frostDuration: number;
  frostShatterDamage: number;
  lightningEveryNShots: number;
  lightningDamage: number;
  lightningChains: number;
  ghostCount: number;
  ghostFireRate: number;
  ghostDamage: number;
  wyrmActive: boolean;
  wyrmDamage: number;
  wyrmBreathesFire: boolean;
  scytheCount: number;
  scytheDamage: number;
  scytheRadius: number;
  scytheChills: boolean;
  reloadNovaDamage: number;
  reloadNovaRadius: number;
  reloadBulletStormCount: number;
  reloadLightningArcs: number;
  reloadKnockbackPulse: boolean;
  frostfireShatter: boolean;
  spectralVolley: boolean;
  reaperRime: boolean;
  xpGainMult: number;
}

export interface WorldProp {
  id: string;
  x: number;
  y: number;
  kind: 'tombstone' | 'tree' | 'fence' | 'pillar' | 'shrine';
  radius: number;
  variant: number;
  shrineKind?: 'vitality' | 'magnet' | 'tome';
  shrineProgress?: number; // 0..1
  shrineUsed?: boolean;
}

export interface EnemyEntity {
  id: number;
  type: EnemyTypeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  facing: number;
  hitFlash: number;
  burnTimer: number;
  burnDps: number;
  frostTimer: number;
  frostSlow: number;
  aiState: 'move' | 'windup' | 'attack' | 'recover' | 'dying';
  aiTimer: number;
  targetX: number;
  targetY: number;
  orbitDir: number;
  bossPhase: number;
  attackCooldown: number;
  deathTimer: number;
  walkPhase: number;
}

export interface ProjectileEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  bouncesLeft: number;
  knockback: number;
  isEnemy: boolean;
  color: string;
  isCrit: boolean;
  isChainBolt?: boolean;
  hitIds: Set<number>;
}

export interface XpGemEntity {
  id: number;
  x: number;
  y: number;
  value: number;
  magnetized: boolean;
  pulse: number;
}

export interface RelicChestEntity {
  id: number;
  x: number;
  y: number;
  pulse: number;
  sourceBoss: string;
}

export interface HazardZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  kind: 'toxic' | 'fire' | 'beam_telegraph' | 'beam_active' | 'ring_telegraph' | 'ring_active';
  angle?: number;
  length?: number;
  damage: number;
  isEnemy: boolean;
  hitPlayer?: boolean;
}

export interface LightningArcVisual {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingTextVisual {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface GhostSummon {
  angle: number;
  x: number;
  y: number;
  cooldown: number;
}

export interface WyrmSummon {
  x: number;
  y: number;
  vx: number;
  vy: number;
  segments: Array<{ x: number; y: number }>;
  breathCooldown: number;
}

export interface RunStatsSnapshot {
  timeSurvived: number;
  targetDuration: number;
  endlessMode: boolean;
  kills: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  elementalProcs: number;
  reloadsCompleted: number;
  shrinesClaimed: number;
  miniBossesSlain: number;
  dps: number;
  accuracy: number;
}

export interface HudSnapshot {
  screen: GameScreenState;
  hunterId: HunterId;
  weaponId: WeaponId;
  darknessTier: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  xp: number;
  xpToNext: number;
  level: number;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  timeElapsed: number;
  timeRemaining: number;
  endlessMode: boolean;
  kills: number;
  ownedUpgrades: string[];
  draftChoices: UpgradeNodeDef[];
  draftSource: 'levelup' | 'relic';
  activeBoss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: number;
  } | null;
  bannerMessage: string | null;
  bannerTone: 'crimson' | 'cyan' | 'amber';
  activeShrineProgress: number | null;
  activeShrineLabel: string | null;
  runStats: RunStatsSnapshot;
  newlyUnlocked: string[];
  victory: boolean;
  fps: number;
}
