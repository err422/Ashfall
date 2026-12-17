import { AsciiButton } from './AsciiPrimitives';
import type { SaveProgress } from '../game/types';
import { formatClock } from '../game/rules';

const TITLE_ASCII_ART = [
  '  █████╗ ███████╗██╗  ██╗███████╗ █████╗ ██╗     ██╗     ',
  ' ██╔══██╗██╔════╝██║  ██║██╔════╝██╔══██╗██║     ██║     ',
  ' ███████║███████╗███████║█████╗  ███████║██║     ██║     ',
  ' ██╔══██║╚════██║██╔══██║██╔══╝  ██╔══██║██║     ██║     ',
  ' ██║  ██║███████║██║  ██║██║     ██║  ██║███████╗███████╗',
  ' ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝     ╚═╝  ╚═╝╚══════╝╚══════╝',
];

const SUBTITLE_ASCII = '═══════════  VIGIL OF TEN MINUTES  ═══════════';

interface TitleScreenProps {
  save: SaveProgress;
  onStart: () => void;
  onOpenBestiary: () => void;
  onOpenSettings: () => void;
}

export function TitleScreen({
  save,
  onStart,
  onOpenBestiary,
  onOpenSettings,
}: TitleScreenProps) {
  const bestiarySeen = Object.values(save.bestiary).filter((b) => b.seen).length;
  const bestiaryTotal = Object.keys(save.bestiary).length;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Subtle dark left scrim over live ASCII graveyard so typography reads with crisp contrast */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-r from-[#07070A]/90 via-[#07070A]/58 to-transparent"
      />

      {/* Top quiet header mark */}
      <div className="relative z-10 flex items-center justify-between text-xs text-[#8C92A4]">
        <span>NECROPOLIS TERMINAL · PHOSPHOR ASCII CRT</span>
        <span>
          DARKNESS TIER {save.highestDarknessUnlocked} UNLOCKED · BEST VIGIL{' '}
          {formatClock(save.bestSurvivalSeconds)}
        </span>
      </div>

      {/* Main Focal Lockup on left-center negative space */}
      <div className="relative z-10 max-w-3xl my-auto pointer-events-auto">
        <div className="mb-3 text-xs tracking-[0.22em] text-[#38D9E8] phosphor-cyan">
          ╔══ CURSED GRAVEYARD SURVIVAL ROGUELITE ══╗
        </div>

        <pre
          aria-label="Ashfall Vigil"
          className="ascii-art text-[10px] sm:text-xs md:text-sm font-bold text-[#E6E2D6] phosphor-bone overflow-x-auto"
        >
          {TITLE_ASCII_ART.join('\n')}
        </pre>

        <div className="mt-2 text-xs md:text-sm font-semibold tracking-wider text-[#FF5C72] phosphor-crimson">
          {SUBTITLE_ASCII}
        </div>

        <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#B6BCCB]">
          Hold the lantern steady through ten minutes of rising undead, draft branching elemental
          and summon tomes, and break the Warden of the Pale Dawn.
        </p>

        {/* Primary & Secondary ASCII Menu Actions (<= 3 actions) */}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <AsciiButton
            variant="primary"
            size="lg"
            data-start="true"
            onClick={onStart}
          >
            START VIGIL
          </AsciiButton>

          <AsciiButton variant="secondary" size="md" onClick={onOpenBestiary}>
            BESTIARY ({bestiarySeen}/{bestiaryTotal})
          </AsciiButton>

          <AsciiButton variant="secondary" size="md" onClick={onOpenSettings}>
            SETTINGS
          </AsciiButton>
        </div>

        {/* Clean unboxed progression ledger */}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8C92A4]">
          <span>
            Hunters {save.unlockedHunters.length}/5
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Weapons {save.unlockedWeapons.length}/3
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Undead Slain {save.totalKills}
          </span>
        </div>
      </div>

      {/* Flat borderless bottom control hint line */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C92A4]">
        <span>WASD Move · Left-Click Shoot · R Reload · P / Esc Pause · M Mute</span>
        <span>Press Enter or Space to open Armory</span>
      </div>
    </div>
  );
}
