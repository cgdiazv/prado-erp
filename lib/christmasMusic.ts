/**
 * Pure Web Audio API Christmas Music Box & Bell Chimes Player.
 * Zero external audio dependencies, instant playback upon user click,
 * lush celesta + warm bell harmonics + procedural concert hall reverb.
 */

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  'F#4': 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  'F#5': 739.99,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
};

interface MelodyEvent {
  /** Start beat (quarter-note units) */
  beat: number;
  /** Duration in beats */
  dur: number;
  /** Melody note name */
  note: string;
  /** Optional warm harmony / bass note */
  bass?: string;
  /** Optional high sparkle chime */
  harmony?: string;
}

// "We Wish You a Merry Christmas" (C major bright music-box arrangement)
// Followed smoothly by "Jingle Bells" chorus for a joyful ~30-second loop
const HOLIDAY_MEDLEY: MelodyEvent[] = [
  // --- We Wish You a Merry Christmas (in C major) ---
  { beat: 0, dur: 1, note: 'G4', bass: 'C3' },
  { beat: 1, dur: 1, note: 'C5', bass: 'C3', harmony: 'E4' },
  { beat: 2, dur: 0.5, note: 'C5' },
  { beat: 2.5, dur: 0.5, note: 'D5' },
  { beat: 3, dur: 0.5, note: 'C5' },
  { beat: 3.5, dur: 0.5, note: 'B4' },
  { beat: 4, dur: 1, note: 'A4', bass: 'F3', harmony: 'C4' },
  { beat: 5, dur: 1, note: 'A4' },

  { beat: 6, dur: 1, note: 'A4', bass: 'D3' },
  { beat: 7, dur: 1, note: 'D5', bass: 'G3', harmony: 'F4' },
  { beat: 8, dur: 0.5, note: 'D5' },
  { beat: 8.5, dur: 0.5, note: 'E5' },
  { beat: 9, dur: 0.5, note: 'D5' },
  { beat: 9.5, dur: 0.5, note: 'C5' },
  { beat: 10, dur: 1, note: 'B4', bass: 'G3', harmony: 'D4' },
  { beat: 11, dur: 1, note: 'G4' },

  { beat: 12, dur: 1, note: 'G4', bass: 'E3' },
  { beat: 13, dur: 1, note: 'E5', bass: 'C3', harmony: 'G4' },
  { beat: 14, dur: 0.5, note: 'E5' },
  { beat: 14.5, dur: 0.5, note: 'F5' },
  { beat: 15, dur: 0.5, note: 'E5' },
  { beat: 15.5, dur: 0.5, note: 'D5' },
  { beat: 16, dur: 1, note: 'C5', bass: 'A3', harmony: 'E4' },
  { beat: 17, dur: 1, note: 'A4', bass: 'F3' },

  { beat: 18, dur: 0.5, note: 'G4', bass: 'D3' },
  { beat: 18.5, dur: 0.5, note: 'G4' },
  { beat: 19, dur: 1, note: 'A4', bass: 'F3', harmony: 'C4' },
  { beat: 20, dur: 1, note: 'D5', bass: 'G3', harmony: 'B4' },
  { beat: 21, dur: 1, note: 'B4', bass: 'G3' },
  { beat: 22, dur: 2.5, note: 'C5', bass: 'C3', harmony: 'E4' },

  // Gentle music-box bridge arpeggio
  { beat: 24.5, dur: 0.5, note: 'E5', bass: 'C3' },
  { beat: 25, dur: 0.5, note: 'G5' },
  { beat: 25.5, dur: 1, note: 'C6', harmony: 'E5' },

  // --- Jingle Bells (warm festive music-box chorus in C major) ---
  { beat: 27, dur: 1, note: 'E5', bass: 'C3', harmony: 'G4' },
  { beat: 28, dur: 1, note: 'E5' },
  { beat: 29, dur: 2, note: 'E5', bass: 'G3', harmony: 'C5' },

  { beat: 31, dur: 1, note: 'E5', bass: 'C3', harmony: 'G4' },
  { beat: 32, dur: 1, note: 'E5' },
  { beat: 33, dur: 2, note: 'E5', bass: 'G3', harmony: 'C5' },

  { beat: 35, dur: 1, note: 'E5', bass: 'C3' },
  { beat: 36, dur: 1, note: 'G5', harmony: 'C5' },
  { beat: 37, dur: 1.5, note: 'C5', bass: 'E3' },
  { beat: 38.5, dur: 0.5, note: 'D5' },
  { beat: 39, dur: 3.5, note: 'E5', bass: 'C3', harmony: 'G4' },

  { beat: 43, dur: 1, note: 'F5', bass: 'F3', harmony: 'A4' },
  { beat: 44, dur: 1, note: 'F5' },
  { beat: 45, dur: 1.5, note: 'F5', bass: 'F3' },
  { beat: 46.5, dur: 0.5, note: 'F5' },

  { beat: 47, dur: 1, note: 'F5', bass: 'C3' },
  { beat: 48, dur: 1, note: 'E5', harmony: 'G4' },
  { beat: 49, dur: 1, note: 'E5' },
  { beat: 50, dur: 0.5, note: 'E5' },
  { beat: 50.5, dur: 0.5, note: 'E5' },

  { beat: 51, dur: 1, note: 'G5', bass: 'G3', harmony: 'B4' },
  { beat: 52, dur: 1, note: 'G5' },
  { beat: 53, dur: 1, note: 'F5', bass: 'G3' },
  { beat: 54, dur: 1, note: 'D5', harmony: 'B4' },
  { beat: 55, dur: 4, note: 'C5', bass: 'C3', harmony: 'E4' },
];

const TOTAL_BEATS = 60;
const TEMPO_BPM = 122;
const BEAT_SEC = 60 / TEMPO_BPM;

export class ChristmasMusicBox {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private nextLoopStart = 0;
  private isPlaying = false;
  private isMuted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      this.reverbNode = this.createReverb(this.ctx, 2.2, 2.6);
      const reverbWet = this.ctx.createGain();
      reverbWet.gain.value = 0.28;
      this.reverbNode.connect(reverbWet);
      reverbWet.connect(this.masterGain);
    }
    return this.ctx;
  }

  private createReverb(ctx: AudioContext, durationSec: number, decay: number): ConvolverNode {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private scheduleBellNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    volume: number,
    isBass = false
  ) {
    if (!this.masterGain || !this.reverbNode) return;

    const noteGain = ctx.createGain();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(isBass ? freq * 2 : freq * 3, startTime);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(isBass ? 0.14 : 0.16, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(
      0.001,
      startTime + Math.min(durationSec * 0.85, 0.7)
    );

    const ringTail = Math.max(durationSec * 1.45, isBass ? 1.5 : 1.1);
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + ringTail);

    osc1.connect(noteGain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(noteGain);

    noteGain.connect(this.masterGain);
    noteGain.connect(this.reverbNode);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + ringTail + 0.05);
    osc2.stop(startTime + ringTail + 0.05);
  }

  private scheduleLoop(loopStartTime: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;

    for (const ev of HOLIDAY_MEDLEY) {
      const start = loopStartTime + ev.beat * BEAT_SEC;
      const dur = ev.dur * BEAT_SEC;

      const mainFreq = NOTE_FREQ[ev.note];
      if (mainFreq) {
        this.scheduleBellNote(ctx, mainFreq, start, dur, 0.24, false);
      }

      if (ev.harmony && NOTE_FREQ[ev.harmony]) {
        this.scheduleBellNote(ctx, NOTE_FREQ[ev.harmony], start + 0.015, dur * 1.1, 0.11, false);
      }

      if (ev.bass && NOTE_FREQ[ev.bass]) {
        this.scheduleBellNote(ctx, NOTE_FREQ[ev.bass], start, dur * 1.6, 0.14, true);
      }
    }
  }

  public async start() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume failure
      }
    }

    if (this.isPlaying) return;
    this.isPlaying = true;

    const loopDurationSec = TOTAL_BEATS * BEAT_SEC;
    this.nextLoopStart = ctx.currentTime + 0.08;
    this.scheduleLoop(this.nextLoopStart);
    this.nextLoopStart += loopDurationSec;

    this.loopTimer = setInterval(() => {
      if (!this.ctx || !this.isPlaying) return;
      if (this.ctx.currentTime + 2.5 >= this.nextLoopStart) {
        this.scheduleLoop(this.nextLoopStart);
        this.nextLoopStart += loopDurationSec;
      }
    }, 800);
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, now, 0.06);
    }
  }

  public restart() {
    this.stop();
    void this.start();
  }

  public stop() {
    this.isPlaying = false;
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
      this.reverbNode = null;
    }
  }
}
