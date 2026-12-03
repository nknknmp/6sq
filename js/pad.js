// pad.js — 画面の コントローラー（十字キー＋Aボタン）。町と フィールドで 使う
// 十字キーは 押したまま 指を すべらせると 向きが 変わる。押している間 歩き続ける。
// PC では 矢印キーで 歩き、Enter / スペース / Z が A ボタン。
(function () {
  'use strict';
  let held = null; // 'up' | 'down' | 'left' | 'right' | null
  let keyHeld = null;
  let onA = null;
  let padEl = null;

  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };

  function dirFrom(e) {
    const r = padEl.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.12) return null; // まん中は 止まる
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }
  function setHeld(d) {
    held = d;
    if (padEl) padEl.dataset.dir = d || '';
  }

  // 会話中なら A は「つぎへ」
  function pressA() {
    Sound.unlock();
    const dlg = document.querySelector('#dialog.show .dlg:not(.dlg-q)');
    if (dlg) return dlg.click();
    if (document.querySelector('#dialog.show')) return; // 選択肢は 指で 選ぶ
    if (document.getElementById('modal').classList.contains('show')) return;
    if (onA) onA();
  }

  // container の中に コントローラーを 出す。aHandler は A ボタンで 呼ばれる
  function mount(container, aHandler) {
    onA = aHandler;
    setHeld(null);
    const wrap = document.createElement('div');
    wrap.className = 'pad-layer';
    wrap.innerHTML = `
      <div class="pad" aria-label="十字キー">
        <span class="pad-u">▲</span><span class="pad-l">◀</span><span class="pad-r">▶</span><span class="pad-d">▼</span>
      </div>
      <button class="pad-a" aria-label="A">A</button>`;
    container.appendChild(wrap);
    padEl = wrap.querySelector('.pad');
    padEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      Sound.unlock();
      padEl.setPointerCapture(e.pointerId);
      setHeld(dirFrom(e));
    });
    padEl.addEventListener('pointermove', (e) => { if (padEl.hasPointerCapture(e.pointerId)) setHeld(dirFrom(e)); });
    const up = () => setHeld(null);
    padEl.addEventListener('pointerup', up);
    padEl.addEventListener('pointercancel', up);
    padEl.addEventListener('lostpointercapture', up);
    const a = wrap.querySelector('.pad-a');
    a.addEventListener('pointerdown', (e) => { e.preventDefault(); a.classList.add('on'); pressA(); });
    a.addEventListener('pointerup', () => a.classList.remove('on'));
    a.addEventListener('pointercancel', () => a.classList.remove('on'));
    a.addEventListener('contextmenu', (e) => e.preventDefault());
    padEl.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  document.addEventListener('keydown', (e) => {
    if (!padEl || !document.body.contains(padEl)) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (document.body.classList.contains('memo-open')) return; // メモを 書いている 間は 歩かない
    const d = KEYS[e.key];
    if (d) { e.preventDefault(); keyHeld = d; return; }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      if (!e.repeat) pressA();
    }
  });
  document.addEventListener('keyup', (e) => { if (KEYS[e.key] === keyHeld) keyHeld = null; });
  window.addEventListener('blur', () => { keyHeld = null; setHeld(null); });

  window.Pad = {
    mount,
    get held() { return held || keyHeld; },
  };
})();
