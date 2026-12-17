import { useState } from 'react';
import type { GameSettings } from '../game/types';
import { AsciiButton, renderAsciiBar } from './AsciiPrimitives';

interface SettingsPanelProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetProgress?: () => void;
}

export function SettingsPanel({ settings, onChange, onResetProgress }: SettingsPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const toggle = (key: keyof GameSettings) => {
    onChange({
      ...settings,
      [key]: !settings[key],
    });
  };

  const setNum = (key: keyof GameSettings, value: number) => {
    onChange({
      ...settings,
      [key]: value,
    });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
      {/* CRT & Visuals */}
      <section className="border border-[#2B3044] bg-[#0B0C12] p-4 space-y-3">
        <div className="text-[#38D9E8] font-bold border-b border-[#252A3C] pb-2">
          CRT PHOSPHOR &amp; DISPLAY
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>CRT Scanlines</span>
          <AsciiButton
            size="sm"
            variant={settings.crtScanlines ? 'primary' : 'secondary'}
            onClick={() => toggle('crtScanlines')}
          >
            {settings.crtScanlines ? 'ON' : 'OFF'}
          </AsciiButton>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[#9BA2B8]">
            <label htmlFor="scanline-slider">Scanline Depth</label>
            <span>
              [{renderAsciiBar(settings.scanlineIntensity, 10)}]{' '}
              {Math.round(settings.scanlineIntensity * 100)}%
            </span>
          </div>
          <input
            id="scanline-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.scanlineIntensity}
            onChange={(e) => setNum('scanlineIntensity', parseFloat(e.target.value))}
            className="w-full accent-[#38D9E8] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Subtle CRT Curvature</span>
          <AsciiButton
            size="sm"
            variant={settings.crtCurvature ? 'primary' : 'secondary'}
            onClick={() => toggle('crtCurvature')}
          >
            {settings.crtCurvature ? 'ON' : 'OFF'}
          </AsciiButton>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Phosphor Bloom</span>
          <AsciiButton
            size="sm"
            variant={settings.crtBloom ? 'primary' : 'secondary'}
            onClick={() => toggle('crtBloom')}
          >
            {settings.crtBloom ? 'ON' : 'OFF'}
          </AsciiButton>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="text-[#9BA2B8]">ASCII Glyph Size</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['medium', 'fine', 'micro'] as const).map((mode) => (
              <AsciiButton
                key={mode}
                size="sm"
                variant={(settings.glyphDensity ?? 'fine') === mode ? 'primary' : 'secondary'}
                onClick={() => onChange({ ...settings, glyphDensity: mode })}
                className="w-full"
              >
                {mode.toUpperCase()}
              </AsciiButton>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Subtle Recoil Micro-Shake</span>
          <AsciiButton
            size="sm"
            variant={settings.microShake ? 'primary' : 'secondary'}
            onClick={() => toggle('microShake')}
          >
            {settings.microShake ? 'ON' : 'OFF'}
          </AsciiButton>
        </div>
      </section>

      {/* Audio & Controls */}
      <section className="border border-[#2B3044] bg-[#0B0C12] p-4 space-y-3">
        <div className="text-[#F5A623] font-bold border-b border-[#252A3C] pb-2">
          SYNTHESIZED AUDIO &amp; CONTROLS
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Audio Output [M]</span>
          <AsciiButton
            size="sm"
            variant={settings.muted ? 'danger' : 'primary'}
            onClick={() => toggle('muted')}
          >
            {settings.muted ? 'MUTED' : 'ACTIVE'}
          </AsciiButton>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[#9BA2B8]">
            <label htmlFor="master-vol">Master Volume</label>
            <span>
              [{renderAsciiBar(settings.masterVolume, 10)}]{' '}
              {Math.round(settings.masterVolume * 100)}%
            </span>
          </div>
          <input
            id="master-vol"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.masterVolume}
            onChange={(e) => setNum('masterVolume', parseFloat(e.target.value))}
            className="w-full accent-[#F5A623] cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[#9BA2B8]">
            <label htmlFor="sfx-vol">Weapon &amp; Combat SFX</label>
            <span>
              [{renderAsciiBar(settings.sfxVolume, 10)}] {Math.round(settings.sfxVolume * 100)}%
            </span>
          </div>
          <input
            id="sfx-vol"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(e) => setNum('sfxVolume', parseFloat(e.target.value))}
            className="w-full accent-[#F5A623] cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[#9BA2B8]">
            <label htmlFor="ambient-vol">Dark Ambient Pulse</label>
            <span>
              [{renderAsciiBar(settings.ambientVolume, 10)}]{' '}
              {Math.round(settings.ambientVolume * 100)}%
            </span>
          </div>
          <input
            id="ambient-vol"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.ambientVolume}
            onChange={(e) => setNum('ambientVolume', parseFloat(e.target.value))}
            className="w-full accent-[#F5A623] cursor-pointer"
          />
        </div>

        <div className="pt-2 border-t border-[#222638] space-y-1 text-[11px] text-[#9BA2B8]">
          <div className="text-[#E6E2D6] font-bold">KEY BINDINGS</div>
          <div>WASD / Arrows · Move at full speed</div>
          <div>Mouse + Left Click · Manual aim &amp; click-to-shoot</div>
          <div>R · Manual reload · P / Esc · Pause · M · Mute</div>
        </div>

        {onResetProgress && (
          <div className="pt-2 border-t border-[#222638]">
            {!confirmReset ? (
              <AsciiButton
                size="sm"
                variant="danger"
                onClick={() => setConfirmReset(true)}
              >
                RESET LOCAL UNLOCKS
              </AsciiButton>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[#FF5C72]">Erase local save?</span>
                <AsciiButton
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                >
                  CONFIRM
                </AsciiButton>
                <AsciiButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setConfirmReset(false)}
                >
                  CANCEL
                </AsciiButton>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
