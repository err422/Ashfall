import { DARKNESS_TIERS, getUpgradeById, HUNTERS, WEAPONS } from '../game/content';
import type { HunterId, SaveProgress, WeaponId } from '../game/types';
import { AsciiBox, AsciiButton } from './AsciiPrimitives';

interface ArmoryModalProps {
  save: SaveProgress;
  selectedHunter: HunterId;
  selectedWeapon: WeaponId;
  selectedDarkness: number;
  onSelectHunter: (id: HunterId) => void;
  onSelectWeapon: (id: WeaponId) => void;
  onSelectDarkness: (tier: number) => void;
  onBeginRun: () => void;
  onBack: () => void;
}

export function ArmoryModal({
  save,
  selectedHunter,
  selectedWeapon,
  selectedDarkness,
  onSelectHunter,
  onSelectWeapon,
  onSelectDarkness,
  onBeginRun,
  onBack,
}: ArmoryModalProps) {
  const activeHunter = HUNTERS.find((h) => h.id === selectedHunter) ?? HUNTERS[0];
  const activeWeapon = WEAPONS.find((w) => w.id === selectedWeapon) ?? WEAPONS[0];
  const activeDarkness = DARKNESS_TIERS[selectedDarkness] ?? DARKNESS_TIERS[0];

  const isHunterUnlocked = (id: HunterId) => save.unlockedHunters.includes(id);
  const isWeaponUnlocked = (id: WeaponId) => save.unlockedWeapons.includes(id);
  const isDarknessUnlocked = (tier: number) => tier <= save.highestDarknessUnlocked;

  const canBegin =
    isHunterUnlocked(selectedHunter) &&
    isWeaponUnlocked(selectedWeapon) &&
    isDarknessUnlocked(selectedDarkness);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 md:p-6 bg-[#07070A]/88 overflow-y-auto">
      <div className="w-full max-w-6xl my-auto">
        <AsciiBox
          title="ARMORY & VIGIL PREPARATION"
          subtitle="SELECT HUNTER · WEAPON · DARKNESS TIER"
          accent="crimson"
        >
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* COLUMN 1: HUNTERS */}
            <section className="flex flex-col border border-[#2B3044] bg-[#0B0C12] p-3.5">
              <div className="flex items-center justify-between border-b border-[#2B3044] pb-2 mb-3">
                <span className="text-xs font-bold tracking-wider text-[#38D9E8]">
                  01. HUNTERS ({save.unlockedHunters.length}/{HUNTERS.length})
                </span>
                <span className="text-xs text-[#8C92A4]">PASSIVE + HP</span>
              </div>

              {/* Selected Hunter ASCII Portrait */}
              <div className="flex items-center gap-4 border border-[#252A3B] bg-[#08090E] p-3 mb-3">
                <pre className="ascii-art text-[11px] text-[#E6E2D6] shrink-0">
                  {activeHunter.asciiPortrait.join('\n')}
                </pre>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#E6E2D6] truncate">
                    {activeHunter.name}
                  </div>
                  <div className="text-xs text-[#8C92A4]">{activeHunter.title}</div>
                  <div className="mt-1.5 text-xs text-[#FF5C72]">
                    {'[♥]'.repeat(activeHunter.maxHp)} ({activeHunter.maxHp} HP)
                  </div>
                  <div className="mt-1.5 text-xs font-semibold text-[#38D9E8]">
                    {activeHunter.passiveName}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#B6BCCB]">
                    {activeHunter.passiveDesc}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {HUNTERS.map((h) => {
                  const unlocked = isHunterUnlocked(h.id);
                  const active = selectedHunter === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectHunter(h.id)}
                      className={`w-full text-left px-3 py-2 border text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? 'border-[#38D9E8] bg-[#131C26] text-[#E6E2D6]'
                          : 'border-[#252A3B] bg-[#0F1119] text-[#A4ABBD] hover:border-[#4A516B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold whitespace-nowrap">
                          {active ? '> ' : '  '}
                          {h.name} · {h.title}
                        </span>
                        <span className="whitespace-nowrap text-[#FF5C72]">
                          {unlocked ? `${h.maxHp} HP` : 'LOCKED'}
                        </span>
                      </div>
                      {!unlocked && (
                        <div className="mt-0.5 text-[11px] text-[#8C92A4] pl-3">
                          Unlock: {h.unlockRequirementText}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* COLUMN 2: WEAPONS & MOD PREVIEW */}
            <section className="flex flex-col border border-[#2B3044] bg-[#0B0C12] p-3.5">
              <div className="flex items-center justify-between border-b border-[#2B3044] pb-2 mb-3">
                <span className="text-xs font-bold tracking-wider text-[#F5A623]">
                  02. ARSENAL ({save.unlockedWeapons.length}/{WEAPONS.length})
                </span>
                <span className="text-xs text-[#8C92A4]">MODDABLE ARMS</span>
              </div>

              {/* Selected Weapon Diagram */}
              <div className="border border-[#252A3B] bg-[#08090E] p-3 mb-3">
                <pre className="ascii-art text-[11px] text-[#F5A623] overflow-x-auto">
                  {activeWeapon.asciiArt.join('\n')}
                </pre>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#E6E2D6]">{activeWeapon.name}</span>
                  <span className="text-[#8C92A4]">{activeWeapon.archetype}</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#B6BCCB]">
                  {activeWeapon.description}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#A4ABBD] border-t border-[#1D2130] pt-2">
                  <span>
                    DMG: {activeWeapon.damage}
                    {activeWeapon.pellets > 1 ? ` x${activeWeapon.pellets}` : ''}
                  </span>
                  <span>MAG: {activeWeapon.magazineSize} rounds</span>
                  <span>RELOAD: {activeWeapon.reloadTime.toFixed(2)}s</span>
                  <span>CRIT: {Math.round(activeWeapon.critChance * 100)}%</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 mb-3">
                {WEAPONS.map((w) => {
                  const unlocked = isWeaponUnlocked(w.id);
                  const active = selectedWeapon === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectWeapon(w.id)}
                      className={`w-full text-left px-3 py-2 border text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? 'border-[#F5A623] bg-[#1E1810] text-[#E6E2D6]'
                          : 'border-[#252A3B] bg-[#0F1119] text-[#A4ABBD] hover:border-[#4A516B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold whitespace-nowrap">
                          {active ? '> ' : '  '}
                          {w.name}
                        </span>
                        <span className="text-[#F5A623] whitespace-nowrap">
                          {unlocked ? `${w.magazineSize} MAG` : 'LOCKED'}
                        </span>
                      </div>
                      {!unlocked && (
                        <div className="mt-0.5 text-[11px] text-[#8C92A4] pl-3">
                          Unlock: {w.unlockRequirementText}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Weapon-Specific Mods Preview */}
              <div className="mt-auto border-t border-[#252A3B] pt-2.5">
                <div className="text-[11px] font-bold text-[#F5A623] mb-1.5">
                  EXCLUSIVE WEAPON MOD TREE:
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#B6BCCB]">
                  {activeWeapon.modIds.map((modId) => {
                    const mod = getUpgradeById(modId);
                    if (!mod) return null;
                    return (
                      <div
                        key={mod.id}
                        className="border border-[#232838] bg-[#0E1017] px-2 py-1 truncate"
                        title={mod.description}
                      >
                        # {mod.name}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* COLUMN 3: DARKNESS TIERS & LAUNCH */}
            <section className="flex flex-col border border-[#2B3044] bg-[#0B0C12] p-3.5">
              <div className="flex items-center justify-between border-b border-[#2B3044] pb-2 mb-3">
                <span className="text-xs font-bold tracking-wider text-[#FF5C72]">
                  03. DARKNESS TIER
                </span>
                <span className="text-xs text-[#8C92A4]">10:00 + ENDLESS</span>
              </div>

              <div className="flex flex-col gap-1.5 mb-3">
                {DARKNESS_TIERS.map((tier) => {
                  const unlocked = isDarknessUnlocked(tier.tier);
                  const active = selectedDarkness === tier.tier;
                  return (
                    <button
                      key={tier.tier}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectDarkness(tier.tier)}
                      className={`w-full text-left px-3 py-2 border text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'border-[#E5394F] bg-[#211017] text-[#E6E2D6]'
                          : 'border-[#252A3B] bg-[#0F1119] text-[#A4ABBD] hover:border-[#4A516B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate">
                          {active ? '> ' : '  '}
                          {tier.name}
                        </span>
                        <span className="text-[11px] shrink-0 text-[#8C92A4]">
                          {unlocked ? `x${tier.enemyHpMult.toFixed(1)} HP` : 'LOCKED'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border border-[#252A3B] bg-[#08090E] p-3 text-xs text-[#B6BCCB] mb-4">
                <div className="font-bold text-[#FF5C72] mb-1">{activeDarkness.name}</div>
                <p className="leading-relaxed text-[11px]">{activeDarkness.summary}</p>
                <div className="mt-2 pt-2 border-t border-[#1D2130] text-[11px] text-[#8C92A4]">
                  Defeat the 10:00 Dawn Boss to unlock the next Darkness Tier and Endless Dawn.
                </div>
              </div>

              <div className="mt-auto flex flex-col gap-2">
                <AsciiButton
                  variant="primary"
                  size="lg"
                  disabled={!canBegin}
                  onClick={onBeginRun}
                  className="w-full"
                >
                  BEGIN VIGIL
                </AsciiButton>
                <AsciiButton
                  variant="secondary"
                  size="sm"
                  onClick={onBack}
                  className="w-full"
                >
                  RETURN TO TITLE
                </AsciiButton>
              </div>
            </section>
          </div>
        </AsciiBox>
      </div>
    </div>
  );
}
