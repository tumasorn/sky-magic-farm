'use strict';
// GDD 13: the root portal under the mother tree, and the edge of the mist forest beyond it.
// The forest uses the same island outline as home. S.away is true while you are there.
const PORTAL = { x: 6, y: 3, w: 2, h: 1 };        // at home
const WAY_BACK = { x: 11, y: 15, w: 2, h: 1 };    // in the forest
const GOODS = {
  shroom: { name: 'เห็ดเรืองแสง', sell: 15, en: 4, size: 0.85 },
  wood: { name: 'ไม้เวท', sell: 25, en: 8, size: 0.95 },
};
const BURN_EN = 10;
const WOODS = [   // trees and big mushrooms that stand in the way
  { img: 'map/grove_front', x: 2, y: 9, w: 3, h: 2, s: 0.95 }, { img: 'map/grove_back', x: 18, y: 9, w: 2, h: 2, s: 0.95 },
  { img: 'map/grove_front', x: 19, y: 3, w: 3, h: 2, s: 0.95 }, { img: 'map/grove_back', x: 3, y: 3, w: 2, h: 2, s: 0.95 },
  { img: 'map/grove_back', x: 7, y: 11, w: 2, h: 2, s: 0.95 }, { img: 'map/grove_front', x: 15, y: 12, w: 3, h: 2, s: 0.95 },
  { img: 'map/grove_front', x: 10, y: 1, w: 3, h: 2, s: 0.95 }, { img: 'map/mushrooms', x: 14, y: 9, w: 2, h: 1, s: 0.9 },
  { img: 'map/mushrooms', x: 5, y: 14, w: 2, h: 1, s: 0.8 }, { img: 'map/crystal', x: 16, y: 3, w: 1, h: 1, s: 1.1, light: [0.6, 0.4, 1] },
  { img: 'map/crystal', x: 8, y: 2, w: 1, h: 1, s: 0.9, light: [0.3, 0.8, 1] },
];
const BRAMBLE_Y = 7;    // a wall of thorns: only Fire Hands gets through to the deep clearing
// where things can turn up: [kind, x, y]. The deep clearing is the richer half
const FINDS = [
  ['shroom', 6, 9], ['shroom', 10, 10], ['shroom', 17, 8], ['shroom', 5, 12], ['shroom', 20, 12], ['shroom', 13, 11],
  ['wood', 9, 8], ['wood', 12, 13], ['wood', 21, 8], ['wood', 3, 13], ['wood', 17, 14],
  ['shroom', 6, 4], ['shroom', 9, 5], ['shroom', 14, 4], ['shroom', 18, 5], ['shroom', 12, 3], ['shroom', 21, 6],
  ['wood', 7, 6], ['wood', 11, 5], ['wood', 15, 6], ['wood', 17, 2], ['wood', 2, 6], ['wood', 13, 2],
];
// today's finds: most spots are filled, a few stay empty, differently each day
const todays = () => FINDS.map((f, i) => ({ k: f[0], x: f[1], y: f[2], i })).filter(f => noise(f.i, S.rday) > 0.25 && !S.trip.got.includes(f.i));
const findAt = (x, y) => todays().find(f => f.x === x && f.y === y);
const brambleAt = (x, y) => y === BRAMBLE_Y && inIsland(x, y) && !S.trip.burnt.includes(x);

function forestSolid(x, y) {
  if (!inIsland(x, y)) return true;
  if (inRect(x, y, WAY_BACK) || brambleAt(x, y)) return true;
  return WOODS.some(o => inRect(x, y, o));
}
function goHome(msg) {
  S.away = false; S.x = PORTAL.x + 1; S.y = PORTAL.y + 1.6; P.dir = 'south'; P.anim = null; P.done = null;
  motes = []; fx = []; SFX.play('cast'); save();
  if (msg) toast(msg, 4);
}
function goForest() {
  if (S.forestDay === S.rday) return toast('ประตูรากไม้ต้องพักพลัง ไปได้อีกครั้งหลังตื่นนอนวันใหม่', 3.5);
  if (build) endBuild();
  S.forestDay = S.rday; S.trip = { got: [], burnt: [] };
  S.away = true; S.x = WAY_BACK.x + 1; S.y = WAY_BACK.y - 1.7; P.dir = 'north'; motes = []; fx = []; SFX.play('cast'); save();
  toast('ถึงชายป่าหมอกแล้ว เก็บเห็ดกับไม้เวทได้ กลับทางประตูด้านล่าง', 4);
}
// tired out: the roots carry you home, nothing is lost
function forestSpend(n) {
  if (legend('giant') || S.en >= n) return spend(n);
  goHome('แรงหมด รากไม้พาคุณกลับเกาะ ของในกระเป๋ายังอยู่ครบ'); return false;
}
function forestAction() {
  if (near(WAY_BACK)) return { label: 'กลับบ้าน', run: () => goHome('กลับถึงเกาะแล้ว') };
  const [x, y] = front();
  if (brambleAt(x, y)) return { label: 'เผา', run: () => {
    if (!hasSkill('fire')) return toast('พุ่มหนามหนาเกินไป ต้องมีสกิลมือเพลิง (กินพริกเพลิง)', 3.5);
    if (!forestSpend(BURN_EN)) return;
    play('cast', () => { S.trip.burnt.push(x); count('burn'); puff(x + 0.5, y + 0.5, [1, 0.5, 0.15], 18); });
  } };
  const here = [[x, y], [Math.floor(S.x), Math.floor(S.y)]].map(([a, b]) => findAt(a, b)).find(Boolean);
  if (here) return { label: 'เก็บ', run: () => {
    const g = GOODS[here.k];
    if (!forestSpend(g.en)) return;
    play('harvest', () => {
      S.trip.got.push(here.i); count('find'); S.goods = S.goods || {}; S.goods[here.k] = (S.goods[here.k] || 0) + 1;
      puff(here.x + 0.5, here.y + 0.5, [0.45, 1, 0.9], 10); toast(`ได้ ${g.name} (มี ${S.goods[here.k]})`);
    });
  } };
  return { label: '·', run: () => toast('เดินหาเห็ดเรืองแสงกับไม้เวทดูสิ') };
}
function openPortal() {
  if (S.portal) return goForest();
  const awake = S.tree >= 2;
  // one crop for each of three different skills, the plainest first
  const pickThree = () => {
    const out = [], seen = new Set();
    for (const it of bagList().sort((p, q) => p.lv - q.lv || priceOf(p) - priceOf(q))) {
      const sk = CROPS[it.id].skill; if (seen.has(sk) || out.length === 3) continue; seen.add(sk); out.push(it);
    }
    return out;
  };
  const have = pickThree();
  panel('ประตูรากไม้', `<p>รากของต้นไม้แม่เคยทอดข้ามเมฆไปถึงเกาะป่าหมอก ตอนนี้ประตูยังหลับอยู่</p>
    <p class="note">${awake ? '✓' : '✗'} ต้นไม้แม่ตื่นเต็มที่ (ขั้น ${S.tree}/2)</p>
    <p class="note">${have.length === 3 ? '✓' : '✗'} ผักที่ให้สกิลต่างกัน 3 ชนิด (มี ${have.length}/3)${have.length ? ': ' + have.map(i => CROPS[i.id].name).join(', ') : ''}</p>
    <div class="row"><button data-a="open" ${awake && have.length === 3 ? '' : 'disabled'}>ส่งผัก 3 ชนิดเพื่อปลุกประตู</button></div>`, () => {
    const go = () => { for (const it of have) S.bag[it.k]--; S.portal = 1; closePanel(); save(); SFX.play('cast'); toast('ประตูรากไม้ตื่นแล้ว! กดอีกครั้งเพื่อเดินทาง', 4); };
    const note = rareNote(have.map(i => ({ ...i, n: 1 })));
    if (note) ask(`ส่งให้ประตู${note}`, go, openPortal); else go();
  });
}
// goods from the forest, sold at the market
function goodsRows() {
  const rows = Object.entries(S.goods || {}).filter(([, n]) => n > 0);
  if (!rows.length) return '';
  return '<h3>ของจากป่า</h3>' + rows.map(([k, n]) => `<div class="row"><div class="grow"><b>${GOODS[k].name}</b> ×${n}<div class="note">ชิ้นละ ${GOODS[k].sell} เหรียญ</div></div>
    <button data-a="goods" data-v="${k}">ขายหมด ${GOODS[k].sell * n}</button></div>`).join('');
}
function sellGoods(k) { const n = (S.goods || {})[k] || 0; if (!n) return; S.goods[k] = 0; S.money += GOODS[k].sell * n; SFX.play('coin'); save(); }

// ---------- drawing ----------
const forestGround = document.createElement('canvas'); forestGround.width = MW * 32; forestGround.height = MH * 32;
let forestTex = null;
function paintForest() {
  const g = forestGround.getContext('2d'), W = MW * 32, H = MH * 32;
  const shore = new Path2D();
  for (let i = 0; i <= 200; i++) {
    const a = i / 200 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    shore[i ? 'lineTo' : 'moveTo'](W / 2 + Math.sign(c) * Math.sqrt(Math.abs(c)) * W / 2, H / 2 + Math.sign(s) * Math.sqrt(Math.abs(s)) * H / 2);
  }
  g.save(); g.clip(shore);
  g.fillStyle = g.createPattern(img['map/grass'], 'repeat'); g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(12,38,66,.5)'; g.fillRect(0, 0, W, H);   // the shade under the canopy
  for (let i = 0; i < 260; i++) {   // moss and fallen light
    g.fillStyle = ['rgba(120,90,190,.35)', 'rgba(60,190,160,.28)', 'rgba(8,20,40,.3)'][i % 3];
    g.beginPath(); g.ellipse(noise(i, 1) * W, noise(i, 2) * H, 6 + noise(i, 3) * 20, 4 + noise(i, 4) * 9, 0, 0, 7); g.fill();
  }
  g.strokeStyle = '#4b4258'; g.lineWidth = 34; g.lineCap = 'round';   // the path up from the portal
  g.beginPath(); g.moveTo(12 * 32, 15 * 32); g.quadraticCurveTo(9 * 32, 11 * 32, 12 * 32, 8 * 32); g.lineTo(12.5 * 32, 4 * 32); g.stroke();
  g.strokeStyle = '#173a48'; g.lineWidth = 14; g.stroke(shore);
  g.restore();
  forestTex = R.texture(forestGround);
}
function forestScene(now, d, lights) {
  if (!forestTex) paintForest();
  R.floor(forestTex, 0, 0, MW, MH);
  drawIsland(now);
  for (const o of WOODS) {
    const x = o.x + o.w / 2, z = o.y + o.h - 0.1;
    art(o.img, x, z, o.s);
    if (o.light) { R.glow(x, 0.7, z + 0.05, 1.3, o.light, 0.6); if (lights.length < 6) lights.push({ x, y: 1, z: z + 0.4, r: 3, c: o.light.map(v => v * 0.6) }); }
  }
  for (let x = 0; x < MW; x++) if (brambleAt(x, BRAMBLE_Y)) art('forest/bramble', x + 0.5, BRAMBLE_Y + 0.9, 0.85);
  for (const f of todays()) {
    art('forest/' + f.k, f.x + 0.5, f.y + 0.8, GOODS[f.k].size);
    R.glow(f.x + 0.5, 0.4, f.y + 0.85, 0.9 + 0.12 * Math.sin(now * 3 + f.i), f.k === 'wood' ? [0.4, 1, 0.5] : [0.35, 0.9, 1], 0.4);
  }
  art('forest/portal', WAY_BACK.x + 1, WAY_BACK.y + 1, 0.85);
  R.glow(WAY_BACK.x + 1, 1.2, WAY_BACK.y + 1.1, 2 + 0.2 * Math.sin(now * 2), [0.3, 1, 0.9], 0.55);
  lights.push({ x: WAY_BACK.x + 1, y: 1, z: WAY_BACK.y + 1.4, r: 5, c: [0.2, 0.75, 0.65] });
}
