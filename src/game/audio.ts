import type { GameSettings, WeaponId } from './types';

export class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private pulseTimer: number | null = null;
  private pulseStep = 0;
  private ambientRunning = false;
  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applySettings(this.settings);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
    this.ambientGain.gain.setTargetAtTime(settings.ambientVolume * 0.24, now, 0.08);
  }

  public setAmbientActive(active: boolean): void {
    if (active === this.ambientRunning) return;
    this.ambientRunning = active;

    if (!active) {
      if (this.pulseTimer !== null) {
        window.clearInterval(this.pulseTimer);
        this.pulseTimer = null;
      }
      if (this.droneOscA) {
        try {
          this.droneOscA.stop();
        } catch {
          // ignore
        }
        this.droneOscA = null;
      }
      if (this.droneOscB) {
        try {
          this.droneOscB.stop();
        } catch {
          // ignore
        }
        this.droneOscB = null;
      }
      return;
    }

    if (!this.ctx || !this.ambientGain) {
      this.ambientRunning = false;
      return;
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    filter.connect(this.ambientGain);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 46.25; // F#1 dark cathedral drone
    const gainA = this.ctx.createGain();
    gainA.gain.value = 0.32;
    oscA.connect(gainA).connect(filter);
    oscA.start();

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 69.3; // C#2 fifth
    const gainB = this.ctx.createGain();
    gainB.gain.value = 0.22;
    oscB.connect(gainB).connect(filter);
    oscB.start();

    this.droneOscA = oscA;
    this.droneOscB = oscB;

    // Slow moody gothic bass pulse
    const notes = [46.25, 46.25, 51.91, 41.2, 46.25, 55.0, 49.0, 41.2];
    this.pulseTimer = window.setInterval(() => {
      if (!this.ctx || !this.ambientGain || this.settings.muted || !this.ambientRunning) return;
      const now = this.ctx.currentTime;
      const freq = notes[this.pulseStep % notes.length];
      this.pulseStep++;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240, now);
      lp.frequency.exponentialRampToValueAtTime(75, now + 0.42);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.55, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(lp).connect(g).connect(this.ambientGain);
      osc.start(now);
      osc.stop(now + 0.55);
    }, 680);
  }

  private randPitch(base: number): number {
    return base * (0.92 + Math.random() * 0.16);
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(this.sfxGain);
    src.start(now);
  }

  public playShot(weaponId: WeaponId): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    if (weaponId === 'revolver') {
      this.playNoiseBurst(0.09, this.randPitch(1450), 0.34);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(this.randPitch(240), now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.08);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (weaponId === 'scattergun') {
      this.playNoiseBurst(0.16, this.randPitch(680), 0.45);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(this.randPitch(135), now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.15);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      // Crossbow taut snap + bolt zip
      this.playNoiseBurst(0.06, this.randPitch(2400), 0.18);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.randPitch(520), now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  public playEmptyClick(): void {
    this.tone(740, 520, 0.03, 'square', 0.12);
  }

  public playReloadStart(): void {
    this.tone(360, 260, 0.06, 'triangle', 0.15);
  }

  public playReloadComplete(): void {
    this.tone(420, 760, 0.09, 'square', 0.18);
  }

  public playHit(isCrit: boolean): void {
    if (isCrit) {
      this.tone(this.randPitch(880), 1320, 0.07, 'square', 0.16);
    } else {
      this.tone(this.randPitch(190), 95, 0.045, 'triangle', 0.14);
    }
  }

  public playKill(): void {
    this.playNoiseBurst(0.07, this.randPitch(920), 0.15);
    this.tone(this.randPitch(260), 110, 0.08, 'sawtooth', 0.11);
  }

  public playElemental(kind: 'burn' | 'frost' | 'lightning'): void {
    if (kind === 'lightning') {
      this.playNoiseBurst(0.08, 3200, 0.22);
      this.tone(1180, 340, 0.09, 'sawtooth', 0.15);
    } else if (kind === 'frost') {
      this.tone(1240, 1780, 0.07, 'sine', 0.13);
    } else {
      this.playNoiseBurst(0.11, 540, 0.16);
    }
  }

  public playXpPickup(): void {
    this.tone(this.randPitch(680), 980, 0.055, 'sine', 0.12);
  }

  public playPlayerHurt(): void {
    this.playNoiseBurst(0.18, 420, 0.34);
    this.tone(180, 58, 0.22, 'sawtooth', 0.28);
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      window.setTimeout(() => {
        this.tone(freq, freq * 1.02, 0.12, 'triangle', 0.18);
      }, idx * 65);
    });
  }

  public playShrineActivate(): void {
    this.tone(293.66, 587.33, 0.32, 'sine', 0.24);
    window.setTimeout(() => this.tone(440, 880, 0.28, 'triangle', 0.18), 90);
  }

  public playBossSpawn(): void {
    this.tone(110, 62, 0.65, 'sawtooth', 0.28);
    window.setTimeout(() => this.tone(164.8, 82.4, 0.55, 'triangle', 0.22), 180);
  }

  public playVictory(): void {
    const chord = [293.66, 369.99, 440, 587.33, 739.99];
    chord.forEach((f, idx) => {
      window.setTimeout(() => this.tone(f, f, 0.28, 'triangle', 0.2), idx * 90);
    });
  }

  public playDefeat(): void {
    const notes = [246.94, 220, 185, 130.81];
    notes.forEach((f, idx) => {
      window.setTimeout(() => this.tone(f, f * 0.92, 0.24, 'sawtooth', 0.18), idx * 120);
    });
  }

  public playUiClick(): void {
    this.tone(540, 680, 0.03, 'square', 0.08);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public dispose(): void {
    this.setAmbientActive(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
