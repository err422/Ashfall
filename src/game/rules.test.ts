import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBuildStats,
  draftUpgrades,
  evaluateUnlocks,
  formatClock,
  generateChunkProps,
  getEligibleUpgrades,
  getWaveParameters,
  SPAWN_SAFE_RADIUS,
  xpRequiredForLevel,
} from './rules';
import { createDefaultSave } from './storage';

test('branching upgrade trees enforce tier prerequisites and weapon-mod scoping', () => {
  const initialEligible = getEligibleUpgrades([], 'revolver');
  const ids = new Set(initialEligible.map((u) => u.id));

  // Tier 1 nodes should be available, Tier 2/3 and synergies should be locked
  assert.ok(ids.has('pyre_1'));
  assert.ok(ids.has('rime_1'));
  assert.ok(ids.has('mod_rev_fan'));
  assert.equal(ids.has('pyre_2a'), false);
  assert.equal(ids.has('syn_frostfire'), false);

  // Other weapon mods must be excluded
  assert.equal(ids.has('mod_sg_choke'), false);
  assert.equal(ids.has('mod_xb_twin'), false);

  // Owning pyre_1 unlocks pyre_2a and pyre_2b but not pyre_3
  const afterPyre1 = new Set(getEligibleUpgrades(['pyre_1'], 'revolver').map((u) => u.id));
  assert.ok(afterPyre1.has('pyre_2a'));
  assert.ok(afterPyre1.has('pyre_2b'));
  assert.equal(afterPyre1.has('pyre_3'), false);

  // Owning pyre_1 + rime_1 unlocks Frostfire Cataclysm cross-tree synergy
  const afterBoth = new Set(getEligibleUpgrades(['pyre_1', 'rime_1'], 'revolver').map((u) => u.id));
  assert.ok(afterBoth.has('syn_frostfire'));
});

test('draftUpgrades returns unique requested cards and relic-only drafts return relics', () => {
  const draft = draftUpgrades(['pyre_1', 'rime_1'], 'scattergun', 3, () => 0.42, false);
  assert.equal(draft.length, 3);
  assert.equal(new Set(draft.map((d) => d.id)).size, 3);
  assert.ok(draft.every((d) => !d.isRelic));

  const relics = draftUpgrades([], 'scattergun', 3, () => 0.1, true);
  assert.equal(relics.length, 3);
  assert.ok(relics.every((r) => r.isRelic));
});

test('computeBuildStats combines hunter passives, weapon mods, elemental trees, and synergies', () => {
  const stats = computeBuildStats(
    'nyx',
    'crossbow',
    ['wraith_1', 'marksman_2a', 'syn_spectralvolley', 'mod_xb_twin', 'reload_1'],
    2
  );

  // Nyx starts with 1 ghost + wraith_1 adds 1 = 2
  assert.equal(stats.ghostCount, 2);
  // Crossbow base 1 + marksman_2a (+1) + mod_xb_twin (+1) = 3 bolts
  assert.equal(stats.pellets, 3);
  assert.equal(stats.spectralVolley, true);
  assert.equal(stats.reloadNovaDamage, 48);
  // Darkness 2 reduces lantern radius compared to Darkness 0
  const d0 = computeBuildStats('nyx', 'crossbow', [], 0);
  assert.ok(stats.lanternRadius < d0.lanternRadius);
});

test('spawn chunk clearing is strictly unobstructed around (0, 0)', () => {
  const centerProps = generateChunkProps(0, 0);
  for (const prop of centerProps) {
    assert.ok(
      Math.hypot(prop.x, prop.y) >= SPAWN_SAFE_RADIUS,
      `Prop ${prop.id} spawned inside safe clearing`
    );
  }
  // Adjacent chunks are deterministic
  const a = generateChunkProps(2, -1);
  const b = generateChunkProps(2, -1);
  assert.deepEqual(a, b);
});

test('wave scaling ramps multi-knob difficulty and stays approachable at t=0', () => {
  const start = getWaveParameters(4, 0, false);
  const mid = getWaveParameters(320, 0, false);
  const endless = getWaveParameters(780, 2, true);

  assert.ok(start.spawnInterval > mid.spawnInterval);
  assert.ok(mid.maxEnemies > start.maxEnemies);
  assert.ok(mid.packCount > start.packCount);
  assert.ok(endless.hpScale > mid.hpScale);
  assert.equal(start.weights.length, 1); // Only ghouls in the opening seconds
  assert.ok(mid.weights.length >= 6); // All 6 archetypes active by 5+ minutes
});

test('evaluateUnlocks unlocks hunters, crossbow, and next darkness tier cleanly', () => {
  const base = createDefaultSave();
  const { next, newlyUnlocked } = evaluateUnlocks(base, {
    timeSurvived: 600,
    victory: true,
    darknessTier: 0,
    killsThisRun: 240,
    elementalProcsThisRun: 140,
    miniBossesSlainThisRun: 2,
  });

  assert.ok(next.unlockedHunters.includes('marrow'));
  assert.ok(next.unlockedHunters.includes('orin'));
  assert.ok(next.unlockedHunters.includes('nyx'));
  assert.ok(next.unlockedWeapons.includes('crossbow'));
  assert.equal(next.highestDarknessUnlocked, 1);
  assert.equal(newlyUnlocked.length, 5);
});

test('XP curve and clock formatting stay well-formed', () => {
  assert.ok(xpRequiredForLevel(2) > xpRequiredForLevel(1));
  assert.ok(xpRequiredForLevel(10) > xpRequiredForLevel(5));
  assert.equal(formatClock(600), '10:00');
  assert.equal(formatClock(65), '01:05');
  assert.equal(formatClock(-5), '00:00');
});
