// audio.js — 効果音と BGM を WebAudio で合成する（音声ファイルを使わない）
// 曲はすべてこのファイルで書いたオリジナルの短いループ。
(function () {
  let ctx = null;
  let master = null;
  let muted = false;
  try { muted = localStorage.getItem('6sq_mute') === '1'; } catch (e) {}

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  const freq = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function tone(note, start, dur, type = 'square', vol = 0.12, slideTo = null) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq(note), start);
    if (slideTo !== null) o.frequency.exponentialRampToValueAtTime(freq(slideTo), start + dur);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    o.connect(g);
    g.connect(master);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  function noise(start, dur, vol = 0.2, hp = 800) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(start);
  }

  const SFX = {
    select: (t) => tone(84, t, 0.06, 'square', 0.08),
    move: (t) => { tone(72, t, 0.05, 'square', 0.07); tone(79, t + 0.05, 0.07, 'square', 0.07); },
    hit: (t) => { noise(t, 0.12, 0.25, 1200); tone(60, t, 0.12, 'square', 0.1, 40); },
    crit: (t) => { noise(t, 0.2, 0.35, 600); tone(91, t, 0.08, 'square', 0.1); tone(96, t + 0.06, 0.18, 'square', 0.1, 84); },
    hurt: (t) => { noise(t, 0.25, 0.3, 200); tone(48, t, 0.25, 'sawtooth', 0.12, 36); },
    wrong: (t) => { tone(58, t, 0.14, 'square', 0.1); tone(53, t + 0.14, 0.3, 'square', 0.1); },
    heal: (t) => [72, 76, 79, 84].forEach((n, i) => tone(n, t + i * 0.06, 0.15, 'triangle', 0.15)),
    coin: (t) => { tone(88, t, 0.06, 'square', 0.07); tone(93, t + 0.06, 0.2, 'square', 0.07); },
    special: (t) => {
      for (let i = 0; i < 10; i++) tone(60 + i * 3, t + i * 0.035, 0.1, 'square', 0.08);
      noise(t + 0.35, 0.5, 0.4, 300);
    },
    win: (t) => [67, 72, 76, 79, 84].forEach((n, i) => tone(n, t + i * 0.09, i === 4 ? 0.5 : 0.12, 'square', 0.1)),
    levelup: (t) => [72, 76, 79, 72, 76, 79, 84].forEach((n, i) => tone(n, t + i * 0.08, i === 6 ? 0.6 : 0.1, 'triangle', 0.18)),
    lose: (t) => [67, 63, 60, 55].forEach((n, i) => tone(n, t + i * 0.22, 0.3, 'triangle', 0.18)),
    combo: (t) => tone(96, t, 0.08, 'square', 0.06),
  };

  function sfx(name) {
    if (muted || !ensure()) return;
    const f = SFX[name];
    if (f) f(ctx.currentTime + 0.01);
  }

  // ---- BGM ----
  // 1拍 = 配列1要素。数字は MIDI ノート、0 は休符。
  const SONGS = {
    title: {
      bpm: 96,
      lead: [72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 72, 74, 76, 0, 0, 0, 72, 0, 76, 79, 84, 0, 83, 81, 79, 0, 76, 74, 72, 0, 0, 0],
      bass: [48, 48, 55, 55, 53, 53, 55, 55, 45, 45, 52, 52, 50, 50, 55, 55],
    },
    field: {
      bpm: 120,
      lead: [67, 0, 72, 0, 74, 76, 74, 72, 69, 0, 72, 0, 67, 0, 0, 0, 65, 0, 69, 0, 72, 74, 72, 69, 71, 0, 74, 0, 79, 0, 0, 0],
      bass: [48, 55, 48, 55, 45, 52, 45, 52, 41, 48, 41, 48, 43, 50, 43, 50],
    },
    battle: {
      bpm: 156,
      lead: [69, 72, 76, 72, 69, 72, 76, 79, 77, 76, 74, 72, 74, 0, 71, 0, 69, 72, 76, 72, 69, 72, 76, 81, 79, 77, 76, 74, 76, 0, 0, 0],
      bass: [45, 45, 57, 45, 45, 45, 57, 45, 41, 41, 53, 41, 43, 43, 55, 43],
    },
    boss: {
      bpm: 168,
      lead: [62, 0, 65, 62, 68, 0, 67, 65, 62, 0, 65, 62, 70, 69, 68, 67, 62, 0, 65, 62, 68, 0, 67, 65, 74, 73, 72, 71, 70, 0, 0, 0],
      bass: [38, 38, 50, 38, 38, 38, 50, 38, 37, 37, 49, 37, 36, 36, 48, 36],
    },
    rest: {
      bpm: 76,
      lead: [76, 0, 74, 72, 74, 0, 0, 0, 72, 0, 69, 67, 69, 0, 0, 0, 67, 0, 69, 72, 74, 0, 76, 0, 72, 0, 0, 0, 0, 0, 0, 0],
      bass: [48, 0, 52, 0, 45, 0, 48, 0, 41, 0, 45, 0, 43, 0, 47, 0],
    },
  };

  let current = null;
  let timer = null;
  let step = 0;
  let nextTime = 0;

  function bgm(name) {
    if (current === name) return;
    current = name;
    if (timer) { clearInterval(timer); timer = null; }
    if (!name || !ensure()) return;
    const song = SONGS[name];
    if (!song) return;
    step = 0;
    nextTime = ctx.currentTime + 0.1;
    const beat = 60 / song.bpm / 2; // 8分音符
    timer = setInterval(() => {
      if (muted) { nextTime = ctx.currentTime + 0.1; return; }
      while (nextTime < ctx.currentTime + 0.25) {
        const n = song.lead[step % song.lead.length];
        if (n) tone(n, nextTime, beat * 0.9, 'square', 0.045);
        if (step % 2 === 0) {
          const b = song.bass[(step / 2) % song.bass.length];
          if (b) tone(b, nextTime, beat * 1.8, 'triangle', 0.11);
        }
        if (name === 'battle' || name === 'boss') {
          if (step % 4 === 0) noise(nextTime, 0.05, 0.07, 3000);
        }
        step++;
        nextTime += beat;
      }
    }, 60);
  }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem('6sq_mute', m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = m ? 0 : 0.5;
  }

  // 画面を 閉じたり 別のアプリに 切りかえたら 音を 止める（スマホで 鳴りっぱなしに なるのを 防ぐ）
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume();
  });
  window.addEventListener('pagehide', () => { if (ctx) ctx.suspend(); });

  window.Sound = {
    sfx,
    bgm,
    unlock: ensure,
    get muted() { return muted; },
    setMuted,
  };
})();
