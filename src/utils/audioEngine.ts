import { AlarmSoundId, AmbientMixState } from '../types';

export interface AmbientSoundDef {
  id: string;
  label: string;
  icon: string;
}

export const AMBIENT_SOUNDS: AmbientSoundDef[] = [
  { id: 'rain', label: 'Rain', icon: '🌧️' },
  { id: 'thunder', label: 'Thunderstorm', icon: '⛈️' },
  { id: 'ocean', label: 'Ocean Waves', icon: '🌊' },
  { id: 'wind', label: 'Soft Wind', icon: '🍃' },
  { id: 'campfire', label: 'Campfire', icon: '🔥' },
  { id: 'forest', label: 'Forest Birds', icon: '🌲' },
  { id: 'cafe', label: 'Café Ambience', icon: '☕' },
  { id: 'white', label: 'White Noise', icon: '📻' },
  { id: 'brown', label: 'Brown Noise', icon: '🟤' },
  { id: 'pink', label: 'Pink Noise', icon: '🌸' },
  { id: 'lofi', label: 'Lo-fi Chords', icon: '🎹' },
];

export const ALARM_SOUNDS: { id: AlarmSoundId; label: string }[] = [
  { id: 'chime', label: 'Gentle Chime' },
  { id: 'crystal', label: 'Crystal Bell' },
  { id: 'gong', label: 'Warm Singing Bowl' },
  { id: 'marimba', label: 'Soft Marimba' },
  { id: 'pulse', label: 'Digital Pulse' },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private channels: Map<string, { gain: GainNode; cleanup: () => void }> = new Map();
  private masterGain: GainNode | null = null;
  private duckFactor = 1;
  private masterVolume = 0.7;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume * this.duckFactor;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMasterSettings(volume: number, ducked: boolean) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.duckFactor = ducked ? 0.25 : 1;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume * this.duckFactor, this.ctx.currentTime, 0.25);
    }
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'white' | 'pink' | 'brown'): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const out = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        out[i] = (last + 0.02 * w) / 1.02;
        last = out[i];
        out[i] *= 3.2;
      }
    }
    return buffer;
  }

  private startChannel(id: string, volume: number) {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(0.001, ctx.currentTime);
    channelGain.gain.linearRampToValueAtTime(volume * 0.5, ctx.currentTime + 0.4);
    channelGain.connect(this.masterGain);

    const stopCallbacks: (() => void)[] = [];

    const addLoopingNoise = (noiseType: 'white' | 'pink' | 'brown', filterType?: BiquadFilterType, freq?: number, q?: number, gainAmt = 1) => {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, noiseType);
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = gainAmt;
      if (filterType && freq) {
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        if (q) filter.Q.value = q;
        src.connect(filter);
        filter.connect(g);
      } else {
        src.connect(g);
      }
      g.connect(channelGain);
      src.start();
      stopCallbacks.push(() => {
        try { src.stop(); src.disconnect(); } catch {}
      });
    };

    if (id === 'white') addLoopingNoise('white', 'lowpass', 7000, 0.7, 0.28);
    else if (id === 'pink') addLoopingNoise('pink', undefined, undefined, undefined, 0.55);
    else if (id === 'brown') addLoopingNoise('brown', 'lowpass', 450, 0.7, 0.75);
    else if (id === 'rain') {
      addLoopingNoise('pink', 'bandpass', 1400, 0.6, 0.65);
      addLoopingNoise('brown', 'lowpass', 380, 0.7, 0.35);
    } else if (id === 'thunder') {
      addLoopingNoise('brown', 'lowpass', 190, 0.9, 0.85);
      addLoopingNoise('pink', 'bandpass', 1100, 0.7, 0.35);
      const timer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const rumble = ctx.createOscillator();
        const rg = ctx.createGain();
        rumble.type = 'triangle';
        rumble.frequency.setValueAtTime(52, ctx.currentTime);
        rumble.frequency.exponentialRampToValueAtTime(28, ctx.currentTime + 2.4);
        rg.gain.setValueAtTime(0.001, ctx.currentTime);
        rg.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.3);
        rg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.6);
        rumble.connect(rg);
        rg.connect(channelGain);
        rumble.start();
        rumble.stop(ctx.currentTime + 2.7);
      }, 9500);
      stopCallbacks.push(() => clearInterval(timer));
    } else if (id === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 340;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(channelGain);
      src.start();
      lfo.start();
      stopCallbacks.push(() => {
        try { src.stop(); lfo.stop(); } catch {}
      });
    } else if (id === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 2.4;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.18;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(channelGain);
      src.start();
      lfo.start();
      stopCallbacks.push(() => {
        try { src.stop(); lfo.stop(); } catch {}
      });
    } else if (id === 'campfire') {
      addLoopingNoise('brown', 'lowpass', 280, 0.8, 0.55);
      const crackleTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const osc = ctx.createOscillator();
        const cg = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(700 + Math.random() * 1400, ctx.currentTime);
        cg.gain.setValueAtTime(0.05, ctx.currentTime);
        cg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
        osc.connect(cg);
        cg.connect(channelGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.045);
      }, 280);
      stopCallbacks.push(() => clearInterval(crackleTimer));
    } else if (id === 'forest') {
      addLoopingNoise('pink', 'bandpass', 520, 1.4, 0.25);
      const chirpTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || Math.random() > 0.6) return;
        const osc = ctx.createOscillator();
        const bg = ctx.createGain();
        const base = 1800 + Math.random() * 1200;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(base * 1.25, ctx.currentTime + 0.09);
        osc.frequency.exponentialRampToValueAtTime(base * 0.9, ctx.currentTime + 0.18);
        bg.gain.setValueAtTime(0.001, ctx.currentTime);
        bg.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.03);
        bg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
        osc.connect(bg);
        bg.connect(channelGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.23);
      }, 2200);
      stopCallbacks.push(() => clearInterval(chirpTimer));
    } else if (id === 'cafe') {
      addLoopingNoise('pink', 'bandpass', 680, 1.1, 0.35);
      addLoopingNoise('brown', 'lowpass', 320, 0.8, 0.3);
    } else if (id === 'lofi') {
      const chords = [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 349.23], // G7
      ];
      let step = 0;
      const playChord = () => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const notes = chords[step % chords.length];
        step++;
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const ng = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          filter.type = 'lowpass';
          filter.frequency.value = 900;
          const start = ctx.currentTime + idx * 0.04;
          ng.gain.setValueAtTime(0.001, start);
          ng.gain.linearRampToValueAtTime(0.075, start + 0.35);
          ng.gain.exponentialRampToValueAtTime(0.001, start + 3.4);
          osc.connect(filter);
          filter.connect(ng);
          ng.connect(channelGain);
          osc.start(start);
          osc.stop(start + 3.5);
        });
      };
      playChord();
      const chordTimer = window.setInterval(playChord, 3500);
      stopCallbacks.push(() => clearInterval(chordTimer));
    }

    this.channels.set(id, {
      gain: channelGain,
      cleanup: () => {
        try {
          channelGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        } catch {}
        setTimeout(() => {
          stopCallbacks.forEach((fn) => fn());
          try { channelGain.disconnect(); } catch {}
        }, 120);
      },
    });
  }

  public syncMix(mix: AmbientMixState, pausedByBreak: boolean) {
    for (const sound of AMBIENT_SOUNDS) {
      const cfg = mix[sound.id];
      const shouldPlay = Boolean(cfg?.enabled && !pausedByBreak && cfg.volume > 0);
      const existing = this.channels.get(sound.id);

      if (shouldPlay && !existing) {
        this.startChannel(sound.id, cfg.volume);
      } else if (shouldPlay && existing && this.ctx) {
        existing.gain.gain.setTargetAtTime(cfg.volume * 0.5, this.ctx.currentTime, 0.15);
      } else if (!shouldPlay && existing) {
        existing.cleanup();
        this.channels.delete(sound.id);
      }
    }
  }

  public stopAll() {
    for (const [id, ch] of this.channels.entries()) {
      ch.cleanup();
      this.channels.delete(id);
    }
  }
}

export const ambientEngine = new AmbientAudioEngine();

export function playAlarmSound(soundId: AlarmSoundId, volume = 0.7) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = Math.max(0.05, Math.min(1, volume));
    master.connect(ctx.destination);

    const playTone = (freq: number, delay: number, duration: number, type: OscillatorType = 'sine', peak = 0.35) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      g.gain.setValueAtTime(0.001, ctx.currentTime + delay);
      g.gain.linearRampToValueAtTime(peak, ctx.currentTime + delay + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
      osc.connect(g);
      g.connect(master);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + duration + 0.05);
    };

    if (soundId === 'chime') {
      playTone(523.25, 0, 0.9, 'sine', 0.35);
      playTone(659.25, 0.18, 0.9, 'sine', 0.35);
      playTone(783.99, 0.36, 1.3, 'sine', 0.4);
    } else if (soundId === 'crystal') {
      playTone(1046.5, 0, 1.2, 'sine', 0.3);
      playTone(1318.5, 0.2, 1.4, 'sine', 0.25);
    } else if (soundId === 'gong') {
      playTone(220, 0, 2.4, 'triangle', 0.45);
      playTone(330, 0.02, 2.0, 'sine', 0.25);
    } else if (soundId === 'marimba') {
      playTone(440, 0, 0.35, 'triangle', 0.4);
      playTone(554.37, 0.16, 0.35, 'triangle', 0.4);
      playTone(659.25, 0.32, 0.6, 'triangle', 0.4);
    } else {
      playTone(880, 0, 0.18, 'square', 0.15);
      playTone(880, 0.25, 0.18, 'square', 0.15);
      playTone(1174.66, 0.5, 0.35, 'square', 0.18);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 3000);
  } catch {
    // Ignore audio context errors if blocked
  }
}
