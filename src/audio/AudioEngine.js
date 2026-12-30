/**
 * All sound is synthesized with the Web Audio API; nothing is downloaded.
 * Effects are short recipes. The music is a slow, generative drone whose
 * chords follow the lineage and thin out as the player goes deeper.
 */
const EFFECTS = {
  step: ({ noise, random }) =>
    noise({ at: 0, length: 0.07, freq: 260 + random() * 160, gain: 0.35, type: 'lowpass' }),
  bump: ({ noise }) => noise({ length: 0.12, freq: 160, gain: 0.7, type: 'lowpass' }),
  reveal: ({ tone, random }) =>
    tone({ freq: 700 + random() * 500, length: 0.05, gain: 0.03, type: 'triangle' }),
  click: ({ tone }) => tone({ freq: 420, length: 0.05, gain: 0.12, type: 'triangle' }),
  turn: ({ noise, tone }) => {
    noise({ length: 0.13, freq: 700, gain: 0.35, type: 'bandpass' });
    tone({ freq: 150, to: 110, length: 0.1, gain: 0.16, type: 'triangle' });
  },
  hint: ({ tone }) => {
    tone({ freq: 880, length: 0.5, gain: 0.12, wet: 0.7 });
    tone({ at: 0.09, freq: 1318.5, length: 0.7, gain: 0.1, wet: 0.7 });
  },
  wrong: ({ tone, noise }) => {
    tone({ freq: 185, to: 92, length: 0.55, gain: 0.28, type: 'sawtooth', cutoff: 700 });
    noise({ length: 0.5, freq: 420, gain: 0.4, type: 'lowpass' });
  },
  ignite: ({ noise, tone, scale }) => {
    noise({ length: 0.9, freq: 500, to: 2600, gain: 0.55, type: 'bandpass', attack: 0.12 });
    [0, 2, 4, 7].forEach((note, i) =>
      tone({ at: 0.12 + i * 0.09, freq: scale(note, 2), length: 1.1, gain: 0.13, wet: 0.6 })
    );
  },
  crossing: ({ tone, scale }) => {
    [0, 3, 6].forEach((note, i) =>
      tone({
        at: i * 0.05,
        freq: scale(note, 1),
        length: 2.2,
        gain: 0.12,
        attack: 0.4,
        type: 'triangle',
        wet: 0.9
      })
    );
  },
  story: ({ noise }) =>
    noise({ length: 0.5, freq: 900, to: 300, gain: 0.18, type: 'bandpass', attack: 0.15 }),
  gate: ({ noise, tone }) => {
    for (let i = 0; i < 7; i++)
      noise({ at: i * 0.12, length: 0.09, freq: 1500 - i * 90, gain: 0.35, type: 'bandpass' });
    tone({ freq: 62, to: 48, length: 1.4, gain: 0.5, attack: 0.1, wet: 0.5 });
  },
  descend: ({ tone, scale }) =>
    [7, 4, 2, 0].forEach((note, i) =>
      tone({ at: i * 0.16, freq: scale(note, 1), length: 1.4, gain: 0.16, wet: 0.8 })
    ),
  feat: ({ tone, scale }) =>
    [0, 4, 7, 9].forEach((note, i) =>
      tone({ at: i * 0.07, freq: scale(note, 3), length: 0.6, gain: 0.08, wet: 0.6 })
    ),
  over: ({ tone, noise }) => {
    noise({ length: 1.6, freq: 1400, to: 90, gain: 0.5, type: 'lowpass' });
    tone({ freq: 110, to: 41, length: 2.4, gain: 0.4, type: 'triangle', wet: 0.6 });
  },
  victory: ({ tone, scale }) =>
    [0, 2, 4, 7, 9, 11, 14].forEach((note, i) =>
      tone({ at: i * 0.15, freq: scale(note, 2), length: 2.4, gain: 0.12, wet: 0.8 })
    )
};

/** Scale degrees in semitones: hopeful for the hero, uneasy for the villain. */
const SCALES = { A: [0, 2, 3, 5, 7, 9, 10], B: [0, 1, 3, 5, 7, 8, 10] };
const CHORDS = {
  A: [
    [0, 4, 9],
    [3, 7, 9],
    [2, 6, 11],
    [0, 4, 7]
  ],
  B: [
    [0, 4, 8],
    [1, 5, 7],
    [0, 3, 9],
    [-2, 4, 8]
  ]
};
const ROOT = 73.42; // D2

export default class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.lineage = 'A';
    this.depth = 0;
    this.random = Math.random;
  }

  /** Browsers allow sound only after a gesture; call this from one. */
  unlock() {
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    if (!this.context) {
      try {
        this.context = new Context();
      } catch {
        return;
      }
      this.wire();
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }

  wire() {
    const { context } = this;
    const gain = (value, target) => {
      const node = context.createGain();
      node.gain.value = value;
      node.connect(target);
      return node;
    };
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    this.effectBus = gain(this.settings.sound, limiter);
    this.musicBus = gain(this.settings.music, limiter);
    this.reverb = context.createConvolver();
    this.reverb.buffer = this.impulse(2.8);
    this.reverb.connect(gain(0.8, this.effectBus));
    this.musicReverb = context.createConvolver();
    this.musicReverb.buffer = this.reverb.buffer;
    this.musicReverb.connect(this.musicBus);
    this.noiseBuffer = this.makeNoise(2);
    this.startMusic();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) context.suspend().catch(() => {});
      else context.resume().catch(() => {});
    });
  }

  makeNoise(seconds) {
    const { context } = this;
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Room of stone: exponentially fading noise. */
  impulse(seconds) {
    const { context } = this;
    const length = context.sampleRate * seconds;
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2) * 0.5;
      }
    }
    return buffer;
  }

  scale(degree, octave = 1) {
    const steps = SCALES[this.lineage];
    const index = ((degree % 7) + 7) % 7;
    const semitones = steps[index] + 12 * Math.floor(degree / 7) + 12 * octave;
    return ROOT * Math.pow(2, semitones / 12);
  }

  envelope(node, { at = 0, length, gain, attack = 0.008 }, bus, room, wet = 0.25) {
    const { context } = this;
    const start = context.currentTime + at;
    const level = context.createGain();
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(gain, start + Math.min(attack, length * 0.5));
    level.gain.exponentialRampToValueAtTime(0.0001, start + length);
    node.connect(level);
    level.connect(bus);
    const send = context.createGain();
    send.gain.value = wet;
    level.connect(send);
    send.connect(room);
    return start;
  }

  tone(options, bus = this.effectBus, room = this.reverb) {
    const { freq, to, length, type = 'sine', cutoff, wet } = options;
    const { context } = this;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    let output = oscillator;
    if (cutoff) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      oscillator.connect(filter);
      output = filter;
    }
    const start = this.envelope(output, options, bus, room, wet);
    oscillator.frequency.setValueAtTime(freq, start);
    if (to) oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    oscillator.start(start);
    oscillator.stop(start + length + 0.05);
  }

  noise(options, bus = this.effectBus, room = this.reverb) {
    const { freq, to, length, type } = options;
    const { context } = this;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    source.connect(filter);
    const start = this.envelope(filter, options, bus, room, 0.2);
    filter.frequency.setValueAtTime(freq, start);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, start + length);
    source.start(start, Math.random());
    source.stop(start + length + 0.05);
  }

  get audible() {
    return this.context?.state === 'running';
  }

  play(name) {
    if (!this.audible || this.settings.sound <= 0) return false;
    EFFECTS[name]({
      tone: options => this.tone(options),
      noise: options => this.noise(options),
      scale: (degree, octave) => this.scale(degree, octave),
      random: this.random
    });
    return true;
  }

  /* ---------------------------------------------------------------- music */

  startMusic() {
    this.chord = 0;
    this.crackle();
    const loop = () => {
      if (this.audible && this.settings.music > 0) this.playChord();
      this.musicTimer = setTimeout(loop, 7200);
    };
    loop();
  }

  playChord() {
    const chord = CHORDS[this.lineage][this.chord++ % CHORDS[this.lineage].length];
    chord.forEach((note, i) => {
      [-3, 3].forEach(detune =>
        this.tone(
          {
            freq: this.scale(note, i === 0 ? 0 : 1) * Math.pow(2, detune / 1200),
            length: 9.5,
            attack: 3.2,
            gain: 0.075,
            type: 'sawtooth',
            cutoff: Math.max(240, 620 - this.depth * 36),
            wet: 0.6
          },
          this.musicBus,
          this.musicReverb
        )
      );
    });
    // Now and then a drop falls, or a bell answers from below
    if (Math.random() < 0.65) {
      this.tone(
        {
          at: 1 + Math.random() * 5,
          freq: this.scale(chord[Math.floor(Math.random() * chord.length)], 3),
          length: 2.6,
          gain: 0.045,
          wet: 1
        },
        this.musicBus,
        this.musicReverb
      );
    }
  }

  /** The torch: soft hiss with random pops. */
  crackle() {
    const pop = () => {
      if (this.audible && this.settings.sound > 0 && this.burning) {
        this.noise({
          length: 0.02 + Math.random() * 0.04,
          freq: 1200 + Math.random() * 2600,
          gain: 0.03 + Math.random() * 0.09,
          type: 'bandpass'
        });
      }
      setTimeout(pop, 90 + Math.random() * 420);
    };
    pop();
  }

  setMood({ lineage = this.lineage, depth = this.depth, burning = this.burning }) {
    Object.assign(this, { lineage, depth, burning });
  }

  applySettings(settings) {
    this.settings = settings;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.effectBus.gain.setTargetAtTime(settings.sound, now, 0.05);
    this.musicBus.gain.setTargetAtTime(settings.music, now, 0.2);
  }
}
