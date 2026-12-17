import { useEffect, useRef, useState } from 'react';
import { ArmoryModal } from './components/ArmoryModal';
import { AsciiBox, AsciiButton } from './components/AsciiPrimitives';
import { BestiaryPanel } from './components/BestiaryPanel';
import { GameHud } from './components/GameHud';
import { LevelUpModal } from './components/LevelUpModal';
import { PauseOverlay } from './components/PauseOverlay';
import { SettingsPanel } from './components/SettingsPanel';
import { SummaryModal } from './components/SummaryModal';
import { TitleScreen } from './components/TitleScreen';
import { AshfallEngine } from './game/engine';
import {
  loadSaveProgress,
  loadSettings,
  resetSaveProgress,
  saveSettings,
} from './game/storage';
import type { GameSettings, HudSnapshot, HunterId, SaveProgress, WeaponId } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AshfallEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [save, setSave] = useState<SaveProgress>(() => loadSaveProgress());
  const [selectedHunter, setSelectedHunter] = useState<HunterId>('vesper');
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('revolver');
  const [selectedDarkness, setSelectedDarkness] = useState<number>(0);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const initialSettings = loadSettings();
    const engine = new AshfallEngine(mountEl, initialSettings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onProgressUpdate: (nextSave) => setSave(nextSave),
      onSettingsChange: (nextSettings) => {
        saveSettings(nextSettings);
        setSettings(nextSettings);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump straight into active play
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startRun('vesper', 'revolver', 0);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = (next: GameSettings) => {
    saveSettings(next);
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleResetSave = () => {
    const fresh = resetSaveProgress();
    setSave(fresh);
    setSelectedHunter('vesper');
    setSelectedWeapon('revolver');
    setSelectedDarkness(0);
    engineRef.current?.resetLocalProgress(fresh);
  };

  const screen = hud?.screen ?? 'title';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#07070A] text-[#E6E2D6]">
      {/* Isolated WebGL2 160x90 ASCII + CRT Canvas Container (never re-mounted on HUD updates) */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full z-0"
        style={{ cursor: screen === 'playing' ? 'crosshair' : 'default' }}
      />

      {/* Subtle synchronized CRT scanline sheen on sharp ASCII menus */}
      {settings.crtScanlines && screen !== 'playing' && (
        <div aria-hidden="true" className="fixed inset-0 z-40 ascii-crt-overlay" />
      )}

      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <TitleScreen
          save={save}
          onStart={() => {
            engineRef.current?.audio.unlock();
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('armory');
          }}
          onOpenBestiary={() => {
            engineRef.current?.audio.unlock();
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('bestiary');
          }}
          onOpenSettings={() => {
            engineRef.current?.audio.unlock();
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('settings');
          }}
        />
      )}

      {/* ARMORY LOADOUT SCREEN */}
      {screen === 'armory' && (
        <ArmoryModal
          save={save}
          selectedHunter={selectedHunter}
          selectedWeapon={selectedWeapon}
          selectedDarkness={selectedDarkness}
          onSelectHunter={(id) => {
            engineRef.current?.audio.playUiClick();
            setSelectedHunter(id);
            engineRef.current?.setLoadout(id, selectedWeapon, selectedDarkness);
          }}
          onSelectWeapon={(id) => {
            engineRef.current?.audio.playUiClick();
            setSelectedWeapon(id);
            engineRef.current?.setLoadout(selectedHunter, id, selectedDarkness);
          }}
          onSelectDarkness={(tier) => {
            engineRef.current?.audio.playUiClick();
            setSelectedDarkness(tier);
            engineRef.current?.setLoadout(selectedHunter, selectedWeapon, tier);
          }}
          onBeginRun={() => {
            engineRef.current?.startRun(selectedHunter, selectedWeapon, selectedDarkness);
          }}
          onBack={() => {
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('title');
          }}
        />
      )}

      {/* STANDALONE BESTIARY FROM TITLE */}
      {screen === 'bestiary' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070A]/88 overflow-y-auto">
          <div className="w-full max-w-4xl my-auto">
            <AsciiBox
              title="NECROPOLIS BESTIARY & FIELD GUIDE"
              subtitle="CURSED HORDE & SEALED BOSSES"
              accent="cyan"
            >
              <BestiaryPanel save={save} />
              <div className="mt-4 pt-3 border-t border-[#252A3C] flex justify-end">
                <AsciiButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    engineRef.current?.audio.playUiClick();
                    engineRef.current?.closeSubmenu();
                  }}
                >
                  CLOSE BESTIARY
                </AsciiButton>
              </div>
            </AsciiBox>
          </div>
        </div>
      )}

      {/* STANDALONE SETTINGS FROM TITLE */}
      {screen === 'settings' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070A]/88 overflow-y-auto">
          <div className="w-full max-w-3xl my-auto">
            <AsciiBox
              title="TERMINAL & CRT CONFIGURATION"
              subtitle="SHADERS · AUDIO · CONTROLS"
              accent="amber"
            >
              <SettingsPanel
                settings={settings}
                onChange={handleSettingsChange}
                onResetProgress={handleResetSave}
              />
              <div className="mt-4 pt-3 border-t border-[#252A3C] flex justify-end">
                <AsciiButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    engineRef.current?.audio.playUiClick();
                    engineRef.current?.closeSubmenu();
                  }}
                >
                  CLOSE SETTINGS
                </AsciiButton>
              </div>
            </AsciiBox>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY PERIMETER HUD */}
      {hud && screen === 'playing' && (
        <GameHud
          hud={hud}
          muted={settings.muted}
          onPause={() => {
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('paused');
          }}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* LEVEL-UP & BOSS RELIC DRAFT */}
      {hud && screen === 'levelup' && (
        <LevelUpModal
          level={hud.level}
          source={hud.draftSource}
          choices={hud.draftChoices}
          onSelect={(id) => engineRef.current?.selectUpgrade(id)}
        />
      )}

      {/* TABBED PAUSE OVERLAY */}
      {hud && screen === 'paused' && (
        <PauseOverlay
          hud={hud}
          save={save}
          settings={settings}
          onChangeSettings={handleSettingsChange}
          onResume={() => {
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('playing');
          }}
          onRestart={() => {
            engineRef.current?.startRun(selectedHunter, selectedWeapon, selectedDarkness);
          }}
          onAbandonToTitle={() => {
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('title');
          }}
        />
      )}

      {/* VICTORY / GAME OVER POST-MORTEM */}
      {hud && (screen === 'victory' || screen === 'gameover') && (
        <SummaryModal
          hud={hud}
          onEnterEndless={() => engineRef.current?.enterEndlessDawn()}
          onPlayAgain={() =>
            engineRef.current?.startRun(selectedHunter, selectedWeapon, selectedDarkness)
          }
          onReturnTitle={() => {
            engineRef.current?.audio.playUiClick();
            engineRef.current?.setScreen('title');
          }}
        />
      )}
    </main>
  );
}
