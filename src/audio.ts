import type { SpeciesType, TraitType } from './types.ts';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  public unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.unlock();
  }

  public playPickup(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const jitter = 0.96 + Math.random() * 0.08;
    osc.frequency.setValueAtTime(280 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(460 * jitter, now + 0.06);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playRotate(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const jitter = 0.95 + Math.random() * 0.1;
    osc.frequency.setValueAtTime(520 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(720 * jitter, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playThump(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playMeow(species: SpeciesType, size: number, traits: TraitType[]): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    const basePitch =
      size === 1 ? 740 : size === 2 ? 560 : size === 3 ? 440 : 340;
    const isGrumpy = traits.includes('grumpy');
    const isNoisy = traits.includes('noisy');
    const isSnorer = traits.includes('snorer');

    if (isSnorer) {
      this.playPurr();
      return;
    }

    const playSingle = (startOffset: number, pitchScale: number, duration: number) => {
      if (!this.ctx) return;
      const t0 = now + startOffset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = isGrumpy ? 'sawtooth' : 'triangle';
      const p0 = basePitch * pitchScale * (0.97 + Math.random() * 0.06);
      const pPeak = isGrumpy ? p0 * 0.85 : p0 * 1.24;
      const pEnd = isGrumpy ? p0 * 0.65 : p0 * 0.88;

      osc.frequency.setValueAtTime(p0, t0);
      osc.frequency.exponentialRampToValueAtTime(pPeak, t0 + duration * 0.35);
      osc.frequency.exponentialRampToValueAtTime(pEnd, t0 + duration);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isGrumpy ? 650 : 1250, t0);
      filter.Q.setValueAtTime(isGrumpy ? 2.2 : 1.6, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(isGrumpy ? 0.09 : 0.12, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    };

    if (isNoisy) {
      playSingle(0, 1.05, 0.12);
      playSingle(0.13, 1.16, 0.13);
    } else if (species === 'black_long' && size >= 3) {
      playSingle(0, 0.9, 0.24);
    } else {
      playSingle(0, 1.0, 0.17);
    }
  }

  public playPurr(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const master = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(0.04, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.08, now + 0.06);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);
    osc.connect(filter);
    filter.connect(master);
    master.connect(this.ctx.destination);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.44);
    lfo.stop(now + 0.44);
  }

  public playReject(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playHappyPair(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t0 = now + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  public playWinChorus(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33, 783.99];
    chord.forEach((freq, i) => {
      if (!this.ctx) return;
      const t0 = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.48);
    });
  }
}

export const sound = new SoundEngine();
