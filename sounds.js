/*
  sounds.js — the garden's sound effects
  --------------------------------------
  Every sound is made live in the browser with the Web Audio API (no audio files).
  Browsers only allow sound after the visitor clicks or presses a key, so the audio starts
  on the first click (planting the seed is perfect for that).

  Use:  GardenSound.play('entrance'), GardenSound.play('bloom', 2), GardenSound.setNight(true),
        GardenSound.setMuted(true). Open sounds.html to listen to each one.
*/
(() => {
  'use strict';

  const VOLUME = 0.85;           // overall loudness (0..1)
  const REVERB = 0.45;           // how much soft echo is added (0..1)
  const ENTRANCE_VOLUME = 0.6;   // the planting sound, compared with its first version (1 = same, 0.5 = half)
  const BLOOM_VOLUME = 1;        // the harp strum when the flowers open (1 = normal, 0.5 = half)
  const MELODY_VOLUME = 1;       // the little tune that plays while the garden grows (1 = normal, 0.5 = half)

  let ctx = null, master, wet, noiseBuf, melody = null;
  let muted = false;
  try { muted = localStorage.getItem('sound') === 'off'; } catch (e) {}

  // make the audio engine (only once, after a click)
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ctx.destination);

    // a soft "room" echo: a convolver fed with fading noise
    const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    wet = ctx.createGain(); wet.gain.value = REVERB;
    wet.connect(verb); verb.connect(master);

    // two seconds of white noise, reused for rustles and whooshes
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, init, { passive: true }));

  // send a node to the speakers (dry) and to the echo (wet)
  function out(node, echo = 1) {
    node.connect(master);
    if (echo > 0) { const s = ctx.createGain(); s.gain.value = echo; node.connect(s); s.connect(wet); }
  }

  // one note with a soft attack and a fading tail
  // `to`: send it into a group (like the melody) instead of straight to the speakers
  function tone(freq, at, dur, { type = 'sine', gain = 0.2, attack = 0.005, echo = 1, glideTo = 0, filter = 0, to = null } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur * 0.6);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let last = g;
    o.connect(g);
    if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; g.connect(f); last = f; }
    if (to) last.connect(to); else out(last, echo);
    o.start(at); o.stop(at + dur + 0.05);
    return o;
  }

  // a burst of filtered noise; the filter can sweep from one pitch to another
  function noise(at, dur, { from = 2000, to = 2000, q = 1, gain = 0.1, attack = 0.05, type = 'bandpass', echo = 0.5 } = {}) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); out(g, echo);
    src.start(at, Math.random() * 0.5); src.stop(at + dur + 0.05);
  }

  const hz = n => 440 * Math.pow(2, (n - 69) / 12);         // MIDI note number -> frequency
  const PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];     // C major pentatonic, from C5 up
  // the chord strummed when the flowers open (note numbers: 60 = middle C, +1 = one piano key up)
  const STRUM = [48, 55, 60, 64, 67, 72, 76, 79, 84];   // C major, from low C up to high C

  /* ---------------- the sounds ---------------- */
  const SOUNDS = {
    // planting: the garden opening up. A warm chord swells in while a breeze rises
    // and a sparkle of notes climbs, like a curtain being drawn back.
    // ENTRANCE_VOLUME makes the whole thing louder or softer (1 = the first version).
    entrance() {
      const t = ctx.currentTime + 0.02;
      [48, 55, 60, 64, 67, 71, 74].forEach((n, k) => {            // C major 9, low to high
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = k < 2 ? 'sine' : 'triangle';
        o.frequency.value = hz(n); o.detune.value = (k % 2 ? 4 : -4);
        f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3200, t + 1.4);
        g.gain.setValueAtTime(0.0001, t + k * 0.06);
        g.gain.exponentialRampToValueAtTime(0.05 * ENTRANCE_VOLUME, t + 0.9 + k * 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
        o.connect(f); f.connect(g); out(g, 1.2);
        o.start(t); o.stop(t + 3.7);
      });
      noise(t, 1.6, { from: 300, to: 3500, q: 0.8, gain: 0.05 * ENTRANCE_VOLUME, attack: 0.9, echo: 1 });   // the rising breeze
      [84, 86, 88, 91, 93, 96, 98, 100].forEach((n, k) =>                                    // the sparkle
        tone(hz(n), t + 0.55 + k * 0.085, 1.4, { type: 'sine', gain: 0.045 * ENTRANCE_VOLUME, echo: 1.4 }));
    },

    // the seed landing in the soil: a little drop and a soft thud
    plip() {
      const t = ctx.currentTime + 0.01;
      tone(1100, t, 0.18, { gain: 0.3, glideTo: 260, echo: 0.6 });
      tone(95, t + 0.01, 0.25, { gain: 0.35, echo: 0.1 });
      noise(t, 0.12, { from: 900, to: 300, q: 1, gain: 0.1, attack: 0.005, type: 'lowpass', echo: 0.2 });
    },

    // the garden growing: a gentle music-box melody with a soft harp underneath, played while the
    // stems grow. It's sped up to finish in `seconds` (just before the first flower opens), and
    // fades out the moment the first bloom bell rings, so the two never overlap.
    grow(seconds = 3.2) {
      const t = ctx.currentTime + 0.05;
      const beat = Math.min(0.5, Math.max(0.15, seconds / 13));       // 13 beats in the tune: speed it up to fit
      const v = MELODY_VOLUME;
      if (melody) melody.disconnect();
      melody = ctx.createGain();                                     // all the tune's notes go through here, so it can be faded out
      out(melody, 1.2);
      const to = melody;
      // music box: a round note with a bright little "tine" on top
      const box = (n, at, len = 1.6, g = 1) => {
        const f = hz(n);
        tone(f, at, len, { gain: 0.09 * v * g, attack: 0.004, to });
        tone(f * 2, at, len * 0.5, { gain: 0.02 * v * g, attack: 0.003, to });
        tone(f * 3.01, at, 0.25, { gain: 0.012 * v * g, attack: 0.002, to });
      };
      // harp: soft low notes, rolled
      const harp = (n, at, g = 1) => tone(hz(n), at, 1.4, { type: 'triangle', gain: 0.045 * v * g, attack: 0.01, filter: 1800, to });

      // the tune, a beat at a time: C, A minor, F, G, then home to C
      const BARS = [
        { chord: [48, 55, 64], tune: [76, 79, 84] },
        { chord: [45, 52, 60], tune: [81, 76, 72] },
        { chord: [41, 48, 57], tune: [77, 81, 84] },
        { chord: [43, 50, 59], tune: [86, 83, 79] },
        { chord: [48, 55, 64, 72], tune: [84] },
      ];
      BARS.forEach((bar, k) => {
        const at = t + k * beat * 3;
        bar.chord.forEach((n, j) => harp(n, at + j * 0.06, j ? 0.7 : 1));
        bar.tune.forEach((n, j) => box(n, at + j * beat, k === BARS.length - 1 ? 1.2 : 1, k === BARS.length - 1 ? 1.1 : 1));
      });
    },

    // the flowers opening: one clear harp strum, a chord rolled from low to high
    bloom() {
      const t = ctx.currentTime + 0.01;
      STRUM.forEach((n, k) => {
        const at = t + k * 0.05, f = hz(n);                        // each string a moment after the last
        tone(f, at, 2.4, { type: 'triangle', gain: 0.07 * BLOOM_VOLUME, attack: 0.003, filter: 3200, echo: 1.3 });
        tone(f * 2, at, 0.5, { gain: 0.018 * BLOOM_VOLUME, attack: 0.002, echo: 1 });   // the bright pluck
      });
    },

    // hovering a lily: leaves brushing, with a faint tinkle
    rustle() {
      const t = ctx.currentTime + 0.01;
      noise(t, 0.4, { from: 4200, to: 2600, q: 1.4, gain: 0.08, attack: 0.08, echo: 0.4 });
      noise(t + 0.12, 0.3, { from: 3000, to: 5000, q: 1.6, gain: 0.05, attack: 0.06, echo: 0.4 });
      tone(hz(96 + [0, 2, 4, 7][Math.floor(Math.random() * 4)]), t + 0.05, 0.6, { gain: 0.03, echo: 1.2 });
    },

    // opening a section: a soft plucked string
    pluck(high = false) {
      const t = ctx.currentTime + 0.01, base = high ? 79 : 67;
      tone(hz(base), t, 0.7, { type: 'triangle', gain: 0.22, filter: 2400, echo: 0.8 });
      tone(hz(base + 12), t, 0.35, { type: 'sine', gain: 0.08, echo: 0.8 });
      tone(hz(base + 7), t + 0.07, 0.6, { type: 'triangle', gain: 0.11, filter: 2400, echo: 0.8 });
    },


    // flowers gathering into the vase: a whoosh that narrows
    whooshIn() {
      const t = ctx.currentTime + 0.01;
      noise(t, 0.6, { from: 2400, to: 500, q: 1.2, gain: 0.11, attack: 0.25, echo: 0.6 });
    },
    // flowers spreading back out: a whoosh that opens
    whooshOut() {
      const t = ctx.currentTime + 0.01;
      noise(t, 0.6, { from: 500, to: 2600, q: 1.2, gain: 0.11, attack: 0.25, echo: 0.6 });
      tone(hz(84), t + 0.35, 1.2, { gain: 0.03, echo: 1.4 });
    },

    // switching tabs or the sun/moon toggle: a tiny tick
    tick() {
      const t = ctx.currentTime + 0.01;
      tone(1800, t, 0.06, { gain: 0.12, echo: 0.2 });
    },
  };

  /* ---------------- night ambience: crickets and a little wind ---------------- */
  let night = null;
  function startNight() {
    if (night || !ctx) return;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 2.5);
    out(bus, 0.6);

    // wind: low noise that slowly swells and fades
    const w = ctx.createBufferSource(); w.buffer = noiseBuf; w.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 380;
    const wg = ctx.createGain(); wg.gain.value = 0.018;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.08; lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(wg.gain);
    w.connect(wf); wf.connect(wg); wg.connect(bus);
    w.start(); lfo.start();

    // crickets: short chirps at random moments
    const chirp = () => {
      if (!night) return;
      const t = ctx.currentTime + 0.02, f = 4300 + Math.random() * 500, pulses = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < pulses; k++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), s = t + k * 0.055;
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(0.012, s + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 0.04);
        o.connect(g); g.connect(bus); o.start(s); o.stop(s + 0.05);
      }
      night.timer = setTimeout(chirp, 500 + Math.random() * 1600);
    };
    night = { bus, stop: () => { try { w.stop(); lfo.stop(); } catch (e) {} } };
    chirp();
  }
  function stopNight() {
    if (!night) return;
    const n = night; night = null;
    clearTimeout(n.timer);
    n.bus.gain.cancelScheduledValues(ctx.currentTime);
    n.bus.gain.setValueAtTime(Math.max(0.0001, n.bus.gain.value), ctx.currentTime);
    n.bus.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    setTimeout(n.stop, 1300);
  }
  let wantNight = false;

  /* ---------------- public controls ---------------- */
  let lastPlayed = {};
  window.GardenSound = {
    // fade out the growing melody (called when the first flower opens)
    stopMelody() {
      if (!melody || !ctx) return;
      const m = melody; melody = null;
      m.gain.cancelScheduledValues(ctx.currentTime);
      m.gain.setValueAtTime(m.gain.value, ctx.currentTime);
      m.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
      setTimeout(() => m.disconnect(), 400);
    },
    // play a sound by name; `gap` stops the same sound repeating too fast (seconds)
    play(name, arg, gap = 0) {
      if (muted || !SOUNDS[name] || !init()) return;
      const now = ctx.currentTime;
      if (gap && now - (lastPlayed[name] || -1) < gap) return;
      lastPlayed[name] = now;
      SOUNDS[name](arg);
    },
    setNight(on) {
      wantNight = on;
      if (on && !muted && init()) startNight(); else if (ctx) stopNight();
    },
    setMuted(m) {
      muted = m;
      try { localStorage.setItem('sound', m ? 'off' : 'on'); } catch (e) {}
      if (ctx) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(m ? 0 : VOLUME, ctx.currentTime, 0.05);
      }
      if (m) { if (ctx) stopNight(); } else if (wantNight) this.setNight(true);
    },
    get muted() { return muted; },
    get night() { return !!night; },
    names: Object.keys(SOUNDS),
  };
})();
