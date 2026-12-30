'use strict';
// all sound is made here with WebAudio: an original loop for day and one for night, and short effects
const SFX = (() => {
  let ctx = null, music = null, fxOut = null, step = 0, next = 0, timer = 0;
  const on = { music: localStorage.getItem('sky-farm-music') !== '0', fx: localStorage.getItem('sky-farm-fx') !== '0' };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function wake() {   // browsers only allow sound after a touch or a key
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      music = ctx.createGain(); music.gain.value = 0.16; music.connect(ctx.destination);
      fxOut = ctx.createGain(); fxOut.gain.value = 0.35; fxOut.connect(ctx.destination);
      next = ctx.currentTime + 0.1; timer = setInterval(tick, 120);
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  }
  function tone(out, f, at, len, type, vol, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.03, len / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.05);
  }
  function hiss(at, len, freq, vol) {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(fxOut); s.start(at);
  }
  // eight bars of eighth notes; 0 is a rest
  const SONG = {
    day: { beat: 0.3, chords: [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]],
      tune: [76,0,79,0,81,79,76,0, 72,0,76,0,79,0,76,72, 77,0,81,0,84,81,77,0, 74,0,79,0,83,79,74,0,
             76,0,79,81,84,0,81,0, 79,0,76,0,72,74,76,0, 77,76,74,0,72,0,69,0, 74,0,71,0,67,0,0,0] },
    night: { beat: 0.45, chords: [[45, 52, 60], [41, 48, 57], [48, 55, 64], [43, 50, 59]],
      tune: [69,0,0,0,72,0,76,0, 0,0,74,0,0,0,0,0, 65,0,0,0,69,0,72,0, 0,0,0,0,0,0,0,0,
             67,0,0,0,72,0,76,0, 0,0,79,0,0,0,0,0, 74,0,0,0,71,0,0,0, 67,0,0,0,0,0,0,0] },
  };
  let night = false;
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const s = SONG[night ? 'night' : 'day'];
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.35) {
      if (on.music) {
        const n = s.tune[step % s.tune.length], c = s.chords[Math.floor(step / 8) % 4];
        if (n) tone(music, hz(n), next, s.beat * 3, 'triangle', 0.5);
        if (step % 8 === 0) for (const m of c) tone(music, hz(m), next, s.beat * 8, 'sine', 0.22);
        else if (step % 2 === 0) tone(music, hz(c[(step / 2) % 3] + 12), next, s.beat * 2, 'sine', 0.12);
      }
      step++; next += s.beat;
    }
  }
  const FX = {
    hoe: t => { hiss(t, 0.12, 500, 1.6); tone(fxOut, 130, t, 0.14, 'sine', 0.8, 60); },
    sow: t => { for (let i = 0; i < 3; i++) hiss(t + i * 0.06, 0.04, 2600, 0.9); },
    water: t => { for (let i = 0; i < 6; i++) hiss(t + i * 0.05, 0.11, 1400 + Math.random() * 1600, 0.55); },
    harvest: t => { tone(fxOut, hz(72), t, 0.12, 'triangle', 0.6); tone(fxOut, hz(79), t + 0.08, 0.2, 'triangle', 0.6); },
    cast: t => { [64, 71, 76, 83, 88].forEach((n, i) => tone(fxOut, hz(n), t + i * 0.06, 0.35, 'sine', 0.35)); hiss(t, 0.5, 4200, 0.25); },
    coin: t => { tone(fxOut, hz(83), t, 0.08, 'square', 0.18); tone(fxOut, hz(88), t + 0.07, 0.25, 'square', 0.18); },
    rare: t => { [72, 76, 79, 84].forEach((n, i) => tone(fxOut, hz(n), t + i * 0.09, 0.45, 'triangle', 0.5)); },
    legend: t => { [60, 67, 72, 76, 79, 84, 88, 91].forEach((n, i) => tone(fxOut, hz(n), t + i * 0.09, 0.8, 'triangle', 0.45)); hiss(t + 0.7, 0.9, 5200, 0.35); },
    sleep: t => { [72, 67, 64, 60].forEach((n, i) => tone(fxOut, hz(n), t + i * 0.18, 0.5, 'sine', 0.5)); },
  };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, true);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  return {
    on,
    play(name) { if (ctx && on.fx && ctx.state === 'running' && FX[name]) FX[name](ctx.currentTime + 0.01); },
    set(kind, v) { on[kind] = v; localStorage.setItem('sky-farm-' + kind, v ? '1' : '0'); },
    night(v) { if (v !== night) { night = v; step = 0; } },
  };
})();
