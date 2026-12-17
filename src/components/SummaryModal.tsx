import { getHunterById, getUpgradeById, getWeaponById } from '../game/content';
import { formatClock } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import { AsciiBox, AsciiButton } from './AsciiPrimitives';

interface SummaryModalProps {
  hud: HudSnapshot;
  onEnterEndless: () => void;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export function SummaryModal({
  hud,
  onEnterEndless,
  onPlayAgain,
  onReturnTitle,
}: SummaryModalProps) {
  const hunter = getHunterById(hud.hunterId);
  const weapon = getWeaponById(hud.weaponId);
  const isVictory = hud.victory;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070A]/90 overflow-y-auto">
      <div className="w-full max-w-3xl my-auto">
        <AsciiBox
          title={isVictory ? 'DAWN BREAKS OVER THE NECROPOLIS' : 'THE LANTERN HAS GONE DARK'}
          subtitle={`${hunter.name.toUpperCase()} · ${weapon.name.toUpperCase()} · DARKNESS ${
            hud.darknessTier
          }`}
          accent={isVictory ? 'amber' : 'crimson'}
        >
          <div className="text-center pb-4 mb-4 border-b border-[#252A3C]">
            <pre
              className={`ascii-art text-xs sm:text-sm font-bold inline-block ${
                isVictory ? 'text-[#F5A623] phosphor-amber' : 'text-[#FF5C72] phosphor-crimson'
              }`}
            >
              {isVictory
                ? [
                    '╔══════════════════════════════════════╗',
                    '║    V I G I L   C O M P L E T E D     ║',
                    '╚══════════════════════════════════════╝',
                  ].join('\n')
                : [
                    '╔══════════════════════════════════════╗',
                    '║        C L A I M E D   B Y           ║',
                    '║         T H E   D A R K              ║',
                    '╚══════════════════════════════════════╝',
                  ].join('\n')}
            </pre>
          </div>

          {/* Key 3-tile metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 text-center">
            <div className="border border-[#2B3044] bg-[#0B0C12] p-3">
              <div className="text-[11px] text-[#8C92A4]">TIME SURVIVED</div>
              <div className="mt-1 text-xl font-bold text-[#E6E2D6]">
                {formatClock(hud.runStats.timeSurvived)}
              </div>
              <div className="text-[11px] text-[#8C92A4]">
                {hud.endlessMode ? 'ENDLESS DAWN' : 'OF 10:00 VIGIL'}
              </div>
            </div>

            <div className="border border-[#2B3044] bg-[#0B0C12] p-3">
              <div className="text-[11px] text-[#8C92A4]">UNDEAD SLAIN</div>
              <div className="mt-1 text-xl font-bold text-[#38D9E8]">{hud.runStats.kills}</div>
              <div className="text-[11px] text-[#8C92A4]">LEVEL {hud.level} REACHED</div>
            </div>

            <div className="border border-[#2B3044] bg-[#0B0C12] p-3">
              <div className="text-[11px] text-[#8C92A4]">AVERAGE DPS</div>
              <div className="mt-1 text-xl font-bold text-[#FF5C72]">{hud.runStats.dps} /s</div>
              <div className="text-[11px] text-[#8C92A4]">
                ACCURACY {hud.runStats.accuracy}%
              </div>
            </div>
          </div>

          {/* Newly Unlocked Banners */}
          {hud.newlyUnlocked.length > 0 && (
            <div className="mb-4 border border-[#F5A623] bg-[#1A140B] p-3 text-xs">
              <div className="font-bold text-[#F5A623] mb-1.5">
                ★ NEW UNLOCKS RECORDED IN ARMORY:
              </div>
              <ul className="space-y-1 text-[#E6E2D6]">
                {hud.newlyUnlocked.map((msg) => (
                  <li key={msg}>+ {msg}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Acquired Tomes Summary */}
          <div className="mb-5 border border-[#252A3C] bg-[#0B0C12] p-3 text-xs">
            <div className="flex items-center justify-between text-[#8C92A4] mb-1.5">
              <span>ACQUIRED TOMES ({hud.ownedUpgrades.length})</span>
              <span>
                PROCS: {hud.runStats.elementalProcs} · SHRINES: {hud.runStats.shrinesClaimed}
              </span>
            </div>
            {hud.ownedUpgrades.length === 0 ? (
              <div className="text-[#666E87]">No tomes drafted during this vigil.</div>
            ) : (
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#C4C9D8]">
                {hud.ownedUpgrades.map((id) => {
                  const node = getUpgradeById(id);
                  if (!node) return null;
                  return (
                    <span key={id}>
                      [{node.glyph}] {node.name}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {isVictory && !hud.endlessMode && (
                <AsciiButton variant="primary" size="md" onClick={onEnterEndless}>
                  ENTER ENDLESS DAWN
                </AsciiButton>
              )}
              <AsciiButton
                variant={isVictory && !hud.endlessMode ? 'secondary' : 'primary'}
                size="md"
                data-start="true"
                onClick={onPlayAgain}
              >
                PLAY AGAIN
              </AsciiButton>
            </div>
            <AsciiButton variant="secondary" size="sm" onClick={onReturnTitle}>
              RETURN TO TITLE
            </AsciiButton>
          </div>
        </AsciiBox>
      </div>
    </div>
  );
}
