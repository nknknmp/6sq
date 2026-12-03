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
  const add = (where, text) => keep(list().concat([{ at: Date.now(), where: where, text: text }]));
  const remove = (at) => { const r = keep(list().filter((m) => m.at !== at)); syncFab(); return r; };
  const stamp = (t) => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); };
  const asText = () => '六層クエスト メモ\n\n' + list().map((m, i) => (i + 1) + '. ' + stamp(m.at) + '\n場面: ' + m.where + '\nメモ: ' + m.text).join('\n\n');

  // ---------- 送る ----------
  // フォームを 作ったら ここに 入れる（FORM は …/formResponse で 終わる URL、ENTRY は「メモ」の 欄の 番号）
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSc7lqtcgJAOB3rq7rCs6SRHQEJ6KyrRn_5zjtfYhhNxY16asQ/formResponse'; // ゲームメモ-六層クエスト
  const ENTRY = 'entry.1790160764'; // 「メモ」の 欄の 番号
  const HOST = 'nknknmp.github.io'; // 手元の テストからは 送らない
  const busy = {};
  const canSend = () => !!(FORM && ENTRY) && location.hostname === HOST && location.pathname.indexOf('/6sq') === 0;
  const body = (m) => m.text + '\n\n場面: ' + m.where + '\n書いた日時: ' + stamp(m.at);
  // まだ 送っていない 物を 送る。返事の 中身は 読めない（no-cors）ので、通信できたら「送信ずみ」に する
  function flush(done) {
    if (!canSend()) return;
    list().filter((m) => !m.sent && !busy[m.at]).forEach((m) => {
      const data = new URLSearchParams();
      data.append(ENTRY, body(m));
      const mark = () => keep(list().map((x) => (x.at === m.at ? Object.assign({}, x, { sent: true }) : x)));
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
    back.innerHTML = '<div class="sheet"><b>📝 メモ</b><p class="where"></p><textarea rows="4" placeholder="直したい ところ・気になった ことを 書く"></textarea><p class="memo-note"></p><div class="row"><button class="btn cancel">やめる</button><button class="btn primary save"></button></div></div>';
    back.querySelector('.where').textContent = here;
    back.querySelector('.save').textContent = canSend() ? '保存して 送る' : '保存';
    back.querySelector('.memo-note').textContent = canSend() ? '' : (FORM ? '（この 開き方では 送らず、この 端末に だけ 残します）' : '（送り先の フォームが まだ 無いので、この 端末に だけ 残します）');
    const area = back.querySelector('textarea');
    const finish = () => { back.remove(); document.body.classList.remove('memo-open'); if (done) done(); };
    back.querySelector('.cancel').addEventListener('click', finish);
    back.querySelector('.save').addEventListener('click', () => {
      const text = area.value.trim();
      if (!text) return finish();
      if (add(here, text)) { finish(); flush(); }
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
      b.title = 'メモを 書く';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); open(); });
      document.body.appendChild(b);
    }
    // 直した メモが あれば 数を 出す（見てもらう ため）
    const n = fixedCount();
    b.innerHTML = '📝' + (n ? '<span class="memo-badge">' + n + '</span>' : '');
    b.title = n ? '直した メモが ' + n + '件 あります（⚙ →「📝 メモ」）' : 'メモを 書く';
  }
  function setFab(on) { try { localStorage.setItem(FAB_KEY, on ? '1' : '0'); } catch (e) {} syncFab(); }

  window.addEventListener('online', () => flush());
  if (document.body) syncFab(); else document.addEventListener('DOMContentLoaded', syncFab);
  flush();

  window.Memo = { list: list, add: add, remove: remove, open: open, asText: asText, copy: copy, stamp: stamp, flush: flush, canSend: canSend, where: where, fabOn: fabOn, setFab: setFab, fixOf: fixOf, fixedCount: fixedCount };
})();
