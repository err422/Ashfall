import { useState } from 'react';
import {
  getHunterById,
  getWeaponById,
  UPGRADE_TREES_META,
  UPGRADES,
} from '../game/content';
import { computeBuildStats, formatClock } from '../game/rules';
import type { GameSettings, HudSnapshot, SaveProgress, UpgradeTreeId } from '../game/types';
import { AsciiBox, AsciiButton } from './AsciiPrimitives';
import { BestiaryPanel } from './BestiaryPanel';
import { SettingsPanel } from './SettingsPanel';

type PauseTab = 'build' | 'stats' | 'settings' | 'bestiary';

interface PauseOverlayProps {
  hud: HudSnapshot;
  save: SaveProgress;
  settings: GameSettings;
  onChangeSettings: (next: GameSettings) => void;
  onResume: () => void;
  onRestart: () => void;
  onAbandonToTitle: () => void;
}

const CORE_TREES: UpgradeTreeId[] = [
  'pyre',
  'rime',
  'tempest',
  'wraith',
  'wyrm',
  'reaper',
  'reload',
  'marksman',
];

export function PauseOverlay({
  hud,
  save,
  settings,
  onChangeSettings,
  onResume,
  onRestart,
  onAbandonToTitle,
}: PauseOverlayProps) {
  const [tab, setTab] = useState<PauseTab>('build');
  const ownedSet = new Set(hud.ownedUpgrades);
  const hunter = getHunterById(hud.hunterId);
  const weapon = getWeaponById(hud.weaponId);
  const stats = computeBuildStats(
    hud.hunterId,
    hud.weaponId,
    hud.ownedUpgrades,
    hud.darknessTier
  );

  const weaponMods = UPGRADES.filter(
    (u) => u.tree === 'weapon_mod' && u.weaponId === hud.weaponId
  );
  const synergies = UPGRADES.filter((u) => u.tree === 'synergy');
  const relics = UPGRADES.filter((u) => u.tree === 'relic' && ownedSet.has(u.id));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070A]/88 overflow-y-auto">
      <div className="w-full max-w-5xl my-auto">
        <AsciiBox
          title="VIGIL PAUSED"
          subtitle={`${hunter.name.toUpperCase()} · ${weapon.name.toUpperCase()} · ${formatClock(
            hud.timeElapsed
          )} ELAPSED`}
          accent="cyan"
        >
          {/* Tab Strip */}
          <div
            role="tablist"
            aria-label="Pause Menu Sections"
            className="flex flex-wrap items-center gap-2 pb-4 mb-4 border-b border-[#252A3C]"
          >
            {(
              [
                ['build', 'BUILD TREE'],
                ['stats', 'RUN STATS'],
                ['settings', 'SETTINGS'],
                ['bestiary', 'BESTIARY'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  tab === id
                    ? 'border-[#38D9E8] bg-[#12202B] text-[#38D9E8]'
                    : 'border-[#2E344A] bg-[#0D0F17] text-[#8C92A4] hover:text-[#E6E2D6]'
                }`}
              >
                {tab === id ? `> ${label}` : label}
              </button>
            ))}
          </div>

          {/* TAB 1: BUILD TREE */}
          {tab === 'build' && (
            <div className="space-y-4 max-h-[430px] overflow-y-auto ascii-scroll pr-1">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {CORE_TREES.map((treeId) => {
                  const meta = UPGRADE_TREES_META[treeId];
                  const nodes = UPGRADES.filter((u) => u.tree === treeId);
                  const count = nodes.filter((n) => ownedSet.has(n.id)).length;
                  return (
                    <div
                      key={treeId}
                      className={`border p-2.5 text-xs ${
                        count > 0
                          ? 'border-[#3D4663] bg-[#10131E]'
                          : 'border-[#212536] bg-[#0A0B11] opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#22273A] pb-1 mb-2">
                        <span className="font-bold text-[#E6E2D6]">
                          [{meta.glyph}] {meta.label}
                        </span>
                        <span className="text-[11px] text-[#38D9E8]">
                          {count}/{nodes.length}
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px]">
                        {nodes.map((node) => {
                          const has = ownedSet.has(node.id);
                          const indent = node.tier === 1 ? '' : node.tier === 2 ? '├─ ' : '└─ ';
                          return (
                            <div
                              key={node.id}
                              className={has ? 'text-[#E6E2D6] font-semibold' : 'text-[#666E87]'}
                            >
                              {indent}
                              {has ? '[●] ' : '[○] '}
                              {node.name}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Weapon Mods & Synergies Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="border border-[#3C3321] bg-[#110F0B] p-3">
                  <div className="font-bold text-[#F5A623] border-b border-[#2E271A] pb-1 mb-2">
                    [#] {weapon.name.toUpperCase()} MOD TREE
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    {weaponMods.map((mod) => {
                      const has = ownedSet.has(mod.id);
                      return (
                        <div
                          key={mod.id}
                          className={has ? 'text-[#F5A623] font-bold' : 'text-[#6E748A]'}
                        >
                          {has ? '[●] ' : '[○] '}
                          {mod.name}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="border border-[#34284D] bg-[#100D18] p-3">
                  <div className="font-bold text-[#A778FF] border-b border-[#28203B] pb-1 mb-2">
                    [%] CROSS-TREE SYNERGIES {relics.length > 0 ? `& RELICS (${relics.length})` : ''}
                  </div>
                  <div className="space-y-1 text-[11px]">
                    {synergies.map((syn) => {
                      const has = ownedSet.has(syn.id);
                      return (
                        <div
                          key={syn.id}
                          className={has ? 'text-[#A778FF] font-bold' : 'text-[#666E87]'}
                        >
                          {has ? '[★] ' : '[·] '}
                          {syn.name}
                        </div>
                      );
                    })}
                    {relics.map((rel) => (
                      <div key={rel.id} className="text-[#F5A623] font-bold">
                        [!] {rel.name}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: RUN STATS */}
          {tab === 'stats' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-[#2B3044] bg-[#0B0C12] p-4 space-y-2">
                <div className="font-bold text-[#38D9E8] border-b border-[#252A3C] pb-1.5">
                  COMBAT LEDGER
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Time Survived</span>
                  <span className="font-bold">{formatClock(hud.runStats.timeSurvived)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Undead Slain</span>
                  <span className="font-bold">{hud.runStats.kills}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Average DPS</span>
                  <span className="font-bold text-[#FF5C72]">{hud.runStats.dps} /s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Total Damage Dealt</span>
                  <span className="font-bold">{hud.runStats.damageDealt}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Manual Accuracy</span>
                  <span className="font-bold">
                    {hud.runStats.accuracy}% ({hud.runStats.shotsHit}/{hud.runStats.shotsFired})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Elemental Procs</span>
                  <span className="font-bold text-[#F5A623]">{hud.runStats.elementalProcs}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Reloads Completed</span>
                  <span className="font-bold">{hud.runStats.reloadsCompleted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Shrines Claimed</span>
                  <span className="font-bold text-[#38D9E8]">{hud.runStats.shrinesClaimed}</span>
                </div>
              </div>

              <div className="border border-[#2B3044] bg-[#0B0C12] p-4 space-y-2">
                <div className="font-bold text-[#F5A623] border-b border-[#252A3C] pb-1.5">
                  ACTIVE WEAPON &amp; SUMMON METRICS
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Bullet Damage</span>
                  <span className="font-bold">
                    {Math.round(stats.damage)} x{stats.pellets}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Crit Chance / Mult</span>
                  <span className="font-bold">
                    {Math.round(stats.critChance * 100)}% / x{stats.critMult.toFixed(1)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Reload Duration</span>
                  <span className="font-bold">{stats.reloadTime.toFixed(2)}s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Pierce / Ricochet</span>
                  <span className="font-bold">
                    {stats.pierce} / {stats.ricochetBounces}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Burn / Frost Chance</span>
                  <span className="font-bold">
                    {Math.round(stats.burnChance * 100)}% / {Math.round(stats.frostChance * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Active Summons</span>
                  <span className="font-bold text-[#38D9E8]">
                    {stats.ghostCount} Ghosts · {stats.scytheCount} Scythes ·{' '}
                    {stats.wyrmActive ? '1 Wyrm' : '0 Wyrm'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C92A4]">Move Speed</span>
                  <span className="font-bold">{Math.round(stats.moveSpeed)} px/s</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SETTINGS */}
          {tab === 'settings' && (
            <SettingsPanel settings={settings} onChange={onChangeSettings} />
          )}

          {/* TAB 4: BESTIARY */}
          {tab === 'bestiary' && <BestiaryPanel save={save} />}

          {/* Footer Action Row */}
          <div className="mt-5 pt-4 border-t border-[#252A3C] flex flex-wrap items-center justify-between gap-3">
            <AsciiButton variant="primary" size="md" onClick={onResume}>
              RESUME VIGIL
            </AsciiButton>
            <div className="flex flex-wrap items-center gap-2">
              <AsciiButton variant="secondary" size="sm" onClick={onRestart}>
                RESTART RUN
              </AsciiButton>
              <AsciiButton variant="danger" size="sm" onClick={onAbandonToTitle}>
                RETURN TO TITLE
              </AsciiButton>
            </div>
          </div>
        </AsciiBox>
      </div>
    </div>
  );
}
