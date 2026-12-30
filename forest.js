'use strict';
// GDD 13: the root portal under the mother tree, and the edge of the mist forest beyond it.
// All places use the same island outline as home. S.away is 'edge', 'stream' or 'cave' while you are there.
const PORTAL = { x: 6, y: 3, w: 2, h: 1 };        // at home
const WAY_BACK = { x: 11, y: 15, w: 2, h: 1 };    // in the forest
const GOODS = {
  shroom: { name: 'เห็ดเรืองแสง', sell: 15, en: 4, size: 0.85 },
  wood: { name: 'ไม้เวท', sell: 25, en: 8, size: 0.95 },
  stone: { name: 'หินเวท', sell: 40, en: 10, size: 1 },
};
const BURN_EN = 10, POD_EN = 8;
const TO_STREAM = { x: 20, y: 11, w: 2, h: 1 };   // in the edge forest
const TO_EDGE = { x: 3, y: 8, w: 2, h: 1 };       // by the stream, this side
const FAR_GATE = { x: 19, y: 8, w: 2, h: 1 };     // by the stream, the far side: the way home
const RIVER = { x: 11, w: 3 };                    // only Wind Step gets across
const WOODS = [   // trees and big mushrooms that stand in the way
  { img: 'map/grove_front', x: 2, y: 9, w: 3, h: 2, s: 0.95 }, { img: 'map/grove_back', x: 18, y: 9, w: 2, h: 2, s: 0.95 },
  { img: 'map/grove_front', x: 19, y: 3, w: 3, h: 2, s: 0.95 }, { img: 'map/grove_back', x: 3, y: 3, w: 2, h: 2, s: 0.95 },
  { img: 'map/grove_back', x: 7, y: 11, w: 2, h: 2, s: 0.95 }, { img: 'map/grove_front', x: 15, y: 12, w: 3, h: 2, s: 0.95 },
  { img: 'map/grove_front', x: 10, y: 1, w: 3, h: 2, s: 0.95 }, { img: 'map/mushrooms', x: 14, y: 9, w: 2, h: 1, s: 0.9 },
  { img: 'map/mushrooms', x: 5, y: 14, w: 2, h: 1, s: 0.8 }, { img: 'map/crystal', x: 16, y: 3, w: 1, h: 1, s: 1.1, light: [0.6, 0.4, 1] },
  { img: 'map/crystal', x: 8, y: 2, w: 1, h: 1, s: 0.9, light: [0.3, 0.8, 1] },
];
const BRAMBLE_Y = 7;    // a wall of thorns: only Fire Hands gets through to the deep clearing
const STREAM_WOODS = [
  { img: 'map/grove_front', x: 4, y: 3, w: 3, h: 2, s: 0.95 }, { img: 'map/grove_back', x: 7, y: 13, w: 2, h: 2, s: 0.95 },
  { img: 'map/grove_back', x: 15, y: 3, w: 2, h: 2, s: 0.95 }, { img: 'map/grove_front', x: 17, y: 13, w: 3, h: 2, s: 0.95 },
  { img: 'map/mushrooms', x: 2, y: 12, w: 2, h: 1, s: 0.9 }, { img: 'map/crystal', x: 9, y: 6, w: 1, h: 1, s: 1, light: [0.3, 0.8, 1] },
  { img: 'map/crystal', x: 15, y: 11, w: 1, h: 1, s: 1.2, light: [1, 0.8, 0.3] },
];
const STREAM_FINDS = [
  ['shroom', 8, 4], ['wood', 6, 10], ['shroom', 9, 12], ['wood', 3, 5],
  ['pod', 16, 7], ['pod', 20, 5], ['pod', 18, 11], ['shroom', 15, 5], ['wood', 21, 11], ['wood', 14, 13], ['shroom', 16, 14],
];
// what a golden pod holds: seeds the market never sells
const podSeed = i => { const r = noise(i + 3, S.rday + 7); return r < 0.45 ? 'mist' : r < 0.65 ? 'moonstar' : 'pumpkin'; };
const inStream = () => S.away === 'stream';
const riverAt = x => inStream() && x >= RIVER.x && x < RIVER.x + RIVER.w;
const woodsNow = () => inCave() ? CAVE_ROCKS : inStream() ? STREAM_WOODS : WOODS;
const gatesNow = () => inCave() ? [CAVE_EXIT] : inStream() ? [TO_EDGE, FAR_GATE] : [WAY_BACK, TO_STREAM, TO_CAVE];
// ---------- the deep-root cave: the dark, walls of rock, and the three heart seeds ----------
const LIFT_EN = 12;
const TO_CAVE = { x: 6, y: 2, w: 2, h: 1 };       // in the deep clearing of the edge forest
const CAVE_EXIT = { x: 11, y: 15, w: 2, h: 1 };   // back up to the edge
const CAVE_WALLS = [7, 16];                        // columns of fallen rock; Giant Strength lifts it
const CAVE_ROCKS = [
  { img: 'forest/stalagmite', x: 3, y: 9, w: 2, h: 1, s: 0.95 }, { img: 'forest/stalagmite', x: 19, y: 10, w: 2, h: 1, s: 0.95 },
  { img: 'forest/stalagmite', x: 9, y: 5, w: 2, h: 1, s: 0.8 }, { img: 'forest/stalagmite', x: 13, y: 9, w: 2, h: 1, s: 0.9 },
  { img: 'forest/stalagmite', x: 3, y: 2, w: 2, h: 1, s: 0.8 }, { img: 'forest/stalagmite', x: 19, y: 2, w: 2, h: 1, s: 0.8 },
  { img: 'map/crystal', x: 10, y: 11, w: 1, h: 1, s: 1, light: [0.7, 0.3, 1] }, { img: 'map/crystal', x: 14, y: 2, w: 1, h: 1, s: 1.1, light: [0.3, 0.7, 1] },
];
const CAVE_FINDS = [
  ['stone', 9, 8], ['stone', 14, 6], ['shroom', 11, 3], ['shroom', 8, 12],
  ['stone', 3, 6], ['stone', 5, 11], ['shroom', 4, 13], ['stone', 2, 8],
  ['stone', 18, 7], ['stone', 21, 9], ['shroom', 19, 13], ['stone', 17, 4],
];
// hidden: only Moon Sight shows it. last: comes out once the other two are home
const HEART_SPOTS = [{ id: 'a', x: 3, y: 4 }, { id: 'b', x: 12, y: 4, hidden: true }, { id: 'c', x: 20, y: 5, hidden: true, last: true }];
const HEART_HINT = { a: 'หลังผนังหินฝั่งซ้าย ต้องใช้พลังยักษ์ยกหิน', b: 'กลางถ้ำ ซ่อนในความมืด มองเห็นได้ด้วยตาจันทร์', c: 'หลังผนังหินฝั่งขวา ซ่อนในความมืด โผล่เมื่อได้อีก 2 ดวงแล้ว' };
const inCave = () => S.away === 'cave';
const hasHeart = id => (S.hearts || []).includes(id);
const heartsNow = () => HEART_SPOTS.filter(h => !hasHeart(h.id) && (!h.hidden || hasSkill('moon')) && (!h.last || (hasHeart('a') && hasHeart('b'))));
const rubbleAt = (x, y) => inCave() && CAVE_WALLS.includes(x) && inIsland(x, y) && !(S.trip.lifted || []).includes(x + ',' + y);
const heartHint = () => { const h = HEART_SPOTS.find(q => !hasHeart(q.id)); return h ? `หัวใจเมล็ด ${(S.hearts || []).length}/3 · ${HEART_HINT[h.id]}` : 'ได้หัวใจเมล็ดครบแล้ว กลับไปหาต้นไม้แม่'; };

// where things can turn up: [kind, x, y]. The deep clearing is the richer half
const FINDS = [
  ['shroom', 6, 9], ['shroom', 10, 10], ['shroom', 17, 8], ['shroom', 5, 12], ['shroom', 20, 12], ['shroom', 13, 11],
  ['wood', 9, 8], ['wood', 12, 13], ['wood', 21, 8], ['wood', 3, 13], ['wood', 17, 14],
  ['shroom', 6, 4], ['shroom', 9, 5], ['shroom', 14, 4], ['shroom', 18, 5], ['shroom', 12, 3], ['shroom', 21, 6],
  ['wood', 7, 6], ['wood', 11, 5], ['wood', 15, 6], ['wood', 17, 2], ['wood', 2, 6], ['wood', 13, 2],
];
// today's finds: most spots are filled, a few stay empty, differently each day
const todays = () => (inCave() ? CAVE_FINDS : inStream() ? STREAM_FINDS : FINDS).map((f, i) => ({ k: f[0], x: f[1], y: f[2], i, id: S.away + i }))
  .filter(f => noise(f.i + (inCave() ? 80 : inStream() ? 40 : 0), S.rday) > 0.25 && !S.trip.got.includes(f.id));
const findAt = (x, y) => todays().find(f => f.x === x && f.y === y);
const brambleAt = (x, y) => S.away === 'edge' && y === BRAMBLE_Y && inIsland(x, y) && !S.trip.burnt.includes(x);

function forestSolid(x, y) {
  if (!inIsland(x, y)) return true;
  if (gatesNow().some(g => inRect(x, y, g)) || brambleAt(x, y) || rubbleAt(x, y)) return true;
  if (riverAt(x) && !hasSkill('wind')) return true;
  return woodsNow().some(o => inRect(x, y, o));
}
function goHome(msg) {
  S.away = false; S.x = PORTAL.x + 1; S.y = PORTAL.y + 1.6; P.dir = 'south'; P.anim = null; P.done = null;
  motes = []; fx = []; SFX.play('cast'); save();
  if (msg) toast(msg, 4);
}
function goForest() {
  if (S.forestDay === S.rday) return toast('ประตูรากไม้ต้องพักพลัง ไปได้อีกครั้งหลังตื่นนอนวันใหม่', 3.5);
  if (build) endBuild();
  S.forestDay = S.rday; S.trip = { got: [], burnt: [], lifted: [] };
  S.away = 'edge'; S.x = WAY_BACK.x + 1; S.y = WAY_BACK.y - 1.7; P.dir = 'north'; motes = []; fx = []; SFX.play('cast'); save();
  toast('ถึงชายป่าหมอกแล้ว เก็บเห็ดกับไม้เวทได้ กลับทางประตูด้านล่าง', 4);
}
// tired out: the roots carry you home, nothing is lost
function forestSpend(n) {
  if (legend('giant') || S.en >= n) return spend(n);
  goHome('แรงหมด รากไม้พาคุณกลับเกาะ ของในกระเป๋ายังอยู่ครบ'); return false;
}
// walking between the two forest places: no new day's visit is spent
function travel(to, x, y, dir, msg) {
  S.away = to; S.x = x; S.y = y; P.dir = dir; motes = []; fx = []; SFX.play('cast'); save(); toast(msg, 3.5);
}
function forestAction() {
  if (inCave()) {
    if (near(CAVE_EXIT)) return { label: 'ชายป่า', run: () => travel('edge', TO_CAVE.x + 1, TO_CAVE.y + 1.7, 'south', 'กลับขึ้นมาที่ชายป่า') };
  } else if (inStream()) {
    if (near(TO_EDGE)) return { label: 'ชายป่า', run: () => travel('edge', TO_STREAM.x + 1, TO_STREAM.y - 0.6, 'west', 'กลับมาที่ชายป่า') };
    if (near(FAR_GATE)) return { label: 'กลับบ้าน', run: () => goHome('กลับถึงเกาะแล้ว') };
  } else {
    if (near(WAY_BACK)) return { label: 'กลับบ้าน', run: () => goHome('กลับถึงเกาะแล้ว') };
    if (near(TO_CAVE)) return { label: 'ถ้ำ', run: () => travel('cave', CAVE_EXIT.x + 1, CAVE_EXIT.y - 0.8, 'north', `ถ้ำรากลึก · ${heartHint()}`) };
    if (near(TO_STREAM)) return { label: 'ลำธาร', run: () => travel('stream', TO_EDGE.x + 1, TO_EDGE.y + 1.6, 'east', 'ลำธารหมอก: ฝั่งโน้นมีฝักเมล็ดหายาก ต้องใช้ก้าวลมข้ามน้ำ') };
  }
  const [x, y] = front();
  if (brambleAt(x, y)) return { label: 'เผา', run: () => {
    if (!hasSkill('fire')) return toast('พุ่มหนามหนาเกินไป ต้องมีสกิลมือเพลิง (กินพริกเพลิง)', 3.5);
    if (!forestSpend(BURN_EN)) return;
    play('cast', () => { S.trip.burnt.push(x); count('burn'); puff(x + 0.5, y + 0.5, [1, 0.5, 0.15], 18); });
  } };
  if (riverAt(x) && !hasSkill('wind')) return { label: 'ข้าม', run: () => toast('น้ำเชี่ยวเกินไป ต้องมีสกิลก้าวลม (กินผักบุ้งสายลม)', 3.5) };
  if (rubbleAt(x, y)) return { label: 'ยก', run: () => {
    if (!hasSkill('giant')) return toast('หินหนักเกินไป ต้องมีสกิลพลังยักษ์ (กินฟักทองยักษ์)', 3.5);
    if (!forestSpend(LIFT_EN)) return;
    play('hoe', () => { (S.trip.lifted || (S.trip.lifted = [])).push(x + ',' + y); count('lift'); puff(x + 0.5, y + 0.5, [0.7, 0.65, 0.8], 14); });
  } };
  const feet = [[x, y], [Math.floor(S.x), Math.floor(S.y)]];
  const heart = inCave() && heartsNow().find(h => feet.some(([a, b]) => a === h.x && b === h.y));
  if (heart) return { label: 'เก็บ', run: () => play('harvest', () => {
    if (hasHeart(heart.id)) return;
    (S.hearts || (S.hearts = [])).push(heart.id); count('heart'); SFX.play('cast'); puff(heart.x + 0.5, heart.y + 0.5, [1, 0.5, 0.75], 30); save();
    toast(`ได้หัวใจเมล็ด! ${heartHint()}`, 6);
  }) };
  const here = feet.map(([a, b]) => findAt(a, b)).find(Boolean);
  if (here && here.k === 'pod') return { label: 'เก็บ', run: () => {
    if (!forestSpend(POD_EN)) return;
    play('harvest', () => {
      const id = podSeed(here.i); S.trip.got.push(here.id); count('pod'); S.seeds[id] = (S.seeds[id] || 0) + 1;
      drawSeeds(); puff(here.x + 0.5, here.y + 0.5, [1, 0.85, 0.3], 16); toast(`ได้เมล็ด${CROPS[id].name} 1 เมล็ด`, 3.5);
    });
  } };
  if (here) return { label: 'เก็บ', run: () => {
    const g = GOODS[here.k];
    if (!forestSpend(g.en)) return;
    play('harvest', () => {
      S.trip.got.push(here.id); count('find'); S.goods = S.goods || {}; S.goods[here.k] = (S.goods[here.k] || 0) + 1;
      puff(here.x + 0.5, here.y + 0.5, [0.45, 1, 0.9], 10); toast(`ได้ ${g.name} (มี ${S.goods[here.k]})`);
    });
  } };
  return { label: '·', run: () => toast(inCave() ? heartHint() : 'เดินหาเห็ดเรืองแสงกับไม้เวทดูสิ', 4) };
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
// what a building needs from the forest
const hasGoods = d => Object.entries(d.goods || {}).every(([k, n]) => ((S.goods || {})[k] || 0) >= n);
const goodsNeed = d => d.goods ? '<br>ใช้ ' + Object.entries(d.goods).map(([k, n]) => `${GOODS[k].name} ${n} (มี ${(S.goods || {})[k] || 0})`).join(' · ') : '';
// goods from the forest, sold at the market
function goodsRows() {
  const rows = Object.entries(S.goods || {}).filter(([, n]) => n > 0);
  if (!rows.length) return '';
  return '<h3>ของจากป่า</h3>' + rows.map(([k, n]) => `<div class="row"><div class="grow"><b>${GOODS[k].name}</b> ×${n}<div class="note">ชิ้นละ ${GOODS[k].sell} เหรียญ</div></div>
    <button data-a="goods" data-v="${k}">ขายหมด ${GOODS[k].sell * n}</button></div>`).join('');
}
function sellGoods(k) { const n = (S.goods || {})[k] || 0; if (!n) return; S.goods[k] = 0; S.money += GOODS[k].sell * n; SFX.play('coin'); save(); }

// ---------- drawing ----------
const forestTex = {};
// pixel water from top to bottom with a ragged bank
function paintRiver(g, from = 0) {
  const x0 = RIVER.x * 32, x1 = (RIVER.x + RIVER.w) * 32;
  for (let y = from; y < MH * 32; y += 2) {
    const a = x0 + Math.round(Math.sin(y * 0.05) * 3 + noise(y >> 3, 1) * 5) - 4, b = x1 + Math.round(Math.sin(y * 0.043 + 2) * 3 + noise(y >> 3, 2) * 5);
    for (let x = a - 4; x < b + 4; x += 2) {
      const e = Math.min(x - a, b - x), swell = Math.sin(y * 0.14 + x * 0.05) + Math.sin(y * 0.07 - x * 0.11);
      g.fillStyle = e < 0 ? '#3d3650' : e < 4 ? '#d8fbff' : e < 12 ? '#63bcd4' : swell > 1.2 ? '#54acd4' : '#2f7fb0';
      g.fillRect(x, y, 2, 2);
    }
  }
}
function paintForest(zone) {
  const forestGround = document.createElement('canvas'); forestGround.width = MW * 32; forestGround.height = MH * 32;
  const g = forestGround.getContext('2d'), W = MW * 32, H = MH * 32;
  const shore = new Path2D();
  for (let i = 0; i <= 200; i++) {
    const a = i / 200 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    shore[i ? 'lineTo' : 'moveTo'](W / 2 + Math.sign(c) * Math.sqrt(Math.abs(c)) * W / 2, H / 2 + Math.sign(s) * Math.sqrt(Math.abs(s)) * H / 2);
  }
  g.save(); g.clip(shore);
  g.fillStyle = g.createPattern(img['map/grass'], 'repeat'); g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(12,38,66,.5)'; g.fillRect(0, 0, W, H);   // the shade under the canopy
  if (zone === 'cave') {   // bare rock under the roots
    g.fillStyle = '#3b3654'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1400; i++) { g.fillStyle = ['#46405f', '#322d49', '#524a70'][i % 3]; g.fillRect((noise(i, 5) * W) & ~1, (noise(i, 6) * H) & ~1, 2 + noise(i, 7) * 10, 2 + noise(i, 8) * 5); }
  }
  for (let i = 0; i < 260; i++) {   // moss and fallen light
    g.fillStyle = ['rgba(120,90,190,.35)', 'rgba(60,190,160,.28)', 'rgba(8,20,40,.3)'][i % 3];
    g.beginPath(); g.ellipse(noise(i, 1) * W, noise(i, 2) * H, 6 + noise(i, 3) * 20, 4 + noise(i, 4) * 9, 0, 0, 7); g.fill();
  }
  g.strokeStyle = '#4b4258'; g.lineWidth = 34; g.lineCap = 'round';   // the paths between the gates
  g.beginPath();
  if (zone === 'stream') { g.moveTo(4 * 32, 9.6 * 32); g.quadraticCurveTo(8 * 32, 8 * 32, 12 * 32, 9.5 * 32); g.quadraticCurveTo(16 * 32, 11 * 32, 20 * 32, 9.6 * 32); }
  else if (zone === 'cave') { g.moveTo(12 * 32, 15 * 32); g.quadraticCurveTo(14 * 32, 9 * 32, 12 * 32, 4 * 32); g.moveTo(2.5 * 32, 7 * 32); g.lineTo(21.5 * 32, 8 * 32); }
  else { g.moveTo(12 * 32, 15 * 32); g.quadraticCurveTo(9 * 32, 11 * 32, 12 * 32, 8 * 32); g.lineTo(12.5 * 32, 4 * 32); g.moveTo(11 * 32, 10 * 32); g.quadraticCurveTo(16 * 32, 11 * 32, 21 * 32, 11.6 * 32); }
  g.stroke();
  if (zone === 'stream') paintRiver(g);
  g.strokeStyle = '#173a48'; g.lineWidth = 14; g.stroke(shore);
  if (zone === 'stream') paintRiver(g, (MH - 2) * 32);   // no rim where the water goes over
  g.restore();
  forestTex[zone] = R.texture(forestGround);
}
function forestScene(now, d, lights) {
  if (!forestTex[S.away]) paintForest(S.away);
  R.floor(forestTex[S.away], 0, 0, MW, MH);
  drawIsland(now);
  if (inStream()) for (let i = 0; i < 40; i++) {   // glints running down the stream
    const t = (now * (0.12 + noise(i, 1) * 0.1) + noise(i, 2)) % 1, x = RIVER.x + 0.3 + noise(i, 3) * (RIVER.w - 0.8), z = 0.6 + t * (MH - 1.2);
    if (inIsland(Math.floor(x), Math.floor(z))) R.floor(R.white, x, z, 0.07, 0.25 + noise(i, 4) * 0.3, [0, 0, 1, 1], [0.72, 0.95, 1, 1], 0.015);
  }
  for (const o of woodsNow()) {
    const x = o.x + o.w / 2, z = o.y + o.h - 0.1;
    art(o.img, x, z, o.s);
    if (o.light) { R.glow(x, 0.7, z + 0.05, 1.3, o.light, 0.6); if (lights.length < 6) lights.push({ x, y: 1, z: z + 0.4, r: 3, c: o.light.map(v => v * 0.6) }); }
  }
  for (let x = 0; x < MW; x++) if (brambleAt(x, BRAMBLE_Y)) art('forest/bramble', x + 0.5, BRAMBLE_Y + 0.9, 0.85);
  for (let x of CAVE_WALLS) for (let y = 0; y < MH; y++) if (rubbleAt(x, y)) art('boulder', x + 0.5, y + 0.85, 1.25);
  for (const h of inCave() ? heartsNow() : []) {
    art('forest/heart', h.x + 0.5, h.y + 0.8, 1, { lift: 0.12 + 0.08 * Math.sin(now * 2.5 + h.x) });
    R.glow(h.x + 0.5, 0.6, h.y + 0.85, 1.6 + 0.2 * Math.sin(now * 3), [1, 0.45, 0.7], 0.75);
    lights.push({ x: h.x + 0.5, y: 1, z: h.y + 1.2, r: 4, c: [1, 0.4, 0.65] });
  }
  for (const f of todays()) {
    art('forest/' + f.k, f.x + 0.5, f.y + 0.8, f.k === 'pod' ? 1 : GOODS[f.k].size);
    R.glow(f.x + 0.5, 0.4, f.y + 0.85, 0.9 + 0.12 * Math.sin(now * 3 + f.i), f.k === 'pod' ? [1, 0.85, 0.3] : f.k === 'wood' ? [0.4, 1, 0.5] : f.k === 'stone' ? [0.8, 0.4, 1] : [0.35, 0.9, 1], f.k === 'pod' ? 0.65 : 0.4);
  }
  for (const gate of gatesNow()) {
    if (gate === TO_CAVE || gate === CAVE_EXIT) {
      art('forest/cave', gate.x + 1, gate.y + 1, 0.85);
      R.glow(gate.x + 1, 0.6, gate.y + 1.1, 1.3 + 0.15 * Math.sin(now * 2), [0.75, 0.35, 1], 0.45);
      lights.push({ x: gate.x + 1, y: 1, z: gate.y + 1.4, r: 3, c: [0.55, 0.25, 0.75] }); continue;
    }
    const big = gate !== TO_STREAM && gate !== TO_EDGE;
    art('forest/portal', gate.x + 1, gate.y + 1, big ? 0.85 : 0.65);
    R.glow(gate.x + 1, 1.2, gate.y + 1.1, (big ? 2 : 1.4) + 0.2 * Math.sin(now * 2), [0.3, 1, 0.9], 0.5);
    lights.push({ x: gate.x + 1, y: 1, z: gate.y + 1.4, r: 4, c: [0.2, 0.75, 0.65] });
  }
}
// the signs standing over things, [rect, text, height]
const forestSigns = () => inCave()
  ? [[CAVE_EXIT, 'ทางขึ้นชายป่า', 2.4], ...CAVE_WALLS.map(x => [{ x, y: 8, w: 1, h: 1 }, 'ผนังหิน', 1.3])]
  : inStream()
  ? [[TO_EDGE, 'กลับชายป่า', 2.2], [FAR_GATE, 'ประตูกลับบ้าน', 2.6], [{ x: 11, y: 7, w: 3, h: 2 }, 'ลำธารหมอก', 1]]
  : [[WAY_BACK, 'ประตูกลับบ้าน', 2.6], [{ x: 11, y: BRAMBLE_Y, w: 2, h: 1 }, 'พุ่มหนาม', 1.4], [TO_STREAM, 'ไปลำธาร', 2.2], [TO_CAVE, 'ถ้ำรากลึก', 2.3]];
