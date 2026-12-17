// memo.js — あそびながら残すメモ（ここを直したい、など）。task_quest の memo.js を 六層クエスト用に 移したもの。
// セーブとは 別に この端末に 残る（記録を 消しても 消えない）。
// 保存すると 作者の Google フォームにも 送る（公開ページ https://nknknmp.github.io/6sq/ から 開いたときだけ。回答は スプレッドシートに たまる）。
// 書く：画面右の 📝（せってい で 出す／隠す）か、⚙️ せってい →「📝 メモ」。場面（町・時刻・会話の 文・画面の 見出し）は 自動で 付く。
(function () {
  'use strict';
  const KEY = '6sq_memo';
  const FAB_KEY = '6sq_memo_fab';
  const list = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  const keep = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } };
  const add = (where, text, who, dev) => keep(list().concat([{ at: Date.now(), where: where, text: text, who: who || '', dev: dev || '' }]));
  const remove = (at) => { const r = keep(list().filter((m) => m.at !== at)); syncFab(); return r; };
  const stamp = (t) => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); };
  // 名前・端末の 行は 送る 本文と 同じく 最後に 付ける（tail は 下で 定義）
  const asText = () => '六層クエストメモ\n\n' + list().map((m, i) => (i + 1) + '. ' + stamp(m.at) + '\n場面: ' + m.where + '\nメモ: ' + m.text + tail(m)).join('\n\n');

  // ---------- だれの メモか ----------
  // 名前は いま 使っている 記録（6sq_slot のスロット）の 主人公の 名前だけ。入力欄は 出さない（2026-12-16 ユーザー希望「めんどくさい」）。
  // 記録が 無い・最初から 入っている「みならい」の ときは 名前なし＝名前の 行を 付けない（端末の 行は 付く）。
  // 前の 版で 端末に 覚えた 名前（localStorage 6sq_memo_name）は もう 読まない
  const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 8);
  function gameName() {
    try {
      const n = Number(localStorage.getItem('6sq_slot')) || 1;
      const d = JSON.parse(localStorage.getItem(n === 1 ? '6sq_save_v1' : '6sq_save_v1_s' + n));
      const v = tidy(d && d.name);
      return v && v !== 'みならい' ? v : '';
    } catch (e) { return ''; }
  }

  // ---------- どの 端末か ----------
  // UA を 丸ごと 送ると 長いので「端末: iPhone / iOS 18.1 / Safari 18 / 画面 390x844 x3 / 表示 390x664」の 1行に まとめる。
  // 画面 = screen.width x screen.height（CSSピクセル。縦持ちに そろえて 短い辺 x 長い辺）、x の 後ろは devicePixelRatio、
  // 表示 = window.innerWidth x innerHeight（いまの 向きの ブラウザの 中の 広さ。CSSピクセル）。分からない 所は「不明」
  let hints = null; // userAgentData の 詳しい 値（Chrome・Edge だけ。あとから 届く）
  try {
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      navigator.userAgentData.getHighEntropyValues(['platformVersion', 'model']).then((h) => { hints = h; }, () => {});
    }
  } catch (e) {}
  // 詳しい 値は、その 値の platform が UA と 合う ときだけ 使う（食い違う ときは 使わない）
  const hv = (plat) => (hints && hints.platform === plat && hints.platformVersion ? hints : null);
  const ver = (v, n) => { const p = String(v || '').split(/[._]/).filter((x) => x !== ''); return p.slice(0, n || 1).join('.'); };
  function deviceInfo() {
    let ua = '', touch = 0;
    try { ua = navigator.userAgent || ''; touch = navigator.maxTouchPoints || 0; } catch (e) {}
    const uad = (() => { try { return navigator.userAgentData || null; } catch (e) { return null; } })();
    const m = (re) => { const r = ua.match(re); return r ? r[1] : ''; };
    let kind = '不明', os = 'OS不明', br = 'ブラウザ不明';
    // --- 端末の 種類と OS ---
    if (/iPhone|iPod/.test(ua) || /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) {
      // iPad の Safari は「Macintosh」と 名乗るので、タッチが できる Mac は iPad と みなす
      kind = /iPhone|iPod/.test(ua) ? 'iPhone' : 'iPad';
      let v = ver(m(/OS (\d+[_.]\d+(?:[_.]\d+)?) like Mac OS X/), 2);
      // iOS 26 からは UA の OS 番号が 18.x の まま 止まるので、Safari の 版（Version/26 など）が 新しければ そちらを 使う
      const sv = Number(m(/Version\/(\d+)/));
      if (sv >= 26 && (!v || Number(v.split('.')[0]) < sv)) v = String(sv);
      os = (kind === 'iPad' && Number(v.split('.')[0]) >= 13 ? 'iPadOS' : 'iOS') + (v ? ' ' + v : '');
      if (kind === 'iPad' && !v) os = 'iPadOS';
    } else if (/Android/.test(ua)) {
      kind = /Mobile/.test(ua) ? 'Android' : 'Androidタブレット';
      let v = m(/Android (\d+(?:\.\d+)?)/);
      // 新しい Chrome は「Android 10; K」に 固定（本当の 版は 隠す）。詳しい 値が 取れれば そちらを 使う
      if (/Android 10; K\)/.test(ua)) v = '版不明';
      if (hv('Android')) v = ver(hv('Android').platformVersion, 1);
      os = v === '版不明' ? 'Android(版不明)' : 'Android' + (v ? ' ' + v : '');
      const model = hv('Android') && hv('Android').model;
      if (model) kind += '(' + String(model).slice(0, 20) + ')';
    } else if (/Windows/.test(ua)) {
      kind = 'PC';
      // UA は 10 も 11 も「Windows NT 10.0」。詳しい 値の platformVersion が 13 以上なら 11
      const nt = m(/Windows NT (\d+\.\d+)/);
      if (hv('Windows')) os = Number(ver(hv('Windows').platformVersion, 1)) >= 13 ? 'Windows 11' : 'Windows 10';
      else os = nt === '10.0' ? 'Windows 10/11' : nt === '6.3' ? 'Windows 8.1' : nt === '6.1' ? 'Windows 7' : 'Windows';
    } else if (/Macintosh|Mac OS X/.test(ua)) {
      kind = 'Mac';
      // UA の macOS 番号は 10.15.7 で 止まっている（Safari も Chrome も）。詳しい 値が あれば そちらを 使う
      const v = hv('macOS') ? ver(hv('macOS').platformVersion, 2) : '';
      os = 'macOS' + (v ? ' ' + v : '');
    } else if (/CrOS/.test(ua)) { kind = 'PC'; os = 'ChromeOS'; }
    else if (/Linux/.test(ua)) { kind = 'PC'; os = 'Linux'; }
    else if (uad && uad.platform) { os = String(uad.platform).slice(0, 20); kind = uad.mobile ? 'スマホ' : 'PC'; }
    // --- ブラウザ（先に アプリの 中の ブラウザ、次に Chrome 系の 派生、最後に Chrome・Safari） ---
    const B = [
      [/\bLine\/(\d+)/, 'LINE内ブラウザ'], [/Instagram (\d+)/, 'Instagram内ブラウザ'], [/FBAV\/(\d+)/, 'Facebook内ブラウザ'],
      [/EdgA?\/(\d+)/, 'Edge'], [/EdgiOS\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
      [/YaBrowser\/(\d+)/, 'Yandex'], [/Firefox\/(\d+)/, 'Firefox'], [/FxiOS\/(\d+)/, 'Firefox'],
      [/CriOS\/(\d+)/, 'Chrome'], [/Chrome\/(\d+)/, 'Chrome'],
    ];
    const hit = B.find((b) => b[0].test(ua));
    if (hit) br = hit[1] + ' ' + m(hit[0]);
    else if (/Safari\//.test(ua) && /Version\/(\d+)/.test(ua)) br = 'Safari ' + m(/Version\/(\d+)/);
    else if (/iPhone|iPad/.test(ua)) br = 'Safari系(アプリ内)';
    // --- 画面 ---
    let scr = '画面不明', win = '';
    try {
      const w = screen.width, h = screen.height;
      // スマホ・タブレットは 向きで 入れ替わる ことが あるので 短い辺 x 長い辺 に そろえる。PC・Mac は そのまま（横 x 縦）
      if (w && h) scr = '画面 ' + (kind === 'PC' || kind === 'Mac' ? w + 'x' + h : Math.min(w, h) + 'x' + Math.max(w, h));
      const dpr = window.devicePixelRatio;
      if (dpr && w && h) scr += ' x' + (Math.round(dpr * 100) / 100);
      if (window.innerWidth && window.innerHeight) win = ' / 表示 ' + window.innerWidth + 'x' + window.innerHeight;
    } catch (e) {}
    return '端末: ' + kind + ' / ' + os + ' / ' + br + ' / ' + scr + win;
  }
  // メモ本文の 最後に 付ける 行（名前が あれば 名前、つぎに 端末）。送る 本文・全部コピー で 同じ ものを 使う
  // 端末の 行は 書いた ときに 覚えた もの。前の 版で 書いて まだ 送っていない メモ（dev 無し）は flush で 送る ときに 補う
  const tail = (m) => (m.who ? '\n名前: ' + m.who : '') + (m.dev ? '\n' + m.dev : '');

  // ---------- 送る ----------
  // フォームを 作ったら ここに 入れる（FORM は …/formResponse で 終わる URL、ENTRY は「メモ」の 欄の 番号）
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSc7lqtcgJAOB3rq7rCs6SRHQEJ6KyrRn_5zjtfYhhNxY16asQ/formResponse'; // ゲームメモ-六層クエスト
  const ENTRY = 'entry.1790160764'; // 「メモ」の 欄の 番号
  // フォームに「名前」の質問を足したら、その欄の番号（entry.数字）をここに入れる。空のままなら名前はメモ欄の最後の行にだけ入る
  const ENTRY_NAME = '';
  const HOST = 'nknknmp.github.io'; // 手元の テストからは 送らない
  const busy = {};
  const canSend = () => !!(FORM && ENTRY) && location.hostname === HOST && location.pathname.indexOf('/6sq') === 0;
  // 名前・端末は いちばん 最後の 行に 足す（前からの 行の 並びは 変えない）
  const body = (m) => m.text + '\n\n場面: ' + m.where + '\n書いた日時: ' + stamp(m.at) + tail(m);
  // まだ 送っていない 物を 送る。返事の 中身は 読めない（no-cors）ので、通信できたら「送信ずみ」に する
  function flush(done) {
    if (!canSend()) return;
    list().filter((m) => !m.sent && !busy[m.at]).forEach((m) => {
      // 前の 版で 書いた メモは 端末を 覚えていないので、送る ときの 端末で 補い、端末内の メモにも 覚えさせる
      const dev = m.dev || deviceInfo();
      const data = new URLSearchParams();
      data.append(ENTRY, body(Object.assign({}, m, { dev: dev })));
      if (ENTRY_NAME) data.append(ENTRY_NAME, m.who || '');
      const mark = () => keep(list().map((x) => (x.at === m.at ? Object.assign({}, x, { sent: true, dev: x.dev || dev }) : x)));
      // ブラウザに 送信を あずける（すぐ ページを 閉じても 送られる）。あずけた 時点で「送信ずみ」に する。
      // fetch だけだと、送り終わる 前に 閉じたり 開き直したり すると「未送信」の まま 残り、次に 開いた ときに 二重に 届いた（2026-12-04）
      let queued = false;
      try { queued = navigator.onLine !== false && !!navigator.sendBeacon && navigator.sendBeacon(FORM, data); } catch (e) {}
      if (queued) { mark(); if (done) done(); return; }
      busy[m.at] = true;
      fetch(FORM, { method: 'POST', mode: 'no-cors', body: data }).then(() => {
        delete busy[m.at];
        mark();
        if (done) done();
      }, () => { delete busy[m.at]; }); // 圏外などは 次に 開いたときや 次の 保存で もう一度
    });
  }

  // ---------- いまの 場面 ----------
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  function where() {
    const parts = [];
    try { if (window.DBG && DBG.state) parts.push(clean(DBG.state())); } catch (e) {}
    const head = document.querySelector('#app .town-head b, #app h2, #app h3');
    if (head) parts.push('画面: ' + clean(head.textContent).slice(0, 30));
    const dlg = document.querySelector('#dialog.show');
    if (dlg) {
      const name = dlg.querySelector('.dlg-name');
      const text = dlg.querySelector('.dlg-text');
      if (text) parts.push('会話: ' + (name ? clean(name.textContent) + '「' : '「') + clean(text.textContent).slice(0, 80) + '」');
      else parts.push('選択肢: ' + Array.from(dlg.querySelectorAll('[data-k]')).map((b) => clean(b.textContent)).join(' / ').slice(0, 80));
    }
    const mod = document.querySelector('#modal.show .modal-box');
    if (mod) {
      const h = mod.querySelector('h3');
      parts.push('窓: ' + clean(h ? h.textContent : mod.textContent).slice(0, 40));
    }
    return parts.filter(Boolean).join('\n') || '（場面不明）';
  }

  // ---------- 書く 画面 ----------
  function open(done) {
    if (document.getElementById('memo')) return;
    const here = where();
    const back = document.createElement('div');
    back.id = 'memo';
    back.innerHTML = '<div class="sheet"><b>📝 メモ</b><p class="where"></p><p class="memo-who"></p><textarea rows="4" placeholder="直したいところ・気になったことを書く"></textarea><p class="memo-note"></p><div class="row"><button class="btn cancel">やめる</button><button class="btn primary save"></button></div></div>';
    back.querySelector('.where').textContent = here;
    // 名前と 端末は 自動で 付く。何が 付くかを 見せる だけ（入力欄は 出さない）。名前が 無ければ 名前の 行は 出さない
    const fromGame = gameName();
    const dev = deviceInfo();
    back.querySelector('.memo-who').textContent = (fromGame ? '名前: ' + fromGame + '\n' : '') + dev;
    back.querySelector('.save').textContent = canSend() ? '保存して送る' : '保存';
    back.querySelector('.memo-note').textContent = canSend() ? '' : (FORM ? '（この開き方では送らず、この端末にだけ残します）' : '（送り先のフォームがまだ無いので、この端末にだけ残します）');
    const area = back.querySelector('textarea');
    const finish = () => { back.remove(); document.body.classList.remove('memo-open'); if (done) done(); };
    back.querySelector('.cancel').addEventListener('click', finish);
    back.querySelector('.save').addEventListener('click', () => {
      const text = area.value.trim();
      if (!text) return finish();
      if (add(here, text, fromGame, dev)) { finish(); flush(); }
      else back.querySelector('.where').textContent = '保存できませんでした';
    });
    // 書いている 間に 下の 画面（十字キー・A・地図の タップ）が 動かない ように
    ['pointerdown', 'click', 'keydown'].forEach((t) => back.addEventListener(t, (e) => e.stopPropagation()));
    document.body.appendChild(back);
    document.body.classList.add('memo-open');
    area.focus();
  }

  // まとめて コピー。できないときは false（画面の 文字を 長押しで コピーする）
  function copy(area) {
    area.focus();
    area.select();
    area.setSelectionRange(0, area.value.length);
    let done = false;
    try { done = document.execCommand('copy'); } catch (e) {}
    return done;
  }

  // ---------- 直した メモ（js/fixed.js） ----------
  const fixOf = (m) => (window.FIXED || []).find((f) => f.at === stamp(m.at));
  const fixedCount = () => list().filter(fixOf).length;

  // ---------- 画面右の 📝 ボタン ----------
  const fabOn = () => { try { return localStorage.getItem(FAB_KEY) !== '0'; } catch (e) { return true; } };
  function syncFab() {
    let b = document.getElementById('memo-fab');
    if (!fabOn()) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.id = 'memo-fab';
      b.title = 'メモを書く';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); open(); });
      document.body.appendChild(b);
    }
    // 直した メモが あれば 数を 出す（見てもらう ため）
    const n = fixedCount();
    b.innerHTML = '📝' + (n ? '<span class="memo-badge">' + n + '</span>' : '');
    b.title = n ? '直したメモが' + n + '件あります（⚙ →「📝 メモ」）' : 'メモを書く';
  }
  function setFab(on) { try { localStorage.setItem(FAB_KEY, on ? '1' : '0'); } catch (e) {} syncFab(); }

  window.addEventListener('online', () => flush());
  if (document.body) syncFab(); else document.addEventListener('DOMContentLoaded', syncFab);
  flush();

  window.Memo = { list: list, add: add, remove: remove, open: open, asText: asText, copy: copy, stamp: stamp, flush: flush, canSend: canSend, where: where, gameName: gameName, deviceInfo: deviceInfo, fabOn: fabOn, setFab: setFab, fixOf: fixOf, fixedCount: fixedCount };
})();
