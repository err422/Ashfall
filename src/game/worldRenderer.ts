import { ENEMIES } from './content';
import type {
  ComputedBuildStats,
  EnemyEntity,
  FloatingTextVisual,
  GhostSummon,
  HazardZone,
  HunterId,
  LightningArcVisual,
  ParticleSlot,
  ProjectileEntity,
  RelicChestEntity,
  WeaponId,
  WorldProp,
  WyrmSummon,
  XpGemEntity,
} from './types';

// Zoomed-out 16:9 offscreen buffer (~24% wider per axis than 544x306) for broader tactical awareness
export const WORLD_BUF_W = 672;
export const WORLD_BUF_H = 378;

export interface WorldRenderState {
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  titleDemoMode: boolean;
  player: {
    x: number;
    y: number;
    aimAngle: number;
    walkPhase: number;
    invulnTimer: number;
    muzzleFlash: number;
    reloading: boolean;
    reloadProgress: number;
    mouseWorldX: number;
    mouseWorldY: number;
    hp: number;
    maxHp: number;
    hunterId: HunterId;
    weaponId: WeaponId;
  };
  stats: ComputedBuildStats;
  props: WorldProp[];
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  xpGems: XpGemEntity[];
  relicChests: RelicChestEntity[];
  hazards: HazardZone[];
  lightningArcs: LightningArcVisual[];
  floatingTexts: FloatingTextVisual[];
  particles: ParticleSlot[];
  ghosts: GhostSummon[];
  wyrm: WyrmSummon | null;
  scytheAngle: number;
}

const HUNTER_PALETTES: Record<
  HunterId,
  { cloak: string; mantle: string; scarf: string; hat: string; eyes: string; lantern: string }
> = {
  vesper: {
    cloak: '#aeb8cf',
    mantle: '#f5f1e6',
    scarf: '#ff4059',
    hat: '#dde4f5',
    eyes: '#52f4ff',
    lantern: '#ffcf56',
  },
  sable: {
    cloak: '#9890c4',
    mantle: '#e4dcf8',
    scarf: '#b37dff',
    hat: '#cfc8eb',
    eyes: '#7cf5ff',
    lantern: '#c69bff',
  },
  marrow: {
    cloak: '#9ea89e',
    mantle: '#e8e0c8',
    scarf: '#f5a623',
    hat: '#c8c0a8',
    eyes: '#ffd05c',
    lantern: '#ff9d2e',
  },
  orin: {
    cloak: '#a4aab8',
    mantle: '#dfe5f2',
    scarf: '#e5394f',
    hat: '#c8d0e0',
    eyes: '#ff667a',
    lantern: '#ffb84d',
  },
  nyx: {
    cloak: '#8fa9bf',
    mantle: '#dff4ff',
    scarf: '#38d9e8',
    hat: '#c7e3f5',
    eyes: '#b38aff',
    lantern: '#5ef2ff',
  },
};

export class WorldSceneRenderer {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly lightCanvas: HTMLCanvasElement;
  private readonly lightCtx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = WORLD_BUF_W;
    this.canvas.height = WORLD_BUF_H;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize offscreen 2D world canvas');
    }
    this.ctx = ctx;

    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = WORLD_BUF_W;
    this.lightCanvas.height = WORLD_BUF_H;
    const lctx = this.lightCanvas.getContext('2d');
    if (!lctx) {
      throw new Error('Could not initialize offscreen lighting canvas');
    }
    this.lightCtx = lctx;
  }

  public render(state: WorldRenderState): void {
    const ctx = this.ctx;
    const camX = state.cameraX + state.shakeX;
    const camY = state.cameraY + state.shakeY;
    const halfW = WORLD_BUF_W * 0.5;
    const halfH = WORLD_BUF_H * 0.5;

    // 1. Calm dark catacomb stone ground so actors & props pop cleanly in ASCII
    ctx.fillStyle = '#181c29';
    ctx.fillRect(0, 0, WORLD_BUF_W, WORLD_BUF_H);

    ctx.save();
    ctx.translate(Math.round(halfW - camX), Math.round(halfH - camY));

    // 2. Ground tiles, cracks, and subtle graveyard flagstones
    this.drawGround(ctx, camX, camY, state.time);

    // 3. Hazards beneath actors
    this.drawHazards(ctx, state.hazards, state.time);

    // 4. World Props & Ritual Shrines
    this.drawProps(ctx, state.props, state.time);

    // 5. XP Gems & Relic Chests
    this.drawPickups(ctx, state.xpGems, state.relicChests, state.time);

    // 6. Summons (Bone Wyrm, Orbiting Scythes, Ghosts)
    this.drawSummons(ctx, state);

    // 7. Enemies & Bosses
    this.drawEnemies(ctx, state.enemies, state.time);

    // 8. Player Hunter
    this.drawPlayer(ctx, state);

    // 9. Projectiles & Particles
    this.drawProjectiles(ctx, state.projectiles);
    this.drawParticles(ctx, state.particles);
    this.drawLightningArcs(ctx, state.lightningArcs);

    ctx.restore();

    // 10. 20MTD Lantern Circle + Directional Aim Spotlight Darkness Mask
    this.applyDarknessMask(state, camX, camY);

    // 11. Emissive pass AFTER darkness: glowing enemy eyes, shrines, lightning, muzzle flashes, reticle
    ctx.save();
    ctx.translate(Math.round(halfW - camX), Math.round(halfH - camY));
    this.drawPostDarknessEmissives(ctx, state);
    ctx.restore();
  }

  private drawGround(ctx: CanvasRenderingContext2D, camX: number, camY: number, time: number): void {
    const tile = 40;
    const startX = Math.floor((camX - WORLD_BUF_W * 0.58) / tile) * tile;
    const endX = camX + WORLD_BUF_W * 0.58;
    const startY = Math.floor((camY - WORLD_BUF_H * 0.58) / tile) * tile;
    const endY = camY + WORLD_BUF_H * 0.58;

    ctx.strokeStyle = '#242a3d';
    ctx.lineWidth = 1;
    for (let x = startX; x <= endX; x += tile) {
      for (let y = startY; y <= endY; y += tile) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        if (hash > 0.62) {
          ctx.fillStyle = '#202536';
          ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        } else if (hash < 0.16) {
          // Subtle cracked slab & dead grass tuft
          ctx.fillStyle = '#303852';
          ctx.fillRect(x + 9, y + 17, 5, 1.5);
          ctx.fillRect(x + 15, y + 13, 1.5, 5);
          ctx.fillRect(x + 24, y + 26, 4, 1.5);
        } else if (hash > 0.36 && hash < 0.42) {
          // Small cobble seam
          ctx.fillStyle = '#2b3248';
          ctx.fillRect(x + 6, y + 10, 10, 6);
        }
        ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
      }
    }

    // Subtle drifting ash motes
    ctx.fillStyle = '#505b7a';
    for (let i = 0; i < 24; i++) {
      const mx =
        Math.floor((camX - 320) / 640) * 640 +
        ((i * 97 + time * (9 + (i % 4) * 3)) % 640);
      const my =
        Math.floor((camY - 200) / 400) * 400 +
        ((i * 67 + Math.sin(time + i) * 16 + 400) % 400);
      ctx.fillRect(mx, my, 2, 2);
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D, hazards: HazardZone[], time: number): void {
    for (const h of hazards) {
      if (h.kind === 'toxic') {
        const alpha = Math.min(1, h.life / 0.6) * 0.7;
        ctx.fillStyle = `rgba(145, 92, 255, ${alpha * 0.42})`;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(190, 140, 255, ${alpha})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        // Bubbling miasma rings inside pool
        ctx.strokeStyle = `rgba(88, 240, 255, ${alpha * 0.65})`;
        ctx.lineWidth = 1.2;
        for (let b = 0; b < 3; b++) {
          const ba = time * 1.4 + h.id + b * 2.1;
          const bx = h.x + Math.cos(ba) * h.radius * 0.45;
          const by = h.y + Math.sin(ba * 1.3) * h.radius * 0.45;
          const br = 2 + ((time * 4 + b) % 4);
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (h.kind === 'fire') {
        const pulse = 0.8 + Math.sin(time * 16 + h.id) * 0.2;
        ctx.fillStyle = `rgba(245, 140, 35, ${0.58 * pulse})`;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 220, 120, ${0.75 * pulse})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (h.kind === 'ring_telegraph' || h.kind === 'ring_active') {
        const progress = 1 - h.life / Math.max(0.01, h.maxLife);
        if (h.kind === 'ring_telegraph') {
          ctx.strokeStyle = 'rgba(229, 57, 79, 0.78)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(255, 110, 130, 0.5)';
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius * progress, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(229, 57, 79, 0.48)';
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff6d82';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      } else if (h.kind === 'beam_telegraph' || h.kind === 'beam_active') {
        const angle = h.angle ?? 0;
        const len = h.length ?? 240;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(angle);
        if (h.kind === 'beam_telegraph') {
          ctx.strokeStyle = 'rgba(229, 57, 79, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = 'rgba(255, 72, 98, 0.88)';
          ctx.fillRect(0, -6, len, 12);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, -2, len, 4);
        }
        ctx.restore();
      }
    }
  }

  private drawProps(ctx: CanvasRenderingContext2D, props: WorldProp[], time: number): void {
    for (const p of props) {
      if (p.kind === 'tombstone') {
        ctx.save();
        ctx.translate(p.x, p.y);
        // Ground shadow
        ctx.fillStyle = '#090a10';
        ctx.beginPath();
        ctx.ellipse(0, 8, 13, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (p.variant === 0) {
          // Arched gothic stele with stepped plinth & etched cross
          ctx.fillStyle = '#5c6682';
          ctx.fillRect(-12, 4, 24, 5);
          ctx.fillStyle = '#9aa6c9';
          ctx.beginPath();
          ctx.arc(0, -6, 9, Math.PI, 0);
          ctx.lineTo(9, 5);
          ctx.lineTo(-9, 5);
          ctx.closePath();
          ctx.fill();
          // Inner bevel dark frame
          ctx.strokeStyle = '#31374d';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, -6, 6.5, Math.PI, 0);
          ctx.lineTo(6.5, 3);
          ctx.lineTo(-6.5, 3);
          ctx.closePath();
          ctx.stroke();
          // Bright carved cross
          ctx.fillStyle = '#e8eefc';
          ctx.fillRect(-1.2, -11, 2.4, 11);
          ctx.fillRect(-4.5, -7.5, 9, 2.2);
          // Crack detail
          ctx.strokeStyle = '#1b1f2e';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(4, -12);
          ctx.lineTo(2, -7);
          ctx.lineTo(5, -4);
          ctx.stroke();
        } else if (p.variant === 1) {
          // Tall weathered Celtic ring-cross headstone
          ctx.fillStyle = '#606985';
          ctx.fillRect(-10, 4, 20, 5);
          ctx.fillStyle = '#a4b0d1';
          ctx.fillRect(-3.5, -16, 7, 21);
          ctx.fillRect(-10, -11, 20, 5);
          // Celtic ring
          ctx.strokeStyle = '#dce4fa';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, -8.5, 6.8, 0, Math.PI * 2);
          ctx.stroke();
          // Center boss
          ctx.fillStyle = '#1b1f2e';
          ctx.fillRect(-1.5, -10, 3, 3);
        } else {
          // Tilted cracked slab with skull relief
          ctx.rotate(-0.14);
          ctx.fillStyle = '#555f7a';
          ctx.fillRect(-11, 4, 22, 4);
          ctx.fillStyle = '#8d99ba';
          ctx.beginPath();
          ctx.moveTo(-9, 5);
          ctx.lineTo(-10, -11);
          ctx.lineTo(-2, -15);
          ctx.lineTo(8, -12);
          ctx.lineTo(9, 5);
          ctx.closePath();
          ctx.fill();
          // Highlight top edge
          ctx.strokeStyle = '#d4dcf2';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-9, -11);
          ctx.lineTo(-2, -14.5);
          ctx.lineTo(7, -11.5);
          ctx.stroke();
          // Engraved skull emblem
          ctx.fillStyle = '#dce4fa';
          ctx.beginPath();
          ctx.arc(0, -5, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#151824';
          ctx.fillRect(-2, -6, 1.3, 1.3);
          ctx.fillRect(0.8, -6, 1.3, 1.3);
          ctx.fillRect(-3, 0, 6, 1.4);
        }
        ctx.restore();
      } else if (p.kind === 'tree') {
        // Gnarled gothic deadwood tree with root flares, hollow, forked boughs & dead moss
        ctx.save();
        ctx.translate(p.x, p.y);
        // Ground shadow
        ctx.fillStyle = '#090a10';
        ctx.beginPath();
        ctx.ellipse(0, 10, 19, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Flared roots gripping earth
        ctx.strokeStyle = '#635c7d';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-4, 6);
        ctx.lineTo(-15, 12);
        ctx.moveTo(4, 6);
        ctx.lineTo(15, 11);
        ctx.moveTo(0, 7);
        ctx.lineTo(-4, 14);
        ctx.moveTo(2, 7);
        ctx.lineTo(7, 14);
        ctx.stroke();

        // Main furrowed trunk
        ctx.fillStyle = '#6d658a';
        ctx.beginPath();
        ctx.moveTo(-7, 9);
        ctx.lineTo(-5, -13);
        ctx.lineTo(5, -13);
        ctx.lineTo(7, 9);
        ctx.closePath();
        ctx.fill();

        // Bright moonlit bark highlight on left & dark bark furrows
        ctx.fillStyle = '#a9a0c9';
        ctx.fillRect(-5.5, -12, 2.5, 20);
        ctx.fillStyle = '#1c1a29';
        ctx.beginPath();
        ctx.ellipse(1, -2, 2.3, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Multi-forked twisted gothic boughs
        ctx.strokeStyle = '#998fbd';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-2, -10);
        ctx.lineTo(-14, -20);
        ctx.lineTo(-21, -29);
        ctx.moveTo(2, -11);
        ctx.lineTo(14, -21);
        ctx.lineTo(20, -31);
        ctx.moveTo(0, -12);
        ctx.lineTo(-2, -26);
        ctx.lineTo(4, -34);
        ctx.stroke();

        // Fine twig fingers & bright skeletal tips
        ctx.strokeStyle = '#c4bbe0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14, -20);
        ctx.lineTo(-23, -17);
        ctx.moveTo(-14, -20);
        ctx.lineTo(-11, -30);
        ctx.moveTo(14, -21);
        ctx.lineTo(23, -18);
        ctx.moveTo(14, -21);
        ctx.lineTo(11, -31);
        ctx.moveTo(-2, -26);
        ctx.lineTo(-10, -33);
        ctx.stroke();

        // Hanging dead willow wisps swaying softly
        const sway = Math.sin(time * 2 + p.x * 0.05) * 1.8;
        ctx.strokeStyle = '#737d9c';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-18, -22);
        ctx.lineTo(-18 + sway, -12);
        ctx.moveTo(17, -23);
        ctx.lineTo(17 + sway, -13);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'fence') {
        // Ornate wrought-iron cemetery fence with stone posts & spear finials
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#090a10';
        ctx.fillRect(-19, 5, 38, 4);

        // Twin stone corner piers
        ctx.fillStyle = '#6f7996';
        ctx.fillRect(-18, -11, 6, 18);
        ctx.fillRect(12, -11, 6, 18);
        ctx.fillStyle = '#c8d2ed';
        ctx.fillRect(-19, -13, 8, 3);
        ctx.fillRect(11, -13, 8, 3);

        // Horizontal wrought iron bars
        ctx.fillStyle = '#8b97b8';
        ctx.fillRect(-12, -6, 24, 2);
        ctx.fillRect(-12, 2, 24, 2);

        // Spiked iron pickets with fleur-de-lis tips
        for (let dx = -9; dx <= 9; dx += 4.5) {
          ctx.fillStyle = '#aeb9d9';
          ctx.fillRect(dx - 0.9, -11, 1.8, 17);
          ctx.fillStyle = '#e8eefc';
          ctx.beginPath();
          ctx.moveTo(dx, -15);
          ctx.lineTo(dx + 2.2, -10.5);
          ctx.lineTo(dx - 2.2, -10.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (p.kind === 'pillar') {
        // Cracked fluted catacomb column with capital & scattered rubble
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#090a10';
        ctx.beginPath();
        ctx.ellipse(0, 10, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Stepped base plinth
        ctx.fillStyle = '#75809e';
        ctx.fillRect(-12, 6, 24, 4);
        ctx.fillStyle = '#a4b0cf';
        ctx.fillRect(-10, 3, 20, 3.5);

        // Fluted column shaft
        ctx.fillStyle = '#9aa6c7';
        ctx.fillRect(-8, -18, 16, 21);
        // Dark vertical flute grooves for unmistakable ASCII pillar texture
        ctx.fillStyle = '#333b54';
        ctx.fillRect(-5, -17, 2, 19);
        ctx.fillRect(-1, -17, 2, 19);
        ctx.fillRect(3, -17, 2, 19);
        // Bright left edge highlight
        ctx.fillStyle = '#e4ecff';
        ctx.fillRect(-8, -18, 2, 21);

        // Broken capital crown
        ctx.fillStyle = '#cfd8f0';
        ctx.fillRect(-11, -21, 22, 4);
        ctx.fillStyle = '#8b96b8';
        ctx.fillRect(-9, -24, 13, 3);
        // Fallen rubble stones
        ctx.fillStyle = '#7e89a8';
        ctx.fillRect(10, 7, 5, 3);
        ctx.fillRect(-14, 8, 4, 2.5);
        ctx.restore();
      } else if (p.kind === 'shrine') {
        const active = !p.shrineUsed;
        const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
        const bob = active ? Math.sin(time * 3.5) * 2.5 : 0;

        ctx.save();
        ctx.translate(p.x, p.y);

        // Outer & inner concentric runic ritual circle
        ctx.strokeStyle = active
          ? `rgba(56, 217, 232, ${0.42 + pulse * 0.42})`
          : 'rgba(85, 91, 112, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 36, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = active
          ? `rgba(140, 245, 255, ${0.25 + pulse * 0.3})`
          : 'rgba(70, 75, 95, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 26, time * 0.4, time * 0.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 4 cardinal rune marker stones on ring perimeter
        ctx.fillStyle = active ? '#7cf2ff' : '#4a5063';
        for (let k = 0; k < 4; k++) {
          const ka = (k * Math.PI) / 2;
          ctx.fillRect(Math.cos(ka) * 35 - 2.5, Math.sin(ka) * 35 - 2.5, 5, 5);
        }

        // Charge arc when player is channeling
        if (active && (p.shrineProgress ?? 0) > 0.01) {
          ctx.strokeStyle = '#5ef6ff';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(0, 0, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.shrineProgress ?? 0));
          ctx.stroke();
        }

        // Stepped stone altar pedestal
        ctx.fillStyle = '#090a10';
        ctx.beginPath();
        ctx.ellipse(0, 10, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6f7894';
        ctx.fillRect(-11, 5, 22, 5);
        ctx.fillStyle = '#9aa6c7';
        ctx.fillRect(-8, 1, 16, 4.5);

        // Floating faceted crystal obelisk
        ctx.fillStyle = active ? '#4ee8f7' : '#4a5063';
        ctx.beginPath();
        ctx.moveTo(0, -24 + bob);
        ctx.lineTo(8, -8 + bob);
        ctx.lineTo(4, 2 + bob);
        ctx.lineTo(-4, 2 + bob);
        ctx.lineTo(-8, -8 + bob);
        ctx.closePath();
        ctx.fill();

        // Bright crystal ridge & dark inner facet
        ctx.fillStyle = active ? '#d9fcff' : '#6b738c';
        ctx.beginPath();
        ctx.moveTo(0, -24 + bob);
        ctx.lineTo(1, -8 + bob);
        ctx.lineTo(-4, 2 + bob);
        ctx.lineTo(-8, -8 + bob);
        ctx.closePath();
        ctx.fill();

        // Orbiting cyan energy motes
        if (active) {
          ctx.fillStyle = '#ffffff';
          for (let m = 0; m < 3; m++) {
            const ma = time * 2.8 + (m * Math.PI * 2) / 3;
            const mx = Math.cos(ma) * 14;
            const my = -10 + bob + Math.sin(ma) * 5;
            ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
          }
        }
        ctx.restore();
      }
    }
  }

  private drawPickups(
    ctx: CanvasRenderingContext2D,
    gems: XpGemEntity[],
    chests: RelicChestEntity[],
    time: number
  ): void {
    for (const g of gems) {
      const bob = Math.sin(time * 6 + g.pulse) * 1.4;
      const s = 4.2 + Math.sin(time * 7 + g.pulse) * 0.7;
      ctx.save();
      ctx.translate(g.x, g.y + bob);
      // Outer faceted diamond
      ctx.fillStyle = '#2dcce0';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.25);
      ctx.lineTo(s * 0.9, 0);
      ctx.lineTo(0, s * 1.25);
      ctx.lineTo(-s * 0.9, 0);
      ctx.closePath();
      ctx.fill();
      // Bright inner soul facet
      ctx.fillStyle = '#d9fcff';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.7);
      ctx.lineTo(s * 0.4, 0);
      ctx.lineTo(0, s * 0.45);
      ctx.lineTo(-s * 0.4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (const c of chests) {
      const pulse = 1 + Math.sin(time * 6 + c.pulse) * 0.12;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(pulse, pulse);
      // Radiant golden aura ring
      ctx.strokeStyle = 'rgba(245, 166, 35, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();

      // Shadow
      ctx.fillStyle = '#090a10';
      ctx.fillRect(-11, 5, 22, 4);
      // Wooden & iron reliquary body
      ctx.fillStyle = '#c47b19';
      ctx.fillRect(-10, -4, 20, 10);
      // Arched gilded lid
      ctx.fillStyle = '#f5b335';
      ctx.beginPath();
      ctx.arc(0, -4, 10, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Dark seam & steel straps
      ctx.fillStyle = '#1b1610';
      ctx.fillRect(-10, -4.5, 20, 1.8);
      ctx.fillStyle = '#fff3cc';
      ctx.fillRect(-7, -11, 2.2, 17);
      ctx.fillRect(4.8, -11, 2.2, 17);
      // Central skull clasp
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2.5, -5.5, 5, 5);
      ctx.fillStyle = '#1b1610';
      ctx.fillRect(-1.2, -3.5, 2.4, 1.8);
      ctx.restore();
    }
  }

  private drawSummons(ctx: CanvasRenderingContext2D, state: WorldRenderState): void {
    const { stats, player, scytheAngle, time } = state;

    // 1. Orbiting Reaper Scythes (curved crescent blade + dark wooden haft + slash trail)
    if (stats.scytheCount > 0) {
      for (let i = 0; i < stats.scytheCount; i++) {
        const a = scytheAngle + (i / stats.scytheCount) * Math.PI * 2;
        const sx = player.x + Math.cos(a) * stats.scytheRadius;
        const sy = player.y + Math.sin(a) * stats.scytheRadius;
        const bladeCol = stats.scytheChills ? '#38d9e8' : '#ff4059';
        const edgeCol = stats.scytheChills ? '#d9fcff' : '#ffccd4';

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a + Math.PI * 0.5);

        // Motion trail arc
        ctx.strokeStyle = stats.scytheChills
          ? 'rgba(56, 217, 232, 0.35)'
          : 'rgba(255, 64, 89, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 12, -Math.PI * 1.05, -Math.PI * 0.35);
        ctx.stroke();

        // Dark curved wooden haft
        ctx.strokeStyle = '#b4a894';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-2, 10);
        ctx.lineTo(1, -6);
        ctx.stroke();

        // Wicked crescent reaper blade
        ctx.fillStyle = bladeCol;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.quadraticCurveTo(12, -10, 13, 2);
        ctx.quadraticCurveTo(7, -4, 0, -2);
        ctx.closePath();
        ctx.fill();

        // Gleaming razor outer edge
        ctx.strokeStyle = edgeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.quadraticCurveTo(12, -10, 13, 2);
        ctx.stroke();

        ctx.restore();
      }
    }

    // 2. Wraith Ghost Familiars (hooded spectral reaper with trailing wisps)
    for (let i = 0; i < state.ghosts.length; i++) {
      const ghost = state.ghosts[i];
      const bob = Math.sin(time * 5 + i * 2) * 2;
      ctx.save();
      ctx.translate(ghost.x, ghost.y + bob);

      // Contrast halo
      ctx.fillStyle = 'rgba(6, 8, 14, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();

      // Hooded spectral cloak & jagged trailing shroud
      ctx.fillStyle = '#56e8fa';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(8, -7, 7, 3);
      ctx.lineTo(5, 9);
      ctx.lineTo(2, 5);
      ctx.lineTo(0, 10);
      ctx.lineTo(-2, 5);
      ctx.lineTo(-5, 9);
      ctx.lineTo(-7, 3);
      ctx.quadraticCurveTo(-8, -7, 0, -10);
      ctx.closePath();
      ctx.fill();

      // Bright shoulder highlight
      ctx.fillStyle = '#d9fcff';
      ctx.beginPath();
      ctx.arc(0, -5, 4.5, Math.PI, 0);
      ctx.fill();

      // Deep dark hood void & glowing white eyes
      ctx.fillStyle = '#090b12';
      ctx.beginPath();
      ctx.arc(0, -3.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -4.5, 1.4, 1.4);
      ctx.fillRect(0.8, -4.5, 1.4, 1.4);

      ctx.restore();
    }

    // 3. Bone Wyrm Dragon (horned draconic skull + ribbed spine segments + dorsal spikes)
    if (state.wyrm) {
      const segs = state.wyrm.segments;
      for (let i = segs.length - 1; i >= 0; i--) {
        const seg = segs[i];
        const prev = i > 0 ? segs[i - 1] : null;
        const ang = prev
          ? Math.atan2(prev.y - seg.y, prev.x - seg.x)
          : Math.atan2(state.wyrm.vy, state.wyrm.vx);

        ctx.save();
        ctx.translate(seg.x, seg.y);
        ctx.rotate(ang);

        if (i === 0) {
          // Horned draconic skull head
          ctx.fillStyle = '#120e0a';
          ctx.beginPath();
          ctx.ellipse(0, 0, 11, 8.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Swept bone horns
          ctx.strokeStyle = '#ffdf91';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(-2, -4);
          ctx.lineTo(-11, -9);
          ctx.moveTo(-2, 4);
          ctx.lineTo(-11, 9);
          ctx.stroke();

          // Snout & skull plates
          ctx.fillStyle = '#ffd573';
          ctx.beginPath();
          ctx.moveTo(11, 0);
          ctx.lineTo(2, -6);
          ctx.lineTo(-6, -5);
          ctx.lineTo(-6, 5);
          ctx.lineTo(2, 6);
          ctx.closePath();
          ctx.fill();

          // Dark eye sockets & fiery eyes
          ctx.fillStyle = '#140c0a';
          ctx.fillRect(0, -4.5, 3.5, 2.5);
          ctx.fillRect(0, 2, 3.5, 2.5);
          ctx.fillStyle = '#ff435b';
          ctx.fillRect(1, -4, 2, 1.6);
          ctx.fillRect(1, 2.4, 2, 1.6);
        } else {
          // Articulated bone rib-ring & dorsal crest
          const r = Math.max(3.5, 7.5 - i * 0.45);
          ctx.fillStyle = '#f5a623';
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.9, r * 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
          // Rib arcs
          ctx.strokeStyle = '#fff0c4';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.95, -Math.PI * 0.7, Math.PI * 0.7);
          ctx.stroke();
          // Tail barb on last segment
          if (i === segs.length - 1) {
            ctx.fillStyle = '#ffe59e';
            ctx.beginPath();
            ctx.moveTo(-r, 0);
            ctx.lineTo(-r - 8, -4);
            ctx.lineTo(-r - 5, 0);
            ctx.lineTo(-r - 8, 4);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, enemies: EnemyEntity[], time: number): void {
    for (const e of enemies) {
      const def = ENEMIES[e.type];
      const stride = Math.sin(e.walkPhase * 9);
      const bob = Math.abs(stride) * 1.5;
      const isDying = e.aiState === 'dying';
      const alpha = isDying ? Math.max(0, e.deathTimer / 0.3) : 1;
      const faceLeft = Math.cos(e.facing) < 0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(e.x, e.y - bob);
      if (isDying) {
        const s = 1 + (1 - alpha) * 0.55;
        ctx.scale(s, s * 0.55);
      }

      // Attack windup telegraph lines / rings
      if (e.aiState === 'windup' && !isDying) {
        if (e.type === 'archer' || e.type === 'hound') {
          ctx.strokeStyle = '#ff4d67';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(e.targetX - e.x, e.targetY - e.y);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (def.isBoss) {
          ctx.strokeStyle = '#ff5c72';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 9 + Math.sin(time * 22) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Dynamic status tinting
      let primary = def.color;
      let bright = '#f2f5ff';
      let dark = '#161a29';
      if (e.hitFlash > 0) {
        primary = '#ffffff';
        bright = '#ffffff';
        dark = '#c8d0e8';
      } else if (e.burnTimer > 0 && Math.floor(time * 12) % 2 === 0) {
        primary = '#ffaa33';
        bright = '#fff0b8';
        dark = '#4d2308';
      } else if (e.frostTimer > 0) {
        primary = '#66ebff';
        bright = '#e0fcff';
        dark = '#143b4d';
      }

      // Ground contrast shadow beneath every enemy so silhouettes read sharply
      ctx.fillStyle = 'rgba(6, 7, 12, 0.88)';
      ctx.beginPath();
      ctx.ellipse(0, e.radius + 2, e.radius * 1.15, Math.max(4, e.radius * 0.45), 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.type === 'ghoul') {
        // Detailed hunched Crypt Ghoul: tattered shroud, ribcage bars, skull cranium, grasping claws, shuffling legs
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shuffling legs
        ctx.fillStyle = '#79829e';
        ctx.fillRect(-4.5 + stride * 2.2, 5, 2.6, 6);
        ctx.fillRect(1.8 - stride * 2.2, 5, 2.6, 6);

        // Tattered shroud torso
        ctx.fillStyle = '#474f69';
        ctx.beginPath();
        ctx.moveTo(-6, -2);
        ctx.lineTo(6, -2);
        ctx.lineTo(7, 7);
        ctx.lineTo(3, 5);
        ctx.lineTo(0, 8);
        ctx.lineTo(-3, 5);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();

        // Exposed bright ribcage bars
        ctx.fillStyle = primary;
        ctx.fillRect(-4.5, -1, 9, 1.5);
        ctx.fillRect(-4, 1.5, 8, 1.4);
        ctx.fillRect(-3, 4, 6, 1.3);

        // Hunched shoulders & reaching clawed arms
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-5, -2);
        ctx.lineTo(-10, 1 + stride * 1.5);
        ctx.lineTo(-11, 5 + stride * 1.5);
        ctx.moveTo(5, -2);
        ctx.lineTo(10, 1 - stride * 1.5);
        ctx.lineTo(11, 5 - stride * 1.5);
        ctx.stroke();

        // Gaunt skull head + dark jaw seam
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.arc(0, -6.5, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-3.2, -3.5, 6.4, 3);
        ctx.fillStyle = '#0a0b12';
        ctx.fillRect(-3.8, -7.2, 7.6, 2.6);
      } else if (e.type === 'wisp') {
        // Detailed Lantern Wisp: wrought-iron funeral lantern cage + flickering cyan spirit flame + ectoplasm tails
        const hover = Math.sin(time * 7 + e.id) * 2.4;
        ctx.translate(0, hover);

        // Trailing ectoplasmic wisps below
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-3, 6);
        ctx.quadraticCurveTo(-5 + Math.sin(time * 9) * 2, 11, -2, 14);
        ctx.moveTo(0, 7);
        ctx.quadraticCurveTo(Math.cos(time * 8) * 3, 12, 0, 16);
        ctx.moveTo(3, 6);
        ctx.quadraticCurveTo(5 - Math.sin(time * 9) * 2, 11, 2, 14);
        ctx.stroke();

        // Inner layered spirit flame
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.quadraticCurveTo(8, -2, 6, 7);
        ctx.lineTo(-6, 7);
        ctx.quadraticCurveTo(-8, -2, 0, -10);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.arc(0, -1, 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Wrought-iron lantern cage ribs & peaked cap finial
        ctx.strokeStyle = '#1b2233';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(0, 5.5);
        ctx.stroke();

        ctx.fillStyle = '#c8d4f0';
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(7, -6);
        ctx.lineTo(-7, -6);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-6, 5, 12, 2.2);
      } else if (e.type === 'archer') {
        // Detailed Bone Archer: hooded ranger mantle, skull, ribcage, striding legs, recurve bone bow + nocked arrow
        ctx.save();
        if (faceLeft) ctx.scale(-1, 1);

        // Striding femur legs
        ctx.fillStyle = primary;
        ctx.fillRect(-3.5 + stride * 2.4, 4, 2.2, 7.5);
        ctx.fillRect(1.5 - stride * 2.4, 4, 2.2, 7.5);

        // Tattered dark ranger cloak & skeletal torso
        ctx.fillStyle = '#3f455c';
        ctx.beginPath();
        ctx.moveTo(-7, -5);
        ctx.lineTo(4, -5);
        ctx.lineTo(3, 6);
        ctx.lineTo(-8, 8);
        ctx.closePath();
        ctx.fill();

        // Ribcage spine & shoulder collar
        ctx.fillStyle = primary;
        ctx.fillRect(-3, -3, 6, 7.5);
        ctx.fillStyle = dark;
        ctx.fillRect(-2, -1.5, 4, 1.3);
        ctx.fillRect(-2, 1, 4, 1.3);

        // Pointed hood & bone skull
        ctx.fillStyle = '#5c6482';
        ctx.beginPath();
        ctx.moveTo(-6, -5);
        ctx.lineTo(-1, -13);
        ctx.lineTo(5, -6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.arc(0, -7.5, 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Large recurve bone bow + bowstring + crimson arrow
        ctx.strokeStyle = bright;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(4, -1, 9, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();

        const pull = e.aiState === 'windup' ? -4 : 0;
        ctx.strokeStyle = '#9aa6c7';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(5, -10);
        ctx.lineTo(4 + pull, -1);
        ctx.lineTo(5, 8);
        ctx.stroke();

        // Nocked arrow with crimson arrowhead
        ctx.fillStyle = e.aiState === 'windup' ? '#ff435b' : '#e6e2d6';
        ctx.fillRect(3 + pull, -1.8, 12, 1.8);
        ctx.beginPath();
        ctx.moveTo(17 + pull, -1);
        ctx.lineTo(13 + pull, -3.5);
        ctx.lineTo(13 + pull, 1.5);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      } else if (e.type === 'hound') {
        // Detailed Crypt Hound: snarling wolf skull, pointed ears, ribcage spine, 4 galloping legs, jagged bone tail
        ctx.save();
        if (faceLeft) ctx.scale(-1, 1);

        // Jagged bone tail
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(-16, -6 + stride * 2);
        ctx.lineTo(-18, -3 + stride * 2);
        ctx.stroke();

        // 4 animated galloping legs
        ctx.strokeStyle = '#9e4758';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-8, 1);
        ctx.lineTo(-10 - stride * 4, 8);
        ctx.moveTo(-5, 1);
        ctx.lineTo(-4 + stride * 4, 8);
        ctx.moveTo(5, 1);
        ctx.lineTo(4 - stride * 4, 8);
        ctx.moveTo(8, 1);
        ctx.lineTo(11 + stride * 4, 8);
        ctx.stroke();

        // Muscular haunch + arched skeletal torso with bone ribs
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.ellipse(-6, -1, 5.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-6, -5, 14, 7.5);
        // Exposed pale ribs
        ctx.fillStyle = bright;
        ctx.fillRect(-3, -4, 1.8, 5.5);
        ctx.fillRect(0.5, -4, 1.8, 5.5);
        ctx.fillRect(4, -4, 1.8, 5.5);

        // Wolf skull head + pointed ears + snarling jaw
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.moveTo(6, -8);
        ctx.lineTo(14, -5);
        ctx.lineTo(16, -1.5);
        ctx.lineTo(8, 1.5);
        ctx.closePath();
        ctx.fill();
        // Pointed ears
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(6, -7);
        ctx.lineTo(4, -13);
        ctx.lineTo(9, -8);
        ctx.closePath();
        ctx.fill();
        // Open fang jaw
        ctx.fillStyle = '#090a10';
        ctx.fillRect(10, -2.5, 5, 2.2);

        ctx.restore();
      } else if (e.type === 'censer') {
        // Detailed Plague Censer: tall pointed inquisitor cowl, layered cultist robes, swinging brass thurible on chain
        const swing = Math.sin(time * 5 + e.id) * 4;

        // Wide layered violet robes
        ctx.fillStyle = '#3f2e63';
        ctx.beginPath();
        ctx.moveTo(-6, -4);
        ctx.lineTo(6, -4);
        ctx.lineTo(11, 11);
        ctx.lineTo(-11, 11);
        ctx.closePath();
        ctx.fill();

        // Bright center stole & layered shoulder cape
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(-9, -4);
        ctx.lineTo(9, -4);
        ctx.lineTo(7, 3);
        ctx.lineTo(-7, 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = bright;
        ctx.fillRect(-2, -3, 4, 13);

        // Tall pointed inquisitor hood
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(0, -17);
        ctx.lineTo(6.5, -4);
        ctx.lineTo(-6.5, -4);
        ctx.closePath();
        ctx.fill();
        // Dark mask cavity
        ctx.fillStyle = '#0a0912';
        ctx.fillRect(-3.8, -10.5, 7.6, 5.5);

        // Outstretched arm + swinging chain + glowing brass censer thurible
        ctx.strokeStyle = '#c8c4d9';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(6, -2);
        ctx.lineTo(13, -4);
        ctx.lineTo(13 + swing, 4);
        ctx.stroke();

        ctx.fillStyle = '#f5a623';
        ctx.beginPath();
        ctx.arc(13 + swing, 6, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#48f0ff';
        ctx.fillRect(12 + swing, 4.5, 2.2, 2.2);
      } else if (e.type === 'knight') {
        // Detailed Grave Knight: crested greathelm, riveted pauldrons, tower shield, serrated greatsword, heavy greaves
        // Marching armored greaves
        ctx.fillStyle = '#7e88a6';
        ctx.fillRect(-6.5 + stride * 2, 7, 4.5, 7);
        ctx.fillRect(2 - stride * 2, 7, 4.5, 7);

        // Broad iron breastplate + dark cross seam
        ctx.fillStyle = primary;
        ctx.fillRect(-9, -6, 18, 14);
        ctx.fillStyle = dark;
        ctx.fillRect(-1.5, -5, 3, 12);
        ctx.fillRect(-7, 0, 14, 2.2);

        // Layered spiked shoulder pauldrons
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.arc(-10, -4, 5, 0, Math.PI * 2);
        ctx.arc(10, -4, 5, 0, Math.PI * 2);
        ctx.fill();

        // Heavy tower shield on left arm
        ctx.fillStyle = '#6c7694';
        ctx.fillRect(-16, -6, 7, 16);
        ctx.strokeStyle = bright;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-16, -6, 7, 16);
        ctx.fillStyle = '#ffb83d';
        ctx.fillRect(-13.5, -2, 2.2, 8);

        // Raised serrated greatsword on right arm
        ctx.fillStyle = '#e8effc';
        ctx.fillRect(12.5, -19, 3, 19);
        ctx.fillStyle = '#f5a623';
        ctx.fillRect(9.5, -1, 9, 2.6);

        // Horned/crested greathelm with visor slit
        ctx.fillStyle = bright;
        ctx.fillRect(-6.5, -14.5, 13, 9.5);
        // Crest horns
        ctx.beginPath();
        ctx.moveTo(-6, -13);
        ctx.lineTo(-10, -18);
        ctx.lineTo(-3, -14.5);
        ctx.moveTo(6, -13);
        ctx.lineTo(10, -18);
        ctx.lineTo(3, -14.5);
        ctx.fill();
        // Dark helmet visor cavity
        ctx.fillStyle = '#090a10';
        ctx.fillRect(-5, -11.5, 10, 3);
      } else if (e.type === 'boss_bellkeeper') {
        // Massive cathedral bronze bell boss with timber yoke, chains, glowing cracks, swinging clapper & spectral arms
        const clapperSwing = Math.sin(time * 5.5) * 7;

        // Top iron yoke beam & hanging chains
        ctx.fillStyle = '#756858';
        ctx.fillRect(-19, -26, 38, 5);
        ctx.strokeStyle = '#c8c4d6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, -21);
        ctx.lineTo(-14, -12);
        ctx.moveTo(14, -21);
        ctx.lineTo(14, -12);
        ctx.stroke();

        // Swinging heavy iron clapper pendulum beneath bell
        ctx.strokeStyle = '#b8bfd4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.lineTo(clapperSwing, 22);
        ctx.stroke();
        ctx.fillStyle = '#ff5c72';
        ctx.beginPath();
        ctx.arc(clapperSwing, 22, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // Main cathedral bell silhouette
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.arc(0, -10, 15, Math.PI, 0);
        ctx.lineTo(22, 14);
        ctx.lineTo(-22, 14);
        ctx.closePath();
        ctx.fill();

        // Bell rim lip & ornate gothic relief bands
        ctx.fillStyle = bright;
        ctx.fillRect(-24, 11, 48, 4.5);
        ctx.fillRect(-16, -9, 32, 2.5);
        ctx.fillStyle = '#291a0d';
        ctx.fillRect(-18, 2, 36, 2.5);

        // Glowing crimson fracture crack down the bell face
        ctx.strokeStyle = '#ff435b';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(4, -18);
        ctx.lineTo(1, -6);
        ctx.lineTo(6, 2);
        ctx.lineTo(2, 11);
        ctx.stroke();

        // Dark bell maw & spectral grasping hands gripping sides
        ctx.fillStyle = '#0e0a09';
        ctx.beginPath();
        ctx.arc(0, -1, 7.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'boss_weaver') {
        // Massive Ossuary Weaver: ribbed bone abdomen, glowing cyan soul sacs, horned skull, 8 articulated 2-jointed legs
        // 8 articulated skeletal legs (femur + tibia knees!)
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.6;
        for (let leg = 0; leg < 4; leg++) {
          const baseAngle = -0.85 + leg * 0.56;
          const step = Math.sin(time * 9 + leg * 1.6) * 4.5;
          // Left leg
          const lx1 = -10;
          const ly1 = (leg - 1.5) * 6;
          const lkx = -22 + Math.cos(baseAngle) * 2;
          const lky = ly1 - 7 + step;
          const lfx = -31;
          const lfy = ly1 + 10 + step;
          ctx.beginPath();
          ctx.moveTo(lx1, ly1);
          ctx.lineTo(lkx, lky);
          ctx.lineTo(lfx, lfy);
          ctx.stroke();
          // Right leg
          const rkx = 22 - Math.cos(baseAngle) * 2;
          const rky = ly1 - 7 - step;
          const rfx = 31;
          const rfy = ly1 + 10 - step;
          ctx.beginPath();
          ctx.moveTo(10, ly1);
          ctx.lineTo(rkx, rky);
          ctx.lineTo(rfx, rfy);
          ctx.stroke();
          // Bright knee joints
          ctx.fillStyle = bright;
          ctx.fillRect(lkx - 1.5, lky - 1.5, 3, 3);
          ctx.fillRect(rkx - 1.5, rky - 1.5, 3, 3);
        }

        // Bulbous ribbed ossuary abdomen
        ctx.fillStyle = '#1b3642';
        ctx.beginPath();
        ctx.ellipse(0, -7, 15, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = bright;
        ctx.lineWidth = 2.2;
        for (let r = -12; r <= -2; r += 4) {
          ctx.beginPath();
          ctx.moveTo(-12, r);
          ctx.quadraticCurveTo(0, r - 3, 12, r);
          ctx.stroke();
        }
        // Glowing soul core on back
        ctx.fillStyle = '#6cf4ff';
        ctx.beginPath();
        ctx.arc(0, -8, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Horned skull cephalothorax + snapping mandibles
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.arc(0, 7, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff5c72';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-6, 14);
        ctx.lineTo(-9, 21);
        ctx.lineTo(-3, 19);
        ctx.moveTo(6, 14);
        ctx.lineTo(9, 21);
        ctx.lineTo(3, 19);
        ctx.stroke();
      } else if (e.type === 'boss_dawn') {
        // Warden of the Pale Dawn: rotating spiked sun-halo, 6 articulated bladed wings, armored ribcage + crimson heart
        const flap = Math.sin(time * 6) * 7;

        // Rotating spoked halo behind head
        ctx.save();
        ctx.translate(0, -14);
        ctx.rotate(time * 0.9);
        ctx.strokeStyle = '#ffcf70';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        for (let sp = 0; sp < 8; sp++) {
          const sa = (sp / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(sa) * 13, Math.sin(sa) * 13);
          ctx.lineTo(Math.cos(sa) * 20, Math.sin(sa) * 20);
          ctx.stroke();
        }
        ctx.restore();

        // 6 articulated bladed wings (upper, mid, lower pairs)
        const wingPairs = [
          { y: -8, span: 38, tipY: -22 + flap, col: bright },
          { y: 0, span: 34, tipY: -2 + flap * 0.7, col: primary },
          { y: 8, span: 26, tipY: 18 + flap * 0.4, col: '#ff7d92' },
        ];
        for (const wp of wingPairs) {
          ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : wp.col;
          // Left wing blade
          ctx.beginPath();
          ctx.moveTo(-10, wp.y);
          ctx.lineTo(-wp.span, wp.tipY);
          ctx.lineTo(-wp.span * 0.72, wp.tipY + 9);
          ctx.lineTo(-10, wp.y + 6);
          ctx.closePath();
          ctx.fill();
          // Right wing blade
          ctx.beginPath();
          ctx.moveTo(10, wp.y);
          ctx.lineTo(wp.span, wp.tipY);
          ctx.lineTo(wp.span * 0.72, wp.tipY + 9);
          ctx.lineTo(10, wp.y + 6);
          ctx.closePath();
          ctx.fill();
        }

        // Armored seraph torso & flowing tattered robes
        ctx.fillStyle = '#401420';
        ctx.beginPath();
        ctx.moveTo(-11, -6);
        ctx.lineTo(11, -6);
        ctx.lineTo(14, 24);
        ctx.lineTo(5, 19);
        ctx.lineTo(0, 27);
        ctx.lineTo(-5, 19);
        ctx.lineTo(-14, 24);
        ctx.closePath();
        ctx.fill();

        // Ribcage armor & blazing crimson core
        ctx.fillStyle = bright;
        ctx.fillRect(-10, -5, 20, 3);
        ctx.fillRect(-8, 1, 16, 2.5);
        ctx.fillRect(-6, 6, 12, 2.5);
        ctx.fillStyle = '#ff3856';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();

        // Split alabaster seraph mask head
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.moveTo(0, -23);
        ctx.lineTo(8, -14);
        ctx.lineTo(5, -6);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-8, -14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0a0810';
        ctx.fillRect(-1, -22, 2, 16);
      }

      // Boss HP bar
      if (def.isBoss && !isDying) {
        const bw = e.radius * 2.5;
        const pct = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = '#141620';
        ctx.fillRect(-bw * 0.5, -e.radius - 16, bw, 4);
        ctx.fillStyle = '#e5394f';
        ctx.fillRect(-bw * 0.5, -e.radius - 16, bw * pct, 4);
      }

      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, state: WorldRenderState): void {
    const { player, time } = state;
    const blink = player.invulnTimer > 0 && Math.floor(time * 20) % 2 === 0;
    if (blink) return;

    const pal = HUNTER_PALETTES[player.hunterId] ?? HUNTER_PALETTES.vesper;
    const facingLeft = Math.cos(player.aimAngle) < 0;
    const stride = Math.sin(player.walkPhase * 10);
    const bob = Math.abs(stride) * 1.3;
    const scarfWave = Math.sin(time * 8 + player.walkPhase * 4) * 2.5;
    const lanternSwing = Math.sin(time * 5 + player.walkPhase * 5) * 2;

    ctx.save();
    ctx.translate(player.x, player.y - bob);

    // Crisp dark contrast backdrop halo so hunter silhouette pops sharply off ground flagstones
    ctx.fillStyle = 'rgba(5, 6, 11, 0.94)';
    ctx.beginPath();
    ctx.ellipse(0, -1, 14.5, 19.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated flowing crimson/hunter scarf tail billowing behind shoulders
    const tailDir = facingLeft ? 1 : -1;
    ctx.strokeStyle = pal.scarf;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tailDir * 3, -3.5);
    ctx.quadraticCurveTo(tailDir * 9, -2 + scarfWave * 0.5, tailDir * 13, 2.5 + scarfWave);
    ctx.stroke();

    // Animated striding cuffed leather boots
    ctx.fillStyle = '#8b95b3';
    ctx.fillRect(-4.8 + stride * 3, 6.5, 3.4, 5.5);
    ctx.fillRect(1.4 - stride * 3, 6.5, 3.4, 5.5);
    ctx.fillStyle = '#dce4fa';
    ctx.fillRect(-5.2 + stride * 3, 6.5, 4.2, 1.8);
    ctx.fillRect(1.0 - stride * 3, 6.5, 4.2, 1.8);

    // Split gothic trenchcoat tails billowing as the hunter moves
    ctx.fillStyle = pal.cloak;
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(6, -2);
    ctx.lineTo(8.5 + stride * 1.2, 8.5);
    ctx.lineTo(1.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-1.5, 7);
    ctx.lineTo(-8.5 - stride * 1.2, 8.5);
    ctx.closePath();
    ctx.fill();

    // Dark center coat seam & gleaming silver coat buttons
    ctx.fillStyle = '#181c2b';
    ctx.fillRect(-1.2, -2, 2.4, 7.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-0.8, 0, 1.6, 1.4);
    ctx.fillRect(-0.8, 2.8, 1.6, 1.4);

    // Layered bone-white shoulder mantle & crisp shoulder pauldrons
    ctx.fillStyle = pal.mantle;
    ctx.beginPath();
    ctx.moveTo(-8, -2.5);
    ctx.lineTo(8, -2.5);
    ctx.lineTo(6.5, 3.5);
    ctx.lineTo(0, 1.8);
    ctx.lineTo(-6.5, 3.5);
    ctx.closePath();
    ctx.fill();

    // Crimson/accent collar scarf separating shoulders & shadowed head
    ctx.fillStyle = pal.scarf;
    ctx.fillRect(-6, -4.5, 12, 2.6);

    // Dangling off-hand soul lantern swinging beside the hunter
    const lanX = tailDir * 8.5;
    ctx.strokeStyle = '#c8d2eb';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(tailDir * 6, 0);
    ctx.lineTo(lanX + lanternSwing * 0.5, 5);
    ctx.stroke();
    ctx.fillStyle = pal.lantern;
    ctx.fillRect(lanX - 2 + lanternSwing * 0.5, 4.5, 4, 4.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lanX - 0.8 + lanternSwing * 0.5, 5.5, 1.6, 2);

    // Deep shadowed face cavity under hat brim
    ctx.fillStyle = '#08090f';
    ctx.fillRect(-4.6, -10, 9.2, 5.6);

    // Bright glowing hunter eyes tracking aim side
    ctx.fillStyle = pal.eyes;
    const eyeShift = facingLeft ? -1.1 : 1.1;
    ctx.fillRect(-2.4 + eyeShift, -8, 1.9, 1.9);
    ctx.fillRect(0.9 + eyeShift, -8, 1.9, 1.9);

    // Detailed wide-brimmed buckled witch-hunter hat
    ctx.fillStyle = pal.hat;
    ctx.beginPath();
    ctx.ellipse(0, -10.4, 11, 2.3, facingLeft ? 0.08 : -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Pointed crooked witch-hunter crown
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-6, -10.5);
    ctx.lineTo(-1 + (facingLeft ? 2.4 : -2.4), -18.5);
    ctx.lineTo(5.8, -10.5);
    ctx.closePath();
    ctx.fill();
    // Dark hatband + gleaming gold buckle
    ctx.fillStyle = '#181b29';
    ctx.fillRect(-5.6, -12.4, 11.2, 2);
    ctx.fillStyle = '#ffcf56';
    ctx.fillRect(-1.4 + eyeShift * 0.5, -12.7, 2.8, 2.4);

    // Weapon-specific detailed firearm held along aim angle
    ctx.save();
    ctx.translate(0, 0);
    ctx.rotate(player.aimAngle);
    if (player.weaponId === 'scattergun') {
      // Catacomb Scattergun: curved walnut stock, twin parallel steel barrels, brass breach band
      ctx.fillStyle = '#a87444';
      ctx.fillRect(2, -1.6, 6, 3.2);
      ctx.fillStyle = '#d4dced';
      ctx.fillRect(7, -2.5, 12, 2.1);
      ctx.fillRect(7, 0.3, 12, 2.1);
      ctx.fillStyle = '#ffcf56';
      ctx.fillRect(10, -2.6, 2.4, 5.1);
      ctx.fillRect(17.5, -2.8, 2, 5.5);
    } else if (player.weaponId === 'crossbow') {
      // Belfry Crossbow: heavy iron stock, curved recurve prod limbs, taut cyan bowstring, silver bolt
      ctx.fillStyle = '#9aa6c7';
      ctx.fillRect(4, -1.5, 14, 3);
      ctx.strokeStyle = '#e8effc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(12, -9);
      ctx.quadraticCurveTo(16, 0, 12, 9);
      ctx.stroke();
      ctx.strokeStyle = '#52f4ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(12, -8.5);
      ctx.lineTo(8, 0);
      ctx.lineTo(12, 8.5);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(9, -0.8, 12, 1.6);
    } else {
      // Crypt Revolver: carved grip, brass rotating cylinder, long ribbed silver barrel, iron front sight
      ctx.fillStyle = '#9c6e44';
      ctx.fillRect(5, 0.5, 3, 3.2);
      ctx.fillStyle = '#ffcf56';
      ctx.fillRect(8, -2.2, 4.2, 4.2);
      ctx.fillStyle = '#e4ecff';
      ctx.fillRect(11.5, -1.6, 9, 2.6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18.5, -3, 1.8, 2);
    }

    // Muzzle flash
    if (player.muzzleFlash > 0) {
      ctx.fillStyle = '#ffcf56';
      ctx.beginPath();
      ctx.arc(21, 0, 4.5 + player.muzzleFlash * 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(21, 0, 2 + player.muzzleFlash * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: ProjectileEntity[]): void {
    for (const p of projectiles) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();

      // Velocity streak for crisp ASCII slugs & bolts
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.6, p.radius * 0.9);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.026, p.y - p.vy * 0.026);
      ctx.stroke();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: ParticleSlot[]): void {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p.active) continue;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawLightningArcs(ctx: CanvasRenderingContext2D, arcs: LightningArcVisual[]): void {
    for (const arc of arcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      ctx.strokeStyle = arc.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      const midX = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 16;
      const midY = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 16;
      ctx.lineTo(midX, midY);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private applyDarknessMask(state: WorldRenderState, camX: number, camY: number): void {
    const lctx = this.lightCtx;
    const halfW = WORLD_BUF_W * 0.5;
    const halfH = WORLD_BUF_H * 0.5;

    // Fill darkness mask (leaves ~24% eerie moonlight so outer ASCII graveyard whispers)
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = 'rgba(5, 5, 11, 0.76)';
    lctx.fillRect(0, 0, WORLD_BUF_W, WORLD_BUF_H);

    // Punch out lantern circle + directional aim spotlight cone
    lctx.globalCompositeOperation = 'destination-out';

    const px = state.player.x - camX + halfW;
    const py = state.player.y - camY + halfH;
    const lanternR = state.stats.lanternRadius * 0.96;

    // 1. Tight lantern circle around hunter
    const grad = lctx.createRadialGradient(px, py, lanternR * 0.14, px, py, lanternR);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.92)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    lctx.fillStyle = grad;
    lctx.beginPath();
    lctx.arc(px, py, lanternR, 0, Math.PI * 2);
    lctx.fill();

    // 2. Directional aim spotlight cone (20MTD signature!)
    const coneRange = state.stats.spotlightRange * 1.04;
    const coneHalf = state.stats.spotlightAngle * 0.56;
    const angle = state.player.aimAngle;
    const coneGrad = lctx.createRadialGradient(px, py, 6, px, py, coneRange);
    coneGrad.addColorStop(0, 'rgba(255,255,255,0.98)');
    coneGrad.addColorStop(0.72, 'rgba(255,255,255,0.78)');
    coneGrad.addColorStop(1, 'rgba(255,255,255,0)');
    lctx.fillStyle = coneGrad;
    lctx.beginPath();
    lctx.moveTo(px, py);
    lctx.arc(px, py, coneRange, angle - coneHalf, angle + coneHalf);
    lctx.closePath();
    lctx.fill();

    // 3. Secondary light pools around active Shrines & Relic Chests
    for (const p of state.props) {
      if (p.kind === 'shrine' && !p.shrineUsed) {
        const sx = p.x - camX + halfW;
        const sy = p.y - camY + halfH;
        const sg = lctx.createRadialGradient(sx, sy, 4, sx, sy, 64);
        sg.addColorStop(0, 'rgba(255,255,255,0.95)');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        lctx.fillStyle = sg;
        lctx.beginPath();
        lctx.arc(sx, sy, 64, 0, Math.PI * 2);
        lctx.fill();
      }
    }
    for (const c of state.relicChests) {
      const cx = c.x - camX + halfW;
      const cy = c.y - camY + halfH;
      const cg = lctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
      cg.addColorStop(0, 'rgba(255,255,255,0.95)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = cg;
      lctx.beginPath();
      lctx.arc(cx, cy, 56, 0, Math.PI * 2);
      lctx.fill();
    }

    // Muzzle flash pulse expands light momentarily
    if (state.player.muzzleFlash > 0) {
      const mg = lctx.createRadialGradient(px, py, 8, px, py, lanternR * 1.48);
      mg.addColorStop(0, 'rgba(255,255,255,0.78)');
      mg.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = mg;
      lctx.beginPath();
      lctx.arc(px, py, lanternR * 1.48, 0, Math.PI * 2);
      lctx.fill();
    }

    // Composite darkness mask onto world buffer
    this.ctx.drawImage(this.lightCanvas, 0, 0);

    // Subtle warm bone-amber lantern light wash (kept calm so actors pop brightly in ASCII)
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';
    const warmRing = this.ctx.createRadialGradient(px, py, 8, px, py, lanternR);
    warmRing.addColorStop(0, 'rgba(215, 195, 155, 0.11)');
    warmRing.addColorStop(0.65, 'rgba(155, 160, 185, 0.05)');
    warmRing.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.ctx.fillStyle = warmRing;
    this.ctx.beginPath();
    this.ctx.arc(px, py, lanternR, 0, Math.PI * 2);
    this.ctx.fill();

    const warmCone = this.ctx.createRadialGradient(px, py, 8, px, py, coneRange);
    warmCone.addColorStop(0, 'rgba(225, 205, 165, 0.12)');
    warmCone.addColorStop(0.75, 'rgba(165, 175, 205, 0.05)');
    warmCone.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.ctx.fillStyle = warmCone;
    this.ctx.beginPath();
    this.ctx.moveTo(px, py);
    this.ctx.arc(px, py, coneRange, angle - coneHalf, angle + coneHalf);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.restore();
  }

  private drawPostDarknessEmissives(
    ctx: CanvasRenderingContext2D,
    state: WorldRenderState
  ): void {
    // Glowing enemy eyes peer out of the dark fog, matched to each model's anatomy!
    for (const e of state.enemies) {
      if (e.aiState === 'dying') continue;
      const def = ENEMIES[e.type];
      const bob = Math.abs(Math.sin(e.walkPhase * 9)) * 1.5;
      const faceLeft = Math.cos(e.facing) < 0;
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : def.eyeColor;

      if (e.type === 'boss_weaver') {
        // 4 spider eyes on skull cephalothorax
        ctx.fillRect(e.x - 5.5, e.y - bob + 5, 2.5, 2.5);
        ctx.fillRect(e.x - 2, e.y - bob + 4, 2.5, 2.5);
        ctx.fillRect(e.x + 1, e.y - bob + 4, 2.5, 2.5);
        ctx.fillRect(e.x + 4, e.y - bob + 5, 2.5, 2.5);
      } else if (e.type === 'boss_dawn') {
        ctx.fillRect(e.x - 5, e.y - bob - 15, 3, 3);
        ctx.fillRect(e.x + 2, e.y - bob - 15, 3, 3);
      } else if (e.type === 'boss_bellkeeper') {
        ctx.fillRect(e.x - 5, e.y - bob - 3, 3, 3);
        ctx.fillRect(e.x + 2, e.y - bob - 3, 3, 3);
      } else if (e.type === 'hound') {
        const hx = e.x + (faceLeft ? -11 : 9);
        ctx.fillRect(hx, e.y - bob - 6, 2.2, 2.2);
      } else if (e.type === 'knight') {
        ctx.fillRect(e.x - 3.5, e.y - bob - 11, 7, 1.8);
      } else if (e.type === 'censer') {
        ctx.fillRect(e.x - 3, e.y - bob - 8.5, 2, 2);
        ctx.fillRect(e.x + 1, e.y - bob - 8.5, 2, 2);
      } else {
        const yOff = e.type === 'wisp' ? -2 : -7.5;
        ctx.fillRect(e.x - 3, e.y - bob + yOff, 2, 2);
        ctx.fillRect(e.x + 1, e.y - bob + yOff, 2, 2);
      }
    }

    // Bright cyan XP gem cores stay subtly readable in dim fog
    for (const g of state.xpGems) {
      ctx.fillStyle = '#58f0ff';
      ctx.fillRect(g.x - 1.2, g.y - 1.2, 2.4, 2.4);
    }

    // Lightning arcs glow through darkness
    this.drawLightningArcs(ctx, state.lightningArcs);

    // Diegetic reload arc around cursor & crisp aim reticle in active play
    if (!state.titleDemoMode) {
      const mx = state.player.mouseWorldX;
      const my = state.player.mouseWorldY;
      ctx.strokeStyle = state.player.reloading ? '#f5a623' : '#e5394f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my);
      ctx.lineTo(mx - 2.8, my);
      ctx.moveTo(mx + 2.8, my);
      ctx.lineTo(mx + 8, my);
      ctx.moveTo(mx, my - 8);
      ctx.lineTo(mx, my - 2.8);
      ctx.moveTo(mx, my + 2.8);
      ctx.lineTo(mx, my + 8);
      ctx.stroke();

      if (state.player.reloading) {
        ctx.strokeStyle = '#f5a623';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(
          mx,
          my,
          11,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * state.player.reloadProgress
        );
        ctx.stroke();
      }
    }

    // Floating critical / status sparks
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    for (const ft of state.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }
}
