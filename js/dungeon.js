// dungeon.js — 六層の 洞窟の中。歩いて 探索し、病魔に 出くわすと クイズで 戦う。
// 部屋と 通路で できた 迷路に、宝箱・強敵・ふしぎな石碑・休憩所（たき火と 人）・ボスを 置く。
// 地図は run.seed から 毎回 同じ形に 作り直せるので、セーブには 位置と 開けた宝箱などだけを 残す。
(function () {
  'use strict';
  const ST = window.STORY;
  const LINE = Chara.LINE;
  const W = 30;
  const H = 24;
  const PIX = 16;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let G = null;
  const S = () => G.S;
  const run = () => G.S.run;

  // ================= 地図づくり =================
  let D = null; // { stage, seed, floor: Uint8Array, rooms, roomAt: Int16Array, objs, start }
  const idx = (x, y) => y * W + x;
  const isFloor = (x, y) => x >= 0 && y >= 0 && x < W && y < H && D.floor[idx(x, y)] === 1;

  function gen(stage, seed) {
    const r = Chara.rng(seed);
    const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    const floor = new Uint8Array(W * H);
    const roomAt = new Int16Array(W * H).fill(-1);
    const CW = 3;
    const CH = 3;
    const cw = Math.floor((W - 2) / CW);
    const ch = Math.floor((H - 2) / CH);
    // 9つの 区画に 1つずつ 部屋。2つは 小さな 曲がり角（部屋にしない）
    const junctions = new Set();
    while (junctions.size < 2) junctions.add(ri(0, 8));
    const rooms = [];
    for (let cy = 0; cy < CH; cy++)
      for (let cx = 0; cx < CW; cx++) {
        const k = cy * CW + cx;
        let w;
        let h;
        if (junctions.has(k)) { w = 1; h = 1; }
        else { w = ri(4, 6); h = ri(3, 4); }
        const x = 1 + cx * cw + 1 + ri(0, Math.max(0, cw - w - 2));
        const y = 1 + cy * ch + 1 + ri(0, Math.max(0, ch - h - 2));
        rooms.push({ k, cx, cy, x, y, w, h, j: junctions.has(k), links: [] });
      }
    rooms.forEach((rm, i) => {
      for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) { floor[idx(x, y)] = 1; if (!rm.j) roomAt[idx(x, y)] = i; }
    });
    // 区画を 木の形に つなぐ（行き止まりが できる）＋ 1本だけ 輪を 作る
    const seen = new Set([0]);
    const stack = [0];
    const nb = (k) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [rooms[k].cx + dx, rooms[k].cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < CW && y < CH).map(([x, y]) => y * CW + x);
    const edges = [];
    while (stack.length) {
      const k = stack[stack.length - 1];
      const nx = nb(k).filter((n) => !seen.has(n));
      if (!nx.length) { stack.pop(); continue; }
      const n = nx[Math.floor(r() * nx.length)];
      seen.add(n);
      edges.push([k, n]);
      stack.push(n);
    }
    for (let t = 0; t < 20; t++) {
      const a = ri(0, 8);
      const n = nb(a)[ri(0, nb(a).length - 1)];
      if (!edges.some(([p, q]) => (p === a && q === n) || (p === n && q === a))) { edges.push([a, n]); break; }
    }
    const center = (rm) => [rm.x + Math.floor(rm.w / 2), rm.y + Math.floor(rm.h / 2)];
    edges.forEach(([a, b]) => {
      rooms[a].links.push(b);
      rooms[b].links.push(a);
      let [x, y] = center(rooms[a]);
      const [tx, ty] = center(rooms[b]);
      const horizFirst = r() < 0.5;
      const dig = () => { floor[idx(x, y)] = 1; };
      dig();
      if (horizFirst) { while (x !== tx) { x += Math.sign(tx - x); dig(); } while (y !== ty) { y += Math.sign(ty - y); dig(); } }
      else { while (y !== ty) { y += Math.sign(ty - y); dig(); } while (x !== tx) { x += Math.sign(tx - x); dig(); } }
    });
    // 入口：角の 部屋。ボス：入口から いちばん 遠い 部屋
    const real = rooms.map((rm, i) => i).filter((i) => !rooms[i].j);
    const corners = real.filter((i) => [0, 2, 6, 8].includes(rooms[i].k));
    const startRoom = corners.length ? corners[ri(0, corners.length - 1)] : real[0];
    const dist = new Array(9).fill(-1);
    dist[startRoom] = 0;
    const q = [startRoom];
    while (q.length) { const k = q.shift(); rooms[k].links.forEach((n) => { if (dist[n] < 0) { dist[n] = dist[k] + 1; q.push(n); } }); }
    const byDist = real.filter((i) => i !== startRoom).sort((a, b) => dist[b] - dist[a]);
    const bossRoom = byDist[0];
    const rest = byDist.slice(1);
    // 休憩所は 道の なかほど
    const restRoom = rest.splice(Math.floor(rest.length / 2), 1)[0];
    // 宝箱は 行き止まりの 部屋から
    rest.sort((a, b) => rooms[a].links.length - rooms[b].links.length);
    const chestRooms = rest.slice(0, 3);
    const tabletRoom = rest[3] !== undefined ? rest[3] : null;

    D = { stage, seed, floor, rooms, roomAt, objs: [], start: null, bossRoom, restRoom, startRoom };
    // 部屋の ふちで、通路の 出入り口や 真ん中の 線を ふさがない マス
    const used = new Set();
    const spots = (i, prefTop) => {
      const rm = rooms[i];
      const [mx, my] = center(rm);
      const out = [];
      for (let y = rm.y; y < rm.y + rm.h; y++)
        for (let x = rm.x; x < rm.x + rm.w; x++) {
          const edge = x === rm.x || y === rm.y || x === rm.x + rm.w - 1 || y === rm.y + rm.h - 1;
          if (!edge || x === mx || y === my || used.has(idx(x, y))) continue;
          const door = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isFloor(x + dx, y + dy) && roomAt[idx(x + dx, y + dy)] !== i);
          if (door) continue;
          out.push({ x, y });
        }
      if (prefTop) out.sort((a, b) => a.y - b.y || a.x - b.x);
      return out;
    };
    const put = (i, o, prefTop = true) => {
      const sp = spots(i, prefTop);
      if (!sp.length) return null;
      const s = prefTop ? sp[0] : sp[Math.floor(r() * sp.length)];
      used.add(idx(s.x, s.y));
      const obj = { ...o, x: s.x, y: s.y };
      D.objs.push(obj);
      return obj;
    };
    // 入口の 階段
    const stairs = put(startRoom, { id: 'stairs', type: 'stairs', solid: false });
    D.start = stairs ? { x: stairs.x, y: stairs.y + 1 } : { x: center(rooms[startRoom])[0], y: center(rooms[startRoom])[1] };
    if (!isFloor(D.start.x, D.start.y)) D.start = { x: center(rooms[startRoom])[0], y: center(rooms[startRoom])[1] };
    put(bossRoom, { id: 'boss', type: 'boss', solid: true });
    put(restRoom, { id: 'npc', type: 'npc', solid: true });
    put(restRoom, { id: 'fire', type: 'fire', solid: true });
    chestRooms.forEach((i, n) => {
      const c = put(i, { id: 'chest' + n, type: 'chest', solid: true, relic: n === 0 });
      // 1つめの 宝箱（お守り入り）は 強敵が 守っている
      if (c && n === 0) put(i, { id: 'elite', type: 'elite', solid: true, guards: c.id });
    });
    // 石碑の 部屋は ときどき 回復の 泉や、なぜか 誰かが 住んでいる 部屋に なる
    D.tabletKind = 'tablet';
    if (tabletRoom !== null) {
      const v = r();
      D.tabletKind = v < 0.4 ? 'tablet' : v < 0.65 ? 'spring' : 'home';
      if (D.tabletKind === 'tablet') put(tabletRoom, { id: 'tablet', type: 'tablet', solid: true });
      else if (D.tabletKind === 'spring') put(tabletRoom, { id: 'spring', type: 'spring', solid: true });
      else {
        put(tabletRoom, { id: 'resident', type: 'resident', solid: true, who: Math.floor(r() * ST.HOME_FOLKS.length) }, false);
        ['bed', 'table', 'shelf'].forEach((k) => put(tabletRoom, { id: 'furn_' + k, type: 'furn', kind: k, solid: true }, false));
      }
    }
    // 住人の 部屋は 家具が 隅で ふさぎあって 届かなく なることが あるので、届かない ものは 取り除く
    if (D.tabletKind === 'home') {
      const reach = new Set([idx(D.start.x, D.start.y)]);
      const q = [[D.start.x, D.start.y]];
      const blocked = (x, y) => !isFloor(x, y) || D.objs.some((o) => o.x === x && o.y === y && o.solid);
      while (q.length) {
        const [x, y] = q.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (blocked(x + dx, y + dy) || reach.has(idx(x + dx, y + dy))) continue;
          reach.add(idx(x + dx, y + dy));
          q.push([x + dx, y + dy]);
        }
      }
      const ok = (o) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach.has(idx(o.x + dx, o.y + dy)));
      D.objs = D.objs.filter((o) => !((o.type === 'furn' || o.type === 'resident') && !ok(o)));
      if (!D.objs.some((o) => o.type === 'resident')) {
        D.objs = D.objs.filter((o) => o.type !== 'furn');
        D.tabletKind = 'tablet';
        put(tabletRoom, { id: 'tablet', type: 'tablet', solid: true });
      }
    }
    // 落とし穴：床の ひび割れの 下に 仕込まれている（踏むと HP が 少し 減る）。入口・休憩所・ボスの 部屋には 置かない
    D.traps = [];
    for (let t = 0; t < 40 && D.traps.length < 4; t++) {
      const x = ri(1, W - 2);
      const y = ri(1, H - 2);
      const room = roomAt[idx(x, y)];
      if (!isFloor(x, y) || used.has(idx(x, y)) || room === startRoom || room === restRoom || room === bossRoom) continue;
      if (Math.abs(x - D.start.x) + Math.abs(y - D.start.y) < 6 || D.traps.some((q) => Math.abs(q.x - x) + Math.abs(q.y - y) < 4)) continue;
      D.traps.push({ x, y });
    }
    // 床の 飾り（通れる）
    D.deco = [];
    for (let k = 0; k < 40; k++) {
      const x = ri(1, W - 2);
      const y = ri(1, H - 2);
      if (isFloor(x, y) && !used.has(idx(x, y))) D.deco.push({ x, y, t: ri(0, 2) });
    }
  }

  // ================= 状態 =================
  let canvas = null;
  let ctx = null;
  let staticLayer = null;
  let T = 30;
  let raf = 0;
  let last = 0;
  let P = null;
  let busy = false;
  DBG.probe(() => (busy ? '洞窟busy' : ''));
  let steps = 0;
  let seen = null;

  const objAt = (x, y) => D.objs.find((o) => o.x === x && o.y === y && !gone(o));
  function gone(o) {
    const rn = run();
    if (o.type === 'elite') return rn.beaten.includes(o.id);
    return false;
  }
  const solid = (x, y) => {
    if (!isFloor(x, y)) return true;
    const o = objAt(x, y);
    return !!(o && o.solid);
  };

  // 見えた マス（霧が 晴れる）：まわり 2マスと、入った 部屋 まるごと
  function reveal() {
    const mark = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) seen[idx(x, y)] = 1; };
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(P.x + dx, P.y + dy);
    const ri = D.roomAt[idx(P.x, P.y)];
    if (ri >= 0) {
      const rm = D.rooms[ri];
      for (let y = rm.y - 1; y <= rm.y + rm.h; y++) for (let x = rm.x - 1; x <= rm.x + rm.w; x++) mark(x, y);
    }
    run().seen = packSeen();
  }
  const packSeen = () => { let s = ''; for (let i = 0; i < seen.length; i += 6) { let v = 0; for (let b = 0; b < 6; b++) v |= (seen[i + b] || 0) << b; s += String.fromCharCode(48 + v); } return s; };
  const unpackSeen = (s) => { const a = new Uint8Array(W * H); if (s) for (let i = 0; i < s.length; i++) { const v = s.charCodeAt(i) - 48; for (let b = 0; b < 6; b++) if (i * 6 + b < a.length) a[i * 6 + b] = (v >> b) & 1; } return a; };

  // ================= 移動 =================
  const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function updatePlayer(dt) {
    if (!P.path.length) {
      const d = Pad.held;
      if (d) {
        const [dx, dy] = STEP[d];
        P.dir = d;
        if (!solid(P.x + dx, P.y + dy)) P.path = [{ x: P.x + dx, y: P.y + dy }];
        else if (!P.bumped) {
          // ぶつかった 相手が 強敵や ボスなら 戦い
          const o = objAt(P.x + dx, P.y + dy);
          P.bumped = true;
          if (o && (o.type === 'elite' || o.type === 'boss')) interact(o);
        }
      } else P.bumped = false;
      // 押し続けている 間は 止まらずに 次の マスへ
      if (!P.path.length) { P.moving = false; return; }
    }
    P.moving = true;
    const t = P.path[0];
    const dx = t.x - P.px;
    const dy = t.y - P.py;
    const sp = 5 * dt;
    const d = Math.hypot(dx, dy);
    P.anim += dt * 8;
    if (d <= sp) {
      P.px = P.x = t.x;
      P.py = P.y = t.y;
      P.path.shift();
      P.bumped = false;
      stepped();
    } else {
      P.px += (dx / d) * sp;
      P.py += (dy / d) * sp;
    }
  }

  function stepped() {
    const rn = run();
    rn.pos = { x: P.x, y: P.y };
    reveal();
    G.passTime(3);
    if (G.hourNow() >= 24) {
      P.path = [];
      G.save();
      busy = true;
      return Town.talk([['hero', 'ふらふら… もう 歩けない…。'], ['sys', '洞窟の 中で 倒れるように 眠りこんだ。']], () => { leave(); Town.wake('field', 0.15); });
    }
    const o = objAt(P.x, P.y);
    if (o && o.type === 'stairs') return askExit();
    // 落とし穴（ひび割れた 床）
    const ti = D.traps.findIndex((t) => t.x === P.x && t.y === P.y);
    rn.traps = rn.traps || [];
    if (ti >= 0 && !rn.traps.includes(ti)) {
      rn.traps.push(ti);
      P.path = [];
      const dmg = Math.max(3, Math.round(G.maxHp() * 0.06));
      S().hp = Math.max(1, S().hp - dmg);
      Sound.sfx('hurt');
      G.save();
      updateHud();
      return Town.talk([['sys', `かちり、と 床が 抜けた！ 落とし穴だ…！<br>（HP -${dmg}。ひび割れた 床には 気を つけよう）`]]);
    }
    // 休憩所と ボスの 部屋では 出くわさない
    const ri = D.roomAt[idx(P.x, P.y)];
    // ボスの 部屋に はじめて 入ったら、不穏な 気配を 知らせる（怖さを 前もって 伝える）
    if (ri === D.bossRoom && !rn.used.includes('bossroom')) {
      rn.used.push('bossroom');
      G.save();
      P.path = [];
      const lore = ST.BOSS_LORE[rn.stage];
      if (lore) return Town.talk([['sys', lore.warn], ['sys', '…この 先に、何かが いる。']]);
    }
    if (ri === D.restRoom || ri === D.bossRoom) return;
    steps++;
    if (steps < 6) return;
    if (Math.random() < (ri >= 0 ? 0.05 : 0.08)) {
      steps = 0;
      P.path = [];
      G.save();
      encounter();
    }
  }

  function encounter() {
    busy = true;
    const flash = document.createElement('div');
    flash.className = 'encounter-fx';
    document.body.appendChild(flash);
    Sound.sfx('hurt');
    setTimeout(() => {
      flash.remove();
      leave();
      G.dungeonBattle('battle', () => enter());
    }, 550);
  }

  function askExit() {
    Town.talk([['sys', '入口の 階段だ。'], { choices: [['外に 出る', () => { G.save(); leave(); World.enter(); }], ['探索を つづける', () => {}]] }]);
  }

  // ================= 調べる =================
  function pressA() {
    if (busy || P.path.length) return;
    const o0 = objAt(P.x, P.y);
    if (o0 && o0.type === 'stairs') return askExit();
    const [dx, dy] = STEP[P.dir];
    const o = objAt(P.x + dx, P.y + dy);
    if (o) interact(o);
  }

  function layerOf(stage) { return G.layerOf(stage); }

  function interact(o) {
    const rn = run();
    const st = G.STAGES[rn.stage];
    if (o.type === 'chest') {
      if (rn.opened.includes(o.id)) return Town.talk([['sys', '宝箱は からっぽだ。']]);
      const guard = D.objs.find((g) => g.guards === o.id);
      if (guard && !rn.beaten.includes(guard.id)) return Town.talk([['sys', '強敵が 宝箱を 守っている…！']]);
      rn.opened.push(o.id);
      G.save();
      leave();
      return G.dungeonChest(o.relic, () => enter());
    }
    if (o.type === 'elite') {
      return Town.talk([['sys', `<b>猛る 病魔</b>が 道を ふさいでいる。<br>${o.guards ? '後ろの 宝箱を 守っているようだ。' : ''}`], { choices: [['戦う', () => { leave(); G.dungeonBattle('elite', () => { rn.beaten.push(o.id); G.save(); enter(); }); }], ['やめる', () => {}]] }]);
    }
    if (o.type === 'boss' && isFinal()) {
      return Town.talk([...ST.FINAL_PRE, { choices: [['戦う', () => {
        leave();
        G.dungeonBattle('boss', () => { enter(); Town.talk(ST.FINAL_POST, () => { leave(); G.stageClear(rn.stage); }); });
      }], ['まだ… 準備を する', () => {}]] }]);
    }
    if (o.type === 'boss') {
      const lore = ST.BOSS_LORE[rn.stage];
      return Town.talk([
        ...(lore ? [['sys', lore.see]] : []),
        ['sys', `<b>${esc(st.boss)}</b>が 要石の 上に 居座っている。`],
        { choices: [['挑む', () => { leave(); G.dungeonBattle('boss', null); }], ['まだ やめておく', () => {}]] },
      ]);
    }
    if (o.type === 'tablet') {
      if (rn.used.includes('tablet')) return Town.talk([['sys', '古い 石碑。もう 何も 起こらない。']]);
      rn.used.push('tablet');
      G.save();
      leave();
      return G.nodeEvent(() => enter());
    }
    if (o.type === 'fire') return Town.talk([['sys', 'ぱちぱちと たき火が 燃えている。あったかい。']]);
    if (o.type === 'spring') {
      if (rn.used.includes('spring')) return Town.talk([['sys', '泉の 水は もう 少ししか 残っていない。…さっき 飲んだ 分で 十分だ。']]);
      rn.used.push('spring');
      const amt = Math.round(G.maxHp() * 0.4);
      G.heal(amt);
      Sound.sfx('heal');
      G.save();
      return Town.talk([['sys', '岩の 間から、きれいな 水が こんこんと 湧いている。<br>一口 飲むと、体が ふわっと 軽くなった。'], ['sys', `回復の 泉だ！ HPが ${amt} ほど 回復した。`]], updateHud);
    }
    if (o.type === 'furn') {
      const say = { bed: '誰かの ベッドだ。毛布が きちんと たたまれている。…洞窟の 中なのに。', table: 'テーブルの 上に 飲みかけの お茶。まだ ほんのり 温かい。', shelf: '本棚に 古い 本が ぎっしり。「六層で 迷わない 本」…ずいぶん 読みこまれている。' }[o.kind];
      return Town.talk([['sys', say]]);
    }
    if (o.type === 'resident') {
      const f = ST.HOME_FOLKS[o.who];
      const n = rn.res || 0;
      rn.res = n + 1;
      const first = !rn.used.includes('resgift');
      const lines = [[{ name: f.name, look: f.look }, f.lines[Math.min(n, f.lines.length - 1)]]];
      if (first) {
        rn.used.push('resgift');
        S().items[f.gift] = Math.min(G.ITEM_MAX, (S().items[f.gift] || 0) + 1);
        G.save();
        lines.push(['sys', `${G.ITEMS[f.gift].icon}${G.ITEMS[f.gift].name}を もらった！`]);
      }
      return Town.talk(lines);
    }
    if (o.type === 'npc') return restTalk();
  }

  // 最後の 層の 主（シガラミが 待っている）。一度 倒したら ふつうの ボス戦に
  const isFinal = () => run().stage === G.STAGES.length - 1 && !S().cleared.includes(run().stage);

  // 休憩所の 人は 洞窟ごとに 違う（story.js の REST_FOLKS の stages）
  function restFolk() {
    const st = run().stage;
    return ST.REST_FOLKS.find((f) => f.stages.includes(st)) || ST.REST_FOLKS[0];
  }

  function restTalk() {
    const rn = run();
    const f = restFolk();
    const first = !rn.used.includes('met');
    // 別の 洞窟で すでに 会った 人なら「また 会ったな」
    const metBefore = !!S().flags['rf_' + f.id];
    if (first) { rn.used.push('met'); S().flags['rf_' + f.id] = true; G.save(); }
    const opts = [];
    opts.push(['🛒 買い物', () => { leave(); G.nodeShop(() => enter(), { title: `🛒 ${esc(ST.NAMES[f.id])}の 品`, line: `${esc(ST.NAMES[f.id])}「${f.shop}」` }); }]);
    if (!rn.used.includes('rest')) opts.push([`🍵 たき火で 休む（HP 全回復）`, () => {
      rn.used.push('rest');
      G.heal(G.maxHp());
      G.passTime(60);
      Sound.sfx('heal');
      G.save();
      Town.talk([[f.id, f.rest], ['sys', 'HPが 全回復した。']], updateHud);
    }]);
    // クイズばかりに ならない よう、ふつうの 話も できる。1回ごとに 1つ、最後は この 洞窟の ボスの うわさ
    opts.push(['💬 話を 聞く', () => {
      const lore = ST.BOSS_LORE[rn.stage];
      const talks = f.chat.concat(lore ? [f.lead + lore.rumor] : []);
      const n = rn.chat || 0;
      rn.chat = n + 1;
      G.save();
      Town.talk([[f.id, n < talks.length ? talks[n] : '…もう 話せる ことは 話したかな。また 気が向いたら おいで。']]);
    }]);
    if (!rn.used.includes('train')) opts.push(['🔥 腕だめし（クイズ 3問・おまけ）', () => { rn.used.push('train'); G.save(); leave(); G.training(() => enter(), 'rest', { head: `🔥 ${ST.NAMES[f.id]}の 問答`, intro: `${ST.NAMES[f.id]}「${f.quiz}」` }); }]);
    opts.push(['じゃあね', () => {}]);
    Town.talk([[f.id, first ? (metBefore && f.greet2 ? f.greet2 : f.greet) : f.again], { choices: opts }]);
  }

  // ================= 描画 =================
  const hex = (h, s, l) => {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
    return '#' + f(0) + f(8) + f(4);
  };
  // 場所ごとの 見た目：草原・砂地・氷は 洞窟の レンガでは なく 別の 質感に する。無い 場所は 色相だけ 変える 洞窟
  const THEME_OF = { 0: 'meadow', 3: 'ice', 4: 'sand', 5: 'sand', 6: 'meadow', 9: 'meadow' };
  const THEMES = {
    meadow: { floor: '#9ccf7a', floor2: '#8fc470', pebble: '#76b05a', face: '#3f7a3a', brick: '#2f6a30', faceL: '#5a9a4a', top: '#2c6630', topEdge: '#215a28', crystal: '#ffe066', crystalD: '#ff8fab' },
    sand: { floor: '#e8d49a', floor2: '#e0c98c', pebble: '#c8b070', face: '#c8a060', brick: '#a88040', faceL: '#dcb878', top: '#9a7438', topEdge: '#7a5a2a', crystal: '#ffe08a', crystalD: '#d8a850' },
    ice: { floor: '#d8ecf8', floor2: '#cfe6f4', pebble: '#b0d0e8', face: '#8cb8d8', brick: '#6ea0c8', faceL: '#b8dcf0', top: '#5a88b0', topEdge: '#456f98', crystal: '#ffffff', crystalD: '#9ad0f0' },
  };
  const themeOf = () => THEME_OF[D.stage] || 'cave';
  // 霧（見た ところ しか 見えない）は ギミックとして 一部の 洞窟だけ。ほかは 最初から 全体が 見える
  const FOG_STAGES = [6, 10, 12]; // かぶと霧の森・わきの霞・はらの底の淵
  const foggy = () => FOG_STAGES.includes(D.stage);
  function palette(hue) {
    if (THEMES[themeOf()]) return { void: '#16121e', ...THEMES[themeOf()] };
    return {
      void: '#16121e',
      floor: hex(hue, 22, 72), floor2: hex(hue, 22, 68), pebble: hex(hue, 18, 58),
      top: hex(hue, 22, 34), topEdge: hex(hue, 22, 26),
      face: hex(hue, 24, 52), brick: hex(hue, 24, 42), faceL: hex(hue, 24, 60),
      crystal: hex(hue, 70, 78), crystalD: hex(hue, 60, 58),
    };
  }

  function drawStatic() {
    if (staticLayer) { staticLayer.width = 0; staticLayer.height = 0; }
    staticLayer = document.createElement('canvas');
    staticLayer.width = W * PIX;
    staticLayer.height = H * PIX;
    const c = staticLayer.getContext('2d');
    const C = palette(G.STAGES[D.stage].hue);
    const P16 = PIX;
    const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const r = Chara.rng(D.seed ^ 0x5bd1);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const X = x * P16;
        const Y = y * P16;
        if (isFloor(x, y)) {
          px(X, Y, P16, P16, (x + y) % 2 ? C.floor : C.floor2);
          for (let k = 0; k < 3; k++) if (r() < 0.5) px(X + Math.floor(r() * 14) + 1, Y + Math.floor(r() * 14) + 1, 1, 1, C.pebble);
          if (themeOf() === 'sand' && r() < 0.35) px(X + 3, Y + 6 + Math.floor(r() * 4), 8, 1, C.floor2);
          if (themeOf() === 'meadow' && r() < 0.3) { px(X + 4 + Math.floor(r() * 6), Y + 8, 1, 3, C.pebble); px(X + 5 + Math.floor(r() * 6), Y + 7, 1, 3, C.pebble); }
          continue;
        }
        // 床に となりあう 壁だけ 描く。床の 真上の 壁は 正面（レンガ）を 見せる
        const near = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => isFloor(x + dx, y + dy));
        if (!near) { px(X, Y, P16, P16, C.void); continue; }
        if (isFloor(x, y + 1)) {
          px(X, Y, P16, P16, C.face);
          if (themeOf() === 'meadow') {
            // 草原：生け垣（葉の かたまり）
            for (let k = 0; k < 14; k++) px(X + Math.floor(r() * 14), Y + Math.floor(r() * 14), 2, 2, r() < 0.5 ? C.faceL : C.brick);
          } else if (themeOf() === 'ice') {
            // 氷：ななめの つや
            for (let k = 0; k < 4; k++) { px(X + 2 + k * 4, Y + 10 - k * 2, 2, 1, C.faceL); px(X + 3 + k * 4, Y + 11 - k * 2, 1, 1, '#ffffff'); }
            px(X, Y + 12, P16, 1, C.brick);
          } else for (let row = 0; row < 4; row++) {
            px(X, Y + row * 4 + 3, P16, 1, C.brick);
            const off = row % 2 ? 4 : 0;
            for (let bx = off; bx < P16; bx += 8) px(X + bx, Y + row * 4, 1, 3, C.brick);
          }
          px(X, Y, P16, 1, C.faceL);
          px(X, Y + P16 - 1, P16, 1, C.topEdge);
        } else {
          px(X, Y, P16, P16, C.top);
          if (isFloor(x, y - 1)) px(X, Y, P16, 2, C.topEdge);
          if (isFloor(x - 1, y)) px(X, Y, 2, P16, C.topEdge);
          if (isFloor(x + 1, y)) px(X + P16 - 2, Y, 2, P16, C.topEdge);
        }
      }
    // 床の 飾り：小さな 結晶・石・草
    D.deco.forEach((d) => {
      const X = d.x * P16;
      const Y = d.y * P16;
      if (d.t === 0) { px(X + 7, Y + 6, 2, 6, C.crystal); px(X + 5, Y + 9, 2, 3, C.crystal); px(X + 10, Y + 8, 2, 4, C.crystalD); px(X + 7, Y + 6, 1, 2, '#ffffff'); }
      else if (d.t === 1) { px(X + 5, Y + 10, 6, 3, C.pebble); px(X + 6, Y + 9, 4, 1, C.pebble); px(X + 6, Y + 10, 2, 1, C.floor); }
      else { px(X + 4, Y + 11, 1, 2, C.crystalD); px(X + 6, Y + 10, 1, 3, C.crystalD); px(X + 8, Y + 11, 1, 2, C.crystalD); }
    });
    // 落とし穴の 目印：床の ひび割れ（よく 見ると 分かる）
    D.traps.forEach((t) => {
      const X = t.x * P16;
      const Y = t.y * P16;
      px(X + 4, Y + 7, 3, 1, C.pebble); px(X + 6, Y + 8, 2, 1, C.pebble); px(X + 8, Y + 9, 3, 1, C.pebble); px(X + 7, Y + 6, 1, 2, C.pebble); px(X + 9, Y + 10, 1, 2, C.pebble);
    });
    // 入口の 階段
    D.objs.filter((o) => o.type === 'stairs').forEach((o) => {
      const X = o.x * P16;
      const Y = o.y * P16;
      // 上へ のぼる 階段（奥が 明るい）
      px(X + 1, Y, 14, 16, LINE);
      for (let k = 0; k < 5; k++) { px(X + 2, Y + 1 + k * 3, 12, 2, k < 2 ? '#fff1c8' : C.faceL); px(X + 2, Y + 3 + k * 3, 12, 1, C.brick); }
    });
  }

  // 小物の ドット絵
  const sprites = {};
  function pix(key, w, h, fn) {
    if (sprites[key]) return sprites[key];
    const g = [];
    for (let j = 0; j < h; j++) g.push(new Array(w).fill(null));
    const rect = (x, y, ww, hh, c) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (g[j] && i >= 0 && i < w) g[j][i] = c; };
    fn(rect);
    sprites[key] = Chara.paint(Chara.outline(g, w, h, false));
    return sprites[key];
  }
  const chestImg = (open) => pix('chest' + open, 16, 14, (rect) => {
    if (open) { rect(1, 2, 14, 3, '#6a4a2a'); rect(2, 3, 12, 2, '#2a1a10'); rect(5, 3, 6, 1, '#ffe08a'); }
    else { rect(1, 1, 14, 4, '#c98a4a'); rect(1, 1, 14, 1, '#e0a868'); }
    rect(1, 5, 14, 8, '#b0743a');
    rect(1, 5, 14, 1, '#ffd36a');
    rect(7, 4, 2, 4, '#ffd36a');
    rect(7, 6, 2, 1, '#7a5a2a');
    rect(1, 12, 14, 1, '#8a5a2a');
  });
  const tabletImg = (lit) => pix('tablet' + lit, 14, 18, (rect) => {
    rect(2, 1, 10, 16, '#a8a8b8');
    rect(3, 0, 8, 1, '#a8a8b8');
    rect(2, 1, 2, 16, '#8a8a9a');
    rect(5, 4, 5, 1, lit ? '#8fe8ff' : '#6a6a7a'); rect(5, 7, 4, 1, lit ? '#8fe8ff' : '#6a6a7a'); rect(5, 10, 5, 1, lit ? '#8fe8ff' : '#6a6a7a');
  });
  const fireImg = (f) => pix('fire' + f, 16, 16, (rect) => {
    rect(2, 12, 12, 2, '#8a5a3a'); rect(4, 11, 8, 1, '#6a4a2a');
    rect(5, 5 + f, 6, 6 - f, '#ff8a3a');
    rect(6, 3 + f, 4, 3, '#ffb23a');
    rect(7, 7, 2, 4, '#fff1a8');
    rect(f ? 4 : 10, 4, 1, 2, '#ffb23a');
  });

  const springImg = (f) => pix('spring' + f, 16, 14, (rect) => {
    rect(1, 4, 14, 9, '#8a8a9a'); rect(2, 3, 12, 1, '#a8a8b8'); rect(1, 12, 14, 1, '#6a6a7a');
    rect(3, 5, 10, 6, '#5ab8e8'); rect(4, 5, 8, 2, '#8fe0ff');
    rect(f ? 5 : 9, 7, 2, 1, '#ffffff'); rect(f ? 9 : 6, 9, 1, 1, '#ffffff');
    rect(7, 1 + f, 2, 3, '#8fe0ff'); rect(6, 0, 4, 1, '#cfeeff');
  });
  const bedImg = () => pix('bed', 16, 13, (rect) => {
    rect(0, 3, 16, 9, '#8a5a3a'); rect(1, 4, 14, 6, '#e8e0d0'); rect(1, 4, 5, 6, '#fff8e8'); rect(6, 5, 9, 5, '#c86a6a'); rect(6, 5, 9, 1, '#e88a8a'); rect(0, 12, 16, 1, '#5a3a2a');
  });
  const tableImg = () => pix('table', 16, 14, (rect) => {
    rect(1, 4, 14, 3, '#c89a5a'); rect(1, 4, 14, 1, '#e0b878'); rect(3, 7, 2, 6, '#8a5a3a'); rect(11, 7, 2, 6, '#8a5a3a');
    rect(9, 1, 4, 3, '#f0f0f8'); rect(13, 2, 1, 2, '#f0f0f8'); rect(10, 2, 2, 1, '#8a5a3a');
  });
  const shelfImg = () => pix('shelf', 14, 18, (rect) => {
    rect(0, 0, 14, 18, '#8a5a3a'); rect(1, 1, 12, 16, '#5a3a2a');
    [3, 8, 13].forEach((y, i) => { rect(1, y + 2, 12, 1, '#8a5a3a'); ['#c86a6a', '#6a9ac8', '#e8c860', '#7ab87a', '#b88ad0'].forEach((c, k) => rect(2 + k * 2 + (i % 2), y - 2 + (k % 2), 2, 4, c)); });
  });

  const monCache = {};
  function monImg(kind) {
    const st = G.STAGES[D.stage];
    const key = D.stage + kind;
    if (!monCache[key]) {
      const sr = Chara.rng(Chara.hash(st.place + 'elite'));
      const species = kind === 'boss' ? st.bossSpecies : ['slime', 'ghost', 'knight', 'worm', 'bat', 'golem', 'wisp', 'beast'][Math.floor(sr() * 8)];
      monCache[key] = Chara.monster(kind === 'boss' ? st.boss : '猛る' + st.topic, species, st.hue, kind, kind === 'boss' ? 48 : 40);
    }
    return monCache[key];
  }

  function camera() {
    const r = canvas.getBoundingClientRect();
    let cx = (P.px + 0.5) * T - r.width / 2;
    let cy = (P.py + 0.5) * T - r.height / 2;
    cx = Math.max(-T, Math.min(W * T - r.width + T, cx));
    cy = Math.max(-T, Math.min(H * T - r.height + T, cy));
    return { cx, cy, vw: r.width, vh: r.height };
  }

  function drawFrame(now) {
    if (!canvas || !document.body.contains(canvas)) { raf = 0; return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!busy && !DBG.dialogOpen()) updatePlayer(dt);
    const dpr = canvas.width / canvas.getBoundingClientRect().width;
    const cam = camera();
    const cx = Math.round(cam.cx * dpr) / dpr;
    const cy = Math.round(cam.cy * dpr) / dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#16121e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, -cx * dpr, -cy * dpr);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(staticLayer, 0, 0, W * T, H * T);
    const rn = run();
    const k = T / PIX;
    // 踏んだ 落とし穴（暗い 穴）
    (rn.traps || []).forEach((i) => {
      const t = D.traps[i];
      if (!t) return;
      ctx.fillStyle = '#1c1426';
      ctx.fillRect((t.x + 0.12) * T, (t.y + 0.3) * T, T * 0.76, T * 0.5);
      ctx.fillStyle = '#3a2a48';
      ctx.fillRect((t.x + 0.12) * T, (t.y + 0.3) * T, T * 0.76, T * 0.1);
    });
    // 物と 人（奥から 順に）
    const list = D.objs.filter((o) => !gone(o) && o.type !== 'stairs').map((o) => ({ y: o.y, o }));
    list.push({ y: P.py, hero: true });
    list.sort((a, b) => a.y - b.y).forEach((it) => {
      if (it.hero) return Chara.drawPerson(ctx, ST.LOOKS.hero, (P.px + 0.5) * T, (P.py + 0.92) * T, T * 1.25, P.dir, P.moving ? Math.floor(P.anim) % 4 : 0);
      const o = it.o;
      const X = (o.x + 0.5) * T;
      const Y = (o.y + 0.95) * T;
      if (o.type === 'chest') Chara.drawPixels(ctx, chestImg(rn.opened.includes(o.id)), X, Y, k);
      else if (o.type === 'tablet') Chara.drawPixels(ctx, tabletImg(!rn.used.includes('tablet')), X, Y, k);
      else if (o.type === 'fire') Chara.drawPixels(ctx, fireImg(Math.floor(now / 220) % 2), X, Y, k);
      else if (o.type === 'spring') Chara.drawPixels(ctx, springImg(Math.floor(now / 400) % 2), X, Y, k);
      else if (o.type === 'furn') Chara.drawPixels(ctx, { bed: bedImg, table: tableImg, shelf: shelfImg }[o.kind](), X, Y, k);
      else if (o.type === 'resident') Chara.drawPerson(ctx, ST.HOME_FOLKS[o.who].look, X, (o.y + 0.92) * T, T * 1.25, 'down', 0);
      else if (o.type === 'npc') Chara.drawPerson(ctx, ST.LOOKS[restFolk().id], X, (o.y + 0.92) * T, T * 1.25, 'down', 0);
      else if (o.type === 'boss' && isFinal()) {
        Chara.drawPerson(ctx, ST.LOOKS.shigarami, (o.x - 0.5) * T, (o.y + 0.92) * T, T * 1.25, 'down', 0);
        const bob = Math.round(Math.sin(now / 300 + o.x) * 1.5) * k;
        Chara.drawPixels(ctx, monImg(o.type), X + T * 0.4, Y + bob, k * 0.75);
      } else if (o.type === 'elite' || o.type === 'boss') {
        const bob = Math.round(Math.sin(now / 300 + o.x) * 1.5) * k;
        Chara.drawPixels(ctx, monImg(o.type), X, Y + bob, k * (o.type === 'boss' ? 0.75 : 0.55));
      }
    });
    // 霧：まだ 見ていない マスは まっくら
    ctx.fillStyle = '#16121e';
    const x0 = Math.max(0, Math.floor(cx / T));
    const y0 = Math.max(0, Math.floor(cy / T));
    const x1 = Math.min(W - 1, Math.ceil((cx + cam.vw) / T));
    const y1 = Math.min(H - 1, Math.ceil((cy + cam.vh) / T));
    if (foggy()) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!seen[idx(x, y)]) ctx.fillRect(x * T - 0.5, y * T - 0.5, T + 1, T + 1);
    const ck = document.getElementById('clock');
    if (ck) ck.textContent = G.clockText();
  }

  // 1フレームで 例外が 出ても 止めない（止めると 画面が 固まって 動けなくなる）。原因は 不具合の 記録に 残る
  function render(now) {
    if (!canvas || !document.body.contains(canvas)) { raf = 0; return; }
    try { drawFrame(now); } catch (e) { DBG.frameError('洞窟', e); }
    raf = requestAnimationFrame(render);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    const want = Math.max(28, Math.min(44, r.width / 10));
    T = (Math.max(1, Math.round((want * dpr) / PIX)) * PIX) / dpr;
  }

  // ================= 画面 =================
  function leave() {
    cancelAnimationFrame(raf);
    raf = 0;
    busy = false;
  }

  function updateHud() {
    const rn = run();
    const el = document.getElementById('dun-info');
    if (!el || !D) return;
    const chests = D.objs.filter((o) => o.type === 'chest');
    el.textContent = `🎁 ${chests.filter((c) => rn.opened.includes(c.id)).length}/${chests.length}`;
    const it = document.getElementById('dun-items');
    if (it) it.innerHTML = Object.keys(G.ITEMS).map((k) => `<span>${G.ITEMS[k].icon}${S().items[k] || 0}</span>`).join('');
    const sb = document.querySelector('.status');
    if (sb) sb.outerHTML = G.statusBar();
  }

  // 新しい 探索の 記録
  function newRun(stage) {
    // 地図は 洞窟ごとに 固定（入るたびに 変わらない）。同じ 洞窟は いつも 同じ 形・同じ 物の 配置
    return { stage, dun: true, seed: Chara.hash('6sq-dungeon-' + stage) >>> 0, pos: null, seen: '', opened: [], beaten: [], used: [], phoenixUsed: false };
  }

  function enter() {
    G = window.G;
    const s = S();
    let rn = s.run;
    // 前の版の セーブ（分かれ道マップ）は 新しい 洞窟に 作り直す
    if (!rn.dun) { s.run = rn = { ...newRun(rn.stage), phoenixUsed: !!rn.phoenixUsed }; }
    if (!D || D.seed !== rn.seed || D.stage !== rn.stage) {
      gen(rn.stage, rn.seed);
      staticLayer = null;
    }
    seen = unpackSeen(rn.seen);
    if (!rn.pos || !isFloor(rn.pos.x, rn.pos.y)) rn.pos = { ...D.start };
    s.where = 'run';
    P = { x: rn.pos.x, y: rn.pos.y, px: rn.pos.x, py: rn.pos.y, dir: 'down', path: [], anim: 0, moving: false, bumped: true };
    steps = 0;
    busy = false;
    const st = G.STAGES[rn.stage];
    G.setStageTheme(rn.stage);
    Sound.bgm('field');
    G.view(
      `${G.statusBar()}
      <div class="town-head dun-head" style="--h:${st.hue}">
        <div><b>${esc(st.place)}</b><small>分野：${esc(st.topic)}</small></div>
        <div class="town-home"><span id="dun-info"></span> <span id="clock">${G.clockText()}</span></div>
      </div>
      <nav class="menu top-menu">
        <button class="btn" data-act="out">🌄 外へ</button>
        <button class="btn" data-act="review">📕</button>
        <button class="btn" data-act="bag">🎒</button>
        <button class="btn" data-act="opt">⚙️</button>
      </nav>
      <div class="town-wrap"><canvas id="dungeon-canvas"></canvas>
        <div class="town-tip" id="dun-items"></div>
      </div>`,
      {
        out: () => {
          if (busy) return;
          Town.talk([['sys', '洞窟の 外に 出ますか？<br><small>探索の 続きは そのまま 残ります。</small>'], { choices: [['外に 出る', () => { G.save(); leave(); World.enter(); }], ['やめる', () => {}]] }]);
        },
        review: () => { leave(); G.screenReview(() => enter()); },
        bag: () => { leave(); G.screenBag(() => enter()); },
        opt: G.screenOptions,
      }
    );
    canvas = document.getElementById('dungeon-canvas');
    ctx = canvas.getContext('2d');
    Pad.mount(canvas.parentElement, pressA);
    resize();
    if (!staticLayer) drawStatic();
    reveal();
    updateHud();
    G.save();
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(render);
    if (!s.flags.dunTip) {
      s.flags.dunTip = true;
      G.save();
      Town.talk([['sys', '洞窟に 入った。病魔に 出くわしたら クイズで 戦おう。<br>どこかに 宝箱・休憩所、いちばん 奥に 層の主（ボス）が いる。<br>（霧の 深い 洞窟では、歩いた ところしか 見えない）']]);
    }
  }
  window.addEventListener('resize', () => { if (canvas && document.body.contains(canvas)) resize(); });

  window.Dungeon = {
    enter,
    newRun,
    // 動作確認用
    __debug: { get D() { return D; }, get P() { return P; }, gen: (st, seed) => { G = window.G; gen(st, seed); return D; }, solid: (x, y) => solid(x, y), interact: (o) => interact(o) },
  };
})();
