import { useState } from 'react';
import { ENEMIES } from '../game/content';
import type { EnemyTypeId, SaveProgress } from '../game/types';

interface BestiaryPanelProps {
  save: SaveProgress;
}

const ENEMY_ORDER: EnemyTypeId[] = [
  'ghoul',
  'wisp',
  'archer',
  'hound',
  'censer',
  'knight',
  'boss_bellkeeper',
  'boss_weaver',
  'boss_dawn',
];

export function BestiaryPanel({ save }: BestiaryPanelProps) {
  const [selectedId, setSelectedId] = useState<EnemyTypeId>('ghoul');
  const def = ENEMIES[selectedId];
  const progress = save.bestiary[selectedId] ?? { seen: false, kills: 0 };

  const seenCount = ENEMY_ORDER.filter((id) => save.bestiary[id]?.seen).length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
      {/* Left list of undead & bosses */}
      <div className="md:col-span-5 flex flex-col gap-1.5 max-h-[420px] overflow-y-auto ascii-scroll pr-1">
        <div className="text-xs text-[#8C92A4] pb-1.5 border-b border-[#252A3C] flex justify-between">
          <span>NECROPOLIS LEDGER</span>
          <span>
            DISCOVERED {seenCount}/{ENEMY_ORDER.length}
          </span>
        </div>
        {ENEMY_ORDER.map((id) => {
          const item = ENEMIES[id];
          const entry = save.bestiary[id] ?? { seen: false, kills: 0 };
          const active = selectedId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedId(id)}
              className={`w-full text-left px-3 py-2 border text-xs transition-colors cursor-pointer ${
                active
                  ? 'border-[#38D9E8] bg-[#111A24] text-[#E6E2D6]'
                  : 'border-[#24293B] bg-[#0B0C12] text-[#9BA2B8] hover:border-[#4A516B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold truncate">
                  {active ? '> ' : '  '}
                  {item.isBoss ? '[BOSS] ' : ''}
                  {item.name}
                </span>
                <span className="text-[11px] text-[#8C92A4] whitespace-nowrap">
                  {entry.seen ? `${entry.kills} SLAIN` : 'UNSEEN'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Right detail folio */}
      <div className="md:col-span-7 border border-[#2B3044] bg-[#0A0B11] p-4 flex flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-[#252A3C] pb-2">
          <div>
            <div
              className={`text-base font-bold ${
                def.isBoss ? 'text-[#FF5C72] phosphor-crimson' : 'text-[#E6E2D6] phosphor-bone'
              }`}
            >
              {def.name}
            </div>
            <div className="text-xs text-[#8C92A4]">
              {def.role} · {progress.seen ? 'DOCUMENTED' : 'RUMORED IN ARCHIVES'}
            </div>
          </div>
          <div className="text-right text-xs">
            <div className="text-[#38D9E8] font-bold">SLAIN: {progress.kills}</div>
            <div className="text-[#8C92A4]">BASE HP: {def.baseHp}</div>
          </div>
        </div>

        <div className="my-4 py-4 border border-[#1E2232] bg-[#07080D] flex items-center justify-center">
          <pre
            className="ascii-art text-sm font-bold"
            style={{ color: def.color }}
          >
            {def.asciiArt.join('\n')}
          </pre>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <div className="text-[#38D9E8] font-bold mb-1">BEHAVIOR &amp; TELEGRAPH</div>
            <p className="text-[#C4C9D8] leading-relaxed">{def.behavior}</p>
          </div>
          <div>
            <div className="text-[#F5A623] font-bold mb-1">FIELD NOTES</div>
            <p className="text-[#9BA2B8] leading-relaxed">{def.lore}</p>
          </div>
          <div className="pt-2 border-t border-[#222638] flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-[#8C92A4]">
            <span>BASE SPEED: {def.speed}</span>
            <span>SOUL XP: +{def.xpValue}</span>
            <span>CLASS: {def.isBoss ? 'BOSS SEAL' : 'NECROPOLIS HORDE'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
