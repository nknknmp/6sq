// world.js — 町の外のフィールド。歩くと病魔に出くわし、クイズで戦う。
// 町・洞窟（六層の入り口）を道でつなぎ、先へ進むほど瘴気（紫のもや）が晴れて通れるようになる。
(function () {
  'use strict';
  const ST = window.STORY;
  const WD = ST.WORLD;
  const W = WD.W;
  const H = WD.H;
  const LINE = Chara.LINE;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let G = null;
  const S = () => G.S;
  const placeById = (id) => WD.places.find((p) => p.id === id);
  const townDef = (id) => ST.TOWNS.find((t) => t.id === id);

  // ================= 地図づくり =================
  // 道を引き、道のまわり2マスだけ歩ける。それ以外は山・森の奥・海。
  let MAP = null;
  function build() {
    const r = Chara.rng(Chara.hash('world6'));
    const g = [];
    for (let y = 0; y < H; y++) {
      g.push([]);
      for (let x = 0; x < W; x++) g[y].push({ t: 'block', walk: false, place: null, gate: 0, n: r() });
    }
    const roadTiles = [];
    const segOf = new Map(); // 道のマス → どの道か
    WD.roads.forEach(([a, b], k) => {
      const A = placeById(a);
      const B = placeById(b);
      let x = A.x;
      let y = A.y;
      const put = () => { roadTiles.push({ x, y, k }); segOf.set(y * W + x, k); };
      put();
      while (x !== B.x) { x += Math.sign(B.x - x); put(); }
      while (y !== B.y) { y += Math.sign(B.y - y); put(); }
    });
    // 歩ける範囲
    roadTiles.forEach(({ x, y }) => {
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const c = g[y + dy] && g[y + dy][x + dx];
          if (!c || c.walk) continue;
          c.walk = true;
          c.t = c.n < 0.28 ? 'forest' : c.n < 0.33 ? 'flower' : 'grass';
        }
    });
    roadTiles.forEach(({ x, y }) => { g[y][x].t = 'road'; });
    // 歩けない所の見た目：海辺は水、内陸は山と深い森
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const c = g[y][x];
        if (c.walk) continue;
        const coast = x > 40 && y > 26;
        c.t = coast || (x < 2 || y < 1 || x > W - 2 || y > H - 2) ? 'water' : c.n < 0.55 ? 'mountain' : 'deep';
      }
    // 町と洞窟
    WD.places.forEach((p) => { g[p.y][p.x].place = p; g[p.y][p.x].t = 'road'; });
    // 瘴気：門のある場所へ入る道の真ん中を ふさぐ
    WD.roads.forEach(([a, b], k) => {
      const B = placeById(b);
      if (!B.gate) return;
      const seg = roadTiles.filter((t) => t.k === k);
      const mid = seg[Math.floor(seg.length / 2)];
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const c = g[mid.y + dy] && g[mid.y + dy][mid.x + dx];
          if (c && c.walk && !c.place) c.gate = Math.max(c.gate, B.gate);
        }
    });
    MAP = g;
  }

  const solid = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    const c = MAP[y][x];
    if (!c.walk) return true;
    if (c.gate && S().unlocked < c.gate) return true;
    return false;
  };

  // ================= 状態 =================
  let canvas = null;
  let ctx = null;
  let staticLayer = null;
  let staticKey = '';
  let T = 30;
  let raf = 0;
  let last = 0;
  let P = null;
  let busy = false;
  DBG.probe(() => (busy ? 'フィールドbusy' : ''));
  let steps = 0; // 最後の戦闘からの歩数
  let carDist = 0;
  let warned = false;

  function findPath(sx, sy, tx, ty) {
    const key = (x, y) => y * W + x;
    const prev = new Map([[key(sx, sy), null]]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === tx && y === ty) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = key(nx, ny);
        if (prev.has(k) || solid(nx, ny)) continue;
        prev.set(k, [x, y]);
        q.push([nx, ny]);
      }
    }
    if (!prev.has(key(tx, ty))) return null;
    const path = [];
    let cur = [tx, ty];
    while (cur && !(cur[0] === sx && cur[1] === sy)) {
      path.unshift({ x: cur[0], y: cur[1] });
      cur = prev.get(key(cur[0], cur[1]));
    }
    return path;
  }

  // いちばん近い（行ける）洞窟のステージ → その場で出る病魔の分野
  function areaStage(x, y) {
    let best = null;
    let bd = 1e9;
    WD.places.forEach((p) => {
      if (p.type !== 'cave' || p.stage > S().unlocked) return;
      const d = Math.abs(p.x - x) + Math.abs(p.y - y);
      if (d < bd) { bd = d; best = p; }
    });
    return best ? best.stage : 0;
  }
  function nearestPlaceName(x, y) {
    let best = null;
    let bd = 1e9;
    WD.places.forEach((p) => {
      const d = Math.abs(p.x - x) + Math.abs(p.y - y);
      if (d < bd) { bd = d; best = p; }
    });
    if (!best) return 'フィールド';
    const nm = best.type === 'town' ? townDef(best.id).name : G.STAGES[best.stage].place;
    return bd <= 2 ? nm : `${nm}の あたり`;
  }

  // ================= 移動・出来事 =================
  const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function updatePlayer(dt) {
    if (!P.path.length) {
      const d = Pad.held;
      if (d) {
        const [dx, dy] = STEP[d];
        P.dir = d;
        if (!solid(P.x + dx, P.y + dy)) P.path = [{ x: P.x + dx, y: P.y + dy }];
        else if (MAP[P.y + dy] && MAP[P.y + dy][P.x + dx] && MAP[P.y + dy][P.x + dx].gate && !warned) { warned = true; G.toast('紫の 瘴気で 通れない…'); }
      } else warned = false;
      // 押し続けている 間は 止まらずに 次の マスへ
      if (!P.path.length) { P.moving = false; return; }
    }
    P.moving = true;
    const t = P.path[0];
    if (solid(t.x, t.y)) { P.path = []; return; }
    const dx = t.x - P.px;
    const dy = t.y - P.py;
    P.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : dy < 0 ? 'up' : P.dir;
    const sp = (S().car.on ? 11 : 5) * dt;
    const d = Math.hypot(dx, dy);
    P.anim += dt * 8;
    if (d <= sp) {
      P.px = P.x = t.x;
      P.py = P.y = t.y;
      P.path.shift();
      stepped();
    } else {
      P.px += (dx / d) * sp;
      P.py += (dy / d) * sp;
    }
  }

  function stepped() {
    const s = S();
    s.world = { x: P.x, y: P.y };
    // 歩くと 6分、車なら 2分
    G.passTime(s.car.on ? 2 : 6);
    if (G.hourNow() >= 24) {
      P.path = [];
      s.car.on = false;
      G.save();
      busy = true;
      return Town.talk([['hero', 'ふらふら… もう 歩けない…。'], ['sys', '町の 外で 倒れるように 眠りこんだ。']], () => { leave(); Town.wake('field', 0.15); });
    }
    const c = MAP[P.y][P.x];
    // 車：4マスで ガソリン1
    if (s.car.on) {
      carDist++;
      if (carDist >= 4) {
        carDist = 0;
        s.car.fuel = Math.max(0, s.car.fuel - 1);
        updateHud();
        if (s.car.fuel <= 0) {
          s.car.on = false;
          P.path = [];
          G.save();
          return Town.talk([['hero', 'あっ… ガス欠だ。'], ['sys', '（車を 降りた。ガソリンは ユビサキ町などの スタンドで 入れられる）']], updateHud);
        }
      }
    }
    if (c.place && !P.path.length) return arrive(c.place);
    if (c.place) return;
    // 病魔に出くわす
    steps++;
    if (s.car.on || steps < 5) return;
    // 夜は 病魔が 多い
    const rate = (c.t === 'road' ? 0.025 : c.t === 'forest' ? 0.1 : 0.065) * (G.isNight() ? 1.6 : 1);
    if (Math.random() < rate) {
      steps = 0;
      P.path = [];
      G.save();
      encounter();
    }
  }

  function encounter() {
    busy = true;
    const st = areaStage(P.x, P.y);
    const flash = document.createElement('div');
    flash.className = 'encounter-fx';
    document.body.appendChild(flash);
    Sound.sfx('hurt');
    setTimeout(() => {
      flash.remove();
      leave();
      G.fieldBattle(st, () => enter());
    }, 550);
  }

  function arrive(p) {
    const s = S();
    P.path = [];
    if (p.type === 'town') {
      const t = townDef(p.id);
      return Town.talk([['sys', `<b>${esc(t.name)}</b>（${esc(t.kind)}）`], { choices: [['町に入る', () => { leave(); s.town = p.id; G.save(); Town.enter({ at: 'gate', fresh: true }); }], ['やめる', () => {}]] }]);
    }
    const stg = G.STAGES[p.stage];
    if (p.stage > s.unlocked) return Town.talk([['sys', `洞窟の 入り口は 黒い 瘴気で ふさがれている…。<br>（「${esc(G.STAGES[p.stage - 1].place)}」を クリアすると 入れる）`]]);
    const running = s.run && s.run.stage === p.stage;
    const other = s.run && s.run.stage !== p.stage;
    Town.talk([
      ['sys', `<b>六層の入り口：${esc(stg.place)}</b><br>分野「${esc(stg.topic)}」の 病魔が すむ。${s.cleared.includes(p.stage) ? '（クリアずみ）' : ''}`],
      { choices: [
        [running ? '▶ 冒険の つづきへ' : '中へ 入る', () => {
          if (other) return Town.talk([['sys', `「${esc(G.STAGES[s.run.stage].place)}」の 冒険が 途中です。そちらは あきらめて 入りますか？`], { choices: [['あきらめて 入る', () => { leave(); G.startRun(p.stage); }], ['やめる', () => {}]] }]);
          leave();
          if (running) G.screenMap();
          else G.startRun(p.stage);
        }],
        ['やめる', () => {}],
      ] },
    ]);
  }

  // ================= 描画 =================
  // 下絵は 1マス 16ドットで 描き、ドットのまま 拡大する
  const PIX = 16;
  let LABELS = [];
  function drawStatic() {
    const s = S();
    staticKey = `${s.unlocked}|${s.cleared.join(',')}`;
    if (staticLayer) { staticLayer.width = 0; staticLayer.height = 0; }
    staticLayer = document.createElement('canvas');
    const realT = T;
    T = PIX;
    LABELS = [];
    staticLayer.width = W * T;
    staticLayer.height = H * T;
    const c = staticLayer.getContext('2d');
    const pal = Chara.paletteCtx(c);
    try { drawStaticAt(c, s); } finally { T = realT; }
    Chara.pixelize(staticLayer, pal);
  }
  function drawStaticAt(c, s) {
    const lw = 1;
    const COL = { grass: '#cfe8b8', flower: '#cfe8b8', forest: '#b8dca4', road: '#ecdcbc', mountain: '#c8bca8', deep: '#8fc48f', water: '#a9d8f2', block: '#999' };
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const cell = MAP[y][x];
        c.fillStyle = COL[cell.t];
        c.fillRect(x * T, y * T, T + 0.5, T + 0.5);
      }
    const shp = (fill, fn) => { c.beginPath(); fn(); c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = LINE; c.stroke(); };
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const cell = MAP[y][x];
        const X = x * T;
        const Y = y * T;
        if (cell.t === 'mountain' && (x + y) % 2 === 0) {
          shp(cell.n < 0.3 ? '#b8a890' : '#d4c8b4', () => { c.moveTo(X - T * 0.3, Y + T); c.lineTo(X + T * 0.5, Y - T * 0.2); c.lineTo(X + T * 1.3, Y + T); c.closePath(); });
          c.fillStyle = '#fff';
          c.beginPath(); c.moveTo(X + T * 0.5, Y - T * 0.2); c.lineTo(X + T * 0.3, Y + T * 0.15); c.lineTo(X + T * 0.7, Y + T * 0.15); c.closePath(); c.fill();
        } else if (cell.t === 'deep' || cell.t === 'forest') {
          shp(cell.t === 'deep' ? '#7fbf86' : '#9ed39a', () => c.arc(X + T / 2, Y + T * 0.45, T * 0.42, 0, Math.PI * 2));
        } else if (cell.t === 'water' && (x * 3 + y) % 4 === 0) {
          c.strokeStyle = 'rgba(255,255,255,0.7)';
          c.lineWidth = lw * 0.8;
          c.beginPath(); c.moveTo(X + T * 0.2, Y + T * 0.5); c.quadraticCurveTo(X + T * 0.35, Y + T * 0.3, X + T * 0.5, Y + T * 0.5); c.stroke();
        } else if (cell.t === 'flower') {
          ['#ffb3c7', '#fff1a8', '#c8b8ff'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(X + T * (0.25 + i * 0.25), Y + T * (0.4 + (i % 2) * 0.25), T * 0.08, 0, Math.PI * 2); c.fill(); });
        }
        if (cell.gate && s.unlocked < cell.gate) {
          c.fillStyle = 'rgba(120,60,160,0.55)';
          c.fillRect(X, Y, T + 0.5, T + 0.5);
          c.strokeStyle = 'rgba(230,200,255,0.6)';
          c.lineWidth = lw;
          c.beginPath(); c.arc(X + T / 2, Y + T / 2, T * 0.25, 0, Math.PI * 1.5); c.stroke();
        }
      }
    // 町と洞窟
    const label = (text, x, y, bg) => LABELS.push({ text, x: x / T, y: y / T, bg, big: true });
    WD.places.forEach((p) => {
      const X = p.x * T;
      const Y = p.y * T;
      if (p.type === 'town') {
        [[-0.6, 0.1, '#e8a85a'], [0.5, -0.1, '#8a98d8'], [0, 0.45, '#c96a6a']].forEach(([dx, dy, roof]) => {
          const hx = X + T * (0.5 + dx);
          const hy = Y + T * (0.5 + dy);
          shp('#fffaf0', () => c.rect(hx - T * 0.35, hy - T * 0.1, T * 0.7, T * 0.5));
          shp(roof, () => { c.moveTo(hx - T * 0.48, hy - T * 0.05); c.lineTo(hx, hy - T * 0.5); c.lineTo(hx + T * 0.48, hy - T * 0.05); c.closePath(); });
        });
        label(townDef(p.id).name, X + T / 2, Y - T * 0.75, '#fff6d8');
      } else {
        const sealed = p.stage > s.unlocked;
        const cleared = s.cleared.includes(p.stage);
        shp('#a89880', () => { c.moveTo(X - T * 0.4, Y + T); c.quadraticCurveTo(X + T * 0.5, Y - T * 0.9, X + T * 1.4, Y + T); c.closePath(); });
        shp(sealed ? '#3a2a4a' : '#2a2238', () => { c.moveTo(X + T * 0.1, Y + T); c.quadraticCurveTo(X + T * 0.5, Y - T * 0.1, X + T * 0.9, Y + T); c.closePath(); });
        if (sealed) {
          c.fillStyle = 'rgba(140,80,190,0.6)';
          c.beginPath(); c.arc(X + T / 2, Y + T * 0.6, T * 0.45, 0, Math.PI * 2); c.fill();
        }
        label(`${p.stage + 1}${cleared ? '👑' : sealed ? '🔒' : ''}`, X + T / 2, Y - T * 0.55, cleared ? '#ffe8a8' : sealed ? '#d8d0e8' : '#ffd0dc');
      }
    });
  }

  // 看板の 文字は ドットに すると 読めないので、画面の 大きさで 上から 描く
  function drawLabels() {
    LABELS.forEach((L) => {
      let text = L.text;
      let x = L.x * T;
      let y = L.y * T;
      let bg = L.bg;
      ctx.save();
      if (L.shabby) {
        // ボロい看板：かたむき、色あせ、字が1つ抜けている
        ctx.translate(x, y);
        ctx.rotate(-0.07);
        x = 0;
        y = 0;
        bg = '#e4d8c0';
        if (text.length >= 3) text = text.slice(0, 1) + '　' + text.slice(2);
      }
      ctx.font = `${Math.round(T * (L.big ? 0.42 : 0.32))}px "DotGothic16", sans-serif`;
      const w = ctx.measureText(text).width + T * 0.3;
      const h = T * (L.big ? 0.58 : 0.46);
      ctx.fillStyle = bg || '#fffaf2';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h));
      ctx.lineWidth = 2;
      ctx.strokeStyle = LINE;
      ctx.strokeRect(Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h));
      ctx.fillStyle = LINE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 1);
      if (L.shabby) {
        ctx.strokeStyle = 'rgba(60,40,40,0.5)';
        ctx.beginPath(); ctx.moveTo(x - w * 0.3, y - h * 0.4); ctx.lineTo(x - w * 0.15, y + h * 0.4); ctx.stroke();
      }
      ctx.restore();
    });
  }

  function camera() {
    const r = canvas.getBoundingClientRect();
    let cx = (P.px + 0.5) * T - r.width / 2;
    let cy = (P.py + 0.5) * T - r.height / 2;
    cx = Math.max(0, Math.min(W * T - r.width, cx));
    cy = Math.max(0, Math.min(H * T - r.height, cy));
    return { cx, cy, vw: r.width, vh: r.height };
  }

  function drawFrame(now) {
    if (!canvas || !document.body.contains(canvas)) { raf = 0; return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!busy && !DBG.dialogOpen()) updatePlayer(dt); // 会話の 箱が 開いて いる 間は 歩かない（歩いて 遭遇すると 会話が 戦闘の 上に 残る）
    const dpr = canvas.width / canvas.getBoundingClientRect().width;
    const cam = camera();
    const { vw, vh } = cam;
    const cx = Math.round(cam.cx * dpr) / dpr;
    const cy = Math.round(cam.cy * dpr) / dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#a9d8f2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = staticLayer.width / (W * T);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(staticLayer, cx * k, cy * k, vw * k, vh * k, 0, 0, vw, vh);
    ctx.translate(-cx, -cy);
    drawLabels();
    const x = (P.px + 0.5) * T;
    const y = (P.py + 0.95) * T;
    if (S().car.on) drawCar(x, y, P.dir);
    else Chara.drawPerson(ctx, ST.LOOKS.hero, x, y, T * 1.25, P.dir, P.moving ? Math.floor(P.anim) % 4 : 0);
    // 夜の 暗さ
    const hr = G.hourNow() % 24;
    const col = hr >= 19 || hr < 5 ? 'rgba(30,30,90,0.45)' : hr >= 17 ? 'rgba(255,140,80,0.18)' : hr < 8 ? 'rgba(255,200,150,0.15)' : null;
    if (col) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = col; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    const ck = document.getElementById('clock');
    if (ck) ck.textContent = G.clockText();
  }

  // 1フレームで 例外が 出ても 止めない（止めると 画面が 固まって 動けなくなる）。原因は 不具合の 記録に 残る
  function render(now) {
    if (!canvas || !document.body.contains(canvas)) { raf = 0; return; }
    try { drawFrame(now); } catch (e) { DBG.frameError('フィールド', e); }
    raf = requestAnimationFrame(render);
  }

  // 母さんの 軽トラ（ドット絵。右向きを 作り、左は 反転）
  const carCache = {};
  function carSprite(left) {
    const key = left ? 'l' : 'r';
    if (carCache[key]) return carCache[key];
    const W = 28;
    const Hh = 18;
    const g = [];
    for (let j = 0; j < Hh; j++) g.push(new Array(W).fill(null));
    const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (g[j] && i >= 0 && i < W) g[j][i] = c; };
    rect(2, 8, 24, 5, '#f4f1ea'); // 荷台と 車体
    rect(2, 12, 24, 1, '#d8d2c4');
    rect(15, 2, 10, 7, '#f4f1ea'); // 運転席
    rect(17, 3, 6, 4, '#cfe8ff'); // 窓
    rect(17, 3, 2, 1, '#ffffff');
    rect(25, 9, 1, 2, '#ffd36a'); // ライト
    [[6, 13], [19, 13]].forEach(([x, y]) => { rect(x, y, 4, 3, '#3a3a4a'); rect(x + 1, y + 1, 2, 1, '#8a8a9a'); });
    let out = Chara.outline(g, W, Hh, false);
    if (left) out = out.map((r) => r.slice().reverse());
    carCache[key] = Chara.paint(out);
    return carCache[key];
  }
  function drawCar(x, y, dir) {
    Chara.drawPixels(ctx, carSprite(dir === 'left'), x, y + T * 0.05, T / 16);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    const s = S();
    const key = `${s.unlocked}|${s.cleared.join(',')}`;
    const want = Math.max(24, Math.min(36, r.width / 13));
    const newT = (Math.max(1, Math.round((want * dpr) / PIX)) * PIX) / dpr;
    if (Math.abs(newT - T) > 0.5 || !staticLayer || key !== staticKey) {
      T = newT;
      drawStatic();
    }
  }

  // ================= 入力 =================
  // ================= 画面 =================
  function leave() {
    cancelAnimationFrame(raf);
    raf = 0;
    busy = false;
  }

  function updateHud() {
    const s = S();
    const el = document.getElementById('car-btn');
    if (el) {
      el.disabled = !s.car.owned;
      el.innerHTML = s.car.owned ? `${s.car.on ? '🚶 降りる' : '🚗 乗る'}<small>⛽ ${s.car.fuel}/${s.car.max}</small>` : '🚗 なし<small>中古屋で買える</small>';
    }
    const ar = document.getElementById('world-area');
    if (ar && P) ar.textContent = nearestPlaceName(P.x, P.y);
  }

  // opts.from: 出てきた町の id
  function enter(opts = {}) {
    G = window.G;
    if (!MAP) build();
    const s = S();
    if (opts.from) {
      const p = placeById(opts.from);
      s.world = { x: p.x, y: p.y + 1 };
      if (solid(s.world.x, s.world.y)) s.world = { x: p.x, y: p.y };
    }
    s.where = 'world';
    if (!s.world) { const v = placeById('village'); s.world = { x: v.x, y: v.y + 1 }; }
    P = { x: s.world.x, y: s.world.y, px: s.world.x, py: s.world.y, dir: 'down', path: [], anim: 0, moving: false };
    steps = 0;
    busy = false;
    G.setStageTheme(null);
    Sound.bgm('field');
    G.view(
      `${G.statusBar()}
      <div class="town-head">
        <div><b>町の外</b><small id="world-area"></small></div>
        <div class="town-home">${s.day}日目 <span id="clock">${G.clockText()}</span></div>
      </div>
      <nav class="menu top-menu">
        <button class="btn" id="car-btn" data-act="car"></button>
        <button class="btn" data-act="review">📕</button>
        <button class="btn" data-act="bag">🎒</button>
        <button class="btn" data-act="opt">⚙️</button>
      </nav>
      <div class="town-wrap"><canvas id="world-canvas"></canvas>
        ${G.tipOnce('world') ? '<div class="town-tip fade">十字キーで 歩く ／ 草むらや 森は 病魔が 多い</div>' : ''}
      </div>`,
      {
        car: () => {
          if (!s.car.owned) return;
          if (!s.car.on && s.car.fuel <= 0) return Town.talk([['hero', 'ガソリンが 空っぽだ…。'], ['sys', '（ガソリンスタンドは ユビサキ町・ヒジノ街・王都に ある）']]);
          s.car.on = !s.car.on;
          if (s.car.on && s.car.fuel <= 5) Town.talk([['sys', `⛽ ガソリンが 少ない…（あと ${s.car.fuel}）。4マスで 1 減る。`]]);
          Sound.sfx('move');
          G.save();
          updateHud();
        },
        review: () => { leave(); G.screenReview(() => enter()); },
        bag: () => { leave(); G.screenBag(() => enter()); },
        opt: G.screenOptions,
      }
    );
    canvas = document.getElementById('world-canvas');
    ctx = canvas.getContext('2d');
    // A ボタン：足元の 町・洞窟に 入る
    Pad.mount(canvas.parentElement, () => { if (busy || P.path.length) return; const c = MAP[P.y][P.x]; if (c.place) arrive(c.place); });
    resize();
    updateHud();
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(render);
    if (G.hourNow() >= 24) {
      busy = true;
      return Town.talk([['hero', 'ふらふら… もう 歩けない…。'], ['sys', '町の 外で 倒れるように 眠りこんだ。']], () => { leave(); Town.wake('field', 0.15); });
    }
    if (!s.flags.worldTip) {
      s.flags.worldTip = true;
      G.save();
      Town.talk([['sys', '町の 外に 出た。<br>草むらや 森を 歩くと 病魔に 出くわす。<br>番号の ついた 洞窟が 六層の 入り口だ。']]);
    }
  }
  window.addEventListener('resize', () => { if (canvas && document.body.contains(canvas)) resize(); });

  window.World = {
    enter,
    // 動作確認用
    __debug: { get MAP() { if (!MAP) build(); return MAP; }, solid: (x, y) => { G = window.G; if (!MAP) build(); return solid(x, y); }, findPath: (a, b, c, d) => { G = window.G; if (!MAP) build(); return findPath(a, b, c, d); }, placeById, get P() { return P; }, encounter: () => encounter() },
  };
})();
