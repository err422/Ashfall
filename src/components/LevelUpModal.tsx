import { useEffect, useState } from 'react';
import { UPGRADE_TREES_META } from '../game/content';
import type { UpgradeNodeDef } from '../game/types';
import { AsciiBox, AsciiButton } from './AsciiPrimitives';

interface LevelUpModalProps {
  level: number;
  source: 'levelup' | 'relic';
  choices: UpgradeNodeDef[];
  onSelect: (id: string) => void;
}

const ACCENT_STYLES: Record<
  UpgradeNodeDef['accent'],
  { border: string; activeBorder: string; title: string; badge: string }
> = {
  crimson: {
    border: 'border-[#54242D] hover:border-[#E5394F] hover:bg-[#190D12]',
    activeBorder: 'border-[#FF5C72] bg-[#211017]',
    title: 'text-[#FF5C72] phosphor-crimson',
    badge: 'text-[#FF5C72]',
  },
  cyan: {
    border: 'border-[#1F4A54] hover:border-[#38D9E8] hover:bg-[#0D1A21]',
    activeBorder: 'border-[#38D9E8] bg-[#10222B]',
    title: 'text-[#38D9E8] phosphor-cyan',
    badge: 'text-[#38D9E8]',
  },
  amber: {
    border: 'border-[#523B17] hover:border-[#F5A623] hover:bg-[#1A140B]',
    activeBorder: 'border-[#F5A623] bg-[#21180B]',
    title: 'text-[#F5A623] phosphor-amber',
    badge: 'text-[#F5A623]',
  },
  violet: {
    border: 'border-[#3D2E61] hover:border-[#A778FF] hover:bg-[#151021]',
    activeBorder: 'border-[#A778FF] bg-[#1C142E]',
    title: 'text-[#A778FF]',
    badge: 'text-[#A778FF]',
  },
  bone: {
    border: 'border-[#394059] hover:border-[#8C95B5] hover:bg-[#151824]',
    activeBorder: 'border-[#E6E2D6] bg-[#1A1E2C]',
    title: 'text-[#E6E2D6] phosphor-bone',
    badge: 'text-[#B6BCCB]',
  },
};

export function LevelUpModal({ level, source, choices, onSelect }: LevelUpModalProps) {
  const isRelic = source === 'relic';
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [inputReady, setInputReady] = useState(false);

  // Brief 350ms misclick guard so a stray click while shooting never triggers on the pop-up frame
  useEffect(() => {
    setInspectedId(null);
    setInputReady(false);
    const timer = window.setTimeout(() => setInputReady(true), 350);
    return () => window.clearTimeout(timer);
  }, [choices, level, source]);

  // Safe two-step keyboard shortcuts: [1]-[4] inspects, Enter confirms
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!inputReady) return;
      const idx =
        e.code === 'Digit1'
          ? 0
          : e.code === 'Digit2'
            ? 1
            : e.code === 'Digit3'
              ? 2
              : e.code === 'Digit4'
                ? 3
                : -1;
      if (idx >= 0 && choices[idx]) {
        e.preventDefault();
        setInspectedId(choices[idx].id);
        return;
      }
      if (e.code === 'Enter' && inspectedId) {
        e.preventDefault();
        onSelect(inspectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [choices, inspectedId, inputReady, onSelect]);

  const inspectedNode = choices.find((c) => c.id === inspectedId) ?? null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070A]/88 overflow-y-auto">
      <div className="w-full max-w-4xl my-auto">
        <AsciiBox
          title={
            isRelic
              ? 'BOSS RELIC TOME UNSEALED'
              : `SOUL ASCENSION · LEVEL ${String(level).padStart(2, '0')}`
          }
          subtitle="STEP 1: CLICK TO INSPECT · STEP 2: CONFIRM SELECTION"
          accent={isRelic ? 'amber' : 'cyan'}
        >
          {/* Upgrade Cards Grid — clicking inspects instead of immediately selecting */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {choices.map((node, index) => {
              const meta = UPGRADE_TREES_META[node.tree];
              const st = ACCENT_STYLES[node.accent];
              const isInspected = inspectedId === node.id;

              return (
                <button
                  key={node.id}
                  type="button"
                  aria-pressed={isInspected}
                  onClick={() => {
                    if (!inputReady) return;
                    setInspectedId(node.id);
                  }}
                  className={`flex flex-col text-left border bg-[#0B0D14] p-4 transition-colors cursor-pointer ${
                    isInspected ? st.activeBorder : st.border
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#252A3C]">
                    <span className={`font-bold ${st.badge}`}>
                      [{node.glyph}] {meta.label.toUpperCase()}
                    </span>
                    <span className="text-[#8C92A4] whitespace-nowrap">
                      {node.tree === 'synergy'
                        ? 'SYNERGY'
                        : node.isRelic
                          ? 'RELIC'
                          : `TIER ${node.tier}`}
                    </span>
                  </div>

                  {/* ASCII Tome Sigil */}
                  <div className="my-3 text-center">
                    <pre className={`ascii-art text-xs inline-block ${st.title}`}>
                      {`  ╔═════╗\n  ║  ${node.glyph}  ║\n  ╚═════╝`}
                    </pre>
                  </div>

                  <div className={`text-sm font-bold tracking-wide ${st.title}`}>
                    {isInspected ? `> ${node.name}` : node.name}
                  </div>

                  <div className="mt-1.5 text-xs text-[#C8CDDC] flex-1">{node.shortEffect}</div>

                  <div className="mt-4 pt-2 border-t border-[#23273A] flex items-center justify-between text-xs">
                    <span className={isInspected ? st.badge : 'text-[#8C92A4]'}>
                      {isInspected ? 'INSPECTING' : 'CLICK TO INSPECT'}
                    </span>
                    <span className="font-bold text-[#E6E2D6]">[{index + 1}]</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Dedicated Inspection & Confirmation Drawer */}
          <div className="mt-4 border border-[#2C3248] bg-[#090A10] p-4">
            {inspectedNode ? (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-bold text-sm ${ACCENT_STYLES[inspectedNode.accent].title}`}
                    >
                      [{inspectedNode.glyph}] {inspectedNode.name}
                    </span>
                    <span className="text-[#555B70]">·</span>
                    <span className="text-[#8C92A4]">
                      {UPGRADE_TREES_META[inspectedNode.tree].label}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-[#E6E2D6]">
                    {inspectedNode.shortEffect}
                  </div>

                  <p className="text-xs leading-relaxed text-[#A8AFC4]">
                    {inspectedNode.description}
                  </p>

                  {inspectedNode.synergyTrees && (
                    <div className="text-[11px] text-[#A778FF]">
                      Cross-Tree Synergy: fuses{' '}
                      {UPGRADE_TREES_META[inspectedNode.synergyTrees[0]].label} +{' '}
                      {UPGRADE_TREES_META[inspectedNode.synergyTrees[1]].label}
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-1.5">
                  <AsciiButton
                    variant="primary"
                    size="md"
                    onClick={() => onSelect(inspectedNode.id)}
                  >
                    SELECT UPGRADE
                  </AsciiButton>
                  <span className="text-[11px] text-[#8C92A4] text-right">
                    or press [Enter]
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#8C92A4]">
                <span>
                  Click any tome above (or press [1]–[3]) to read its full description before
                  selecting.
                </span>
                <span className="text-[#555B70] whitespace-nowrap">
                  MISCLICK GUARD ACTIVE
                </span>
              </div>
            )}
          </div>
        </AsciiBox>
      </div>
    </div>
  );
}
