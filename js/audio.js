// audio.js
// Tiny synthesised sound kit using the Web Audio API. No audio files:
// every sound is built from oscillators, so the game stays a few files.

const Sound = {
  ctx: null,
  master: null,
  muted: false,
  drone: null,

  // Browsers only allow audio after a click or key press, so this is
  // called from the first "start" interaction.
  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(this.ctx.destination);
    this.startDrone();
  },

  // A low, slowly breathing pad: two detuned tones through a soft filter.
  startDrone() {
    const { ctx } = this;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    filter.connect(gain).connect(this.master);

    [55, 55.4, 82.4].forEach(freq => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    });

    // Slow wobble on the filter so the drone "breathes".
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoDepth.gain.value = 180;
    lfo.connect(lfoDepth).connect(filter.frequency);
    lfo.start();
    this.drone = gain;
  },

  tone(freq, duration = 0.12, type = 'sine', volume = 0.18, delay = 0) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  },

  click() { this.tone(1320, 0.06, 'square', 0.04); },
  lay() { this.tone(660, 0.14, 'triangle', 0.12); this.tone(990, 0.18, 'sine', 0.08, 0.05); },
  unlay() { this.tone(440, 0.12, 'triangle', 0.1); },
  error() { this.tone(140, 0.25, 'sawtooth', 0.08); },
  type() { this.tone(2400 + Math.random() * 400, 0.02, 'square', 0.015); },
  step() { this.tone(880, 0.08, 'sine', 0.08); },
  success() {
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.1, i * 0.09));
  },
  fail() {
    [392, 311.1, 233.1].forEach((f, i) => this.tone(f, 0.5, 'sawtooth', 0.06, i * 0.15));
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
    return this.muted;
  },
};
