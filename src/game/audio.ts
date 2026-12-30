import type { ArenaTheme } from './types';

// Procedural Web Audio sound & minimalist epic music engine (zero external audio dependencies)
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Sling spinning nodes
  private slingOsc: OscillatorNode | null = null;
  private slingLfo: OscillatorNode | null = null;
  private slingFilter: BiquadFilterNode | null = null;
  private slingGain: GainNode | null = null;
  private slingNoise: AudioBufferSourceNode | null = null;
  private slingNoiseGain: GainNode | null = null;

  // Minimalist epic battle soundtrack scheduler
  private musicMaster: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicArena: ArenaTheme | null = null;
  private musicIntensity: 1 | 2 = 1;
  private musicStep = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) {
      this.stopSlingWhir();
      this.updateMusicVolume(0);
    } else if (this.musicArena) {
      this.updateMusicVolume(0.22);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
      this.musicMaster = this.ctx.createGain();
      this.musicMaster.gain.value = this.muted ? 0 : 0.22;
      this.musicMaster.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 1.4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private updateMusicVolume(target: number): void {
    if (!this.ctx || !this.musicMaster) return;
    this.musicMaster.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  // ===== MINIMALIST EPIC BATTLE SOUNDTRACK =====
  public startBattleMusic(arena: ArenaTheme): void {
    if (this.musicArena === arena && this.musicTimer !== null) {
      this.updateMusicVolume(this.muted ? 0 : 0.22);
      return;
    }
    this.stopBattleMusic();
    this.musicArena = arena;
    this.musicIntensity = 1;
    this.musicStep = 0;
    this.updateMusicVolume(this.muted ? 0 : 0.22);

    const stepMs = arena === 'JUIZES' ? 245 : arena === 'ELA' ? 268 : 282;
    this.musicTimer = window.setInterval(() => {
      this.tickMusic();
    }, stepMs);
  }

  public setMusicIntensity(phase: 1 | 2): void {
    this.musicIntensity = phase;
  }

  public stopBattleMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicArena = null;
    this.updateMusicVolume(0);
  }

  private tickMusic(): void {
    const ctx = this.ready();
    if (!ctx || !this.musicMaster || !this.musicArena) return;
    const now = ctx.currentTime;
    const step = this.musicStep % 16;
    const arena = this.musicArena;
    const intense = this.musicIntensity === 2;

    // 1. Deep Mediterranean Frame Drum / War Taiko pulse
    const kickPattern =
      arena === 'ELA'
        ? [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, intense ? 1 : 0, 0]
        : arena === 'JUIZES'
          ? [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, intense ? 1 : 0]
          : [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, intense ? 1 : 0, 0];

    if (kickPattern[step]) {
      this.playMusicDrum(now, step % 4 === 0 ? 1.0 : 0.65, arena === 'ELA' ? 58 : 72);
    }

    // Subtle shaker / tambourine off-beat in Phase 2 or Judges
    if (this.noiseBuffer && (intense || arena === 'JUIZES') && step % 2 === 1) {
      this.playMusicShaker(now, step % 4 === 3 ? 0.14 : 0.08);
    }

    // 2. Low bowed fifth drone (D2 + A2) every 8 steps
    if (step === 0 || step === 8) {
      const rootFreq =
        arena === 'ELA'
          ? step === 0
            ? 73.42 // D2
            : 69.3 // C#2 tension for Valley of Elah
          : arena === 'JUIZES'
            ? step === 0
              ? 73.42 // D2
              : 77.78 // Eb2 Phrygian tension
            : step === 0
              ? 73.42 // D2
              : 87.31; // F2 pastoral warmth
      this.playMusicDrone(now, rootFreq, arena === 'ELA' ? 2.15 : 2.25);
      this.playMusicDrone(now, rootFreq * 1.498, 1.9, 0.48); // Fifth harmony
    }

    // 3. Minimalist Lyre / Harp Ostinato (D Phrygian / Minor)
    const melodyELA = [
      293.66, 0, 311.13, 0, 369.99, 0, 440.0, 0, 466.16, 0, 440.0, 0, 369.99, 311.13, 293.66, 0,
    ];
    const melodyJUIZ = [
      293.66, 0, 440.0, 311.13, 0, 369.99, 0, 440.0, 466.16, 0, 440.0, 369.99, 311.13, 0, 293.66, 0,
    ];
    const melodyBELEM = [
      293.66, 0, 0, 349.23, 440.0, 0, 392.0, 0, 349.23, 0, 329.63, 0, 293.66, 0, 220.0, 0,
    ];
    const pattern = arena === 'ELA' ? melodyELA : arena === 'JUIZES' ? melodyJUIZ : melodyBELEM;
    const note = pattern[step];
    if (note > 0) {
      this.playMusicLyre(now, note * (intense && step % 4 === 0 ? 1.0 : 1.0), intense ? 0.14 : 0.1);
      if (intense && arena === 'ELA' && step % 8 === 0) {
        this.playMusicLyre(now, note * 2, 0.08);
      }
    }

    // Deep brass-horn swell every 16 steps during Phase 2 or Goliath
    if (step === 0 && (arena === 'ELA' || intense)) {
      this.playMusicHorn(now, arena === 'ELA' ? 146.83 : 110.0);
    }

    this.musicStep++;
  }

  private playMusicDrum(now: number, vel: number, baseFreq: number): void {
    if (!this.ctx || !this.musicMaster) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.9, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.2);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32 * vel, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.musicMaster);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playMusicShaker(now: number, vel: number): void {
    if (!this.ctx || !this.musicMaster || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicMaster);
    src.start(now);
    src.stop(now + 0.07);
  }

  private playMusicDrone(now: number, freq: number, dur: number, gainScale = 1): void {
    if (!this.ctx || !this.musicMaster) return;
    const osc = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(240, now);
    lpf.Q.value = 1.2;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11 * gainScale, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(lpf);
    lpf.connect(g);
    g.connect(this.musicMaster);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  private playMusicLyre(now: number, freq: number, vel: number): void {
    if (!this.ctx || !this.musicMaster) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vel, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.musicMaster);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  private playMusicHorn(now: number, freq: number): void {
    if (!this.ctx || !this.musicMaster) return;
    const osc = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(180, now);
    lpf.frequency.linearRampToValueAtTime(520, now + 0.9);
    lpf.frequency.exponentialRampToValueAtTime(220, now + 2.4);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    osc.connect(lpf);
    lpf.connect(g);
    g.connect(this.musicMaster);
    osc.start(now);
    osc.stop(now + 2.6);
  }

  // ===== SPINNING SLING WHIR (LFO-modulated air swoosh + sweet-spot hum) =====
  public updateSlingWhir(active: boolean, chargeRatio: number, sweetSpot: boolean): void {
    const ctx = this.ready();
    if (!ctx || !active) {
      this.stopSlingWhir();
      return;
    }
    if (!this.slingOsc || !this.slingGain || !this.slingLfo || !this.slingFilter) {
      this.slingOsc = ctx.createOscillator();
      this.slingOsc.type = 'triangle';
      this.slingFilter = ctx.createBiquadFilter();
      this.slingFilter.type = 'bandpass';
      this.slingFilter.frequency.value = 460;
      this.slingFilter.Q.value = 2.4;
      this.slingGain = ctx.createGain();
      this.slingGain.gain.value = 0.001;

      this.slingLfo = ctx.createOscillator();
      this.slingLfo.type = 'sine';
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 240;
      this.slingLfo.connect(lfoGain);
      lfoGain.connect(this.slingFilter.frequency);

      this.slingOsc.connect(this.slingFilter);
      this.slingFilter.connect(this.slingGain);
      this.slingGain.connect(ctx.destination);

      // Filtered leather air-whip noise layer
      if (this.noiseBuffer) {
        this.slingNoise = ctx.createBufferSource();
        this.slingNoise.buffer = this.noiseBuffer;
        this.slingNoise.loop = true;
        this.slingNoiseGain = ctx.createGain();
        this.slingNoiseGain.gain.value = 0.001;
        this.slingNoise.connect(this.slingFilter);
        this.slingNoiseGain.connect(ctx.destination);
        this.slingNoise.start();
      }

      this.slingOsc.start();
      this.slingLfo.start();
    }

    const now = ctx.currentTime;
    const baseFreq = sweetSpot ? 360 : 125 + chargeRatio * 205;
    const spinRate = 3.2 + chargeRatio * 6.5; // Cycles per second match visual spin!
    this.slingOsc.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.slingLfo.frequency.setTargetAtTime(spinRate, now, 0.05);
    this.slingFilter.frequency.setTargetAtTime(sweetSpot ? 780 : 380 + chargeRatio * 340, now, 0.05);
    this.slingGain.gain.setTargetAtTime(sweetSpot ? 0.088 : 0.032 + chargeRatio * 0.045, now, 0.05);
    if (this.slingNoiseGain) {
      this.slingNoiseGain.gain.setTargetAtTime(0.025 + chargeRatio * 0.045, now, 0.06);
    }
  }

  public stopSlingWhir(): void {
    const osc = this.slingOsc;
    const lfo = this.slingLfo;
    const noise = this.slingNoise;
    const gain = this.slingGain;
    const noiseGain = this.slingNoiseGain;
    if (gain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        gain.gain.setTargetAtTime(0.0001, now, 0.02);
        if (noiseGain) noiseGain.gain.setTargetAtTime(0.0001, now, 0.02);
        setTimeout(() => {
          [osc, lfo, noise].forEach((node) => {
            if (!node) return;
            try {
              node.stop();
              node.disconnect();
            } catch {
              // ignore already stopped
            }
          });
        }, 90);
      } catch {
        // ignore
      }
    }
    this.slingOsc = null;
    this.slingLfo = null;
    this.slingFilter = null;
    this.slingGain = null;
    this.slingNoise = null;
    this.slingNoiseGain = null;
  }

  public playSweetSpotChime(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 987.77]; // E5 -> B5 bright fifth
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      gain.gain.setValueAtTime(0.001, now + i * 0.04);
      gain.gain.linearRampToValueAtTime(0.085, now + i * 0.04 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.04 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.38);
    });
  }

  public playSlingRelease(critical: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(critical ? 1550 : 950, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(critical ? 0.24 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.19);

    if (critical) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.15);
      og.gain.setValueAtTime(0.09, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }

  public playStoneImpact(critical: boolean, heavyHeadshot = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Tactile stone smack + sub crack
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = heavyHeadshot ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavyHeadshot ? 310 : critical ? 270 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + (heavyHeadshot ? 0.28 : 0.14));
    g.gain.setValueAtTime(heavyHeadshot ? 0.28 : critical ? 0.2 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavyHeadshot ? 0.3 : 0.16));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavyHeadshot ? 1900 : 1200, now);
      bp.Q.value = 1.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavyHeadshot ? 0.24 : 0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (heavyHeadshot ? 0.18 : 0.09));
      src.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.2);
    }
  }

  public playBronzeRicochet(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Sharp metallic bronze ping + upward deflection whine
    [1180, 1760, 2490].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (i === 0 ? 0.72 : 1.18), now + 0.28);
      gain.gain.setValueAtTime(0.07 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  public playBossFootstep(heavy = true): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 88 : 108, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.28 : 0.18));
    g.gain.setValueAtTime(heavy ? 0.26 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.3 : 0.2));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);

    if (this.noiseBuffer) {
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.14 : 0.08, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.18);
    }
  }

  public playJump(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playRoll(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playPerfectDodge(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      gain.gain.setValueAtTime(0.085, now + idx * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.03);
      osc.stop(now + idx * 0.03 + 0.32);
    });
  }

  public playStaffSwing(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playHit(critical: boolean, heavy = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = critical ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(critical ? 240 : heavy ? 140 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (critical ? 0.22 : 0.14));
    gain.gain.setValueAtTime(critical ? 0.24 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (critical ? 0.24 : 0.16));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = critical ? 'highpass' : 'lowpass';
      filter.frequency.setValueAtTime(critical ? 1200 : 800, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(critical ? 0.18 : 0.1, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (critical ? 0.15 : 0.09));
      src.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.17);
    }
  }

  public playShieldClang(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1245, 1660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.22);
      gain.gain.setValueAtTime(0.048 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    });
  }

  public playPlayerHurt(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.24);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playRoar(pitchScale = 1): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118 * pitchScale, now);
    osc.frequency.linearRampToValueAtTime(92 * pitchScale, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(48 * pitchScale, now + 0.85);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(480 * pitchScale, now);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.17, now + 0.08);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    osc.connect(lpf);
    lpf.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.9);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(340 * pitchScale, now);
    bpf.frequency.exponentialRampToValueAtTime(180 * pitchScale, now + 0.78);
    bpf.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.16, now + 0.1);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    src.connect(bpf);
    bpf.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.85);
  }

  public playSlam(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(100, now + 0.3);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.19, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.36);
    }
  }

  public playStonePickup(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playSheepBleat(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    lfo.frequency.setValueAtTime(18, now);
    lfoGain.gain.value = 26;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 680;
    filter.Q.value = 2.5;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.36);
    lfo.stop(now + 0.36);
  }

  public playVictoryFanfare(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [293.66, 369.99, 440.0, 587.33];
    chord.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.12;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 1.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.3);
    });
  }
}

export const audio = new SoundEngine();
