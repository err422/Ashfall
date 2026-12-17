import { AsciiCrtRenderer } from './asciiCrtRenderer';
import { SynthAudioEngine } from './audio';
import {
  DAWN_BOSS_TIME,
  ENEMIES,
  getDarknessTier,
  MINI_BOSS_1_TIME,
  MINI_BOSS_2_TIME,
  STANDARD_RUN_SECONDS,
} from './content';
import {
  computeBuildStats,
  draftUpgrades,
  evaluateUnlocks,
  generateChunkProps,
  getWaveParameters,
  pickWeightedEnemy,
  WORLD_CHUNK_SIZE,
  xpRequiredForLevel,
} from './rules';
import { loadSaveProgress, saveProgress } from './storage';
import type {
  ComputedBuildStats,
  EnemyEntity,
  EnemyTypeId,
  FloatingTextVisual,
  GameScreenState,
  GameSettings,
  GhostSummon,
  HazardZone,
  HudSnapshot,
  HunterId,
  LightningArcVisual,
  ParticleSlot,
  ProjectileEntity,
  RelicChestEntity,
  RunRecord,
  SaveProgress,
  UpgradeNodeDef,
  WeaponId,
  WorldProp,
  WyrmSummon,
  XpGemEntity,
} from './types';
import { WORLD_BUF_H, WORLD_BUF_W, WorldSceneRenderer } from './worldRenderer';

const PARTICLE_POOL_SIZE = 220;

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onProgressUpdate: (progress: SaveProgress) => void;
  onSettingsChange?: (settings: GameSettings) => void;
}

export class AshfallEngine {
  private readonly mountEl: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly worldRenderer: WorldSceneRenderer;
  private readonly crtRenderer: AsciiCrtRenderer;
  public readonly audio: SynthAudioEngine;
  private readonly resizeObserver: ResizeObserver;

  private rafId: number | null = null;
  private timeoutId: number | null = null;
  private lastTimestamp = 0;
  private disposed = false;

  // Screen & selection state
  private screen: GameScreenState = 'title';
  private returnScreenBeforeSubmenu: GameScreenState = 'title';
  private hunterId: HunterId = 'vesper';
  private weaponId: WeaponId = 'revolver';
  private darknessTier = 0;
  private settings: GameSettings;
  private save: SaveProgress;

  // Input state (strict manual click-to-shoot + input buffer)
  private readonly keysPressed = new Set<string>();
  private mouseClientX = 0;
  private mouseClientY = 0;
  private mouseWorldX = 120;
  private mouseWorldY = 0;
  private shootBufferTimer = 0;
  private canvasBounds: DOMRect;

  // Simulation state
  private time = 0;
  private runTimeElapsed = 0;
  private endlessMode = false;
  private hitstopTimer = 0;
  private cameraX = 0;
  private cameraY = 0;
  private trauma = 0;
  private nextEntityId = 1;

  // Player state
  private playerX = 0;
  private playerY = 0;
  private aimAngle = 0;
  private walkPhase = 0;
  private hp = 4;
  private invulnTimer = 0;
  private muzzleFlash = 0;
  private ammo = 6;
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldownTimer = 0;
  private pendingBurstShots: Array<{ delay: number; angle: number }> = [];
  private shotsCounterForLightning = 0;

  // Progression within run
  private xp = 0;
  private level = 1;
  private ownedUpgrades: string[] = [];
  private stats: ComputedBuildStats;
  private draftChoices: UpgradeNodeDef[] = [];
  private draftSource: 'levelup' | 'relic' = 'levelup';
  private pendingDrafts: Array<'levelup' | 'relic'> = [];

  // Run telemetry
  private kills = 0;
  private damageDealt = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elementalProcs = 0;
  private reloadsCompleted = 0;
  private shrinesClaimed = 0;
  private miniBossesSlain = 0;
  private newlyUnlocked: string[] = [];
  private victory = false;
  private runSaved = false;

  // Boss & wave pacing
  private spawnTimer = 0.8;
  private miniBoss1Spawned = false;
  private miniBoss2Spawned = false;
  private dawnBossSpawned = false;
  private dawnBossSlain = false;
  private defeatBeatTimer = 0;
  private pendingDefeat = false;

  // Banner & shrine cues
  private bannerMessage: string | null = null;
  private bannerTone: 'crimson' | 'cyan' | 'amber' = 'cyan';
  private bannerTimer = 0;
  private activeShrineProgress: number | null = null;
  private activeShrineLabel: string | null = null;

  // World entities
  private readonly chunkCache = new Map<string, WorldProp[]>();
  private visibleProps: WorldProp[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private xpGems: XpGemEntity[] = [];
  private relicChests: RelicChestEntity[] = [];
  private hazards: HazardZone[] = [];
  private lightningArcs: LightningArcVisual[] = [];
  private floatingTexts: FloatingTextVisual[] = [];
  private readonly particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private ghosts: GhostSummon[] = [];
  private wyrm: WyrmSummon | null = null;
  private scytheAngle = 0;
  private scytheHitTimers = new Map<number, number>();
  private wyrmHitTimers = new Map<number, number>();

  // HUD push throttle
  private hudEmitAccum = 0;
  private fpsSamples = 60;

  // Bound listeners
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onMouseMoveBound: (e: MouseEvent) => void;
  private readonly onMouseDownBound: (e: MouseEvent) => void;
  private readonly onWindowBlurBound: () => void;
  private readonly onVisibilityChangeBound: () => void;

  constructor(mountEl: HTMLElement, initialSettings: GameSettings, callbacks: EngineCallbacks) {
    this.mountEl = mountEl;
    this.callbacks = callbacks;
    this.settings = { ...initialSettings };
    this.save = loadSaveProgress();
    this.stats = computeBuildStats(this.hunterId, this.weaponId, [], this.darknessTier);

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        life: 0,
        maxLife: 0.3,
        color: '#e6e2d6',
      });
    }

    this.worldRenderer = new WorldSceneRenderer();
    this.crtRenderer = new AsciiCrtRenderer(mountEl);
    this.audio = new SynthAudioEngine(this.settings);
    this.canvasBounds = this.crtRenderer.canvas.getBoundingClientRect();

    this.resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      this.crtRenderer.resize(entry.contentRect.width, entry.contentRect.height);
      this.canvasBounds = this.crtRenderer.canvas.getBoundingClientRect();
    });
    this.resizeObserver.observe(mountEl);

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onWindowBlurBound = this.clearHeldInputs.bind(this);
    this.onVisibilityChangeBound = () => {
      if (document.hidden) this.clearHeldInputs();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.crtRenderer.canvas.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);

    this.seedTitleDemo();
    this.syncBodyState();
    this.emitHud();
    this.startLoop();
  }

  private seedTitleDemo(): void {
    this.enemies = [];
    this.projectiles = [];
    this.xpGems = [];
    this.relicChests = [];
    this.hazards = [];
    this.lightningArcs = [];
    this.floatingTexts = [];
    this.chunkCache.clear();
    this.playerX = 0;
    this.playerY = 0;
    this.cameraX = 0;
    this.cameraY = 0;
    this.updateVisibleProps(0, 0);
    // Add showcase graveyard landmarks near the Title Screen pan
    this.visibleProps.push(
      {
        id: 'title_shrine',
        x: 78,
        y: -18,
        kind: 'shrine',
        radius: 14,
        variant: 0,
        shrineKind: 'tome',
        shrineProgress: 0,
        shrineUsed: false,
      },
      { id: 'title_tomb_1', x: 42, y: 36, kind: 'tombstone', radius: 11, variant: 0 },
      { id: 'title_tomb_2', x: 115, y: 24, kind: 'tombstone', radius: 11, variant: 1 },
      { id: 'title_tree_1', x: 96, y: -56, kind: 'tree', radius: 15, variant: 0 },
      { id: 'title_fence_1', x: 18, y: -44, kind: 'fence', radius: 12, variant: 0 }
    );

    // Populate atmospheric wandering silhouettes for the live Title Screen pan
    const demoTypes: EnemyTypeId[] = ['ghoul', 'wisp', 'ghoul', 'archer', 'wisp', 'knight'];
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const dist = 62 + (i % 3) * 34;
      const type = demoTypes[i % demoTypes.length];
      const def = ENEMIES[type];
      this.enemies.push({
        id: this.nextEntityId++,
        type,
        x: Math.cos(angle) * dist + 40,
        y: Math.sin(angle) * dist,
        vx: 0,
        vy: 0,
        hp: def.baseHp,
        maxHp: def.baseHp,
        radius: def.radius,
        speed: def.speed * 0.4,
        facing: angle,
        hitFlash: 0,
        burnTimer: 0,
        burnDps: 0,
        frostTimer: 0,
        frostSlow: 0,
        aiState: 'move',
        aiTimer: 0,
        targetX: 0,
        targetY: 0,
        orbitDir: i % 2 === 0 ? 1 : -1,
        bossPhase: 1,
        attackCooldown: 2,
        deathTimer: 0,
        walkPhase: i * 0.7,
      });
    }
  }

  public getSaveProgress(): SaveProgress {
    return this.save;
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.applySettings(this.settings);
    this.callbacks.onSettingsChange?.(this.settings);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.updateSettings({ ...this.settings, muted: !this.settings.muted });
  }

  public setScreen(screen: GameScreenState): void {
    if (screen === 'bestiary' || screen === 'settings') {
      if (this.screen !== 'bestiary' && this.screen !== 'settings') {
        this.returnScreenBeforeSubmenu = this.screen;
      }
    }
    this.screen = screen;
    this.clearHeldInputs();
    if (screen === 'title') {
      this.audio.setAmbientActive(false);
      this.seedTitleDemo();
    } else if (screen === 'paused' || screen === 'gameover' || screen === 'victory') {
      this.audio.setAmbientActive(false);
    } else if (screen === 'playing') {
      this.audio.unlock();
      this.audio.setAmbientActive(true);
      this.canvasBounds = this.crtRenderer.canvas.getBoundingClientRect();
    }
    this.syncBodyState();
    this.emitHud();
  }

  public closeSubmenu(): void {
    this.setScreen(this.returnScreenBeforeSubmenu);
  }

  public setLoadout(hunterId: HunterId, weaponId: WeaponId, darknessTier: number): void {
    this.hunterId = hunterId;
    this.weaponId = weaponId;
    this.darknessTier = darknessTier;
    this.stats = computeBuildStats(hunterId, weaponId, [], darknessTier);
    this.emitHud();
  }

  public startRun(hunterId?: HunterId, weaponId?: WeaponId, darknessTier?: number): void {
    if (hunterId) this.hunterId = hunterId;
    if (weaponId) this.weaponId = weaponId;
    if (typeof darknessTier === 'number') this.darknessTier = darknessTier;

    this.audio.unlock();
    this.clearHeldInputs();
    (document.activeElement as HTMLElement | null)?.blur?.();

    this.ownedUpgrades = [];
    this.stats = computeBuildStats(this.hunterId, this.weaponId, [], this.darknessTier);
    this.hp = this.stats.maxHp;
    this.invulnTimer = 1.0; // Grace invulnerability at spawn
    this.ammo = this.stats.magazineSize;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldownTimer = 0;
    this.pendingBurstShots = [];
    this.shotsCounterForLightning = 0;

    this.playerX = 0;
    this.playerY = 0;
    this.cameraX = 0;
    this.cameraY = 0;
    this.aimAngle = 0;
    this.mouseWorldX = 90;
    this.mouseWorldY = 0;
    this.walkPhase = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;

    this.xp = 0;
    this.level = 1;
    this.draftChoices = [];
    this.pendingDrafts = [];
    this.runTimeElapsed = 0;
    this.endlessMode = false;

    this.kills = 0;
    this.damageDealt = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elementalProcs = 0;
    this.reloadsCompleted = 0;
    this.shrinesClaimed = 0;
    this.miniBossesSlain = 0;
    this.newlyUnlocked = [];
    this.victory = false;
    this.runSaved = false;

    this.spawnTimer = 1.6; // Approachable opening seconds
    this.miniBoss1Spawned = false;
    this.miniBoss2Spawned = false;
    this.dawnBossSpawned = false;
    this.dawnBossSlain = false;
    this.pendingDefeat = false;
    this.defeatBeatTimer = 0;

    this.chunkCache.clear();
    this.enemies = [];
    this.projectiles = [];
    this.xpGems = [];
    this.relicChests = [];
    this.hazards = [];
    this.lightningArcs = [];
    this.floatingTexts = [];
    this.scytheHitTimers.clear();
    this.wyrmHitTimers.clear();
    this.wyrm = null;
    this.ghosts = [];
    this.syncSummonsFromStats();
    this.updateVisibleProps(0, 0);

    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }

    // Spawn 3 readable opening ghouls at outer perimeter of the zoomed-out viewport
    this.spawnEnemyAtAngle('ghoul', 0.42, 275);
    this.spawnEnemyAtAngle('ghoul', -2.35, 290);
    this.spawnEnemyAtAngle('ghoul', 2.2, 315);

    this.showBanner('THE VIGIL BEGINS · SURVIVE 10:00 UNTIL DAWN', 'cyan', 3.4);
    this.screen = 'playing';
    this.audio.setAmbientActive(true);
    this.canvasBounds = this.crtRenderer.canvas.getBoundingClientRect();
    this.syncBodyState();
    this.emitHud();
  }

  public enterEndlessDawn(): void {
    this.endlessMode = true;
    this.victory = false;
    this.pendingDefeat = false;
    this.hp = Math.max(this.hp, Math.min(this.stats.maxHp, this.hp + 2));
    this.invulnTimer = 1.5;
    this.screen = 'playing';
    this.audio.setAmbientActive(true);
    this.showBanner('ENDLESS DAWN · THE NIGHT NEVER BREAKS', 'crimson', 3.5);
    this.syncBodyState();
    this.emitHud();
  }

  public selectUpgrade(upgradeId: string): void {
    if (this.screen !== 'levelup') return;
    if (!this.draftChoices.some((c) => c.id === upgradeId)) return;

    this.audio.playUiClick();
    const prevMaxHp = this.stats.maxHp;
    this.ownedUpgrades.push(upgradeId);
    this.stats = computeBuildStats(
      this.hunterId,
      this.weaponId,
      this.ownedUpgrades,
      this.darknessTier
    );

    if (this.stats.maxHp > prevMaxHp) {
      this.hp = Math.min(this.stats.maxHp, this.hp + (this.stats.maxHp - prevMaxHp));
    }
    this.ammo = Math.min(this.stats.magazineSize, Math.max(this.ammo, this.stats.magazineSize));
    this.syncSummonsFromStats();

    const chosen = this.draftChoices.find((c) => c.id === upgradeId);
    if (chosen?.tree === 'synergy') {
      this.showBanner(`SYNERGY FORGED: ${chosen.name.toUpperCase()}`, 'cyan', 3.2);
    } else if (chosen?.isRelic) {
      this.showBanner(`RELIC CLAIMED: ${chosen.name.toUpperCase()}`, 'amber', 3.2);
    }

    if (this.pendingDrafts.length > 0) {
      const nextSource = this.pendingDrafts.shift()!;
      this.openDraft(nextSource);
      return;
    }

    this.draftChoices = [];
    this.screen = 'playing';
    this.clearHeldInputs();
    this.syncBodyState();
    this.emitHud();
  }

  public resetLocalProgress(fresh: SaveProgress): void {
    this.save = fresh;
    this.callbacks.onProgressUpdate(this.save);
    this.emitHud();
  }

  private syncBodyState(): void {
    let bodyState: string = this.screen;
    if (this.screen === 'armory' || this.screen === 'bestiary' || this.screen === 'settings') {
      bodyState = this.returnScreenBeforeSubmenu === 'paused' ? 'paused' : 'title';
    } else if (this.screen === 'victory') {
      bodyState = 'gameover';
    } else if (this.screen === 'levelup') {
      bodyState = 'paused';
    }
    document.body.dataset.state = bodyState;
  }

  private clearHeldInputs(): void {
    this.keysPressed.clear();
    this.shootBufferTimer = 0;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;

    // Title Enter/Space quick start handshake
    if (this.screen === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.audio.unlock();
      this.audio.playUiClick();
      this.setScreen('armory');
      return;
    }

    // Mute shortcut works everywhere
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    // Pause toggle during active play or paused
    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing') {
        e.preventDefault();
        this.audio.playUiClick();
        this.setScreen('paused');
        return;
      }
      if (this.screen === 'paused') {
        e.preventDefault();
        this.audio.playUiClick();
        this.setScreen('playing');
        return;
      }
      if (this.screen === 'bestiary' || this.screen === 'settings' || this.screen === 'armory') {
        e.preventDefault();
        this.audio.playUiClick();
        this.closeSubmenu();
        return;
      }
    }

    // Level-Up draft inspection & confirmation is handled safely inside LevelUpModal
    if (this.screen === 'levelup') return;

    if (this.screen !== 'playing') return;

    this.keysPressed.add(code);

    if (code === 'KeyR' && !this.reloading && this.ammo < this.stats.magazineSize) {
      this.beginReload();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysPressed.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;
    this.updateMouseWorldPosition();
  }

  private handleMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return;
    this.audio.unlock();
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;
    this.updateMouseWorldPosition();

    if (this.screen === 'playing' && !this.pendingDefeat) {
      // Edge-triggered manual click-to-shoot with crisp 110ms input buffer (no auto-fire!)
      this.shootBufferTimer = 0.11;
    }
  }

  private updateMouseWorldPosition(): void {
    const rect = this.canvasBounds;
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const nx = (this.mouseClientX - rect.left) / rect.width;
    const ny = (this.mouseClientY - rect.top) / rect.height;
    this.mouseWorldX = this.cameraX + (nx - 0.5) * WORLD_BUF_W;
    this.mouseWorldY = this.cameraY + (ny - 0.5) * WORLD_BUF_H;
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      if (rawDt > 0.001) {
        this.fpsSamples = this.fpsSamples * 0.9 + (1 / rawDt) * 0.1;
      }

      this.step(dt);
      this.renderFrame();

      if (this.crtRenderer.isSoftwareWebGl) {
        this.timeoutId = window.setTimeout(() => {
          this.rafId = window.requestAnimationFrame(tick);
        }, 20);
      } else {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private step(dt: number): void {
    this.time += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerMessage = null;
      }
    }

    // Ambient live Title/Armory graveyard pan
    if (
      this.screen === 'title' ||
      this.screen === 'armory' ||
      (this.screen === 'bestiary' && this.returnScreenBeforeSubmenu === 'title') ||
      (this.screen === 'settings' && this.returnScreenBeforeSubmenu === 'title')
    ) {
      this.stepTitleDemo(dt);
      return;
    }

    if (this.screen !== 'playing') {
      return;
    }

    // Brief dramatic beat on defeat before Game Over modal
    if (this.pendingDefeat) {
      this.defeatBeatTimer -= dt;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (this.defeatBeatTimer <= 0) {
        this.finishRun(false);
      }
      return;
    }

    // Decay subtle trauma & hitstop
    this.trauma = Math.max(0, this.trauma - dt * 3.8);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt);
      return;
    }

    this.runTimeElapsed += dt;
    this.updateMouseWorldPosition();
    this.aimAngle = Math.atan2(this.mouseWorldY - this.playerY, this.mouseWorldX - this.playerX);

    // 1. Player full-speed movement (even while shooting or reloading!)
    this.stepPlayerMovement(dt);

    // 2. Reload & manual click shooting + queued Revolver Fan-the-Hammer follow-up
    this.stepWeaponsAndReload(dt);

    // 3. Interactive Eldritch Shrines
    this.stepShrines(dt);

    // 4. Wave Spawner & Timed Mini-Boss / Dawn Boss Director
    this.stepSpawnerAndBosses(dt);

    // 5. Autonomous Summons (Wraith Ghosts, Bone Wyrm, Orbiting Scythes)
    this.stepSummons(dt);

    // 6. Projectiles, Hazards, Enemies, Pickups, Visuals
    this.stepProjectiles(dt);
    this.stepHazards(dt);
    this.stepEnemies(dt);
    this.stepPickups(dt);
    this.updateParticles(dt);
    this.updateLightningArcs(dt);
    this.updateFloatingTexts(dt);

    // 7. Smooth exponential camera follow
    const camBlend = 1 - Math.exp(-8.5 * dt);
    this.cameraX += (this.playerX - this.cameraX) * camBlend;
    this.cameraY += (this.playerY - this.cameraY) * camBlend;

    // Throttled HUD snapshot push (~10Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepTitleDemo(dt: number): void {
    const orbit = this.time * 0.22;
    this.playerX = Math.cos(orbit) * 38 + 42;
    this.playerY = Math.sin(orbit * 0.7) * 26;
    this.cameraX = this.playerX - 18;
    this.cameraY = this.playerY;
    this.aimAngle = Math.sin(this.time * 0.75) * 1.1;
    this.walkPhase += dt * 0.8;

    for (const e of this.enemies) {
      e.walkPhase += dt * 0.6;
      const a = Math.atan2(e.y - this.playerY, e.x - this.playerX) + dt * 0.3 * e.orbitDir;
      const dist = Math.max(52, Math.min(130, Math.hypot(e.x - this.playerX, e.y - this.playerY)));
      e.x = this.playerX + Math.cos(a) * dist;
      e.y = this.playerY + Math.sin(a) * dist;
    }
  }

  private stepPlayerMovement(dt: number): void {
    let dx = 0;
    let dy = 0;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) dy -= 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) dy += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) dx -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      const stepDist = this.stats.moveSpeed * dt;
      this.playerX += dx * stepDist;
      this.playerY += dy * stepDist;
      this.walkPhase += stepDist * 0.09;
    }

    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 8);

    this.updateVisibleProps(this.cameraX, this.cameraY);

    // Smooth circle-slide collision against graveyard props (never snags)
    const playerR = 8;
    for (const p of this.visibleProps) {
      if (p.kind === 'shrine') continue;
      const ox = this.playerX - p.x;
      const oy = this.playerY - p.y;
      const dist = Math.hypot(ox, oy);
      const minDist = playerR + p.radius * 0.72;
      if (dist > 0.001 && dist < minDist) {
        const push = minDist - dist;
        this.playerX += (ox / dist) * push;
        this.playerY += (oy / dist) * push;
      }
    }
  }

  private stepWeaponsAndReload(dt: number): void {
    if (this.fireCooldownTimer > 0) this.fireCooldownTimer -= dt;
    if (this.shootBufferTimer > 0) this.shootBufferTimer -= dt;

    // Process queued Fan-the-Hammer burst rounds
    for (let i = this.pendingBurstShots.length - 1; i >= 0; i--) {
      this.pendingBurstShots[i].delay -= dt;
      if (this.pendingBurstShots[i].delay <= 0) {
        const shot = this.pendingBurstShots[i];
        this.pendingBurstShots.splice(i, 1);
        this.spawnWeaponVolley(shot.angle, true);
      }
    }

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.completeReload();
      }
      return;
    }

    // Trigger manual click shot if buffered and off cooldown
    if (this.shootBufferTimer > 0 && this.fireCooldownTimer <= 0) {
      if (this.ammo <= 0) {
        this.audio.playEmptyClick();
        this.shootBufferTimer = 0;
        this.beginReload();
        return;
      }
      this.shootBufferTimer = 0;
      this.fireManualShot();
    }
  }

  private fireManualShot(): void {
    this.ammo -= 1;
    this.fireCooldownTimer = this.stats.fireCooldown;
    this.muzzleFlash = 0.2;
    this.shotsFired += 1;
    this.shotsCounterForLightning += 1;

    this.audio.playShot(this.weaponId);
    this.addMicroTrauma(this.weaponId === 'scattergun' ? 0.22 : 0.12);

    this.spawnWeaponVolley(this.aimAngle, false);

    // Revolver Fan-the-Hammer mod fires a crisp follow-up shot
    if (this.stats.fanBurstExtra > 0) {
      for (let i = 0; i < this.stats.fanBurstExtra; i++) {
        this.pendingBurstShots.push({
          delay: 0.065 * (i + 1),
          angle: this.aimAngle + (Math.random() - 0.5) * 0.06,
        });
      }
    }

    // Tempest / Sable every-N-shots lightning strike
    if (
      this.stats.lightningEveryNShots > 0 &&
      this.shotsCounterForLightning % this.stats.lightningEveryNShots === 0
    ) {
      this.triggerChainLightning(this.playerX, this.playerY, this.stats.lightningDamage, this.stats.lightningChains);
    }

    // Auto-start reload when magazine hits 0
    if (this.ammo <= 0) {
      this.beginReload();
    }

    this.emitHud();
  }

  private spawnWeaponVolley(baseAngle: number, isBonusShot: boolean): void {
    const pellets = isBonusShot ? 1 : this.stats.pellets;
    const isBloodRound = this.stats.bloodChamberBonus > 0 && this.ammo < 2;

    for (let i = 0; i < pellets; i++) {
      let spreadOffset = 0;
      if (pellets > 1) {
        const frac = i / (pellets - 1) - 0.5;
        spreadOffset = frac * this.stats.spreadRad + (Math.random() - 0.5) * 0.04;
      } else {
        spreadOffset = (Math.random() - 0.5) * this.stats.spreadRad;
      }

      const angle = baseAngle + spreadOffset;
      const isCrit = Math.random() < this.stats.critChance || isBloodRound;
      let dmg = this.stats.damage;
      if (isCrit) {
        dmg *= this.stats.critMult + (isBloodRound ? this.stats.bloodChamberBonus : 0);
      }

      const muzzleX = this.playerX + Math.cos(angle) * 14;
      const muzzleY = this.playerY + Math.sin(angle) * 14;

      this.projectiles.push({
        id: this.nextEntityId++,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * this.stats.projectileSpeed,
        vy: Math.sin(angle) * this.stats.projectileSpeed,
        damage: dmg,
        radius: this.weaponId === 'crossbow' ? 3.4 : isCrit ? 3.1 : 2.5,
        life: 1.15,
        maxLife: 1.15,
        pierceLeft: this.stats.pierce,
        bouncesLeft: this.stats.ricochetBounces,
        knockback: this.stats.knockback,
        isEnemy: false,
        color: isBloodRound
          ? '#ff4d67'
          : isCrit
            ? '#ffcf56'
            : this.weaponId === 'crossbow'
              ? '#88f2ff'
              : '#f5f0e1',
        isCrit,
        isChainBolt: this.stats.chainBoltRadius > 0,
        hitIds: new Set<number>(),
      });
    }

    // Muzzle spark particles
    for (let i = 0; i < 4; i++) {
      const a = baseAngle + (Math.random() - 0.5) * 0.5;
      const spd = 65 + Math.random() * 85;
      this.spawnParticle(
        this.playerX + Math.cos(baseAngle) * 14,
        this.playerY + Math.sin(baseAngle) * 14,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        2,
        0.16,
        '#ffcf56'
      );
    }
  }

  private beginReload(): void {
    if (this.reloading) return;
    this.reloading = true;
    this.reloadTimer = this.stats.reloadTime;
    this.audio.playReloadStart();
    this.emitHud();
  }

  private completeReload(): void {
    this.reloading = false;
    this.reloadTimer = 0;
    this.ammo = this.stats.magazineSize;
    this.reloadsCompleted += 1;
    this.audio.playReloadComplete();

    // Reload Ritual: Cinder Nova Blast
    if (this.stats.reloadNovaDamage > 0 || this.stats.reloadKnockbackPulse) {
      const rad = this.stats.reloadNovaRadius;
      this.hazards.push({
        id: this.nextEntityId++,
        x: this.playerX,
        y: this.playerY,
        radius: rad,
        life: 0.26,
        maxLife: 0.26,
        kind: 'fire',
        damage: 0,
        isEnemy: false,
      });
      for (const e of this.enemies) {
        if (e.aiState === 'dying') continue;
        const dist = Math.hypot(e.x - this.playerX, e.y - this.playerY);
        if (dist <= rad + e.radius) {
          if (this.stats.reloadNovaDamage > 0) {
            this.damageEnemy(e, this.stats.reloadNovaDamage, true, '#ff5c72', 140);
          } else {
            const ang = Math.atan2(e.y - this.playerY, e.x - this.playerX);
            e.vx += Math.cos(ang) * 180;
            e.vy += Math.sin(ang) * 180;
          }
        }
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        this.spawnParticle(
          this.playerX,
          this.playerY,
          Math.cos(a) * 145,
          Math.sin(a) * 145,
          3,
          0.32,
          '#ff5c72'
        );
      }
    }

    // Reload Ritual / Scattergun Shell-Nova: Radial Bullet Storm
    if (this.stats.reloadBulletStormCount > 0) {
      const count = this.stats.reloadBulletStormCount;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + this.aimAngle;
        this.projectiles.push({
          id: this.nextEntityId++,
          x: this.playerX + Math.cos(a) * 10,
          y: this.playerY + Math.sin(a) * 10,
          vx: Math.cos(a) * this.stats.projectileSpeed * 0.9,
          vy: Math.sin(a) * this.stats.projectileSpeed * 0.9,
          damage: this.stats.damage * 0.85,
          radius: 2.6,
          life: 0.85,
          maxLife: 0.85,
          pierceLeft: 1,
          bouncesLeft: 0,
          knockback: 60,
          isEnemy: false,
          color: '#ff6d82',
          isCrit: false,
          hitIds: new Set<number>(),
        });
      }
    }

    // Stormfront Reload cross-tree synergy: Lightning barrage on reload
    if (this.stats.reloadLightningArcs > 0) {
      this.triggerChainLightning(
        this.playerX,
        this.playerY,
        Math.max(32, this.stats.lightningDamage),
        this.stats.reloadLightningArcs
      );
    }

    this.emitHud();
  }

  private stepShrines(dt: number): void {
    this.activeShrineProgress = null;
    this.activeShrineLabel = null;

    for (const p of this.visibleProps) {
      if (p.kind !== 'shrine' || p.shrineUsed) continue;
      const dist = Math.hypot(this.playerX - p.x, this.playerY - p.y);
      if (dist <= 36) {
        p.shrineProgress = Math.min(1, (p.shrineProgress ?? 0) + dt / 2.6);
        this.activeShrineProgress = p.shrineProgress;
        this.activeShrineLabel =
          p.shrineKind === 'vitality'
            ? 'SHRINE OF VITALITY'
            : p.shrineKind === 'magnet'
              ? 'SHRINE OF SOULS'
              : 'SHRINE OF FORBIDDEN TOMES';

        if (p.shrineProgress >= 1) {
          p.shrineUsed = true;
          this.shrinesClaimed += 1;
          this.audio.playShrineActivate();
          for (let i = 0; i < 18; i++) {
            const a = (i / 18) * Math.PI * 2;
            this.spawnParticle(p.x, p.y, Math.cos(a) * 110, Math.sin(a) * 110, 3, 0.4, '#38d9e8');
          }

          if (p.shrineKind === 'vitality') {
            this.hp = Math.min(this.stats.maxHp, this.hp + 1);
            this.showBanner('SHRINE BOON: +1 VITALITY RESTORED', 'cyan', 2.8);
          } else if (p.shrineKind === 'magnet') {
            for (const g of this.xpGems) g.magnetized = true;
            this.showBanner('SHRINE BOON: ALL GRAVEYARD SOULS DRAWN', 'cyan', 2.8);
          } else {
            this.showBanner('SHRINE BOON: ANCIENT TOME UNSEALED', 'amber', 2.8);
            this.queueOrOpenDraft('levelup');
          }
          this.emitHud();
        }
      } else if ((p.shrineProgress ?? 0) > 0) {
        p.shrineProgress = Math.max(0, (p.shrineProgress ?? 0) - dt * 0.4);
      }
    }
  }

  private stepSpawnerAndBosses(dt: number): void {
    // Timed Mini-Boss 1 (3:00), Mini-Boss 2 (6:30), Dawn Boss (10:00)
    if (!this.miniBoss1Spawned && this.runTimeElapsed >= MINI_BOSS_1_TIME) {
      this.miniBoss1Spawned = true;
      this.spawnBoss('boss_bellkeeper', 'THE BELL-KEEPER TOLLS FROM THE DARK');
    }
    if (!this.miniBoss2Spawned && this.runTimeElapsed >= MINI_BOSS_2_TIME) {
      this.miniBoss2Spawned = true;
      this.spawnBoss('boss_weaver', 'THE OSSUARY WEAVER DESCENDS');
    }
    if (!this.dawnBossSpawned && this.runTimeElapsed >= DAWN_BOSS_TIME) {
      this.dawnBossSpawned = true;
      this.spawnBoss('boss_dawn', 'FINAL SEAL: WARDEN OF THE PALE DAWN');
    }

    const wave = getWaveParameters(this.runTimeElapsed, this.darknessTier, this.endlessMode);
    this.spawnTimer -= dt;
    const activeNonDying = this.enemies.reduce((acc, e) => acc + (e.aiState !== 'dying' ? 1 : 0), 0);

    if (this.spawnTimer <= 0 && activeNonDying < wave.maxEnemies) {
      this.spawnTimer = wave.spawnInterval;
      const baseAngle = Math.random() * Math.PI * 2;
      const toSpawn = Math.min(wave.packCount, wave.maxEnemies - activeNonDying);
      const packType = pickWeightedEnemy(wave.weights);
      for (let p = 0; p < toSpawn; p++) {
        const type = p === 0 ? packType : pickWeightedEnemy(wave.weights);
        const angleOffset = (p - (toSpawn - 1) * 0.5) * 0.24 + (Math.random() - 0.5) * 0.08;
        this.spawnEnemyAtAngle(
          type,
          baseAngle + angleOffset,
          375 + Math.random() * 65 + p * 14,
          wave.hpScale,
          wave.speedScale
        );
      }
    }
  }

  private spawnBoss(type: EnemyTypeId, banner: string): void {
    const darkness = getDarknessTier(this.darknessTier);
    const angle = this.aimAngle + Math.PI * 0.25;
    this.spawnEnemyAtAngle(type, angle, 330, darkness.bossHpMult, darkness.extraBossSpeed);
    this.audio.playBossSpawn();
    this.showBanner(banner, 'crimson', 4.0);
    this.emitHud();
  }

  private spawnEnemyAtAngle(
    type: EnemyTypeId,
    angle: number,
    dist: number,
    hpScale = 1,
    speedScale = 1
  ): void {
    const def = ENEMIES[type];
    const x = this.playerX + Math.cos(angle) * dist;
    const y = this.playerY + Math.sin(angle) * dist;
    const maxHp = Math.round(def.baseHp * hpScale);

    this.markBestiarySeen(type);
    this.enemies.push({
      id: this.nextEntityId++,
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius: def.radius,
      speed: def.speed * speedScale,
      facing: angle + Math.PI,
      hitFlash: 0,
      burnTimer: 0,
      burnDps: 0,
      frostTimer: 0,
      frostSlow: 0,
      aiState: 'move',
      aiTimer: 0,
      targetX: this.playerX,
      targetY: this.playerY,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      bossPhase: 1,
      attackCooldown: def.isBoss ? 2.2 : 1.4 + Math.random() * 1.4,
      deathTimer: 0,
      walkPhase: Math.random() * 6,
    });
  }

  private syncSummonsFromStats(): void {
    while (this.ghosts.length < this.stats.ghostCount) {
      this.ghosts.push({
        angle: (this.ghosts.length / Math.max(1, this.stats.ghostCount)) * Math.PI * 2,
        x: this.playerX,
        y: this.playerY,
        cooldown: 0.4,
      });
    }
    if (this.stats.wyrmActive && !this.wyrm) {
      const segments: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < 8; i++) {
        segments.push({ x: this.playerX - i * 8, y: this.playerY });
      }
      this.wyrm = {
        x: this.playerX,
        y: this.playerY,
        vx: 110,
        vy: 0,
        segments,
        breathCooldown: 2.0,
      };
    }
  }

  private stepSummons(dt: number): void {
    // 1. Orbiting Reaper Scythes
    if (this.stats.scytheCount > 0) {
      this.scytheAngle += dt * 3.4;
      for (const [id, timer] of this.scytheHitTimers) {
        if (timer - dt <= 0) this.scytheHitTimers.delete(id);
        else this.scytheHitTimers.set(id, timer - dt);
      }

      for (let i = 0; i < this.stats.scytheCount; i++) {
        const a = this.scytheAngle + (i / this.stats.scytheCount) * Math.PI * 2;
        const sx = this.playerX + Math.cos(a) * this.stats.scytheRadius;
        const sy = this.playerY + Math.sin(a) * this.stats.scytheRadius;

        for (const e of this.enemies) {
          if (e.aiState === 'dying' || this.scytheHitTimers.has(e.id)) continue;
          if (Math.hypot(e.x - sx, e.y - sy) <= e.radius + 11) {
            this.scytheHitTimers.set(e.id, 0.35);
            this.damageEnemy(
              e,
              this.stats.scytheDamage,
              false,
              this.stats.scytheChills ? '#38d9e8' : '#ff5c72',
              75
            );
            if (this.stats.scytheChills) {
              this.applyFrost(e);
            }
          }
        }
      }
    }

    // 2. Wraith Ghost Familiars
    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      g.angle += dt * 1.9;
      const orbitAngle = g.angle + (i / Math.max(1, this.ghosts.length)) * Math.PI * 2;
      g.x = this.playerX + Math.cos(orbitAngle) * 28;
      g.y = this.playerY + Math.sin(orbitAngle) * 28;
      g.cooldown -= dt * this.stats.ghostFireRate;

      if (g.cooldown <= 0) {
        const target = this.findNearestEnemy(g.x, g.y, 190);
        if (target) {
          g.cooldown = 0.78;
          const baseAng = Math.atan2(target.y - g.y, target.x - g.x);
          const volley = this.stats.spectralVolley ? [-0.1, 0.1] : [0];
          for (const offset of volley) {
            const ang = baseAng + offset;
            const isCrit = this.stats.spectralVolley && Math.random() < this.stats.critChance;
            this.projectiles.push({
              id: this.nextEntityId++,
              x: g.x,
              y: g.y,
              vx: Math.cos(ang) * 320,
              vy: Math.sin(ang) * 320,
              damage: this.stats.ghostDamage * (isCrit ? this.stats.critMult : 1),
              radius: 2.3,
              life: 0.9,
              maxLife: 0.9,
              pierceLeft: this.ownedUpgrades.includes('wraith_3') ? 1 : 0,
              bouncesLeft: 0,
              knockback: 35,
              isEnemy: false,
              color: '#6cf0ff',
              isCrit,
              hitIds: new Set<number>(),
            });
          }
        } else {
          g.cooldown = 0.25;
        }
      }
    }

    // 3. Roaming Bone Wyrm Dragon
    if (this.wyrm) {
      for (const [id, timer] of this.wyrmHitTimers) {
        if (timer - dt <= 0) this.wyrmHitTimers.delete(id);
        else this.wyrmHitTimers.set(id, timer - dt);
      }

      const target = this.findNearestEnemy(this.wyrm.x, this.wyrm.y, 260);
      const goalX = target ? target.x : this.playerX + Math.cos(this.time * 1.6) * 68;
      const goalY = target ? target.y : this.playerY + Math.sin(this.time * 1.6) * 68;
      const desiredAngle = Math.atan2(goalY - this.wyrm.y, goalX - this.wyrm.x);
      const speed = 152;
      this.wyrm.vx += (Math.cos(desiredAngle) * speed - this.wyrm.vx) * Math.min(1, dt * 4.5);
      this.wyrm.vy += (Math.sin(desiredAngle) * speed - this.wyrm.vy) * Math.min(1, dt * 4.5);
      this.wyrm.x += this.wyrm.vx * dt;
      this.wyrm.y += this.wyrm.vy * dt;

      // Update trailing skeletal segments
      this.wyrm.segments[0].x = this.wyrm.x;
      this.wyrm.segments[0].y = this.wyrm.y;
      for (let i = 1; i < this.wyrm.segments.length; i++) {
        const prev = this.wyrm.segments[i - 1];
        const seg = this.wyrm.segments[i];
        const dx = prev.x - seg.x;
        const dy = prev.y - seg.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 7.5) {
          seg.x = prev.x - (dx / dist) * 7.5;
          seg.y = prev.y - (dy / dist) * 7.5;
        }
      }

      // Contact damage
      for (const e of this.enemies) {
        if (e.aiState === 'dying' || this.wyrmHitTimers.has(e.id)) continue;
        if (Math.hypot(e.x - this.wyrm.x, e.y - this.wyrm.y) <= e.radius + 11) {
          this.wyrmHitTimers.set(e.id, 0.45);
          this.damageEnemy(e, this.stats.wyrmDamage, false, '#f5a623', 60);
          if (this.ownedUpgrades.includes('syn_ashenwyrm')) {
            this.applyBurn(e);
          }
        }
      }

      // Fireball breath
      if (this.stats.wyrmBreathesFire) {
        this.wyrm.breathCooldown -= dt;
        if (this.wyrm.breathCooldown <= 0 && target) {
          this.wyrm.breathCooldown = this.ownedUpgrades.includes('wyrm_3') ? 1.4 : 2.2;
          const ang = Math.atan2(target.y - this.wyrm.y, target.x - this.wyrm.x);
          this.projectiles.push({
            id: this.nextEntityId++,
            x: this.wyrm.x,
            y: this.wyrm.y,
            vx: Math.cos(ang) * 240,
            vy: Math.sin(ang) * 240,
            damage: this.stats.wyrmDamage * 0.9,
            radius: 4.5,
            life: 1.0,
            maxLife: 1.0,
            pierceLeft: 2,
            bouncesLeft: 0,
            knockback: 45,
            isEnemy: false,
            color: '#ff9d2e',
            isCrit: false,
            hitIds: new Set<number>(),
          });
        }
      }
    }
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.isEnemy) {
        if (Math.hypot(p.x - this.playerX, p.y - this.playerY) <= p.radius + 7) {
          this.hurtPlayer(1);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      let consumed = false;
      for (const e of this.enemies) {
        if (e.aiState === 'dying' || p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius + 1.5) {
          p.hitIds.add(e.id);
          this.shotsHit += 1;

          const def = ENEMIES[e.type];
          const execMult =
            this.stats.executionerBonus > 0 && (def.isBoss || e.type === 'knight')
              ? 1 + this.stats.executionerBonus
              : 1;

          this.damageEnemy(e, p.damage * execMult, p.isCrit, p.color, p.knockback);

          // Elemental Procs
          if (this.stats.burnChance > 0 && Math.random() < this.stats.burnChance) {
            this.applyBurn(e);
          }
          if (this.stats.frostChance > 0 && Math.random() < this.stats.frostChance) {
            this.applyFrost(e);
          }

          // Crossbow Chain-Bolt lash
          if (p.isChainBolt && this.stats.chainBoltRadius > 0) {
            const chainTarget = this.findNearestEnemy(e.x, e.y, this.stats.chainBoltRadius, e.id);
            if (chainTarget) {
              this.lightningArcs.push({
                x1: e.x,
                y1: e.y,
                x2: chainTarget.x,
                y2: chainTarget.y,
                life: 0.16,
                maxLife: 0.16,
                color: '#38d9e8',
              });
              this.damageEnemy(chainTarget, p.damage * 0.55, false, '#38d9e8', 30);
            }
          }

          // Ricochet or Pierce
          if (p.bouncesLeft > 0) {
            const bounceTarget = this.findNearestEnemy(e.x, e.y, 130, e.id);
            if (bounceTarget) {
              p.bouncesLeft -= 1;
              const spd = Math.hypot(p.vx, p.vy);
              const ang = Math.atan2(bounceTarget.y - p.y, bounceTarget.x - p.x);
              p.vx = Math.cos(ang) * spd;
              p.vy = Math.sin(ang) * spd;
              continue;
            }
          }

          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
          } else {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private stepHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;

      // Transition telegraphs into active lethal hazards
      if (h.life <= 0) {
        if (h.kind === 'ring_telegraph') {
          h.kind = 'ring_active';
          h.life = 0.25;
          h.maxLife = 0.25;
          this.audio.playElemental('burn');
          continue;
        }
        if (h.kind === 'beam_telegraph') {
          h.kind = 'beam_active';
          h.life = 0.36;
          h.maxLife = 0.36;
          this.audio.playElemental('lightning');
          continue;
        }
        this.hazards.splice(i, 1);
        continue;
      }

      if (!h.isEnemy || h.hitPlayer) continue;

      if (h.kind === 'toxic' || h.kind === 'ring_active') {
        const dist = Math.hypot(this.playerX - h.x, this.playerY - h.y);
        if (dist <= h.radius + 4) {
          this.hurtPlayer(1);
          h.hitPlayer = true;
        }
      } else if (h.kind === 'beam_active') {
        const angle = h.angle ?? 0;
        const len = h.length ?? 220;
        const dx = this.playerX - h.x;
        const dy = this.playerY - h.y;
        const along = dx * Math.cos(angle) + dy * Math.sin(angle);
        const perp = Math.abs(-dx * Math.sin(angle) + dy * Math.cos(angle));
        if (along >= 0 && along <= len && perp <= 10) {
          this.hurtPlayer(1);
          h.hitPlayer = true;
        }
      }
    }
  }

  private stepEnemies(dt: number): void {
    // Crowd attack token pool (max 4 simultaneous ranged/charger windups)
    let activeAttackers = this.enemies.reduce(
      (acc, e) => acc + (e.aiState === 'windup' || e.aiState === 'attack' ? 1 : 0),
      0
    );

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const def = ENEMIES[e.type];

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      // KO dissolve transition (0.3s)
      if (e.aiState === 'dying') {
        e.deathTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.exp(-8 * dt);
        e.vy *= Math.exp(-8 * dt);
        if (e.deathTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Elemental Burn DoT & Frost Slow
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= e.burnDps * dt;
        this.damageDealt += e.burnDps * dt;
        if (e.hp <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      const speedMult = e.frostTimer > 0 ? Math.max(0.25, 1 - e.frostSlow) : 1;
      if (e.frostTimer > 0) e.frostTimer -= dt;

      const dx = this.playerX - e.x;
      const dy = this.playerY - e.y;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const dirX = dx / dist;
      const dirY = dy / dist;
      e.facing = Math.atan2(dy, dx);
      e.attackCooldown -= dt;

      // Despawn far-away non-boss stragglers so active arena stays dense
      if (!def.isBoss && dist > 820) {
        this.enemies.splice(i, 1);
        continue;
      }

      // Distinct AI movement & attack policies per archetype
      if (e.type === 'ghoul' || e.type === 'knight') {
        const spd = e.speed * speedMult;
        e.x += (dirX * spd + e.vx) * dt;
        e.y += (dirY * spd + e.vy) * dt;
        e.walkPhase += dt * (spd / 45);
      } else if (e.type === 'wisp') {
        // Flanking orbiter: circles around ~85px radius, then darts inward
        const tangentX = -dirY * e.orbitDir;
        const tangentY = dirX * e.orbitDir;
        const radialWeight = dist > 92 ? 0.92 : dist < 52 ? -0.25 : 0.34;
        const spd = e.speed * speedMult;
        e.x += ((dirX * radialWeight + tangentX * 0.8) * spd + e.vx) * dt;
        e.y += ((dirY * radialWeight + tangentY * 0.8) * spd + e.vy) * dt;
        e.walkPhase += dt * 1.5;
      } else if (e.type === 'archer') {
        // Ranged kiter with 0.55s telegraphed aim line
        if (e.aiState === 'windup') {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            const ang = Math.atan2(e.targetY - e.y, e.targetX - e.x);
            this.projectiles.push({
              id: this.nextEntityId++,
              x: e.x,
              y: e.y,
              vx: Math.cos(ang) * 225,
              vy: Math.sin(ang) * 225,
              damage: 1,
              radius: 3.4,
              life: 1.9,
              maxLife: 1.9,
              pierceLeft: 0,
              bouncesLeft: 0,
              knockback: 0,
              isEnemy: true,
              color: '#ff4d67',
              isCrit: false,
              hitIds: new Set<number>(),
            });
            e.aiState = 'move';
            e.attackCooldown = 2.05;
          }
        } else {
          const desired = dist < 105 ? -0.75 : dist > 175 ? 0.95 : 0.15;
          const spd = e.speed * speedMult;
          e.x += (dirX * desired * spd + e.vx) * dt;
          e.y += (dirY * desired * spd + e.vy) * dt;
          e.walkPhase += dt;
          if (e.attackCooldown <= 0 && dist < 245 && activeAttackers < 6) {
            e.aiState = 'windup';
            e.aiTimer = 0.55;
            e.targetX = this.playerX;
            e.targetY = this.playerY;
            activeAttackers++;
          }
        }
      } else if (e.type === 'hound') {
        // Line-of-sight charger with visible crouch lunge line
        if (e.aiState === 'windup') {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            const ang = Math.atan2(e.targetY - e.y, e.targetX - e.x);
            e.vx = Math.cos(ang) * 290;
            e.vy = Math.sin(ang) * 290;
            e.aiState = 'attack';
            e.aiTimer = 0.44;
          }
        } else if (e.aiState === 'attack') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.aiState = 'move';
            e.attackCooldown = 1.9;
          }
        } else {
          const spd = e.speed * speedMult;
          e.x += (dirX * spd + e.vx) * dt;
          e.y += (dirY * spd + e.vy) * dt;
          e.walkPhase += dt * 1.75;
          if (e.attackCooldown <= 0 && dist < 170 && activeAttackers < 6) {
            e.aiState = 'windup';
            e.aiTimer = 0.45;
            e.targetX = this.playerX + dirX * 32;
            e.targetY = this.playerY + dirY * 32;
            activeAttackers++;
          }
        }
      } else if (e.type === 'censer') {
        // Area-denial toxic mist caster
        const spd = e.speed * speedMult;
        e.x += (dirX * (dist > 120 ? 1 : -0.3) * spd + e.vx) * dt;
        e.y += (dirY * (dist > 120 ? 1 : -0.3) * spd + e.vy) * dt;
        e.walkPhase += dt * 0.9;
        if (e.attackCooldown <= 0 && dist < 215) {
          e.attackCooldown = 3.1;
          this.hazards.push({
            id: this.nextEntityId++,
            x: this.playerX + (Math.random() - 0.5) * 30,
            y: this.playerY + (Math.random() - 0.5) * 30,
            radius: 28,
            life: 3.8,
            maxLife: 3.8,
            kind: 'toxic',
            damage: 1,
            isEnemy: true,
          });
        }
      } else if (def.isBoss) {
        this.stepBossBehavior(e, dt, dirX, dirY, dist, speedMult);
      }

      // Decay knockback velocity
      e.vx *= Math.exp(-9 * dt);
      e.vy *= Math.exp(-9 * dt);

      // Soft separation between enemies so swarms read cleanly
      if (i > 0) {
        const other = this.enemies[i - 1];
        if (other && other.aiState !== 'dying') {
          const sx = e.x - other.x;
          const sy = e.y - other.y;
          const sd = Math.hypot(sx, sy);
          const minSep = e.radius + other.radius;
          if (sd > 0.01 && sd < minSep) {
            const push = (minSep - sd) * 0.3;
            e.x += (sx / sd) * push;
            e.y += (sy / sd) * push;
          }
        }
      }

      // Contact damage to player
      if (Math.hypot(this.playerX - e.x, this.playerY - e.y) <= e.radius + 7) {
        this.hurtPlayer(1);
      }
    }
  }

  private stepBossBehavior(
    e: EnemyEntity,
    dt: number,
    dirX: number,
    dirY: number,
    dist: number,
    speedMult: number
  ): void {
    const hpRatio = e.hp / e.maxHp;
    if (e.type === 'boss_dawn') {
      const nextPhase = hpRatio < 0.34 ? 3 : hpRatio < 0.67 ? 2 : 1;
      if (nextPhase !== e.bossPhase) {
        e.bossPhase = nextPhase;
        this.hitstopTimer = 0.05;
        this.showBanner(`WARDEN OF THE PALE DAWN · PHASE ${nextPhase}`, 'crimson', 2.8);
      }
    }

    const spd = e.speed * speedMult * (e.bossPhase === 3 ? 1.2 : 1);
    if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) {
        e.aiState = 'move';
        this.executeBossAttack(e);
      }
      return;
    }

    e.x += (dirX * (dist > 70 ? 0.85 : 0.25) * spd + e.vx) * dt;
    e.y += (dirY * (dist > 70 ? 0.85 : 0.25) * spd + e.vy) * dt;
    e.walkPhase += dt;

    if (e.attackCooldown <= 0) {
      e.aiState = 'windup';
      e.aiTimer = 0.55;
      e.attackCooldown = e.type === 'boss_dawn' ? 2.6 - e.bossPhase * 0.35 : 3.0;
    }
  }

  private executeBossAttack(e: EnemyEntity): void {
    if (e.type === 'boss_bellkeeper') {
      // Expanding telegraphed shockwave ring + 2 wisps
      this.hazards.push({
        id: this.nextEntityId++,
        x: e.x,
        y: e.y,
        radius: 68,
        life: 0.72,
        maxLife: 0.72,
        kind: 'ring_telegraph',
        damage: 1,
        isEnemy: true,
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + this.time;
        this.spawnEnemyBullet(e.x, e.y, a, 145);
      }
    } else if (e.type === 'boss_weaver') {
      // Cross laser telegraphs + radial bone needles
      const base = Math.atan2(this.playerY - e.y, this.playerX - e.x);
      for (let i = 0; i < 4; i++) {
        this.hazards.push({
          id: this.nextEntityId++,
          x: e.x,
          y: e.y,
          radius: 10,
          life: 0.75,
          maxLife: 0.75,
          kind: 'beam_telegraph',
          angle: base + (i * Math.PI) / 2,
          length: 230,
          damage: 1,
          isEnemy: true,
        });
      }
    } else if (e.type === 'boss_dawn') {
      // 3-phase finale: Spiral bullet curtain + Phase 2 beams + Phase 3 dash
      const count = 10 + e.bossPhase * 4;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + this.time * 1.4;
        this.spawnEnemyBullet(e.x, e.y, a, 150 + e.bossPhase * 15);
      }
      if (e.bossPhase >= 2) {
        const aim = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        this.hazards.push({
          id: this.nextEntityId++,
          x: e.x,
          y: e.y,
          radius: 10,
          life: 0.7,
          maxLife: 0.7,
          kind: 'beam_telegraph',
          angle: aim,
          length: 260,
          damage: 1,
          isEnemy: true,
        });
      }
      if (e.bossPhase >= 3) {
        const aim = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        e.vx = Math.cos(aim) * 210;
        e.vy = Math.sin(aim) * 210;
      }
    }
  }

  private spawnEnemyBullet(x: number, y: number, angle: number, speed: number): void {
    this.projectiles.push({
      id: this.nextEntityId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage: 1,
      radius: 3.4,
      life: 2.4,
      maxLife: 2.4,
      pierceLeft: 0,
      bouncesLeft: 0,
      knockback: 0,
      isEnemy: true,
      color: '#ff4d67',
      isCrit: false,
      hitIds: new Set<number>(),
    });
  }

  private damageEnemy(
    e: EnemyEntity,
    amount: number,
    isCrit: boolean,
    color: string,
    knockback: number
  ): void {
    if (e.aiState === 'dying') return;
    const def = ENEMIES[e.type];
    const dmg = Math.max(1, Math.round(amount));
    e.hp -= dmg;
    e.hitFlash = 0.08;
    this.damageDealt += dmg;

    // Frostfire Cataclysm cross-tree synergy detonation!
    if (this.stats.frostfireShatter && e.burnTimer > 0 && e.frostTimer > 0) {
      e.burnTimer = 0;
      e.frostTimer = 0;
      this.elementalProcs += 1;
      this.audio.playElemental('burn');
      this.spawnFloatingText(e.x, e.y - 14, 'FROSTFIRE!', '#a778ff');
      for (const other of this.enemies) {
        if (other.aiState === 'dying') continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 72) {
          other.hp -= 75;
          other.hitFlash = 0.1;
          this.damageDealt += 75;
          if (other.hp <= 0) this.killEnemy(other);
        }
      }
    }

    const kbResist = def.isBoss ? 0.1 : e.type === 'knight' ? 0.35 : 1.0;
    const ang = Math.atan2(e.y - this.playerY, e.x - this.playerX);
    e.vx += Math.cos(ang) * knockback * kbResist;
    e.vy += Math.sin(ang) * knockback * kbResist;

    this.audio.playHit(isCrit);
    this.spawnFloatingText(
      e.x + (Math.random() - 0.5) * 10,
      e.y - e.radius - 4,
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? '#ffcf56' : color
    );

    for (let i = 0; i < (isCrit ? 7 : 4); i++) {
      const pa = ang + (Math.random() - 0.5) * 1.1;
      const spd = 40 + Math.random() * 75;
      this.spawnParticle(e.x, e.y, Math.cos(pa) * spd, Math.sin(pa) * spd, 2.2, 0.24, color);
    }

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private applyBurn(e: EnemyEntity): void {
    if (e.burnTimer <= 0) this.elementalProcs += 1;
    e.burnTimer = Math.max(e.burnTimer, this.stats.burnDuration);
    e.burnDps = Math.max(e.burnDps, this.stats.burnDps || 12);
  }

  private applyFrost(e: EnemyEntity): void {
    if (e.frostTimer <= 0) this.elementalProcs += 1;
    e.frostTimer = Math.max(e.frostTimer, this.stats.frostDuration);
    e.frostSlow = Math.max(e.frostSlow, this.stats.frostSlow);
  }

  private triggerChainLightning(
    originX: number,
    originY: number,
    damage: number,
    maxChains: number
  ): void {
    const visited = new Set<number>();
    let cx = originX;
    let cy = originY;
    let struckAny = false;

    for (let hop = 0; hop < maxChains; hop++) {
      let best: EnemyEntity | null = null;
      let bestDist = 170;
      for (const e of this.enemies) {
        if (e.aiState === 'dying' || visited.has(e.id)) continue;
        const d = Math.hypot(e.x - cx, e.y - cy);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (!best) break;
      struckAny = true;
      visited.add(best.id);
      this.elementalProcs += 1;
      this.lightningArcs.push({
        x1: cx,
        y1: cy,
        x2: best.x,
        y2: best.y,
        life: 0.2,
        maxLife: 0.2,
        color: '#a778ff',
      });
      this.damageEnemy(best, damage, false, '#a778ff', 40);
      cx = best.x;
      cy = best.y;
    }

    if (struckAny) {
      this.audio.playElemental('lightning');
    }
  }

  private killEnemy(e: EnemyEntity): void {
    if (e.aiState === 'dying') return;
    const def = ENEMIES[e.type];
    e.aiState = 'dying';
    e.deathTimer = 0.28;
    this.kills += 1;
    this.recordBestiaryKill(e.type);
    this.audio.playKill();

    // Crematorium Ash burn detonation on death
    if (this.stats.burnExplodeOnDeath && e.burnTimer > 0) {
      this.audio.playElemental('burn');
      for (const other of this.enemies) {
        if (other.id === e.id || other.aiState === 'dying') continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 58) {
          this.damageEnemy(other, 32, false, '#f5a623', 40);
          this.applyBurn(other);
        }
      }
    }

    // Hoarfrost Shatter burst on death
    if (this.stats.frostShatterDamage > 0 && e.frostTimer > 0) {
      this.audio.playElemental('frost');
      for (const other of this.enemies) {
        if (other.id === e.id || other.aiState === 'dying') continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 62) {
          this.damageEnemy(other, this.stats.frostShatterDamage, false, '#38d9e8', 45);
        }
      }
    }

    // Burst ASCII particles
    const burst = def.isBoss ? 24 : 10;
    for (let i = 0; i < burst; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * 110;
      this.spawnParticle(
        e.x,
        e.y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        def.isBoss ? 3.5 : 2.2,
        0.35,
        def.isBoss ? '#ff5c72' : def.color
      );
    }

    // Drop Soul XP Gems
    this.xpGems.push({
      id: this.nextEntityId++,
      x: e.x,
      y: e.y,
      value: def.xpValue,
      magnetized: false,
      pulse: Math.random() * 6,
    });

    // Mini-Boss drops Relic Tome Chest; Dawn Boss triggers Victory!
    if (e.type === 'boss_bellkeeper' || e.type === 'boss_weaver') {
      this.miniBossesSlain += 1;
      this.hitstopTimer = 0.06;
      this.relicChests.push({
        id: this.nextEntityId++,
        x: e.x,
        y: e.y,
        pulse: 0,
        sourceBoss: def.name,
      });
      this.showBanner(`${def.name.toUpperCase()} SLAIN · CLAIM THE RELIC TOME`, 'amber', 4.0);
    } else if (e.type === 'boss_dawn' && !this.dawnBossSlain) {
      this.dawnBossSlain = true;
      this.hitstopTimer = 0.08;
      this.finishRun(true);
    }
  }

  private stepPickups(dt: number): void {
    // XP Gems
    for (let i = this.xpGems.length - 1; i >= 0; i--) {
      const g = this.xpGems[i];
      const dist = Math.hypot(this.playerX - g.x, this.playerY - g.y);
      if (dist <= this.stats.pickupRadius) {
        g.magnetized = true;
      }
      if (g.magnetized) {
        const ang = Math.atan2(this.playerY - g.y, this.playerX - g.x);
        g.x += Math.cos(ang) * 260 * dt;
        g.y += Math.sin(ang) * 260 * dt;
      }
      if (dist <= 13) {
        this.xpGems.splice(i, 1);
        this.xp += Math.round(g.value * this.stats.xpGainMult);
        this.audio.playXpPickup();
        const needed = xpRequiredForLevel(this.level);
        if (this.xp >= needed) {
          this.xp -= needed;
          this.level += 1;
          this.audio.playLevelUp();
          this.queueOrOpenDraft('levelup');
        }
      }
    }

    // Relic Chests
    for (let i = this.relicChests.length - 1; i >= 0; i--) {
      const c = this.relicChests[i];
      c.pulse += dt;
      if (Math.hypot(this.playerX - c.x, this.playerY - c.y) <= 22) {
        this.relicChests.splice(i, 1);
        this.audio.playLevelUp();
        this.queueOrOpenDraft('relic');
      }
    }
  }

  private queueOrOpenDraft(source: 'levelup' | 'relic'): void {
    if (this.screen === 'levelup') {
      this.pendingDrafts.push(source);
      return;
    }
    this.openDraft(source);
  }

  private openDraft(source: 'levelup' | 'relic'): void {
    const choices = draftUpgrades(
      this.ownedUpgrades,
      this.weaponId,
      source === 'relic' ? 3 : 3,
      Math.random,
      source === 'relic'
    );
    if (choices.length === 0) {
      // Fallback vitality restoration if all upgrades exhausted in deep Endless Dawn
      this.hp = Math.min(this.stats.maxHp, this.hp + 1);
      this.showBanner('ALL TOMES MASTERED · +1 VITALITY RESTORED', 'amber', 2.4);
      return;
    }
    this.draftSource = source;
    this.draftChoices = choices;
    this.screen = 'levelup';
    this.clearHeldInputs();
    this.syncBodyState();
    this.emitHud();
  }

  private hurtPlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.pendingDefeat) return;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 1.1;
    this.addMicroTrauma(0.45);
    this.hitstopTimer = 0.04;
    this.audio.playPlayerHurt();
    this.spawnFloatingText(this.playerX, this.playerY - 16, `-${amount} HP`, '#ff4d67');

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.spawnParticle(
        this.playerX,
        this.playerY,
        Math.cos(a) * 115,
        Math.sin(a) * 115,
        2.6,
        0.35,
        '#ff4d67'
      );
    }

    if (this.hp <= 0) {
      this.pendingDefeat = true;
      this.defeatBeatTimer = 0.5;
      this.audio.playDefeat();
    }
    this.emitHud();
  }

  private finishRun(isVictory: boolean): void {
    this.victory = isVictory;
    this.pendingDefeat = false;
    this.audio.setAmbientActive(false);

    if (isVictory) {
      this.audio.playVictory();
    }

    if (!this.runSaved) {
      this.runSaved = true;
      const { next, newlyUnlocked } = evaluateUnlocks(this.save, {
        timeSurvived: this.runTimeElapsed,
        victory: isVictory,
        darknessTier: this.darknessTier,
        killsThisRun: this.kills,
        elementalProcsThisRun: this.elementalProcs,
        miniBossesSlainThisRun: this.miniBossesSlain,
      });

      const dps =
        this.runTimeElapsed > 1 ? Math.round(this.damageDealt / this.runTimeElapsed) : 0;
      const record: RunRecord = {
        id: `${Date.now()}`,
        dateIso: new Date().toISOString(),
        hunterId: this.hunterId,
        weaponId: this.weaponId,
        darknessTier: this.darknessTier,
        victory: isVictory,
        endless: this.endlessMode,
        timeSurvived: Math.floor(this.runTimeElapsed),
        kills: this.kills,
        level: this.level,
        dps,
      };
      next.recentRuns = [record, ...next.recentRuns].slice(0, 12);
      this.save = next;
      this.newlyUnlocked = newlyUnlocked;
      saveProgress(this.save);
      this.callbacks.onProgressUpdate(this.save);
    }

    this.screen = isVictory ? 'victory' : 'gameover';
    this.clearHeldInputs();
    this.syncBodyState();
    this.emitHud();
  }

  private markBestiarySeen(type: EnemyTypeId): void {
    if (!this.save.bestiary[type]?.seen) {
      this.save.bestiary[type] = {
        seen: true,
        kills: this.save.bestiary[type]?.kills ?? 0,
      };
      saveProgress(this.save);
      this.callbacks.onProgressUpdate({ ...this.save });
    }
  }

  private recordBestiaryKill(type: EnemyTypeId): void {
    const entry = this.save.bestiary[type] ?? { seen: true, kills: 0 };
    entry.seen = true;
    entry.kills += 1;
    this.save.bestiary[type] = entry;
  }

  private updateVisibleProps(cx: number, cy: number): void {
    const chunkX = Math.floor(cx / WORLD_CHUNK_SIZE);
    const chunkY = Math.floor(cy / WORLD_CHUNK_SIZE);
    const collected: WorldProp[] = [];

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const key = `${chunkX + dx}_${chunkY + dy}`;
        let props = this.chunkCache.get(key);
        if (!props) {
          props = generateChunkProps(chunkX + dx, chunkY + dy);
          this.chunkCache.set(key, props);
        }
        for (let i = 0; i < props.length; i++) {
          collected.push(props[i]);
        }
      }
    }
    this.visibleProps = collected;
  }

  private findNearestEnemy(
    x: number,
    y: number,
    maxDist: number,
    excludeId?: number
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.aiState === 'dying' || e.id === excludeId) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private addMicroTrauma(amount: number): void {
    if (!this.settings.microShake) return;
    this.trauma = Math.min(0.6, this.trauma + amount);
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.color = color;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-5 * dt);
      p.vy *= Math.exp(-5 * dt);
    }
  }

  private updateLightningArcs(dt: number): void {
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) {
        this.lightningArcs.splice(i, 1);
      }
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    if (this.floatingTexts.length > 28) this.floatingTexts.shift();
    this.floatingTexts.push({
      x,
      y,
      vy: -24,
      text,
      color,
      life: 0.55,
      maxLife: 0.55,
    });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private showBanner(message: string, tone: 'crimson' | 'cyan' | 'amber', duration = 3): void {
    this.bannerMessage = message;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private renderFrame(): void {
    // Crisp gentle micro-shake (capped to <= 2.4 world px so never nauseating!)
    const shakeMag = this.settings.microShake ? this.trauma * this.trauma * 2.4 : 0;
    const shakeX = shakeMag > 0.05 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0.05 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

    this.worldRenderer.render({
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX,
      shakeY,
      time: this.time,
      titleDemoMode: this.screen === 'title' || this.screen === 'armory',
      player: {
        x: this.playerX,
        y: this.playerY,
        aimAngle: this.aimAngle,
        walkPhase: this.walkPhase,
        invulnTimer: this.invulnTimer,
        muzzleFlash: this.muzzleFlash,
        reloading: this.reloading,
        reloadProgress: this.reloading
          ? 1 - Math.max(0, this.reloadTimer) / Math.max(0.05, this.stats.reloadTime)
          : 1,
        mouseWorldX: this.mouseWorldX,
        mouseWorldY: this.mouseWorldY,
        hp: this.hp,
        maxHp: this.stats.maxHp,
        hunterId: this.hunterId,
        weaponId: this.weaponId,
      },
      stats: this.stats,
      props: this.visibleProps,
      enemies: this.enemies,
      projectiles: this.projectiles,
      xpGems: this.xpGems,
      relicChests: this.relicChests,
      hazards: this.hazards,
      lightningArcs: this.lightningArcs,
      floatingTexts: this.floatingTexts,
      particles: this.particles,
      ghosts: this.ghosts,
      wyrm: this.wyrm,
      scytheAngle: this.scytheAngle,
    });

    this.crtRenderer.render(this.worldRenderer.canvas, this.settings, this.time);
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => ENEMIES[e.type].isBoss && e.aiState !== 'dying');
    const bossDef = boss ? ENEMIES[boss.type] : null;
    const dps = this.runTimeElapsed > 1 ? Math.round(this.damageDealt / this.runTimeElapsed) : 0;
    const accuracy =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;

    this.callbacks.onHudUpdate({
      screen: this.screen,
      hunterId: this.hunterId,
      weaponId: this.weaponId,
      darknessTier: this.darknessTier,
      hp: this.hp,
      maxHp: this.stats.maxHp,
      invulnTimer: this.invulnTimer,
      xp: this.xp,
      xpToNext: xpRequiredForLevel(this.level),
      level: this.level,
      ammo: this.ammo,
      maxAmmo: this.stats.magazineSize,
      reloading: this.reloading,
      reloadProgress: this.reloading
        ? 1 - Math.max(0, this.reloadTimer) / Math.max(0.05, this.stats.reloadTime)
        : 1,
      timeElapsed: this.runTimeElapsed,
      timeRemaining: Math.max(0, STANDARD_RUN_SECONDS - this.runTimeElapsed),
      endlessMode: this.endlessMode,
      kills: this.kills,
      ownedUpgrades: [...this.ownedUpgrades],
      draftChoices: [...this.draftChoices],
      draftSource: this.draftSource,
      activeBoss:
        boss && bossDef
          ? {
              name: bossDef.name,
              title: bossDef.role,
              hp: Math.max(0, Math.round(boss.hp)),
              maxHp: boss.maxHp,
              phase: boss.bossPhase,
            }
          : null,
      bannerMessage: this.bannerMessage,
      bannerTone: this.bannerTone,
      activeShrineProgress: this.activeShrineProgress,
      activeShrineLabel: this.activeShrineLabel,
      runStats: {
        timeSurvived: this.runTimeElapsed,
        targetDuration: STANDARD_RUN_SECONDS,
        endlessMode: this.endlessMode,
        kills: this.kills,
        damageDealt: Math.round(this.damageDealt),
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
        elementalProcs: this.elementalProcs,
        reloadsCompleted: this.reloadsCompleted,
        shrinesClaimed: this.shrinesClaimed,
        miniBossesSlain: this.miniBossesSlain,
        dps,
        accuracy,
      },
      newlyUnlocked: [...this.newlyUnlocked],
      victory: this.victory,
      fps: Math.round(this.fpsSamples),
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.crtRenderer.canvas.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    this.audio.dispose();
    this.crtRenderer.dispose();
  }
}
