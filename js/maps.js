// maps.js — 買った素材（img/atlas.png）で 描く 町の 地図。
// 素材が 無い（GitHub から 取ってきた だけ など）ときは Art.ready が false のままで、町は 前の 絵で 描かれる。
(function () {
  'use strict';

  // ================= 素材の 読みこみ =================
  const Art = { ready: false, img: null, f: {}, b: {} };
  if (window.ATLAS) {
    const img = new Image();
    img.onload = () => {
      Art.img = img;
      Art.f = window.ATLAS.f;
      Art.b = window.ATLAS.b;
      Art.ready = true;
      window.dispatchEvent(new Event('art-ready'));
    };
    img.onerror = () => { Art.ready = false; };
    img.src = window.ATLAS.src;
  }
  // 絵 name を (dx, dy) に 描く。sx, sy, sw, sh で 絵の 一部だけ 切り出せる
  Art.draw = (c, name, dx, dy, sx = 0, sy = 0, sw, sh) => {
    const fr = Art.f[name];
    if (!fr) return;
    const w = sw === undefined ? fr[2] - sx : sw;
    const h = sh === undefined ? fr[3] - sy : sh;
    c.drawImage(Art.img, fr[0] + sx, fr[1] + sy, w, h, dx, dy, w, h);
  };
  window.Art = Art;

  // ================= 町の 地図 =================
  // 1マス 16ドット。b: 建物（左上の マス）、roads: 道（[x, y, 幅, 高さ]）、
  // trees / bushes: 木・しげみ（左上の マス）、spots: 町の出口・ベンチ・テント・入ってきた 場所
  const MAPS = {
    village: {
      W: 40, H: 30,
      // 上の 列（扉は 下の はし）。下の 通りへ 小道が 自動で 引かれる
      b: [
        { type: 'dojo', img: 'b_dojo', x: 2, y: 5 },
        { type: 'mom', img: 'b_mom', x: 11, y: 5 },
        { type: 'shop', img: 'b_shop', x: 23, y: 5 },
        { type: 'realestate', img: 'b_realestate', x: 32, y: 5 },
        { type: 'bar', img: 'b_bar', x: 3, y: 15 },
        { type: 'rental', img: 'b_rental', x: 10, y: 15 },
        { type: 'house', img: 'b_house', x: 23, y: 15 },
        { type: 'minka', img: 'b_minka', x: 32, y: 15 },
      ],
      roads: [
        [1, 12, 38, 2], // 北の 通り
        [19, 12, 2, 18], // まん中の 通り（下が 町の 出口）
        [1, 22, 38, 2], // 南の 通り
      ],
      trees: [
        [0, 0], [5, 0], [10, 1], [16, 0], [21, 0], [27, 0], [33, 0], [37, 1],
        [0, 6], [37, 7], [0, 24], [5, 25], [10, 26], [25, 25], [31, 26], [36, 24],
      ],
      smallTrees: [[9, 10], [29, 10], [17, 16], [29, 17], [15, 25], [37, 14]],
      bushes: [[1, 11], [10, 10], [22, 10], [38, 10], [2, 20], [16, 20], [29, 20], [38, 20], [14, 27], [24, 28]],
      // 村人の 立ち位置（無い人は ランダム）。ヤンキーの ケンジは 雑貨屋の 前の たまり場
      npcAt: { kenji: [27, 11], tome: [9, 19] },
      spots: {
        gate: [[19, 29], [20, 29]],
        bench: [22, 14],
        tent: [25, 26],
        start: [19, 28],
      },
    },
    // ユビサキ町（田舎の 小都市）：病院・宿屋・温泉・中古屋・ガソリンスタンド
    // 小都市：2階建ての 病院・温泉旅館・スーパー・アパート。3本の 横の 通りと、まん中の 縦の 通り（下が 町の 出口）
    yubisaki: {
      W: 56, H: 40,
      // 町らしく 石畳と アスファルト。草は 町の はずれ・公園・植えこみだけ
      ground: 'town',
      green: [[0, 0, 56, 3], [0, 33, 56, 7], [43, 23, 12, 8], [0, 13, 2, 3]],
      b: [
        // 北の 通りぞい
        { type: 'hospital', img: 'b_hospital', x: 2, y: 4 },
        { type: 'inn', img: 'b_inn', x: 13, y: 6 },
        { type: 'onsen', img: 'b_onsen', x: 22, y: 4 },
        { type: 'super', img: 'b_super', x: 36, y: 4 },
        { type: 'koban', img: 'b_koban', x: 49, y: 6 },
        // まん中の 通りぞい
        { type: 'shop', img: 'b_shop', x: 2, y: 16 },
        { type: 'realestate', img: 'b_realestate', x: 10, y: 16 },
        { type: 'mutsu', img: 'b_mutsu', x: 17, y: 16 },
        { type: 'flower', img: 'b_flower', x: 30, y: 16 },
        { type: 'used', img: 'b_used', x: 37, y: 16 },
        { type: 'gas', img: 'b_gas', x: 46, y: 16 },
        // 南の 通りぞい（住宅）
        { type: 'apart', img: 'b_apart', x: 2, y: 24 },
        { type: 'genhome', img: 'b_genhome', x: 12, y: 26 },
        { type: 'house', img: 'b_house', x: 19, y: 26 },
        { type: 'minka', img: 'b_minka', x: 30, y: 26 },
        { type: 'minka', img: 'b_minka', x: 37, y: 26 },
      ],
      roads: [
        [1, 11, 54, 2], // 北の 通り
        [1, 21, 54, 2], // まん中の 通り
        [1, 31, 54, 2], // 南の 通り
        [26, 11, 2, 29], // 縦の 通り（下が 町の 出口）
        [45, 21, 8, 3], // ガソリンスタンドの 前
      ],
      trees: [[0, 0], [11, 1], [19, 0], [33, 0], [47, 1], [52, 0], [0, 35], [6, 34], [14, 35], [20, 34], [31, 35], [38, 34], [45, 35], [51, 34], [44, 24], [51, 24]],
      smallTrees: [[11, 13], [23, 13], [35, 13], [43, 13], [28, 24], [0, 14], [48, 25]],
      bushes: [[1, 10], [21, 10], [34, 10], [48, 10], [54, 10], [9, 20], [16, 20], [29, 20], [44, 20], [11, 30], [18, 30], [29, 30], [36, 30], [43, 30], [46, 30], [53, 30]],
      // 小物：電柱・自販機・給油機（通れない）
      props: [
        { img: 'pole', x: 9, y: 13 }, { img: 'pole', x: 33, y: 13 }, { img: 'pole', x: 9, y: 23 }, { img: 'pole', x: 33, y: 23 }, { img: 'pole', x: 24, y: 33 },
        { img: 'vending', x: 12, y: 9 }, { img: 'vending', x: 35, y: 9 }, { img: 'vending', x: 44, y: 19 },
        { img: 'pump', x: 47, y: 22 }, { img: 'pump', x: 50, y: 22 },
      ],
      // タクミは 宿屋の 横、ミサキは 花屋の 横、つきまとう 男は その 後ろ、レンは 無痛院の 出張所の 横
      npcAt: { takumi: [20, 10], misaki: [35, 20], gen: [36, 20], ren: [22, 20] },
      spots: {
        gate: [[26, 39], [27, 39]],
        bench: [48, 28],
        tent: [51, 29],
        start: [26, 38],
      },
    },
    // ヒダマリ村（限界集落）：人影の まばらな 山あいの 集落。出張カー・村長の家・空き家・ニートの 小屋と、お年寄りの 民家
    genkai: {
      W: 36, H: 26,
      b: [
        { type: 'realestate', img: 'b_realestate', x: 2, y: 5 },
        { type: 'shop', img: 'b_shop', x: 10, y: 5 },
        { type: 'house', img: 'b_house', x: 19, y: 5 },
        { type: 'hut', img: 'b_minka', x: 29, y: 5 },
        { type: 'minka', img: 'b_minka', x: 3, y: 15 },
        { type: 'minka', img: 'b_minka', x: 12, y: 15 },
        { type: 'minka', img: 'b_minka', x: 26, y: 15 },
      ],
      roads: [
        [1, 12, 34, 2], // 北の 通り
        [17, 12, 2, 14], // まん中の 通り（下が 集落の 出口）
        [1, 22, 34, 2], // 南の 通り
      ],
      trees: [[0, 0], [6, 0], [17, 0], [26, 0], [34, 1], [0, 7], [34, 8], [0, 24], [5, 24], [10, 24], [24, 24], [30, 24], [33, 21]],
      smallTrees: [[9, 10], [17, 16], [24, 10], [28, 18], [32, 14]],
      bushes: [[1, 11], [8, 11], [16, 11], [26, 11], [34, 11], [2, 20], [10, 20], [22, 20], [33, 20], [14, 23]],
      npcAt: {},
      spots: {
        gate: [[17, 25], [18, 25]],
        bench: [20, 14],
        tent: [29, 23],
        start: [17, 24],
      },
    },
  };

  window.MAPS = MAPS;
})();
