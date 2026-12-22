// town.js — 町を歩く・住民と話す・建物（店／不動産／整体院／相談所…）
// game.js が window.G に出している関数を使う。
(function () {
  'use strict';
  const ST = window.STORY;
  // 地図の 大きさ。部屋と 前の 絵の 町は 24×18、素材で 描く 町は 地図ごと（maps.js）
  let W = 24;
  let H = 18;
  const LINE = Chara.LINE;

  let G = null; // 起動時に入る
  const S = () => G.S;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const townDef = (id) => ST.TOWNS.find((t) => t.id === id) || ST.TOWNS[0];
  const priceOf = (base, town = townDef(S().town)) => Math.round(base * town.price);

  // ================= 町の地図を作る =================
  const BUILDING = {
    dojo: { label: '道場', roof: '#c96a6a', wall: '#fff4e4' },
    shop: { label: 'よろず屋', roof: '#e8a85a', wall: '#fff8e8' },
    realestate: { label: '不動産屋', roof: '#b48ad0', wall: '#fff4fa' },
    mom: { label: 'わが家', roof: '#e0a0a0', wall: '#fffaf0' },
    bar: { label: 'バー', roof: '#6a5a8a', wall: '#f0ecf8' },
    books: { label: '本屋', roof: '#8a98d8', wall: '#f4f2ff' },
    used: { label: '中古屋', roof: '#a8a070', wall: '#f8f4e4' },
    gas: { label: 'ガソリンスタンド', roof: '#e86a6a', wall: '#ffffff' },
    inn: { label: '宿屋', roof: '#d89070', wall: '#fff2e6' },
    rental: { label: '貸しスペース', roof: '#8cc4a0', wall: '#f2fff6' },
    house: { label: '空き家', roof: '#c8a070', wall: '#fffaf0' },
    onsen: { label: '温泉', roof: '#e890a8', wall: '#fff0f4' },
    yamiichi: { label: '闇市', roof: '#7a7a9a', wall: '#ecebf4' },
    agency: { label: '結婚相談所', roof: '#f4a0c4', wall: '#fff0f8' },
    hospital: { label: '病院', roof: '#9fd0e8', wall: '#ffffff' },
    minka: { label: '', roof: '#a8b8c8', wall: '#f6f6fa' },
    hut: { label: '山奥の小屋', roof: '#8a7a5a', wall: '#efe6d0' },
    super: { label: 'スーパー', roof: '#8cc48c', wall: '#fffaf0' },
    apart: { label: 'ユビサキ荘', roof: '#8a98b8', wall: '#fff8e8' },
    mutsu: { label: '無痛院出張所', roof: '#e8e8f0', wall: '#ffffff' },
    koban: { label: '交番', roof: '#5a6a9a', wall: '#ffffff' },
    flower: { label: '花屋', roof: '#8cc4a0', wall: '#fffaf0' },
    genhome: { label: '', roof: '#a8b8c8', wall: '#f6f6fa' },
  };
  // 入れない 建物（戸の 前で A を 押すと 話だけ）
  const TALK_ONLY = ['minka', 'koban', 'mutsu', 'apart'];

  // 夜の暗さ（時刻ごとの 色をかぶせる）
  function tint(c, w, h) {
    const hr = G.hourNow() % 24;
    let col = null;
    if (hr >= 19 || hr < 5) col = 'rgba(30,30,90,0.42)';
    else if (hr >= 17) col = 'rgba(255,140,80,0.18)';
    else if (hr < 8) col = 'rgba(255,200,150,0.15)';
    if (!col) return;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = col;
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  // ---- 街灯（田舎でない 町の 夜）。道の ふちに 5マスおき。18時〜6時に 灯る ----
  function lampsOf(m) {
    if (m.lamps) return m.lamps;
    const gr = m.grid;
    const road = (x, y) => !!(gr[y] && gr[y][x] && gr[y][x].g === 'road');
    const out = [];
    for (let y = 1; y < gr.length - 1; y++) for (let x = 1; x < gr[0].length - 1; x++) {
      const c = gr[y][x];
      if (!road(x, y) || c.spot || c.bld) continue;
      if ((!road(x, y - 1) && x % 5 === 2) || (!road(x - 1, y) && road(x, y - 1) && y % 5 === 2)) out.push({ x, y });
    }
    return (m.lamps = out);
  }
  const lampsHere = () => (!M.room && M.town && M.town.theme !== 'rural' ? lampsOf(M) : []);
  const lampOn = () => { const h = G.hourNow() % 24; return h >= 18 || h < 6; };
  function drawLamp(c, l, lit) {
    const k = T / 16;
    const x = l.x * T;
    const y = l.y * T;
    c.fillStyle = '#2a2a38';
    c.fillRect(x + 7 * k, y + 4 * k, 2 * k, 12 * k);
    c.fillRect(x + 5 * k, y + 14 * k, 6 * k, 2 * k);
    c.fillRect(x + 4 * k, y + 0 * k, 8 * k, 1.5 * k);
    c.fillStyle = lit ? '#fff2b0' : '#8a8a98';
    c.fillRect(x + 5 * k, y + 1.5 * k, 6 * k, 3 * k);
  }
  // 灯りの 光（夜の 色かぶせの 上に 足す）
  function drawGlows(c) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    lampsHere().forEach((l) => {
      const gx = (l.x + 0.5) * T;
      const gy = (l.y + 0.3) * T;
      const r = T * 3.4;
      const g = c.createRadialGradient(gx, gy, 0, gx, gy, r);
      g.addColorStop(0, 'rgba(255,214,120,0.5)');
      g.addColorStop(1, 'rgba(255,214,120,0)');
      c.fillStyle = g;
      c.fillRect(gx - r, gy - r, 2 * r, 2 * r);
    });
    c.restore();
  }

  // 営業時間外なら メッセージを返す
  function closedMsg(type) {
    // 限界集落の 出張カーは 3日おきの 昼間だけ
    if (M.town.id === 'genkai' && type === 'shop') {
      const d = S().day;
      if (d % 3 !== 0) return `出張カーは3日おきに来る。今日は来ない日だ。（つぎは${d + (3 - (d % 3))}日目）`;
      const h = G.hourNow();
      if (h < 9 || h >= 16) return '出張カーは9:00〜16:00だけ停まっている。';
      return '';
    }
    const hrs = (M.town.id === 'village' && ST.HOURS_VILLAGE[type]) || ST.HOURS[type];
    if (!hrs) return '';
    const h = G.hourNow();
    if (h >= hrs[0] && h < hrs[1]) return '';
    const f = (x) => `${x % 24}:00`;
    return `「準備中」の札がかかっている。（${f(hrs[0])}〜${f(hrs[1])}）${M.town.id === 'village' && type === 'shop' ? '<br>…田舎の店は閉まるのが早い。' : ''}`;
  }
  const THEME = {
    rural: { g1: '#cfe8b8', g2: '#c4e0ac', road: '#ecdcbc', border: 'tree' },
    town: { g1: '#d8ecc8', g2: '#cfe6bc', road: '#e4dacb', border: 'tree' },
    shitamachi: { g1: '#ecdcc0', g2: '#e4d2b2', road: '#d8c2a0', border: 'fence' },
    city: { g1: '#e2e2ee', g2: '#d8d8e8', road: '#cacadc', border: 'hedge' },
  };
  const TOP = [{ x: 2, w: 4 }, { x: 7, w: 4 }, { x: 14, w: 4 }, { x: 19, w: 4 }];
  const BOTTOM = [{ x: 2, w: 4 }, { x: 6, w: 4 }, { x: 14, w: 4 }, { x: 18, w: 4 }];

  function buildingsFor(town) {
    const list = town.buildings.slice();
    while (list.length < 8) list.push('minka');
    return list.slice(0, 8);
  }

  function makeTown(town) {
    if (window.Art && Art.ready && window.MAPS && MAPS[town.id]) return makeArtTown(town);
    W = 24;
    H = 18;
    const th = THEME[town.theme];
    const grid = [];
    const r = Chara.rng(Chara.hash(town.id));
    for (let y = 0; y < H; y++) {
      grid.push([]);
      for (let x = 0; x < W; x++) grid[y].push({ g: r() < 0.5 ? 'g1' : 'g2', solid: false, deco: null, spot: null, bld: null });
    }
    const set = (x, y, p) => { if (grid[y] && grid[y][x]) Object.assign(grid[y][x], p); };
    // 外周
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) set(x, y, { solid: true, deco: th.border });
    if (town.theme === 'shitamachi') for (let x = 0; x < W; x++) { set(x, 0, { g: 'water', deco: null, solid: true }); set(x, 1, { g: 'water', solid: true }); }
    // 道
    for (let x = 1; x < W - 1; x++) { set(x, 8, { g: 'road' }); set(x, 9, { g: 'road' }); }
    for (let y = 8; y < H; y++) { set(11, y, { g: 'road', solid: false, deco: null }); set(12, y, { g: 'road', solid: false, deco: null }); }
    for (let x = 2; x < 22; x++) set(x, 14, { g: 'road' });
    // 門・乗り場
    set(11, H - 1, { spot: 'gate' });
    set(12, H - 1, { spot: 'gate' });
    set(13, 10, { spot: 'bench', solid: false });
    // 建物
    const blds = [];
    buildingsFor(town).forEach((type, k) => {
      const top = k < 4;
      const slot = top ? TOP[k] : BOTTOM[k - 4];
      const y = top ? 3 : 10;
      const b = { type, x: slot.x, y, w: slot.w, h: 4, door: { x: slot.x + Math.floor(slot.w / 2), y: y + 3 } };
      blds.push(b);
      for (let yy = y; yy < y + 4; yy++) for (let xx = slot.x; xx < slot.x + slot.w; xx++) set(xx, yy, { solid: true, bld: b, deco: null });
      set(b.door.x, b.door.y, { solid: type === 'minka', spot: type === 'minka' ? null : 'door' });
      if (top) set(b.door.x, 7, { g: 'road', deco: null });
    });
    // 飾り
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const c = grid[y][x];
        if (c.solid || c.g === 'road' || c.spot || c.bld) continue;
        if (y === 2 || y === 7 || (y >= 10 && y <= 13)) {
          if (r() < 0.12) c.deco = 'flower';
          continue;
        }
        if (r() < 0.07) { c.deco = town.theme === 'city' ? 'lamp' : 'tree'; c.solid = true; }
        else if (r() < 0.12) c.deco = 'flower';
      }
    // 下の空き地：畑・池・噴水など
    if (town.theme === 'rural') {
      for (let x = 2; x < 8; x++) for (let y = 15; y < 17; y++) set(x, y, { deco: 'crop', solid: true });
      for (let x = 19; x < 22; x++) for (let y = 15; y < 17; y++) set(x, y, { g: 'water', deco: null, solid: true });
    } else if (town.theme === 'city') {
      for (let x = 4; x < 7; x++) for (let y = 15; y < 17; y++) set(x, y, { g: 'water', deco: null, solid: true });
    } else if (town.theme === 'shitamachi') {
      for (let x = 2; x < 8; x++) set(x, 16, { deco: 'crate', solid: true });
    }
    // テントを張る空き地
    for (let x = 14; x < 18; x++) for (let y = 15; y < 17; y++) set(x, y, { deco: null, solid: false });
    set(15, 16, { spot: 'tent' });
    set(13, 10, { deco: 'bench', solid: false });
    return { town, grid, blds, W, H, spots: { gate: [[11, H - 1], [12, H - 1]], bench: [13, 10], tent: [15, 16], start: [12, H - 2] } };
  }

  // 買った 素材で 描く 町（maps.js の 地図）。建物の 通れない マスは 絵から 自動で 決まる（atlas.js）
  function makeArtTown(town) {
    const D = MAPS[town.id];
    W = D.W;
    H = D.H;
    const grid = [];
    for (let y = 0; y < H; y++) {
      grid.push([]);
      for (let x = 0; x < W; x++) grid[y].push({ g: 'grass', solid: x === 0 || y === 0 || x === W - 1 || y === H - 1, deco: null, spot: null, bld: null });
    }
    const set = (x, y, p) => { if (grid[y] && grid[y][x]) Object.assign(grid[y][x], p); };
    D.roads.forEach(([x0, y0, w, h]) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, { g: 'road', solid: false }); });
    const blds = [];
    D.b.forEach((d) => {
      const m = Art.b[d.img];
      if (!m) return;
      const b = { type: d.type, img: d.img, x: d.x, y: d.y, w: m.w, h: m.h, door: { x: d.x + m.door[0], y: d.y + m.door[1] }, post: m.post ? { x: d.x + m.post[0], y: d.y + m.post[1] } : null };
      blds.push(b);
      m.solid.forEach((row, ty) => { for (let tx = 0; tx < row.length; tx++) if (row[tx] === '1') set(d.x + tx, d.y + ty, { solid: true, bld: b }); });
      const shut = TALK_ONLY.includes(d.type);
      set(b.door.x, b.door.y, { solid: shut, spot: shut ? null : 'door', bld: b });
      // 入口から 下の 通りまで 小道を 引く
      for (let y = b.door.y + 1; y < H - 1 && grid[y][b.door.x].g !== 'road'; y++) {
        if (grid[y][b.door.x].solid) break;
        set(b.door.x, y, { g: 'road' });
      }
    });
    // 木・しげみ：幹（下の まん中）だけ 通れない。道や 建物に かかる 所には 置かない
    const deco = [];
    const free = (x, y, w, h) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const c = grid[yy] && grid[yy][xx]; if (!c || c.g === 'road' || c.bld) return false; } return true; };
    (D.trees || []).forEach(([x, y]) => { if (!free(x, y, 3, 3)) return; deco.push({ k: 'tree', x, y }); set(x + 1, y + 2, { solid: true }); });
    (D.smallTrees || []).forEach(([x, y]) => { if (!free(x, y, 2, 2)) return; deco.push({ k: 'tree2', x, y }); set(x, y + 1, { solid: true }); set(x + 1, y + 1, { solid: true }); });
    (D.bushes || []).forEach(([x, y]) => { if (!free(x, y, 1, 1)) return; deco.push({ k: 'bush', x, y }); set(x, y, { solid: true }); });
    (D.props || []).forEach((p) => { deco.push({ k: 'prop', img: p.img, x: p.x, y: p.y }); set(p.x, p.y, { solid: true }); });
    // 町の 地面（ground: 'town'）：草は green の 場所と 木の 根元だけ。ほかは 歩道（道は アスファルト）
    if (D.ground === 'town') {
      const g = (x, y) => { if (grid[y] && grid[y][x] && grid[y][x].g !== 'road' && !grid[y][x].bld) grid[y][x].green = true; };
      (D.green || []).forEach(([x0, y0, w, h]) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g(x, y); });
      deco.filter((d) => d.k === 'tree' || d.k === 'tree2').forEach((d) => {
        const [w, h] = d.k === 'tree' ? [3, 3] : [2, 2];
        for (let y = d.y; y < d.y + h + 1; y++) for (let x = d.x - 1; x < d.x + w + 1; x++) g(x, y);
      });
    }
    const sp = D.spots;
    sp.gate.forEach(([x, y]) => set(x, y, { spot: 'gate', solid: false, g: 'road' }));
    set(sp.bench[0], sp.bench[1], { spot: 'bench', solid: false });
    set(sp.tent[0], sp.tent[1], { spot: 'tent', solid: false });
    return { town, grid, blds, W, H, atlas: true, deco, spots: sp, ground: D.ground };
  }

  // ================= 状態 =================
  let M = null; // 今の町の地図
  // 地図を 切り替える（大きさも いっしょに）
  function useMap(m) {
    M = m;
    W = m.W || 24;
    H = m.H || 18;
  }
  let P = null; // プレイヤー
  let NPCS = [];
  let canvas = null;
  let ctx = null;
  let staticLayer = null;
  let T = 40; // 1マスの表示サイズ（CSS px）
  let raf = 0;
  let last = 0;
  let busy = false; // 会話中・メニュー中は歩かない
  let busySince = 0; // 見張り用（render）
  DBG.probe(() => (busy ? '町busy' : ''));
  let lastSpot = null;

  const solidAt = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    if (M.grid[y][x].solid) return true;
    return NPCS.some((n) => n.x === x && n.y === y);
  };

  // ================= 建物の中 =================
  // 部屋は ふつう 10×8 マス（病院・温泉・スーパーは 広い）。上 2段が 壁、下の まん中が 出口マット。24×18 の 中に 置く
  let RW, RH, OX, OY, EXIT;
  function roomSize(size = [10, 8]) {
    [RW, RH] = size;
    OX = Math.floor((24 - RW) / 2);
    OY = Math.floor((18 - RH) / 2);
    EXIT = { x: OX + Math.floor(RW / 2), y: OY + RH - 1 };
  }
  roomSize();

  // 店番などの 見た目（村では 知り合いが 店に いる）
  const CLERK = {
    shop: { name: 'よろず屋の店員', look: { skin: '#f6d6bc', hair: '#5a3a2a', style: 'short', outfit: '#f5d48f', pants: '#7a5a3a', extra: 'apron' } },
    realestate: { name: '不動産屋', look: { skin: '#f3cfae', hair: '#2a2a3a', style: 'short', outfit: '#5a6a8a', pants: '#2a2a3a', extra: 'glasses' } },
    bar: { name: 'バーのマスター', look: { skin: '#f3cfae', hair: '#2a2a2a', style: 'short', outfit: '#2a2a3a', pants: '#2a2a3a', extra: 'glasses' } },
    books: { name: '本屋の店員', look: { skin: '#fde8d7', hair: '#6a4a3a', style: 'bob', outfit: '#c8d8a8', pants: '#5a6a4a', extra: 'glasses' } },
    used: { name: '中古屋の店主', look: { skin: '#eec39e', hair: '#8a8a8a', style: 'bald', outfit: '#a8a070', pants: '#5a5040', extra: 'beard', beardColor: '#9a9a9a' } },
    gas: { name: 'スタンドの店員', look: { skin: '#fde8d7', hair: '#3a3a3a', style: 'short', outfit: '#e86a6a', pants: '#3a3a5a', extra: 'hat', extraColor: '#e86a6a' } },
    inn: { name: '宿のおかみ', look: { skin: '#f6dcc6', hair: '#4a2a2a', style: 'bun', outfit: '#d89070', pants: '#7a4a3a', extra: 'apron', eye: 'smile' } },
    super: { name: 'レジの店員', look: { skin: '#fde8d7', hair: '#5a3a2a', style: 'bob', outfit: '#8cc48c', pants: '#4a5a4a', extra: 'apron' } },
    onsen: { name: '番台さん', look: { skin: '#f6dcc6', hair: '#e8e6ef', style: 'bun', outfit: '#e890a8', pants: '#7a4a5a', eye: 'smile' } },
    yamiichi: { name: 'あやしい男', look: { skin: '#e6b48f', hair: '#2a2a2a', style: 'spiky', outfit: '#3a3a4a', pants: '#2a2a2a', extra: 'hat', extraColor: '#2a2a2a' } },
  };
  // 村の 店は 知り合いが やっている
  const VILLAGE_HOST = { shop: 'mame', realestate: 'yasuda', bar: 'midori' };

  // 部屋の 中身。it(k, x, y, w, h, opt)：x,y は 部屋の 左上からの マス
  const it = (k, x, y, w = 1, h = 1, o = {}) => ({ k, x, y, w, h, ...o });
  function roomDef(type) {
    const s = S();
    const town = M ? M.town : townDef(s.town);
    const mine = s.home.town === town.id && ST.HOMES[s.home.tier].where === type;
    const host = (who, x, y, o = {}) => ({ who, x, y, ...o });
    if (window.Art && Art.ready) {
      const a = artRoom(type, s, town, mine, host);
      if (a) return a;
    }
    switch (type) {
      case 'mom': if (window.Art && Art.ready) return artMomRoom(s);
        return {
        name: 'わが家', floor: 'tatami', wall: '#f3e6cc',
        // 母さんの ベッド・自分の ふとん・台所・ちゃぶ台・母さんの 古い 施術ベッド・家族の 本棚・写真
        items: [it('window', 2, 0, 2), it('photo', 5, 0), it('window', 7, 0, 1),
          it('bed', 1, 2, 1, 2, { look: s.mom === 'home' ? ST.LOOKS.mom : null, host: s.mom === 'home' ? 'mom' : null }),
          it('oldtbed', 3, 2, 2, 1, { act: 'oldtbed' }), it('kitchen', 6, 2, 2, 1, { act: 'kitchen' }), it('shelf', 8, 2, 1, 2, { act: 'homeShelf' }),
          it('table', 3, 4, 2, 1, { act: 'chabudai' }), it('futon', 7, 5, 2, 1, { act: 'futon' }), it('plant', 1, 6)],
        hosts: [], start: { x: 2, y: 3, dir: 'left' },
      };
      case 'dojo': return {
        name: '道場', floor: 'wood', wall: '#efe2cc',
        items: [it('scroll', 2, 0), it('scroll', 7, 0), it('mat', 2, 4, 6, 2), it('shelf', 8, 2), it('plant', 1, 2)],
        hosts: [host('shisho', 5, 3)],
      };
      case 'shop': return {
        name: town.id === 'village' ? '雑貨屋' : 'よろず屋', floor: 'wood', wall: '#f8ecd4',
        items: [it('window', 4, 0, 2), it('shelf', 1, 2, 3), it('shelf', 6, 2, 3), it('counter', 2, 4, 6), it('plant', 8, 5)],
        hosts: [host(VILLAGE_HOST.shop && town.id === 'village' ? 'mame' : 'clerk', 5, 3)],
      };
      case 'realestate': return {
        name: '不動産屋', floor: 'wood', wall: town.shabby ? '#ddd0b8' : '#f0eaf4',
        items: [it('board', 1, 0, 2), it('window', 6, 0, 2), it('desk', 3, 3, 4), it('plant', 8, 2), it('sofa', 1, 5, 2), it('shelf', 1, 2)],
        hosts: [host(town.id === 'village' ? 'yasuda' : 'clerk', 5, 2)],
      };
      case 'bar': return {
        name: town.id === 'village' ? 'スナックみどり' : 'バー', floor: 'dark', wall: '#5a4a6a',
        items: [it('bottles', 1, 0, 6), it('counter', 1, 3, 6), it('stool', 2, 4), it('stool', 4, 4), it('stool', 6, 4), it('table', 8, 5), it('plant', 8, 2)],
        hosts: [host(town.id === 'village' ? 'midori' : 'clerk', 3, 2)],
      };
      case 'books': return {
        name: '本屋', floor: 'wood', wall: '#eef0f8',
        items: [it('shelf', 1, 2, 2), it('shelf', 7, 2, 2), it('shelf', 1, 4, 1, 2), it('shelf', 8, 4, 1, 2), it('counter', 4, 3, 2), it('window', 4, 0, 2)],
        hosts: [host(town.id === 'hijino' ? 'shiori' : 'clerk', 4, 2)],
      };
      case 'hut': return {
        name: '山奥の小屋', floor: 'wood', wall: '#d8c8a8',
        items: [it('shelf', 1, 2, 2), it('table', 3, 4, 2, 2), it('futon', 7, 2, 2, 2)],
        hosts: [],
        guests: ST.GENKAI_ROOMS.hut.guests,
      };
      case 'used': return {
        name: '中古屋', floor: 'wood', wall: '#e8e0c8',
        items: [it('shelf', 1, 2, 3), it('shelf', 6, 2, 3), it('crate', 1, 5), it('crate', 8, 5), it('crate', 8, 4), it('counter', 3, 4, 4)],
        hosts: [host('clerk', 5, 3)],
      };
      case 'gas': return {
        name: 'ガソリンスタンド', floor: 'tile', wall: '#ffffff',
        items: [it('window', 1, 0, 3), it('counter', 3, 3, 4), it('shelf', 8, 2), it('plant', 1, 5)],
        hosts: [host('clerk', 5, 2)],
      };
      case 'inn': return {
        name: '宿屋', floor: 'wood', wall: '#f8e8d8',
        items: [it('window', 5, 0, 2), it('counter', 2, 3, 3), it('stairs', 8, 2, 1, 2, { act: mine ? 'home' : 'stairs' }), it('sofa', 6, 5, 2), it('plant', 1, 5)],
        hosts: [host('clerk', 3, 2)],
      };
      case 'hospital': return {
        name: '病院', floor: 'tile', wall: '#f4fbff',
        items: [it('counter', 1, 3, 3), it('curtain', 5, 2, 1, 2), it('bed', 6, 2, 1, 2, { look: s.mom === 'hospital' ? ST.LOOKS.mom : null, host: s.mom === 'hospital' ? 'momHospital' : null }),
          it('bed', 8, 2, 1, 2), it('plant', 1, 5), it('window', 6, 0, 3)],
        hosts: [host('nurse', 2, 2)],
      };
      case 'onsen': return {
        name: '温泉', floor: 'tile', wall: '#eaf4f8',
        items: [it('counter', 1, 3, 2), it('bath', 5, 2, 4, 3), it('plant', 1, 5)],
        hosts: [host('clerk', 1, 2)],
      };
      case 'yamiichi': return {
        name: '闇市', floor: 'dark', wall: '#4a4a5a',
        items: [it('crate', 1, 2), it('crate', 2, 2), it('crate', 7, 2), it('crate', 8, 2), it('table', 4, 4, 3), it('crate', 1, 5)],
        hosts: [host('clerk', 5, 3)],
      };
      case 'agency': return {
        name: '結婚相談所えにし', floor: 'wood', wall: '#fff0f6',
        items: [it('window', 1, 0, 2), it('window', 7, 0, 2), it('desk', 3, 3, 4), it('sofa', 1, 5, 2), it('sofa', 7, 5, 2), it('plant', 1, 2), it('plant', 8, 2)],
        hosts: [host('ohana', 5, 2)],
      };
      case 'rental': return mine
        ? { name: '★わが整体院', floor: 'wood', wall: '#f2fff6', items: [it('tbed', 4, 3, 2, 1, { act: 'home' }), it('shelf', 1, 2, 2), it('plant', 8, 2), it('rug', 3, 5, 4)], hosts: [] }
        : { name: '貸しスペース', floor: 'wood', wall: '#f2f2f2', items: [it('sign', 5, 3, 1, 1, { act: 'sign', text: '「貸しスペースあります。お問い合わせは不動産屋へ」' })], hosts: [] };
      case 'house': return mine
        ? {
          name: '★わが家（整体院）', floor: 'wood', wall: '#fffaf0',
          items: [it('window', 2, 0, 2), it('window', 6, 0, 2), it('bed', 1, 2, 1, 2, { act: 'home' }), it('tbed', 4, 2, 2, 1, { act: 'home' }), it('table', 7, 4, 2), it('plant', 8, 2), it('rug', 3, 5, 3)],
          hosts: s.mom === 'myhouse' ? [host('mom', 6, 3, { as: 'momHouse' })] : [],
        }
        : { name: '空き家', floor: 'wood', wall: '#eeeae0', items: [it('sign', 5, 3, 1, 1, { act: 'sign', text: (town.freeHome ? '「ご自由にお使いください」の札。お値段は0ゴールド。（村長の家へ）' : `「売り家」の札。お値段${priceOf(ST.HOMES[5].price).toLocaleString()}ゴールド。（不動産屋へ）`) })], hosts: [] };
    }
    return { name: '', floor: 'wood', wall: '#eee', items: [], hosts: [] };
  }

  // 母さんの家（買った 素材で）。和室：母さんの ふとん・自分の ふとん・ちゃぶ台・台所・たんす・本棚・古い 施術ベッド
  // 12×9。家具は 壁ぞいに 寄せ、ちゃぶ台の まわりを ぐるっと 歩ける（前は 10×8 に 13個 つめて 入り組んでいた）。
  // tools/check_rooms.mjs で 全部の 家具・人に 手が 届くことを 確かめる
  //   y2  母 母 . 本 本 箪 テ 炉 流 冷       奥の 壁：母さんの ふとん／本棚・たんす・テレビ・台所
  //   y3  母 母 . . . . . . . .
  //   y4  . . . 卓 卓 . . . . .
  //   y5  施 施 . 卓 卓 . . . 私 私
  //   y6  施 施 . . . . . . 私 私
  //   y7  . . . . . 入 . . . 盆       入＝出口の 前
  function artMomRoom(s) {
    const momHere = s.mom === 'home';
    return {
      name: 'わが家', atlas: true, wallArt: 'wall_cream', floorArt: 'tatami2', size: [12, 9],
      items: [
        it('window', 1, 0, 1, 2, { img: 'shoji', walk: true }),
        it('photo', 3, 0, 1, 2, { img: 'frame', walk: true, act: 'photo', dy: -8 }),
        it('shelf', 4, 2, 2, 1, { img: 'bookshelf', act: 'homeShelf' }),
        it('shelf', 6, 2, 1, 1, { img: 'tansu', act: 'tansu' }),
        it('tv', 7, 2, 1, 1, { img: 'tv', act: 'tv' }),
        it('kitchen', 8, 2, 1, 1, { img: 'stove', act: 'kitchen' }),
        it('kitchen', 9, 2, 1, 1, { img: 'sink', act: 'kitchen' }),
        it('kitchen', 10, 2, 1, 1, { img: 'fridge', act: 'fridge' }),
        it('bed', 1, 2, 2, 2, { img: 'futon_mom', look: momHere ? ST.LOOKS.mom : null, host: momHere ? 'mom' : null }),
        it('table', 4, 4, 2, 2, { img: 'chabudai', act: 'chabudai' }),
        it('futon', 9, 5, 2, 2, { img: 'futon_me', act: 'futon' }),
        it('oldtbed', 1, 5, 2, 2, { img: 'oldtbed', act: 'oldtbed' }),
        it('plant', 10, 7, 1, 1, { img: 'bonsai' }),
      ],
      hosts: [], start: { x: 3, y: 3, dir: 'left' },
    };
  }

  // 店・道場などの 中（買った 素材で）。無い 種類は null（前の 絵）
  // 家具 it(k, x, y, w, h, { img })：img の 絵を 置く マス（x〜x+w-1, y〜y+h-1）の 下の はしに そろえて 描く。walk は 壁の 飾り
  function artRoom(type, s, town, mine, host) {
    // カウンターの すぐ 奥に 立つ 人を 上に ずらす ドット数。天板が 立ち位置の マスより 11ドット 高い 店の カウンター用。
    // 低い 受付（病院）は 少しだけ、机・レジは ずらさない（浮いて 見えるため）
    const LIFT = 6;
    const village = town.id === 'village';
    switch (type) {
      case 'dojo': return {
        name: '道場', atlas: true, wallArt: 'wall_wood', floorArt: 'tatami2',
        items: [
          it('scroll', 2, 0, 1, 2, { img: 'j_plaque1', walk: true }), it('scroll', 7, 0, 1, 2, { img: 'j_plaque2', walk: true }),
          it('plant', 1, 2, 1, 1, { img: 'j_bonsai_l' }), it('shelf', 8, 2, 1, 1, { img: 'tansu' }),
          it('plant', 1, 6, 1, 1, { img: 'l_plant' }), it('plant', 8, 6, 1, 1, { img: 'l_plant' }),
        ],
        hosts: [host('shisho', 5, 3)],
      };
      case 'shop': return {
        name: village ? '雑貨屋' : 'よろず屋', atlas: true, wallArt: 'wall_brick', floorArt: 'floor_shop',
        items: [
          it('shelf', 1, 2, 1, 1, { img: 'g_shelf1' }), it('shelf', 2, 2, 1, 1, { img: 'g_shelf2' }),
          it('shelf', 7, 2, 1, 1, { img: 'g_shelf3' }), it('shelf', 8, 2, 1, 1, { img: 'g_shelf4' }),
          it('counter', 3, 4, 2, 1, { img: 'g_cnt_l' }), it('counter', 5, 4, 1, 1, { img: 'g_cnt_m' }), it('counter', 6, 4, 1, 1, { img: 'g_cnt_r' }),
          it('crate', 1, 5, 1, 1, { img: 'g_basket1' }), it('crate', 8, 5, 1, 1, { img: 'g_basket2' }),
        ],
        hosts: [host(village ? 'mame' : 'clerk', 5, 3, { lift: LIFT })],
      };
      case 'realestate': return {
        name: '不動産屋', atlas: true, wallArt: 'wall_gray', floorArt: 'floor_carpet',
        items: [
          it('board', 2, 0, 1, 2, { img: 'c_board', walk: true }), it('board', 3, 0, 1, 2, { img: 'c_poster', walk: true, dy: -6 }),
          it('shelf', 1, 2, 1, 1, { img: 'c_cabinet' }), it('shelf', 7, 2, 2, 1, { img: 'l_wardrobe' }),
          it('desk', 4, 4, 1, 1, { img: 'c_desk_l' }), it('desk', 5, 4, 2, 1, { img: 'c_desk' }),
          it('stool', 4, 5, 1, 1, { img: 'c_chair' }), it('stool', 6, 5, 1, 1, { img: 'c_chair' }),
          it('plant', 1, 5, 2, 2, { img: 'l_plant_big' }),
          it('sofa', 6, 6, 1, 1, { img: 'b_sofa_l' }), it('sofa', 7, 6, 1, 1, { img: 'b_sofa_m' }), it('sofa', 8, 6, 1, 1, { img: 'b_sofa_r' }),
        ],
        hosts: [host(village ? 'yasuda' : 'clerk', 5, 3)],
      };
      case 'bar': return {
        name: village ? 'スナックみどり' : 'バー', atlas: true, wallArt: 'wall_purple', floorArt: 'floor_bar',
        items: [
          it('bottles', 5, 2, 2, 1, { img: 'g_drinks' }), it('bottles', 7, 2, 2, 1, { img: 'g_drinks' }),
          it('counter', 1, 4, 2, 1, { img: 'g_cnt_l' }), it('counter', 3, 4, 1, 1, { img: 'g_cnt_m' }), it('counter', 4, 4, 1, 1, { img: 'g_cnt_m' }), it('counter', 5, 4, 1, 1, { img: 'g_cnt_m' }), it('counter', 6, 4, 1, 1, { img: 'g_cnt_r' }),
          it('stool', 2, 5, 1, 1, { img: 'b_stool' }), it('stool', 4, 5, 1, 1, { img: 'b_stool' }), it('stool', 6, 5, 1, 1, { img: 'b_stool' }),
          it('table', 7, 5, 2, 2, { img: 'b_table' }), it('plant', 1, 6, 1, 1, { img: 'l_plant' }),
        ],
        hosts: [host(village ? 'midori' : 'clerk', 3, 3, { lift: LIFT })],
        guests: ST.BAR_GUESTS[village ? 'village' : 'other'],
      };
      case 'rental': return mine
        ? { name: '★わが整体院', atlas: true, wallArt: 'wall_yellow', floorArt: 'floor_house', items: [
          it('tbed', 4, 3, 2, 1, { img: 'oldtbed', act: 'home' }), it('shelf', 1, 2, 2, 1, { img: 'bookshelf' }), it('plant', 8, 2, 1, 1, { img: 'l_plant' }),
        ], hosts: [] }
        : { name: '貸しスペース', atlas: true, wallArt: 'wall_yellow', floorArt: 'floor_house', items: [
          it('sign', 5, 3, 1, 1, { img: 'c_board', act: 'sign', text: '「貸しスペースあります。お問い合わせは不動産屋へ」' }),
        ], hosts: [] };
      // 山奥ニートの 小屋：本棚・台所・こたつ・ふとん。住人は ケイ（限界集落）
      case 'hut': return {
        name: '山奥の小屋', atlas: true, wallArt: 'wall_cream', floorArt: 'floor_house',
        items: [
          it('shelf', 1, 2, 2, 1, { img: 'bookshelf' }),
          it('kitchen', 4, 2, 1, 1, { img: 'stove' }), it('kitchen', 5, 2, 1, 1, { img: 'sink' }), it('kitchen', 6, 2, 1, 1, { img: 'fridge' }),
          it('futon', 7, 2, 2, 2, { img: 'futon_me' }),
          it('table', 3, 4, 2, 2, { img: 'chabudai' }),
          it('tv', 1, 5, 1, 1, { img: 'tv' }),
          it('plant', 1, 6, 1, 1, { img: 'bonsai' }),
        ],
        hosts: [],
        guests: ST.GENKAI_ROOMS.hut.guests,
      };
      case 'house': return mine
        ? {
          name: '★わが家（整体院）', atlas: true, wallArt: 'wall_cream', floorArt: 'floor_house',
          items: [
            it('futon', 1, 2, 2, 2, { img: 'futon_me', act: 'home' }), it('tbed', 4, 2, 2, 1, { img: 'oldtbed', act: 'home' }),
            it('table', 6, 4, 2, 2, { img: 'chabudai' }), it('plant', 8, 2, 1, 1, { img: 'l_plant' }), it('shelf', 8, 6, 1, 1, { img: 'tansu' }),
          ],
          hosts: s.mom === 'myhouse' ? [host('mom', 6, 3, { as: 'momHouse' })] : [],
        }
        : { name: '空き家', atlas: true, wallArt: 'wall_cream', floorArt: 'floor_house', items: [
          it('sign', 5, 3, 1, 1, { img: 'c_board', act: 'sign', text: (town.freeHome ? '「ご自由にお使いください」の札。お値段は0ゴールド。（村長の家へ）' : `「売り家」の札。お値段${priceOf(ST.HOMES[5].price).toLocaleString()}ゴールド。（不動産屋へ）`) }),
        ], hosts: [] };
      // 病院（14×10）：受付の 奥に 看護師。ベッドが 3つ（入院中の 母さん・患者さん）。待合の いすと 患者さん
      case 'hospital': {
        const momHere = s.mom === 'hospital';
        const R = ST.YUBI_ROOMS.hospital;
        const bed = (x, img, p) => it('bed', x, 2, 2, 3, { img, look: p ? p.look : null, headDy: 3, say: p ? { who: p.name, lines: p.lines } : null });
        return {
          name: '病院', atlas: true, wallArt: 'wall_blue', floorArt: 'floor_hosp', size: [14, 10],
          items: [
            it('shelf', 1, 2, 2, 1, { img: 'h_med' }), it('plant', 3, 2, 1, 1, { img: 'h_plant' }),
            momHere ? it('bed', 5, 2, 2, 3, { img: 'h_bed1', look: ST.LOOKS.mom, headDy: 3, host: 'momHospital' }) : bed(5, 'h_bed1', R.beds[2]),
            it('plant', 7, 2, 1, 1, { img: 'h_flower' }),
            bed(8, 'h_bed3', R.beds[0]),
            it('plant', 10, 2, 1, 1, { img: 'h_flower' }),
            bed(11, 'h_bed4', R.beds[1]),
            it('counter', 1, 7, 1, 1, { img: 'h_cnt_l' }), it('counter', 2, 7, 2, 1, { img: 'h_cnt_pc' }), it('counter', 4, 7, 1, 1, { img: 'h_cnt_r' }),
            it('sofa', 8, 7, 1, 1, { img: 'h_wait' }), it('sofa', 9, 7, 1, 1, { img: 'h_wait' }), it('sofa', 10, 7, 1, 1, { img: 'h_wait' }),
            it('shelf', 11, 7, 2, 1, { img: 'h_vend' }),
          ],
          hosts: [host('nurse', 2, 6, { lift: 2 })],
          guests: R.guests,
        };
      }
      // 宿屋：帳場の 奥に おかみ。客室の ベッド
      case 'inn': return {
        name: '宿屋', atlas: true, wallArt: 'wall_cream', floorArt: 'floor_house',
        items: [
          it('counter', 2, 4, 2, 1, { img: 'g_cnt_l' }), it('counter', 4, 4, 1, 1, { img: 'g_cnt_r' }),
          it('bed', 6, 2, 1, 1, { img: 'bd_bed1', act: mine ? 'home' : 'stairs' }), it('bed', 7, 2, 1, 1, { img: 'bd_bed2', act: mine ? 'home' : 'stairs' }), it('bed', 8, 2, 1, 1, { img: 'bd_bed3', act: mine ? 'home' : 'stairs' }),
          it('rug', 3, 5, 2, 2, { img: 'bd_rug', walk: true }), it('plant', 1, 6, 1, 1, { img: 'l_plant' }),
        ],
        hosts: [host('clerk', 3, 3, { lift: LIFT })],
      };
      // 温泉（14×10）：左に 脱衣所と 番台、岩の ついたての 奥に 露天ふうの 湯船。湯に つかる 人、湯上がりの 人
      case 'onsen': return {
        name: '温泉', atlas: true, wallArt: 'wall_tile', floorArt: 'floor_onsen', size: [14, 10],
        items: [
          it('scroll', 3, 0, 1, 2, { img: 'jp_scroll', walk: true }),
          it('shelf', 1, 2, 2, 1, { img: 'bt_bskt2' }), it('shelf', 3, 2, 2, 1, { img: 'bt_towels' }),
          it('crate', 5, 3, 1, 1, { img: 'bt_basket' }),
          it('rock', 6, 2, 1, 3, { img: 'jp_rock1' }), it('rock', 6, 5, 1, 3, { img: 'jp_rock2' }),
          it('bath', 7, 2, 6, 3, { img: 'onsen_bath', flat: true }),
          it('crate', 7, 6, 1, 1, { img: 'bt_bucket' }), it('crate', 8, 6, 1, 1, { img: 'bt_stool' }),
          it('crate', 11, 6, 1, 1, { img: 'bt_bucket' }), it('crate', 12, 6, 1, 1, { img: 'bt_stool' }),
          it('counter', 1, 7, 2, 1, { img: 'g_cnt_l' }), it('counter', 3, 7, 1, 1, { img: 'g_cnt_r' }),
          it('shelf', 4, 7, 2, 1, { img: 'g_fridge1' }),
          it('sofa', 9, 8, 1, 1, { img: 'b_sofa_l' }), it('sofa', 10, 8, 1, 1, { img: 'b_sofa_m' }), it('sofa', 11, 8, 1, 1, { img: 'b_sofa_r' }),
          it('plant', 12, 8, 1, 1, { img: 'l_plant' }),
        ],
        hosts: [host('clerk', 2, 6, { lift: LIFT })],
        guests: ST.YUBI_ROOMS.onsen.guests,
      };
      // スーパー（14×9）：壁ぞいに 冷蔵ケース、まん中に 野菜の かご、レジが 2つ
      case 'super': return {
        name: 'スーパー', atlas: true, wallArt: 'wall_gray', floorArt: 'floor_shop', size: [14, 9],
        items: [
          it('shelf', 1, 2, 2, 1, { img: 'su_fr1' }), it('shelf', 3, 2, 2, 1, { img: 'su_fr2' }), it('shelf', 5, 2, 2, 1, { img: 'su_fr1' }), it('shelf', 7, 2, 2, 1, { img: 'su_fr2' }),
          it('shelf', 9, 2, 2, 1, { img: 'su_freezer' }), it('shelf', 11, 2, 2, 1, { img: 'su_freezer' }),
          it('crate', 2, 4, 1, 1, { img: 'su_veg1' }), it('crate', 3, 4, 1, 1, { img: 'su_veg2' }), it('crate', 4, 4, 1, 1, { img: 'su_veg3' }),
          it('crate', 5, 4, 1, 1, { img: 'su_veg4' }), it('crate', 6, 4, 1, 1, { img: 'su_veg5' }), it('crate', 7, 4, 1, 1, { img: 'su_veg6' }),
          it('crate', 2, 6, 1, 1, { img: 'su_veg4' }), it('crate', 3, 6, 1, 1, { img: 'su_veg1' }), it('crate', 4, 6, 1, 1, { img: 'su_veg6' }),
          it('counter', 9, 6, 2, 1, { img: 'su_reg1' }), it('counter', 11, 6, 2, 1, { img: 'su_reg2' }),
          it('crate', 1, 7, 2, 1, { img: 'su_cart' }),
        ],
        hosts: [host('clerk', 10, 5, { lift: LIFT })],
        guests: ST.YUBI_ROOMS.super.guests,
      };
      // 花屋：花の 台が 並ぶ。カウンターの 奥に ミサキの 母さん
      case 'flower': return {
        name: '花屋', atlas: true, wallArt: 'wall_cream', floorArt: 'floor_house',
        items: [
          it('plant', 1, 2, 1, 1, { img: 'fl_1' }), it('plant', 2, 2, 1, 1, { img: 'fl_2' }), it('plant', 3, 2, 1, 1, { img: 'fl_3' }),
          it('plant', 6, 2, 1, 1, { img: 'fl_4' }), it('plant', 7, 2, 1, 1, { img: 'fl_5' }), it('plant', 8, 2, 1, 1, { img: 'fl_7' }),
          it('counter', 3, 4, 2, 1, { img: 'g_cnt_l' }), it('counter', 5, 4, 1, 1, { img: 'g_cnt_r' }),
          it('plant', 1, 5, 2, 2, { img: 'l_plant_big' }), it('plant', 8, 5, 1, 1, { img: 'fl_2' }), it('plant', 8, 6, 1, 1, { img: 'fl_5' }),
        ],
        hosts: [],
        guests: ST.YUBI_ROOMS.flower(s),
      };
      // ゲンの 実家：茶の間に 両親。交番に 相談した あとは ゲンも いる
      case 'genhome': return {
        name: 'ゲンの家', atlas: true, wallArt: 'wall_cream', floorArt: 'tatami2',
        items: [
          it('shelf', 1, 2, 2, 1, { img: 'bookshelf' }), it('tv', 4, 2, 1, 1, { img: 'tv', act: 'tv' }), it('shelf', 8, 2, 1, 1, { img: 'tansu' }),
          it('table', 4, 4, 2, 2, { img: 'chabudai' }), it('plant', 8, 6, 1, 1, { img: 'j_bonsai_l' }),
        ],
        hosts: [],
        guests: ST.YUBI_ROOMS.genhome(s),
      };
      // 中古屋：ごちゃっと 並んだ 古い 家具
      case 'used': return {
        name: '中古屋', atlas: true, wallArt: 'wall_dark', floorArt: 'floor_used',
        items: [
          it('counter', 5, 4, 2, 1, { img: 'g_cnt_l' }), it('counter', 7, 4, 1, 1, { img: 'g_cnt_r' }),
          it('shelf', 1, 2, 2, 1, { img: 'l_wardrobe' }), it('shelf', 3, 2, 2, 1, { img: 'bookshelf' }), it('shelf', 8, 2, 1, 1, { img: 'tansu' }),
          it('sofa', 1, 5, 2, 2, { img: 'b_chair' }), it('crate', 8, 6, 1, 1, { img: 'g_basket1' }),
        ],
        hosts: [host('clerk', 6, 3, { lift: LIFT })],
      };
      // ガソリンスタンドの 売店：レジ・飲み物の 冷蔵庫・お菓子の 棚
      case 'gas': return {
        name: 'ガソリンスタンド', atlas: true, wallArt: 'wall_gray', floorArt: 'floor_gas',
        items: [
          it('counter', 2, 4, 2, 1, { img: 'g_reg' }), it('counter', 4, 4, 2, 1, { img: 'g_reg2' }),
          it('shelf', 5, 2, 2, 1, { img: 'g_fridge1' }), it('shelf', 7, 2, 2, 1, { img: 'g_fridge2' }),
          it('shelf', 1, 6, 1, 1, { img: 'g_shelf2' }), it('shelf', 8, 6, 1, 1, { img: 'g_shelf1' }),
        ],
        hosts: [host('clerk', 3, 3)],
      };
    }
    return null;
  }

  function makeRoom(b) {
    const def = roomDef(b.type);
    roomSize(def.size);
    const grid = [];
    for (let y = 0; y < H; y++) {
      grid.push([]);
      for (let x = 0; x < W; x++) grid[y].push({ g: 'void', solid: true, deco: null, spot: null, bld: null });
    }
    for (let y = OY + 2; y < OY + RH - 1; y++) for (let x = OX + 1; x < OX + RW - 1; x++) Object.assign(grid[y][x], { g: 'floor', solid: false });
    Object.assign(grid[EXIT.y][EXIT.x], { g: 'floor', solid: false, spot: 'exit' });
    def.items.forEach((t) => {
      t.X = OX + t.x;
      t.Y = OY + t.y;
      const walk = t.walk || ['rug', 'mat', 'stool', 'window', 'scroll', 'bottles', 'board', 'photo'].includes(t.k);
      for (let y = t.Y; y < t.Y + t.h; y++) for (let x = t.X; x < t.X + t.w; x++) {
        if (!grid[y] || !grid[y][x]) continue;
        grid[y][x].item = t;
        if (!walk) grid[y][x].solid = true;
      }
    });
    return { town: M.town, grid, blds: [], room: { b, def, type: b.type } };
  }

  function hostNpc(h, type) {
    const x = OX + h.x;
    const y = OY + h.y;
    let id = h.who;
    let name;
    let look;
    if (h.who === 'clerk') {
      const c = CLERK[type] || CLERK.shop;
      id = `clerk_${type}`;
      name = c.name;
      look = c.look;
    } else {
      name = ST.NAMES[h.who];
      look = ST.LOOKS[h.who];
    }
    const story = ['mame', 'midori', 'shiori', 'yasuda'].includes(h.who);
    return { id, name, look, story, fixed: true, host: h.as || type, x, y, px: x, py: y, home: { x, y }, dir: 'down', next: Infinity, lift: h.lift || 0 };
  }

  let outside = null; // 建物に入る前の 町の 地図と 住民

  function enterRoom(b, opts = {}) {
    if (!M.room) outside = { M, NPCS, door: { x: b.door.x, y: b.door.y } };
    W = 24;
    H = 18;
    useMap(makeRoom(b));
    NPCS = M.room.def.hosts.map((h) => hostNpc(h, b.type));
    // お客さん（バーの 常連など）：その場に いて、話しかけると 会話が 進む
    (M.room.def.guests || []).forEach((g, i) => {
      const x = OX + g.x;
      const y = OY + g.y;
      NPCS.push({ id: g.id || `guest_${M.town.id}_${b.type}_${i}`, name: g.name, look: g.look, folk: { lines: g.lines, first: g.first, perTalk: g.perTalk }, story: false, fixed: true, x, y, px: x, py: y, home: { x, y }, dir: g.dir || 'down', next: Infinity, lift: g.lift || 0, bath: g.bath });
    });
    const st = M.room.def.start && opts.wake ? M.room.def.start : { x: Math.floor(RW / 2), y: RH - 2, dir: 'up' };
    P = { x: OX + st.x, y: OY + st.y, px: OX + st.x, py: OY + st.y, dir: st.dir || 'up', path: [], then: null, anim: 0, moving: false };
    staticLayer = null;
    Sound.sfx('move');
    render0();
    if (!opts.quiet) roomStory();
  }

  function exitRoom() {
    if (!outside) return;
    useMap(outside.M);
    NPCS = outside.NPCS;
    const d = outside.door;
    outside = null;
    P = { x: d.x, y: d.y + 1, px: d.x, py: d.y + 1, dir: 'down', path: [], then: null, anim: 0, moving: false };
    // 出口の 前に 住民が いたら どいてもらう
    NPCS.forEach((n) => { if (n.x === P.x && n.y === P.y) { n.x = n.home.x; n.y = n.home.y; n.px = n.x; n.py = n.y; } });
    staticLayer = null;
    Sound.sfx('move');
    render0();
    checkStory();
  }

  // 部屋の 中の A ボタン
  function roomA(fx, fy, dx, dy) {
    const npc = NPCS.find((n) => n.x === fx && n.y === fy);
    if (npc && npc.folk) { npc.dir = faceTo(npc, P); return talkNpc(npc); }
    if (npc) return hostAction(npc);
    const c = M.grid[fy] && M.grid[fy][fx];
    const item = c && c.item;
    if (!item) return;
    if (item.host) return hostAction({ host: item.host, id: item.host });
    if (item.act === 'home') return homeMenu();
    if (item.act === 'sign') return talk([['sys', esc(item.text)]]);
    if (item.say) return talk(item.say.lines.map((t) => [item.say.who === 'sys' ? 'sys' : { name: item.say.who, look: item.look }, t]));
    if (item.act === 'stairs') return talk([['sys', '2階は客室だ。泊まるなら宿のおかみに声をかけよう。']]);
    if (item.act && HOME_ACTS[item.act]) return HOME_ACTS[item.act]();
    // カウンター・机の 向こうの 人
    // 店員は カウンターの 1歩 奥に 立つので、2〜3マス 先まで 探す
    if (['counter', 'desk', 'table'].includes(item.k)) {
      for (let k = 1; k <= 3; k++) {
        const n2 = NPCS.find((n) => n.x === fx + dx * k && n.y === fy + dy * k);
        if (n2) return n2.folk ? talkNpc(n2) : hostAction(n2);
      }
    }
    const LOOKAT = { shelf: '棚にいろいろ並んでいる。', plant: '観葉植物だ。よく手入れされている。', sofa: 'ふかふかのソファだ。', bed: '空いているベッドだ。', crate: '木箱だ。中身は…見ないほうがよさそうだ。', bath: 'あったかそうなお湯だ。入るなら番台さんに。', table: 'テーブルだ。', tbed: '施術用のベッドだ。', curtain: '仕切りのカーテンだ。' };
    if (LOOKAT[item.k]) talk([['sys', LOOKAT[item.k]]]);
  }

  // 場面で しゃべる人を、主人公の 前に 立たせる（その場に いない 人が しゃべらないように）。
  // 終わったら 呼ぶと 消える 関数を 返す
  function sceneActors(lines) {
    const who = [];
    lines.forEach((l) => {
      if (!Array.isArray(l)) return;
      const w = l[0];
      if (w === 'hero' || w === 'sys' || who.includes(w)) return;
      if (typeof w === 'string' && NPCS.some((n) => n.id === w)) return;
      who.push(w);
    });
    const taken = new Set(NPCS.map((n) => n.y * W + n.x).concat([P.y * W + P.x]));
    const free = (x, y) => M.grid[y] && M.grid[y][x] && !M.grid[y][x].solid && !taken.has(y * W + x);
    const near = [[0, -2], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -3], [-1, -1], [1, -1]];
    const added = [];
    who.forEach((w, i) => {
      // 前の 方から 空いている マスを さがす
      let spot = null;
      for (let r = 0; r < 4 && !spot; r++) for (const [dx, dy] of near) { const x = P.x + dx * (r ? 1 : 1) + (r % 2 ? r : -r) * (dx ? 0 : 1); const y = P.y + dy - (r > 1 ? 1 : 0); if (free(x, y)) { spot = { x, y }; break; } }
      if (!spot) return;
      taken.add(spot.y * W + spot.x);
      const str = typeof w === 'string';
      added.push({ id: str ? w : `actor${i}`, name: str ? ST.NAMES[w] : w.name, look: str ? ST.LOOKS[w] : w.look, x: spot.x, y: spot.y, px: spot.x, py: spot.y, home: { ...spot }, dir: spot.y < P.y ? 'down' : spot.x < P.x ? 'right' : 'left', fixed: true, next: Infinity, story: false });
    });
    NPCS.push(...added);
    P.dir = 'up';
    return () => { NPCS = NPCS.filter((n) => !added.includes(n)); };
  }

  // 郵便受け：わが家は 自分あての 郵便、よその 家は のぞかない。都会の 家には 闇金の チラシ
  function mailbox(b) {
    const s = S();
    const mine = b.type === 'mom' || (b.type === s.home && false) || (s.home.town === M.town.id && ST.HOMES[s.home.tier].where === b.type);
    if (!mine) return talk([['sys', 'よその家の郵便受けだ。…のぞくのはやめておこう。']]);
    const city = M.town.theme === 'city' || M.town.theme === 'shitamachi';
    const pool = (city ? ST.MAIL.city : ST.MAIL.village).filter((m) => !m.need || m.need(s));
    const m = G.pick(pool);
    G.passTime(2);
    talk([['sys', '郵便受けをのぞいた。'], ...m.lines.map((t) => ['sys', t])]);
  }

  // 民家：地下座敷に 病魔に とりつかれた ケンゴさんが いる。近くの ヤエが 事情を 話してくれる
  function minkaTalk() {
    if (M.town.id === 'genkai') return talk([['sys', G.pick(ST.GENKAI_MINKA)]]);
    if (M.town.id !== 'village') return G.toast('だれかの家だ。');
    talk([
      ['sys', '戸は固く閉まっている。…家の床下から、低い声が聞こえる。'],
      ['sys', '「ウォォ……ウォォォ……」'],
      ['hero', '…人の声？'],
      ['sys', '（となりで洗濯物を干している人に聞いてみよう）'],
    ]);
  }

  // 交番：つきまといの 相談が できる（相談すると つきまとう男は もう 来ない）
  function kobanTalk() {
    const s = S();
    const cop = { name: ST.NAMES.police, look: ST.LOOKS.police };
    const knows = s.quests.misaki1 || s.flags.genRelapsed || s.quests.gen1;
    const chat = () => talk([[cop, G.pick(ST.KOBAN.chat)]]);
    if (!knows || s.flags.genReported != null) return talk([['sys', 'ユビサキ町交番。'], [cop, G.pick(ST.KOBAN.chat)]]);
    talk([['sys', 'ユビサキ町交番。'], [cop, 'はい、どうしました？'], { choices: [
      ['つきまといの相談をする', () => talk([...ST.KOBAN.report.map(([w, t]) => [w === 'cop' ? cop : w, t]), { fn: () => {
        s.flags.genReported = s.day;
        s.flags.stalkerWarned = true; // ミサキの 依頼・タクミの 手紙の 返事にも 効く
        if (s.quests.gen1 === 'active') s.quests.gen1 = 'refused';
        G.save();
      } }], () => { NPCS = NPCS.filter((n) => n.id !== 'gen'); })],
      ['世間話をする', chat],
      ['やめる', () => {}],
    ] }]);
  }
  function mutsuTalk() {
    const s = S();
    talk([...ST.MUTSU.lines, ...(s.flags.ch12 ? ST.MUTSU.after : [])].map((t) => ['sys', t]));
  }

  // 母さんの家の 家具
  const HOME_ACTS = {
    tv: () => {
      const s = S();
      const shows = ST.TV_SHOWS.filter((t) => !t.need || t.need(s));
      const t = G.pick(shows);
      G.passTime(15);
      return talk([['sys', `テレビをつけた。…<b>${esc(t.title)}</b>をやっている。`], ...t.lines.map(([who, text]) => [who === 'sys' ? 'sys' : { name: who, look: { skin: '#f3cfae', hair: '#3a3a4a', style: 'short', outfit: '#5a6a9a', pants: '#3a3a5a' } }, text])]);
    },
    tansu: () => talk([['sys', '古いたんす。いちばん上の引き出しに、母さんの施術着がきれいにたたんでしまってある。']]),
    fridge: () => talk([['sys', '冷蔵庫。…中はほとんどからっぽだ。たまごが2つ。']]),
    futon: () => (G.hourNow() < 18
      ? talk([['sys', '自分のふとんだ。うすくて、ちょっとせんべいぶとん。'], ['sys', `（眠れるのは18:00から。いまは${G.clockText()}）`]])
      : talk([['sys', '自分のふとん。'], { choices: [['💤 眠る（つぎの日へ・HP全回復）', () => sleep('mom', 0)], ['やめる', () => {}]] }])),
    kitchen: () => {
      const s = S();
      if (s.flags.ateDay === s.day) return talk([['sys', '小さな台所。なべはもうからっぽだ。']]);
      s.flags.ateDay = s.day;
      const h = G.heal(G.maxHp() * 0.2);
      G.passTime(20);
      G.save();
      const line = s.mom === 'home'
        ? 'なべにきのうの煮物が少し残っている。'
        : '戸だなの乾パンをかじった。…母さんの煮物が食べたい。';
      Sound.sfx('heal');
      return talk([['sys', line], ['sys', `HPが${h}回復した。`]]);
    },
    oldtbed: () => talk([['sys', '母さんの施術ベッド。白い布がかけてある。'], ['sys', '村の人たちはみんな、ここで母さんに体をほぐしてもらっていた。…いつかまた使えるようにしておこう。']]),
    chabudai: () => talk([['sys', 'ちゃぶ台。すみっこに、子どものころ彫った落書きが残っている。']]),
    photo: () => talk([['sys', '壁の写真。若い母さんと、小さいころの自分。後ろでゲンサイ先生が腕を組んでいる。'], ['sys', '…写真のすみに、白い服の若い男が半分だけ写っている。']]),
    homeShelf: () => {
      const opts = ST.HOME_BOOKS.map((b) => [`📖 ${esc(b.title)}<small>（${esc(b.owner)}の本）</small>`, () => { G.passTime(10); talk([['sys', `<b>『${esc(b.title)}』</b>`], ...b.pages.map((t) => ['sys', esc(t)])], HOME_ACTS.homeShelf); }]);
      opts.push(['やめる', () => {}]);
      talk([['sys', '家の本棚。母さんの本と、自分の本がまざって並んでいる。'], { choices: opts }]);
    },
  };

  // 店番・家族に 話しかけたとき
  function hostAction(n) {
    const t = n.host;
    const withTalk = (label, fn) => talk([[n.id, 'いらっしゃい。'], { choices: [[label, fn], ['💬 話す', () => talkNpc(n)], ['やめる', () => {}]] }]);
    switch (t) {
      case 'mom': return momMenu();
      case 'momHospital': return momHospitalTalk();
      case 'momHouse': return talk([['mom', G.pick(['ここ、日当たりがいいね。', 'あんたの整体院、毎日にぎやかね。', '一緒に暮らせてうれしい。'])]]);
      case 'dojo': return dojoMenu();
      case 'shop': return n.id === 'mame' ? withTalk('🛒 買い物する', shopMenu) : shopMenu();
      case 'super': return shopMenu();
      case 'realestate': return estateMenu();
      case 'bar': return barMenu();
      case 'books': return n.id === 'shiori' ? withTalk('📖 本を見る', booksMenu) : booksMenu();
      case 'used': return usedMenu();
      case 'gas': return gasMenu();
      case 'inn': return innMenu();
      case 'hospital': return hospitalMenu();
      case 'onsen': return onsenMenu();
      case 'yamiichi': return yamiMenu();
      case 'agency': return agencyMenu();
    }
  }

  // 部屋に 入ったときの 場面（序章・師匠との 初対面・章の 導入・エンディング）
  function roomStory() {
    const s = S();
    const t = M.room.type;
    const momHere = (t === 'mom' && s.mom === 'home') || (t === 'hospital' && s.mom === 'hospital') || (t === 'house' && s.mom === 'myhouse');
    if (s.flags.endingPending && momHere) {
      s.flags.endingPending = false;
      G.save();
      return talk(ST.ENDING, () => leaveTo(G.ending));
    }
    if (t === 'mom' && !s.flags.ch0) {
      s.flags.ch0 = true;
      G.save();
      return talk([['sys', `<b>${esc(ST.CHAPTERS[0].title)}</b>`], ...ST.CHAPTERS[0].lines]);
    }
    if (t === 'dojo') {
      if (!s.flags.metShisho) {
        s.flags.metShisho = true;
        G.save();
        return talk(ST.SHISHO_INTRO);
      }
      const ch = ST.CHAPTERS.filter((c) => c.at > 0 && s.unlocked >= c.at && !s.flags['ch' + c.at]).pop();
      if (ch) {
        ST.CHAPTERS.forEach((c) => { if (s.unlocked >= c.at) s.flags['ch' + c.at] = true; });
        G.save();
        const gone = sceneActors(ch.lines);
        return talk([['sys', `<b>${esc(ch.title)}</b>`], ...ch.lines], gone);
      }
    }
  }

  // 部屋の 下絵
  function drawRoom(c, lw) {
    const def = M.room.def;
    c.fillStyle = '#1e1828';
    c.fillRect(0, 0, W * T, H * T);
    const X0 = OX * T;
    const Y0 = OY * T;
    // 壁（上 2段）
    c.fillStyle = def.wall;
    c.fillRect(X0, Y0, RW * T, 2 * T);
    c.fillStyle = 'rgba(0,0,0,0.06)';
    for (let x = 0; x < RW; x += 2) c.fillRect(X0 + x * T, Y0, T, 2 * T);
    // 床
    const FL = { wood: ['#e8c89a', '#ddb988'], tatami: ['#dfe2a8', '#d4d898'], tile: ['#eef2f6', '#e2e8ee'], dark: ['#7a6a5a', '#6e5e50'] }[def.floor] || ['#e8c89a', '#ddb988'];
    for (let y = OY + 2; y < OY + RH - 1; y++) for (let x = OX + 1; x < OX + RW - 1; x++) {
      c.fillStyle = (def.floor === 'tile' ? (x + y) % 2 : def.floor === 'tatami' ? Math.floor(x / 2 + y) % 2 : y % 2) ? FL[0] : FL[1];
      c.fillRect(x * T, y * T, T + 0.5, T + 0.5);
      if (def.floor === 'wood' || def.floor === 'dark') {
        c.strokeStyle = 'rgba(80,50,20,0.15)';
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(x * T, y * T + T / 2); c.lineTo(x * T + T, y * T + T / 2); c.stroke();
      }
    }
    // 幅木・横の 壁
    c.fillStyle = '#8a6a4a';
    c.fillRect(X0, Y0 + 2 * T - T * 0.12, RW * T, T * 0.12);
    c.fillStyle = '#6a5a7a';
    c.fillRect(X0, Y0 + 2 * T, T, (RH - 2) * T);
    c.fillRect(X0 + (RW - 1) * T, Y0 + 2 * T, T, (RH - 2) * T);
    c.fillRect(X0, Y0 + (RH - 1) * T, RW * T, T);
    // 出口マット
    const ex = EXIT.x * T;
    const ey = EXIT.y * T;
    c.fillStyle = FL[0];
    c.fillRect(ex, ey, T, T);
    c.beginPath(); c.roundRect(ex + T * 0.08, ey + T * 0.15, T * 0.84, T * 0.7, T * 0.12);
    c.fillStyle = '#c86a6a'; c.fill(); c.lineWidth = lw; c.strokeStyle = LINE; c.stroke();
    c.fillStyle = '#fff'; c.font = `bold ${Math.round(T * 0.4)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('▼', ex + T / 2, ey + T / 2);
    // 部屋の 外枠
    c.lineWidth = lw * 1.5; c.strokeStyle = LINE;
    c.strokeRect(X0, Y0, RW * T, RH * T);
    // 家具
    def.items.forEach((t) => drawItem(c, t, t.X * T, t.Y * T, t.w * T, t.h * T, lw));
  }

  function drawItem(c, t, X, Y, w, h, lw) {
    const shp = (fill, fn) => { c.beginPath(); fn(); c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = LINE; c.stroke(); };
    const p = T * 0.08;
    switch (t.k) {
      case 'bed':
      case 'tbed': {
        shp('#b08a6a', () => c.roundRect(X + p, Y + p, w - 2 * p, h - 2 * p, T * 0.12));
        shp('#ffffff', () => c.roundRect(X + p * 2, Y + p * 2, w - 4 * p, h - 4 * p, T * 0.1));
        if (t.k === 'tbed') { shp('#a8d8c8', () => c.roundRect(X + w * 0.15, Y + h * 0.3, w * 0.7, h * 0.4, T * 0.08)); break; }
        shp('#eef0ff', () => c.roundRect(X + w * 0.15, Y + p * 3, w * 0.7, T * 0.42, T * 0.15));
        if (t.look) {
          // 寝ている 人の 顔（枕の上）
          const pc = Chara.portrait(t.look, Math.round(T * 0.95));
          c.drawImage(pc, X + w / 2 - T * 0.47, Y + p, T * 0.95, T * 0.95);
        }
        shp(t.look ? '#f7b7c8' : '#cfe0f4', () => c.roundRect(X + p * 2, Y + (t.look ? T * 0.82 : h * 0.45), w - 4 * p, h - (t.look ? T * 0.82 : h * 0.45) - 2 * p, T * 0.1));
        break;
      }
      case 'counter':
      case 'desk':
        shp('#b07a50', () => c.rect(X, Y + h * 0.35, w, h * 0.65));
        shp('#d8a878', () => c.rect(X, Y + h * 0.1, w, h * 0.3));
        break;
      case 'shelf': {
        shp('#8a6040', () => c.rect(X + p, Y, w - 2 * p, h));
        // 段ごとに 本を 並べる。棚の 内側（左右 2p）から はみ出さない 数だけ
        const inner = w - 4 * p;
        const bw = Math.max(2, Math.round(T * 0.16));
        const gap = Math.max(1, Math.round(T * 0.06));
        const n = Math.max(1, Math.floor((inner + gap) / (bw + gap)));
        const rows = Math.max(1, Math.floor(h / (T / 2)));
        for (let r = 0; r < rows; r++) {
          const yy = Y + r * (h / rows);
          c.fillStyle = '#6a4a30';
          c.fillRect(X + p, yy + h / rows - Math.max(1, T * 0.06), w - 2 * p, Math.max(1, T * 0.06));
          for (let i = 0; i < n; i++) {
            const tall = T * (0.26 + ((i * 7 + r * 3 + t.x) % 3) * 0.04);
            c.fillStyle = ['#e86a6a', '#7fb3e8', '#f7e19a', '#9ccf8f', '#c8b8ff'][(i + r + t.x) % 5];
            c.fillRect(X + 2 * p + i * (bw + gap), yy + h / rows - Math.max(1, T * 0.06) - tall, bw, tall);
          }
        }
        break;
      }
      case 'futon':
        shp('#f4f1ea', () => c.rect(X + p, Y + p, w - 2 * p, h - 2 * p));
        shp('#ffffff', () => c.rect(X + p * 2, Y + p * 2, T * 0.4, h - 4 * p));
        shp('#a8cbe8', () => c.rect(X + p * 2 + T * 0.5, Y + p * 2, w - 4 * p - T * 0.5, h - 4 * p));
        c.fillStyle = '#ffffff';
        for (let i = 0; i < 3; i++) c.fillRect(X + T * 0.8 + i * T * 0.35, Y + h * 0.45, T * 0.12, T * 0.12);
        break;
      case 'kitchen':
        shp('#c8b8a0', () => c.rect(X, Y + h * 0.2, w, h * 0.8));
        shp('#e8e4dc', () => c.rect(X, Y + h * 0.1, w, h * 0.25));
        shp('#3a3a4a', () => c.rect(X + T * 0.15, Y + h * 0.12, T * 0.5, T * 0.2));
        shp('#cfe8ff', () => c.rect(X + T * 1.15, Y + h * 0.12, T * 0.6, T * 0.2));
        shp('#8a8a9a', () => c.rect(X + T * 0.2, Y - T * 0.15, T * 0.4, T * 0.3));
        break;
      case 'oldtbed':
        shp('#b08a6a', () => c.rect(X + p, Y + h * 0.3, w - 2 * p, h * 0.55));
        shp('#f4f1ea', () => c.rect(X + p, Y + h * 0.15, w - 2 * p, h * 0.5));
        c.fillStyle = '#e0d8c8';
        c.fillRect(X + w * 0.3, Y + h * 0.15, T * 0.1, h * 0.5);
        c.fillRect(X + w * 0.65, Y + h * 0.15, T * 0.1, h * 0.5);
        break;
      case 'photo':
        shp('#a87a4a', () => c.rect(X + T * 0.2, Y + T * 0.45, T * 0.6, T * 0.5));
        shp('#fff6e0', () => c.rect(X + T * 0.28, Y + T * 0.53, T * 0.44, T * 0.34));
        c.fillStyle = '#5a4060'; c.fillRect(X + T * 0.34, Y + T * 0.62, T * 0.12, T * 0.12);
        c.fillStyle = '#2f2a3a'; c.fillRect(X + T * 0.5, Y + T * 0.68, T * 0.1, T * 0.1);
        c.fillStyle = '#d9d9e3'; c.fillRect(X + T * 0.6, Y + T * 0.58, T * 0.1, T * 0.14);
        break;
      case 'table':
        shp('#c89868', () => c.roundRect(X + p, Y + h * 0.2, w - 2 * p, h * 0.6, T * 0.15));
        break;
      case 'plant':
        shp('#c86a4a', () => c.roundRect(X + T * 0.3, Y + T * 0.55, T * 0.4, T * 0.4, T * 0.06));
        shp('#8fd18f', () => c.arc(X + T / 2, Y + T * 0.38, T * 0.3, 0, Math.PI * 2));
        break;
      case 'rug':
        shp('#e8a0b0', () => c.roundRect(X + p, Y + p, w - 2 * p, h - 2 * p, T * 0.2));
        break;
      case 'mat':
        shp('#dfe2a8', () => c.rect(X, Y, w, h));
        c.strokeStyle = 'rgba(80,90,40,0.4)';
        for (let i = 1; i < w / T; i++) { c.beginPath(); c.moveTo(X + i * T, Y); c.lineTo(X + i * T, Y + h); c.stroke(); }
        break;
      case 'stool':
        shp('#c86a6a', () => c.arc(X + T / 2, Y + T / 2, T * 0.25, 0, Math.PI * 2));
        break;
      case 'stairs':
        shp('#c8a070', () => c.rect(X + p, Y, w - 2 * p, h));
        for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(X + p, Y + (h * i) / 5); c.lineTo(X + w - p, Y + (h * i) / 5); c.stroke(); }
        break;
      case 'bath':
        shp('#a9d8f2', () => c.roundRect(X + p, Y + p, w - 2 * p, h - 2 * p, T * 0.4));
        c.strokeStyle = 'rgba(255,255,255,0.8)';
        for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(X + w * (0.25 + i * 0.25), Y + h * 0.35, T * 0.15, Math.PI, Math.PI * 2); c.stroke(); }
        break;
      case 'sofa':
        shp('#a8cbe8', () => c.roundRect(X + p, Y + h * 0.15, w - 2 * p, h * 0.75, T * 0.2));
        shp('#c8e0f4', () => c.roundRect(X + p * 3, Y + h * 0.4, w - 6 * p, h * 0.4, T * 0.1));
        break;
      case 'crate':
        shp('#d8b48a', () => c.rect(X + p, Y + p, w - 2 * p, h - 2 * p));
        c.beginPath(); c.moveTo(X + p, Y + p); c.lineTo(X + w - p, Y + h - p); c.stroke();
        break;
      case 'window':
        shp('#cfe8ff', () => c.roundRect(X + p * 2, Y + T * 0.4, w - 4 * p, T * 1.1, T * 0.08));
        c.beginPath(); c.moveTo(X + w / 2, Y + T * 0.4); c.lineTo(X + w / 2, Y + T * 1.5); c.stroke();
        break;
      case 'scroll':
        shp('#fffaf0', () => c.rect(X + T * 0.25, Y + T * 0.25, T * 0.5, T * 1.4));
        c.fillStyle = LINE; c.font = `bold ${Math.round(T * 0.4)}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(t.x < 5 ? '心' : '技', X + T / 2, Y + T * 0.95);
        break;
      case 'bottles':
        shp('#8a6040', () => c.rect(X, Y + T * 1.2, w, T * 0.12));
        for (let i = 0; i < w / (T * 0.4); i++) {
          c.fillStyle = ['#9ccf8f', '#e8a85a', '#c8b8ff', '#e86a6a'][i % 4];
          c.fillRect(X + i * T * 0.4 + T * 0.1, Y + T * 0.7, T * 0.2, T * 0.5);
        }
        break;
      case 'board':
        shp('#d8b48a', () => c.rect(X + p, Y + T * 0.35, w - 2 * p, T * 1.2));
        for (let i = 0; i < 3; i++) { c.fillStyle = '#fff'; c.fillRect(X + p * 2 + i * (w / 3.4), Y + T * 0.5, w / 4, T * 0.5); }
        break;
      case 'curtain':
        shp('#d8eaf0', () => c.rect(X + T * 0.3, Y, T * 0.4, h));
        break;
      case 'sign':
        shp('#c8a070', () => c.rect(X + T * 0.45, Y + T * 0.5, T * 0.1, T * 0.45));
        shp('#fffaf0', () => c.roundRect(X + T * 0.1, Y + T * 0.1, T * 0.8, T * 0.45, T * 0.06));
        break;
    }
  }

  // 病院の ベッドの 母さん
  function momHospitalTalk() {
    const s = S();
    G.passTime(20);
    const L = [];
    if (s.home.tier === 5) {
      L.push(['hero', '母さん。家を買ったんだ。…一緒に帰ろう。']);
      L.push(['mom', '……本当に？ あんたが？']);
      L.push(['mom', '…立派になったね。うん、帰ろう。']);
      L.push({ fn: () => { s.mom = 'myhouse'; G.save(); } });
      L.push(['sys', `母さんが退院した。${esc(townDef(s.home.town).name)}のわが家で一緒に暮らせるようになった！`]);
      return talk(L, () => { staticLayer = null; enterRoom(M.room.b, { quiet: true }); });
    }
    // 話すたびに 1行目から 順番に。最後の 行まで 行ったら そこで 止まる（洞窟の 住人 HOME_FOLKS と 同じ）。
    // 進み具合は セーブの flags.momHosp（古い セーブに 無ければ 0＝1行目から）
    const n = s.flags.momHosp || 0;
    s.flags.momHosp = n + 1;
    G.save();
    L.push(['mom', ST.MOM_HOSPITAL[Math.min(n, ST.MOM_HOSPITAL.length - 1)]]);
    talk(L);
  }

  // ================= 住民 =================
  function npcLook(id) { return ST.LOOKS[id]; }
  // 田舎の 村では 夜（21時〜6時）は みんな 家で 寝ている。外に いるのは つきまとう人と 猫だけ（スナックの 客は 店の 中）
  const stayOutAtNight = (id) => !!ST.FOLLOW[id] || id === 'mike';
  const ruralNight = (town) => {
    if (!town || town.theme !== 'rural') return false;
    const h = G.hourNow() % 24;
    return h >= 21 || h < 6;
  };
  let npcNight = null; // 今の 住民が「夜の 顔ぶれ」か
  // 時刻が 夜に なった／朝に なったら 住民を 出し直す（歩いている 最中でも）
  function syncNight() {
    if (!M || M.room || !M.town || ruralNight(M.town) === npcNight) return;
    spawnNpcs(M.town);
    NPCS = NPCS.filter((n) => !(n.x === P.x && n.y === P.y));
  }
  function spawnNpcs(town) {
    NPCS = [];
    npcNight = ruralNight(town);
    const free = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const c = M.grid[y][x];
      if (!c.solid && !c.spot && c.g !== 'road') free.push({ x, y });
    }
    const r = Chara.rng(Chara.hash(town.id + 'npc'));
    const take = () => free.splice(Math.floor(r() * free.length), 1)[0];
    const put = (o, at) => {
      // 素材の 地図では 決まった 場所に 立つ（地下座敷の 家の となり など）
      let p = null;
      if (at && M.atlas) { const k = free.findIndex((f) => f.x === at[0] && f.y === at[1]); if (k >= 0) p = free.splice(k, 1)[0]; }
      p = p || take();
      NPCS.push({ ...o, x: p.x, y: p.y, px: p.x, py: p.y, home: { ...p }, dir: 'down', next: 1 + r() * 3 });
    };
    const npcAt = (M.atlas && MAPS[town.id] && MAPS[town.id].npcAt) || {};
    (town.npcs || []).forEach((id) => {
      if (followAway(id)) return; // 注意された つきまとう人は しばらく 来ない
      if (ST.NPC_WHEN[id] && !ST.NPC_WHEN[id](S())) return;
      if (npcNight && !stayOutAtNight(id)) return;
      put({ id, name: ST.NAMES[id], look: ST.LOOKS[id], story: true }, npcAt[id]);
    });
    if (!npcNight) (ST.FOLKS[town.id] || []).forEach((f, i) => put({ id: `${town.id}_folk${i}`, name: f.name, look: f.look, story: false, folk: f }, f.at));
  }

  function updateNpcs(dt) {
    NPCS.forEach((n) => {
      n.px += (n.x - n.px) * Math.min(1, dt * 8);
      n.py += (n.y - n.py) * Math.min(1, dt * 8);
      if (busy || n.fixed) return;
      const fw = ST.FOLLOW[n.id];
      if (fw) { followStep(n, fw.target, dt); return; }
      n.next -= dt;
      if (n.next > 0) return;
      n.next = 1.5 + Math.random() * 3;
      const d = [[0, 1, 'down'], [0, -1, 'up'], [1, 0, 'right'], [-1, 0, 'left']][Math.floor(Math.random() * 4)];
      const nx = n.x + d[0];
      const ny = n.y + d[1];
      n.dir = d[2];
      if (Math.abs(nx - n.home.x) > 2 || Math.abs(ny - n.home.y) > 2) return;
      if (solidAt(nx, ny) || M.grid[ny][nx].spot || (P.x === nx && P.y === ny) || (P.path.some((p) => p.x === nx && p.y === ny))) return;
      n.x = nx;
      n.y = ny;
    });
  }

  // 注意された つきまとう人が まだ いない 期間か。過ぎたら 戻ってくる（戻ったことを genRelapsed などに 記録）
  function followAway(id) {
    const fw = ST.FOLLOW[id];
    if (!fw) return false;
    const s = S();
    // 前の 版の 記録：注意済みで 日付が 無ければ 今日 注意した ことに する
    if (fw.end && s.flags[fw.end] != null) return true; // 交番に 相談して 終わった
    if (id === 'gen' && s.flags.stalkerWarned && s.flags[fw.away] == null) s.flags[fw.away] = s.day;
    const d = s.flags[fw.away];
    if (d == null) return false;
    if (s.day < d + fw.days) return true;
    s.flags[id + 'Relapsed'] = true;
    return false;
  }

  // 同じ 町に 戻ったときは 住民を 作り直さないので、つきまとう人が いる／いないを ここで 合わせる
  function syncFollowers(town) {
    (town.npcs || []).forEach((id) => {
      if (!ST.FOLLOW[id]) return;
      const has = NPCS.some((n) => n.id === id);
      if (followAway(id)) { if (has) NPCS = NPCS.filter((n) => n.id !== id); return; }
      if (has) return;
      const tg = NPCS.find((n) => n.id === ST.FOLLOW[id].target);
      const at = M.atlas && MAPS[town.id] && MAPS[town.id].npcAt && MAPS[town.id].npcAt[id];
      const cand = [];
      if (at) cand.push({ x: at[0], y: at[1] });
      if (tg) [[0, 2], [0, -2], [2, 0], [-2, 0], [1, 1], [-1, 1]].forEach(([dx, dy]) => cand.push({ x: tg.x + dx, y: tg.y + dy }));
      const p = cand.find((c) => M.grid[c.y] && M.grid[c.y][c.x] && !solidAt(c.x, c.y) && !M.grid[c.y][c.x].spot && !NPCS.some((n) => n.x === c.x && n.y === c.y));
      if (!p) return;
      NPCS.push({ id, name: ST.NAMES[id], look: ST.LOOKS[id], story: true, x: p.x, y: p.y, px: p.x, py: p.y, home: { ...p }, dir: 'down', next: 1 });
    });
  }

  // つきまとう 人：相手の 2マス 後ろくらいを 保って ついて 歩く
  function followStep(n, targetId, dt) {
    n.next -= dt;
    if (n.next > 0) return;
    n.next = 0.6 + Math.random() * 0.5;
    const t = NPCS.find((m) => m.id === targetId);
    if (!t) return;
    const dx = t.x - n.x;
    const dy = t.y - n.y;
    n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    if (Math.abs(dx) + Math.abs(dy) <= 2) return;
    const tries = Math.abs(dx) > Math.abs(dy) ? [[Math.sign(dx), 0], [0, Math.sign(dy)]] : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
    for (const [sx, sy] of tries) {
      if (!sx && !sy) continue;
      const nx = n.x + sx;
      const ny = n.y + sy;
      if (solidAt(nx, ny) || M.grid[ny][nx].spot || (P.x === nx && P.y === ny)) continue;
      n.x = nx;
      n.y = ny;
      return;
    }
  }

  // ================= 移動 =================
  function findPath(sx, sy, tx, ty, allowEndSolid) {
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
        if (prev.has(k)) continue;
        const end = nx === tx && ny === ty;
        if (solidAt(nx, ny) && !(end && allowEndSolid)) continue;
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

  function walkTo(tx, ty, then) {
    const path = findPath(P.x, P.y, tx, ty, false);
    if (!path) return false;
    P.path = path;
    P.then = then || null;
    return true;
  }

  // 話しかける相手の隣まで歩く
  function walkNextTo(x, y, then) {
    const opts = [[0, 1], [0, -1], [1, 0], [-1, 0]]
      .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
      .filter((p) => !solidAt(p.x, p.y) || (p.x === P.x && p.y === P.y));
    if (opts.some((p) => p.x === P.x && p.y === P.y)) { then(); return true; }
    let best = null;
    opts.forEach((o) => {
      const path = findPath(P.x, P.y, o.x, o.y, false);
      if (path && (!best || path.length < best.length)) best = path;
    });
    if (!best) return false;
    P.path = best;
    P.then = then;
    return true;
  }

  function faceTo(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  // コントローラーで 1マス 進む（ふさがっていたら 向きだけ 変える）
  const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function stepDir(d) {
    const [dx, dy] = STEP[d];
    P.dir = d;
    if (!solidAt(P.x + dx, P.y + dy)) P.path = [{ x: P.x + dx, y: P.y + dy }];
  }

  function updatePlayer(dt) {
    if (!P.path.length) {
      // 押し続けている 間は 止まらずに 次の マスへ（ここで 一瞬 立ち絵に 戻ると 足の 動きが 乱れる）
      if (Pad.held) stepDir(Pad.held);
      if (!P.path.length) { P.moving = false; return; }
    }
    P.moving = true;
    const t = P.path[0];
    // 動いた住民とぶつかる → 道を引き直す
    if (NPCS.some((n) => n.x === t.x && n.y === t.y)) {
      const goal = P.path[P.path.length - 1];
      const np = findPath(P.x, P.y, goal.x, goal.y, false);
      if (!np) { P.path = []; return; }
      P.path = np;
      return;
    }
    P.dir = faceTo(P, t);
    const sp = 5.5 * dt;
    const dx = t.x - P.px;
    const dy = t.y - P.py;
    const d = Math.hypot(dx, dy);
    P.anim += dt * 8;
    if (d <= sp) {
      P.px = t.x;
      P.py = t.y;
      P.x = t.x;
      P.y = t.y;
      P.path.shift();
      G.passTime(1);
      if (G.hourNow() >= 24) { P.path = []; return collapse(); }
      if (!P.path.length) arrived();
    } else {
      P.px += (dx / d) * sp;
      P.py += (dy / d) * sp;
    }
  }

  function arrived() {
    const then = P.then;
    P.then = null;
    if (then) return then();
    const c = M.grid[P.y][P.x];
    // 扉と 町の出口は 踏むだけで 反応。ベンチ・テントは A ボタンで
    if (c.spot === 'door') {
      const b = M.blds.find((b) => b.door.x === P.x && b.door.y === P.y);
      if (b) enterBuilding(b);
    } else if (c.spot === 'gate') spotAction(c.spot);
    else if (c.spot === 'exit') exitRoom();
  }

  // A ボタン：向いている 人と 話す／建物に 入る、足元の ベンチ・テントを 調べる
  function pressA() {
    if (busy || P.path.length) return;
    const [dx, dy] = STEP[P.dir] || [0, 1];
    const fx = P.x + dx;
    const fy = P.y + dy;
    if (M.room) return roomA(fx, fy, dx, dy);
    const npc = NPCS.find((n) => n.x === fx && n.y === fy);
    if (npc) { npc.dir = faceTo(npc, P); return talkNpc(npc); }
    const here = M.grid[P.y][P.x];
    if (here.spot === 'bench' || here.spot === 'tent') return spotAction(here.spot);
    const c = M.grid[fy] && M.grid[fy][fx];
    if (c && c.bld && c.bld.post && c.bld.post.x === fx && c.bld.post.y === fy) return mailbox(c.bld);
    if (c && c.bld) return c.bld.type === 'minka' ? minkaTalk() : enterBuilding(c.bld);
    if (c && (c.spot === 'bench' || c.spot === 'tent')) return spotAction(c.spot);
  }

  // ================= 描画 =================
  // 下絵は 1マス 16ドットで 描き、表示するときに ドットのまま 拡大する（RPGツクール風）
  const PIX = 16;
  let LABELS = [];
  function drawStatic() {
    // 古い下絵は すぐ 捨てる（スマホの メモリ対策）
    if (staticLayer) { staticLayer.width = 0; staticLayer.height = 0; }
    staticLayer = document.createElement('canvas');
    const realT = T;
    T = PIX;
    LABELS = [];
    staticLayer.width = W * T;
    staticLayer.height = H * T;
    const c = staticLayer.getContext('2d');
    if (upperLayer) { upperLayer.width = 0; upperLayer.height = 0; upperLayer = null; }
    // 買った 素材の 絵は もともと ドット絵なので、にじみ取りは しない
    if (M.atlas || (M.room && M.room.def.atlas)) {
      try { if (M.room) drawArtRoom(c); else drawArtTown(c); } finally { T = realT; }
      return;
    }
    const pal = Chara.paletteCtx(c);
    try { drawStaticAt(c); } finally { T = realT; }
    Chara.pixelize(staticLayer, pal);
  }

  // ---------- 買った 素材で 描く 町 ----------
  // 下絵は 2枚：地面と 物の 足元（人より 下）、物の 上の 部分（人より 上。木の 葉や 屋根の 奥に 人が 隠れる）
  let upperLayer = null;
  function drawArtTown(c) {
    const P16 = 16;
    upperLayer = document.createElement('canvas');
    upperLayer.width = W * P16;
    upperLayer.height = H * P16;
    const u = upperLayer.getContext('2d');
    c.imageSmoothingEnabled = false;
    u.imageSmoothingEnabled = false;
    const rnd = Chara.rng(Chara.hash(M.town.id + 'ground'));
    const road = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? false : M.grid[y][x].g === 'road';
    // 草の マス：村は 道 以外 ぜんぶ、町は 植えこみ・公園・木の 根元だけ
    const town = M.ground === 'town' && Art.f.pave;
    const grassy = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? true : town ? !!M.grid[y][x].green : !road(x, y));
    // 下地：村は 土（Sprout Lands。道に なる）、町は 道が アスファルト・ほかは 石畳
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = rnd() < 0.75 ? 0 : Math.floor(rnd() * 5);
      if (town) Art.draw(c, road(x, y) ? 'asphalt' : 'pave', x * P16, y * P16);
      else Art.draw(c, 'soil', x * P16, y * P16, v * 16, 5 * 16, 16, 16);
    }
    // 草：ふちは 4つの 角ごとに となりを 見て 選ぶ
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!grassy(x, y)) continue;
      const vr = rnd();
      const base = vr < 0.6 ? [0, 5] : [Math.floor(rnd() * 6), 5 + (rnd() < 0.5 ? 0 : 1)];
      for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
        const dx = qx ? 1 : -1;
        const dy = qy ? 1 : -1;
        const h = grassy(x + dx, y);
        const v = grassy(x, y + dy);
        const d = grassy(x + dx, y + dy);
        let tx;
        let ty;
        if (h && v && d) [tx, ty] = base;
        else if (h && v) [tx, ty] = [8, 4];
        else if (!h && !v) [tx, ty] = [qx ? 2 : 0, qy ? 2 : 0];
        else if (!h) [tx, ty] = [qx ? 2 : 0, 1];
        else [tx, ty] = [1, qy ? 2 : 0];
        Art.draw(c, 'grass', x * P16 + qx * 8, y * P16 + qy * 8, tx * 16 + qx * 8, ty * 16 + qy * 8, 8, 8);
      }
    }
    // 物：足元の 1マス分は 下絵、それより 上は 上の 下絵へ
    const obj = (name, X, Y, sx = 0, sy = 0, sw, sh) => {
      const fr = Art.f[name];
      sw = sw === undefined ? fr[2] : sw;
      sh = sh === undefined ? fr[3] : sh;
      const cut = Math.max(0, sh - 16);
      if (cut) Art.draw(u, name, X, Y, sx, sy, sw, cut);
      Art.draw(c, name, X, Y + cut, sx, sy + cut, sw, sh - cut);
    };
    const items = [];
    // 建物は 裏に 回れないので 全部 人より 下に 描く（上の 段を 人の 上に 描くと、扉の 前で 頭に かぶさる）
    M.blds.forEach((b) => items.push({ y: b.y + b.h, draw: () => Art.draw(c, b.img, b.x * P16, b.y * P16) }));
    M.deco.forEach((d) => {
      if (d.k === 'tree') items.push({ y: d.y + 3, draw: () => obj('trees', d.x * P16, d.y * P16, 9 * 16, 3 * 16, 48, 48) });
      else if (d.k === 'tree2') items.push({ y: d.y + 2, draw: () => obj('trees', d.x * P16, d.y * P16, 1 * 16, 0, 32, 32) });
      else if (d.k === 'bush') items.push({ y: d.y + 1, draw: () => Art.draw(c, 'trees', d.x * P16, d.y * P16, 0, 3 * 16, 16, 16) });
      else if (d.k === 'prop' && Art.f[d.img]) { const f = Art.f[d.img]; items.push({ y: d.y + 1, draw: () => obj(d.img, d.x * P16 + Math.round((16 - f[2]) / 2), (d.y + 1) * P16 - f[3]) }); }
    });
    if (Art.f.bench) { const bf = Art.f.bench; items.push({ y: M.spots.bench[1] + 1, draw: () => obj('bench', M.spots.bench[0] * P16 + Math.round((16 - bf[2]) / 2), (M.spots.bench[1] + 1) * P16 - bf[3]) }); }
    items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
    // 看板（文字は 画面の 大きさで 上から 描く）
    M.blds.forEach((b) => {
      const lab = labelFor(b);
      if (!lab) return;
      const shabby = M.town.shabby && !lab.startsWith('★') && (b.type !== 'mom' || S().evicted);
      LABELS.push({ text: lab, x: b.door.x + 0.5, y: b.door.y - 1.4, shabby, big: true });
    });
    const g0 = M.spots.gate[0];
    LABELS.push({ text: '▼ 町の外へ', x: g0[0] + 1, y: g0[1] - 0.6, bg: '#ffe8a8' });
  }

  // ---------- 買った 素材で 描く 部屋 ----------
  function drawArtRoom(c) {
    const def = M.room.def;
    const P16 = 16;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#1e1828';
    c.fillRect(0, 0, W * P16, H * P16);
    for (let x = OX + 1; x < OX + RW - 1; x++) Art.draw(c, def.wallArt, x * P16, OY * P16);
    const big = Art.f[def.floorArt] && Art.f[def.floorArt][2] >= 32;
    const floorAt = (x, y) => Art.draw(c, def.floorArt, x * P16, y * P16, big ? (x % 2) * 16 : 0, big ? (y % 2) * 16 : 0, 16, 16);
    for (let y = OY + 2; y < OY + RH - 1; y++) for (let x = OX + 1; x < OX + RW - 1; x++) floorAt(x, y);
    floorAt(EXIT.x, EXIT.y);
    // 部屋の ふち
    c.fillStyle = '#3a2e3e';
    c.fillRect((OX + 1) * P16 - 2, OY * P16, 2, (RH - 1) * P16);
    c.fillRect((OX + RW - 1) * P16, OY * P16, 2, (RH - 1) * P16);
    c.fillRect((OX + 1) * P16 - 2, (OY + RH - 1) * P16, (EXIT.x - OX - 1) * P16 + 2, 2);
    c.fillRect((EXIT.x + 1) * P16, (OY + RH - 1) * P16, (OX + RW - 2 - EXIT.x) * P16 + 2, 2);
    // 壁の 飾りだけ 下絵に。ほかの 家具は 人と いっしょに 奥から 描く（カウンターの 奥の 店員が 手前に 見えないように）
    def.items.filter((t) => t.walk).forEach((t) => drawArtItem(c, t, 1));
  }
  // 家具を 1つ 描く。k：1ドットの 大きさ（下絵は 1、画面は T/16）
  function drawArtItem(c, t, k) {
    const fr = Art.f[t.img];
    if (!fr) return;
    const X = (OX + t.x) * 16 + Math.round((t.w * 16 - fr[2]) / 2);
    const Y = (OY + t.y + t.h) * 16 - fr[3] + (t.dy || 0);
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(Art.img, fr[0], fr[1], fr[2], fr[3], X * k, Y * k, fr[2] * k, fr[3] * k);
    if (t.look) {
      // ふとんで 寝ている 人の 頭
      const sp = Chara.sprite(t.look, 'down', 0);
      c.drawImage(sp, 0, 2, 16, 13, (X + Math.round((fr[2] - 16) / 2)) * k, (Y + 1 + (t.headDy || 0)) * k, 16 * k, 13 * k);
    }
    c.restore();
  }
  function drawStaticAt(c) {
    if (M.room) { drawRoom(c, 1); return; }
    const th = THEME[M.town.theme];
    const lw = 1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const g = M.grid[y][x];
        const X = x * T;
        const Y = y * T;
        c.fillStyle = g.g === 'road' ? th.road : g.g === 'water' ? '#a9d8f2' : th[g.g];
        c.fillRect(X, Y, T + 0.5, T + 0.5);
        if (g.g === 'road' && M.town.theme === 'city') {
          c.strokeStyle = 'rgba(80,80,120,0.12)';
          c.lineWidth = 1;
          c.strokeRect(X + 1, Y + 1, T - 2, T - 2);
        }
        if (g.g === 'water') {
          c.strokeStyle = 'rgba(255,255,255,0.7)';
          c.lineWidth = lw * 0.8;
          c.beginPath();
          c.moveTo(X + T * 0.2, Y + T * 0.5);
          c.quadraticCurveTo(X + T * 0.35, Y + T * 0.35, X + T * 0.5, Y + T * 0.5);
          c.stroke();
        }
        if (g.g !== 'road' && g.g !== 'water' && (x * 7 + y * 13) % 5 === 0) {
          c.strokeStyle = 'rgba(90,140,80,0.35)';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(X + T * 0.3, Y + T * 0.6); c.lineTo(X + T * 0.33, Y + T * 0.45);
          c.moveTo(X + T * 0.38, Y + T * 0.6); c.lineTo(X + T * 0.42, Y + T * 0.48);
          c.stroke();
        }
      }
    // 飾り
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const d = M.grid[y][x].deco;
        if (!d) continue;
        const X = x * T;
        const Y = y * T;
        const shp = (fill, fn) => { c.beginPath(); fn(); c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = LINE; c.stroke(); };
        if (d === 'tree') {
          shp('#b08a6a', () => c.rect(X + T * 0.42, Y + T * 0.55, T * 0.16, T * 0.4));
          shp((x + y) % 3 ? '#9ed39a' : '#8cc99a', () => c.arc(X + T / 2, Y + T * 0.42, T * 0.42, 0, Math.PI * 2));
          c.fillStyle = 'rgba(255,255,255,0.35)';
          c.beginPath(); c.arc(X + T * 0.36, Y + T * 0.3, T * 0.1, 0, Math.PI * 2); c.fill();
        } else if (d === 'hedge') {
          shp('#9ed39a', () => c.roundRect(X + 2, Y + T * 0.2, T - 4, T * 0.7, T * 0.25));
        } else if (d === 'fence') {
          shp('#d8b48a', () => { c.rect(X + T * 0.1, Y + T * 0.3, T * 0.15, T * 0.6); c.rect(X + T * 0.75, Y + T * 0.3, T * 0.15, T * 0.6); });
          shp('#e8c49a', () => c.rect(X, Y + T * 0.45, T, T * 0.15));
        } else if (d === 'flower') {
          const cols = ['#ffb3c7', '#fff1a8', '#c8b8ff', '#ffffff'];
          for (let i = 0; i < 3; i++) {
            c.fillStyle = cols[(x + y + i) % 4];
            c.beginPath();
            c.arc(X + T * (0.25 + i * 0.22), Y + T * (0.4 + (i % 2) * 0.25), T * 0.07, 0, Math.PI * 2);
            c.fill();
          }
        } else if (d === 'crop') {
          c.fillStyle = '#d8b88a';
          c.fillRect(X, Y, T, T);
          shp('#8fd18f', () => { c.ellipse(X + T * 0.3, Y + T * 0.45, T * 0.12, T * 0.2, -0.4, 0, Math.PI * 2); });
          shp('#8fd18f', () => { c.ellipse(X + T * 0.7, Y + T * 0.55, T * 0.12, T * 0.2, 0.4, 0, Math.PI * 2); });
        } else if (d === 'lamp') {
          shp('#6a6a8a', () => c.rect(X + T * 0.45, Y + T * 0.3, T * 0.1, T * 0.6));
          shp('#fff1a8', () => c.arc(X + T / 2, Y + T * 0.25, T * 0.15, 0, Math.PI * 2));
        } else if (d === 'crate') {
          shp('#d8b48a', () => c.rect(X + T * 0.1, Y + T * 0.2, T * 0.8, T * 0.7));
          c.beginPath(); c.moveTo(X + T * 0.1, Y + T * 0.2); c.lineTo(X + T * 0.9, Y + T * 0.9); c.stroke();
        } else if (d === 'bench') {
          shp('#d8a878', () => c.roundRect(X + T * 0.08, Y + T * 0.45, T * 0.84, T * 0.22, T * 0.06));
          shp('#c89868', () => c.roundRect(X + T * 0.08, Y + T * 0.2, T * 0.84, T * 0.16, T * 0.06));
        }
      }
    // 門・乗り場
    const label = (text, x, y, bg, shabby) => LABELS.push({ text, x: x / T, y: y / T, bg, shabby });
    c.fillStyle = 'rgba(60,40,90,0.55)';
    c.fillRect(11 * T, (H - 1) * T, 2 * T, T);
    label('▼ 町の外へ', 12 * T, (H - 1.5) * T, '#ffe8a8');
    // 建物
    M.blds.forEach((b) => {
      const def = BUILDING[b.type];
      const X = b.x * T + T * 0.1;
      const Y = b.y * T;
      const bw = b.w * T - T * 0.2;
      const bh = b.h * T;
      const roofH = bh * 0.42;
      c.lineWidth = lw;
      c.strokeStyle = LINE;
      // 影
      c.fillStyle = 'rgba(40,30,60,0.15)';
      c.fillRect(X + T * 0.15, Y + bh - T * 0.1, bw, T * 0.25);
      // 壁
      c.beginPath();
      c.rect(X + T * 0.15, Y + roofH - T * 0.1, bw - T * 0.3, bh - roofH + T * 0.05);
      c.fillStyle = def.wall;
      c.fill();
      c.stroke();
      // 屋根
      c.beginPath();
      if (M.town.theme === 'city' || M.town.theme === 'shitamachi') {
        c.roundRect(X, Y + T * 0.2, bw, roofH, T * 0.12);
      } else {
        c.moveTo(X - T * 0.05, Y + roofH);
        c.lineTo(X + T * 0.4, Y + T * 0.15);
        c.lineTo(X + bw - T * 0.4, Y + T * 0.15);
        c.lineTo(X + bw + T * 0.05, Y + roofH);
        c.closePath();
      }
      c.fillStyle = def.roof;
      c.fill();
      c.stroke();
      // 窓
      [[0.22], [0.78]].forEach(([fx]) => {
        c.beginPath();
        c.roundRect(X + bw * fx - T * 0.25, Y + roofH + T * 0.35, T * 0.5, T * 0.45, T * 0.08);
        c.fillStyle = '#cfe8ff';
        c.fill();
        c.stroke();
      });
      // 扉
      if (b.type !== 'minka') {
        const dx = b.door.x * T;
        c.beginPath();
        c.roundRect(dx + T * 0.22, Y + bh - T * 0.85, T * 0.56, T * 0.85, [T * 0.25, T * 0.25, 0, 0]);
        c.fillStyle = '#b07a58';
        c.fill();
        c.stroke();
      }
      const lab = labelFor(b);
      const shabby = M.town.shabby && !lab.startsWith('★') && (b.type !== 'mom' || S().evicted);
      if (lab) label(lab, X + bw / 2, Y + roofH * 0.62, null, shabby);
    });
  }

  function labelFor(b) {
    const s = S();
    const home = ST.HOMES[s.home.tier];
    const mine = s.home.town === M.town.id && home.where === b.type;
    if (mine) return '★わが整体院';
    if (M.town.id === 'genkai') { const g = { shop: '出張カー', realestate: '村長の家', house: '空き家（ただ）' }[b.type]; if (g) return g; }
    if (b.type === 'house') return '空き家（売り物）';
    if (b.type === 'shop' && M.town.id === 'village') return '雑貨屋';
    if (b.type === 'mom' && S().evicted) return '管理物件';
    return BUILDING[b.type].label;
  }

  function resize() {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    // 1ドットが 画面の 整数ピクセルに なる 大きさに そろえる（ドットの 太さが ばらつかない）
    // 素材の 町は 建物が 大きいので 広めに 見せる
    const want = M && M.atlas ? Math.max(22, Math.min(40, r.width / 15)) : Math.max(28, Math.min(48, r.width / 11.5));
    const newT = (Math.max(1, Math.round((want * dpr) / PIX)) * PIX) / dpr;
    if (Math.abs(newT - T) > 0.5 || !staticLayer) {
      T = newT;
      drawStatic();
    }
  }

  function camera() {
    const r = canvas.getBoundingClientRect();
    const vw = r.width;
    const vh = r.height;
    if (M.room) {
      // 画面に 収まる 部屋は まん中に。はみ出す 広い 部屋は 主人公に ついていく（部屋の 外は 見せない）
      const fit = (n0, n, p, v) => (n * T <= v ? (n0 + n / 2) * T - v / 2 : Math.max(n0 * T, Math.min((n0 + n) * T - v, (p + 0.5) * T - v / 2)));
      return { cx: fit(OX, RW, P.px, vw), cy: fit(OY, RH, P.py, vh), vw, vh };
    }
    let cx = (P.px + 0.5) * T - vw / 2;
    let cy = (P.py + 0.5) * T - vh / 2;
    cx = Math.max(0, Math.min(W * T - vw, cx));
    cy = Math.max(0, Math.min(H * T - vh, cy));
    if (W * T < vw) cx = (W * T - vw) / 2;
    if (H * T < vh) cy = (H * T - vh) / 2;
    return { cx, cy, vw, vh };
  }

  function drawFrame(now) {
    if (!canvas || !document.body.contains(canvas)) { raf = 0; return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    // 見張り：会話の箱が 出て いないのに busy が 3秒 続いたら 解く（会話の 途中で 例外が 出て 立ちっぱなしに なった とき）
    if (busy && !DBG.dialogOpen()) {
      if (!busySince) busySince = now;
      else if (now - busySince > 3000) { busy = false; busySince = 0; DBG.log('見張り', 'busyを解いた（町）'); }
    } else busySince = 0;
    if (!busy) updatePlayer(dt);
    syncNight();
    updateNpcs(dt);
    const dpr = canvas.width / canvas.getBoundingClientRect().width;
    const cam = camera();
    const { vw, vh } = cam;
    const cx = Math.round(cam.cx * dpr) / dpr;
    const cy = Math.round(cam.cy * dpr) / dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2a2238';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(staticLayer, cx * (staticLayer.width / (W * T)), cy * (staticLayer.height / (H * T)), vw * (staticLayer.width / (W * T)), vh * (staticLayer.height / (H * T)), 0, 0, vw, vh);
    ctx.translate(-cx, -cy);
    if (!M.atlas) drawLabels();
    // テント
    const s = S();
    if (!M.room && s.home.town === M.town.id && ST.HOMES[s.home.tier].where === 'tent') drawTent(M.spots.tent[0], M.spots.tent[1]);
    // 人（奥から）
    const people = NPCS.map((n) => ({ y: n.py, draw: () => drawNpc(n, now) }));
    people.push({ y: P.py, draw: () => Chara.drawPerson(ctx, ST.LOOKS.hero, (P.px + 0.5) * T, (P.py + 0.92) * T, T * 1.25, P.dir, P.moving ? Math.floor(P.anim) % 4 : 0) });
    if (M.room && M.room.def.atlas) {
      // 家具の 奥行き＝置く マスの いちばん 下の 段。同じ 段なら 人が 手前
      M.room.def.items.filter((t) => !t.walk && t.img).forEach((t) => people.push({ y: t.flat ? OY + t.y - 0.5 : OY + t.y + t.h - 1 - 0.01, draw: () => drawArtItem(ctx, t, T / 16) }));
    }
    { const lit = lampOn(); lampsHere().forEach((l) => people.push({ y: l.y + 0.4, draw: () => drawLamp(ctx, l, lit) })); }
    people.sort((a, b) => a.y - b.y).forEach((p) => p.draw());
    // 素材の 町：木の 葉・屋根を 人の 上に 重ね、看板は いちばん 上
    if (M.atlas && upperLayer) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(upperLayer, 0, 0, W * T, H * T);
      drawLabels();
    }
    if (!M.room) tint(ctx, canvas.width, canvas.height);
    if (lampOn()) drawGlows(ctx);
    const ck = document.getElementById('clock');
    if (ck) ck.textContent = G.clockText();
  }

  // 1フレームで 例外が 出ても 止めない（止めると 画面が 固まって 動けなくなる）。原因は 不具合の 記録に 残る
  function render(now) {
    if (!canvas || !document.body.contains(canvas)) { raf = 0; return; }
    try { drawFrame(now); } catch (e) { DBG.frameError('町', e); }
    raf = requestAnimationFrame(render);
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

  function drawNpc(n, now) {
    const moving = Math.abs(n.px - n.x) + Math.abs(n.py - n.y) > 0.05;
    // lift：カウンターの すぐ 奥の 店員は 少し 上に 描く（天板に 顔が 隠れないように。足元は カウンターで 見えない）
    if (n.bath) {
      // 湯船に つかっている 人：肩から 下は お湯の 中（描かない）。まわりに 波紋
      ctx.save();
      ctx.beginPath();
      ctx.rect((n.px - 0.5) * T, (n.py - 1) * T, T * 2, T * 1.45);
      ctx.clip();
      Chara.drawPerson(ctx, n.look, (n.px + 0.5) * T, (n.py + 0.92) * T, T * 1.25, n.dir, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(179,216,210,0.9)';
      const k = T / 16;
      ctx.fillRect((n.px + 0.5) * T - 7 * k, (n.py + 0.45) * T, 3 * k, k);
      ctx.fillRect((n.px + 0.5) * T + 4 * k, (n.py + 0.45) * T, 3 * k, k);
    } else Chara.drawPerson(ctx, n.look, (n.px + 0.5) * T, (n.py + 0.92) * T - (n.lift || 0) * T / 16, T * 1.25, n.dir, moving ? Math.floor(now / 150) % 4 : 0);
    // クエストや お礼がある人には「！」
    const mark = n.story ? npcMark(n.id) : '';
    if (mark) {
      const x = (n.px + 0.5) * T;
      const y = (n.py - 0.55) * T + Math.sin(now / 250) * T * 0.06;
      ctx.font = `${Math.round(T * 0.45)}px "DotGothic16", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(mark, x, y);
      ctx.fillStyle = mark === '！' ? '#ff7b54' : '#5aa0ff';
      ctx.fillText(mark, x, y);
    }
  }

  // テント（ドット絵）
  const tentCache = {};
  function drawTent(x, y) {
    const col = S().home.tier >= 2 ? '#ffd3e2' : '#f7e19a';
    if (!tentCache[col]) {
      const W = 34;
      const Hh = 26;
      const g = [];
      for (let j = 0; j < Hh; j++) {
        g.push(new Array(W).fill(null));
        const half = 1 + j * 0.62;
        for (let i = 0; i < W; i++) {
          const dx = Math.abs(i + 0.5 - W / 2);
          if (j >= 1 && dx <= half) g[j][i] = dx <= j * 0.2 && j > 8 ? '#6a5a7a' : dx > half - 2 ? Chara.tone(col, 0.85) : col;
        }
      }
      tentCache[col] = Chara.paint(Chara.outline(g, W, Hh, false));
    }
    Chara.drawPixels(ctx, tentCache[col], (x + 0.5) * T, (y + 0.95) * T, T / 16);
  }

  // ================= 入力 =================
  // ================= 会話 =================
  const portraitCache = {};
  function portraitOf(who, mood) {
    const key = (typeof who === 'string' ? who : who.name) + (mood || '');
    if (!portraitCache[key]) {
      const look = typeof who === 'string' ? ST.LOOKS[who] : who.look;
      portraitCache[key] = Chara.portrait(look, 88, mood).toDataURL();
    }
    return portraitCache[key];
  }
  // lines: [ [who, text, mood?] | { choices: [[label, fn], ...] } | { fn } ]
  function talk(lines, done) {
    busy = true;
    DBG.log('会話', String((lines[0] && lines[0][1]) || (lines[0] && lines[0].choices ? '選択肢' : '')).replace(/<[^>]+>/g, '').slice(0, 24));
    const box = document.getElementById('dialog');
    let i = 0;
    // A ボタンを 押した 指を はなした ときの クリックが 会話の 枠に 落ちて、すぐ 閉じてしまう。
    // 枠の 上で 押しはじめた タップだけ 受けつける（A・Enter からの click() は そのまま 通す）
    let armed = false;
    box.onpointerdown = () => { armed = true; };
    const ok = (e) => !e.isTrusted || armed;
    const finish = () => {
      box.classList.remove('show');
      box.innerHTML = '';
      box.onclick = null;
      box.onpointerdown = null;
      busy = false;
      if (done) done();
    };
    const show = () => {
      try { showLine(); } catch (e) {
        // 会話の 途中で 例外が 出たら、会話を 打ち切って 動けるように 戻す（busy が 立ちっぱなしだと 固まる）
        DBG.frameError('会話', e);
        DBG.log('err', '会話を打ち切った：' + (lines[i] && lines[i].choices ? '選択肢' : (lines[i] && lines[i].fn ? 'fn' : '文')));
        box.classList.remove('show'); box.innerHTML = ''; box.onclick = null; box.onpointerdown = null;
        busy = false;
      }
    };
    const showLine = () => {
      while (i < lines.length && lines[i].fn) { lines[i].fn(); i++; }
      if (i >= lines.length) return finish();
      const ln = lines[i];
      box.classList.add('show');
      if (ln.choices) {
        // text: 選択肢の上に出す文（クイズの問題など）。plain: 1つ目を目立たせない
        box.innerHTML = `${ln.text ? `<div class="dlg sys dlg-q"><div class="dlg-body"><div class="dlg-text">${ln.text}</div></div></div>` : ''}
          <div class="dlg-choices">${ln.choices.map((c, k) => `<button class="btn ${k === 0 && !ln.plain ? 'primary' : ''}" data-k="${k}">${c[0]}</button>`).join('')}</div>`;
        box.onclick = (e) => {
          const b = e.target.closest('[data-k]');
          if (!b || !ok(e)) return;
          e.stopPropagation();
          Sound.sfx('select');
          box.classList.remove('show');
          box.innerHTML = '';
          box.onclick = null;
          box.onpointerdown = null;
          busy = false;
          ln.choices[Number(b.dataset.k)][1]();
        };
        return;
      }
      const [who, text, mood] = ln;
      const name = who === 'hero' ? S().name : who === 'sys' ? '' : typeof who === 'string' ? ST.NAMES[who] : who.name;
      box.innerHTML = `<div class="dlg ${who === 'sys' ? 'sys' : ''}">
        ${who === 'sys' ? '' : `<img class="dlg-face" src="${portraitOf(who === 'hero' ? 'hero' : who, mood)}" alt="">`}
        <div class="dlg-body">${name ? `<div class="dlg-name">${esc(name)}</div>` : ''}<div class="dlg-text">${text}</div></div>
        <div class="blink">▼</div>
      </div>`;
      box.onclick = (e) => { if (!ok(e)) return; Sound.sfx('select'); i++; show(); };
    };
    show();
  }

  // ================= 住民の会話 =================
  function patientStages(id) {
    if (id === 'mom') return [];
    return ST.PATIENTS.map((p, i) => (p.who === id ? i : -1)).filter((i) => i >= 0 && i < G.STAGES.length);
  }
  function questsOf(id) {
    return ST.QUESTS.filter((q) => q.who === id);
  }
  const qprog = (q) => q.prog(S(), G);
  const qDone = (q) => { const [a, b] = qprog(q); return a >= b; };

  // 頭上の印：！=お礼やクエスト報告がある ／ ？=新しい依頼
  function npcMark(id) {
    const s = S();
    if (patientStages(id).some((i) => s.cleared.includes(i) && !s.flags['thx' + i])) return '！';
    if (questsOf(id).some((q) => s.quests[q.id] === 'active' && qDone(q))) return '！';
    if (questsOf(id).some((q) => canOffer(q))) return '？';
    return '';
  }
  // なかよし度（話した日数）
  const friendOf = (id) => S().friend[id] || 0;
  function canOffer(q) {
    const s = S();
    return !s.quests[q.id] && friendOf(q.who) >= (q.friend || 2) && (!q.need || q.need(s));
  }
  // 1日1回だけ なかよし度が上がる。上がったら true
  function meet(id) {
    const s = S();
    if (s.talkDay[id] === s.day) return false;
    s.talkDay[id] = s.day;
    s.friend[id] = (s.friend[id] || 0) + 1;
    G.save();
    return true;
  }

  function giveReward(rw) {
    const s = S();
    const out = [];
    if (rw.gold) out.push(`💰 ${G.gainGold(rw.gold, true)}ゴールド`);
    if (rw.xp) { s._ups = (s._ups || []).concat(G.gainXp(rw.xp)); out.push(`けいけんち +${rw.xp}`); }
    if (rw.items) Object.keys(rw.items).forEach((k) => {
      s.items[k] = Math.min(G.ITEM_MAX, (s.items[k] || 0) + rw.items[k]);
      out.push(`${G.ITEMS[k].icon} ${G.ITEMS[k].name} ×${rw.items[k]}`);
    });
    if (rw.relic && !s.relics.includes(rw.relic)) {
      s.relics.push(rw.relic);
      if (rw.relic === 'heart') s.hp += 15;
      // kind が あれば その 呼び名（例: 歌）。無ければ お守り
      out.push(`${G.RELICS[rw.relic].icon}${G.RELICS[rw.relic].kind || 'お守り'}「${G.RELICS[rw.relic].name}」`);
      if (G.RELICS[rw.relic].kind) out.push(`<small>${G.RELICS[rw.relic].desc}</small>`);
    } else if (rw.relic) out.push(`💰 ${G.gainGold(150, true)}ゴールド（${G.RELICS[rw.relic].kind || 'お守り'}は持っていた）`);
    if (rw.gear) {
      const g = findGear(rw.gear);
      if (!s.gear.includes(rw.gear)) s.gear.push(rw.gear);
      equipBest();
      out.push(`🧤 ${g.name}`);
    }
    G.save();
    Sound.sfx('levelup');
    return out;
  }
  function afterLevelUps(done) {
    const s = S();
    const ups = s._ups || [];
    delete s._ups;
    G.showLevelUps(ups, () => { G.closeModal(); done && done(); });
  }

  // 状態バー（HP・お金）だけ 描きなおす
  function refreshStatus() {
    const el = document.querySelector('.status');
    if (el) el.outerHTML = G.statusBar();
  }
  // 限界集落：畑の 手伝いで お小遣い（半日・HP 少し減る・1日1回）
  function farmTalk(npc, who) {
    const s = S();
    meet(npc.id);
    if (s.flags['farm' + s.day]) return talk([[who, '今日はもう十分助かったよ。腰を休めなさい。また明日の。']]);
    if (G.hourNow() >= 16) return talk([[who, '日が暮れてきたのう。今日はもう終いじゃ。また明日頼むよ。']]);
    talk([[who, npc.folk.lines[0]], { choices: [
      ['手伝う（半日・HP少し減る）', () => {
        const pay = G.gainGold(40 + Math.floor(Math.random() * 30), true);
        G.passTime(240);
        s.hp = Math.max(1, s.hp - Math.max(2, Math.round(G.maxHp() * 0.08)));
        s.flags['farm' + s.day] = true;
        const veg = Math.random() < 0.3;
        if (veg) s.items.herb = Math.min(G.ITEM_MAX, (s.items.herb || 0) + 1);
        G.save();
        refreshStatus();
        Sound.sfx('heal');
        talk([['hero', '（収穫を手伝って、畑の草むしりをした。…腰にくる）'], [who, 'いやあ助かった！ これは少ないが、お小遣いじゃ。'], ['sys', `農作業を手伝った！ お小遣い 💰${pay}${veg ? '<br>とれたての野菜（🌿やくそう）ももらった！' : ''}`]]);
      }],
      ['やめる', () => {}],
    ] }]);
  }

  function talkNpc(npc) {
    const s = S();
    Sound.sfx('select');
    G.passTime(5);
    const id = npc.id;
    const who = { name: npc.name, look: npc.look };
    if (npc.folk && npc.folk.farm) return farmTalk(npc, who);
    if (npc.folk) {
      // perTalk：話すたびに次の行へ（最後の行で止まる）。進み具合は flags['talk_<id>']
      if (npc.folk.perTalk) {
        const n = s.flags['talk_' + id] || 0;
        s.flags['talk_' + id] = n + 1;
        G.save();
        const ln = npc.folk.lines[Math.min(n, npc.folk.lines.length - 1)];
        return talk([Array.isArray(ln) ? ln : [who, ln]]); // ['hero', '…'] なら主人公の台詞
      }
      const firstTime = !friendOf(id);
      meet(id);
      if (firstTime && npc.folk.first) return talk(npc.folk.first.map((t) => [who, t]));
      const ls = npc.folk.lines;
      return talk([[who, ls[Math.max(0, Math.min(friendOf(id) - (npc.folk.first ? 2 : 1), ls.length - 1))]]]);
    }
    const L = [];
    // 0. 依頼の 届け先（手紙を 渡す・話を つける など）
    const dq = ST.QUESTS.find((q) => q.deliver && q.deliver.to === id && s.quests[q.id] === 'active' && !s.flags[q.deliver.flag]);
    if (dq) {
      const lines = typeof dq.deliver.lines === 'function' ? dq.deliver.lines(s) : dq.deliver.lines;
      meet(id);
      return talk([...lines, { fn: () => { s.flags[dq.deliver.flag] = true; if (ST.FOLLOW[id]) s.flags[ST.FOLLOW[id].away] = s.day; G.save(); } }, ['sys', dq.deliver.next || `（${esc(ST.NAMES[dq.who])}に知らせに行こう）`]], () => { if (ST.FOLLOW[id]) NPCS = NPCS.filter((n) => n.id !== id); });
    }
    // 1. 治ったお礼
    const thx = patientStages(id).find((i) => s.cleared.includes(i) && !s.flags['thx' + i]);
    if (thx !== undefined) {
      const st = G.STAGES[thx];
      L.push([id, id === 'mike' ? 'にゃ〜〜ん（の〜び〜）' : `${esc(st.topic)}のこわばりがすーっと消えたよ！ 病魔が離れていったんだ。ありがとう！`]);
      if (id === 'mike') L.push(['sys', 'ミケの首輪に小さな手紙がはさまっている。<br>「ミケをなおしてくれてありがとう！　ポポより」']);
      L.push({ fn: () => {
        s.flags['thx' + thx] = true;
        s.friend[id] = Math.max(friendOf(id), 2) + 1;
        const got = giveReward({ gold: 40 + thx * 25, xp: 20 + thx * 8 });
        L.push(['sys', `お礼をもらった！<br>${got.join('<br>')}`]);
      } });
      return talk(L, () => afterLevelUps(() => G.save()));
    }
    // 2. 依頼の報告
    const doneQ = questsOf(id).find((q) => s.quests[q.id] === 'active' && qDone(q));
    if (doneQ) {
      const rep = typeof doneQ.report === 'function' ? doneQ.report(s) : doneQ.report;
      if (rep) rep.forEach((t) => L.push([id, t]));
      else L.push([id, `「${doneQ.title}」のこと、ちゃんと聞いてるよ。本当にありがとう！`]);
      L.push({ fn: () => {
        s.quests[doneQ.id] = 'done';
        s.flags['done_' + doneQ.id] = s.day; // 達成した日（あとの 会話の 条件に 使う）
        const got = giveReward(doneQ.reward);
        L.push(['sys', `依頼達成！<br>${got.join('<br>')}`]);
      } });
      return talk(L, () => afterLevelUps());
    }
    // 2.3 一度だけの 会話（依頼の 結果で 様子が 変わる）
    const af = ST.AFTER.find((a) => a.who === id && !s.flags[a.flag] && a.need(s));
    if (af) {
      meet(id);
      return talk([...af.lines, { fn: () => { s.flags[af.flag] = true; G.save(); } }]);
    }
    // 2.5 注意したのに 戻ってきた つきまとう人：もう一度 注意するか、放っておくか
    const rl = ST.RELAPSE[id];
    if (rl && ST.FOLLOW[id] && s.flags[ST.FOLLOW[id].away] != null && !questsOf(id).some((q) => canOffer(q) && s.declined[q.id] !== s.day)) {
      meet(id);
      return talk([...rl.lines, { choices: [
        ['もう一度注意する', () => talk([...rl.warn, { fn: () => { s.flags[ST.FOLLOW[id].away] = s.day; G.save(); } }], () => { NPCS = NPCS.filter((n) => n.id !== id); })],
        ['放っておく', () => talk(rl.leave)],
      ] }]);
    }
    const first = meet(id);
    // 3. 仲良くなるまでの会話（1日1つずつ進む）。依頼の 前ふりの 行は、出せる 依頼が あるときだけ
    const intro = ST.INTRO[id] || [];
    const f = friendOf(id);
    const newQ = questsOf(id).find((q) => canOffer(q) && s.declined[q.id] !== s.day);
    const isLead = (i) => ST.INTRO_ASK && ST.INTRO_ASK[id] === i;
    if (first && f <= intro.length && !(isLead(f - 1) && !newQ)) L.push([id, intro[f - 1]]);
    // 4. 今の痛み（ヒント）。少し打ち解けてから話してくれる
    const pain = patientStages(id).find((i) => !s.cleared.includes(i) && i <= s.unlocked);
    if (pain !== undefined && f >= 2) {
      L.push(id === 'mike' ? ['sys', ST.PATIENTS[pain].pain] : [id, ST.PATIENTS[pain].pain, 'sad']);
      L.push(['sys', `（「${esc(G.STAGES[pain].place)}」の奥の病魔をはらえば治りそうだ）`]);
    }
    // 5. 依頼（仲良くなってから。理由を話して、受けるか選べる）
    if (newQ) {
      newQ.ask.forEach((t) => L.push([id, t]));
      L.push({ choices: [
        [`引き受ける（${esc(newQ.desc)}）`, () => { s.quests[newQ.id] = 'active'; G.save(); talk([...(newQ.yes || [[id, 'ありがとう！ 頼りにしてる。']]), ['sys', '依頼をうけた！（📜 で確認できる）']]); }],
        ['また今度', () => { s.declined[newQ.id] = s.day; G.save(); talk(newQ.later || [[id, 'そっか。気が向いたらまた声かけて。']]); }],
        ...(newQ.refuse ? [[newQ.refuse.label, () => { s.quests[newQ.id] = 'refused'; G.save(); talk(newQ.refuse.lines); }]] : []),
      ] });
      return talk(L);
    }
    if (!L.length) {
      const act = questsOf(id).find((q) => s.quests[q.id] === 'active');
      if (act) {
        const [a, b] = qprog(act);
        L.push([id, `「${act.title}」、いま${Math.min(a, b)} / ${b}なんだね。無理しないでね。`]);
      } else if (f <= intro.length && !isLead(Math.max(0, f - 1))) L.push([id, intro[Math.max(0, f - 1)]]);
      else L.push([id, G.pick(ST.CHATTER[id] || ['…'])]);
    }
    talk(L);
  }

  // ================= 場所（門・馬車・ベンチ・テント）=================
  function spotAction(spot) {
    const s = S();
    if (spot === 'gate') return leaveTo(() => World.enter({ from: M.town.id }));
    const home = ST.HOMES[s.home.tier];
    if ((spot === 'bench' || spot === 'tent') && s.home.town === M.town.id && home.where === spot) return homeMenu();
    if (spot === 'bench') return talk([['sys', '古いベンチだ。'], ...roughWarn(), { choices: [['💤 ここで野宿する（HP 30%回復）', () => sleep('bench', 0)], ['やめる', () => {}]] }]);
  }

  function enterBuilding(b) {
    const s = S();
    const home = ST.HOMES[s.home.tier];
    const mine = s.home.town === M.town.id && home.where === b.type;
    if (!mine) {
      const closed = closedMsg(b.type);
      if (closed) return talk([['sys', closed]]);
    }
    if (b.type === 'mom' && s.evicted) return talk([['sys', '入口に「管理物件　ヤスダ不動産」の札が貼られている。<br>…もうここはわが家じゃない。']]);
    if (b.type === 'koban') return kobanTalk();
    if (b.type === 'mutsu') return mutsuTalk();
    if (b.type === 'apart') return talk([['sys', '「ユビサキ荘」。2階のベランダで洗濯物が揺れている。'], ['sys', '郵便受けに名前のない部屋がいくつかある。…空き部屋だろうか。']]);
    enterRoom(b);
  }

  function leaveTo(fn) {
    cancelAnimationFrame(raf);
    raf = 0;
    lastSpot = { town: M.town.id, x: P.x, y: P.y };
    fn();
  }

  // ================= 町の画面 =================
  function enter(opts = {}) {
    G = window.G;
    const s = S();
    const town = townDef(s.town);
    DBG.log('町', town.id + (opts.room ? ' 部屋:' + opts.room : '') + (opts.fresh ? ' fresh' : ''));
    // 外へ 出る／眠って 起きる ときは 部屋から 町の 地図に 戻しておく
    if (M && M.room && !outside) { DBG.log('err', '部屋の外の地図が無い → 町を作り直す'); M = null; }
    if (M && M.room && outside && (opts.at || opts.fresh || opts.room)) { useMap(outside.M); NPCS = outside.NPCS; outside = null; }
    if (!M || M.town.id !== town.id) {
      useMap(makeTown(town));
      staticLayer = null;
      spawnNpcs(town);
    } else staticLayer = null; // 住まいが変わったときの看板を描き直す
    if (!M.room) syncFollowers(town);
    s.where = 'town';
    // 部屋の 中（店の メニューから 戻る など）は spots が 無い。いまの 場所から 始める
    let start = M.spots ? { x: M.spots.start[0], y: M.spots.start[1] } : { x: P.x, y: P.y };
    if (opts.at === 'mom' || opts.at === 'dojo') {
      const b = M.blds.find((b) => b.type === opts.at);
      if (b) start = { x: b.door.x, y: b.door.y + 1 };
    } else if (opts.at === 'home') {
      const where = ST.HOMES[s.home.tier].where;
      if (s.home.town === town.id) {
        if (where === 'bench') start = { x: M.spots.bench[0], y: M.spots.bench[1] + 1 };
        else if (where === 'tent') start = { x: M.spots.tent[0] + 1, y: M.spots.tent[1] };
        else { const b = M.blds.find((b) => b.type === where); if (b) start = { x: b.door.x, y: b.door.y + 1 }; }
      }
    } else if (lastSpot && lastSpot.town === town.id && !opts.at && !opts.fresh) start = { x: lastSpot.x, y: lastSpot.y };
    if (M.grid[start.y][start.x].spot === 'door') start.y += 1;
    NPCS = NPCS.filter((n) => !(n.x === start.x && n.y === start.y)).concat(NPCS.filter((n) => n.x === start.x && n.y === start.y).map((n) => ({ ...n, x: n.home.x, y: n.home.y })));
    P = { x: start.x, y: start.y, px: start.x, py: start.y, dir: 'down', path: [], then: null, anim: 0, moving: false };
    G.setStageTheme(null);
    Sound.bgm(town.theme === 'city' ? 'title' : 'field');
    busy = false;
    render0();
    if (opts.room) {
      const b = M.blds.find((x) => x.type === opts.room);
      if (b) return enterRoom(b, { wake: true, quiet: opts.quiet });
    }
    if (G.hourNow() >= 24) return collapse();
    if (!M.room && opts.at === 'gate' && ST.ARRIVAL[town.id] && !s.flags['arr_' + town.id]) {
      s.flags['arr_' + town.id] = true;
      G.save();
      const gone = sceneActors(ST.ARRIVAL[town.id]);
      return talk(ST.ARRIVAL[town.id], () => { gone(); checkStory(); });
    }
    if (!M.room) checkStory();
  }

  function render0() {
    const s = S();
    const town = M.town;
    const home = ST.HOMES[s.home.tier];
    const homeHere = s.home.town === town.id;
    const waiting = s.clinicOpen && homeHere ? s.customers.length : 0;
    const activeQ = ST.QUESTS.filter((q) => s.quests[q.id] === 'active').length;
    G.view(
      `${G.statusBar()}
      <div class="town-head">
        <div><b>${esc(M.room ? M.room.def.name : town.name)}</b><small>${s.day}日目 <span id="clock">${G.clockText()}</span></small></div>
        <div class="town-home">🙆 整体院：${homeHere ? esc(home.short) : `${esc(townDef(s.home.town).name)}`}${waiting ? ` <span class="badge">客${waiting}</span>` : ''}</div>
      </div>
      <nav class="menu top-menu">
        <button class="btn" data-act="home">🙆</button>
        <button class="btn" data-act="quest">📜${activeQ ? `<span class="badge">${activeQ}</span>` : ''}</button>
        <button class="btn" data-act="review">📕</button>
        <button class="btn" data-act="bag">🎒</button>
        <button class="btn" data-act="opt">⚙️</button>
      </nav>
      <div class="town-wrap"><canvas id="town-canvas"></canvas>
        ${G.tipOnce('town') ? '<div class="town-tip fade">十字キーで歩く ／ 向いている人や建物に A</div>' : ''}
      </div>`,
      {
        home: () => {
          if (M.room) return G.toast('外に出てから使ってね');
          if (s.home.town !== town.id) return G.toast(`住まいは${esc(townDef(s.home.town).name)}にあります`);
          const where = ST.HOMES[s.home.tier].where;
          if (where === 'bench') walkTo(M.spots.bench[0], M.spots.bench[1]);
          else if (where === 'tent') walkTo(M.spots.tent[0], M.spots.tent[1]);
          else { const b = M.blds.find((b) => b.type === where); if (b) walkTo(b.door.x, b.door.y); }
        },
        quest: () => leaveTo(questLog),
        review: () => leaveTo(() => G.screenReview(() => enter())),
        bag: () => leaveTo(() => G.screenBag(() => enter())),
        opt: G.screenOptions,
      }
    );
    canvas = document.getElementById('town-canvas');
    ctx = canvas.getContext('2d');
    Pad.mount(canvas.parentElement, pressA);
    resize();
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(render);
  }
  window.addEventListener('resize', () => { if (canvas && document.body.contains(canvas)) resize(); });
  window.addEventListener('art-ready', () => {
    if (!canvas || !document.body.contains(canvas) || !M || busy) return;
    if (!M.room && !M.atlas && window.MAPS[M.town.id]) { M = null; enter({ fresh: true }); }
    else if (M.room && M.room.type === 'mom' && !M.room.def.atlas) { exitRoom(); }
  });

  // 章の導入・エンディング・開業の案内
  function checkStory() {
    const s = S();
    const village = M.town.id === 'village';
    const hint = (key, text) => {
      if (s.flags[key]) return false;
      s.flags[key] = true;
      G.save();
      talk([['sys', text]]);
      return true;
    };
    if (s.flags.endingPending) {
      const where = s.mom === 'hospital' ? 'ユビサキ町の病院' : s.mom === 'myhouse' ? `${townDef(s.home.town).name}のわが家` : 'テノヒラ村のわが家';
      return hint('endingHint', `病魔の根を断った…！ 母さんのもとへ急ごう。（${where}）`);
    }
    if (village && s.flags.ch0 && !s.flags.metShisho && hint('hintShisho', '（母さんの先生がいるという道場へ行ってみよう）')) return;
    const ch = ST.CHAPTERS.filter((c) => c.at > 0 && s.unlocked >= c.at && !s.flags['ch' + c.at]).pop();
    if (village && ch && hint('chHint' + ch.at, '村の人から「ゲンサイ先生が呼んでたよ」と聞いた。（道場へ行こう）')) return;
    if (!s.clinicOpen && s.lv >= 3 && s.flags.metShisho) hint('licenseHint', 'レベル3になった！ 師匠に会いに行こう。（テノヒラ村の道場・整体院を開ける）');
  }

  // ================= 依頼の一覧 =================
  function questLog() {
    const s = S();
    const patients = ST.PATIENTS.map((p, i) => ({ ...p, i }))
      .filter((p) => p.i < G.STAGES.length && p.i <= s.unlocked)
      .map((p) => {
        const st = G.STAGES[p.i];
        const state = s.flags['thx' + p.i] ? '<span class="tag ok">お礼ずみ</span>' : s.cleared.includes(p.i) ? '<span class="tag rv">治った！ 会いに行こう</span>' : '<span class="tag weak">痛み</span>';
        return `<div class="relic-line">${state} <b>${esc(ST.NAMES[p.who])}</b>（${esc(st.topic)}）<br><small>→ ${esc(st.place)}のボスをたおす</small></div>`;
      })
      .join('');
    const qs = ST.QUESTS.filter((q) => s.quests[q.id] && s.quests[q.id] !== 'refused')
      .map((q) => {
        const [a, b] = qprog(q);
        const done = s.quests[q.id] === 'done';
        return `<div class="relic-line">${done ? '<span class="tag ok">達成</span>' : a >= b ? '<span class="tag rv">報告しよう</span>' : `<span class="tag">${Math.min(a, b)}/${b}</span>`} <b>${esc(q.title)}</b>（${esc(ST.NAMES[q.who])}）<br><small>${esc(q.desc)}</small></div>`;
      })
      .join('');
    G.view(
      `<div class="page">
        <h2>📜 依頼とカルテ</h2>
        <h3>村人のカルテ</h3>${patients || '<p class="small-note">まだありません</p>'}
        <h3>依頼</h3>${qs || '<p class="small-note">村人の頭の上に「？」が出ていたら話しかけてみよう。</p>'}
        <p class="small-note">「！」はお礼や報告がある人です。</p>
      </div>
      <nav class="menu"><button class="btn wide" data-act="back">もどる</button></nav>`,
      { back: () => enter() }
    );
  }

  // ================= 汎用の店画面 =================
  function shopScreen(title, face, greet, rows, back) {
    const render = () => {
      const s = S();
      const list = rows();
      G.view(
        `${G.statusBar()}<div class="page">
          <h2>${title}</h2>
          ${face ? `<div class="npc-greet"><img class="dlg-face" src="${portraitOf(face)}" alt=""><div class="win talk"><p>${greet}</p></div></div>` : ''}
          ${list.map((r, k) => r.head ? `<h3>${r.head}</h3>` : `<div class="shop-line ${r.cls || ''}"><span class="si">${r.icon}</span><span class="sd"><b>${r.name}</b>${r.sub ? ` <small>${r.sub}</small>` : ''}<br><small>${r.desc || ''}</small></span>
            ${r.btn ? `<button class="btn small" data-act="do" data-arg="${k}" ${r.ok === false ? 'disabled' : ''}>${r.btn}</button>` : ''}</div>`).join('')}
        </div>
        <nav class="menu"><button class="btn primary wide" data-act="leave">でる</button></nav>`,
        {
          do: (k) => {
            const r = list[Number(k)];
            if (r && r.act) r.act(render);
          },
          leave: back || (() => enter()),
        }
      );
    };
    leaveTo(render);
  }

  // ================= 店 =================
  function findGear(id) { return [...ST.GEAR.glove, ...ST.GEAR.cloth].find((g) => g.id === id); }
  function equipBest() {
    const s = S();
    ['glove', 'cloth'].forEach((slot) => {
      const stat = slot === 'glove' ? 'atk' : 'hp';
      const cands = [];
      ST.GEAR[slot].forEach((g) => {
        if (s.gear.includes(g.id)) cands.push({ id: g.id, flaw: null, v: g[stat] + 0.1 });
        s.usedGear.forEach((k) => {
          const [id, flaw] = k.split(':');
          if (id === g.id) cands.push({ id, flaw, v: g[stat] * (flaw === 'worn' ? 0.7 : 1) + (flaw === 'none' ? 0.1 : 0) });
        });
      });
      cands.sort((a, b) => b.v - a.v);
      const before = G.maxHp();
      s.equip[slot] = cands.length ? { id: cands[0].id, flaw: cands[0].flaw } : null;
      if (slot === 'cloth') s.hp = Math.max(1, s.hp + (G.maxHp() - before));
    });
  }

  function shopMenu() {
    const town = M.town;
    const keeper = town.id === 'village' ? 'mame' : null;
    const greet = keeper ? 'いらっしゃい。…ごめんね、問屋さんが来なくて品物これだけなの。テントや装備は隣町で買ってね。' : `いらっしゃいませ。${esc(town.name)}の値段でございます。`;
    shopScreen(keeper ? '🛒 雑貨屋' : '🛒 よろず屋', keeper, greet, () => {
      const s = S();
      const rows = [{ head: 'どうぐ' }];
      Object.keys(G.ITEMS).filter((k) => !town.shopItems || town.shopItems.includes(k)).forEach((k) => {
        const it = G.ITEMS[k];
        const p = priceOf(it.price);
        const n = s.items[k] || 0;
        rows.push({ icon: it.icon, name: it.name, sub: `所持${n}`, desc: it.desc, btn: `💰${p}`, ok: s.gold >= p && n < G.ITEM_MAX, act: (re) => { s.gold -= p; s.items[k] = n + 1; Sound.sfx('coin'); G.save(); re(); } });
      });
      if (town.id === 'village') return rows;
      rows.push({ head: '装備（いちばん良い物を自動で身につける）' });
      ['glove', 'cloth'].forEach((slot) =>
        ST.GEAR[slot].forEach((g) => {
          if (g.need > s.unlocked) return;
          const owned = s.gear.includes(g.id);
          const p = priceOf(g.price);
          rows.push({
            icon: slot === 'glove' ? '🧤' : '🥋', name: g.name, sub: owned ? '持っている' : '新品',
            desc: slot === 'glove' ? `整体力 +${g.atk}` : `最大HP +${g.hp}`,
            btn: owned ? '済' : `💰${p}`, ok: !owned && s.gold >= p,
            act: (re) => { s.gold -= p; s.gear.push(g.id); equipBest(); Sound.sfx('levelup'); G.save(); re(); },
          });
        })
      );
      rows.push({ head: '整体院の道具' });
      const tier = s.home.tier;
      const homeHere = s.home.town === M.town.id;
      [1, 2].forEach((t) => {
        const h = ST.HOMES[t];
        const p = priceOf(h.price);
        const can = tier === t - 1 && s.gold >= p;
        rows.push({ icon: t === 1 ? '⛺' : '🛏️', name: h.name, sub: tier >= t ? '持っている' : '', desc: h.desc + `（お客${h.cap}人まで）`, btn: tier >= t ? '済' : `💰${p}`, ok: can, act: (re) => buyHome(t, p, re) });
      });
      if ((tier === 1 || tier === 2) && !homeHere) {
        rows.push({ icon: '⛺', name: 'テントをこの町に移す', desc: 'この町の空き地にテントを張りなおす（無料）', btn: '移す', act: (re) => { s.home.town = M.town.id; s.customers = []; G.save(); G.toast('テントを移した！'); re(); } });
      }
      return rows;
    });
  }

  function buyHome(tier, price, re) {
    const s = S();
    const cur = ST.HOMES[s.home.tier];
    const doIt = () => {
      s.gold -= price;
      const moved = s.home.town !== M.town.id;
      s.home = { town: M.town.id, tier };
      if (moved) s.customers = [];
      G.save();
      Sound.sfx('levelup');
      staticLayer = null;
      G.toast(`🏠 ${ST.HOMES[tier].name}を手に入れた！`, 'gold');
      if (tier === 5 && s.mom === 'hospital') setTimeout(() => G.toast('病院の母さんを迎えに行こう！（ユビサキ町）', 'gold'), 2300);
      re();
    };
    if (s.home.tier >= 3 && (s.home.town !== M.town.id || tier < s.home.tier)) {
      G.modal(`<p>今の住まい「${esc(cur.name)}（${esc(townDef(s.home.town).name)}）」は手放します。<br>よろしいですか？</p>
        <div class="row"><button class="btn primary" data-act="yes">引っ越す</button><button class="btn" data-act="no">やめる</button></div>`,
      { yes: () => { G.closeModal(); doIt(); }, no: G.closeModal });
    } else doIt();
  }

  // ================= 不動産（村では村長）=================
  function estateMenu() {
    const town = M.town;
    const isVillage = town.id === 'village';
    const isGenkai = town.id === 'genkai';
    shopScreen(isGenkai ? '🏡 村長の家' : isVillage ? '🏚️ 不動産屋' : '🏢 不動産屋', isVillage ? 'yasuda' : null,
      isGenkai ? '区長のシゲ「よう来た。空き家は好きに使いなさい。お代はいらん。…ただ、客はあまり来んがな。わっはっは」' : isVillage ? '…ああ、いらっしゃい。看板？ 字が一つ落ちてるのは気にしないで。物件は安いよ。古いけど。' : `${esc(town.name)}の物件をご案内します。物価は${town.price}倍ですよ。`, () => {
      const s = S();
      const rows = [{ head: `${esc(town.name)}（${esc(town.kind)}）の物件` }];
      if (isVillage && s.evicted) {
        const dep = ST.RENT.deposit;
        rows.push({ icon: '🏡', cls: 'relic', name: '実家を借り直す', desc: `敷金${dep}G（家賃は週${ST.RENT.amount}G）。母さんが退院して帰ってこられる。`, btn: `💰${dep}`, ok: s.gold >= dep, act: () => {
          s.gold -= dep;
          s.evicted = false;
          if (s.mom === 'hospital') s.mom = 'home';
          s.rent = { amount: ST.RENT.amount, due: s.day + ST.RENT.period, overdue: 0 };
          G.save();
          Sound.sfx('levelup');
          staticLayer = null;
          enter({ at: 'mom', fresh: true });
          talk([['yasuda', 'まあ…払ってくれるなら文句はないよ。今度はちゃんと頼むね。'], ['sys', '実家を借り直した！ 母さんが病院から帰ってきた。'], ['mom', 'ただいま。…ううん、おかえり、かな。']]);
        } });
      }
      [3, 4, 5].forEach((t) => {
        const h = ST.HOMES[t];
        // その町に 開く 場所の 建物が 無い 住まいは 売らない（買っても 客が 診られない）
        if (!town.buildings.includes(h.where)) {
          rows.push({ icon: t === 3 ? '🏪' : t === 4 ? '🛏️' : '🏠', name: h.name, desc: `この町には${(BUILDING[h.where] || {}).label || h.short}がない。` });
          return;
        }
        const p = town.freeHome && t === 5 ? 0 : priceOf(h.price); // 限界集落の 空き家は ただ
        const mine = s.home.town === town.id && s.home.tier === t;
        const better = s.home.town !== town.id || t > s.home.tier;
        const cap = Math.max(1, h.cap + town.cap);
        rows.push({ icon: t === 3 ? '🏪' : t === 4 ? '🛏️' : '🏠', name: h.name, sub: mine ? '借りている' : '', desc: `${h.desc}<br>お客${cap}人/日・料金 ×${(h.fee * town.fee).toFixed(2)}`, btn: mine ? '済' : `💰${p.toLocaleString()}`, ok: !mine && better && s.gold >= p, act: (re) => buyHome(t, p, re) });
      });
      rows.push({ head: 'この町で整体院を開くと' });
      rows.push({ icon: '📈', name: `料金 ×${town.fee} ／ やっかいな客${Math.round(town.nasty * 100)}%`, desc: town.desc });
      return rows;
    });
  }

  // ================= 宿屋・温泉・闇市 =================
  function innMenu() {
    const p = priceOf(30);
    const day = G.hourNow() < 18 ? '（まだ昼間だけど、いつでも泊まれる。休むとつぎの日の朝になる）' : '';
    talk([['sys', `宿屋「一泊${p}ゴールド。HPが全回復して、つぎの日になります。」${day}`], { choices: [[`泊まる（💰${p}）`, () => sleep('inn', p)], ['やめる', () => {}]] }]);
  }
  function onsenMenu() {
    const p = priceOf(25);
    talk([['sys', `番台「ひとっ風呂${p}ゴールド。体のこわばりがほどけるよ。」`], { choices: [[`入る（💰${p}）`, () => {
      const s = S();
      if (s.gold < p) return talk([['sys', 'お金が足りない…']]);
      s.gold -= p;
      G.passTime(60);
      G.heal(G.maxHp());
      Sound.sfx('heal');
      G.save();
      render0();
      talk([['sys', '♨ ぽかぽか…HPが全回復した！']]);
    }], ['やめる', () => {}]] }]);
  }
  function yamiMenu() {
    shopScreen('🕶️ 闇市', null, '「へっへ…今日の掘り出し物はこれだ。毎日入れかわるぜ。」', () => {
      const s = S();
      const r = Chara.rng(Chara.hash('yami' + s.day));
      const keys = Object.keys(G.ITEMS);
      const rows = [{ head: `${s.day}日目の品ぞろえ` }];
      for (let i = 0; i < 3; i++) {
        const k = keys[Math.floor(r() * keys.length)];
        const it = G.ITEMS[k];
        const p = Math.round(it.price * 0.45);
        const n = s.items[k] || 0;
        rows.push({ icon: it.icon, name: it.name + '（訳あり）', sub: `所持${n}`, desc: it.desc, btn: `💰${p}`, ok: s.gold >= p && n < G.ITEM_MAX, act: (re) => { s.gold -= p; s.items[k] = n + 1; Sound.sfx('coin'); G.save(); re(); } });
      }
      const pool = G.relicPool().filter((x) => !s.relics.includes(x));
      if (pool.length) {
        const rk = pool[Math.floor(r() * pool.length)];
        const p = 420;
        rows.push({ icon: G.RELICS[rk].icon, name: G.RELICS[rk].name, sub: 'お守り', desc: G.RELICS[rk].desc, btn: `💰${p}`, ok: s.gold >= p, act: (re) => { s.gold -= p; s.relics.push(rk); if (rk === 'heart') s.hp += 15; Sound.sfx('levelup'); G.save(); re(); } });
      }
      return rows;
    });
  }

  // ================= 母さんの家・バー・本屋・中古屋・スタンド =================
  function momMenu() {
    const s = S();
    const ch = Math.min(ST.MOM.length - 1, Math.floor(s.unlocked / 3));
    const r = s.rent;
    const left = r.due - s.day;
    const rentInfo = r.overdue
      ? `<span class="warn">家賃${r.amount}Gを滞納中！ ${r.due}日目の朝までに払わないと追い出される</span>`
      : `次の家賃${r.amount}Gは${r.due}日目の朝（あと${left}日）`;
    talk([['sys', `<b>わが家</b>（母さんが寝ている）<br>${rentInfo}`], { choices: [
      ['💬 母さんと話す', () => { G.passTime(10); talk([['mom', G.pick(ST.MOM[ch])]]); }],
      [`💴 家賃を先に払う（💰${r.amount}）`, () => {
        if (s.gold < r.amount) return talk([['sys', 'お金が足りない…']]);
        s.gold -= r.amount;
        if (r.overdue) { r.overdue = 0; r.due = s.day + ST.RENT.period; } else r.due += ST.RENT.period;
        G.save();
        Sound.sfx('coin');
        render0();
        talk([['sys', `家賃を払った。次は${r.due}日目。`], ['mom', 'ありがとう…。あんたには苦労をかけるね。']]);
      }],
      ['💤 眠る（つぎの日へ・HP全回復）', () => sleep('mom', 0)],
      ['やめる', () => {}],
    ] }]);
  }

  // 病院（ユビサキ町）。入院中の 母さんに 会える
  function hospitalMenu() {
    const s = S();
    const fee = priceOf(40);
    const opts = [];
    opts.push([`🩺 診察を受ける（HP全回復・💰${fee}）`, () => {
      if (s.gold < fee) return talk([['nurse', 'お支払いが…足りないみたいですね。']]);
      s.gold -= fee;
      G.passTime(60);
      G.heal(G.maxHp());
      Sound.sfx('heal');
      G.save();
      render0();
      talk([['nurse', 'お大事に。…整体師さんなら、自分の体も大事にね。']]);
    }]);
    opts.push(['やめる', () => {}]);
    talk([['nurse', s.mom === 'hospital' ? 'こんにちは。ハルさんのご家族ですね。ハルさんはそちらのベッドですよ。' : 'こんにちは。診察ですか？'], { choices: opts }]);
  }

  function barMenu() {
    const s = S();
    const village = M.town.id === 'village';
    const host = village ? 'midori' : { name: 'バーのマスター', look: { skin: '#f3cfae', hair: '#2a2a2a', style: 'short', outfit: '#2a2a3a', pants: '#2a2a3a', extra: 'glasses' } };
    const price = priceOf(20);
    // ミドリママとは 村人と 同じく、お礼・依頼・なかよしの 流れで 話せる
    const chat = village ? [['💬 ミドリママと話す', () => talkNpc({ id: 'midori', name: ST.NAMES.midori, look: ST.LOOKS.midori, story: true })]] : [];
    talk([[host, village ? 'あら、いらっしゃい。何にする？' : 'いらっしゃいませ。'], { choices: [
      ...chat,
      [`🍶 一杯飲む（💰${price}）`, () => drink(host, price)],
      ['👂 うわさを聞く', () => { G.passTime(30); talk([[host, village ? 'ここだけの話よ…' : '…最近こんな話を聞きましたよ。'], [host, pickRumor()]]); }],
      ['やめる', () => {}],
    ] }]);
  }

  // お酒：飲むと 少し 痛みを 忘れて うわさも 聞けるが、時間が 一気に 飛ぶ。
  // その夜の 眠りは 浅く（回復 半分）、次の朝は 二日酔いで 寝坊して HP も 減る。3杯目で つぶれる
  function drink(host, price) {
    const s = S();
    if (s.gold < price) return talk([[host, 'あら、お財布がさみしいみたいね。']]);
    s.gold -= price;
    s.drinks = s.drinkDay === s.day ? (s.drinks || 0) + 1 : 1;
    s.drinkDay = s.day;
    const before = G.clockText();
    G.passTime(s.drinks === 1 ? 150 + Math.floor(Math.random() * 60) : 210 + Math.floor(Math.random() * 60));
    const h = G.heal(G.maxHp() * 0.05);
    Sound.sfx('coin');
    G.save();
    render0();
    const L = [[host, G.pick(['はい、どうぞ。今日もおつかれさま。', 'ゆっくりしていって。', 'ほどほどにね。'])], ['hero', 'ぷはー…。']];
    L.push(['sys', `${h ? `少し体の痛みを忘れた。（HP +${h}）<br>` : ''}おしゃべりが止まらない。…気がつくと、${before}だった時計が <b>${G.clockText()}</b>。`]);
    L.push([host, pickRumor()]);
    if (s.drinks >= 3 || G.hourNow() >= 24) {
      L.push(['hero', 'もう一杯……あれ…？'], ['sys', '目の前がぐるぐる回って、そのまま眠りこんでしまった。']);
      return talk(L, () => wake('bench', 0.2));
    }
    if (s.drinks === 2) L.push(['sys', '（飲みすぎた…今夜はちゃんと眠れないかも。あしたがこわい）']);
    else L.push(['sys', '（お酒を飲んだ夜は眠りが浅い。あしたの朝がちょっと心配だ）']);
    talk(L);
  }

  function booksMenu() {
    const books = ST.BOOKS.filter((b) => b.place.includes(M.town.id));
    const hasShiori = (M.town.npcs || []).includes('shiori');
    const opts = books.map((b) => [`📖 ${esc(b.title)}`, () => (G.passTime(20), talk)([['sys', `<b>『${esc(b.title)}』</b>`], ...b.pages.map((t) => ['sys', esc(t)])], booksMenu)]);
    opts.push(['やめる', () => {}]);
    talk([['sys', hasShiori ? '本屋。シオリが店番をしながら原稿を書いている。立ち読み自由。' : '本屋。いろんな本が並んでいる。立ち読み自由。'], { choices: opts }]);
  }

  // 中古屋：日がわりの品ぞろえ。安いけど 欠陥つき（たまに 欠陥なし）
  function usedStock() {
    const s = S();
    const r = Chara.rng(Chara.hash('used' + M.town.id + s.day));
    const flaws = ['smelly', 'ugly', 'worn', 'smelly', 'ugly', 'worn', 'none'];
    const all = [...ST.GEAR.glove.map((g) => ['glove', g]), ...ST.GEAR.cloth.map((g) => ['cloth', g])].filter(([, g]) => g.need <= s.unlocked + 2);
    const out = [];
    for (let i = 0; i < 4 && all.length; i++) {
      const [slot, g] = all.splice(Math.floor(r() * all.length), 1)[0];
      out.push({ slot, g, flaw: flaws[Math.floor(r() * flaws.length)] });
    }
    return out;
  }
  function usedMenu() {
    shopScreen('♻️ 中古屋', null, '「新品の半額だよ。…ちょっとクセはあるけどね。返品はお断り。」', () => {
      const s = S();
      const rows = [{ head: `${s.day}日目の品ぞろえ（毎日入れかわる）` }];
      usedStock().forEach((u) => {
        const key = `${u.g.id}:${u.flaw}`;
        const owned = s.usedGear.includes(key);
        const p = priceOf(Math.round(u.g.price * (u.flaw === 'none' ? 0.6 : 0.45)));
        const fl = ST.FLAWS[u.flaw];
        rows.push({
          icon: u.slot === 'glove' ? '🧤' : '🥋', cls: u.flaw === 'none' ? 'relic' : '',
          name: `${u.g.name}（${fl.name}）`, sub: owned ? '持っている' : '中古',
          desc: `${u.slot === 'glove' ? `整体力 +${u.g.atk}` : `最大HP +${u.g.hp}`} ／ ${fl.desc}`,
          btn: owned ? '済' : `💰${p}`, ok: !owned && s.gold >= p,
          act: (re) => { s.gold -= p; s.usedGear.push(key); equipBest(); Sound.sfx('coin'); G.save(); re(); },
        });
      });
      if (!s.car.owned) {
        const p = priceOf(250);
        rows.push({ icon: '🛻', cls: 'relic', name: '中古の軽トラ（ボロい）', sub: '車', desc: 'ガソリン5Lつき。町の外で乗れる。', btn: `💰${p}`, ok: s.gold >= p, act: (re) => {
          s.gold -= p; s.car.owned = true; s.car.fuel = 5; Sound.sfx('levelup'); G.save(); G.toast('🛻 軽トラを手に入れた！', 'gold'); re();
        } });
      }
      rows.push({ head: 'いま身につけている物' });
      ['glove', 'cloth'].forEach((slot) => {
        const e = G.equipped(slot);
        rows.push({ icon: slot === 'glove' ? '🧤' : '🥋', name: e ? `${e.g.name}${e.flaw && e.flaw !== 'none' ? `（${ST.FLAWS[e.flaw].name}）` : ''}` : 'なし', desc: '' });
      });
      return rows;
    });
  }

  function gasMenu() {
    const s = S();
    const per = M.town.gasPrice;
    const need = s.car.max - s.car.fuel;
    if (need <= 0) return talk([['sys', '店員「満タンですよ〜。」']]);
    const p = need * per;
    talk([['sys', `店員「いらっしゃいませ〜。1L ${per}ゴールドです。」<br>⛽ ${s.car.fuel}/${s.car.max}`], { choices: [
      [`満タン（💰${p}）`, () => {
        if (s.gold < p) {
          const can = Math.floor(s.gold / per);
          if (can <= 0) return talk([['sys', 'お金が足りない…']]);
          s.gold -= can * per;
          s.car.fuel += can;
        } else { s.gold -= p; s.car.fuel = s.car.max; }
        Sound.sfx('coin');
        G.save();
        render0();
        talk([['sys', `⛽ ${s.car.fuel}/${s.car.max}になった。`]]);
      }],
      ['やめる', () => {}],
    ] }]);
  }

  // ================= 住まい＝整体院 =================
  function homeMenu() {
    const s = S();
    const home = ST.HOMES[s.home.tier];
    const town = townDef(s.home.town);
    const opts = [];
    if (s.clinicOpen) opts.push([`🙆 施術する（待っている客${s.customers.length}人）`, () => (s.customers.length ? leaveTo(clinicScreen) : talk([['sys', '今日のお客はもういない。眠れば明日のお客が来る。']]))]);
    else opts.push(['🙆 施術する', () => talk([['sys', s.lv >= 3 ? 'まだ開業の許しがない。テノヒラ村の道場で師匠に会おう。' : 'レベル3になったら、師匠が開業を許してくれるらしい。']])]);
    if (s.mom === 'myhouse' && home.where === 'house') opts.push(['💬 母さんと話す', () => talk([['mom', G.pick(['ここ、日当たりがいいね。', 'あんたの整体院、毎日にぎやかね。', '一緒に暮らせてうれしい。'])]])]);
    if (home.sleep) opts.push(['💤 眠る（つぎの日へ・HP全回復）', () => sleep('room', 0)]);
    else if (home.where === 'bench') opts.push(['💤 ここで野宿する（HP 30%回復）', () => sleep('bench', 0)]);
    if (s.spouse) opts.push([`💕 ${partner(s.spouse).name}と話す`, () => talk([[{ name: partner(s.spouse).name, look: partner(s.spouse).look }, G.pick(['おかえり！ 今日もおつかれさま。', 'ごはんできてるよ。', 'あなたの手、あったかいね。'])]])]);
    opts.push(['やめる', () => {}]);
    talk([['sys', `<b>${esc(home.name)}</b>（${esc(town.name)}）<br>評判${s.rep}`], { choices: opts }]);
  }

  // where: 'mom'（母さんの家）| 'inn'（宿屋）| 'room'（自分の部屋・家）| 'bench'（野宿）
  // where: 'mom'（母さんの家）| 'inn'（宿屋）| 'room'（自分の部屋・家）| 'bench'（野宿）
  function sleep(where, price) {
    const s = S();
    if (where !== 'inn' && G.hourNow() < 18) return talk([['hero', 'まだ明るい…。もう少し動ける。'], ['sys', `（眠れるのは18:00から。いまは${G.clockText()}）`]]);
    if (price && s.gold < price) return talk([['sys', 'お金が足りない…']]);
    s.gold -= price;
    wake(where, where === 'bench' ? 0.2 : 1);
  }

  // バーの うわさ。ふつうの 噂に、いま 行ける 洞窟（と 次の 洞窟）の ボスの 話を まぜる
  function pickRumor() {
    const lore = ST.BOSS_LORE.slice(0, Math.min(ST.BOSS_LORE.length, S().unlocked + 2)).map((l) => l.rumor);
    return G.pick(ST.RUMORS.concat(lore, lore));
  }

  // 外で 寝る日が 続いて いるとき、寝る前に 出す 警告
  function roughWarn() {
    const n = S().rough || 0;
    if (!n) return [];
    return [['sys', n >= 2 ? `（外で寝る日が${n}日続いている。もう体がもたない…。宿屋か家でちゃんと寝よう）` : '（昨日も外で寝た。続けると体をこわすかも…）']];
  }

  // 24時を 過ぎて 倒れる
  function collapse() {
    const s = S();
    const t = M && M.room && M.room.type;
    const mine = t && (t === 'mom' || (s.home.town === M.town.id && ST.HOMES[s.home.tier].where === t));
    // 人の 家・店の 中で 倒れたら ベンチ代わりには ならない。病院に 運ばれる（診察代は かかるが 体力は 回復する）
    if (t && !mine && t !== 'dojo') {
      const fee = priceOf(60);
      return talk([['hero', 'ふらふら…もう限界だ…。'], ['sys', `${esc(M.room.def.name || '人の家')}の中で眠りこんでしまった。…倒れているのを見つけた人が病院に運んでくれた。`]], () => wake('hospital', 1, { fee }));
    }
    talk([['hero', 'ふらふら…もう限界だ…。'], ['sys', 'その場で眠りこんでしまった。']], () => wake('bench', 0.2));
  }

  // 朝が来る。where: 'mom' | 'inn' | 'room' | 'bench' | 'dojo' | 'field'、rate: HP の回復割合
  function wake(where, rate, opts = {}) {
    G = window.G;
    const s = S();
    const before = s.hp;
    const lines = [];
    let wakeAt = 7 * 60;
    let hurt = 0;
    // ゆうべ 飲んだ：眠りが 浅く、寝坊して、頭が 痛い
    if (s.drinkDay === s.day && s.drinks > 0) {
      rate *= 0.5;
      hurt += 0.05 * s.drinks;
      wakeAt += 60 * Math.min(3, s.drinks + 1);
      lines.push(['hero', s.drinks >= 2 ? '頭がガンガンする……飲みすぎた……。' : 'うう…ちょっと頭が重い…。'], ['sys', 'お酒のせいで眠りが浅かった。（回復半分・寝坊）']);
      s.drinks = 0;
    }
    // 外で 寝る 日が 何日 続いているか（ちゃんとした 所で 寝たら 0 に 戻る）
    s.rough = where === 'bench' || where === 'field' ? (s.rough || 0) + 1 : 0;
    // 外で 寝ると 少ししか 回復しない。場所しだいで いろいろ 起きる
    if (where === 'bench' || where === 'field') {
      const kind = where === 'field' ? 'field' : townDef(s.town).theme;
      const roll = () => Math.random();
      if (where === 'bench') lines.push(['hero', 'ベンチは固いなあ…体のあちこちが痛い。']);
      else lines.push(['hero', '…草むらで寝ちゃった。']);
      if (roll() < 0.3) { hurt += 0.1; lines.push(['sys', '夜風で体が冷えきった…。（HP減少）']); }
      if (kind === 'field') {
        if (roll() < 0.3) { hurt += 0.15; lines.push(['sys', '寝ているところを病魔にかじられた！（HP減少）']); }
        const lost = Math.floor(s.gold * 0.1);
        if (lost && roll() < 0.5) { s.gold -= lost; lines.push(['sys', `💰${lost}落としてしまった…。`]); }
      } else {
        const city = kind === 'city' || kind === 'shitamachi';
        if (city && roll() < 0.3) {
          rate *= 0.5;
          wakeAt = 5 * 60;
          lines.push([{ name: 'おまわりさん', look: { skin: '#f3cfae', hair: '#2a2a3a', style: 'short', outfit: '#3a5a9a', pants: '#2a3a5a', extra: 'hat', extraColor: '#2a3a6a' } }, 'ちょっときみ、起きて。ここで寝ちゃだめだよ。…まだ朝の5時だけどね。']);
        }
        const thief = kind === 'shitamachi' ? 0.35 : kind === 'city' ? 0.25 : kind === 'town' ? 0.1 : 0.03;
        if (roll() < thief) {
          const items = Object.keys(G.ITEMS).filter((k) => s.items[k] > 0);
          if (s.gold >= 10 && (roll() < 0.6 || !items.length)) {
            const g = Math.floor(s.gold * (0.2 + roll() * 0.2));
            s.gold -= g;
            lines.push(['sys', `目が覚めたら財布が軽い…！ 💰${g}盗まれた。`]);
          } else if (items.length) {
            const k = G.pick(items);
            s.items[k]--;
            lines.push(['sys', `かばんが開いている…！ ${G.ITEMS[k].icon}${G.ITEMS[k].name}を盗まれた。`]);
          }
        }
        if (kind === 'rural' && roll() < 0.2) { rate += 0.2; lines.push(['sys', '誰かが毛布をかけてくれていた。…あったかい。']); }
      }
    }
    // 外で 寝る日が 続くと 体を こわす。2日目から HP が 減り、続くほど 大きく（最大 40%）。警告も 出す
    if (s.rough >= 2) {
      hurt += Math.min(0.4, 0.1 * (s.rough - 1));
      lines.push(['sys', s.rough >= 3 ? `外で寝る日が${s.rough}日続いている。体がボロボロだ…。（HP大きく減少）` : '外で寝る日が続いて、体が休まらない…。（HP減少）']);
      lines.push(['hero', s.rough >= 3 ? 'このままじゃ倒れる…。宿屋か家でちゃんと寝なきゃ…！' : 'そろそろちゃんとした所で寝ないとやばいな…。']);
    }
    // 人の 家で 倒れて 病院に 運ばれた：診察代が かかる（体力は 回復する）
    if (where === 'hospital') {
      const fee = opts.fee || 0;
      const pay = Math.min(s.gold, fee);
      s.gold -= pay;
      lines.push(['sys', '病院で目を覚ました。点滴を打たれて、ぐっすり眠れたようだ。'], ['sys', `診察代 💰${pay}ゴールド${pay < fee ? '（持ち合わせが足りない分は負けてもらった）' : ''}`]);
    }
    if (s.spouse) rate = Math.max(rate, 1);
    s.hp = Math.min(G.maxHp(), Math.round(s.hp + G.maxHp() * rate));
    if (hurt) s.hp = Math.max(1, s.hp - Math.round(G.maxHp() * hurt));
    s.day++;
    s.min = wakeAt;
    s.dayFought = false;
    newCustomers();
    const diff = s.hp - before;
    lines.push(['sys', `${s.day}日目の朝（${Math.floor(wakeAt / 60)}:00）。HP${diff >= 0 ? `が${diff}回復した` : `が${-diff}減った`}。（${s.hp}/${G.maxHp()}）`]);
    if (where === 'mom') {
      const ch = Math.min(ST.MOM.length - 1, Math.floor(s.unlocked / 3));
      lines.push(['mom', G.pick(ST.MOM[ch])]);
    }
    if (s.clinicOpen) lines.push(['sys', `${townDef(s.home.town).name}の整体院にお客が${s.customers.length}人来ている。`]);
    if (s.spouse && where === 'room') {
      const gift = G.gainGold(30 + s.unlocked * 10, true);
      lines.push([{ name: partner(s.spouse).name, look: partner(s.spouse).look }, `おはよう！ これ、少しだけど足しにして。（💰${gift}）`]);
    }
    // 家賃：持ち金に かかわらず 払うか 選べる（最後に 選択肢を 出す）
    if (!s.evicted && s.day >= s.rent.due) lines.push(...rentDue(where));
    if (where === 'dojo' || where === 'mom') s.town = 'village';
    G.save();
    G.view('<div class="center-screen night"><div class="moon">🌙</div><p>Zzz…</p></div>');
    Sound.sfx('heal');
    setTimeout(() => {
      // 家・宿・道場で 起きたら その 部屋の 中から 始まる
      const room = { mom: 'mom', dojo: 'dojo', inn: 'inn', room: ST.HOMES[s.home.tier].where, hospital: townDef(s.town).buildings.includes('hospital') ? 'hospital' : undefined }[where];
      if (where === 'field') World.enter();
      else enter({ fresh: true, room, quiet: true });
      talk(lines);
    }, 900);
  }

  // 家賃の日の 朝。家（母さんの家）に いれば ヤスダが 来る。留守なら 電話が 来る。
  // 払う／待ってもらう（1回目は 猶予、滞納中なら 追い出し）／家なら 居留守も 選べる
  function rentDue(where) {
    const s = S();
    const r = s.rent;
    const home = where === 'mom';
    const evictFn = home ? evictNow : evictPhone;
    const L = home
      ? [['sys', '朝、大家のヤスダが家賃を取りに来た。']]
      : [['sys', '📞 電話が鳴った。…大家のヤスダからだ。'], ['yasuda', '家に寄ったけど留守だったよ。']];
    L.push(['yasuda', r.overdue ? `たまってる家賃${r.amount}G、今日こそ払ってもらうよ。` : `家賃${r.amount}G、お願いね。`]);
    const pay = () => {
      s.gold -= r.amount;
      r.overdue = 0;
      r.due = s.day + ST.RENT.period;
      G.save();
      Sound.sfx('coin');
      render0();
      talk([['yasuda', home ? `${r.amount}G、たしかに。次は${r.due}日目ね。` : `振り込み確認したよ。次は${r.due}日目ね。`]]);
    };
    // 払わない。1回目は 猶予、2回目は 追い出し
    const skip = (lines) => {
      // 追い出しの 会話。家なら 玄関を たたく 音（1行目）から 出す（2026-12-19 ユーザー判断）。電話は 着信を とばして 続ける
      if (r.overdue) return talk(lines, () => (home ? evictFn(0) : evictFn(1)));
      r.overdue = 1;
      r.due = s.day + ST.RENT.grace;
      G.save();
      talk([...lines, ['yasuda', `…しょうがないな。${ST.RENT.grace}日だけ待つよ。`],
        ['sys', `<span class="warn">${r.due}日目の朝までに家賃を払わないと、家を追い出される！</span><br>（母さんの家で先に払うこともできる）`]]);
    };
    const warn = r.overdue ? '（家を追い出される）' : `（${ST.RENT.grace}日待ってもらう）`;
    L.push({ text: `家賃${r.amount}G。持ち金 💰${s.gold}`, plain: true, choices: [
      ...(s.gold >= r.amount ? [[`💴 払う（💰${r.amount}）`, pay]] : []),
      [`${s.gold >= r.amount ? '払わない' : '払えない'}${warn}`, () => skip([['hero', s.gold >= r.amount ? '…すみません、今は払えません。' : '…すみません、お金が足りなくて。']])],
      ...(home ? [[`🤫 居留守を使う${warn}`, () => skip([['sys', '息をひそめて、布団にもぐった。'], ['yasuda', '…おーい。いないのかい？ …いるのはわかってるんだよ。']])]] : []),
    ] });
    return L;
  }

  // 家賃を 2回 払えず、家を 追い出される
  function evictNow(from = 0) {
    // 家の 部屋の 中。ヤスダと 役場の 人は 玄関（出口マットの 前）に 立ったまま 話す
    const visitors = [
      { id: 'yasuda', name: ST.NAMES.yasuda, look: ST.LOOKS.yasuda, x: EXIT.x, y: EXIT.y, dir: 'up' },
      { id: 'officer', name: ST.NAMES.officer, look: ST.LOOKS.officer, x: EXIT.x + 1, y: EXIT.y - 1, dir: 'up' },
    ].map((v) => ({ ...v, px: v.x, py: v.y, home: { x: v.x, y: v.y }, fixed: true, next: Infinity, story: false }));
    Sound.bgm('rest');
    talk([
      { fn: () => { if (M.room) NPCS.push(...visitors); } },
      ...ST.EVICTION.slice(from),
      { fn: () => doEvict() },
    ], () => { if (M.room) exitRoom(); else render0(); });
  }
  function evictPhone(from = 0) {
    Sound.bgm('rest');
    talk(ST.EVICTION_PHONE.slice(from), () => { doEvict(); render0(); });
  }
  function doEvict() {
    const s = S();
    s.evicted = true;
    s.mom = 'hospital';
    s.car.owned = false;
    s.car.on = false;
    s.car.fuel = 0;
    s.rent.overdue = 0;
    s.flags.evictedOnce = true;
    G.save();
  }

  function newCustomers() {
    const s = S();
    if (!s.clinicOpen) { s.customers = []; return; }
    const town = townDef(s.home.town);
    const n = Math.max(1, ST.HOMES[s.home.tier].cap + town.cap);
    const r = Math.random;
    const pk = (a) => a[Math.floor(r() * a.length)];
    s.customers = [];
    for (let i = 0; i < n; i++) {
      const nasty = r() < town.nasty + Math.min(0.15, s.rep / 400);
      const topic = Math.floor(r() * (s.unlocked + 1));
      if (town.id === 'genkai') {
        // 限界集落：来るのは 近所の お年寄りだけ
        const G2 = ST.GENKAI_CUSTOMERS;
        s.customers.push({
          name: pk(G2.names),
          look: { skin: pk(ST.SKIN), hair: pk(['#e8e6ef', '#d8d4e0', '#c8c8d0']), style: pk(['bald', 'bun', 'short']), outfit: pk(ST.OUTFIT), pants: '#6a5a5a', extra: pk(['glasses', 'hat', undefined]) },
          topic,
          nasty: false,
          line: pk(G2.lines),
        });
        continue;
      }
      s.customers.push({
        name: `${pk(ST.CUSTOMER_JOBS)}の${pk(ST.CUSTOMER_NAMES)}`,
        look: { skin: pk(ST.SKIN), hair: pk(ST.HAIR), style: pk(ST.STYLES), outfit: pk(ST.OUTFIT), pants: '#5c5f8f', extra: pk(ST.EXTRAS) },
        topic,
        nasty,
        line: nasty ? pk(ST.NASTY_LINES) : pk(ST.NICE_LINES),
      });
    }
  }

  function clinicScreen() {
    const s = S();
    const home = ST.HOMES[s.home.tier];
    const town = townDef(s.home.town);
    const smelly = G.hasFlaw('smelly') ? 0.9 : 1;
    const feeOf = (c) => Math.round((30 + c.topic * 10) * home.fee * town.fee * (1 + s.rep / 150) * (c.nasty ? 2 : 1) * smelly);
    G.view(
      `${G.statusBar()}<div class="page">
        <h2>🙆 ${esc(S().name)}整体院</h2>
        <p class="small-note">${esc(home.name)}（${esc(town.name)}）／ 評判${s.rep} ／ 施術${s.stats.treated || 0}人</p>
        ${s.customers.map((c, k) => `<button class="cust ${c.nasty ? 'nasty' : ''}" data-act="treat" data-arg="${k}">
          <img src="${Chara.portrait(c.look, 64, c.nasty ? 'angry' : '').toDataURL()}" alt="">
          <span><b>${esc(c.name)}</b>${c.nasty ? ' <span class="tag weak">やっかい</span>' : ''}<br><small>「${esc(G.STAGES[c.topic].topic)}がつらい」料金 💰${feeOf(c)}${c.nasty ? ' ＋経験値たっぷり' : ''}</small></span>
        </button>`).join('') || '<p class="empty">今日のお客はみんな帰った。</p>'}
        <p class="small-note">ふつうの客は1問。やっかいな客はむずかしめの3問で、2問正解すれば満足する。</p>
      </div>
      <nav class="menu"><button class="btn wide" data-act="back">もどる</button></nav>`,
      {
        treat: (k) => treat(Number(k), feeOf(s.customers[Number(k)])),
        back: () => enter({ at: 'home' }),
      }
    );
  }

  function treat(k, fee) {
    const s = S();
    G.passTime(s.customers[k].nasty ? 90 : 45);
    const c = s.customers[k];
    const who = { name: c.name, look: c.look };
    const pool = G.AREAS[c.topic].quizzes;
    const source = (used) => {
      let p = pool.filter((q) => !used.has(q.id) && (!c.nasty || q.d >= 2));
      if (!p.length) p = pool.filter((q) => !used.has(q.id));
      if (!p.length) p = pool;
      if (c.nasty) p = p.slice().sort((a, b) => b.d - a.d).slice(0, Math.max(3, Math.ceil(p.length / 2)));
      return G.pick(p);
    };
    busy = true;
    G.view(`<div class="center-screen"><img class="cust-big" src="${Chara.portrait(c.look, 120, c.nasty ? 'angry' : '').toDataURL()}" alt=""></div>`);
    talk([[who, c.line, c.nasty ? 'angry' : ''], ['hero', 'では、診ていきますね。']], () => {
      G.calmQuiz({
        head: `🙆 施術：${esc(c.name)}`,
        intro: c.nasty ? '（むずかしい質問が3つ来る。2つ当てれば満足してもらえる）' : `（「${esc(G.STAGES[c.topic].topic)}」の知識で施術しよう）`,
        count: c.nasty ? 3 : 1,
        source,
        onDone: (correct) => {
          const ok = c.nasty ? correct >= 2 : correct >= 1;
          s.customers.splice(k, 1);
          s.stats.treated = (s.stats.treated || 0) + 1;
          let ups = [];
          let msg;
          let reply;
          if (ok) {
            const g = G.gainGold(fee);
            const xp = c.nasty ? 25 + c.topic * 8 : 4 + c.topic * 2;
            ups = G.gainXp(xp);
            s.rep += c.nasty ? 3 : 1;
            if (c.nasty) s.stats.nasty = (s.stats.nasty || 0) + 1;
            reply = c.nasty ? '……ふん。まあ、悪くはなかったわ。また来てあげる。' : 'わあ、体がかるい！ ありがとう！';
            msg = `💰 ${g}ゴールド ／ けいけんち +${xp} ／ 評判 +${c.nasty ? 3 : 1}`;
            Sound.sfx('coin');
          } else {
            const g = G.gainGold(Math.round(fee / 4), true);
            s.rep = Math.max(0, s.rep - 2);
            reply = c.nasty ? 'ほらやっぱり。お金返して…とは言わないけど。' : 'うーん…あんまり変わらないかも。';
            msg = `💰 ${g}ゴールド（少しだけ）／ 評判 -2`;
            Sound.sfx('wrong');
          }
          G.save();
          G.view(`<div class="center-screen"><img class="cust-big" src="${Chara.portrait(c.look, 120, ok ? '' : 'sad').toDataURL()}" alt=""></div>`);
          talk([[who, reply, ok ? '' : 'sad'], ['sys', msg]], () => G.showLevelUps(ups, () => { G.closeModal(); clinicScreen(); }));
        },
      });
    });
  }

  // ================= 道場・書庫 =================
  function dojoMenu() {
    const s = S();
    const L = [];
    // 師匠自身が患者（最後のステージ）
    const last = G.STAGES.length - 1;
    if (s.cleared.includes(last) && !s.flags['thx' + last]) {
      s.flags['thx' + last] = true;
      G.save();
      return talk([['shisho', '弟子よ。おぬしのおかげでわしの足もほれ、この通りじゃ。'], ['shisho', 'もう教えることはない。…と言いたいが、学びに終わりはないぞ。']]);
    }
    if (!s.clinicOpen && s.lv >= 3) {
      return talk([
        ['shisho', 'ほう、レベル3になったか。手つきも様になってきたのう。'],
        ['shisho', 'よかろう。今日から整体の店を開くことを許す。'],
        ['shisho', '最初は店も何もない。ひろばのベンチで「整体やってます」と札を出すところからじゃ。ほっほっ。'],
        ['shisho', '稼いでテントを買い、部屋を借り、いつかは母を呼べる家を持て。'],
        { fn: () => { s.clinicOpen = true; newCustomers(); G.save(); } },
        ['sys', '🎉 整体院を開業した！<br>ひろばのベンチで「施術する」とお客を診られる。<br>眠るたびに新しいお客が来る。'],
        ['shisho', 'やっかいな客ほど、おぬしを鍛えてくれる。逃げるでないぞ。'],
      ]);
    }
    const opts = [
      ['🥋 稽古をつけてもらう（1日1回）', () => {
        if (s.trainedDay === s.day) return talk([['shisho', '今日の稽古は終わりじゃ。体を休めよ。']]);
        s.trainedDay = s.day;
        G.passTime(60);
        G.save();
        leaveTo(() => G.training(() => enter()));
      }],
      ['💬 話を聞く', () => talk([['shisho', G.pick(G.WORDS.length ? G.WORDS : ['…'])]])],
      ['やめる', () => {}],
    ];
    if (!s.clinicOpen) opts.splice(1, 0, ['開業のこと', () => talk([['shisho', `店を開くのはレベル3になってからじゃ。（いまLv${s.lv}）`]])]);
    talk([['shisho', 'よう来た。'], { choices: opts }]);
  }

  // ================= 結婚相談所 =================
  const partner = (id) => ST.PARTNERS.find((p) => p.id === id);
  function agencyMenu() {
    const s = S();
    const fee = priceOf(ST.AGENCY.fee);
    if (s.spouse) return talk([['ohana', `${esc(partner(s.spouse).name)}さんとお幸せに〜！ 式の写真、飾ってあるわよ。`]]);
    if (!s.agency) {
      return talk([
        ['ohana', 'いらっしゃい！ ここは結婚相談所「えにし」よ〜。'],
        ['ohana', `入会金は${fee.toLocaleString()}ゴールド。それと…住所がないと入会できないの。`],
        { choices: [[`入会する（💰${fee.toLocaleString()}）`, () => {
          if (s.home.tier < ST.AGENCY.needHome) return talk([['ohana', 'あら、ベンチ暮らし？ せめてテントくらいは用意してね。']]);
          if (s.gold < fee) return talk([['ohana', 'お金が足りないみたい。整体院でがんばって！']]);
          s.gold -= fee;
          s.agency = true;
          G.save();
          Sound.sfx('levelup');
          talk([['ohana', 'ようこそ〜！ さっそく素敵な方々をご紹介するわね。']], agencyMenu);
        }], ['やめる', () => {}]] },
      ]);
    }
    const opts = ST.PARTNERS.map((p) => [`💗 ${p.name}（好感度${s.love[p.id] || 0}）`, () => partnerMenu(p)]);
    opts.push(['やめる', () => {}]);
    talk([['ohana', 'どなたと会う？ デートは1日1回までよ。'], { choices: opts }]);
  }

  function partnerMenu(p) {
    const s = S();
    const who = { name: p.name, look: p.look };
    const love = s.love[p.id] || 0;
    if (!s.flags['met_' + p.id]) {
      s.flags['met_' + p.id] = true;
      G.save();
      return talk([[who, p.intro], ['ohana', `ヒント：${esc(p.name)}さんは「${esc(p.hint)}」らしいわよ。`]], () => partnerMenu(p));
    }
    const ring = priceOf(ST.AGENCY.ring);
    const opts = ST.DATE_SPOTS.map((sp) => {
      const pr = priceOf(sp.price);
      return [`${sp.name}${pr ? `（💰${pr}）` : ''}`, () => goDate(p, sp, pr)];
    });
    if (love >= 100) opts.unshift([`💍 プロポーズする（指輪 💰${ring.toLocaleString()}）`, () => propose(p, ring)]);
    opts.push(['もどる', agencyMenu]);
    talk([[who, love >= 100 ? 'ねえ…最近、あなたのことばかり考えてる。' : love >= 50 ? 'また会えてうれしい！' : 'こんにちは。今日はどこへ行く？'], { choices: opts }]);
  }

  function goDate(p, sp, price) {
    const s = S();
    const who = { name: p.name, look: p.look };
    if (s.datedDay === s.day) return talk([['ohana', '今日はもうデートしたでしょ〜。また明日ね。']]);
    if (s.gold < price) return talk([['sys', 'お金が足りない…']]);
    s.gold -= price;
    s.datedDay = s.day;
    G.passTime(120);
    const liked = p.like === sp.id;
    let gain = sp.gain * (liked ? 2 : 1);
    G.save();
    // デート中に 体のことを 聞かれる → クイズ
    const q = G.pick(G.ALLQ.filter((x) => x.area <= s.unlocked));
    const ch = G.shuffle(q.c.map((t, i) => ({ t, ok: i === q.a })));
    talk([
      ['sys', `${sp.name}へ出かけた。`],
      [who, liked ? 'わあ…ここ、すごく好き！' : G.pick(p.lines)],
      [who, 'ねえ、整体師さんに聞いてみたかったんだけど…'],
      { text: `${esc(p.name)}「${esc(q.q)}」`, plain: true, choices: ch.map((c) => [esc(c.t), () => {
        const right = c.ok;
        G.recordAnswer(q, right);
        gain += right ? 6 : 1;
        if (G.hasFlaw('ugly')) gain = Math.max(1, Math.round(gain * 0.7));
        s.love[p.id] = Math.min(100, (s.love[p.id] || 0) + gain);
        G.save();
        Sound.sfx(right ? 'heal' : 'wrong');
        talk([
          [who, right ? 'すごい！ そうなんだ…かっこいいね。' : `えっ、そうなの？ …本で読んだのとちがうかも。<br><small>（正解：${esc(q.c[q.a])}）</small>`],
          ['sys', `💗 好感度 +${gain}（${s.love[p.id]}/100）${liked ? '<br>好きな場所だったようだ！' : ''}`],
        ], () => render0());
      }]) },
    ]);
  }

  function propose(p, ring) {
    const s = S();
    const who = { name: p.name, look: p.look };
    if (s.home.tier < 3) return talk([['ohana', 'プロポーズの前に…ふたりで住める所がいるわよ？（レンタルスペース以上）']]);
    if (s.gold < ring) return talk([['ohana', '指輪のお金が足りないわ〜。']]);
    s.gold -= ring;
    s.spouse = p.id;
    G.save();
    Sound.sfx('levelup');
    talk([
      ['hero', `${esc(p.name)}さん。…結婚してください。`],
      [who, '……はい！ よろこんで！'],
      ['ohana', 'おめでとう〜〜〜！！ 🎉'],
      ['sys', `💍 ${esc(p.name)}と結婚した！<br>毎朝お小遣いをくれて、どこで寝てもHPが全回復する。`],
    ], () => render0());
  }

  window.Town = { enter, talk, wake };
  // 動作確認用
  window.Town.__debug = {
    // tools/check_rooms.mjs が 部屋の 通れる・話しかけられるを 調べる のに 使う
    estateMenu, collapse, innMenu, roomDef, makeRoom, hostNpc, roomGeom: () => ({ OX, OY, RW, RH, EXIT }),
    prepareRooms: (id) => { G = window.G; W = 24; H = 18; M = { town: townDef(id), grid: [], blds: [] }; },
    get M() { return M; }, get P() { return P; }, get NPCS() { return NPCS; },
    building: (type) => enterBuilding(M.blds.find((b) => b.type === type)),
    homeMenu, sleep, clinicScreen, momMenu, hospitalMenu, evictNow, enterRoom, exitRoom, get inside() { return M && M.room ? M.room.type : null; }, agencyMenu, talkNpc: (id) => talkNpc(NPCS.find((n) => n.id === id)),
    camera: () => camera(), get T() { return T; },
    layers: () => { if (!staticLayer) drawStatic(); return [staticLayer, upperLayer]; },
  };
})();
