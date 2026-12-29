'use strict';
const $ = s => document.querySelector(s);
const SAVE = 'sky-magic-farm-v1';
const MW = 24, MH = 18;                 // map size in tiles
const PLOT_X = 6, PLOT_Y = 5;           // top-left of the farm plot
const STALL = { x: 18, y: 4, w: 3, h: 2 };
const TREE = { x: 11, y: 1, w: 3, h: 2 };
const POND = [[19, 11], [20, 11], [21, 11], [18, 12], [19, 12], [20, 12], [21, 12], [19, 13], [20, 13], [21, 13], [20, 14]];
const CLOAKS = [['เขียวน้ำทะเล', 0], ['ม่วง', 95], ['แดง', 180], ['ทอง', -140]];
const DIRS = ['south', 'east', 'north', 'west'];
const ANIMS = ['walk', 'hoe', 'water', 'sow', 'harvest', 'cast'];
const DV = { south: [0, 1], east: [1, 0], north: [0, -1], west: [-1, 0] };

const img = {}, tex = {};
let S = null;                           // saved state
let who = 'boy', cloak = 0, running = false;
let P = { dir: 'north', anim: null, t: 0, moving: false };
let spell = 'rain', seed = 'morning', build = null, toastT = 0;
let motes = [], fx = [];

// ---------- loading ----------
const IMAGES = ['boy', 'girl', 'items', 'house1', 'house2', 'house3', 'house4', 'stall', 'tree2', 'lantern', 'crate', 'well',
  'shrine', 'greenhouse', 'fence', 'path', 'icerock', 'boulder', 'tiles_grass', 'tiles_water'];
for (const n of ['house1', 'house2', 'house3', 'house4', 'greenhouse', 'crate', 'fence', 'shrine'])
  for (const r of [1, 2, 3]) IMAGES.push(n + '_' + r);
const loadAll = Promise.all(IMAGES.map(n => new Promise((ok, no) => {
  const i = new Image(); i.onload = () => { img[n] = i; ok(); }; i.onerror = () => no(new Error('โหลดภาพไม่ได้: ' + n)); i.src = 'assets/' + n + '.png';
})));

// shift only the teal pixels (the cloak) to another hue
function tinted(src, deg) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  if (!deg) return c;
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue;
    const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), df = mx - mn;
    if (df < 0.08) continue;
    let h = mx === r ? ((gg - b) / df) % 6 : mx === gg ? (b - r) / df + 2 : (r - gg) / df + 4;
    h = (h * 60 + 360) % 360;
    if (h < 150 || h > 195 || df / mx > 0.75) continue;
    const nh = (h + deg + 360) % 360 / 60, x = df * (1 - Math.abs(nh % 2 - 1));
    const rgb = [[df, x, 0], [x, df, 0], [0, df, x], [0, x, df], [x, 0, df], [df, 0, x]][Math.floor(nh) % 6];
    a[i] = (rgb[0] + mn) * 255; a[i + 1] = (rgb[1] + mn) * 255; a[i + 2] = (rgb[2] + mn) * 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

// ---------- state ----------
function fresh(name) {
  const s = { who, cloak, name, day: 1, time: 0, money: 100, en: 100, mana: 100, x: 8.5, y: 9.6, plot: 0, house: 0, tree: 0, given: 0,
    cells: {}, seeds: { morning: 6, kale: 2 }, bag: {}, builds: [], store: {}, skill: null, rocks: {}, order: null, sparkle: null,
    rerolled: 0, opt: { hd: true } };
  s.rocks = { '15,6': 'ice', '15,7': 'ice', '16,6': 'ice', '4,13': 'big', '13,14': 'big', '16,12': 'ice' };
  return s;
}
// something picked up to be moved is still saved where it was
const snapshot = () => JSON.stringify(build && build.from ? { ...S, builds: [...S.builds, build.from] } : S);
const save = () => { if (S) localStorage.setItem(SAVE, snapshot()); };
const load = () => { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.cells && s.seeds ? s : null; } catch { return null; } };

const key = (x, y) => x + ',' + y;
const plotSize = () => PLOTS[S.plot].size;
const inPlot = (x, y) => x >= PLOT_X && y >= PLOT_Y && x < PLOT_X + plotSize() && y < PLOT_Y + plotSize();
const inRect = (x, y, r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const water = (x, y) => POND.some(p => p[0] === x && p[1] === y);
// footprint of a thing turned r quarter turns
const dims = (k, r) => r % 2 ? [BUILDS[k].h, BUILDS[k].w] : [BUILDS[k].w, BUILDS[k].h];
const rectOf = b => { const [w, h] = dims(b.k, b.r || 0); return { x: b.x, y: b.y, w, h }; };
const buildAt = (x, y) => S.builds.find(b => inRect(x, y, rectOf(b)));
const houseEntry = () => S.builds.find(b => b.k === 'house') || (build && build.from && build.from.k === 'house' ? build.from : null);
const house = () => rectOf(houseEntry());
const hasSkill = id => S.skill && S.skill.id === id;
const legend = id => hasSkill(id) && S.skill.lv === 3;
const power = () => S.skill ? LEVELS[S.skill.lv].power : 1;
const maxEn = () => hasSkill('giant') ? Math.round(100 * (1 + 0.5 * power())) : 100;
const maxMana = () => S.house >= 2 ? 150 : 100;
const hour = () => (6 + S.time / DAY_SECONDS * 20) % 24;          // a day runs 06:00 -> 02:00
const evening = () => hour() >= 17 || hour() < 6;

function solid(x, y) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return true;
  if (inRect(x, y, STALL) || inRect(x, y, TREE)) return true;
  if (water(x, y)) return !legend('wind');
  if (S.rocks[key(x, y)]) return true;
  const b = buildAt(x, y);
  return !!(b && b.k !== 'path');
}
const cellAt = (x, y) => { const c = S.cells[key(x, y)]; return c && c.ref ? S.cells[c.ref] : c; };
const cellKey = (x, y) => { const c = S.cells[key(x, y)]; return c && c.ref ? c.ref : key(x, y); };
const ripe = c => c && c.crop && c.g >= CROPS[c.crop].days;
const stageOf = c => { const d = CROPS[c.crop].days; return c.g >= d ? 3 : c.g === 0 ? 0 : c.g >= d / 2 ? 2 : 1; };

// ---------- messages & panels ----------
function toast(msg, t = 2.4) { const e = $('#toast'); e.textContent = msg; e.classList.add('on'); toastT = t; }
function panel(title, html, wire) {
  const fresh_ = $('#panel').hidden || $('#pTitle').textContent.split(' ·')[0] !== title.split(' ·')[0];
  $('#pTitle').textContent = title; $('#pBody').innerHTML = html; $('#panel').hidden = false;
  if (fresh_) $('#panel .box').scrollTop = 0;
  if (wire) $('#pBody').querySelectorAll('[data-a]').forEach(b => b.onclick = () => wire(b.dataset.a, b.dataset.v));
}
const closePanel = () => { $('#panel').hidden = true; };
const ico = n => `<canvas class="ico" width="32" height="32" data-i="${n}"></canvas>`;
function paintIcons(root = document) {
  root.querySelectorAll('canvas[data-i]').forEach(c => {
    const n = +c.dataset.i, g = c.getContext('2d');
    g.clearRect(0, 0, 32, 32); g.drawImage(img.items, (n % 10) * 32, Math.floor(n / 10) * 32, 32, 32, 0, 0, 32, 32);
  });
}
function ask(msg, yes, no) {
  const top = $('#panel').hidden ? 0 : $('#panel .box').scrollTop;
  panel('ยืนยัน', `<p>${msg}</p><div class="row"><button data-a="y">ตกลง</button><button data-a="n">ยกเลิก</button></div>`,
    a => { closePanel(); if (a === 'y') yes(); else if (no) no(); if (!$('#panel').hidden) $('#panel .box').scrollTop = top; });
}

// ---------- farming ----------
function spend(n) {
  if (legend('giant')) return true;
  if (S.en < n) { toast('เหนื่อยแล้ว กินผักหรือกลับไปนอนที่บ้าน'); return false; }
  S.en -= n; return true;
}
function play(anim, done) { P.anim = anim; P.t = 0; P.done = done; }
function front() {
  const [dx, dy] = DV[P.dir];
  return [Math.floor(S.x + dx * 0.8), Math.floor(S.y + dy * 0.8)];
}
function near(r, d = 1.3) {
  const cx = Math.max(r.x, Math.min(S.x, r.x + r.w)), cy = Math.max(r.y, Math.min(S.y, r.y + r.h));
  return Math.hypot(S.x - cx, S.y - cy) < d;
}
function rollLevel() {
  const lucky = hasSkill('luck');
  let r = Math.random(), lv = 0, acc = 0;
  for (let i = 0; i < 4; i++) { acc += lucky ? LEVELS[i].lp : LEVELS[i].p; if (r < acc) { lv = i; break; } }
  return legend('luck') ? Math.max(1, lv) : lv;
}
function footprint(x, y) { return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]; }

function actionFor() {
  if (build) return { label: build.mode === 'move' && !build.item ? 'หยิบ' : 'วาง', run: placeBuild };
  if (near(house())) return { label: 'บ้าน', run: openHouse };
  if (near(STALL)) return { label: 'ตลาด', run: openShop };
  if (near(TREE)) return { label: 'ต้นไม้แม่', run: openTree };
  const [x, y] = front(), k = key(x, y), rock = S.rocks[k];
  if (S.sparkle && hasSkill('moon') && Math.hypot(S.sparkle[0] + 0.5 - S.x, S.sparkle[1] + 0.5 - S.y) < 1.2) return { label: 'เก็บ', run: takeSparkle };
  if (rock) return { label: rock === 'ice' ? 'ละลาย' : 'ยก', run: () => clearRock(k, rock) };
  const b = buildAt(x, y);
  if (b && b.k === 'crate') return { label: 'ขาย', run: sellAll };
  const c = cellAt(x, y);
  if (ripe(c)) return { label: c.crop === 'pumpkin' && !c.awake ? 'ปลุก' : 'เก็บ', run: () => harvest(x, y) };
  if (c && c.crop) return c.w && !needsNight(c) ? { label: 'รดแล้ว', run: () => toast(cropInfo(c)) } : { label: 'รดน้ำ', run: () => doWater(x, y) };
  if (c) return { label: 'หว่าน', run: () => sow(x, y) };
  if (inPlot(x, y) && !b) return { label: 'พรวน', run: () => till(x, y) };
  return { label: '·', run: () => toast('พรวนดินได้เฉพาะในแปลง') };
}
// a moon carrot watered by day still needs an evening watering
const needsNight = c => CROPS[c.crop].night && !ripe(c) && !c.wetNight && !c.moonlit && !inGreenhouse() && evening();
function cropInfo(c) {
  const d = CROPS[c.crop];
  const lv = stageOf(c) >= 2 || legend('moon') ? ' · ระดับ' + LEVELS[c.lv].name : '';
  return `${d.name} โต ${Math.min(c.g, d.days)}/${d.days} วัน${lv}`;
}
function till(x, y) {
  if (!spend(4)) return;
  play('hoe', () => {
    const n = hasSkill('fire') ? Math.floor(3 * power()) : 1;
    const [dx, dy] = DV[P.dir];
    for (let i = 0; i < n; i++) {
      // side by side, across the way you are facing
      const off = i === 0 ? 0 : (i % 2 ? (i + 1) / 2 : -i / 2);
      const tx = x + Math.abs(dy) * off, ty = y + Math.abs(dx) * off;
      if (inPlot(tx, ty) && !S.cells[key(tx, ty)] && !buildAt(tx, ty) && !S.rocks[key(tx, ty)]) {
        S.cells[key(tx, ty)] = { w: legend('fire') }; puff(tx + 0.5, ty + 0.5, [0.6, 0.4, 0.2]);
      }
    }
  });
}
function sow(x, y) {
  if (!(S.seeds[seed] > 0)) return toast('เมล็ดหมด ซื้อได้ที่ตลาด');
  const d = CROPS[seed];
  if (d.big && !footprint(x, y).every(([a, b]) => { const c = S.cells[key(a, b)]; return c && !c.ref && !c.crop; }))
    return toast('ฟักทองต้องใช้ดินพรวนแล้ว 2×2 ช่อง (ช่องตรงหน้า ด้านขวา และด้านล่าง)');
  play('sow', () => {
    const k = key(x, y), c = S.cells[k];
    Object.assign(c, { crop: seed, g: 0, lv: rollLevel(), picks: 0 });
    if (d.big) for (const [a, b] of footprint(x, y).slice(1)) S.cells[key(a, b)] = { ref: k };
    S.seeds[seed]--; drawSeeds();
  });
}
function wet(x, y) { const c = cellAt(x, y); if (c && !c.w) { c.w = true; c.wetNight = evening(); puff(x + 0.5, y + 0.5, [0.35, 0.65, 1]); return true; } if (c && evening()) c.wetNight = true; return false; }
function doWater(x, y) {
  if (!hasSkill('dew') && !spend(2)) return;
  play('water', () => {
    wet(x, y);
    if (legend('dew')) for (let i = 0; i < MW; i++) wet(i, y);
    const c = cellAt(x, y);
    if (c && c.crop && CROPS[c.crop].night && !c.wetNight && !c.moonlit && !inGreenhouse()) toast('แครอทแสงจันทร์จะโตเมื่อรดน้ำตอนเย็นหรือกลางคืน (หลัง 17:00)', 4);
  });
}
function harvest(x, y) {
  const k = cellKey(x, y), c = S.cells[k], d = CROPS[c.crop];
  if (d.wake && !c.awake) {
    if (S.mana < d.wake) return toast('มานาไม่พอจะปลุกฟักทอง');
    S.mana -= d.wake; return play('cast', () => { c.awake = true; toast('ฟักทองตื่นแล้ว เก็บได้'); });
  }
  play('harvest', () => {
    const bk = c.crop + ':' + c.lv;
    S.bag[bk] = (S.bag[bk] || 0) + 1;
    toast(`ได้ ${d.name} ระดับ${LEVELS[c.lv].name}`);
    puff(x + 0.5, y + 0.5, LEVELS[c.lv].color || [1, 1, 0.7], 14);
    c.picks = (c.picks || 0) + 1;
    if (d.regrow && !(d.times && c.picks > d.times)) c.g = d.days - d.regrow;
    else {
      const [ax, ay] = k.split(',').map(Number);
      if (d.big) for (const [a, b] of footprint(ax, ay).slice(1)) S.cells[key(a, b)] = { w: false };
      S.cells[k] = { w: false };
    }
  });
}
function clearRock(k, kind) {
  if (kind === 'ice' && !hasSkill('fire')) return toast('หินน้ำแข็ง ต้องกินพริกเพลิง (สกิลมือเพลิง) ก่อน');
  if (kind === 'big' && !hasSkill('giant')) return toast('หินใหญ่เกินไป ต้องกินฟักทอง (สกิลพลังยักษ์) ก่อน');
  if (!spend(5)) return;
  play(kind === 'ice' ? 'cast' : 'harvest', () => {
    delete S.rocks[k]; const reward = kind === 'ice' ? 40 : 200; S.money += reward;
    toast(`ใต้หินมีเหรียญ ${reward}`);
  });
}
function takeSparkle() {
  if (S.sparkleDay === S.day) return;
  const ids = Object.keys(CROPS), id = ids[Math.floor(Math.random() * ids.length)];
  play('harvest', () => { S.seeds[id] = (S.seeds[id] || 0) + 3; S.sparkle = null; S.sparkleDay = S.day; toast(`เจอเมล็ด${CROPS[id].name} 3 เมล็ด`); drawSeeds(); });
}

// ---------- spells ----------
const inGreenhouse = () => S.builds.some(b => b.k === 'greenhouse');
function castSpell() {
  const s = SPELLS[spell], [x, y] = front(), c = cellAt(x, y);
  if (S.mana < s.mana) return toast('มานาไม่พอ นอนเพื่อฟื้น');
  if (spell === 'root' && !(c && c.crop && !ripe(c) && c.rooted !== S.day)) return toast('หันหน้าเข้าหาผักที่ยังไม่โต (วันละครั้งต่อต้น)');
  if (spell === 'moonlight' && !(c && c.crop === 'carrot')) return toast('ใช้กับแครอทแสงจันทร์ตรงหน้า');
  S.mana -= s.mana;
  play('cast', () => {
    if (spell === 'rain') for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { wet(x + dx, y + dy); puff(x + dx + 0.5, y + dy + 0.5, [0.4, 0.7, 1], 4); }
    if (spell === 'root') { c.g++; c.rooted = S.day; puff(x + 0.5, y + 0.5, [0.4, 1, 0.5], 16); }
    if (spell === 'moonlight') { c.moonlit = true; puff(x + 0.5, y + 0.5, [0.6, 0.8, 1], 16); }
  });
}
function chooseSpell() {
  panel('เลือกเวท', Object.entries(SPELLS).map(([id, s]) => `<div class="row"><div class="grow"><b>${s.name}</b> · มานา ${s.mana}
    <div class="note">${s.desc}${S.tree < s.stage ? ` · ปลดล็อกเมื่อฟื้นต้นไม้แม่ขั้นที่ ${s.stage}` : ''}</div></div>
    <button data-a="${id}" ${S.tree < s.stage ? 'disabled' : ''} class="${spell === id ? 'sel' : ''}">เลือก</button></div>`).join(''),
    a => { spell = a; closePanel(); spellLabel(); });
}
const spellLabel = () => { $('#bSpell').textContent = build ? 'หมุน' : SPELLS[spell].name; };

// ---------- eating, selling, shop ----------
const bagList = () => Object.entries(S.bag).filter(e => e[1] > 0).map(([k, n]) => { const [id, lv] = k.split(':'); return { k, id, lv: +lv, n }; });
const priceOf = it => Math.round(CROPS[it.id].sell * LEVELS[it.lv].price);
function eat(k) {
  const [id, l] = k.split(':'), lv = +l, d = CROPS[id], s = SKILLS[d.skill];
  const go = () => {
    S.bag[k]--;
    const secs = s.secs * LEVELS[lv].time * (S.house >= 1 ? 1.25 : 1);
    S.skill = { id: d.skill, lv, left: secs || null };
    S.en = Math.min(maxEn(), S.en + d.en);
    toast(`ได้สกิล ${s.name} (ระดับ${LEVELS[lv].name})`); openBag();
  };
  if (S.skill && S.skill.id !== d.skill) ask(`สกิล ${SKILLS[S.skill.id].name} จะหายไป แล้วได้ ${s.name} แทน`, go); else go();
}
function openBag() {
  const items = bagList();
  panel('กระเป๋า', `<p class="note">กินผักเพื่อฟื้นพลังงานและรับสกิล มีสกิลได้ครั้งละ 1 อย่าง</p>` + (items.map(it => {
    const d = CROPS[it.id], s = SKILLS[d.skill];
    return `<div class="row">${ico(d.icon)}<div class="grow"><b>${d.name}</b> ×${it.n} · ${LEVELS[it.lv].name}
      <div class="note">${s.name}: ${s.desc}${it.lv === 3 ? ' + ' + s.legend : ''} · ขายได้ ${priceOf(it)}</div></div>
      <button data-a="eat" data-v="${it.k}">กิน</button></div>`;
  }).join('') || '<p>ยังไม่มีผลผลิต</p>'), (a, v) => eat(v));
  paintIcons($('#pBody'));
}
// which of these would use up rare or legendary produce
function rareNote(items) {
  const n = items.filter(i => i.lv >= 2).reduce((a, i) => a + i.n, 0);
  return n ? ` (มีระดับหายากหรือตำนาน ${n} ชิ้น)` : '';
}
// the lowest levels first, up to the number needed
function pick(items, need) {
  return items.map(i => { const t = Math.min(need, i.n); need -= t; return { ...i, n: t }; }).filter(i => i.n > 0);
}
function sellAll(after) {
  let sum = 0;
  for (const it of bagList()) sum += priceOf(it) * it.n;
  if (!sum) return toast('ไม่มีผลผลิตให้ขาย');
  ask(`ขายผลผลิตทั้งหมด ได้ ${sum} เหรียญ${rareNote(bagList())}`, () => { S.bag = {}; S.money += sum; toast(`ได้ ${sum} เหรียญ`); save(); if (after) after(); }, after);
}
// one or all of a single kind; rare ones ask first
function sellItem(k, n) {
  const it = bagList().find(i => i.k === k); if (!it) return;
  const count = Math.min(n, it.n), sum = priceOf(it) * count;
  const go = () => { S.bag[k] -= count; S.money += sum; toast(`ขาย ${CROPS[it.id].name} ×${count} ได้ ${sum} เหรียญ`); save(); openShop(); };
  if (it.lv >= 2) ask(`ขาย ${CROPS[it.id].name} ระดับ${LEVELS[it.lv].name} ×${count} ได้ ${sum} เหรียญ`, go, openShop); else go();
}
function bagRows() {
  const items = bagList();
  if (!items.length) return '<p class="note">ยังไม่มีผลผลิตในกระเป๋า</p>';
  const total = items.reduce((a, i) => a + priceOf(i) * i.n, 0);
  return items.map(it => `<div class="row">${ico(CROPS[it.id].icon)}<div class="grow"><b>${CROPS[it.id].name}</b> ×${it.n} · ${LEVELS[it.lv].name}
    <div class="note">ชิ้นละ ${priceOf(it)} เหรียญ</div></div>
    <button data-a="sell1" data-v="${it.k}">ขาย 1</button>
    <button data-a="sellk" data-v="${it.k}">ขายหมด ${priceOf(it) * it.n}</button></div>`).join('') +
    `<div class="row"><div class="grow note">ขายทุกอย่างในกระเป๋า</div><button data-a="sell">ขายทั้งหมด ${total}</button></div>`;
}
function newOrder() {
  const ids = S.day < 4 ? ['morning', 'kale'] : Object.keys(CROPS);
  const id = ids[Math.floor(Math.random() * ids.length)], n = id === 'pumpkin' ? 1 : 2 + Math.floor(Math.random() * 3);
  S.order = { id, n, pay: Math.round(CROPS[id].sell * n * 1.8), done: false };
}
function openShop() {
  if (!S.order) newOrder();
  const o = S.order, have = bagList().filter(i => i.id === o.id).reduce((a, i) => a + i.n, 0);
  let html = `<h3>คำสั่งซื้อวันนี้</h3><div class="row">${ico(CROPS[o.id].icon)}<div class="grow">${CROPS[o.id].name} ×${o.n} ได้ ${o.pay} เหรียญ
    <div class="note">มี ${have}</div></div><button data-a="order" ${o.done || have < o.n ? 'disabled' : ''}>${o.done ? 'ส่งแล้ว' : 'ส่งของ'}</button></div>
    <h3>ของในกระเป๋า (ขายผลผลิต)</h3>${bagRows()}<h3>เมล็ดพันธุ์</h3>`;
  html += Object.entries(CROPS).map(([id, d]) => `<div class="row">${ico(d.icon)}<div class="grow">${d.name}
    <div class="note">${d.days} วัน · เมล็ด ${d.seed} · ขาย ${d.sell} · มี ${S.seeds[id] || 0}</div></div>
    <button data-a="buy" data-v="${id}" ${S.money < d.seed ? 'disabled' : ''}>ซื้อ 1</button>
    <button data-a="buy5" data-v="${id}" ${S.money < d.seed * 5 ? 'disabled' : ''}>ซื้อ 5</button></div>`).join('');
  const nx = PLOTS[S.plot + 1];
  if (nx) html += `<h3>ขยายแปลง</h3><div class="row"><div class="grow">เป็น ${nx.size}×${nx.size} ช่อง</div><button data-a="plot" ${S.money < nx.cost ? 'disabled' : ''}>${nx.cost}</button></div>`;
  panel(`ตลาดหมู่บ้าน · ${S.money} เหรียญ`, html, (a, v) => {
    if (a === 'buy' || a === 'buy5') { const n = a === 'buy' ? 1 : 5; S.money -= CROPS[v].seed * n; S.seeds[v] = (S.seeds[v] || 0) + n; drawSeeds(); openShop(); }
    if (a === 'sell') sellAll(openShop);
    if (a === 'sell1') sellItem(v, 1);
    if (a === 'sellk') sellItem(v, Infinity);
    if (a === 'order') {
      const use = pick(bagList().filter(i => i.id === o.id).sort((p, q) => p.lv - q.lv), o.n);
      const go = () => { for (const it of use) S.bag[it.k] -= it.n; o.done = true; S.money += o.pay; save(); openShop(); };
      if (rareNote(use)) ask(`ส่งของตามคำสั่งซื้อ${rareNote(use)}`, go, openShop); else go();
    }
    if (a === 'plot') {
      const h = house(), end = [PLOT_X + nx.size, PLOT_Y + nx.size];
      if (h.x < end[0] && h.x + h.w > PLOT_X && h.y < end[1] && h.y + h.h > PLOT_Y) { closePanel(); return toast('บ้านขวางแปลงใหม่อยู่ ย้ายบ้านก่อน'); }
      S.money -= nx.cost; S.plot++;
      // whatever stood on the new ground moves out of the way
      for (const k of Object.keys(S.rocks)) { const [x, y] = k.split(',').map(Number); if (inPlot(x, y)) delete S.rocks[k]; }
      S.builds = S.builds.filter(b => { if (BUILDS[b.k].fixed) return true; const d = rectOf(b); for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) if (d.w * d.h > 1 && inPlot(b.x + i, b.y + j)) { S.store[b.k] = (S.store[b.k] || 0) + 1; return false; } return true; });
      openShop();
    }
  });
  paintIcons($('#pBody'));
}
function openTree() {
  const need = TREE_NEED[S.tree];
  panel('ต้นไม้แม่', need ? `<p>ต้นไม้ยังอ่อนแรง ส่งผลผลิตเพื่อฟื้น: ${S.given}/${need}</p>
    <p class="note">ขั้นต่อไปปลดล็อกเวท ${S.tree === 0 ? SPELLS.root.name : SPELLS.moonlight.name}</p>
    <div class="row"><button data-a="give">ส่งผลผลิตทั้งหมดที่มี (ระดับต่ำก่อน)</button></div>`
    : '<p>ต้นไม้แม่ตื่นเต็มที่แล้ว หมอกเวทกลับมาปกคลุมเกาะ ขอบคุณนะ นักปลูก</p>', () => {
    const use = pick(bagList().sort((p, q) => p.lv - q.lv || priceOf(p) - priceOf(q)), need - S.given);
    const gave = use.reduce((a, i) => a + i.n, 0);
    if (!gave) return toast('ยังไม่มีผลผลิต');
    const go = () => {
      for (const it of use) S.bag[it.k] -= it.n;
      S.given += gave;
      if (S.given >= need) { S.tree++; S.given = 0; toast(S.tree === 2 ? 'ต้นไม้แม่ตื่นแล้ว!' : 'ต้นไม้แม่เริ่มมีแรง ได้เวทใหม่', 4); }
      save(); openTree();
    };
    if (rareNote(use)) ask(`ส่งให้ต้นไม้แม่${rareNote(use)}`, go, openTree); else go();
  });
}
function openHouse() {
  const nx = HOUSES[S.house + 1];
  let html = `<p>${HOUSES[S.house].name}</p><div class="row"><div class="grow">เข้านอน จบวัน ฟื้นพลังงานและมานา</div><button data-a="sleep">นอน</button></div>`;
  if (nx) html += `<div class="row"><div class="grow">อัปเกรดเป็น ${nx.name}<div class="note">${nx.perk}</div></div><button data-a="up" ${S.money < nx.cost ? 'disabled' : ''}>${nx.cost}</button></div>`;
  if (S.house >= 3) html += `<div class="row"><div class="grow">ห้องเพาะ: สุ่มระดับต้นที่ใกล้บ้านที่สุดใหม่ (ระดับธรรมดา)</div><button data-a="roll" ${S.rerolled === S.day ? 'disabled' : ''}>สุ่ม</button></div>`;
  panel('บ้าน', html, a => {
    if (a === 'sleep') { closePanel(); sleep(); }
    if (a === 'up') { S.money -= nx.cost; S.house++; openHouse(); toast(`บ้านเป็น${nx.name}แล้ว`); }
    if (a === 'roll') {
      const h = house(), far = k => { const [x, y] = k.split(',').map(Number); return Math.hypot(x + 0.5 - h.x - h.w / 2, y + 0.5 - h.y - h.h / 2); };
      const c = Object.entries(S.cells).filter(([, c]) => c.crop && c.lv === 0 && !ripe(c)).sort((p, q) => far(p[0]) - far(q[0])).map(e => e[1])[0];
      if (!c) return toast('ไม่มีต้นระดับธรรมดาให้สุ่ม');
      c.lv = rollLevel(); S.rerolled = S.day; toast(`${CROPS[c.crop].name}: ระดับ${LEVELS[c.lv].name}`); openHouse();
    }
  });
}
function sleep(forced) {
  if (build) endBuild();
  const carrotOk = c => c.wetNight || c.moonlit || inGreenhouse();
  let grown = 0;
  for (const c of Object.values(S.cells)) {
    if (!c.crop) { c.w = false; continue; }
    const d = CROPS[c.crop];
    if (c.w && c.g < d.days && (!d.night || carrotOk(c))) { c.g++; grown++; }
    c.w = false; c.wetNight = false;
  }
  S.day++; S.time = 0; S.mana = maxMana(); S.skill = null; S.en = forced ? 60 : 100;
  // morning helpers: jade kale waters its neighbours, fairy shrines water around themselves
  for (const [k, c] of Object.entries(S.cells)) if (c.crop === 'kale' && c.g > 0) {
    const [x, y] = k.split(',').map(Number); for (const [dx, dy] of Object.values(DV)) wet(x + dx, y + dy);
  }
  for (const b of S.builds) if (b.k === 'shrine') for (let y = b.y - 2; y < b.y + 3; y++) for (let x = b.x - 2; x < b.x + 3; x++) wet(x, y);
  fx = []; newOrder(); S.sparkle = null; wakeUp(); P.dir = 'south';
  save();
  toast(`${forced ? 'ดึกเกินไป เผลอหลับ · ' : ''}วันที่ ${S.day} · ผักโตขึ้น ${grown} ต้น`, 3.5);
}

// ---------- building ----------
// the free tile beside the house, the front first
function wakeUp() {
  const h = house(), spots = [];
  for (let x = h.x; x < h.x + h.w; x++) spots.push([x, h.y + h.h]);
  for (let y = h.y; y < h.y + h.h; y++) spots.push([h.x - 1, y], [h.x + h.w, y]);
  for (let x = h.x; x < h.x + h.w; x++) spots.push([x, h.y - 1]);
  const s = spots.find(([x, y]) => !solid(x, y)) || [8, 9];
  S.x = s[0] + 0.5; S.y = s[1] + 0.5;
}
function turn() {
  if (!build || !build.item) return toast(build && build.mode === 'move' ? 'หยิบของก่อน แล้วค่อยหมุน' : 'เลือกของก่อน');
  if (!BUILDS[build.item].turns) return toast(BUILDS[build.item].name + ' มองได้ด้านเดียว');
  build.r = ((build.r || 0) + 1) % 4;
}
function openBuild() {
  let html = `<div class="row"><button data-a="move">ย้ายของที่วางแล้ว</button><button data-a="pick">เก็บเข้าโกดัง</button></div><h3>สร้าง</h3>`;
  html += Object.entries(BUILDS).filter(([, d]) => !d.fixed).map(([k, d]) => `<div class="row"><div class="grow">${d.name} (${d.w}×${d.h})<div class="note">${d.desc || ''}</div></div>
    <button data-a="buy" data-v="${k}" ${S.money < d.cost ? 'disabled' : ''}>${d.cost}</button></div>`).join('');
  const st = Object.entries(S.store).filter(e => e[1] > 0);
  if (st.length) html += '<h3>โกดัง</h3>' + st.map(([k, n]) => `<div class="row"><div class="grow">${BUILDS[k].name} ×${n}</div>
    <button data-a="place" data-v="${k}">วาง</button><button data-a="sellb" data-v="${k}">ขาย ${Math.floor(BUILDS[k].cost / 2)}</button></div>`).join('');
  panel('โหมดจัดสวน', html, (a, v) => {
    if (a === 'sellb') { S.store[v]--; S.money += Math.floor(BUILDS[v].cost / 2); return openBuild(); }
    closePanel();
    build = a === 'buy' ? { mode: 'buy', item: v } : a === 'place' ? { mode: 'store', item: v } : { mode: a, item: null };
    $('#menu [data-open=build]').textContent = 'เลิกจัด';
    spellLabel();
    toast(a === 'move' ? 'หันหน้าเข้าหาของหรือบ้าน กด "หยิบ" แล้วกด "หมุน" ได้' : a === 'pick' ? 'หันหน้าเข้าหาของ แล้วกด "วาง" เพื่อเก็บ' : 'เดินไปเลือกจุด กรอบเขียววางได้ กด "หมุน" เปลี่ยนทิศ', 3.5);
  });
}
function endBuild() {
  if (build && build.mode === 'move' && build.from) S.builds.push(build.from);
  build = null; $('#menu [data-open=build]').textContent = 'จัดสวน'; spellLabel();
}
function ghost() {
  const [w, h] = dims(build.item, build.r || 0), [fx_, fy] = front(), [dx, dy] = DV[P.dir];
  return { x: dx < 0 ? fx_ - w + 1 : fx_, y: dy < 0 ? fy - h + 1 : fy, w, h };
}
function canPlace(r) {
  // the player's whole body, not just the tile under their feet
  if (build.item !== 'path' && S.x + 0.25 >= r.x && S.x - 0.25 < r.x + r.w && S.y + 0.15 >= r.y && S.y - 0.1 < r.y + r.h) return null;
  const under = new Set();
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    if (x < 0 || y < 0 || x >= MW || y >= MH || water(x, y) || S.rocks[key(x, y)]) return null;
    if (inRect(x, y, STALL) || inRect(x, y, TREE)) return null;
    if (cellAt(x, y) && cellAt(x, y).crop) return null;
    const b = buildAt(x, y); if (b) { if (b.k === 'house') return null; under.add(b); }
  }
  return [...under];
}
function placeBuild() {
  const [x, y] = front(), there = buildAt(x, y);
  if (!build.item) {
    if (!there) return toast('ตรงหน้าไม่มีของ');
    if (build.mode === 'pick' && BUILDS[there.k].fixed) return toast('บ้านย้ายและหมุนได้ แต่เก็บเข้าโกดังไม่ได้');
    S.builds.splice(S.builds.indexOf(there), 1);
    if (build.mode === 'pick') { S.store[there.k] = (S.store[there.k] || 0) + 1; return toast('เก็บเข้าโกดังแล้ว'); }
    build.item = there.k; build.from = there; build.r = there.r || 0; return;
  }
  const r = ghost(), under = canPlace(r);
  if (!under) return toast('วางตรงนี้ไม่ได้');
  const d = BUILDS[build.item];
  const go = () => {
    if (build.mode === 'buy') { if (S.money < d.cost) return toast('เงินไม่พอ'); S.money -= d.cost; }
    if (build.mode === 'store') { if (!(S.store[build.item] > 0)) return endBuild(); S.store[build.item]--; }
    for (const b of under) { S.builds.splice(S.builds.indexOf(b), 1); S.store[b.k] = (S.store[b.k] || 0) + 1; }
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) delete S.cells[key(r.x + i, r.y + j)];
    S.builds.push({ k: build.item, x: r.x, y: r.y, r: build.r || 0 });
    if (build.mode === 'move') { build.item = null; build.from = null; }
    else if (build.mode === 'store' && !(S.store[build.item] > 0)) endBuild();
  };
  if (under.length) ask(`วางทับ ${under.map(b => BUILDS[b.k].name).join(', ')} ของเดิมจะเข้าโกดัง`, go); else go();
}

// ---------- ground ----------
const ground = document.createElement('canvas'); ground.width = MW * 32; ground.height = MH * 32;
let plainGrass = null;
function makePlainGrass() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.drawImage(img.tiles_grass, 15 * 32, 0, 32, 32, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32), a = d.data, count = {};
  for (let i = 0; i < a.length; i += 4) { const k = a[i] + ',' + a[i + 1] + ',' + a[i + 2]; count[k] = (count[k] || 0) + 1; }
  const base = Object.entries(count).sort((p, q) => q[1] - p[1])[0][0].split(',').map(Number);
  for (let i = 0; i < a.length; i += 4) {
    const flower = a[i] > a[i + 1] * 0.95 || a[i + 2] > a[i + 1] * 0.95;   // anything that is not green
    if (flower) [a[i], a[i + 1], a[i + 2]] = base;
  }
  g.putImageData(d, 0, 0);
  return c;
}
let groundTex = null, groundSig = '';
function paintGround() {
  const sig = S.plot + '|' + Object.entries(S.cells).map(([k, c]) => k + (c.w ? 'w' : '') + (c.ref ? 'r' + (S.cells[c.ref].w ? 'w' : '') : '')).join(';');
  if (sig === groundSig) return;
  groundSig = sig;
  const g = ground.getContext('2d');
  const corner = (x, y) => water(x - 1, y - 1) || water(x, y - 1) || water(x - 1, y) || water(x, y) ? 0 : 1;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const m = corner(x, y) | corner(x + 1, y) << 1 | corner(x, y + 1) << 2 | corner(x + 1, y + 1) << 3;
    if (m !== 15) g.drawImage(img.tiles_water, m * 32, 0, 32, 32, x * 32, y * 32, 32, 32);
    else if ((x * 7 + y * 13 + x * y) % 11 === 0) g.drawImage(img.tiles_grass, 15 * 32, 0, 32, 32, x * 32, y * 32, 32, 32);
    else g.drawImage(plainGrass, x * 32, y * 32);
    const c = S.cells[key(x, y)];
    if (c) {
      g.drawImage(img.tiles_grass, 0, 0, 32, 32, x * 32 + 1, y * 32 + 1, 30, 30);
      if (cellAt(x, y).w) { g.fillStyle = 'rgba(20,40,110,.38)'; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); }
    }
  }
  const n = plotSize() * 32;
  g.strokeStyle = 'rgba(255,235,170,.55)'; g.lineWidth = 2; g.setLineDash([6, 5]);
  g.strokeRect(PLOT_X * 32 - 1, PLOT_Y * 32 - 1, n + 2, n + 2); g.setLineDash([]);
  if (!groundTex) groundTex = R.texture(ground); else R.update(groundTex, ground);
}

// ---------- drawing ----------
function puff(x, z, c, n = 8) { for (let i = 0; i < n; i++) fx.push({ x: x + (Math.random() - 0.5) * 0.7, y: 0.1, z: z + (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random(), t: 0.9, c }); }
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function daylight() {
  const h = 6 + S.time / DAY_SECONDS * 20;    // 6..26
  const keys = [[6, [0.95, 0.82, 0.78], [0.78, 0.74, 0.86]], [9, [1.06, 1.04, 1], [0.6, 0.78, 0.95]], [16, [1.06, 1, 0.94], [0.62, 0.76, 0.92]],
    [18.5, [1, 0.68, 0.52], [0.85, 0.55, 0.52]], [20.5, [0.36, 0.4, 0.66], [0.1, 0.13, 0.3]], [26, [0.3, 0.34, 0.6], [0.05, 0.07, 0.2]]];
  let i = 0; while (i < keys.length - 2 && h > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  let amb = lerp(a[1], b[1], t); const night = Math.max(0, Math.min(1, (h - 18) / 2.5));
  if (hasSkill('moon')) amb = lerp(amb, [0.85, 0.9, 1], night * 0.75);
  return { amb, sky: lerp(a[2], b[2], t), night };
}
const art = (name, x, z, scale = 1, o) => R.sprite(tex[name], x, z, img[name].width / 32 * scale, img[name].height / 32 * scale, o);
const turned = (name, r) => r && img[name + '_' + r] ? name + '_' + r : name;
const houseArt = () => 'house' + (S.house + 1);
const houseScale = () => Math.min(1.1, 120 / img[houseArt()].width);
const itemUV = n => { const c = n % 10, r = Math.floor(n / 10); return [c / 10, r / 3, (c + 1) / 10, (r + 1) / 3]; };
const item = (n, x, z, s, o = {}) => R.sprite(tex.items, x, z, s, s, { ay: 0.9, uv: itemUV(n), ...o });

// Fences are drawn from posts and rails so that they really turn: r even runs
// left-right, r odd runs front-back. A neighbour pointing at this tile joins it.
const WOOD = [0.66, 0.45, 0.25, 1], WOOD_TOP = [0.8, 0.6, 0.36, 1], WOOD_DARK = [0.34, 0.21, 0.12, 1];
function drawFence(x, y, r) {
  const across = (r || 0) % 2 === 0, cx = x + 0.5, cz = y + 0.5;
  const joins = (dx, dy) => S.builds.some(b => b.k === 'fence' && b.x === x + dx && b.y === y + dy && ((b.r || 0) % 2 === 0) === (dy === 0));
  const join = { w: joins(-1, 0), e: joins(1, 0), n: joins(0, -1), s: joins(0, 1) };
  const arm = { w: across || join.w, e: across || join.e, n: !across || join.n, s: !across || join.s };
  // a corner: drop the loose end that would stick out past the other run
  const [a, b, c, d] = across ? ['w', 'e', 'n', 's'] : ['n', 's', 'w', 'e'];
  if (join[c] || join[d]) { if (join[a] && !join[b]) arm[b] = false; if (join[b] && !join[a]) arm[a] = false; }
  const post = (px, pz) => {
    R.sprite(R.white, px, pz + 0.01, 0.2, 0.72, { col: WOOD_DARK });
    R.sprite(R.white, px, pz + 0.02, 0.13, 0.68, { col: WOOD });
    R.floor(R.white, px - 0.09, pz - 0.29, 0.18, 0.11, [0, 0, 1, 1], WOOD_TOP, 0.73);
  };
  for (const h of [0.24, 0.48]) {
    for (const [on, from] of [[arm.w, x], [arm.e, cx]]) if (on) {
      R.sprite(R.white, from + 0.25, cz, 0.5, 0.1, { lift: h, col: WOOD });
      R.floor(R.white, from, cz - 0.1, 0.5, 0.07, [0, 0, 1, 1], WOOD_TOP, h + 0.1);
    }
    for (const [on, from] of [[arm.n, y], [arm.s, cz]]) if (on) R.floor(R.white, cx - 0.06, from - h * 0.3, 0.12, 0.5, [0, 0, 1, 1], h > 0.3 ? WOOD_TOP : WOOD, h + 0.06);
  }
  post(cx, cz);
  if (arm.w) post(x + 0.08, cz);
  if (arm.e) post(x + 0.92, cz);
  if (arm.n) post(cx, y + 0.08);
  if (arm.s) post(cx, y + 0.92);
}
function drawPlayer() {
  const c = CHARS[S.who], t = tex.player, cols = 8, rows = 25;
  let col = DIRS.indexOf(P.dir), row = 24;
  if (P.anim) { row = ANIMS.indexOf(P.anim) * 4 + DIRS.indexOf(P.dir); col = Math.min(7, Math.floor(P.t * 13)); }
  else if (P.moving) { row = DIRS.indexOf(P.dir); col = Math.floor(P.t * 11) % 8; }
  const s = 1 / 40;
  R.sprite(tex.shadow, S.x, S.y + 0.14, 0.8, 0.22, { ay: 0.8, col: [0, 0, 0, 0.6] });
  R.sprite(t, S.x, S.y, c.w * s, c.h * s, { ax: c.ax, ay: c.ay, uv: [col / cols, row / rows, (col + 1) / cols, (row + 1) / rows] });
}
function frame(dt, now) {
  const d = daylight(), lights = [];
  R.camera(Math.max(6, Math.min(MW - 6, S.x)), Math.max(5.5, Math.min(MH - 3.5, S.y - 0.3)));
  R.begin();
  paintGround();
  R.floor(groundTex, 0, 0, MW, MH);
  // the island's edge: rock below the grass, so it reads as floating
  R.floor(R.white, 0, MH, MW, 0.7, [0, 0, 1, 1], [0.34, 0.24, 0.2, 1], -0.35);
  R.floor(R.white, 0.6, MH + 0.7, MW - 1.2, 0.8, [0, 0, 1, 1], [0.22, 0.16, 0.18, 1], -0.9);
  for (const b of S.builds) if (BUILDS[b.k].flat) R.floor(tex.path, b.x, b.y, 1, 1, [0, 0, 1, 1], [1, 1, 1, 1], 0.01);

  const he = S.builds.find(b => b.k === 'house'), h = house();
  if (he) art(turned(houseArt(), he.r), h.x + h.w / 2, h.y + h.h, houseScale());
  lights.push({ x: h.x + h.w / 2, y: 0.8, z: h.y + h.h + 0.4, r: 4, c: [1.1 * d.night, 0.75 * d.night, 0.35 * d.night] });
  art('stall', STALL.x + 1.5, STALL.y + 2, 1.1);
  const ts = 0.62 + S.tree * 0.12;
  art('tree2', TREE.x + 1.5, TREE.y + 2, ts, { col: S.tree ? [1, 1, 1, 1] : [0.85, 0.8, 0.72, 1] });
  if (S.tree) for (let i = 0; i < 6 * S.tree; i++) {
    const a = now * 0.3 + i * 2.4; R.glow(TREE.x + 1.5 + Math.cos(a) * 1.6, 2 + Math.sin(a * 1.7) * 0.8, TREE.y + 1.9 + Math.sin(a) * 0.3, 0.3, [0.3, 1, 0.85], 0.7);
  }
  lights.push({ x: TREE.x + 1.5, y: 2, z: TREE.y + 2.5, r: 4 + S.tree, c: [0.15 * S.tree * d.night, 0.7 * S.tree * d.night, 0.6 * S.tree * d.night] });

  for (const [k, r] of Object.entries(S.rocks)) { const [x, y] = k.split(',').map(Number); art(r === 'ice' ? 'icerock' : 'boulder', x + 0.5, y + 0.85, r === 'ice' ? 1.1 : 1.2); }
  for (const b of S.builds) {
    const def = BUILDS[b.k]; if (def.flat || def.fixed) continue;
    if (b.k === 'fence') { drawFence(b.x, b.y, b.r); continue; }
    const q = rectOf(b), x = q.x + q.w / 2, z = q.y + q.h - 0.1;
    art(turned(def.img, b.r), x, z, def.scale || 1);
    if (def.light) { R.glow(x, def.img === 'lantern' ? 1 : 1.5, z + 0.05, 1.1, def.light, 0.25 + 0.55 * d.night);
      lights.push({ x, y: 1, z: z + 0.4, r: 4, c: def.light.map(v => v * d.night) }); }
  }
  for (const [k, c] of Object.entries(S.cells)) {
    if (!c.crop) continue;
    const [x, y] = k.split(',').map(Number), def = CROPS[c.crop], st = stageOf(c);
    const cx = x + (def.big ? 1 : 0.5), cz = y + (def.big ? 1.8 : 0.82);
    item(def.stages[st], cx, cz, def.big ? 1.7 : 0.95);
    if (st >= 2 || legend('moon')) {
      const lc = LEVELS[c.lv].color;
      if (lc) { R.glow(cx, 0.35, cz + 0.05, def.big ? 2 : 1.1, lc, 0.35 + 0.15 * Math.sin(now * 3 + x));
        if (Math.random() < dt * c.lv) puff(cx, cz - 0.2, lc, 1); }
    }
    if (def.glow && st === 3) {
      R.glow(cx, 0.45, cz + 0.06, 0.8, def.glow, 0.15 + 0.45 * d.night);
      if (d.night > 0.3 && lights.length < 11) lights.push({ x: cx, y: 0.6, z: cz, r: 2, c: def.glow.map(v => v * d.night * 0.7) });
    }
    if (st === 3) R.glow(cx + Math.sin(now * 2 + y) * 0.2, 1.05 + Math.sin(now * 4 + x) * 0.08, cz, 0.18, [1, 1, 0.7], 0.9);
  }
  if (S.sparkle && hasSkill('moon')) { R.glow(S.sparkle[0] + 0.5, 0.4, S.sparkle[1] + 0.5, 0.9 + 0.2 * Math.sin(now * 5), [0.7, 0.9, 1]); }

  if (build) {
    if (build.item) {
      const r = ghost(), ok = canPlace(r);
      R.floor(R.white, r.x, r.y, r.w, r.h, [0, 0, 1, 1], ok ? [0.3, 1, 0.4, 1] : [1, 0.3, 0.3, 1], 0.015);
      const def = BUILDS[build.item], isHouse = build.item === 'house';
      if (build.item === 'fence') drawFence(r.x, r.y, build.r);
      else if (!def.flat) art(turned(isHouse ? houseArt() : def.img, build.r), r.x + r.w / 2, r.y + r.h - 0.1, isHouse ? houseScale() : def.scale || 1, { col: [1, 1, 1, 0.8] });
    }
  } else {
    const [x, y] = front();
    for (const [a, b, w, h] of [[x, y, 1, 0.06], [x, y + 0.94, 1, 0.06], [x, y, 0.06, 1], [x + 0.94, y, 0.06, 1]])
      R.floor(R.white, a, b, w, h, [0, 0, 1, 1], [1, 0.95, 0.6, 1], 0.012);
  }

  drawPlayer();
  // the familiar spirit drifts behind you
  const sx = S.x - 0.75 + Math.sin(now * 1.3) * 0.15, sy = 0.8 + Math.sin(now * 2.6) * 0.12;
  item(25, sx, S.y - 0.15, 0.6, { lift: sy });
  R.glow(sx, sy + 0.3, S.y - 0.1, 1, [0.4, 0.7, 1], 0.3 + 0.3 * d.night);
  lights.push({ x: sx, y: 1, z: S.y + 0.2, r: 3, c: [0.25 * d.night, 0.45 * d.night, 0.7 * d.night] });

  // drifting motes of mist
  while (motes.length < 40) motes.push({ x: S.x + (Math.random() - 0.5) * 18, y: Math.random() * 2.5, z: S.y + (Math.random() - 0.6) * 12, p: Math.random() * 7 });
  for (const m of motes) {
    m.x += dt * 0.15; if (Math.abs(m.x - S.x) > 10) m.x = S.x - 9; if (Math.abs(m.z - S.y) > 9) m.z = S.y - 7 + Math.random() * 10;
    R.glow(m.x, m.y + Math.sin(now + m.p) * 0.3, m.z, 0.14, d.night > 0.5 ? [0.5, 1, 0.8] : [1, 1, 0.9], 0.25 + 0.35 * Math.abs(Math.sin(now * 1.5 + m.p)));
  }
  for (const p of fx) { p.t -= dt; p.y += p.vy * dt; R.glow(p.x, p.y, p.z, 0.22, p.c, Math.max(0, p.t)); }
  fx = fx.filter(p => p.t > 0);

  R.end({ amb: S.opt.hd ? d.amb : d.amb.map(v => Math.max(v, 0.75)), sky: d.sky, lights: S.opt.hd ? lights : [] });
  labels();
}
function labels() {
  const list = [[house(), HOUSES[S.house].name, 3.2], [STALL, 'ตลาด', 3], [TREE, 'ต้นไม้แม่', 3.4]];
  const el = $('#labels');
  if (el.children.length !== 4) el.innerHTML = '<span></span><span></span><span></span><span></span>';
  list.forEach(([r, t, h], i) => { const [x, y] = R.project(r.x + r.w / 2, h, r.y + r.h - 0.8); const e = el.children[i]; e.textContent = t; e.style.left = x + 'px'; e.style.top = Math.max(96, y) + 'px'; });
  const [x, y] = R.project(S.x, 2.1, S.y - 0.3); const me = el.children[3]; me.textContent = S.name; me.style.left = x + 'px'; me.style.top = y + 'px';
}

// ---------- input ----------
const keys = new Set(); let joy = [0, 0];
addEventListener('keydown', e => {
  if (!running || e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  if (k === 'escape') { closePanel(); if (build) endBuild(); }
  if (!$('#panel').hidden) return;
  keys.add(k);
  if (e.repeat) return;
  if (k === ' ' || k === 'e') act();
  if (k === 'q') castSpell();
  if (k === 'r') { if (build) turn(); else chooseSpell(); }
  if (k === 'b') openBag();
  const n = Number(k); if (n >= 1 && n <= 6) { seed = Object.keys(CROPS)[n - 1]; drawSeeds(); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
{
  const j = $('#joy'), knob = $('#knob');
  const move = e => {
    const r = j.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    joy = [x, y]; knob.style.transform = `translate(${x * 36}px,${y * 36}px)`;
  };
  const up = () => { joy = [0, 0]; knob.style.transform = ''; };
  j.onpointerdown = e => { j.setPointerCapture(e.pointerId); move(e); };
  j.onpointermove = e => { if (j.hasPointerCapture(e.pointerId)) move(e); };
  j.onpointerup = j.onpointercancel = up;
}
function act() { if (!P.anim && $('#panel').hidden) actionFor().run(); }
$('#bAct').onpointerdown = e => { e.preventDefault(); act(); };
let spellHold = null;
$('#bSpell').onpointerdown = () => { if (build) return turn(); spellHold = setTimeout(() => { spellHold = null; chooseSpell(); }, 450); };
$('#bSpell').onpointerup = () => { if (spellHold) { clearTimeout(spellHold); spellHold = null; if (!P.anim) castSpell(); } };
$('#bSpell').oncontextmenu = e => { e.preventDefault(); clearTimeout(spellHold); spellHold = null; if (!build) chooseSpell(); };
$('#pClose').onclick = closePanel;
$('#menu').onclick = e => {
  const o = e.target.dataset.open;
  if (o === 'bag') openBag();
  if (o === 'build') { if (build) endBuild(); else openBuild(); }
  if (o === 'help') panel('วิธีเล่น', `<p>พรวนดิน → หว่าน → รดน้ำ → นอน → เก็บเกี่ยว → กินเอาสกิล หรือขายเอาเงิน</p>
    <h3>ปุ่ม</h3><p>โหมดจัดสวน: ปุ่มหมุน (คอมกด R) เปลี่ยนทิศของและบ้าน<br>คอม: WASD หรือลูกศรเดิน · Space ทำ · Q ร่ายเวท · R เลือกเวท · B กระเป๋า · 1–6 เลือกเมล็ด<br>มือถือ: จอยซ้ายเดิน · กดค้างปุ่มเวทเพื่อเลือกเวท</p>
    <h3>น่ารู้</h3><p>ผักไม่โตถ้าไม่รดน้ำ แต่ไม่ตาย · แครอทแสงจันทร์ต้องรดหลัง 17:00 · ระดับผักสุ่มตอนหว่าน ออร่าเห็นตอนใกล้โต · หินน้ำแข็งและหินใหญ่มีเหรียญซ่อนอยู่</p>`);
  if (o === 'opt') panel('ตั้งค่า', `<div class="row"><div class="grow">ภาพ HD-2D (แสงและเบลอ)</div><button data-a="hd">${S.opt.hd ? 'เปิดอยู่' : 'ปิดอยู่'}</button></div>
    <div class="row"><div class="grow">สำรองเซฟเป็นไฟล์</div><button data-a="exp">บันทึก</button><button data-a="imp">โหลด</button></div>
    <div class="row"><div class="grow">เวอร์ชัน v${CURRENT}</div><button data-a="news">มีอะไรใหม่</button></div>
    <div class="row"><div class="grow">ออกไปหน้าแรก</div><button data-a="title">ออก</button></div>`, a => {
    if (a === 'hd') { S.opt.hd = !S.opt.hd; document.body.classList.toggle('flat', !S.opt.hd); closePanel(); }
    if (a === 'exp') { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([snapshot()], { type: 'application/json' })); l.download = 'sky-farm-save.json'; l.click(); }
    if (a === 'imp') {
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.json';
      f.onchange = async () => { try { const s = JSON.parse(await f.files[0].text()); if (!s.cells || !s.seeds || !CHARS[s.who]) throw 0; localStorage.setItem(SAVE, JSON.stringify(s)); running = false; location.reload(); } catch { toast('ไฟล์เซฟไม่ถูกต้อง'); closePanel(); } };
      f.click();
    }
    if (a === 'news') openPatches();
    if (a === 'title') { save(); running = false; location.reload(); }
  });
};
function drawSeeds() {
  const el = $('#seeds');
  el.innerHTML = Object.entries(CROPS).map(([id, d]) => `<button data-s="${id}" class="${seed === id ? 'sel' : ''}" title="${d.name}">${ico(d.icon)}<small>${S.seeds[id] || 0}</small></button>`).join('');
  paintIcons(el);
  el.querySelectorAll('button').forEach(b => b.onclick = () => { seed = b.dataset.s; drawSeeds(); toast(CROPS[seed].name, 1.2); });
}
function hud() {
  const h = hour();
  $('#hDay').textContent = `วันที่ ${S.day} · ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`;
  $('#hMoney').textContent = `${S.money} เหรียญ`;
  $('#bEn').style.width = S.en / maxEn() * 100 + '%'; $('#tEn').textContent = 'แรง ' + Math.round(S.en);
  $('#bMana').style.width = S.mana / maxMana() * 100 + '%'; $('#tMana').textContent = 'มานา ' + Math.round(S.mana);
  const sk = $('#skill'); sk.hidden = !S.skill;
  if (S.skill) { const l = S.skill.left; sk.textContent = `${SKILLS[S.skill.id].name} · ${LEVELS[S.skill.lv].name}` + (l === null ? ' · ถึงเข้านอน' : ` · ${Math.floor(l / 60)}:${String(Math.floor(l % 60)).padStart(2, '0')}`); }
  $('#bAct').textContent = actionFor().label;
}

// ---------- main loop ----------
function update(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').classList.remove('on');
  P.t += dt;
  if (P.anim && P.t * 13 >= 8) { const done = P.done; P.anim = null; P.done = null; P.t = 0; if (done) done(); save(); }
  if (!$('#panel').hidden) { P.moving = false; return; }    // time stands still while a panel is open
  S.time += dt;
  if (S.time >= DAY_SECONDS) return sleep(true);
  if (S.skill && S.skill.left !== null && (S.skill.left -= dt) <= 0) { S.skill = null; S.en = Math.min(S.en, maxEn()); toast('สกิลหมดเวลาแล้ว'); }
  if (hasSkill('moon') && !S.sparkle && S.sparkleDay !== S.day && daylight().night > 0.5) {
    for (let i = 0; i < 30 && !S.sparkle; i++) { const x = 1 + Math.floor(Math.random() * (MW - 2)), y = 4 + Math.floor(Math.random() * (MH - 6)); if (!solid(x, y) && !S.cells[key(x, y)]) S.sparkle = [x, y]; }
  }
  let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy[0];
  let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy[1];
  const len = Math.hypot(dx, dy);
  const moving = len > 0.2 && !P.anim;
  if (moving) {
    if (len > 1) { dx /= len; dy /= len; }
    if (Math.abs(dx) > Math.abs(dy) * 1.2) P.dir = dx > 0 ? 'east' : 'west';
    else if (Math.abs(dy) > Math.abs(dx) * 1.2) P.dir = dy > 0 ? 'south' : 'north';
    const speed = 3.2 * (hasSkill('wind') ? 1 + 0.5 * power() : 1) * dt;
    const free = (x, y) => [[-0.25, -0.1], [0.25, -0.1], [-0.25, 0.15], [0.25, 0.15]].every(([a, b]) => !solid(Math.floor(x + a), Math.floor(y + b)));
    if (!free(S.x, S.y)) {   // a skill ran out over water: step to the nearest open spot
      let best = null;
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (free(x + 0.5, y + 0.5)) {
        const q = Math.hypot(x + 0.5 - S.x, y + 0.5 - S.y); if (!best || q < best[0]) best = [q, x + 0.5, y + 0.5];
      }
      if (best) { S.x = best[1]; S.y = best[2]; }
    }
    if (free(S.x + dx * speed, S.y)) S.x = Math.max(0.3, Math.min(MW - 0.3, S.x + dx * speed));
    if (free(S.x, S.y + dy * speed)) S.y = Math.max(0.3, Math.min(MH - 0.3, S.y + dy * speed));
  }
  P.moving = moving;
}
let last = 0, saveT = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
  if (running) {
    update(dt); frame(dt, t / 1000); hud();
    if ((saveT += dt) > 5) { saveT = 0; save(); }
  }
  requestAnimationFrame(loop);
}
addEventListener('pagehide', () => { if (running) save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running) save(); });

// ---------- title screen ----------
function start(state) {
  S = state; who = S.who;
  if (!S.builds.some(b => b.k === 'house')) {
    // saves from before the house could move; make room for it
    S.builds = S.builds.filter(b => { const q = rectOf(b), over = q.x < 6 && q.x + q.w > 3 && q.y < 4 && q.y + q.h > 2; if (over) S.store[b.k] = (S.store[b.k] || 0) + 1; return !over; });
    S.builds.push({ k: 'house', x: 3, y: 2, r: 0 });
  }
  tex.player = R.texture(tinted(img[S.who], CLOAKS[S.cloak][1]));
  document.body.classList.toggle('flat', !S.opt.hd);
  $('#start').hidden = true; $('#hud').hidden = false;
  drawSeeds(); spellLabel(); groundSig = ''; running = true;
  if (!S.order) newOrder();
  save();
}
function previews() {
  document.querySelectorAll('#who button').forEach(b => {
    const w = b.dataset.who, c = CHARS[w], g = b.querySelector('canvas').getContext('2d');
    g.clearRect(0, 0, 86, 80);
    g.drawImage(tinted(img[w], CLOAKS[cloak][1]), 0, 24 * c.h, c.w, c.h, Math.round(43 - c.w * c.ax), Math.round(74 - c.h * c.ay), c.w, c.h);
    b.classList.toggle('sel', w === who);
  });
}
loadAll.then(() => {
  for (const n of IMAGES) if (n !== 'boy' && n !== 'girl') tex[n] = R.texture(img[n]);
  const sh = document.createElement('canvas'); sh.width = 32; sh.height = 16;
  const g = sh.getContext('2d'); g.fillStyle = '#000'; g.beginPath(); g.ellipse(16, 8, 15, 7, 0, 0, 7); g.fill();
  tex.shadow = R.texture(sh);
  plainGrass = makePlainGrass();
  const sw = ['#4a8a86', '#7d55a8', '#a8504e', '#b09a3c'];
  CLOAKS.forEach(([name], i) => {
    const b = document.createElement('button'); b.style.background = sw[i]; b.title = name; b.className = i ? '' : 'sel';
    b.onclick = () => { cloak = i; $('#cloaks').querySelectorAll('button').forEach((x, j) => x.classList.toggle('sel', j === i)); previews(); };
    $('#cloaks').appendChild(b);
  });
  document.querySelectorAll('#who button').forEach(b => b.onclick = () => { who = b.dataset.who; previews(); });
  previews();
  const old = load();
  if (old) { const c = $('#bCont'); c.hidden = false; c.textContent = `เล่นต่อ (${old.name} · วันที่ ${old.day})`; c.onclick = () => { start(old); showWhatsNew(false); }; }
  const begin = () => start(fresh($('#name').value.trim() || 'นักปลูก'));
  $('#bNew').onclick = () => { if (old && !confirm('เริ่มใหม่จะลบเซฟเดิม ยืนยันไหม')) return; begin(); showWhatsNew(true); };
  requestAnimationFrame(loop);
}).catch(e => { $('#start .box').innerHTML = `<p>${e.message}</p>`; });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
