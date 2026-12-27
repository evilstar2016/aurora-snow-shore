// 全部声音用 Web Audio 实时合成，没有外部音频文件。
import { mixLevels } from './mix.js';

export function createAudio() {
  let ctx = null, started = false, master, ambient, ambientFilter, noise;
  const loops = {};
  const state = { volume: 0.7, muted: false, levels: null };
  const timers = { fire: 0, whale: 4, heart: 0, tv: 0, purr: 0 };
  let tvNote = 0;

  const applyVolume = () => master && master.gain.setTargetAtTime(state.muted ? 0 : state.volume, ctx.currentTime, 0.03);

  function noiseLoop(type, freq, q, dest) {
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(dest);
    src.start(0, Math.random() * 2);
    return { g, f };
  }

  /** 打开声音设备要几十到几百毫秒，所以在进入之前做好；这时还不出声，也不触发自动播放限制。 */
  function prepare() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    ambientFilter = ctx.createBiquadFilter();
    ambientFilter.type = 'lowpass';
    ambient = ctx.createGain();
    ambient.connect(ambientFilter).connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** 要在用户操作里调用，浏览器才允许出声。 */
  function start() {
    prepare();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (started) return;
    started = true;
    loops.wind = noiseLoop('bandpass', 420, 0.8, ambient);
    loops.waves = noiseLoop('lowpass', 750, 0.4, ambient);
    loops.under = noiseLoop('lowpass', 180, 1, master);
    applyVolume();
  }

  function tone(freq, dur, { type = 'sine', gain = 0.2, to = freq, delay = 0, attack = 0.01, dest = master } = {}) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function burst(dur, { freq = 1000, q = 0.7, type = 'lowpass', gain = 0.3, delay = 0, attack = 0.005, to = freq, dest = master } = {}) {
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 2);
    src.stop(t + dur + 0.05);
  }

  const SOUNDS = {
    step(e) {
      if (e.surface === 'snow') { burst(0.26, { freq: 1400, to: 350, gain: 0.2, attack: 0.04 }); burst(0.16, { freq: 3200, type: 'bandpass', q: 2, gain: 0.05, delay: 0.04 }); }
      else if (e.surface === 'water') burst(0.2, { freq: 900, gain: 0.16 });
      else { burst(0.08, { freq: 320, gain: 0.2 }); tone(110, 0.09, { gain: 0.08, to: 70 }); }
    },
    splash(e) { const k = e.small ? 0.45 : 1; burst(0.9, { freq: 2600, to: 260, gain: 0.5 * k, attack: 0.02 }); for (let i = 0; i < 5; i++) tone(500 + i * 130, 0.09, { to: 1200, gain: 0.05 * k, delay: 0.15 + i * 0.07 }); },
    spout() { burst(2.2, { freq: 3000, to: 400, gain: 0.55, attack: 0.25 }); burst(1.2, { freq: 300, gain: 0.4, delay: 0.1 }); },
    door(e) { tone(e.open ? 180 : 130, 0.35, { type: 'sawtooth', to: e.open ? 240 : 80, gain: 0.04 }); burst(0.12, { freq: 220, gain: 0.35, delay: e.open ? 0 : 0.3 }); },
    flap() { for (const [d, f] of [[0, 900], [0.16, 620], [0.27, 520]]) { burst(0.07, { freq: f, type: 'bandpass', q: 5, gain: 0.5, delay: d }); tone(f / 3, 0.08, { gain: 0.1, delay: d }); } },
    switch() { burst(0.03, { freq: 2500, gain: 0.25 }); },
    meow() { tone(620, 0.16, { type: 'triangle', to: 880, gain: 0.14 }); tone(880, 0.34, { type: 'triangle', to: 520, gain: 0.13, delay: 0.15 }); },
    purr() { for (let i = 0; i < 60; i++) burst(0.035, { freq: 130, gain: 0.22, delay: i * 0.042 }); },
    jump() { burst(0.15, { freq: 700, gain: 0.12 }); },
    land() { burst(0.2, { freq: 500, gain: 0.22 }); },
    takeoff() { burst(1, { freq: 400, to: 2400, gain: 0.2, attack: 0.3 }); },
    cast() { burst(0.35, { freq: 2000, type: 'bandpass', q: 3, to: 4000, gain: 0.15 }); burst(0.25, { freq: 800, gain: 0.2, delay: 0.5 }); },
    bite() { tone(880, 0.1, { gain: 0.2 }); tone(1180, 0.14, { gain: 0.2, delay: 0.12 }); burst(0.3, { freq: 1200, gain: 0.2 }); },
    clink() { tone(1900, 0.2, { gain: 0.07 }); tone(2700, 0.14, { gain: 0.04, delay: 0.02 }); },
    pour() { for (let i = 0; i < 18; i++) tone(350 + i * 28, 0.07, { to: 600 + i * 28, gain: 0.05, delay: i * 0.06 }); },
    drink() { for (let i = 0; i < 3; i++) tone(240, 0.12, { to: 130, gain: 0.14, delay: i * 0.3 }); },
    eat() { for (let i = 0; i < 6; i++) burst(0.08, { freq: 1700, type: 'bandpass', q: 2, gain: 0.14, delay: i * 0.45 }); },
    sizzle() { burst(4.8, { freq: 5000, type: 'highpass', gain: 0.07, attack: 0.5 }); },
    ding() { tone(1320, 0.8, { gain: 0.16 }); tone(1760, 0.9, { gain: 0.1, delay: 0.12 }); },
    ladder() { for (let i = 0; i < 5; i++) tone(760, 0.1, { type: 'square', gain: 0.03, delay: i * 0.45 }); },
    hatch() { tone(90, 0.5, { gain: 0.3, to: 50 }); burst(0.6, { freq: 600, gain: 0.2 }); },
    roll() { burst(1.5, { freq: 220, gain: 0.25, attack: 0.1 }); },
    pins(e) { for (let i = 0; i < Math.min(8, e.n + 1); i++) burst(0.08, { freq: 1300 + i * 150, type: 'bandpass', q: 4, gain: 0.3, delay: i * 0.035 }); },
    hurt() { tone(220, 0.4, { type: 'sawtooth', to: 80, gain: 0.18 }); },
    starve() { tone(110, 1, { type: 'triangle', to: 70, gain: 0.2 }); },
    water() { burst(1.4, { freq: 1100, to: 600, gain: 0.18, attack: 0.15 }); },
    flush() { burst(2.2, { freq: 1800, to: 200, gain: 0.3, attack: 0.2 }); },
    page() { burst(0.25, { freq: 3500, type: 'bandpass', q: 1, gain: 0.12 }); },
    throw() { burst(0.18, { freq: 900, type: 'bandpass', q: 1.5, to: 2600, gain: 0.16 }); },
    puff() { burst(0.2, { freq: 1500, to: 400, gain: 0.2 }); },
    smash() { burst(0.45, { freq: 1300, to: 220, gain: 0.5 }); tone(150, 0.2, { to: 60, gain: 0.16 }); },
    shard(e) { [0, 4, 7, 12].forEach((n, i) => tone(660 * 2 ** ((n + (e.n % 4)) / 12), 0.7, { gain: 0.1, delay: i * 0.08 })); },
    quest() { [0, 5, 9].forEach((n, i) => tone(523 * 2 ** (n / 12), 0.6, { type: 'triangle', gain: 0.1, delay: i * 0.12 })); },
    festival() { [0, 4, 7, 11, 14, 19].forEach((n, i) => tone(330 * 2 ** (n / 12), 2.4, { gain: 0.09, attack: 0.2, delay: i * 0.22 })); },
    space() { tone(300, 1.4, { to: 900, gain: 0.1, attack: 0.4 }); },
  };

  return {
    state,
    prepare,
    start,
    setVolume(v) { state.volume = v; applyVolume(); },
    toggleMute() { state.muted = !state.muted; applyVolume(); return state.muted; },
    play(e) { if (this.running) SOUNDS[e.type]?.(e); },
    get running() { return started && ctx.state === 'running'; },
    update(dt, game) {
      const levels = mixLevels(game);
      state.levels = levels;
      if (!this.running) return;
      const now = ctx.currentTime, t = game.time;
      const set = (node, v) => node.gain.setTargetAtTime(v, now, 0.2);
      set(loops.wind.g, levels.wind * (0.16 + 0.08 * Math.sin(t * 0.37)));
      loops.wind.f.frequency.setTargetAtTime(380 + Math.sin(t * 0.23) * 160, now, 0.3);
      set(loops.waves.g, levels.waves * (0.09 + 0.11 * (0.5 + 0.5 * Math.sin(t * 0.8)) ** 2));
      set(loops.under.g, levels.underwater * 0.3);
      ambientFilter.frequency.setTargetAtTime(levels.cutoff, now, 0.15);
      timers.fire -= dt;
      if (levels.fire > 0.01 && timers.fire <= 0) {
        timers.fire = 0.03 + Math.random() * 0.2;
        burst(0.02 + Math.random() * 0.04, { freq: 900 + Math.random() * 3500, type: 'bandpass', q: 3, gain: levels.fire * (0.08 + Math.random() * 0.3) });
        if (Math.random() < 0.2) burst(0.3, { freq: 300, gain: levels.fire * 0.12, attack: 0.1 });
      }
      timers.whale -= dt;
      if (levels.whale > 0.01 && timers.whale <= 0) {
        timers.whale = 7 + Math.random() * 6;
        const base = 140 + Math.random() * 90;
        tone(base, 2.4, { to: base * 2.1, gain: 0.3 * levels.whale, attack: 0.6 });
        tone(base * 2, 2, { to: base * 1.2, gain: 0.16 * levels.whale, attack: 0.5, delay: 1.9 });
      }
      timers.heart -= dt;
      if (levels.heart > 0.002 && timers.heart <= 0) {
        timers.heart = 1.2 - (t % 1.2);
        tone(68, 0.2, { to: 40, gain: 0.7 * levels.heart, delay: 0.1 });
        tone(58, 0.18, { to: 36, gain: 0.5 * levels.heart, delay: 0.4 });
      }
      timers.tv -= dt;
      const tvKey = levels.tv.cabin > levels.tv.glass ? 'cabin' : 'glass';
      if (levels.tv[tvKey] > 0.01 && timers.tv <= 0) {
        timers.tv = 0.34;
        const tunes = [[0, 4, 7, 12, 7, 4], [0, 2, 4, 7, 9, 7], [0, 3, 7, 10, 7, 3]];
        const ep = game.tv[tvKey].episode, n = tunes[ep][tvNote++ % 6];
        tone((tvKey === 'cabin' ? 330 : 262) * 2 ** (n / 12), 0.3, { type: 'triangle', gain: 0.09 * levels.tv[tvKey] });
      }
    },
  };
}
