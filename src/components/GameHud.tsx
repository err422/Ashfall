import { getHunterById, getWeaponById } from '../game/content';
import { formatClock } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import { renderAsciiBar } from './AsciiPrimitives';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
}

export function GameHud({ hud, muted, onPause, onToggleMute }: GameHudProps) {
  const hunter = getHunterById(hud.hunterId);
  const weapon = getWeaponById(hud.weaponId);

  const xpRatio = hud.xpToNext > 0 ? hud.xp / hud.xpToNext : 0;
  const lowHp = hud.hp <= 1;

  // Compact ASCII heart sockets
  const hearts: string[] = [];
  for (let i = 0; i < hud.maxHp; i++) {
    hearts.push(i < hud.hp ? '[♥]' : '[♡]');
  }

  // Compact ASCII ammo magazine cylinder
  const ammoSlots: string[] = [];
  const cap = Math.min(12, hud.maxAmmo);
  for (let i = 0; i < cap; i++) {
    ammoSlots.push(i < hud.ammo ? '|' : '.');
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none p-3 md:p-4 flex flex-col justify-between">
      {/* Subtle crimson danger perimeter border at 1 HP */}
      {lowHp && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none border-4 border-[#E5394F]/55"
        />
      )}

      {/* TOP PERIMETER CLUSTER */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Vitality & Soul XP */}
        <div className="bg-[#08090F]/88 border border-[#32384E] px-3 py-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-bold text-[#E6E2D6]">{hunter.name.toUpperCase()}</span>
            <span
              className={`font-bold tracking-wider ${
                lowHp ? 'text-[#FF5C72] phosphor-crimson' : 'text-[#E5394F]'
              }`}
              aria-label={`Health ${hud.hp} of ${hud.maxHp}`}
            >
              {hearts.join('')}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#38D9E8]">
            <span className="font-bold">LV.{String(hud.level).padStart(2, '0')}</span>
            <span aria-hidden="true">[{renderAsciiBar(xpRatio, 14, '█', '░')}]</span>
            <span className="text-[#8C92A4]">
              {hud.xp}/{hud.xpToNext}
            </span>
          </div>
        </div>

        {/* Top-Center: Dawn Countdown Clock & Active Boss Bar */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="bg-[#08090F]/90 border border-[#3A4058] px-4 py-1.5 text-center">
            <div className="text-[10px] tracking-[0.2em] text-[#8C92A4]">
              {hud.endlessMode ? 'ENDLESS DAWN' : 'UNTIL DAWN'}
            </div>
            <div
              className={`text-xl md:text-2xl font-bold tracking-widest leading-tight ${
                hud.endlessMode
                  ? 'text-[#FF5C72] phosphor-crimson'
                  : hud.timeRemaining <= 60
                    ? 'text-[#F5A623] phosphor-amber'
                    : 'text-[#E6E2D6] phosphor-bone'
              }`}
              data-testid="hud-timer"
            >
              {hud.endlessMode
                ? `+${formatClock(Math.max(0, hud.timeElapsed - 600))}`
                : formatClock(hud.timeRemaining)}
            </div>
          </div>

          {/* Boss HP Bar */}
          {hud.activeBoss && (
            <div className="bg-[#120A0E]/95 border border-[#E5394F] px-3 py-1.5 text-center min-w-[260px] md:min-w-[340px]">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-[#FF5C72] phosphor-crimson">
                  {hud.activeBoss.name.toUpperCase()}
                </span>
                <span className="text-[#8C92A4]">
                  PHASE {hud.activeBoss.phase} · {hud.activeBoss.hp}/{hud.activeBoss.maxHp}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-[#E5394F] tracking-tight">
                [{renderAsciiBar(hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp), 28, '█', '░')}]
              </div>
            </div>
          )}

          {/* Shrine Ritual Channeling Meter */}
          {hud.activeShrineProgress !== null && hud.activeShrineLabel && (
            <div className="bg-[#09151A]/95 border border-[#38D9E8] px-3 py-1 text-[11px] text-[#38D9E8] phosphor-cyan">
              {hud.activeShrineLabel} [{renderAsciiBar(hud.activeShrineProgress, 16, '█', '░')}]
            </div>
          )}

          {/* Transient Event Banner */}
          {hud.bannerMessage && (
            <div
              className={`px-3 py-1 text-xs font-bold tracking-wider border bg-[#0A0B11]/95 ${
                hud.bannerTone === 'crimson'
                  ? 'border-[#E5394F] text-[#FF5C72] phosphor-crimson'
                  : hud.bannerTone === 'amber'
                    ? 'border-[#F5A623] text-[#F5A623] phosphor-amber'
                    : 'border-[#38D9E8] text-[#38D9E8] phosphor-cyan'
              }`}
            >
              ══ {hud.bannerMessage} ══
            </div>
          )}
        </div>

        {/* Top-Right: Kills, Darkness & Compact Utility Controls */}
        <div className="flex items-start gap-2">
          <div className="bg-[#08090F]/88 border border-[#32384E] px-3 py-2 text-right text-xs">
            <div className="text-[#E6E2D6] font-bold" data-testid="hud-kills">
              SLAIN: {String(hud.kills).padStart(4, '0')}
            </div>
            <div className="text-[11px] text-[#8C92A4]">
              DARKNESS {hud.darknessTier} · TOMES {hud.ownedUpgrades.length}
            </div>
          </div>

          <div className="flex flex-col gap-1 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="px-2.5 py-1 text-[11px] font-bold bg-[#0B0D14]/92 border border-[#4A516B] text-[#E6E2D6] hover:border-[#38D9E8] hover:text-[#38D9E8] whitespace-nowrap cursor-pointer"
            >
              [P] PAUSE
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="px-2.5 py-1 text-[11px] font-bold bg-[#0B0D14]/92 border border-[#4A516B] text-[#8C92A4] hover:border-[#F5A623] hover:text-[#F5A623] whitespace-nowrap cursor-pointer"
            >
              [M] {muted ? 'MUTED' : 'AUDIO'}
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM PERIMETER CLUSTER */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Weapon & Magazine Readout */}
        <div className="bg-[#08090F]/88 border border-[#32384E] px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-4">
            <span className="font-bold text-[#F5A623]">{weapon.name.toUpperCase()}</span>
            <span className="text-[#E6E2D6] font-bold" data-testid="hud-ammo">
              {hud.reloading ? 'RELOADING' : `${hud.ammo}/${hud.maxAmmo}`}
            </span>
          </div>
          {hud.reloading ? (
            <div className="mt-1 text-[11px] text-[#F5A623] phosphor-amber">
              [{renderAsciiBar(hud.reloadProgress, 14, '▓', '░')}]
            </div>
          ) : (
            <div className="mt-1 text-xs tracking-widest text-[#E6E2D6]">
              [{ammoSlots.join('')}]
              <span className="ml-2 text-[10px] tracking-normal text-[#8C92A4]">[R] RELOAD</span>
            </div>
          )}
        </div>

        {/* Bottom-Right: Minimal live controls reminder */}
        <div className="hidden sm:block text-[11px] text-[#7D849A] bg-[#08090F]/75 px-2.5 py-1 border border-[#232737]">
          WASD Move · Click Shoot · R Reload
        </div>
      </div>
    </div>
  );
}
