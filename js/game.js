// game.js — 六層クエスト本体
// 画面は #app を丸ごと書き換える方式。ボタンは data-act で handlers を呼ぶ。
(function () {
  'use strict';

  // ================= データ =================
  const AREAS = window.QUIZ_AREAS || [];
  const WORDS = window.SHISHO_WORDS || [];
  const ALLQ = [];
  const QBY = {};
  // 2つ目のアプリの 問題（data/quizdata2.js。無ければ 1つ目の 125問だけ）
  // stage が 分野番号。-1 は どの分野にも 入らない「基礎」で、どの戦いにも まざって出る
  const GENERAL = [];
  (window.QUIZ_EXTRA || []).forEach((q) => {
    if (q.stage >= 0 && AREAS[q.stage]) AREAS[q.stage].quizzes.push(q);
    else {
      q.area = -1;
      q.gen = true;
      GENERAL.push(q);
      ALLQ.push(q);
      QBY[q.id] = q;
    }
  });
  AREAS.forEach((a, ai) =>
    a.quizzes.forEach((q) => {
      q.area = ai;
      ALLQ.push(q);
      QBY[q.id] = q;
    })
  );

  // [舞台名, 色相, ボス名, ボスの種族]
  const PLACES = [
    ['若草の丘', 110, 'ヨツガシラ', 'golem'],
    ['しずくの鍾乳洞', 200, 'トジルドラ', 'worm'],
    ['あばらの峰', 30, 'カゴノオウ', 'knight'],
    ['白霜の台地', 190, 'ヒョウケンキ', 'beast'],
    ['赤砂の盆地', 20, 'ボンチノヌシ', 'golem'],
    ['潮騒の浜', 175, 'ユビナミ', 'worm'],
    ['かぶと霧の森', 140, 'カブトギリ', 'ghost'],
    ['からすの回廊', 270, 'クチバシノカゲ', 'bat'],
    ['なかつ壁の迷宮', 300, 'ナカツカベ', 'knight'],
    ['あぎとの渓谷', 40, 'アギトノマジナイシ', 'wisp'],
    ['わきの霞', 230, 'カスミワキ', 'ghost'],
    ['はね骨の崖', 60, 'ハネボネ将軍', 'knight'],
    ['はらの底の淵', 320, 'フクマクノオウ', 'slime'],
    ['こしの大河', 210, 'オオコシリュウ', 'worm'],
    ['うでむねの吊り橋', 15, 'カケハシノモリビト', 'golem'],
    ['あしさきの神殿', 280, 'アシサキノカミ', 'beast'],
  ];
  const STAGES = AREAS.map((a, i) => {
    const p = PLACES[i] || [`第${i + 1}の地`, (i * 47) % 360, `${a.topic}の主`, 'golem'];
    return { idx: i, topic: a.topic, place: p[0], hue: p[1], boss: p[2], bossSpecies: p[3] };
  });
  const topicOf = (q) => (q.gen ? '基礎' : STAGES[q.area].topic);
  const LAYER_SPLIT = [3, 3, 3, 3, 2, 2];
  const LAYERS = [];
  {
    let k = 0;
    const kanji = ['一', '二', '三', '四', '五', '六'];
    for (let L = 0; k < STAGES.length; L++) {
      const n = LAYER_SPLIT[L] || 3;
      LAYERS.push({ name: `第${kanji[L] || L + 1}層`, stages: STAGES.slice(k, k + n).map((s) => s.idx) });
      k += n;
    }
  }

  const SPECIES = ['slime', 'ghost', 'knight', 'worm', 'bat', 'golem', 'wisp', 'beast'];
  const SPECIES_JA = { slime: 'スライム', ghost: 'ゴースト', knight: 'ナイト', worm: 'ワーム', bat: 'バット', golem: 'ゴーレム', wisp: 'ウィスプ', beast: 'ビースト' };

  const ITEMS = {
    herb: { name: 'やくそう', icon: '🌿', price: 20, desc: 'HPを40%回復する' },
    eye: { name: '見切りの目', icon: '👁️', price: 30, desc: 'まちがいの選択肢を2つ消す' },
    sand: { name: '時の砂', icon: '⌛', price: 25, desc: 'この問題のあいだ、敵の攻撃ゲージを止める' },
    bomb: { name: '爆裂玉', icon: '💣', price: 35, desc: '敵に大ダメージを与える' },
  };
  const ITEM_MAX = 5;

  const RELICS = {
    hachimaki: { name: '集中のハチマキ', icon: '🎌', desc: '早押しクリティカルの猶予が3秒のびる' },
    leech: { name: 'いやしの指輪', icon: '💍', desc: '正解するたびHPが少し回復する' },
    shell: { name: '亀の甲羅', icon: '🐢', desc: '受けるダメージ -25%' },
    bell: { name: '連打の鈴', icon: '🔔', desc: 'コンボ倍率の伸びと上限がアップ' },
    cat: { name: '招き猫', icon: '🐱', desc: '手に入るゴールド +50%' },
    phoenix: { name: '不死鳥の羽', icon: '🪶', desc: 'ステージ中に1度だけ、HP1で踏みとどまる' },
    crystal: { name: '予知の水晶', icon: '🔮', desc: '戦闘の最初の問題は、選択肢が2つ消えた状態で始まる' },
    hourglass: { name: '砂時計', icon: '⏳', desc: '敵の攻撃ゲージがたまるのが30%遅くなる' },
    scroll: { name: '師匠の書', icon: '📜', desc: 'まちがえても必殺ゲージが20たまる（解説を読むのも修行）' },
    gem: { name: '力の勾玉', icon: '🧿', desc: '整体力 +25%' },
    heart: { name: '命の木の実', icon: '🍎', desc: '最大HP +15' },
    herbbag: { name: '薬草袋', icon: '👝', desc: '戦闘に勝つたびHPが10%回復する' },
    // リラの 依頼「武勇伝を歌に」の 報酬だけで 手に入る 歌（only: 'quest' は 宝箱・店・商人には 出さない）。
    // 効果は 集中のハチマキと 同じ（2026-12-17 まで この 依頼の 報酬は ハチマキだった）。両方 持つと 重なる。
    // 前から ハチマキを 持っている 記録は そのまま（ID を 変えていないので 消えない）
    buyuka: { name: '武勇伝の歌', icon: '🎵', kind: '歌', only: 'quest', desc: 'リラが作ったあなたの歌。口ずさむと集中でき、早押しクリティカルの猶予が3秒のびる' },
  };
  // 宝箱・店で 出して よい お守り（依頼専用の ものを 除く）
  const relicPool = () => Object.keys(RELICS).filter((r) => !RELICS[r].only);


  // ================= タイムアタック（戦闘の 制限時間） =================
  // 既定は OFF（時間では 攻撃されない。まちがえた ときだけ 攻撃される）。
  // ON の ときの 段階。mul は 敵ごとの 基本の 制限時間（makeEnemy の gaugeTime）に 掛ける 倍率。
  // 激ムズ ＝ 2026-12-16 までの 制限時間 そのもの（×1）。秒数を 変える ときは ここだけ 直す。
  const TIME_ATTACK = [
    { id: 'easy', name: '簡単', mul: 3 },
    { id: 'normal', name: '普通', mul: 2 },
    { id: 'hard', name: '難しい', mul: 1.5 },
    { id: 'extreme', name: '激ムズ', mul: 1 },
  ];
  // いまの 段階（OFF なら null）。S.opt.ta に id を 保存（記録ごと。無ければ OFF）
  const taLevel = () => (S && S.opt && TIME_ATTACK.find((t) => t.id === S.opt.ta)) || null;

  // ================= 小道具 =================
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ================= セーブ =================
  // セーブは 3つの スロット。1番は 前からの 場所（6sq_save_v1）。いま 使っている スロットを 覚えておく
  const SLOTS = [1, 2, 3];
  const slotKey = (n) => (n === 1 ? '6sq_save_v1' : `6sq_save_v1_s${n}`);
  let SLOT = 1;
  try { SLOT = Number(localStorage.getItem('6sq_slot')) || 1; } catch (e) { /* 使えなければ 1番 */ }
  const useSlot = (n) => { SLOT = n; try { localStorage.setItem('6sq_slot', String(n)); } catch (e) { /* */ } };
  let S = null;

  function newSave(name) {
    return {
      v: 1,
      name,
      lv: 1,
      xp: 0,
      hp: 30,
      atkBonus: 0,
      gold: 30,
      items: { herb: 2, eye: 1, sand: 0, bomb: 0 },
      relics: [],
      unlocked: 0,
      cleared: [],
      stats: { answered: 0, correct: 0, crits: 0, bestCombo: 0, kills: 0, specials: 0, elites: 0, overcome: 0, treated: 0, nasty: 0, fieldKills: 0 },
      qs: {}, // 問題ID → { n:出題数, w:まちがい数, f:まちがえた後の連続正解, t:最後に出た時刻 }
      tick: 0,
      run: null,
      opt: { autoNext: true },
      endingSeen: false,
      // 町まわり
      town: 'village',
      where: 'town',
      world: null,
      car: { fuel: 3, max: 30, on: false, owned: true },
      friend: {},
      talkDay: {},
      declined: {},
      usedGear: [],
      home: { town: 'village', tier: 0 },
      day: 1,
      dayFought: true,
      min: 7 * 60, // その日の 時刻（分）。24時を 過ぎると 25*60… と 増えていく
      rent: { amount: STORY.RENT.amount, due: STORY.RENT.first, overdue: 0 },
      evicted: false,
      mom: 'home', // 'home'（母さんの家）| 'hospital'（ユビサキ町の病院）| 'myhouse'（自分の家）
      clinicOpen: false,
      rep: 0,
      customers: [],
      quests: {},
      flags: {},
      gear: [],
      equip: { glove: null, cloth: null },
      agency: false,
      love: {},
      spouse: null,
      datedDay: 0,
      trainedDay: 0,
      drinks: 0,
      drinkDay: 0,
    };
  }
  // 古いセーブに足りない項目を足す
  function upgradeSave(d) {
    const base = newSave(d.name);
    Object.keys(base).forEach((k) => { if (d[k] === undefined) d[k] = base[k]; });
    Object.keys(base.stats).forEach((k) => { if (d.stats[k] === undefined) d.stats[k] = 0; });
    if (d.car.owned === undefined) d.car.owned = true;
    // 装備は 以前は ID の文字列だった
    ['glove', 'cloth'].forEach((k) => { if (typeof d.equip[k] === 'string') d.equip[k] = { id: d.equip[k], flaw: null }; });
    return d;
  }
  function save() {
    try { localStorage.setItem(slotKey(SLOT), JSON.stringify(S)); } catch (e) { console.warn('save failed', e); }
  }
  function load(n = SLOT) {
    try {
      const raw = localStorage.getItem(slotKey(n));
      if (!raw) return null;
      const d = JSON.parse(raw);
      return d && d.v === 1 ? upgradeSave(d) : null;
    } catch (e) {
      return null;
    }
  }

  // ================= ステータス =================
  const has = (r) => S.relics.includes(r);

  // 画面の 上の 操作説明は、その 画面を 初めて 開いたときだけ 出す（数秒で 消える）
  const tipOnce = (key) => {
    if (!S || S.flags['tip_' + key]) return false;
    S.flags['tip_' + key] = true;
    save();
    return true;
  };

  // ================= 時間 =================
  // 1日は 7:00 に 始まる。歩く・戦う・施術する などで 時間が 進む。24:00 を 過ぎると 倒れて 眠る
  const passTime = (m) => { if (S) S.min = (S.min || 7 * 60) + m; };
  const hourNow = () => (S ? S.min / 60 : 7);
  const isNight = () => { const h = hourNow() % 24; return h >= 19 || h < 5; };
  const clockText = () => {
    const t = Math.floor(S.min);
    const h = Math.floor(t / 60) % 24;
    const m = t % 60;
    const icon = hourNow() < 10 ? '🌅' : hourNow() < 17 ? '☀️' : hourNow() < 19 ? '🌇' : '🌙';
    return `${icon} ${h}:${String(m).padStart(2, '0')}`;
  };
  // 身につけている装備 { g, flaw }。中古の「ボロい」は性能 7割
  const equipped = (slot) => {
    const e = S.equip && S.equip[slot];
    if (!e) return null;
    const g = STORY.GEAR[slot].find((x) => x.id === e.id);
    return g ? { g, flaw: e.flaw || null } : null;
  };
  const gearVal = (slot, stat) => {
    const e = equipped(slot);
    return e ? Math.floor(e.g[stat] * (e.flaw === 'worn' ? 0.7 : 1)) : 0;
  };
  const hasFlaw = (f) => ['glove', 'cloth'].some((k) => { const e = equipped(k); return e && e.flaw === f; });
  const maxHp = () => 30 + 6 * (S.lv - 1) + (has('heart') ? 15 : 0) + gearVal('cloth', 'hp');
  const atk = () => Math.round((10 + 2 * (S.lv - 1) + S.atkBonus + gearVal('glove', 'atk')) * (has('gem') ? 1.25 : 1));
  const xpNeed = (lv) => Math.floor(15 * Math.pow(lv, 1.4));
  const heal = (n) => {
    const before = S.hp;
    S.hp = clamp(S.hp + Math.round(n), 0, maxHp());
    return S.hp - before;
  };
  // noBonus: 招き猫を効かせない（お礼・仕送りなど）
  const gainGold = (n, noBonus) => {
    const g = Math.round(n * (has('cat') && !noBonus ? 1.5 : 1));
    S.gold += g;
    return g;
  };
  function gainXp(n) {
    S.xp += n;
    const ups = [];
    while (S.xp >= xpNeed(S.lv)) {
      S.xp -= xpNeed(S.lv);
      const oldMax = maxHp();
      const oldAtk = atk();
      S.lv++;
      S.hp = maxHp();
      ups.push({ lv: S.lv, hp: maxHp() - oldMax, atk: atk() - oldAtk });
    }
    return ups;
  }
  const title = (lv) =>
    lv >= 30 ? '六層の継承者' : lv >= 24 ? '名人' : lv >= 18 ? '師範代' : lv >= 13 ? '一人前' : lv >= 8 ? '若手治療家' : lv >= 4 ? '見習い' : '入門者';

  // ================= 出題 =================
  function qInfo(id) {
    return S.qs[id] || (S.qs[id] = { n: 0, w: 0, f: 0, t: -99 });
  }
  const isWeak = (id) => {
    const s = S.qs[id];
    return !!s && s.w > 0 && s.f < 2;
  };
  // 出題を選ぶ。まだ出ていない問題・苦手な問題・しばらく出ていない問題ほど出やすい。
  // 20% の確率で、他の分野の苦手問題が「復習」として割り込む。
  function pickQuestion(stageIdx, exclude) {
    const weak = ALLQ.filter((q) => isWeak(q.id) && q.area !== stageIdx && !exclude.has(q.id));
    if (weak.length && Math.random() < 0.2) return { q: pick(weak), review: true };
    const gen = GENERAL.filter((q) => !exclude.has(q.id));
    if (gen.length && Math.random() < 0.15) return { q: pick(gen), review: false };
    let pool = AREAS[stageIdx].quizzes.filter((q) => !exclude.has(q.id));
    if (!pool.length) {
      // この戦闘で全部出たら、直前の問題以外から選び直す
      const last = [...exclude].pop();
      exclude.clear();
      pool = AREAS[stageIdx].quizzes.filter((q) => q.id !== last);
      if (!pool.length) pool = AREAS[stageIdx].quizzes;
    }
    const weights = pool.map((q) => {
      const s = S.qs[q.id];
      if (!s || s.n === 0) return 4;
      return 1 + (isWeak(q.id) ? 3 : 0) + Math.min(3, (S.tick - s.t) / 8);
    });
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return { q: pool[i], review: false };
    }
    return { q: pool[pool.length - 1], review: false };
  }
  // 答えを記録。まちがえた問題を2回続けて正解すると「克服」。戻り値 true = 今克服した
  function recordAnswer(q, ok) {
    const s = qInfo(q.id);
    s.n++;
    s.t = ++S.tick;
    S.stats.answered++;
    if (ok) {
      S.stats.correct++;
      if (s.w > 0 && s.f < 2) {
        s.f++;
        if (s.f === 2) S.stats.overcome++;
        return s.f === 2;
      }
    } else {
      s.w++;
      s.f = 0;
    }
    return false;
  }
  function shuffledChoices(q) {
    return shuffle(q.c.map((text, i) => ({ text, ok: i === q.a })));
  }

  // ================= 描画の土台 =================
  const $app = document.getElementById('app');
  const $modal = document.getElementById('modal');
  let handlers = {};
  let modalHandlers = {};
  function view(html, hs = {}) {
    closeModal();
    DBG.log('画面', html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 20));
    // 前の 画面の 会話の 箱が 残って、戦闘など 別の 画面の 上から 押せて しまう のを 防ぐ
    const dlg = document.getElementById('dialog');
    if (dlg) { dlg.classList.remove('show'); dlg.innerHTML = ''; dlg.onclick = null; dlg.onpointerdown = null; }
    $app.innerHTML = html;
    $app.scrollTop = 0;
    handlers = hs;
  }
  function modal(html, hs = {}) {
    $modal.innerHTML = `<div class="modal-box">${html}</div>`;
    $modal.classList.add('show');
    modalHandlers = hs;
  }
  function closeModal() {
    $modal.classList.remove('show');
    $modal.innerHTML = '';
    modalHandlers = {};
  }
  document.body.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const inModal = $modal.contains(el);
    const fn = inModal ? modalHandlers[el.dataset.act] : handlers[el.dataset.act];
    if (fn) {
      Sound.unlock();
      fn(el.dataset.arg, el, e);
    }
  });

  function spriteImg(canvas, cls = '') {
    return `<img class="chara ${cls}" src="${canvas.toDataURL()}" alt="">`;
  }
  let heroUrl = null;
  const heroImg = (cls = '') => {
    if (!heroUrl) heroUrl = Chara.person(STORY.LOOKS.hero, 96).toDataURL();
    return `<img class="chara ${cls}" src="${heroUrl}" alt="">`;
  };

  function hpBar(cur, max, cls = '') {
    const p = clamp((cur / max) * 100, 0, 100);
    const col = p > 50 ? 'ok' : p > 20 ? 'mid' : 'low';
    return `<div class="bar hp ${cls}"><div class="fill ${col}" style="width:${p}%"></div></div>`;
  }

  function statusBar() {
    return `<div class="status">
      <div class="st-name">${esc(S.name)} <span class="lv">Lv${S.lv}</span></div>
      <div class="st-hp">HP ${S.hp}/${maxHp()} ${hpBar(S.hp, maxHp())}</div>
      <div class="st-gold">💰${S.gold}</div>
    </div>`;
  }

  function toast(msg, cls = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + cls;
    t.innerHTML = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  function shake(el = $app) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  function popup(anchor, text, cls) {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const p = document.createElement('div');
    p.className = 'pop ' + cls;
    p.textContent = text;
    p.style.left = r.left + r.width / 2 + rand(-20, 20) + 'px';
    p.style.top = r.top + r.height * 0.35 + 'px';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 1200);
  }

  function setStageTheme(stageIdx) {
    const hue = stageIdx == null ? 230 : STAGES[stageIdx].hue;
    document.documentElement.style.setProperty('--stage-hue', hue);
  }

  // ================= タイトル =================
  function screenTitle() {
    setStageTheme(null);
    Sound.bgm('title');
    const info = (d) => (d ? `${esc(d.name)} Lv${d.lv}・${d.day || 1}日目` : '空き');
    view(
      `<div class="title-screen">
        <div class="stars"></div>
        <div class="logo" data-act="logo">
          <div class="logo-sub">〜みならい治療家と六つの層〜</div>
          <h1>六層<br>クエスト</h1>
        </div>
        <div class="title-hero">${heroImg('hero-big bob')}</div>
        <div class="title-btns">
          ${SLOTS.map((n) => `<button class="btn ${n === SLOT ? 'primary' : ''}" data-act="slot" data-arg="${n}">記録${n}<small>${info(load(n))}</small></button>`).join('')}
          <button class="btn small ghost" data-act="mute">${Sound.muted ? '🔇 音：OFF' : '🔊 音：ON'}</button>
          ${debugOn() ? '<button class="btn small ghost" data-act="debug">🛠 デバッグ（町からはじめる）</button>' : ''}
        </div>
        <div class="credit">クイズ出典：六層クイズアドベンチャー<br>絵の素材：Modern Interiors / Modern Exteriors - LimeZu（limezu.itch.io）・Sprout Lands - Cup Nooble（cupnooble.itch.io）</div>
      </div>`,
      {
        slot: (a) => slotMenu(Number(a)),
        debug: screenDebug,
        // ロゴを 5回 タップすると デバッグの ボタンが 出る（この ブラウザに 覚えさせる）
        logo: () => {
          logoTaps = (logoTaps || 0) + 1;
          if (logoTaps >= 5 && !debugOn()) {
            try { localStorage.setItem('6sq_debug', '1'); } catch (e) { /* */ }
            toast('🛠 デバッグが使えるようになりました');
            screenTitle();
          }
        },
        mute: () => {
          Sound.setMuted(!Sound.muted);
          screenTitle();
        },
      }
    );
  }

  // ---------- デバッグ：各町に 着いたときの 状態から はじめる ----------
  // 記録 1〜3 とは 別の 9番に 作るので、ふだんの 記録は 消えない。町の 解放値（story.js TOWNS の unlock）まで 進んだ 状態
  let logoTaps = 0;
  const DEBUG_SLOT = 9;
  const debugOn = () => {
    try { return /[?&]debug/.test(location.search) || localStorage.getItem('6sq_debug') === '1'; } catch (e) { return false; }
  };
  function debugSave(townId) {
    const t = STORY.TOWNS.find((x) => x.id === townId);
    const d = newSave('デバッグ');
    if (townId === 'village') return d; // 村は ふつうの はじまり（母さんの家から）
    const u = t.unlock;
    d.town = townId;
    d.unlocked = u;
    d.cleared = Array.from({ length: Math.min(u, STAGES.length) }, (_, i) => i);
    d.lv = 1 + u * 2;
    d.gold = 200 + u * 150;
    d.items = { herb: 5, eye: 3, sand: 1, bomb: 1 };
    d.clinicOpen = true;
    d.day = 1 + u * 2;
    d.flags = { ch0: true, metShisho: true };
    STORY.CHAPTERS.filter((c) => c.at > 0 && c.at <= u).forEach((c) => { d.flags['ch' + c.at] = true; });
    const keep = S;
    S = d;
    d.hp = maxHp();
    S = keep;
    return d;
  }
  function screenDebug() {
    const old = load(DEBUG_SLOT);
    modal(
      `<h3>🛠 デバッグ</h3>
       <p class="small-note">その町にはじめて着いたときの状態（レベル・お金・クリア済みの洞窟・章）からはじめます。<br>
       ふだんの記録1〜3は消えません（デバッグ用の別の記録に保存されます）。</p>
       ${STORY.TOWNS.map((t) => `<button class="btn wide" data-act="go" data-arg="${t.id}">${esc(t.name)}<small>${esc(t.kind)}・洞窟${t.unlock}つクリア</small></button>`).join('')}
       ${old ? `<button class="btn wide" data-act="cont">▶ デバッグ記録のつづき<small>${esc(old.name)} Lv${old.lv}・${old.day || 1}日目</small></button>` : ''}
       <button class="btn wide ghost" data-act="close">とじる</button>`,
      {
        go: (id) => {
          closeModal();
          useSlot(DEBUG_SLOT);
          S = debugSave(id);
          save();
          Sound.sfx('levelup');
          Town.enter(id === 'village' ? { fresh: true, room: 'mom' } : { at: 'gate', fresh: true });
        },
        cont: () => {
          closeModal();
          useSlot(DEBUG_SLOT);
          S = old;
          S.opt = S.opt || { autoNext: true };
          if (S.where === 'run' && S.run) screenMap();
          else if (S.where === 'world') World.enter();
          else Town.enter({ at: 'mom', fresh: true });
        },
        close: closeModal,
      }
    );
  }

  // 記録（スロット）を 選んだとき：つづき／はじめから／ほかへ コピー／消す
  // ---------- 記録の 書き出し・読みこみ ----------
  // 記録は ブラウザの 中（ページの URL ごと）に あるので、別の URL・端末へ 移すときに 文字列に して 運ぶ。
  // 形式：「6SQ1:」＋ 記録の JSON を base64 に した もの（日本語の 名前も 崩れないよう UTF-8 で）
  const SAVE_HEAD = '6SQ1:';
  const encodeSave = (raw) => SAVE_HEAD + btoa(unescape(encodeURIComponent(raw)));
  function decodeSave(text) {
    const t = String(text || '').replace(/\s+/g, '');
    if (!t.startsWith(SAVE_HEAD)) return null;
    try {
      const raw = decodeURIComponent(escape(atob(t.slice(SAVE_HEAD.length))));
      const d = JSON.parse(raw);
      return d && d.v === 1 && d.name ? raw : null;
    } catch (e) {
      return null;
    }
  }
  function saveExport(n) {
    const raw = localStorage.getItem(slotKey(n));
    if (!raw) return;
    const code = encodeSave(raw);
    const d = JSON.parse(raw);
    modal(
      `<h3>📤 記録${n}を書き出す</h3>
       <p class="small-note">下の文字をまるごとコピーして、メモ帳やLINEの自分あてなどに残してください。
       別の端末・別のURLでは「📥 読みこむ」に貼りつけると続きから遊べます。</p>
       <textarea class="save-code" readonly>${code}</textarea>
       <button class="btn primary wide" data-act="copy">📋 コピーする</button>
       <button class="btn wide" data-act="file">💾 ファイルで保存する</button>
       <button class="btn wide ghost" data-act="back">もどる</button>`,
      {
        copy: async (a, el) => {
          const ta = document.querySelector('.save-code');
          try { await navigator.clipboard.writeText(code); } catch (e) { ta.select(); document.execCommand('copy'); }
          el.textContent = '✅ コピーしました';
        },
        file: () => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
          a.download = `六層クエスト_記録_${d.name}_${d.day || 1}日目.txt`;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        },
        back: () => slotMenu(n),
      }
    );
    const ta = document.querySelector('.save-code');
    if (ta) ta.addEventListener('focus', () => ta.select());
  }
  function saveImport(n) {
    const cur = load(n);
    const put = (raw) => {
      const d = JSON.parse(raw);
      const go = () => {
        try { localStorage.setItem(slotKey(n), raw); } catch (e) { return toast('保存できませんでした'); }
        closeModal();
        toast(`記録${n}に「${d.name} Lv${d.lv}・${d.day || 1}日目」を読みこみました`);
        screenTitle();
      };
      if (!cur) return go();
      modal(`<p>記録${n}（${esc(cur.name)} Lv${cur.lv}・${cur.day || 1}日目）に、<br>読みこんだ記録（${esc(d.name)} Lv${d.lv}・${d.day || 1}日目）を上書きします。<br>今の記録${n}は消えます。いいですか？</p>
        <div class="row"><button class="btn danger" data-act="yes">はい</button><button class="btn" data-act="no">やめる</button></div>`, { yes: go, no: () => slotMenu(n) });
    };
    modal(
      `<h3>📥 記録${n}に読みこむ</h3>
       <p class="small-note">書き出した文字（6SQ1: で始まるもの）を貼りつけて「読みこむ」。保存したファイルを選んでもかまいません。</p>
       <textarea class="save-code" placeholder="6SQ1:……"></textarea>
       <button class="btn primary wide" data-act="go">読みこむ</button>
       <label class="btn wide save-file">📄 ファイルを選ぶ<input type="file" accept=".txt,text/plain" hidden></label>
       <p class="small-note warn" id="save-err"></p>
       <button class="btn wide ghost" data-act="back">もどる</button>`,
      {
        go: () => {
          const raw = decodeSave(document.querySelector('.save-code').value);
          if (!raw) { document.getElementById('save-err').textContent = '読みこめませんでした。書き出した文字をまるごと貼りつけたか確かめてください。'; return; }
          put(raw);
        },
        back: () => slotMenu(n),
      }
    );
    const inp = document.querySelector('.save-file input');
    if (inp) inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      f.text().then((t) => { document.querySelector('.save-code').value = t.trim(); });
    });
  }

  function slotMenu(n) {
    const d = load(n);
    const info = (x) => (x ? `${esc(x.name)} Lv${x.lv}・${x.day || 1}日目` : '空き');
    const confirm = (msg, yes) => modal(`<p>${msg}</p><div class="row"><button class="btn danger" data-act="yes">はい</button><button class="btn" data-act="no">やめる</button></div>`, { yes, no: () => slotMenu(n) });
    modal(
      `<h3>記録${n}</h3><p class="small-note">${info(d)}</p>
       ${d ? '<button class="btn primary wide" data-act="cont">つづきから</button>' : ''}
       <button class="btn wide" data-act="fresh">はじめから</button>
       ${d ? '<button class="btn wide" data-act="copy">ほかの記録にコピー</button>' : ''}
       ${d ? '<button class="btn wide" data-act="exp">📤 記録を書き出す（バックアップ・引っ越し）</button>' : ''}
       <button class="btn wide" data-act="imp">📥 書き出した記録をここに読みこむ</button>
       ${d ? '<button class="btn wide danger" data-act="del">この記録を消す</button>' : ''}
       <button class="btn wide ghost" data-act="close">やめる</button>`,
      {
        exp: () => saveExport(n),
        imp: () => saveImport(n),
        cont: () => {
          closeModal();
          useSlot(n);
          S = d;
          S.opt = S.opt || { autoNext: true };
          Sound.sfx('select');
          if (S.where === 'run' && S.run) screenMap();
          else if (S.where === 'world') World.enter();
          else Town.enter({ at: 'mom', fresh: true });
        },
        fresh: () => {
          const go = () => { closeModal(); useSlot(n); Sound.sfx('select'); screenName(); };
          if (d) confirm(`記録${n}（${info(d)}）は消えます。はじめからにしますか？`, go);
          else go();
        },
        copy: () => modal(
          `<h3>記録${n}をどこにコピーしますか？</h3>
           ${SLOTS.filter((m) => m !== n).map((m) => `<button class="btn wide" data-act="to" data-arg="${m}">記録${m}<small>${info(load(m))}</small></button>`).join('')}
           <button class="btn wide ghost" data-act="back">やめる</button>`,
          {
            to: (m) => {
              m = Number(m);
              const doCopy = () => {
                try { localStorage.setItem(slotKey(m), localStorage.getItem(slotKey(n))); } catch (e) { /* */ }
                closeModal();
                toast(`記録${n}を記録${m}にコピーしました`);
                screenTitle();
              };
              if (load(m)) confirm(`記録${m}（${info(load(m))}）に上書きします。いいですか？`, doCopy);
              else doCopy();
            },
            back: () => slotMenu(n),
          }
        ),
        del: () => confirm(`記録${n}（${info(d)}）を消します。元には戻せません。`, () => {
          try { localStorage.removeItem(slotKey(n)); } catch (e) { /* */ }
          closeModal();
          screenTitle();
        }),
        close: closeModal,
      }
    );
  }

  function screenName() {
    view(
      `<div class="center-screen">
        <div class="win">
          <p>あなたのなまえを教えてください。</p>
          <input id="name-in" class="name-in" maxlength="8" placeholder="なまえ" value="みならい">
          <button class="btn primary" data-act="ok">けってい</button>
        </div>
      </div>`,
      {
        ok: () => {
          const v = document.getElementById('name-in').value.trim() || 'みならい';
          S = newSave(v);
          save();
          Sound.sfx('levelup');
          Town.enter({ fresh: true, room: 'mom' });
        },
      }
    );
    const inp = document.getElementById('name-in');
    inp.focus();
    inp.select();
  }

  // ================= 六層の門（ステージ選択） =================
  const backToTown = () => World.enter();
  function screenGate() {
    setStageTheme(null);
    Sound.bgm('field');
    save();
    const weakN = ALLQ.filter((q) => isWeak(q.id)).length;
    const seen = ALLQ.filter((q) => S.qs[q.id] && S.qs[q.id].n > 0).length;
    const layers = LAYERS.map(
      (L) => `<div class="layer">
        <div class="layer-name">${L.name}</div>
        ${L.stages
          .map((i) => {
            const st = STAGES[i];
            const locked = i > S.unlocked;
            const cleared = S.cleared.includes(i);
            const active = S.run && S.run.stage === i;
            return `<button class="stage-btn ${locked ? 'locked' : ''} ${cleared ? 'cleared' : ''} ${active ? 'active' : ''}" style="--h:${st.hue}" data-act="stage" data-arg="${i}" ${locked ? 'disabled' : ''}>
              <span class="st-no">${i + 1}</span>
              <span class="st-body"><b>${locked ? '？？？' : esc(st.place)}</b><small>${locked ? '' : `分野：${esc(st.topic)}（${AREAS[i].quizzes.length}問）`}</small></span>
              <span class="st-mark">${active ? '▶冒険中' : cleared ? '👑' : locked ? '🔒' : ''}</span>
            </button>`;
          })
          .join('')}
      </div>`
    );
    view(
      `${statusBar()}
      <div class="base">
        <div class="base-head">
          ${heroImg('hero-mid bob')}
          <div>
            <div class="base-title">▼ 六層の門</div>
            <div class="small-note">${esc(title(S.lv))} ／ 整体力${atk()} ／ つぎのLvまで${xpNeed(S.lv) - S.xp}</div>
            <div class="small-note">出会った問題${seen}/${ALLQ.length}${S.hp < maxHp() ? ` ／ <span class="warn">HP ${S.hp}/${maxHp()}（眠ると回復）</span>` : ''}</div>
          </div>
        </div>
        ${S.run ? `<button class="btn primary wide" data-act="resume">▶ ${esc(STAGES[S.run.stage].place)}の冒険をつづける</button>` : ''}
        ${layers.join('')}
      </div>
      <nav class="menu">
        <button class="btn" data-act="town">🏘️ 町へ</button>
        <button class="btn" data-act="review">📕${weakN ? `<span class="badge">${weakN}</span>` : ''}</button>
        <button class="btn" data-act="bag">🎒</button>
      </nav>`,
      {
        stage: (a) => {
          const i = Number(a);
          Sound.sfx('select');
          if (S.run && S.run.stage === i) return screenMap();
          if (S.run) {
            modal(
              `<p>いま「${esc(STAGES[S.run.stage].place)}」を冒険中です。<br>その冒険をやめて、こちらへ行きますか？</p>
               <div class="row"><button class="btn danger" data-act="yes">やめて行く</button><button class="btn" data-act="no">もどる</button></div>`,
              { yes: () => startRun(i), no: closeModal }
            );
          } else startRun(i);
        },
        resume: screenMap,
        town: backToTown,
        review: () => screenReview(screenGate),
        bag: () => screenBag(screenGate),
      }
    );
  }

  // 固まったり おかしく なったとき：直近の 出来事（今回と前回）を 見せて、コピーできる ように する
  function screenDebugLog() {
    modal(
      `<h3>🛠 不具合の記録</h3>
       <p class="small-note">固まったりおかしくなったら、ここを開いてコピーし、そのまま送ってください（個人情報は入りません）。<br>
       「前回」はページを読みこみ直す前の分です。</p>
       <textarea class="save-code" readonly>${esc(DBG.text())}</textarea>
       <button class="btn primary wide" data-act="copy">📋 コピーする</button>
       <button class="btn wide ghost" data-act="back">もどる</button>`,
      {
        copy: async (a, el) => {
          const ta = document.querySelector('.save-code');
          try { await navigator.clipboard.writeText(DBG.text()); } catch (e) { ta.select(); document.execCommand('copy'); }
          el.textContent = '✅ コピーしました';
        },
        back: screenOptions,
      }
    );
  }

  // あそびながら 書いた メモの 一覧（memo.js）。書く・消す・まとめて コピー
  function screenMemos() {
    const all = Memo.list();
    const unsent = Memo.canSend() && all.some((m) => !m.sent);
    const fixedN = Memo.fixedCount();
    modal(
      `<h3>📝 メモ</h3>
       <p class="small-note">直してほしい所を書いておく場所です。場面は自動で付きます。${Memo.canSend() ? '保存すると作者に届きます。' : 'この端末に残ります。'}</p>
       <button class="btn primary wide" data-act="add">＋ いまの場面で書く</button>
       ${unsent ? '<button class="btn wide" data-act="send">未送信を送る</button>' : ''}
       ${all.length ? `<button class="btn wide" data-act="copy">📋 全部コピーする</button>
       <textarea class="save-code" readonly>${esc(Memo.asText())}</textarea>` : '<p class="small-note">まだありません。</p>'}
       ${fixedN ? `<p class="small-note">✅ 直したメモが${fixedN}件あります。遊んで確かめたら「確認OK」で消してください。</p>` : ''}
       <div class="memo-list">${all.slice().reverse().sort((a, b) => (Memo.fixOf(b) ? 1 : 0) - (Memo.fixOf(a) ? 1 : 0)).map((m) => { const f = Memo.fixOf(m); return `<div class="memoitem${f ? ' fixed' : ''}">
         ${f ? `<b class="fix-tag">${f.left ? `🔧 一部修正（残り：${esc(f.left)}）` : '✅ 修正済み'}</b><div class="fix-what">→ ${esc(f.what)}</div>` : ''}
         <small>${m.sent ? '✓ 送信ずみ　' : Memo.canSend() ? '未送信　' : ''}${esc(Memo.stamp(m.at))}</small>
         <div class="memo-text">${esc(m.text)}</div>
         <small class="memo-where">${esc(m.where).replace(/\n/g, '<br>')}</small>
         ${f ? `<button class="btn small primary" data-act="ok" data-arg="${m.at}">✓ 確認OK（消す）</button>` : `<button class="btn small" data-act="del" data-arg="${m.at}">消す</button>`}</div>`; }).join('')}</div>
       <button class="btn wide ghost" data-act="back">もどる</button>`,
      {
        add: () => { closeModal(); Memo.open(screenMemos); },
        send: () => { Memo.flush(screenMemos); },
        copy: (a, el) => { el.textContent = Memo.copy(document.querySelector('.save-code')) ? '✅ コピーしました' : '下の文字を長押ししてコピーしてください'; },
        ok: (at) => { Memo.remove(Number(at)); screenMemos(); },
        del: (at, el) => {
          if (el.dataset.sure) { Memo.remove(Number(at)); screenMemos(); }
          else { el.dataset.sure = '1'; el.textContent = '消す？'; }
        },
        back: screenOptions,
      }
    );
  }

  // タイムアタックの 選択（OFF／簡単／普通／難しい／激ムズ）
  function screenTimeAttack() {
    const cur = S.opt.ta || 'off';
    const sec = (t) => Math.round(17 * t.mul); // 最初の 洞窟の ふつうの 敵の 秒数（目安）
    const b = (id, label, note) =>
      `<button class="btn wide${cur === id ? ' primary' : ''}" data-act="ta" data-arg="${id}">${cur === id ? '▶ ' : ''}${label}<small>${note}</small></button>`;
    modal(
      `<h3>⏱ タイムアタック</h3>
       <p>ONにすると、考えている間に敵の攻撃ゲージがたまり、いっぱいになると攻撃される。秒数は最初の洞窟のふつうの敵の目安（奥の洞窟・強い敵ほど短い）</p>
       ${b('off', 'OFF', '時間では攻撃されない（まちがえたときだけ）')}
       ${TIME_ATTACK.map((t) => b(t.id, t.name, `約${sec(t)}秒`)).join('')}
       <button class="btn wide ghost" data-act="back">もどる</button>`,
      {
        ta: (id) => { S.opt.ta = id === 'off' ? null : id; save(); screenTimeAttack(); },
        back: screenOptions,
      }
    );
  }

  function screenOptions() {
    modal(
      `<h3>せってい</h3>
       <button class="btn wide" data-act="mute">${Sound.muted ? '🔇 音：OFF' : '🔊 音：ON'}</button>
       <button class="btn wide" data-act="auto">正解したとき：${S.opt.autoNext ? '自動で次へ' : 'タップで次へ'}</button>
       <button class="btn wide" data-act="timer">⏱ タイムアタック：${taLevel() ? taLevel().name : 'OFF'}</button>
       <button class="btn wide" data-act="title">タイトルへ</button>
       <button class="btn wide" data-act="memo">📝 メモ（直してほしい所）${Memo.list().length ? `：${Memo.list().length}件` : ''}${Memo.fixedCount() ? `<small>✅ 修正済み${Memo.fixedCount()}件</small>` : ''}</button>
       <button class="btn wide" data-act="fab">📝 ボタン：${Memo.fabOn() ? '画面に出す' : '隠す'}</button>
       <button class="btn wide" data-act="dbg">🛠 不具合の記録（固まったとき）</button>
       <button class="btn wide danger" data-act="reset">記録をすべて消す</button>
       <button class="btn wide ghost" data-act="close">とじる</button>`,
      {
        mute: () => { Sound.setMuted(!Sound.muted); screenOptions(); },
        auto: () => { S.opt.autoNext = !S.opt.autoNext; save(); screenOptions(); },
        timer: screenTimeAttack,
        title: () => { save(); screenTitle(); },
        dbg: screenDebugLog,
        memo: screenMemos,
        fab: () => { Memo.setFab(!Memo.fabOn()); screenOptions(); },
        reset: () =>
          modal(
            `<p>レベル・お守り・復習の書など、すべての記録が消えます。<br>元には戻せません。</p>
             <div class="row"><button class="btn danger" data-act="yes">すべて消す</button><button class="btn" data-act="no">やめる</button></div>`,
            {
              yes: () => {
                try { localStorage.removeItem(slotKey(SLOT)); } catch (e) {}
                S = null;
                screenTitle();
              },
              no: screenOptions,
            }
          ),
        close: closeModal,
      }
    );
  }

  // ================= 復習の書 =================
  function screenReview(back, onlyWeak = true) {
    const list = ALLQ.filter((q) => S.qs[q.id] && S.qs[q.id].w > 0 && (!onlyWeak || isWeak(q.id)));
    const byArea = {};
    list.forEach((q) => (byArea[q.area] = byArea[q.area] || []).push(q));
    const body = Object.keys(byArea).length
      ? Object.keys(byArea)
          .map(
            (ai) => `<h3 class="rv-area">${esc(ai === '-1' ? '基礎' : STAGES[ai].topic)}</h3>` +
              byArea[ai]
                .map((q) => {
                  const s = S.qs[q.id];
                  return `<details class="rv-item ${isWeak(q.id) ? '' : 'done'}">
                    <summary>${isWeak(q.id) ? `<span class="tag weak">あと${2 - s.f}回</span>` : '<span class="tag ok">克服</span>'} ${esc(q.q)}</summary>
                    <div class="rv-ans">⭕ ${esc(q.c[q.a])}</div>
                    <div class="rv-exp">${esc(q.e)}</div>
                    <div class="small-note">まちがえた回数${s.w}</div>
                  </details>`;
                })
                .join('')
          )
          .join('')
      : `<p class="empty">${onlyWeak ? '苦手な問題はありません。すばらしい！' : 'まだまちがえた問題はありません。'}</p>`;
    view(
      `<div class="page">
        <h2>📕 復習の書</h2>
        <p class="small-note">まちがえた問題は、戦闘で出やすくなります。続けて2回正解すると「克服」。</p>
        ${window.MANUAL && window.MANUAL.length ? '<button class="btn wide" data-act="msearch">🔎 手技を探す（手技まとめ・早見表）</button>' : ''}
        <div class="row"><button class="btn small ${onlyWeak ? 'primary' : ''}" data-act="weak">苦手だけ</button><button class="btn small ${onlyWeak ? '' : 'primary'}" data-act="all">克服ずみも</button></div>
        ${body}
      </div>
      <nav class="menu"><button class="btn wide" data-act="back">もどる</button></nav>`,
      { back, weak: () => screenReview(back, true), all: () => screenReview(back, false), msearch: () => manualSearch() }
    );
  }

  // ================= つよさ =================
  function screenBag(back) {
    const st = S.stats;
    const rate = st.answered ? Math.round((st.correct / st.answered) * 100) : 0;
    const seen = ALLQ.filter((q) => S.qs[q.id] && S.qs[q.id].n > 0).length;
    view(
      `<div class="page">
        <h2>🎒 つよさ</h2>
        <div class="win">
          <div class="bag-head">${heroImg('hero-mid')}<div><b>${esc(S.name)}</b><br>${esc(title(S.lv))}</div></div>
          <table class="tbl">
            <tr><td>レベル</td><td>${S.lv}（つぎまで${xpNeed(S.lv) - S.xp}）</td></tr>
            <tr><td>HP</td><td>${S.hp} / ${maxHp()}</td></tr>
            <tr><td>整体力</td><td>${atk()}${S.atkBonus ? `（修行 +${S.atkBonus}）` : ''}</td></tr>
            <tr><td>ゴールド</td><td>${S.gold}</td></tr>
          </table>
        </div>
        <h3>お守り</h3>
        ${S.relics.length ? S.relics.map((r) => `<div class="relic-line">${RELICS[r].icon} <b>${RELICS[r].name}</b><br><small>${RELICS[r].desc}</small></div>`).join('') : '<p class="small-note">まだ持っていません。強敵やボスを倒すと手に入ります。</p>'}
        <h3>どうぐ</h3>
        ${Object.keys(ITEMS).map((k) => `<div class="relic-line">${ITEMS[k].icon} <b>${ITEMS[k].name}</b> ×${S.items[k] || 0}<br><small>${ITEMS[k].desc}</small></div>`).join('')}
        <h3>きろく</h3>
        <table class="tbl">
          <tr><td>答えた数</td><td>${st.answered}</td></tr>
          <tr><td>正答率</td><td>${rate}%</td></tr>
          <tr><td>出会った問題</td><td>${seen} / ${ALLQ.length}</td></tr>
          <tr><td>会心の一撃</td><td>${st.crits}</td></tr>
          <tr><td>最大コンボ</td><td>${st.bestCombo}</td></tr>
          <tr><td>はらった病魔</td><td>${st.kills}</td></tr>
          <tr><td>クリアした地</td><td>${S.cleared.length} / ${STAGES.length}</td></tr>
        </table>
      </div>
      <nav class="menu"><button class="btn wide" data-act="back">もどる</button></nav>`,
      { back }
    );
  }

  // ================= ステージ（洞窟の 探索は dungeon.js） =================
  function startRun(stageIdx) {
    closeModal();
    S.where = 'run';
    S.run = Dungeon.newRun(stageIdx);
    if (S.hp <= 0) S.hp = 1;
    save();
    Sound.sfx('move');
    Dungeon.enter();
  }
  const screenMap = () => Dungeon.enter();
  // 第何層か（0〜5）
  function layerOf(stageIdx) {
    let k = 0;
    for (let L = 0; L < LAYER_SPLIT.length; L++) { k += LAYER_SPLIT[L]; if (stageIdx < k) return L; }
    return LAYER_SPLIT.length - 1;
  }
  // 洞窟の 中での 戦い。onWin が 無ければ ボス（倒すと ステージクリア）
  function dungeonBattle(kind, onWin) {
    passTime(10);
    startBattle(kind, randi(0, 99), randi(0, 99), { onWin });
  }

  // ================= 敵 =================
  function makeEnemy(stageIdx, kind, r, i) {
    const st = STAGES[stageIdx];
    const s = stageIdx;
    let name, species;
    if (kind === 'boss') {
      name = st.boss;
      species = st.bossSpecies;
    } else {
      const sr = Chara.rng(Chara.hash(st.place + r * 7 + i));
      species = SPECIES[Math.floor(sr() * SPECIES.length)];
      name = (kind === 'elite' ? '猛る' : '') + st.topic + SPECIES_JA[species];
    }
    const hpBase = 26 + s * 9;
    const mult = kind === 'boss' ? 2.6 : kind === 'elite' ? 1.7 : 1;
    const hp = Math.round(hpBase * mult);
    const dmg = (5 + s * 2.2) * (kind === 'boss' ? 1.35 : kind === 'elite' ? 1.2 : 1);
    let gaugeTime = Math.max(10, 17 - s * 0.35) - (kind === 'boss' ? 2 : kind === 'elite' ? 1 : 0);
    if (has('hourglass')) gaugeTime *= 1.3;
    const xp = Math.round((8 + s * 3) * (kind === 'boss' ? 4 : kind === 'elite' ? 2 : 1));
    const gold = Math.round((randi(8, 14) + s * 2) * (kind === 'boss' ? 3 : kind === 'elite' ? 2 : 1));
    const sprite = Chara.monster(name, species, st.hue, kind === 'battle' ? 'normal' : kind, 200);
    return { name, species, hp, hpMax: hp, dmg, gaugeTime, xp, gold, sprite, kind };
  }

  // ================= バトル =================
  let B = null;

  // opts.field: 町の外での戦い（stageIdx と onWin を渡す）
  function startBattle(kind, r, i, opts = {}) {
    const stageIdx = opts.field ? opts.stageIdx : S.run.stage;
    const e = makeEnemy(stageIdx, kind, r, i);
    B = {
      kind, r, i, stageIdx, e, field: !!opts.field, onWin: opts.onWin,
      gauge: 0, combo: 0, sp: 0,
      asked: new Set(),
      q: null, choices: null, review: false,
      answered: true, // 問題が出るまで操作させない
      paused: true,
      frozenQ: false,
      qElapsed: 0,
      critWin: 6,
      first: true,
      last: performance.now(),
      raf: 0,
      over: false,
    };
    Sound.bgm(kind === 'boss' ? 'boss' : 'battle');
    renderBattle();
    battleMsg(`${kind === 'boss' ? '👑 ' : ''}${esc(e.name)}があらわれた！`);
    B.raf = requestAnimationFrame(battleLoop);
    setTimeout(() => { if (B && !B.over) nextQuestion(); }, kind === 'boss' ? 1600 : 1000);
  }

  function renderBattle() {
    const st = STAGES[B.stageIdx];
    view(
      `<div class="battle ${B.kind}">
        <div class="enemy-zone">
          <div class="enemy-name">${B.kind === 'boss' ? '👑 ' : B.kind === 'elite' ? '💀 ' : ''}${esc(B.e.name)}</div>
          <div class="ebars">
            ${hpBar(B.e.hp, B.e.hpMax, 'enemy-hp')}
            <div class="bar gauge"><div class="fill" id="gauge"></div><span class="gauge-label">${taLevel() ? `攻撃まで（${taLevel().name}）` : 'タイムアタック OFF'}</span></div>
          </div>
          <div class="enemy-sprite" id="enemy">${spriteImg(B.e.sprite, 'monster ' + B.kind)}</div>
          <div class="combo" id="combo"></div>
        </div>
        <div class="qbox">
          <div class="qmeta"><span class="tag">${esc(st.topic)}</span><span id="qtag"></span><span class="crit-wrap"><span class="crit" id="crit">⚡会心</span></span></div>
          <div class="qtext" id="qtext"></div>
        </div>
        <div class="choices" id="choices">
          ${[0, 1, 2, 3].map((k) => `<button class="choice" id="ch${k}" data-act="ans" data-arg="${k}" disabled></button>`).join('')}
        </div>
        <div class="pzone">
          <div class="prow">
            <span>${esc(S.name)} Lv${S.lv}</span>
            <span id="php">HP ${S.hp}/${maxHp()}</span>
          </div>
          <div id="phpbar">${hpBar(S.hp, maxHp())}</div>
          <div class="bar sp"><div class="fill" id="spbar"></div><span class="gauge-label">必殺</span></div>
          <div class="actions">
            ${Object.keys(ITEMS).map((k) => `<button class="item-btn" id="it-${k}" data-act="item" data-arg="${k}"><span>${ITEMS[k].icon}</span><b>${S.items[k] || 0}</b></button>`).join('')}
            <button class="special-btn" id="special" data-act="special" disabled>六層掌</button>
          </div>
        </div>
        <div class="panel hidden" id="panel"></div>
      </div>`,
      { ans: (a) => answer(Number(a)), item: useItem, special: useSpecial, next: panelNext, pin: pinPanel, manual: () => { pinPanel(); manualView(B.q); } }
    );
    updateBattleUI();
  }

  function battleMsg(html) {
    const el = document.getElementById('qtext');
    if (el) el.innerHTML = `<span class="msg">${html}</span>`;
  }

  function updateBattleUI() {
    if (!B) return;
    const ehp = document.querySelector('.enemy-hp .fill');
    if (ehp) {
      const p = clamp((B.e.hp / B.e.hpMax) * 100, 0, 100);
      ehp.style.width = p + '%';
    }
    const php = document.getElementById('php');
    if (php) php.textContent = `HP ${S.hp}/${maxHp()}`;
    const pbar = document.getElementById('phpbar');
    if (pbar) pbar.innerHTML = hpBar(S.hp, maxHp());
    const sp = document.getElementById('spbar');
    if (sp) {
      sp.style.width = clamp(B.sp, 0, 100) + '%';
      sp.classList.toggle('full', B.sp >= 100);
    }
    const spec = document.getElementById('special');
    if (spec) {
      spec.disabled = !(B.sp >= 100 && canAct());
      spec.classList.toggle('ready', B.sp >= 100);
    }
    Object.keys(ITEMS).forEach((k) => {
      const b = document.getElementById('it-' + k);
      if (!b) return;
      b.querySelector('b').textContent = S.items[k] || 0;
      b.disabled = !(S.items[k] > 0 && canAct());
    });
    const c = document.getElementById('combo');
    if (c) c.innerHTML = B.combo >= 2 ? `<b>${B.combo}</b> COMBO<br><small>×${comboMul().toFixed(2)}</small>` : '';
  }

  const canAct = () => B && !B.over && !B.answered && !B.paused;
  const comboMul = () => {
    const step = has('bell') ? 0.2 : 0.15;
    const cap = has('bell') ? 3 : 2;
    return Math.min(cap, 1 + step * Math.max(0, B.combo - 1));
  };

  function battleLoop(now) {
    if (!B || B.over) return;
    const dt = Math.min(0.1, (now - B.last) / 1000);
    B.last = now;
    if (!B.paused && !B.answered) {
      B.qElapsed += dt;
      // タイムアタック OFF のときは 時間では 攻撃されない（まちがえたときだけ）
      const ta = taLevel();
      if (!B.frozenQ && ta) {
        B.gauge += dt / (B.e.gaugeTime * ta.mul);
        if (B.gauge >= 1) {
          B.gauge = 0;
          battleMsgFlash('⏰ 考えすぎた！');
          enemyAttack(1);
        }
      }
    }
    const g = document.getElementById('gauge');
    if (g) {
      g.style.width = (taLevel() ? clamp(B.gauge * 100, 0, 100) : 0) + '%'; // OFF の ときは 空の まま
      g.classList.toggle('danger', B.gauge > 0.75);
      g.classList.toggle('frozen', B.frozenQ);
    }
    const c = document.getElementById('crit');
    if (c) {
      const left = B.critWin - B.qElapsed;
      c.classList.toggle('on', !B.answered && !B.paused && left > 0);
      c.style.setProperty('--p', clamp(left / B.critWin, 0, 1));
    }
    B.raf = requestAnimationFrame(battleLoop);
  }

  function battleMsgFlash(text) {
    const z = document.querySelector('.enemy-zone');
    if (z) popup(z, text, 'info');
  }

  function nextQuestion() {
    if (!B || B.over) return;
    const { q, review } = pickQuestion(B.stageIdx, B.asked);
    B.asked.add(q.id);
    B.q = q;
    B.review = review;
    B.choices = shuffledChoices(q);
    B.answered = false;
    B.paused = false;
    B.frozenQ = false;
    B.qElapsed = 0;
    B.critWin = 3 + q.q.length * 0.06 + (has('hachimaki') ? 3 : 0) + (has('buyuka') ? 3 : 0);
    document.getElementById('qtext').textContent = q.q;
    document.getElementById('qtag').innerHTML = review ? `<span class="tag rv">📕復習：${esc(topicOf(q))}</span>` : q.gen ? '<span class="tag">基礎</span>' : isWeak(q.id) ? '<span class="tag weak">苦手</span>' : '';
    B.choices.forEach((ch, k) => {
      const b = document.getElementById('ch' + k);
      b.textContent = ch.text;
      b.className = 'choice in';
      b.style.animationDelay = k * 60 + 'ms';
      b.disabled = false;
    });
    if (B.first && has('crystal')) removeTwoWrong(true);
    B.first = false;
    updateBattleUI();
  }

  function removeTwoWrong(silent) {
    const wrong = B.choices.map((c, k) => (c.ok ? -1 : k)).filter((k) => k >= 0 && !document.getElementById('ch' + k).disabled);
    shuffle(wrong).slice(0, 2).forEach((k) => {
      const b = document.getElementById('ch' + k);
      b.disabled = true;
      b.classList.add('gone');
    });
    if (!silent) Sound.sfx('heal');
  }

  function damageEnemy(dmg, cls) {
    B.e.hp = Math.max(0, B.e.hp - dmg);
    const en = document.getElementById('enemy');
    if (en) {
      en.classList.remove('hit');
      void en.offsetWidth;
      en.classList.add('hit');
    }
    popup(en, dmg, cls === 'crit' ? 'pcrit' : cls);
    updateBattleUI();
  }

  function answer(k) {
    if (!canAct()) return;
    B.answered = true;
    const ch = B.choices[k];
    const ok = ch.ok;
    const btns = B.choices.map((_, j) => document.getElementById('ch' + j));
    btns.forEach((b, j) => {
      b.disabled = true;
      if (B.choices[j].ok) b.classList.add('right');
    });
    const overcame = recordAnswer(B.q, ok);
    let head;
    if (ok) {
      const crit = B.qElapsed <= B.critWin;
      B.combo++;
      S.stats.bestCombo = Math.max(S.stats.bestCombo, B.combo);
      const dmg = Math.round(atk() * rand(0.9, 1.1) * (crit ? 1.8 : 1) * comboMul());
      if (crit) {
        S.stats.crits++;
        Sound.sfx('crit');
        shake();
      } else Sound.sfx('hit');
      if (B.combo >= 2) setTimeout(() => Sound.sfx('combo'), 120);
      damageEnemy(dmg, crit ? 'crit' : 'dmg');
      B.sp = Math.min(100, B.sp + 22 + (crit ? 12 : 0));
      if (has('leech')) {
        const h = heal(3 + Math.floor(S.lv / 3));
        if (h) popup(document.getElementById('phpbar'), '+' + h, 'heal');
      }
      head = `<div class="ph ok">⭕ 正解！${crit ? ' <span class="critword">会心の一撃！</span>' : ''}${overcame ? ' <span class="tag ok">苦手を克服！</span>' : ''}</div>`;
    } else {
      btns[k].classList.add('miss');
      B.combo = 0;
      Sound.sfx('wrong');
      if (has('scroll')) B.sp = Math.min(100, B.sp + 20);
      head = `<div class="ph ng">❌ ざんねん…隙を突かれた！</div><div class="ans-line">正解：<b>${esc(B.q.c[B.q.a])}</b></div>`;
      setTimeout(() => enemyAttack(1.5), 250);
    }
    save();
    updateBattleUI();
    showPanel(head + `<div class="exp">${esc(B.q.e)}</div>`, ok);
  }

  // ---------- 教材の ページ（会員ページの 画像。tools/build_manual.py が OCR して 作る）----------
  // クイズの 問題・答え・解説から 言葉を 拾い、その 言葉が 多く 出てくる ページを 3つまで 出す。
  // 珍しい 言葉ほど 重く（どの ページにも ある 言葉は 軽く）、答えの 言葉は 2倍
  const MANUAL_STOP = new Set(['場合', '以下', '以上', '説明', '正解', '記述', '組合', '名称', '作用', '部位', '最も', '適切', '正しい', '誤り', '次の', '一般', '主に', '可能', '必要', '状態', '方向', '関係']);
  const manualDf = new Map();
  const manualCache = new Map();
  function manualTerms(text) {
    const out = new Set();
    (text || '').replace(/[一-龥々ヶ]{2,}|[ァ-ヴー]{3,}|[A-Za-z]{2,}/g, (w) => {
      if (!MANUAL_STOP.has(w)) out.add(w);
      return w;
    });
    return out;
  }
  function manualPages(q) {
    const M = window.MANUAL;
    if (!M || !M.length || !q) return [];
    const key = q.id || q.q;
    if (manualCache.has(key)) return manualCache.get(key);
    const ansTerms = manualTerms(q.c && q.c[q.a]);
    const terms = new Set([...manualTerms(q.q), ...ansTerms, ...manualTerms(q.e)]);
    const N = M.length;
    const idf = (t) => {
      if (!manualDf.has(t)) manualDf.set(t, M.reduce((n, pg) => n + (pg.t.includes(t) ? 1 : 0), 0));
      const df = manualDf.get(t);
      return df ? Math.log((N + 1) / (df + 0.5)) : 0;
    };
    const scored = M.map((pg) => {
      let sc = 0;
      const hit = [];
      terms.forEach((t) => {
        if (!pg.t.includes(t)) return;
        sc += idf(t) * Math.min(t.length, 6) * (ansTerms.has(t) ? 2 : 1);
        hit.push(t);
      });
      return { p: pg.p, b: pg.b || 'まとめ', sc, hit };
    }).filter((x) => x.sc >= 6).sort((a, b) => b.sc - a.sc).slice(0, 3);
    manualCache.set(key, scored);
    return scored;
  }
  // 1ページを 大きく 見る。大きい 絵は 指で スクロール、🔍 で 2倍
  function manualFull(pg, onList, onClose) {
    modal(
      `<div class="manual-full"><img src="img/manual/${pg}.jpg" alt=""></div>
       <div class="row"><button class="btn" data-act="zoom">🔍 拡大</button><button class="btn" data-act="list">◀ 一覧</button><button class="btn primary" data-act="close">とじる</button></div>`,
      {
        zoom: (a, el) => { const f = document.querySelector('.manual-full'); f.classList.toggle('zoom'); el.textContent = f.classList.contains('zoom') ? '🔍 もとに' : '🔍 拡大'; },
        list: onList,
        close: onClose,
      }
    );
  }
  const manualName = (pg) => { const r = (window.MANUAL || []).find((x) => x.p === pg); return `${r ? r.b || 'まとめ' : ''} ${Number(pg.replace(/\D/g, ''))}ページ`; };
  // 一覧（小さな 絵）→ 押すと 大きく
  function manualView(q, back) {
    const list = manualPages(q);
    const done = () => { closeModal(); if (back) back(); };
    modal(
      `<h3>📖 関係のありそうなページ</h3>
       <p class="small-note">問題の言葉が出てくるページを探しました（文字の読み取りなので、外れもあります）</p>
       <div class="manual-list">${list.map((x) => `<button class="manual-thumb" data-act="open" data-arg="${x.p}"><img src="img/manual/${x.p}.jpg" alt="" loading="lazy"><small>${esc(x.b)} ${Number(x.p.replace(/\D/g, ''))}ページ・${x.hit.slice(0, 4).map(esc).join('、')}</small></button>`).join('')}</div>
       <button class="btn wide ghost" data-act="search">🔎 ほかの言葉で探す</button>
       <button class="btn wide" data-act="close">とじる</button>`,
      {
        open: (pg) => manualFull(pg, () => manualView(q, back), done),
        search: () => manualSearch(() => manualView(q, back)),
        close: done,
      }
    );
  }

  // その場で 手技を 検索（手技まとめ・手技早見表の 文字から）。空白で 区切ると、すべて 含む ページだけ
  let manualQuery = '';
  function manualFind(query) {
    const M = window.MANUAL || [];
    const terms = query.replace(/[　\s]+/g, ' ').trim().split(' ').filter(Boolean);
    if (!terms.length || terms.join('').length < 2) return null;
    const out = [];
    M.forEach((pg) => {
      if (!terms.every((t) => pg.t.includes(t))) return;
      const sc = terms.reduce((n, t) => n + pg.t.split(t).length - 1, 0);
      const i = pg.t.indexOf(terms[0]);
      const snip = (i > 12 ? '…' : '') + pg.t.slice(Math.max(0, i - 12), i + 30) + '…';
      out.push({ p: pg.p, sc, snip });
    });
    return out.sort((a, b) => b.sc - a.sc).slice(0, 12);
  }
  // onBack：閉じたあとに 戻る 画面（無ければ 閉じるだけ）
  function manualSearch(onBack) {
    const close = () => { closeModal(); if (onBack) onBack(); };
    const rows = (res) => (res === null ? '<p class="small-note">2文字以上入れてください</p>'
      : !res.length ? '<p class="small-note">見つかりませんでした。言葉を変えてみてください</p>'
      : `<div class="manual-list">${res.map((x) => `<button class="manual-thumb" data-act="open" data-arg="${x.p}"><img src="img/manual/${x.p}.jpg" alt="" loading="lazy"><small><b>${esc(manualName(x.p))}</b><br>${esc(x.snip)}</small></button>`).join('')}</div>`);
    const show = () => {
      modal(
        `<h3>🔎 手技を探す</h3>
         <p class="small-note">手技まとめ・手技早見表の文字から探します。空白で区切ると、すべて含むページだけ出します（読み取りの間違いもあります）</p>
         <input id="ms-in" class="name-in" type="search" placeholder="例：鵞足　腰仙関節　ショパール" value="${esc(manualQuery)}">
         <div id="ms-out">${rows(manualFind(manualQuery))}</div>
         <button class="btn wide" data-act="close">とじる</button>`,
        {
          open: (pg) => manualFull(pg, show, close),
          close,
        }
      );
      const inp = document.getElementById('ms-in');
      inp.addEventListener('input', () => {
        manualQuery = inp.value;
        document.getElementById('ms-out').innerHTML = rows(manualFind(manualQuery));
      });
    };
    show();
  }

  let panelTimer = null;
  function showPanel(html, ok) {
    const p = document.getElementById('panel');
    if (!p) return;
    clearTimeout(panelTimer);
    const auto = ok && S.opt.autoNext && B.e.hp > 0;
    p.className = 'panel ' + (ok ? 'ok' : 'ng');
    p.innerHTML = `${html}
      <div class="panel-btns">
        ${auto ? '<button class="btn small ghost" data-act="pin">⏸ じっくり読む</button>' : ''}
        ${B && manualPages(B.q).length ? '<button class="btn small ghost" data-act="manual">📖 手技を見る</button>' : ''}
        <button class="btn primary" data-act="next">つぎへ ▶</button>
      </div>
      ${auto ? '<div class="autobar"><div></div></div>' : ''}`;
    if (auto) panelTimer = setTimeout(panelNext, 2600);
  }
  function pinPanel() {
    clearTimeout(panelTimer);
    const ab = document.querySelector('.autobar');
    if (ab) ab.remove();
    const pb = document.querySelector('[data-act=pin]');
    if (pb) pb.remove();
  }
  function panelNext() {
    clearTimeout(panelTimer);
    if (!B) return;
    const p = document.getElementById('panel');
    if (p) p.className = 'panel hidden';
    if (B.over) return;
    if (S.hp <= 0) return defeat();
    if (B.e.hp <= 0) return victory();
    nextQuestion();
  }

  function enemyAttack(mult) {
    if (!B || B.over) return;
    let dmg = Math.round(B.e.dmg * mult * rand(0.85, 1.15) * (has('shell') ? 0.75 : 1));
    dmg = Math.max(1, dmg);
    const en = document.getElementById('enemy');
    if (en) {
      en.classList.remove('attack');
      void en.offsetWidth;
      en.classList.add('attack');
    }
    S.hp -= dmg;
    if (mult < 1.5) B.combo = 0;
    Sound.sfx('hurt');
    shake();
    const flash = document.createElement('div');
    flash.className = 'hurt-flash';
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 350);
    popup(document.getElementById('phpbar'), '-' + dmg, 'hurt');
    if (S.hp <= 0 && has('phoenix') && !S.run.phoenixUsed) {
      S.hp = 1;
      S.run.phoenixUsed = true;
      toast('🪶 不死鳥の羽が燃え上がった！<br>HP1で踏みとどまった！', 'gold');
    }
    S.hp = Math.max(0, S.hp);
    save();
    updateBattleUI();
    if (S.hp <= 0 && !B.answered) {
      // 時間切れで倒れた（解説パネルが出ていない）ときはすぐ敗北へ
      B.answered = true;
      setTimeout(defeat, 600);
    }
  }

  function useItem(k) {
    if (!canAct() || !(S.items[k] > 0)) return;
    if (k === 'herb') {
      if (S.hp >= maxHp()) return toast('HPは満タンです');
      const h = heal(maxHp() * 0.4);
      Sound.sfx('heal');
      popup(document.getElementById('phpbar'), '+' + h, 'heal');
    } else if (k === 'eye') {
      const left = B.choices.filter((c, j) => !c.ok && !document.getElementById('ch' + j).disabled).length;
      if (left < 2) return toast('もう十分しぼれています');
      removeTwoWrong(false);
    } else if (k === 'sand') {
      if (B.frozenQ) return;
      B.frozenQ = true;
      Sound.sfx('heal');
      battleMsgFlash('⌛ 時が止まった');
    } else if (k === 'bomb') {
      Sound.sfx('crit');
      shake();
      damageEnemy(Math.round(30 + B.stageIdx * 7), 'crit');
    }
    S.items[k]--;
    save();
    updateBattleUI();
    if (B.e.hp <= 0) {
      B.answered = true;
      setTimeout(victory, 600);
    }
  }

  function useSpecial() {
    if (!canAct() || B.sp < 100) return;
    B.sp = 0;
    B.paused = true;
    S.stats.specials++;
    Sound.sfx('special');
    const fx = document.createElement('div');
    fx.className = 'special-fx';
    fx.innerHTML = '<span>六層掌</span>';
    document.body.appendChild(fx);
    setTimeout(() => {
      fx.remove();
      shake();
      damageEnemy(Math.round(atk() * 4 * rand(0.95, 1.1)), 'crit');
      const h = heal(maxHp() * 0.15);
      if (h) popup(document.getElementById('phpbar'), '+' + h, 'heal');
      save();
      if (B.e.hp <= 0) {
        B.answered = true;
        setTimeout(victory, 600);
      } else B.paused = false;
      updateBattleUI();
    }, 900);
    updateBattleUI();
  }

  function endBattle() {
    B.over = true;
    cancelAnimationFrame(B.raf);
    clearTimeout(panelTimer);
  }

  function fieldBattle(stageIdx, onWin) {
    passTime(15);
    startBattle('battle', randi(0, 99), randi(0, 99), { field: true, stageIdx, onWin });
  }

  function victory() {
    if (!B || B.over) return;
    endBattle();
    const b = B;
    if (b.field) S.stats.fieldKills++;
    const en = document.getElementById('enemy');
    if (en) en.classList.add('die');
    Sound.sfx('win');
    S.stats.kills++;
    if (b.kind === 'elite') S.stats.elites++;
    S.dayFought = true;
    const xp = b.e.xp;
    const gold = gainGold(Math.max(1, Math.round(b.e.gold * 0.35)));
    const lines = [`${esc(b.e.name)}をたおした！`, `けいけんち +${xp}`, `💰 ${gold}ゴールド`];
    if (has('herbbag')) {
      const h = heal(maxHp() * 0.1);
      if (h) lines.push(`👝 薬草袋でHP +${h}`);
    }
    if (b.kind === 'battle' && Math.random() < 0.3) {
      const k = pick(Object.keys(ITEMS));
      if ((S.items[k] || 0) < ITEM_MAX) {
        S.items[k] = (S.items[k] || 0) + 1;
        lines.push(`${ITEMS[k].icon} ${ITEMS[k].name}を手に入れた`);
      }
    }
    const ups = gainXp(xp);
    save();
    setTimeout(() => {
      modal(
        `<div class="victory"><h3>VICTORY!</h3>${lines.map((l) => `<p>${l}</p>`).join('')}</div>
         <button class="btn primary wide" data-act="ok">つぎへ</button>`,
        {
          ok: () => {
            closeModal();
            showLevelUps(ups, () => {
              B = null;
              if (b.onWin) b.onWin();
              else if (b.kind === 'boss') stageClear(b.stageIdx);
              else screenMap();
            });
          },
        }
      );
    }, 700);
  }

  function showLevelUps(ups, done) {
    if (!ups.length) return done();
    const u = ups[0];
    Sound.sfx('levelup');
    const word = WORDS.length ? WORDS[(u.lv - 2) % WORDS.length] : '';
    modal(
      `<div class="levelup">
        <h3>LEVEL UP!</h3>
        <p class="lvline">Lv ${u.lv - 1} → <b>Lv ${u.lv}</b></p>
        <p>最大HP +${u.hp} ／ 整体力 +${u.atk}<br>HPが全回復した！</p>
        <p class="small-note">称号：${esc(title(u.lv))}</p>
        ${word ? `<div class="shisho-word"><div class="sw-head">🧓 師匠の言葉</div><p>${esc(word)}</p></div>` : ''}
      </div>
      <button class="btn primary wide" data-act="ok">つぎへ</button>`,
      { ok: () => { closeModal(); showLevelUps(ups.slice(1), done); } }
    );
  }

  function defeat() {
    if (!B) return;
    endBattle();
    B = null;
    Sound.bgm(null);
    Sound.sfx('lose');
    const lost = Math.floor(S.gold / 2);
    S.gold -= lost;
    S.run = null;
    S.world = null;
    S.car.on = false;
    S.town = 'village';
    save();
    setStageTheme(null);
    // 家が あれば 母さんの家へ、追い出されていたら 師匠の 道場へ 運ばれる
    const atHome = !S.evicted;
    view(
      `<div class="center-screen gameover">
        <h2>ちからつきた…</h2>
        <img class="chara face-big" src="${Chara.portrait(atHome ? STORY.LOOKS.mom : STORY.LOOKS.shisho, 120).toDataURL()}" alt="">
        <div class="win talk"><p>${atHome
          ? '母さん「…気がついた？ 村の人たちがここまで運んでくれたのよ。<br>無理しないで。帰ってきてくれたら、それでいいの。」'
          : '師匠「…目が覚めたか。道場の床で悪いが、ひと晩寝かせておいた。<br>倒れたのは知識が足りなかったからではない。まだ身についていなかっただけじゃ。」'}</p></div>
        <p class="small-note">ゴールドが半分（-${lost}）になり、ひと晩たった。<br>レベル・お守り・復習の書はそのまま。</p>
        <button class="btn primary wide" data-act="town">起きる</button>
      </div>`,
      { town: () => Town.wake(atHome ? 'mom' : 'dojo', 0.5) }
    );
  }

  // ================= お守り =================
  function relicReward(head, n, done) {
    const pool = shuffle(relicPool().filter((r) => !has(r))).slice(0, n);
    if (!pool.length) {
      const g = gainGold(60);
      save();
      toast(`お守りはもう全部持っている！<br>代わりに 💰${g}`);
      return done();
    }
    Sound.sfx('coin');
    modal(
      `<h3>${esc(head)}</h3><p class="small-note">お守りを1つえらぼう</p>
       ${pool.map((r) => `<button class="relic-card" data-act="take" data-arg="${r}"><span class="ri">${RELICS[r].icon}</span><span><b>${RELICS[r].name}</b><small>${RELICS[r].desc}</small></span></button>`).join('')}`,
      {
        take: (r) => {
          S.relics.push(r);
          if (r === 'heart') S.hp += 15;
          save();
          Sound.sfx('levelup');
          closeModal();
          toast(`${RELICS[r].icon} ${RELICS[r].name}を手に入れた！`, 'gold');
          done();
        },
      }
    );
  }

  // ================= ステージクリア =================
  function stageClear(stageIdx) {
    // 層の 最後の ステージ（最終ステージは 神殿の 場面が あるので 除く）
    const layerEnd = stageIdx + 1 < STAGES.length && layerOf(stageIdx) !== layerOf(stageIdx + 1);
    const first = !S.cleared.includes(stageIdx);
    if (first) S.cleared.push(stageIdx);
    S.unlocked = Math.max(S.unlocked, Math.min(STAGES.length - 1, stageIdx + 1));
    S.run = null;
    save();
    const finish = () => {
      if (S.cleared.length === STAGES.length && !S.endingSeen) S.flags.endingPending = true;
      save();
      backToTown();
    };
    Sound.bgm('title');
    view(
      `<div class="center-screen clear">
        <h2>STAGE CLEAR</h2>
        <p class="big">${esc(STAGES[stageIdx].place)}</p>
        <p>分野「${esc(STAGES[stageIdx].topic)}」の病魔をはらった！</p>
        ${STORY.PATIENTS[stageIdx] && first ? `<p>${esc(STORY.NAMES[STORY.PATIENTS[stageIdx].who])}のこわばりが消えたようだ。<br>町で会いに行こう！</p>` : ''}
        ${first && layerEnd ? `<div class="win talk"><p>要石に光が戻った。${esc(LAYERS[layerOf(stageIdx)].name)}の瘴気が晴れていく…</p><p>${esc(STORY.LAYER_CLEAR[layerOf(stageIdx)] || '')}</p></div>` : ''}
        ${first && stageIdx + 1 < STAGES.length ? `<p class="gold-text">🔓 ${esc(STAGES[stageIdx + 1].place)}へ行けるようになった</p>` : ''}
        <button class="btn primary wide" data-act="ok">つぎへ</button>
      </div>`,
      { ok: () => relicReward('ボスのたからもの', 3, finish) }
    );
  }

  function ending() {
    S.endingSeen = true;
    save();
    const st = S.stats;
    view(
      `<div class="center-screen ending">
        <div class="stars"></div>
        <h2>六つの層、すべて制覇！</h2>
        ${heroImg('hero-big bob')}
        <div class="win talk"><p>師匠「見事じゃ、${esc(S.name)}。<br>だが道に終わりはない。<br>手のひらで学び続けよ。」</p></div>
        <table class="tbl">
          <tr><td>レベル</td><td>${S.lv}</td></tr>
          <tr><td>答えた数</td><td>${st.answered}</td></tr>
          <tr><td>正答率</td><td>${st.answered ? Math.round((st.correct / st.answered) * 100) : 0}%</td></tr>
          <tr><td>最大コンボ</td><td>${st.bestCombo}</td></tr>
        </table>
        <p class="small-note">どの地にも何度でも挑めます。苦手を0にしよう！</p>
        <button class="btn primary wide" data-act="ok">村へ</button>
      </div>`,
      { ok: () => Town.enter({ at: 'mom' }) }
    );
  }

  // ================= 宝箱・店・庵・ふしぎ =================
  // relic: お守りが 必ず 入っている 宝箱（強敵が 守っていたもの）
  function dungeonChest(relic, done) {
    const s = S.run.stage;
    const lines = [];
    const g = gainGold(randi(18, 32) + s * 3);
    lines.push(`💰 ${g}ゴールド`);
    const k = pick(Object.keys(ITEMS));
    if ((S.items[k] || 0) < ITEM_MAX) {
      S.items[k] = (S.items[k] || 0) + 1;
      lines.push(`${ITEMS[k].icon} ${ITEMS[k].name}`);
    }
    Sound.sfx('coin');
    relic = relic || Math.random() < 0.15;
    save();
    view(
      `${statusBar()}<div class="center-screen">
        <div class="chest open">🎁</div>
        <div class="win"><p>宝箱をあけた！</p>${lines.map((l) => `<p>${l}</p>`).join('')}${relic ? '<p class="gold-text">…奥にまだ何か光っている！</p>' : ''}</div>
        <button class="btn primary wide" data-act="ok">${relic ? 'しらべる' : 'すすむ'}</button>
      </div>`,
      { ok: () => (relic ? relicReward('宝箱の奥のお守り', 2, done) : done()) }
    );
  }

  // who: { title, line }（休憩所の 人の 名前と ひとこと）
  function nodeShop(done, who = {}) {
    const s = S.run.stage;
    const shopRelic = S.run.shopRelic === undefined ? pick(relicPool().filter((r) => !has(r))) || null : S.run.shopRelic;
    S.run.shopRelic = shopRelic;
    const relicPrice = 90 + s * 6;
    const render = () => {
      view(
        `${statusBar()}<div class="page">
          <h2>${who.title || '🛒 行商人の屋台'}</h2>
          <div class="win talk"><p>${who.line || '行商人「おや、こんな奥で人に会うとはね。見ていくかい？」'}</p></div>
          ${Object.keys(ITEMS)
            .map((k) => {
              const it = ITEMS[k];
              const n = S.items[k] || 0;
              return `<div class="shop-line"><span class="si">${it.icon}</span><span class="sd"><b>${it.name}</b> <small>所持${n}</small><br><small>${it.desc}</small></span>
                <button class="btn small" data-act="buy" data-arg="${k}" ${S.gold < it.price || n >= ITEM_MAX ? 'disabled' : ''}>💰${it.price}</button></div>`;
            })
            .join('')}
          <div class="shop-line"><span class="si">🍵</span><span class="sd"><b>薬湯</b><br><small>HPを全回復する</small></span>
            <button class="btn small" data-act="rest" ${S.gold < 25 || S.hp >= maxHp() ? 'disabled' : ''}>💰25</button></div>
          ${S.run.shopRelic ? `<div class="shop-line relic"><span class="si">${RELICS[S.run.shopRelic].icon}</span><span class="sd"><b>${RELICS[S.run.shopRelic].name}</b><br><small>${RELICS[S.run.shopRelic].desc}</small></span>
            <button class="btn small" data-act="relic" ${S.gold < relicPrice ? 'disabled' : ''}>💰${relicPrice}</button></div>` : ''}
        </div>
        <nav class="menu"><button class="btn primary wide" data-act="leave">店を出る</button></nav>`,
        {
          buy: (k) => {
            if (S.gold < ITEMS[k].price) return;
            S.gold -= ITEMS[k].price;
            S.items[k] = (S.items[k] || 0) + 1;
            Sound.sfx('coin');
            save();
            render();
          },
          rest: () => {
            S.gold -= 25;
            heal(maxHp());
            Sound.sfx('heal');
            save();
            render();
          },
          relic: () => {
            S.gold -= relicPrice;
            const r = S.run.shopRelic;
            S.relics.push(r);
            if (r === 'heart') S.hp += 15;
            S.run.shopRelic = null;
            Sound.sfx('levelup');
            toast(`${RELICS[r].icon} ${RELICS[r].name}を手に入れた！`, 'gold');
            save();
            render();
          },
          leave: done,
        }
      );
    };
    Sound.bgm('rest');
    render();
  }

  // 戦闘ではない、時間制限なしのクイズ（石碑・修行・稽古）
  function calmQuiz(opts) {
    const { head, intro, count, source, onAnswer, onDone } = opts;
    let n = 0;
    let correct = 0;
    const used = new Set();
    const ask = () => {
      const q = source(used);
      used.add(q.id);
      const ch = shuffledChoices(q);
      view(
        `${statusBar()}<div class="page">
          <h2>${head}</h2>
          ${n === 0 && intro ? `<div class="win talk"><p>${intro}</p></div>` : ''}
          ${count > 1 ? `<p class="small-note">${n + 1} / ${count}問目</p>` : ''}
          <div class="qbox calm"><div class="qmeta"><span class="tag">${esc(topicOf(q))}</span>${isWeak(q.id) ? '<span class="tag weak">苦手</span>' : ''}</div><div class="qtext">${esc(q.q)}</div></div>
          <div class="choices">${ch.map((c, k) => `<button class="choice in" style="animation-delay:${k * 60}ms" data-act="ans" data-arg="${k}">${esc(c.text)}</button>`).join('')}</div>
          <div id="calm-res"></div>
        </div>`,
        {
          ans: (a) => {
            const k = Number(a);
            const ok = ch[k].ok;
            document.querySelectorAll('.choice').forEach((b, j) => {
              b.disabled = true;
              if (ch[j].ok) b.classList.add('right');
              else if (j === k) b.classList.add('miss');
            });
            const overcame = recordAnswer(q, ok);
            if (ok) correct++;
            Sound.sfx(ok ? 'coin' : 'wrong');
            const extra = onAnswer ? onAnswer(ok) : '';
            save();
            n++;
            document.getElementById('calm-res').innerHTML = `<div class="panel inline ${ok ? 'ok' : 'ng'}">
              <div class="ph ${ok ? 'ok' : 'ng'}">${ok ? '⭕ 正解！' : '❌ ざんねん'}${overcame ? ' <span class="tag ok">苦手を克服！</span>' : ''}</div>
              ${ok ? '' : `<div class="ans-line">正解：<b>${esc(q.c[q.a])}</b></div>`}
              <div class="exp">${esc(q.e)}</div>${extra ? `<p>${extra}</p>` : ''}
              <button class="btn primary wide" data-act="next">つぎへ ▶</button></div>`;
            handlers.next = () => (n < count ? ask() : onDone(correct));
            document.getElementById('calm-res').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          },
        }
      );
    };
    ask();
  }

  // 苦手 → このステージ → 全体 の順で問題をとる
  function calmSource(stageIdx) {
    return (used) => {
      const weak = ALLQ.filter((q) => isWeak(q.id) && !used.has(q.id));
      if (weak.length && Math.random() < 0.6) return pick(weak);
      const st = AREAS[stageIdx].quizzes.filter((q) => !used.has(q.id));
      return pick(st.length ? st : ALLQ);
    };
  }

  // 3問の 稽古。道場では 師匠が、洞窟の 休憩所では そこに いる人が 問う（opts.head / opts.intro）
  function training(done, where = 'dojo', opts = {}) {
    const shrine = where === 'shrine';
    const rest = where === 'rest';
    const s = S.run ? S.run.stage : S.unlocked;
    let gained = 0;
    calmQuiz({
      head: opts.head || (shrine ? '🗿 石板の問い' : '🥋 師匠の稽古'),
      intro: opts.intro || (shrine ? '石板に文字が浮かび上がった。…問いかけてくるようだ。' : '師匠「苦手なところから突くぞ。覚悟せい。」'),
      count: 3,
      source: calmSource(s),
      onAnswer: (ok) => {
        if (!ok) return '';
        const x = 10 + s * 4;
        gained += x;
        return `けいけんち +${x}`;
      },
      onDone: (correct) => {
        const ups = gainXp(gained);
        let msg = `3問中${correct}問正解。`;
        if (correct === 3) {
          S.atkBonus++;
          msg += '<br><b class="gold-text">整体力が1上がった！</b>';
          Sound.sfx('levelup');
        }
        save();
        modal(
          `<div class="win talk"><p>${rest ? (correct === 3 ? '「お見事！ たいしたもんだ。」' : '「まだまだこれからだね。」') : shrine ? (correct === 3 ? '石板が静かに光った。' : '石板の光が消えた。') : `師匠「${correct === 3 ? '見事じゃ。' : correct ? 'まだまだじゃな。' : '…復習の書を読み直せ。'}」`}</p><p>${msg}</p></div>
           <button class="btn primary wide" data-act="ok">つぎへ</button>`,
          { ok: () => { closeModal(); showLevelUps(ups, done); } }
        );
      },
    });
  }

  function nodeEvent(done) {
    const s = S.run.stage;
    const kinds = ['stone', 'spring', 'merchant', 'monk'];
    const kind = pick(kinds);
    Sound.bgm('rest');
    if (kind === 'spring') {
      view(
        `${statusBar()}<div class="center-screen">
          <div class="chest">⛲</div>
          <div class="win talk"><p>すんだ泉がわいている。<br>手をひたすと、体がかるくなった。</p></div>
          <button class="btn primary wide" data-act="ok">のむ（HP +50%）</button>
        </div>`,
        {
          ok: () => {
            const h = heal(maxHp() * 0.5);
            Sound.sfx('heal');
            save();
            toast(`HPが${h}回復した`);
            done();
          },
        }
      );
    } else if (kind === 'merchant') {
      const cost = Math.max(1, Math.round(maxHp() * 0.25));
      const canPay = S.hp > cost;
      view(
        `${statusBar()}<div class="center-screen">
          <div class="chest">🧙</div>
          <div class="win talk"><p>あやしい商人「ヒッヒ…おまえさんの体力と、わしのお守り。取り替えっこしないかね？」</p></div>
          <button class="btn primary wide" data-act="yes" ${canPay ? '' : 'disabled'}>HP ${cost}と交換する</button>
          <button class="btn wide" data-act="no">ことわる</button>
        </div>`,
        {
          yes: () => {
            S.hp -= cost;
            Sound.sfx('hurt');
            save();
            relicReward('あやしい商人のお守り', 2, done);
          },
          no: done,
        }
      );
    } else if (kind === 'stone') {
      calmQuiz({
        head: '🗿 なぞの石碑',
        intro: '古い石碑に問いがきざまれている。<br>正しく答えると、石碑が何かをくれるらしい…',
        count: 1,
        source: calmSource(s),
        onAnswer: (ok) => {
          if (!ok) return '石碑は静かなままだ…';
          const g = gainGold(25 + s * 4);
          const k = pick(Object.keys(ITEMS));
          let t = `💰 ${g}ゴールド`;
          if ((S.items[k] || 0) < ITEM_MAX) {
            S.items[k] = (S.items[k] || 0) + 1;
            t += ` と ${ITEMS[k].icon}${ITEMS[k].name}`;
          }
          return `石碑が光った！ ${t}を手に入れた`;
        },
        onDone: done,
      });
    } else {
      let gained = 0;
      calmQuiz({
        head: '🧘 修行僧の三本勝負',
        intro: '修行僧「わしと三本勝負じゃ。全部当てたら、秘蔵のお守りをやろう。」',
        count: 3,
        source: calmSource(s),
        onAnswer: (ok) => {
          if (!ok) return '';
          const x = 8 + s * 3;
          gained += x;
          return `けいけんち +${x}`;
        },
        onDone: (correct) => {
          const ups = gainXp(gained);
          save();
          showLevelUps(ups, () => {
            if (correct === 3) relicReward('修行僧の秘蔵のお守り', 3, done);
            else {
              toast(`修行僧「${correct}本か。また来い。」`);
              done();
            }
          });
        },
      });
    }
  }

  // ================= 起動 =================
  if (!AREAS.length) {
    $app.innerHTML = '<p style="padding:20px">クイズデータが読み込めませんでした（data/quizdata.js）。</p>';
    return;
  }
  // スマホで戻る操作などで閉じても、状態は毎回 save() 済み
  window.addEventListener('pagehide', () => { if (S) save(); });

  // town.js から使う
  window.G = {
    get S() { return S; },
    save, view, modal, closeModal, toast, statusBar, pick, shuffle, rand, randi,
    maxHp, atk, heal, gainGold, gainXp, showLevelUps, relicReward, calmQuiz, calmSource, training,
    recordAnswer, isWeak, seenCount: () => ALLQ.filter((q) => S.qs[q.id] && S.qs[q.id].n > 0).length,
    ITEMS, RELICS, relicPool, ITEM_MAX, STAGES, AREAS, ALLQ, WORDS,
    screenGate, screenMap, screenReview, screenBag, screenOptions, setStageTheme, ending,
    tipOnce, startRun, fieldBattle, dungeonBattle, stageClear, dungeonChest, nodeShop, nodeEvent, layerOf, equipped, hasFlaw, passTime, hourNow, isNight, clockText,
  };
  screenTitle();

  // テスト用に一部を外へ出す
  DBG.probe(() => (S ? `${S.where}/${S.town}/${S.day}日目${Math.floor((S.min || 0) / 60)}時` : 'タイトル'));
  window.__6sq = { get S() { return S; }, get B() { return B; }, pickQuestion, makeEnemy, STAGES, ALLQ };
})();
