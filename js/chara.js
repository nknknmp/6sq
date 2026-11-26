// chara.js — キャラと魔物を canvas に描く（画像ファイルを使わない）
// 2頭身・黒い太めの縁取り・点の目・ほっぺ・淡い色、で統一している。
// 古い iPhone（iOS 15 以前）などには roundRect が無い。無ければ 自前で 足す
if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.max(0, Math.min(Array.isArray(r) ? r[0] || 0 : r || 0, w / 2, h / 2));
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}

(function () {
  const LINE = '#2a2238';

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    let s = seed || 1;
    return () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function shape(ctx, fill, lw, path) {
    ctx.beginPath();
    path();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = LINE;
    ctx.stroke();
  }
  const circle = (ctx, x, y, r) => ctx.arc(x, y, r, 0, Math.PI * 2);
  function rrect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function dot(ctx, x, y, r, col = LINE) {
    ctx.beginPath();
    circle(ctx, x, y, r);
    ctx.fillStyle = col;
    ctx.fill();
  }

  // 顔。ex = 目の横ずれ（横向きのとき）
  function face(ctx, cx, cy, u, eye, ex = 0, mood = '') {
    const lw = Math.max(1, u * 0.55);
    ctx.lineCap = 'round';
    const eyes = ex === 0 ? [-2.3, 2.3] : ex > 0 ? [1.2, 3.8] : [-3.8, -1.2];
    eyes.forEach((dx) => {
      const x = cx + dx * u;
      const y = cy;
      if (eye === 'closed' || eye === 'smile') {
        ctx.beginPath();
        ctx.lineWidth = lw;
        ctx.strokeStyle = LINE;
        if (eye === 'smile') ctx.arc(x, y + 0.4 * u, 0.9 * u, Math.PI * 1.1, Math.PI * 1.9);
        else { ctx.moveTo(x - 0.9 * u, y); ctx.lineTo(x + 0.9 * u, y); }
        ctx.stroke();
      } else {
        dot(ctx, x, y, 0.85 * u);
        dot(ctx, x + 0.3 * u, y - 0.3 * u, 0.28 * u, '#fff');
      }
    });
    if (mood === 'angry') {
      ctx.beginPath();
      ctx.lineWidth = lw;
      ctx.moveTo(cx + eyes[0] * u - 1.1 * u, cy - 1.9 * u);
      ctx.lineTo(cx + eyes[0] * u + 0.9 * u, cy - 1.2 * u);
      ctx.moveTo(cx + eyes[1] * u + 1.1 * u, cy - 1.9 * u);
      ctx.lineTo(cx + eyes[1] * u - 0.9 * u, cy - 1.2 * u);
      ctx.stroke();
    }
    // ほっぺ
    ctx.fillStyle = 'rgba(255,140,160,0.45)';
    eyes.forEach((dx) => {
      ctx.beginPath();
      ctx.ellipse(cx + (dx + (dx < 0 ? -0.9 : 0.9)) * u, cy + 1.6 * u, 1.1 * u, 0.6 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    // 口
    ctx.beginPath();
    ctx.lineWidth = lw;
    ctx.strokeStyle = LINE;
    const mx = cx + ((eyes[0] + eyes[1]) / 2) * u;
    if (mood === 'angry') { ctx.moveTo(mx - 0.8 * u, cy + 2.4 * u); ctx.lineTo(mx + 0.8 * u, cy + 2.1 * u); }
    else if (mood === 'sad') ctx.arc(mx, cy + 2.8 * u, 0.7 * u, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(mx, cy + 1.6 * u, 0.7 * u, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  // ---------- 魔物 ----------
  function monsterVector(name, species, hue, kind, px = 160, dprFix, noFace) {
    const r = rng(hash(name));
    const c = document.createElement('canvas');
    const dpr = dprFix || Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(px * dpr);
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    const u = px / 40;
    const lw = Math.max(2, u * 0.9);
    const h = hue + (r() - 0.5) * 40;
    const body = `hsl(${h},${55 + r() * 20}%,${kind === 'boss' ? 72 : 80}%)`;
    const body2 = `hsl(${h + 25},60%,${kind === 'boss' ? 62 : 70}%)`;
    const cx = px / 2;
    const cy = px * 0.58;
    const mood = kind === 'normal' ? (r() < 0.5 ? '' : 'sad') : 'angry';
    let fx = cx;
    let fy = cy;
    let fs = u * 1.5;

    ctx.fillStyle = 'rgba(40,30,60,0.2)';
    ctx.beginPath();
    ctx.ellipse(cx, px * 0.9, 12 * u, 2.2 * u, 0, 0, Math.PI * 2);
    ctx.fill();

    switch (species) {
      case 'slime':
        shape(ctx, body, lw, () => {
          ctx.moveTo(cx, cy - 15 * u);
          ctx.bezierCurveTo(cx + 6 * u, cy - 6 * u, cx + 15 * u, cy, cx + 13 * u, cy + 8 * u);
          ctx.quadraticCurveTo(cx, cy + 14 * u, cx - 13 * u, cy + 8 * u);
          ctx.bezierCurveTo(cx - 15 * u, cy, cx - 6 * u, cy - 6 * u, cx, cy - 15 * u);
        });
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.ellipse(cx - 6 * u, cy - 3 * u, 1.6 * u, 3 * u, 0.5, 0, Math.PI * 2);
        ctx.fill();
        fy = cy + 3 * u;
        break;
      case 'ghost':
        shape(ctx, body, lw, () => {
          ctx.arc(cx, cy - 4 * u, 11 * u, Math.PI, 0);
          ctx.lineTo(cx + 11 * u, cy + 10 * u);
          for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(cx + (8.25 - i * 5.5) * u, cy + (i % 2 ? 14 : 6) * u, cx + (5.5 - i * 5.5) * u, cy + 10 * u);
          ctx.closePath();
        });
        shape(ctx, body, lw, () => ctx.ellipse(cx - 12 * u, cy + 1 * u, 3 * u, 2 * u, -0.5, 0, Math.PI * 2));
        shape(ctx, body, lw, () => ctx.ellipse(cx + 12 * u, cy + 1 * u, 3 * u, 2 * u, 0.5, 0, Math.PI * 2));
        fy = cy - 3 * u;
        break;
      case 'knight':
        shape(ctx, body2, lw, () => rrect(ctx, cx - 10 * u, cy + 1 * u, 20 * u, 12 * u, 4 * u));
        shape(ctx, '#d9dbe8', lw, () => { ctx.arc(cx, cy - 2 * u, 11 * u, Math.PI, 0); ctx.lineTo(cx + 11 * u, cy + 4 * u); ctx.lineTo(cx - 11 * u, cy + 4 * u); ctx.closePath(); });
        shape(ctx, body, lw, () => rrect(ctx, cx - 8 * u, cy - 4 * u, 16 * u, 7 * u, 3 * u));
        shape(ctx, `hsl(${h + 180},70%,70%)`, lw, () => { ctx.moveTo(cx, cy - 13 * u); ctx.quadraticCurveTo(cx + 8 * u, cy - 20 * u, cx + 3 * u, cy - 12 * u); ctx.closePath(); });
        fy = cy - 1 * u;
        fs = u * 1.3;
        break;
      case 'worm':
        [[-8, 9, 6], [0, 6, 7], [7, -2, 9]].forEach(([dx, dy, rr], i) =>
          shape(ctx, i % 2 ? body2 : body, lw, () => circle(ctx, cx + dx * u, cy + dy * u, rr * u))
        );
        fx = cx + 7 * u;
        fy = cy - 1 * u;
        fs = u * 1.4;
        break;
      case 'bat':
        [-1, 1].forEach((s) =>
          shape(ctx, body2, lw, () => {
            ctx.moveTo(cx + s * 6 * u, cy - 4 * u);
            ctx.quadraticCurveTo(cx + s * 18 * u, cy - 14 * u, cx + s * 19 * u, cy);
            ctx.quadraticCurveTo(cx + s * 15 * u, cy - 2 * u, cx + s * 13 * u, cy + 3 * u);
            ctx.quadraticCurveTo(cx + s * 10 * u, cy, cx + s * 6 * u, cy + 4 * u);
            ctx.closePath();
          })
        );
        shape(ctx, body, lw, () => circle(ctx, cx, cy, 9 * u));
        [-1, 1].forEach((s) => shape(ctx, body, lw, () => { ctx.moveTo(cx + s * 3 * u, cy - 8 * u); ctx.lineTo(cx + s * 6 * u, cy - 14 * u); ctx.lineTo(cx + s * 7.5 * u, cy - 6 * u); ctx.closePath(); }));
        fy = cy + 1 * u;
        break;
      case 'golem':
        shape(ctx, body2, lw, () => rrect(ctx, cx - 17 * u, cy - 1 * u, 7 * u, 9 * u, 3 * u));
        shape(ctx, body2, lw, () => rrect(ctx, cx + 10 * u, cy - 1 * u, 7 * u, 9 * u, 3 * u));
        shape(ctx, body, lw, () => rrect(ctx, cx - 12 * u, cy - 13 * u, 24 * u, 26 * u, 7 * u));
        ctx.strokeStyle = LINE;
        ctx.lineWidth = lw * 0.7;
        ctx.beginPath();
        ctx.moveTo(cx + 6 * u, cy - 13 * u); ctx.lineTo(cx + 4 * u, cy - 9 * u); ctx.lineTo(cx + 7 * u, cy - 7 * u);
        ctx.moveTo(cx - 8 * u, cy + 6 * u); ctx.lineTo(cx - 5 * u, cy + 8 * u);
        ctx.stroke();
        fy = cy - 2 * u;
        break;
      case 'wisp':
        shape(ctx, body2, lw, () => {
          ctx.moveTo(cx, cy - 18 * u);
          ctx.quadraticCurveTo(cx + 4 * u, cy - 9 * u, cx + 10 * u, cy - 10 * u);
          ctx.quadraticCurveTo(cx + 13 * u, cy + 12 * u, cx, cy + 12 * u);
          ctx.quadraticCurveTo(cx - 13 * u, cy + 12 * u, cx - 10 * u, cy - 6 * u);
          ctx.quadraticCurveTo(cx - 5 * u, cy - 4 * u, cx, cy - 18 * u);
        });
        shape(ctx, body, lw * 0.6, () => ctx.ellipse(cx, cy + 4 * u, 7 * u, 7 * u, 0, 0, Math.PI * 2));
        fy = cy + 3 * u;
        break;
      default: // beast
        [-1, 1].forEach((s) => shape(ctx, body, lw, () => circle(ctx, cx + s * 9 * u, cy - 10 * u, 4.5 * u)));
        [-1, 1].forEach((s) => shape(ctx, body2, lw * 0.6, () => circle(ctx, cx + s * 9 * u, cy - 10 * u, 2.2 * u)));
        shape(ctx, body, lw, () => ctx.ellipse(cx, cy + 1 * u, 13 * u, 12 * u, 0, 0, Math.PI * 2));
        [-1, 1].forEach((s) => shape(ctx, body2, lw, () => ctx.ellipse(cx + s * 6 * u, cy + 12 * u, 3.5 * u, 2.2 * u, 0, 0, Math.PI * 2)));
        shape(ctx, '#fff', lw * 0.6, () => ctx.ellipse(cx, cy + 5 * u, 5 * u, 3 * u, 0, 0, Math.PI * 2));
        fy = cy - 1 * u;
    }
    // 模様（名前ごとに違う）
    if (species !== 'knight' && species !== 'worm') {
      ctx.fillStyle = body2;
      for (let i = 0; i < 3; i++) {
        const a = r() * Math.PI * 2;
        const d = (5 + r() * 4) * u;
        const sx = cx + Math.cos(a) * d;
        const sy = cy + 5 * u + Math.abs(Math.sin(a)) * d * 0.5;
        ctx.beginPath();
        circle(ctx, sx, sy, (0.8 + r()) * u);
        ctx.fill();
      }
    }
    if (kind === 'elite') {
      [-1, 1].forEach((s) =>
        shape(ctx, '#fff3d6', lw, () => {
          ctx.moveTo(fx + s * 4 * u, fy - 9 * u);
          ctx.quadraticCurveTo(fx + s * 9 * u, fy - 14 * u, fx + s * 8 * u, fy - 19 * u);
          ctx.quadraticCurveTo(fx + s * 5 * u, fy - 13 * u, fx + s * 1.5 * u, fy - 10 * u);
          ctx.closePath();
        })
      );
    }
    if (kind === 'boss') {
      const top = species === 'slime' ? cy - 16 * u : species === 'golem' ? cy - 14 * u : species === 'wisp' ? cy - 18 * u : cy - 14 * u;
      shape(ctx, '#ffd866', lw, () => {
        ctx.moveTo(cx - 7 * u, top + 1 * u);
        ctx.lineTo(cx - 8 * u, top - 6 * u);
        ctx.lineTo(cx - 3.5 * u, top - 2.5 * u);
        ctx.lineTo(cx, top - 8 * u);
        ctx.lineTo(cx + 3.5 * u, top - 2.5 * u);
        ctx.lineTo(cx + 8 * u, top - 6 * u);
        ctx.lineTo(cx + 7 * u, top + 1 * u);
        ctx.closePath();
      });
      dot(ctx, cx, top - 2 * u, 1.1 * u, '#ff7b9c');
    }
    if (noFace) c.face = { fx, fy, fs, mood };
    else face(ctx, fx, fy, fs, 'dot', 0, mood);
    return c;
  }

  // ================= ドット絵 =================
  // 歩く姿は 16×20 ドット、会話の 顔は 32×32 ドット。見た目の設定（髪型・服・小物）から 1ドットずつ 組み立てる。
  // 頭は 上が 広く、あごに 向かって 細くなる形（下ぶくれに しない）。大きく 表示するときは ドットのまま 拡大する。
  const SW = 16;
  const SH = 20;

  // 色を 明るく／暗く する（f>1 で 明るく）
  function tone(hex, f) {
    const v = parseInt(hex.slice(1, 7), 16);
    const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => (f >= 1 ? c + (255 - c) * (f - 1) : c * f));
    return '#' + ch.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');
  }

  function grid(w, h) {
    const g = [];
    for (let y = 0; y < h; y++) g.push(new Array(w).fill(null));
    return g;
  }
  function painter(g) {
    const H = g.length;
    const W = g[0].length;
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = c; };
    const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
    const get = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? g[y][x] : null);
    return { set, rect, get, W, H };
  }
  const mirror = (g) => g.map((r) => r.slice().reverse());

  // 2つの 色の 近さ（0〜441）
  function colorDist(a, b) {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const x = p(a);
    const y = p(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  }
  function colorsOf(look) {
    const skin = look.skin || '#fde8d7';
    const hair = look.hair || '#3b3145';
    let outfit = look.outfit || '#a8cbe8';
    // 服が 肌と 同じような 色だと 裸に 見えるので、近すぎたら 服を 暗くする
    for (let i = 0; i < 4 && colorDist(skin, outfit) < 75; i++) outfit = tone(outfit, 0.8);
    return {
      skin, skinS: tone(skin, 0.88),
      hair, hairS: tone(hair, 0.72), hairL: tone(hair, 1.35),
      outfit, outfitS: tone(outfit, 0.82),
      pants: look.pants || '#5c5f8f',
      shoe: '#3a3040',
      dark: LINE,
      blush: '#f4a0b0',
      mouth: '#c8606e',
    };
  }

  // ---------- 歩く姿（16×20）----------
  // 頭 1〜10段目、体 11〜15段目、足 16〜18段目、影 19段目
  const HEAD16 = { 1: [5, 10], 2: [3, 12], 3: [2, 13], 4: [2, 13], 5: [2, 13], 6: [2, 13], 7: [2, 13], 8: [3, 12], 9: [4, 11], 10: [5, 10] };

  function personPixels(look, dir, frame, mood) {
    // 左向きは 右向きを 左右反転して 作る
    if (dir === 'left') return outline(mirror(personRaw(look, 'right', frame, mood)), SW, SH, true);
    return outline(personRaw(look, dir, frame, mood), SW, SH, true);
  }

  function personRaw(look, dir, frame, mood) {
    const g = grid(SW, SH);
    const { set, rect, get } = painter(g);
    const C = colorsOf(look);
    const side = dir === 'right';
    const up = dir === 'up';
    const step = frame % 2 === 1;
    const st = look.style || 'short';
    const ec = look.extraColor;

    // 後ろ髪（体より 奥）
    if (st === 'long') {
      if (up) rect(3, 8, 10, 7, C.hair);
      else if (side) rect(2, 6, 4, 8, C.hair);
      else { rect(2, 6, 2, 8, C.hair); rect(12, 6, 2, 8, C.hair); }
    }
    if (st === 'twin' && !side) { rect(0, 4, 2, 5, C.hair); rect(14, 4, 2, 5, C.hair); set(1, 9, C.hair); set(14, 9, C.hair); set(2, 4, ec || '#ff8fa8'); set(13, 4, ec || '#ff8fa8'); }
    if (st === 'twin' && side) { rect(1, 4, 2, 6, C.hair); set(3, 4, ec || '#ff8fa8'); }

    // 足
    if (!side) {
      rect(5, 16, 6, 1, C.pants);
      rect(5, 17, 2, 1, C.pants); rect(9, 17, 2, 1, C.pants);
      if (step) { rect(5, 17, 2, 1, C.shoe); rect(9, 18, 2, 1, C.shoe); }
      else { rect(5, 18, 2, 1, C.shoe); rect(9, 18, 2, 1, C.shoe); }
    } else {
      rect(6, 16, 4, 1, C.pants);
      if (step) { rect(5, 17, 2, 1, C.pants); rect(9, 17, 2, 1, C.pants); set(4, 18, C.shoe); set(5, 18, C.shoe); set(10, 18, C.shoe); set(11, 18, C.shoe); }
      else { rect(7, 17, 2, 1, C.pants); rect(7, 18, 3, 1, C.shoe); }
    }
    // 体
    rect(6, 11, 4, 1, C.skinS); // 首
    rect(4, 12, 8, 1, C.outfit); // 肩
    rect(5, 13, 6, 3, C.outfit);
    rect(5, 15, 6, 1, C.outfitS);
    if (look.extra === 'apron' && !up) { rect(6, 13, 4, 3, '#fffaf0'); set(6, 12, '#fffaf0'); set(9, 12, '#fffaf0'); }
    if (look.extra === 'belt') rect(5, 15, 6, 1, C.dark);
    // 腕
    if (!side) {
      rect(4, 13, 1, 2, C.outfitS); rect(11, 13, 1, 2, C.outfitS);
      set(4, 15, C.skin); set(11, 15, C.skin);
    } else {
      const ax = step ? 9 : 7;
      rect(ax, 13, 1, 2, C.outfitS);
      set(ax, 15, C.skin);
    }
    // 頭
    Object.keys(HEAD16).forEach((y) => { const [a, b] = HEAD16[y]; for (let x = a; x <= b; x++) set(x, +y, C.skin); });
    // 髪
    const hairAt = (x, y) => {
      if (st === 'bald') return false;
      if (up) return y <= 9;
      if (side) return y <= 4 || (y <= 8 && x <= 6) || (y === 5 && x >= 11);
      if (y <= 4) return true;
      if (y === 5) return !(x === 5 || x === 6 || x === 9 || x === 10);
      if (y <= 7) return x <= 2 || x >= 13;
      if (y === 8) return x <= 3 || x >= 12;
      return false;
    };
    for (let y = 1; y <= 10; y++) for (let x = 0; x < SW; x++) if (get(x, y) === C.skin && hairAt(x, y)) set(x, y, C.hair);
    if (st === 'bald') {
      // 頭は つるり。横だけ 白髪
      if (!up) { rect(2, 5, 1, 3, C.hair); if (!side) rect(13, 5, 1, 3, C.hair); else rect(3, 5, 2, 3, C.hair); }
      else rect(2, 6, 12, 3, C.hair);
      set(6, 2, tone(C.skin, 1.3)); set(7, 2, tone(C.skin, 1.3));
    }
    if (st === 'spiky') { [3, 6, 9, 12].forEach((x) => { set(x, 0, C.hair); set(x, 1, C.hair); }); rect(3, 1, 10, 1, C.hair); }
    if (st === 'bun') rect(6, 0, 4, 1, C.hair);
    if (st !== 'bald') {
      // 前髪の 先は 暗く、てっぺんに 光
      for (let y = 1; y <= 9; y++) for (let x = 0; x < SW; x++) if (get(x, y) === C.hair && get(x, y + 1) === C.skin) set(x, y, C.hairS);
      if (!up) { set(side ? 8 : 4, 2, C.hairL); set(side ? 9 : 5, 2, C.hairL); set(side ? 10 : 6, 2, C.hairL); }
      else { set(5, 2, C.hairL); set(6, 2, C.hairL); }
    }
    // 頭の 小物
    if (look.extra === 'bandana') { rect(2, 3, 12, 1, ec || '#e86a6a'); if (!side) { set(14, 3, ec || '#e86a6a'); set(15, 4, ec || '#e86a6a'); } else { set(1, 3, ec || '#e86a6a'); set(0, 4, ec || '#e86a6a'); } }
    if (look.extra === 'hat') { rect(1, 4, 14, 1, ec || '#e9cf86'); rect(4, 0, 8, 4, ec || '#e9cf86'); rect(4, 3, 8, 1, tone(ec || '#e9cf86', 0.75)); }
    if (look.extra === 'bow' && !up) { const bx = side ? 3 : 11; [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2], [1, 1]].forEach(([dx, dy]) => set(bx + dx, dy, ec || '#f48fb1')); }
    if (up) return g;

    // 顔
    const eye = look.eye || 'dot';
    const ex = side ? [11] : [5, 10];
    ex.forEach((x) => {
      if (eye === 'closed') { set(x - 1, 7, C.dark); set(x, 7, C.dark); }
      else if (eye === 'smile') { set(x - 1, 7, C.dark); set(x, 6, C.dark); set(x + 1, 7, C.dark); }
      else if (mood === 'angry') set(x, 7, C.dark);
      else { set(x, 6, C.dark); set(x, 7, C.dark); }
    });
    if (mood === 'angry') { if (side) set(10, 5, C.dark); else { set(6, 5, C.dark); set(9, 5, C.dark); } }
    if (mood === 'sad') { if (side) set(12, 5, C.dark); else { set(4, 5, C.dark); set(11, 5, C.dark); } }
    if (look.extra === 'glasses') {
      const lens = '#e4f2ff';
      ex.forEach((x) => { set(x - 1, 6, lens); set(x + 1, 6, lens); set(x - 1, 7, lens); set(x + 1, 7, lens); });
      if (!side) { set(7, 6, C.dark); set(8, 6, C.dark); }
    }
    // ほっぺ・口（口は 小さく。大きいと 裂けて 見える）
    if (side) set(10, 8, C.blush); else { set(4, 8, C.blush); set(11, 8, C.blush); }
    const m = mood === 'sad' || mood === 'angry' ? C.dark : C.mouth;
    if (side) set(11, 9, m);
    else { set(7, 9, m); set(8, 9, m); }
    if (look.extra === 'beard') {
      // あごひげは あごの 下から。口とは 1段 あける
      const bc = look.beardColor || '#eeeef4';
      if (!side) { rect(5, 11, 6, 1, bc); rect(6, 12, 4, 1, bc); rect(7, 13, 2, 1, bc); set(3, 8, bc); set(12, 8, bc); }
      else { rect(8, 11, 4, 1, bc); rect(9, 12, 2, 1, bc); }
    }
    return g;
  }

  function catPixels(look, dir, frame) {
    const g = grid(SW, SH);
    const { set } = painter(g);
    const fur = look.fur || '#fff6ea';
    const spot = look.spot || '#f0a860';
    // 体
    for (let y = 12; y <= 18; y++) for (let x = 3; x <= 12; x++) { const dx = x - 7.5; const dy = y - 15; if (dx * dx / 22 + dy * dy / 9 <= 1) set(x, y, fur); }
    // しっぽ
    const tx = dir === 'left' ? 13 : 2;
    for (let y = 9 + (frame % 2); y <= 15; y++) set(tx, y, spot);
    // 頭
    for (let y = 5; y <= 12; y++) for (let x = 3; x <= 12; x++) { const dx = x - 7.5; const dy = y - 8.2; if (dx * dx + dy * dy * 1.3 <= 14) set(x, y, fur); }
    [[4, 3], [4, 4], [5, 4], [11, 3], [11, 4], [10, 4]].forEach(([x, y]) => set(x, y, fur));
    set(9, 6, spot); set(10, 6, spot); set(10, 7, spot);
    if (dir !== 'up') { set(6, 8, LINE); set(6, 9, LINE); set(9, 8, LINE); set(9, 9, LINE); set(5, 10, '#f4a0b0'); set(10, 10, '#f4a0b0'); }
    return outline(g, SW, SH, true);
  }

  // まわりに 黒い 縁取りを つける。shadow なら 足元に 影
  function outline(g, W, H, shadow) {
    const out = g.map((r) => r.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (g[y][x]) continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx]);
      if (n) out[y][x] = LINE;
    }
    if (shadow) for (let x = 4; x <= 11; x++) if (!out[H - 1][x]) out[H - 1][x] = 'rgba(40,30,60,0.25)';
    return out;
  }

  // ---------- 会話の 顔（32×32）----------
  function portraitPixels(look, mood) {
    const W = 32;
    const H = 32;
    const g = grid(W, H);
    const { set, rect, get } = painter(g);
    const C = colorsOf(look);
    const st = look.style || 'short';
    const ec = look.extraColor;
    // 頭の 横幅（中心 16）：上は 丸く、あごへ 細く
    const half = (y) => {
      const t = (y - 2) / 23;
      if (t < 0 || t > 1) return -1;
      if (t < 0.42) return 12.4 * Math.sqrt(1 - Math.pow((0.42 - t) / 0.42, 2) * 0.82);
      return 12.4 - 7.2 * Math.pow((t - 0.42) / 0.58, 1.7);
    };
    const inHead = (x, y) => { const w = half(y); return w > 0 && Math.abs(x + 0.5 - 16) <= w; };

    // 後ろ髪
    if (st === 'long') for (let y = 9; y < H; y++) for (let x = 3; x <= 28; x++) set(x, y, C.hair);
    if (st === 'twin') { rect(0, 10, 4, 12, C.hair); rect(28, 10, 4, 12, C.hair); rect(3, 10, 2, 2, ec || '#ff8fa8'); rect(27, 10, 2, 2, ec || '#ff8fa8'); }
    // 首と 肩
    rect(13, 25, 6, 3, C.skinS);
    rect(8, 27, 16, 1, C.outfit);
    rect(5, 28, 22, 4, C.outfit);
    rect(5, 28, 2, 4, C.outfitS); rect(25, 28, 2, 4, C.outfitS);
    set(15, 27, C.skinS); set(16, 27, C.skinS); set(15, 28, C.skinS); set(16, 28, C.skinS);
    if (look.extra === 'apron') { rect(11, 28, 10, 4, '#fffaf0'); rect(11, 27, 1, 1, '#fffaf0'); rect(20, 27, 1, 1, '#fffaf0'); }
    // 頭
    for (let y = 0; y < 27; y++) for (let x = 0; x < W; x++) if (inHead(x, y)) set(x, y, C.skin);
    // 髪
    if (st !== 'bald') {
      for (let y = 0; y < 27; y++) for (let x = 0; x < W; x++) {
        if (!inHead(x, y)) continue;
        const w = half(y);
        const dx = Math.abs(x + 0.5 - 16);
        const bang = y <= 11 + ((x % 5 === 2 || x % 5 === 3) ? 1 : 0) - (x >= 14 && x <= 17 ? 1 : 0);
        const sideHair = y <= 19 && dx >= w - 2.2;
        if (bang || sideHair) set(x, y, C.hair);
      }
      if (st === 'spiky') [5, 10, 15, 20, 25].forEach((x) => { rect(x, 0, 2, 3, C.hair); set(x + 1, 0, null); });
      if (st === 'bun') { rect(12, 0, 8, 3, C.hair); }
      for (let y = 0; y < 27; y++) for (let x = 0; x < W; x++) if (get(x, y) === C.hair && get(x, y + 1) === C.skin) set(x, y, C.hairS);
      [[8, 5], [9, 5], [10, 4], [11, 4], [12, 4], [7, 6], [8, 6]].forEach(([x, y]) => { if (get(x, y) === C.hair) set(x, y, C.hairL); });
    } else {
      for (let y = 12; y <= 19; y++) for (let x = 0; x < W; x++) if (inHead(x, y) && Math.abs(x + 0.5 - 16) >= half(y) - 2) set(x, y, C.hair);
      [[11, 4], [12, 4], [13, 4], [10, 5], [11, 5]].forEach(([x, y]) => set(x, y, tone(C.skin, 1.25)));
    }
    // 頭の 小物
    if (look.extra === 'bandana') { const c = ec || '#e86a6a'; for (let x = 0; x < W; x++) { if (inHead(x, 8)) set(x, 8, c); if (inHead(x, 9)) set(x, 9, tone(c, 0.85)); } rect(28, 8, 2, 2, c); rect(29, 10, 2, 3, c); }
    if (look.extra === 'hat') { const c = ec || '#e9cf86'; rect(1, 9, 30, 2, c); rect(7, 1, 18, 8, c); rect(7, 7, 18, 2, tone(c, 0.75)); }
    if (look.extra === 'bow') { const c = ec || '#f48fb1'; rect(21, 1, 3, 5, c); rect(26, 1, 3, 5, c); rect(24, 2, 2, 3, tone(c, 0.8)); }

    // 目（大きめの 黒い だ円に 白い 光）
    const eye = look.eye || 'dot';
    const EX = [10, 20];
    EX.forEach((x) => {
      if (eye === 'closed') { set(x - 1, 16, C.dark); set(x, 17, C.dark); set(x + 1, 17, C.dark); set(x + 2, 16, C.dark); }
      else if (eye === 'smile') { set(x - 1, 17, C.dark); set(x, 16, C.dark); set(x + 1, 16, C.dark); set(x + 2, 17, C.dark); }
      else {
        const top = mood === 'angry' ? 16 : 15;
        rect(x, top, 2, 19 - top, C.dark);
        set(x, top, '#ffffff');
      }
    });
    if (mood === 'angry') { set(8, 13, C.dark); set(9, 13, C.dark); set(10, 14, C.dark); set(11, 14, C.dark); set(23, 13, C.dark); set(22, 13, C.dark); set(21, 14, C.dark); set(20, 14, C.dark); }
    if (mood === 'sad') { set(8, 14, C.dark); set(9, 14, C.dark); set(10, 13, C.dark); set(23, 14, C.dark); set(22, 14, C.dark); set(21, 13, C.dark); }
    if (look.extra === 'glasses') {
      EX.forEach((x) => {
        for (let i = x - 2; i <= x + 3; i++) { set(i, 13, C.dark); set(i, 20, C.dark); }
        for (let j = 13; j <= 20; j++) { set(x - 2, j, C.dark); set(x + 3, j, C.dark); }
        for (let i = x - 1; i <= x + 2; i++) for (let j = 14; j <= 19; j++) if (get(i, j) === C.skin || get(i, j) === C.hair || get(i, j) === C.hairS) set(i, j, '#e4f2ff');
      });
      rect(14, 15, 4, 1, C.dark);
    }
    // ほっぺ・口
    rect(7, 20, 3, 1, C.blush); rect(22, 20, 3, 1, C.blush);
    if (mood === 'sad') { set(14, 23, C.dark); set(15, 22, C.dark); set(16, 22, C.dark); set(17, 23, C.dark); }
    else if (mood === 'angry') rect(14, 22, 4, 1, C.dark);
    else { set(15, 22, C.mouth); set(16, 22, C.mouth); }
    if (look.extra === 'beard') {
      // あごひげ：あご先（24段目）から下。口（22段目）とは 1段 あける
      const bc = look.beardColor || '#eeeef4';
      for (let y = 24; y <= 30; y++) { const w = Math.max(1, 6 - (y - 24) * 0.8); for (let x = 0; x < W; x++) if (Math.abs(x + 0.5 - 16) <= w) set(x, y, bc); }
      for (let y = 17; y <= 22; y++) for (let x = 0; x < W; x++) if (inHead(x, y) && Math.abs(x + 0.5 - 16) >= half(y) - 1.2) set(x, y, bc);
    }
    return outline(g, W, H, false);
  }

  // ---------- 手で 打った キャラ（16×24。art/chara.txt → js/pixart.js）----------
  // 頭・髪・体の 部品を 重ね、目の 形・小物（バンダナ・帽子・めがね・ひげ・エプロン など）を 足す
  const HAND_STYLE = { short: 'short', long: 'long', bald: 'bald', bun: 'short', spiky: 'short', twin: 'long', bob: 'short' };
  function handPixels(look, dir, frame, mood) {
    const A = window.PIXART;
    const st = HAND_STYLE[look.style] || 'short';
    const flip = dir === 'left';
    const dd = flip ? 'right' : dir;
    const L = Array.from({ length: 24 }, () => new Array(16).fill('.'));
    const stamp = (rows, oy) => rows && rows.forEach((r, y) => { for (let x = 0; x < 16; x++) if (r[x] !== '.') L[oy + y][x] = r[x]; });
    stamp(A[`back.${st}.${dd}`], 15);
    // 歩きは 4コマ：立ち → 片足 → 立ち → もう片方の 足（前・後ろ向きは 片足の 絵を 左右反転）
    const f4 = frame % 4;
    const legs = A[`body.${dd}.${f4 % 2}`];
    stamp(f4 === 3 && dd !== 'right' ? legs.map((r) => r.split('').reverse().join('')) : legs, 15);
    stamp(A[`head.${st}.${dd}`], 2);
    if (look.style === 'bun') stamp(A['top.bun'], 0);
    if (look.style === 'spiky') stamp(A['top.ahoge'], 0);
    const set = (x, y, ch) => { if (x >= 0 && y >= 0 && x < 16 && y < 24) L[y][x] = ch; };
    const isHair = (ch) => ch === 'h' || ch === 'H' || ch === 'l';
    // 目：前向きは 5・12列目、横向きは 12列目（どちらも 11〜12段目）
    if (dd !== 'up') {
      // 眼鏡の 人は 目が 1ドット 内側（レンズの 中。型紙 全身_眼鏡_*.png に 合わせる）
      const gl = look.extra === 'glasses' && A[`acc.glasses.${dd}`];
      if (gl) stamp(gl, 2);
      const ex = gl ? (dd === 'down' ? [5, 10] : [12]) : dd === 'down' ? [4, 11] : [11];
      const eye = look.eye || 'dot';
      const bg = gl ? 'g' : 's'; // 目を 消した あとの 色（眼鏡の 人は レンズ）
      ex.forEach((x) => {
        if (eye === 'closed') { set(x, 11, bg); set(x, 12, 'e'); set(x + (x < 8 ? -1 : 1), 12, 'e'); }
        else if (eye === 'smile') { set(x, 12, bg); set(x - 1, 12, 'e'); set(x + 1, 12, 'e'); }
        if (mood === 'angry') { set(x, 11, bg); set(x + (x < 8 ? 1 : -1), 10, 'e'); }
        if (mood === 'sad') set(x + (x < 8 ? -1 : 1), 10, 'e');
      });
      if (look.extra === 'glasses') {
        // 眼鏡の 部品（art/chara.txt の acc.glasses.*。型紙で 直せる）は 目より 先に 重ねてある
        if (!gl) {
          ex.forEach((x) => { [[-1, 11], [1, 11], [-1, 12], [1, 12]].forEach(([dx, y]) => set(x + dx, y, 'g')); });
          if (dd === 'down') for (let x = 6; x <= 9; x++) set(x, 11, 'o');
        }
      }
    }
    if (look.extra === 'bandana') for (let x = 1; x < 15; x++) { if (isHair(L[6][x])) L[6][x] = 'x'; if (isHair(L[7][x]) && (x === 1 || x === 14)) L[7][x] = 'X'; }
    if (look.extra === 'bandana' && dd !== 'up') { set(dd === 'down' ? 15 : 0, 6, 'x'); set(dd === 'down' ? 15 : 0, 7, 'X'); }
    if (look.extra === 'hat') {
      for (let y = 1; y <= 6; y++) for (let x = 3; x <= 12; x++) set(x, y, y === 1 || x === 3 || x === 12 ? 'o' : y === 5 ? 'X' : 'x');
      for (let x = 0; x < 16; x++) { set(x, 6, x === 0 || x === 15 ? 'o' : 'x'); set(x, 7, 'o'); }
    }
    if (look.extra === 'bow' && dd !== 'up') { [[11, 1], [11, 2], [11, 3], [13, 1], [13, 2], [13, 3], [12, 2]].forEach(([x, y]) => set(flip ? x : x, y, 'x')); [[10, 1], [10, 2], [10, 3], [14, 1], [14, 2], [14, 3], [11, 0], [13, 0], [11, 4], [13, 4]].forEach(([x, y]) => { if (L[y][x] === '.') set(x, y, 'o'); }); }
    if (look.style === 'twin' && dd !== 'up') { set(1, 9, 'x'); set(14, 9, 'x'); }
    if (look.extra === 'beard' && dd !== 'up') {
      const rows = dd === 'down' ? [[14, 4, 11], [15, 5, 10], [16, 6, 9], [17, 7, 8]] : [[14, 7, 12], [15, 8, 11], [16, 9, 10]];
      rows.forEach(([y, a, b]) => { for (let x = a; x <= b; x++) set(x, y, 'B'); set(a - 1, y, 'o'); set(b + 1, y, 'o'); });
    }
    if (look.extra === 'apron' && dd !== 'up') for (let y = 16; y <= 18; y++) for (let x = 6; x <= 9; x++) if (L[y][x] === 'c' || L[y][x] === 'C') set(x, y, 'W');
    if (look.extra === 'belt') for (let x = 5; x <= 10; x++) if (L[18][x] === 'C') set(x, 18, 'o');
    // 無痛札：おでこ（後ろ向きは 首）に 白い 札。下の 1段は 影
    if (look.fuda) {
      // 3×4：白い 紙の まん中に 赤い 字（縦線）、下の 段は 影。後ろ向きは 首の 後ろ
      const [fx, fy] = dd === 'down' ? [9, 6] : dd === 'right' ? [8, 6] : [7, 13];
      for (let y = fy; y < fy + 4; y++) for (let x = fx; x < fx + 3; x++) set(x, y, y === fy + 3 ? 'g' : x === fx + 1 && y > fy && dd !== 'up' ? 'r' : 'W');
    }
    const C = colorsOf(look);
    const ec = look.extraColor || (look.extra === 'hat' ? '#e9cf86' : look.extra === 'bow' ? '#f48fb1' : look.style === 'twin' ? '#ff8fa8' : '#e86a6a');
    const P = {
      o: LINE, e: LINE, s: C.skin, S: C.skinS, w: '#ffffff', h: C.hair, H: C.hairS, l: C.hairL, b: C.blush,
      c: C.outfit, C: C.outfitS, p: C.pants, P: tone(C.pants, 0.8), f: C.shoe, d: 'rgba(40,30,60,0.27)',
      x: ec, X: tone(ec, 0.75), W: '#fffaf0', r: '#b0504a', F: '#3a3040', g: '#e4f2ff', B: look.beardColor || '#eeeef4',
    };
    let g = L.map((r) => r.map((ch) => (ch === '.' ? null : P[ch] || null)));
    if (flip) g = g.map((r) => r.slice().reverse());
    return g;
  }

  function paint(g) {
    const c = document.createElement('canvas');
    c.width = g[0].length;
    c.height = g.length;
    const x = c.getContext('2d');
    g.forEach((row, y) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i, y, 1, 1); } }));
    return c;
  }

  const spriteCache = new Map();
  function sprite(look, dir = 'down', frame = 0, mood = '') {
    const key = JSON.stringify(look) + dir + (frame % 4) + mood;
    let c = spriteCache.get(key);
    if (!c) {
      c = paint(look.cat ? catPixels(look, dir, frame) : window.PIXART ? handPixels(look, dir, frame, mood) : personPixels(look, dir, frame, mood));
      spriteCache.set(key, c);
    }
    return c;
  }

  // 描く先の 1ドットが 画面の 何ピクセルか（拡大率が 整数に なるように そろえる）
  function snapScale(ctx, k) {
    const t = ctx.getTransform ? ctx.getTransform() : { a: 1, e: 0, f: 0, d: 1 };
    const kd = Math.max(1, Math.round(k * t.a));
    return { k: kd / t.a, t };
  }
  const snapX = (t, x) => (Math.round(x * t.a + t.e) - t.e) / t.a;
  const snapY = (t, y) => (Math.round(y * t.d + t.f) - t.f) / t.d;

  // (x, y) は 足元の中心、size は 表示の 高さ
  function drawPerson(ctx, look, x, y, size, dir = 'down', frame = 0, mood = '') {
    drawPixels(ctx, sprite(look, dir, frame, mood), x, y, size / SH);
    // ↑ size は 背景の 1マス×1.25（＝20ドット分）で 渡される
  }
  // ドット絵（canvas）を 足元中心 (x, y) に、1ドット k ピクセルで 描く
  function drawPixels(ctx, img, x, y, k) {
    const s = snapScale(ctx, k);
    const w = img.width * s.k;
    const h = img.height * s.k;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, snapX(s.t, x - w / 2), snapY(s.t, y - h + s.k), w, h);
    ctx.restore();
  }

  function scaled(src, sx, sy, sw, sh, w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
    return c;
  }

  function person(look, size, dir = 'down', frame = 0, mood = '') {
    const sp = sprite(look, dir, frame, mood);
    const k = Math.max(1, Math.round(size / sp.height));
    return scaled(sp, 0, 0, sp.width, sp.height, sp.width * k, sp.height * k);
  }

  // 会話の 顔：32×32 の 描きおろし。小さすぎる所（部屋の 枕の上など）は 歩く姿の 頭を 使う
  const portraitCache = new Map();
  function portrait(look, px, mood = '') {
    if (window.PIXART && !look.cat) {
      // 手打ちの キャラは 頭が 大きいので、頭と 肩を 切り抜いて 拡大する
      const sp = sprite(look, 'down', 0, mood);
      const k = Math.max(1, Math.round(px / 16));
      return scaled(sp, 0, 1, 16, 16, 16 * k, 16 * k);
    }
    if (look.cat || px < 32) {
      const sp = sprite(look, 'down', 0, mood);
      const k = Math.max(1, Math.round(px / 16));
      return scaled(sp, 0, 0, 16, 16, 16 * k, 16 * k);
    }
    const key = JSON.stringify(look) + mood;
    let c = portraitCache.get(key);
    if (!c) { c = paint(portraitPixels(look, mood)); portraitCache.set(key, c); }
    const k = Math.max(1, Math.round(px / 32));
    return scaled(c, 0, 0, 32, 32, 32 * k, 32 * k);
  }

  // ================= 下絵の にじみ取り =================
  // canvas の 図形は ふちが 中間色に なる（アンチエイリアス）。ドットのまま 拡大すると そこが ぼやけて 見える。
  // 描くときに 使った 色を 記録しておき、描き終わったら 中間色を となりの 色に 置きかえる。
  function paletteCtx(c) {
    const used = new Set();
    const trans = [];
    const note = (v) => {
      if (typeof v !== 'string') return;
      if (v[0] === '#') { used.add(parseInt(v.slice(1, 7), 16)); return; }
      const m = v.match(/rgba?\(([^)]+)\)/);
      if (!m) return;
      const p = m[1].split(',').map(Number);
      if (p.length < 4 || p[3] >= 1) used.add((p[0] << 16) | (p[1] << 8) | p[2]);
      else if (p[3] > 0) trans.push(p);
    };
    const proto = CanvasRenderingContext2D.prototype;
    ['fillStyle', 'strokeStyle'].forEach((k) => {
      const d = Object.getOwnPropertyDescriptor(proto, k);
      Object.defineProperty(c, k, { configurable: true, get() { return d.get.call(c); }, set(v) { d.set.call(c, v); note(d.get.call(c)); } });
    });
    const di = c.drawImage;
    c.drawImage = function (img, ...a) {
      // 描きこむ 絵（キャラの 顔など）の 色も 記録する
      try {
        if (img.getContext) {
          const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data;
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) used.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        }
      } catch (e) { /* 読めない 画像は そのまま */ }
      return di.call(c, img, ...a);
    };
    c.imageSmoothingEnabled = false;
    return { used, trans };
  }

  function pixelize(cv, pal) {
    const c = cv.getContext('2d');
    const w = cv.width;
    const h = cv.height;
    const im = c.getImageData(0, 0, w, h);
    const d = im.data;
    const base = [...pal.used];
    const cols = base.slice();
    // 半透明の 色は、下の 色と 重なった 結果も 正しい 色として 数える
    pal.trans.forEach(([r, g, b, a]) => base.forEach((v) => {
      const R = (v >> 16) & 255; const Gc = (v >> 8) & 255; const B = v & 255;
      cols.push((Math.round(r * a + R * (1 - a)) << 16) | (Math.round(g * a + Gc * (1 - a)) << 8) | Math.round(b * a + B * (1 - a)));
    }));
    if (!cols.length) return;
    const CR = cols.map((v) => (v >> 16) & 255);
    const CG = cols.map((v) => (v >> 8) & 255);
    const CB = cols.map((v) => v & 255);
    const dist = (v, j) => { const dr = ((v >> 16) & 255) - CR[j]; const dg = ((v >> 8) & 255) - CG[j]; const db = (v & 255) - CB[j]; return dr * dr + dg * dg + db * db; };
    const cache = new Map();
    const nearest = (v) => {
      let e = cache.get(v);
      if (e) return e;
      let best = 0;
      let bd = 1e9;
      for (let j = 0; j < cols.length; j++) { const q = dist(v, j); if (q < bd) { bd = q; best = j; } }
      e = [best, bd];
      cache.set(v, e);
      return e;
    };
    const n = w * h;
    const snap = new Int32Array(n).fill(-1); // 使った色に 近い ドット → その色の 番号
    const val = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      if (d[o + 3] < 128) { d[o + 3] = 0; snap[i] = -2; continue; }
      const v = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2];
      val[i] = v;
      const [j, q] = nearest(v);
      if (q <= 300) snap[i] = j;
    }
    for (let i = 0; i < n; i++) {
      if (snap[i] === -2) continue;
      let j = snap[i];
      if (j < 0) {
        // 中間色：となり 8マスの 色の うち いちばん 近い 色に する
        const x = i % w;
        const y = (i - x) / w;
        let bd = 1e9;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const k = snap[yy * w + xx];
          if (k < 0) continue;
          const q = dist(val[i], k);
          if (q < bd) { bd = q; j = k; }
        }
        if (j < 0) j = nearest(val[i])[0];
      }
      const o = i * 4;
      d[o] = CR[j]; d[o + 1] = CG[j]; d[o + 2] = CB[j]; d[o + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }

  // 魔物：小さく 描いてから ドットに する（半透明は 消し、くっきりさせる）
  function monster(name, species, hue, kind, px = 160) {
    const S0 = kind === 'boss' ? 48 : 40;
    const small = monsterVector(name, species, hue, kind, S0, 1, true);
    const sx = small.getContext('2d');
    const im = sx.getImageData(0, 0, S0, S0);
    const d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 120) { d[i + 3] = 0; continue; }
      d[i + 3] = 255;
      // 暗い色は 縁取りの 色に そろえる（目や 線が にじまないように）
      if (d[i] + d[i + 1] + d[i + 2] < 300) { d[i] = 42; d[i + 1] = 34; d[i + 2] = 56; continue; }
      // 色数を 減らす（8段階）
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] / 32) * 32 - (d[i + k] > 240 ? 1 : 0);
    }
    sx.putImageData(im, 0, 0);
    // 顔は ドットで 描き直す（目・ほっぺ・口が にじまないように）
    const f = small.face;
    if (f) {
      const px1 = (x, y, col) => { sx.fillStyle = col; sx.fillRect(Math.round(x), Math.round(y), 1, 1); };
      const ex = Math.max(2, Math.round(f.fs * 2.2));
      [-1, 1].forEach((sd) => {
        const x = f.fx + sd * ex;
        px1(x, f.fy - 1, LINE); px1(x, f.fy, LINE);
        px1(x + (sd > 0 ? 1 : -1) * 2, f.fy + 2, '#f4a0b0');
        if (f.mood === 'angry') px1(x - sd, f.fy - 3, LINE);
      });
      if (f.mood === 'sad') { px1(f.fx - 1, f.fy + 3, LINE); px1(f.fx, f.fy + 2, LINE); px1(f.fx + 1, f.fy + 3, LINE); }
      else if (f.mood === 'angry') { px1(f.fx - 1, f.fy + 3, LINE); px1(f.fx, f.fy + 3, LINE); px1(f.fx + 1, f.fy + 3, LINE); }
      else { px1(f.fx - 1, f.fy + 2, LINE); px1(f.fx, f.fy + 3, LINE); px1(f.fx + 1, f.fy + 2, LINE); }
    }
    const k = Math.max(1, Math.round(px / S0));
    return scaled(small, 0, 0, S0, S0, S0 * k, S0 * k);
  }

  window.Chara = { drawPerson, drawPixels, person, portrait, monster, sprite, paint, outline, tone, paletteCtx, pixelize, hash, rng, LINE };
})();
