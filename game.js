'use strict';
const $ = s => document.querySelector(s);
const SAVE = 'sky-magic-farm-v1';
const MW = 24, MH = 18;                 // map size in tiles
const PLOT_X = 6, PLOT_Y = 5;           // top-left of the farm plot
const STALL = { x: 19, y: 8, w: 3, h: 2 };
const TREE = { x: 11, y: 1, w: 3, h: 2 };
const POND = [[19, 11], [20, 11], [21, 11], [18, 12], [19, 12], [20, 12], [21, 12], [19, 13], [20, 13], [21, 13], [20, 14],
  [4, 15], [5, 15], [4, 16], [5, 16], [5, 17]];   // the last five feed the waterfall
const HOME = { x: 17, y: 3 };
// the island is a rounded oval inside the map; the corners are open sky
const edgeZ = (x, side) => MH / 2 + side * MH / 2 * Math.pow(Math.max(0, 1 - Math.pow((x - MW / 2) / (MW / 2), 4)), 0.25);
const inIsland = (x, y) => Math.pow((x + 0.5 - MW / 2) / (MW / 2), 4) + Math.pow((y + 0.5 - MH / 2) / (MH / 2), 4) <= 1;
// fixed scenery from the concept art: footprint in tiles, art scale
const SCENERY = [
  // the grove: each trunk and mushroom stands on the tiles it blocks (at = where it is drawn)
  { img: 'map/grove_caps', x: 5, y: 5, w: 1, h: 1, s: 0.95, at: [5.14, 6] },
  { img: 'map/grove_back', x: 3, y: 5, w: 2, h: 2, s: 0.95, at: [3.95, 6.35] },
  { img: 'map/grove_front', x: 1, y: 6, w: 3, h: 2, s: 0.95, at: [1.92, 7.9] },
  { x: 1, y: 5, w: 2, h: 1 },   // the dead end behind the front tree
  { img: 'map/mushrooms', x: 2, y: 10, w: 2, h: 1, s: 0.95 },
  { img: 'map/mushrooms', x: 15, y: 1, w: 2, h: 1, s: 0.7 },
  { img: 'map/crystal', x: 18, y: 15, w: 1, h: 1, s: 1.2, light: [0.3, 0.8, 1] },
  { img: 'map/crystal', x: 9, y: 3, w: 1, h: 1, s: 0.8, light: [0.3, 0.8, 1] },
  { img: 'map/crystal', x: 14, y: 3, w: 1, h: 1, s: 0.8, light: [0.6, 0.4, 1] },
  { img: 'lantern', x: 16, y: 4, w: 1, h: 1, s: 1, light: [1, 0.75, 0.35] },
];
const blocked = (x, y) => !inIsland(x, y) || SCENERY.some(o => inRect(x, y, o));
const CLOAKS = [['เขียวน้ำทะเล', 0], ['ม่วง', 95], ['แดง', 180], ['ทอง', -140]];
const DIRS = ['south', 'east', 'north', 'west'];
const ANIMS = ['walk', 'hoe', 'water', 'sow', 'harvest', 'cast'];
const DV = { south: [0, 1], east: [1, 0], north: [0, -1], west: [-1, 0] };

const img = {}, tex = {};
let S = null;                           // saved state
let who = 'boy', cloak = 0, hair = 0, running = false;
let P = { dir: 'north', anim: null, t: 0, moving: false };
let spell = 'rain', seed = 'morning', build = null, toastT = 0;
let motes = [], fx = [];

// ---------- loading ----------
const IMAGES = ['spirit/imp1', 'spirit/imp2', 'spirit/imp3', 'spirit/foreman', 'spirit/bucket', 'boy', 'girl', 'items', 'house1', 'house2', 'house3', 'house4', 'stall', 'lantern', 'crate', 'well',
  'shrine', 'greenhouse', 'fence', 'path', 'shroomlamp', 'shroombed', 'totem', 'marketbox', 'cauldron', 'windmill', 'mill_body', 'fountain', 'bench', 'scarecrow', 'flowers', 'arch', 'icerock', 'boulder', 'tiles_grass',
   ...['worldtree', 'grove_front', 'grove_back', 'grove_caps', 'mushrooms', 'crystal', 'lotus', 'cliff', 'fall', 'grass', 'stones'].map(n => 'map/' + n),
   ...['portal', 'bramble', 'shroom', 'wood', 'pod', 'cave', 'heart', 'stone', 'stalagmite'].map(n => 'forest/' + n),
   ...['mali', 'mek', 'dao', 'elder', 'mali_walk', 'mek_walk', 'dao_walk', 'elder_walk'].map(n => 'npc/' + n)];
for (const n of ['house1', 'house2', 'house3', 'house4', 'greenhouse', 'crate', 'fence', 'shrine', 'windmill', 'mill_body', 'bench', 'arch'])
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

// hair: [name, swatch, hue or null to keep it, saturation, brightness]
const HAIRS = [['น้ำตาล', '#8a5530', null, 1, 1], ['ดำ', '#38322f', null, 0.25, 0.5], ['ทอง', '#e0b64a', 45, 0.95, 1.6], ['ชมพู', '#d96a9e', 335, 0.75, 1.55]];
// recolour the hair only: brown pixels in the top two fifths of each frame's figure
function haired(cv, w, style) {
  const [, , hue, sat, val] = HAIRS[style] || HAIRS[0];
  if (!style) return cv;
  const g = cv.getContext('2d'), c = CHARS[w], all = g.getImageData(0, 0, cv.width, cv.height), a = all.data;
  for (let oy = 0; oy < cv.height; oy += c.h) for (let ox = 0; ox < cv.width; ox += c.w) {
    let top = -1, bottom = -1;
    for (let y = oy; y < oy + c.h; y++) for (let x = ox; x < ox + c.w; x++) if (a[(y * cv.width + x) * 4 + 3]) { if (top < 0) top = y; bottom = y; }
    if (top < 0) continue;
    for (let y = top; y < top + (bottom + 1 - top) * 0.4; y++) for (let x = ox; x < ox + c.w; x++) {
      const i = (y * cv.width + x) * 4; if (!a[i + 3]) continue;
      const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), df = mx - mn;
      const s = mx ? df / mx : 0;
      if (s <= 0.3 || mx <= 0.15 || mx >= 0.74) continue;
      const h = (((mx === r ? (gg - b) / df % 6 : mx === gg ? (b - r) / df + 2 : (r - gg) / df + 4) * 60) + 360) % 360;
      if (h > 45 && h < 345) continue;
      const v = Math.min(1, mx * val), ch = v * Math.min(1, s * sat), m = v - ch, hh = (hue === null ? h : hue) / 60, q = ch * (1 - Math.abs(hh % 2 - 1));
      const rgb = [[ch, q, 0], [q, ch, 0], [0, ch, q], [0, q, ch], [q, 0, ch], [ch, 0, q]][Math.floor(hh) % 6];
      a[i] = (rgb[0] + m) * 255; a[i + 1] = (rgb[1] + m) * 255; a[i + 2] = (rgb[2] + m) * 255;
    }
  }
  g.putImageData(all, 0, 0);
  return cv;
}
const dressed = (w, cl, hr) => haired(tinted(img[w], CLOAKS[cl][1]), w, hr);

// ---------- state ----------
function fresh(name) {
  const s = { who, cloak, name, day: 1, time: 0, money: 100, en: 100, mana: 100, x: 8.5, y: 9.6, plot: 0, house: 0, tree: 0, given: 0,
    cells: {}, seeds: { morning: 6, kale: 2 }, bag: {}, builds: [], store: {}, skill: null, rocks: {}, order: null, sparkle: null,
    rerolled: 0, rday: 1, awake: 0, tut: 0, book: {}, water: 40, waterXp: 0, form: 0, tools: { hoe: 0, can: 0 }, hair, opt: { hd: true } };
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
const power = () => S.skill ? LEVELS[S.skill.lv].power * (1 + 0.1 * (S.skill.f || 0)) : 1;
const waterRank = () => WATER_RANKS.reduce((r, w, i) => S.waterXp >= w.xp ? i : r, 0);
const tankCap = () => 40 * (waterRank() + 1);
const useOf = c => WATER_RANKS[c.crop ? c.f || 0 : 0].use;
const formName = f => f ? WATER_RANKS[f].form : '';
const maxEn = () => (hasSkill('giant') ? Math.round(100 * (1 + 0.5 * power())) : 100) + (has('totem') ? 20 : 0);
const has = k => S.builds.some(b => b.k === k);
const maxMana = () => (S.house >= 2 ? 150 : 100) + (has('fountain') ? 30 : 0) + (S.chapter ? 20 : 0);
const hour = () => (6 + S.time / DAY_SECONDS * 20) % 24;          // a day runs 06:00 -> 02:00
const evening = () => hour() >= 17 || hour() < 6;

function solid(x, y) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return true;
  if (S.away) return forestSolid(x, y);
  if (blocked(x, y) || inRect(x, y, STALL) || inRect(x, y, TREE) || inRect(x, y, PORTAL)) return true;
  if (water(x, y)) return !legend('wind');
  if (S.rocks[key(x, y)]) return true;
  const b = buildAt(x, y);
  return !!(b && b.k !== 'path' && !BUILDS[b.k].walk);
}
const cellAt = (x, y) => { const c = S.cells[key(x, y)]; return c && c.ref ? S.cells[c.ref] : c; };
const cellKey = (x, y) => { const c = S.cells[key(x, y)]; return c && c.ref ? c.ref : key(x, y); };
const daysOf = c => c.need || CROPS[c.crop].days;
const ripe = c => c && c.crop && c.g >= daysOf(c);
const stageOf = c => { const d = daysOf(c); return c.g >= d ? 3 : c.g === 0 ? 0 : c.g >= d / 2 ? 2 : 1; };

// ---------- messages & panels ----------
function toast(msg, t = 2.4) { const e = $('#toast'); e.textContent = msg; e.classList.add('on'); toastT = t; }
function panel(title, html, wire) {
  const fresh_ = $('#panel').hidden || $('#pTitle').textContent.split(' ·')[0] !== title.split(' ·')[0];
  $('#pTitle').textContent = title; $('#pBody').innerHTML = html; $('#panel').hidden = false;
  if (fresh_) $('#panel .box').scrollTop = 0;
  if (wire) $('#pBody').querySelectorAll('[data-a]').forEach(b => b.onclick = () => wire(b.dataset.a, b.dataset.v));
}
const closePanel = () => { $('#panel').hidden = true; };
const tabBar = (tabs, on) => `<div class="tabs">${tabs.map(([k, n]) => `<button data-a="tab" data-v="${k}" class="${k === on ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
const toTop = () => { $('#panel .box').scrollTop = 0; };
const ico = n => `<canvas class="ico" width="32" height="32" data-i="${n}"></canvas>`;
// a vegetable's picture on its own colour, with how many
const veg = (id, n) => `<span class="veg" style="--c:${VEG_COLOR[id]}">${ico(CROPS[id].icon)}${n === undefined ? '' : `<b>${n}</b>`}</span>`;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
// the store: what is in the bag, and that plus what is still growing
const barnCap = () => BARN[S.barn || 0].cap;
const inBag = id => Object.entries(S.bag).reduce((a, [k, n]) => a + (k.split(':')[0] === id ? n : 0), 0);
const held = id => inBag(id) + Object.values(S.cells).filter(c => c.crop === id).length;
const full = id => held(id) >= barnCap();
const fullToast = id => toast(`คลัง${CROPS[id].name}เต็ม (${barnCap()}) เอาไปขายก่อน`, 3.5);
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
function play(anim, done) { P.anim = anim; P.t = 0; P.done = done; SFX.play(anim); }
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
  if (S.away) return forestAction();
  const who_ = inPlot(...front()) ? null : npcNear();
  if (who_) return { label: 'คุย', run: () => openTalk(who_) };
  if (near(house())) return { label: 'บ้าน', run: openHouse };
  if (near(STALL)) return { label: 'ตลาด', run: openShop };
  if (near(TREE)) return { label: 'ต้นไม้แม่', run: openTree };
  if (S.imp && S.imp.tier && near(FOREMAN) && !inPlot(...front())) return { label: 'ภูต', run: openSpirit };
  if (near(PORTAL)) return { label: S.portal ? 'เข้าป่า' : 'ประตู', run: openPortal };
  const [x, y] = front(), k = key(x, y), rock = S.rocks[k];
  if (S.sparkle && hasSkill('moon') && Math.hypot(S.sparkle[0] + 0.5 - S.x, S.sparkle[1] + 0.5 - S.y) < 1.2) return { label: 'เก็บ', run: takeSparkle };
  if (rock) return { label: rock === 'ice' ? 'ละลาย' : 'ยก', run: () => clearRock(k, rock) };
  const b = buildAt(x, y);
  if (b && b.k === 'crate') return { label: 'ขาย', run: sellAll };
  if (b && b.k === 'cauldron') return { label: 'ปรุงยา', run: openBrew };
  if (b && b.k === 'marketbox') return { label: 'ตลาด', run: openShop };
  if (b && b.k === 'bench') return { label: 'นั่งพัก', run: rest };
  const c = cellAt(x, y);
  if (water(x, y) || (b && (b.k === 'well' || b.k === 'fountain'))) return { label: 'ตักน้ำ', run: refill };
  if (spade && c && c.crop) return { label: 'ขุด', run: () => dig(x, y) };
  if (ripe(c)) return { label: c.crop === 'pumpkin' && !c.awake ? 'ปลุก' : 'เก็บ', run: () => harvest(x, y) };
  if (c && c.crop) return c.w && !needsNight(c) ? { label: 'รดแล้ว', run: () => toast(cropInfo(c)) } : { label: 'รดน้ำ', run: () => doWater(x, y) };
  if (c) return { label: 'หว่าน', run: () => sow(x, y) };
  if (inPlot(x, y) && !b) return { label: 'พรวน', run: () => till(x, y) };
  return { label: '·', run: () => toast('พรวนดินได้เฉพาะในแปลง') };
}
// ---------- spade ----------
// while the spade is out, the action button digs up whatever grows in front. No seed comes back:
// a refund would let the hidden level be rolled again and again for free
let spade = false;
function setSpade(on) {
  spade = on; const b = $('#bSpade'); b.classList.toggle('on', on); b.textContent = on ? 'เก็บเสียม' : 'เสียม';
  if (on) toast('ถือเสียมแล้ว หันหน้าเข้าหาต้นผัก แล้วกด "ขุด"', 3);
}
function dig(x, y) {
  const k = cellKey(x, y), c = S.cells[k];
  if (!c || !c.crop) return;
  const d = CROPS[c.crop], name = d.name;
  const go = () => {
    if (S.cells[k] !== c || !spend(3)) return;
    play('hoe', () => {
      const [a, b] = k.split(',').map(Number);
      if (d.big) for (const [i, j] of footprint(a, b).slice(1)) S.cells[key(i, j)] = { w: false };
      S.cells[k] = { w: c.w };
      puff(a + 0.5, b + 0.5, [0.75, 0.55, 0.35], 14); toast(`ขุด${name}ออกแล้ว`);
    });
  };
  // a fresh seed goes without a question; anything that has grown is asked about first
  if (c.g === 0) go(); else ask(ripe(c) ? `${name}สุกแล้ว ขุดทิ้งจะไม่ได้ผลผลิต` : `ขุด${name}ที่กำลังโตทิ้ง? จะไม่ได้เมล็ดคืน`, go);
}

// a moon carrot watered by day still needs an evening watering
const needsNight = c => CROPS[c.crop].night && !ripe(c) && !c.wetNight && !c.moonlit && !inGreenhouse() && evening();
function cropInfo(c) {
  const d = CROPS[c.crop];
  const lv = stageOf(c) >= 2 || legend('moon') ? ' · ระดับ' + LEVELS[c.lv].name : '';
  return `${d.name} โต ${Math.min(c.g, daysOf(c))}/${daysOf(c)} วัน${lv}`;
}
const toolTiles = t => TOOL_LEVELS[(S.tools && S.tools[t]) || 0].tiles;
// n tiles side by side, across the way you are facing
function across(x, y, n) {
  const [dx, dy] = DV[P.dir], out = [];
  for (let i = 0; i < n; i++) { const off = i === 0 ? 0 : (i % 2 ? (i + 1) / 2 : -i / 2); out.push([x + Math.abs(dy) * off, y + Math.abs(dx) * off]); }
  return out;
}
function till(x, y) {
  if (!spend(4)) return;
  play('hoe', () => {
    for (const [tx, ty] of across(x, y, Math.max(toolTiles('hoe'), hasSkill('fire') ? Math.floor(3 * power()) : 1))) {
      if (inPlot(tx, ty) && !S.cells[key(tx, ty)] && !buildAt(tx, ty) && !S.rocks[key(tx, ty)]) {
        S.cells[key(tx, ty)] = { w: legend('fire') }; puff(tx + 0.5, ty + 0.5, [0.6, 0.4, 0.2]);
      }
    }
  });
}
function sow(x, y) {
  if (!(S.seeds[seed] > 0)) return toast('เมล็ดหมด ซื้อได้ที่ตลาด');
  const id = seed, d = CROPS[id];
  if (full(id)) return fullToast(id);
  if (d.big && !footprint(x, y).every(([a, b]) => { const c = S.cells[key(a, b)]; return c && !c.ref && !c.crop; }))
    return toast('ฟักทองต้องใช้ดินพรวนแล้ว 2×2 ช่อง (ช่องตรงหน้า ด้านขวา และด้านล่าง)');
  play('sow', () => {
    const k = key(x, y), c = S.cells[k];
    const f = Math.min(S.form, waterRank());
    Object.assign(c, { crop: id, g: 0, lv: rollLevel(), picks: 0, f, need: d.days + WATER_RANKS[f].slow });
    if (d.big) for (const [a, b] of footprint(x, y).slice(1)) S.cells[key(a, b)] = { ref: k };
    S.seeds[id]--; drawSeeds();
    if (full(id)) fullToast(id);
  });
}
function wet(x, y) { const c = cellAt(x, y); if (c && !c.w) { c.w = true; c.wetNight = evening(); puff(x + 0.5, y + 0.5, [0.35, 0.65, 1]); return true; } if (c && evening()) c.wetNight = true; return false; }
function doWater(x, y) {
  const tiles = across(x, y, toolTiles('can'));
  if (legend('dew')) for (let i = 0; i < MW; i++) tiles.push([i, y]);
  const dry = tiles.map(([a, b]) => cellAt(a, b)).filter(c => c && !c.w);
  if (dry.length && dry.every(c => S.water < useOf(c))) return toast('น้ำในถังไม่พอ ไปตักที่สระน้ำหรือบ่อน้ำ', 3.5);
  if (!hasSkill('dew') && !spend(2)) return;
  play('water', () => {
    const before = waterRank(); let short = false;
    for (const [tx, ty] of tiles) {
      const c = cellAt(tx, ty);
      if (c && !c.w) { const u = useOf(c); if (S.water < u) { short = true; continue; } S.water -= u; S.waterXp += u; }
      wet(tx, ty);
    }
    const now = waterRank();
    if (now > before) { SFX.play('legend'); toast(`น้ำเวทเลื่อนเป็น ${WATER_RANKS[now].name}! ปลดล็อก${WATER_RANKS[now].form}`, 6); }
    else if (short) toast('น้ำในถังหมด ไปตักที่สระน้ำหรือบ่อน้ำ', 3.5);
    const c = cellAt(x, y);
    if (c && c.crop && CROPS[c.crop].night && !c.wetNight && !c.moonlit && !inGreenhouse()) toast('แครอทแสงจันทร์จะโตเมื่อรดน้ำตอนเย็นหรือกลางคืน (หลัง 17:00)', 4);
  });
}
// scooping: the bucket swings out, dips under with a splash, comes back and pours into the tank
let scoop = null;
const SCOOP = 1.3;
function refill() {
  if (scoop) return;
  if (S.water >= tankCap()) return toast('ถังน้ำเต็มแล้ว');
  const [x, y] = front();
  scoop = { t: 0, x: x + 0.5, y: y + 0.5, from: S.water, splash: false, state: S };
  play('harvest');
  SFX.play('water');
}
function scoopUpdate(dt) {
  if (!scoop) return;
  if (scoop.state !== S || S.away) { scoop = null; return; }
  const k = (scoop.t += dt) / SCOOP;
  if (k > 0.4 && !scoop.splash) { scoop.splash = true; puff(scoop.x, scoop.y, [0.45, 0.75, 1], 26); SFX.play('water'); }
  if (k > 0.6) S.water = Math.round(scoop.from + (tankCap() - scoop.from) * Math.min(1, (k - 0.6) / 0.4));
  if (k >= 1) { scoop = null; S.water = tankCap(); SFX.play('coin'); save(); toast(`ตักน้ำเต็มถัง ${S.water}`); }
}
function drawScoop(now) {
  if (!scoop) return;
  const k = Math.min(1, scoop.t / SCOOP);
  const u = k < 0.4 ? k / 0.4 : k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;      // 0 in hand, 1 in the water
  const x = S.x + (scoop.x - S.x) * u + 0.6 * (1 - u * 0.5), z = S.y + (scoop.y - S.y) * u + 0.2;   // held out to the side, clear of the grower
  const lift = 0.45 * (1 - u) + Math.sin(u * Math.PI) * 0.6 + (k >= 0.4 && k < 0.6 ? 0.02 : 0.08 * u);
  art('spirit/bucket', x, z, 1, { lift });
  // ripples on the water, then drops arcing from the bucket back to the grower
  if (k >= 0.4 && k < 0.75) { const g = (k - 0.4) / 0.35; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; R.glow(scoop.x + Math.cos(a) * (0.2 + g * 0.7), 0.08, scoop.y + Math.sin(a) * (0.15 + g * 0.45), 0.2, [0.6, 0.85, 1], 0.9 * (1 - g)); } }
  if (k >= 0.55) for (let i = 0; i < 7; i++) {
    const t = (now * 1.8 + i / 7) % 1;
    R.glow(x + (S.x - x) * t, 0.45 + lift + Math.sin(t * Math.PI) * 0.7, z + (S.y - z) * t, 0.22, [0.4, 0.75, 1], 0.95);
    R.glow(x + (S.x - x) * t, 0.45 + lift + Math.sin(t * Math.PI) * 0.7, z + (S.y - z) * t, 0.1, [1, 1, 1], 0.9);
  }
}
function openWater() {
  const r = waterRank(), next = WATER_RANKS[r + 1];
  panel('น้ำเวท', `<p><b>${WATER_RANKS[r].name}</b> · ถังน้ำ ${S.water}/${tankCap()}</p>
    <p class="note">${next ? `รดน้ำสะสม ${S.waterXp}/${next.xp} จะเป็น${next.name}` : `รดน้ำสะสม ${S.waterXp} ถึงขั้นสูงสุดแล้ว`}<br>เติมถัง: หันหน้าเข้าหาสระน้ำ บ่อน้ำเล็ก หรือน้ำพุ แล้วกด "ตักน้ำ"</p>
    <h3>ร่างเวทที่จะปลูก</h3>` + WATER_RANKS.map((w, i) => `<div class="row"><div class="grow"><b>${w.form}</b>
      <div class="note">ใช้น้ำช่องละ ${w.use} · ขาย ×${w.price}${w.slow ? ` · โตช้าลง ${w.slow} วัน` : ''}${i ? ` · สกิลนานขึ้น ${25 * i}%` : ''}${i > r ? `<br>ปลดเมื่อถึง${w.name}` : ''}</div></div>
      <button data-a="form" data-v="${i}" ${i > r ? 'disabled' : ''} class="${S.form === i ? 'sel' : ''}">${S.form === i ? 'ใช้อยู่' : 'เลือก'}</button></div>`).join(''),
    (a, v) => { S.form = +v; save(); openWater(); });
}
// a rare or legendary pick gets light, sparks and a tune of its own
let shine = [];
function cheer(x, y, lv, name) {
  const col = LEVELS[lv].color, big = lv >= 3;
  shine.push({ x: x + 0.5, z: y + 0.5, col, t: big ? 2.6 : 1.5, len: big ? 2.6 : 1.5, big });
  for (let i = 0; i < (big ? 5 : 2); i++) puff(x + 0.5, y + 0.5, col, 12);
  SFX.play(big ? 'legend' : 'rare');
  const e = $('#cheer'); e.textContent = `${big ? '★ ตำนาน ★' : '✦ หายาก ✦'} ${name}`;
  e.style.color = `rgb(${col.map(v => Math.round(Math.min(1, v) * 255))})`;
  e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
}
// growing two particular vegetables side by side can give a seed of a new one
const crossHint = id => `ปลูก${CROPS[CROPS[id].hybrid[0]].name}ติดกับ${CROPS[CROPS[id].hybrid[1]].name} แล้วเก็บเกี่ยว มีโอกาสได้เมล็ด`;
function cross(crop, x, y) {
  for (const id in CROPS) {
    const pair = CROPS[id].hybrid; if (!pair || !pair.includes(crop)) continue;
    const other = pair[0] === crop ? pair[1] : pair[0];
    if (!Object.values(DV).some(([dx, dy]) => { const n = cellAt(x + dx, y + dy); return n && n.crop === other && n.g > 0; })) continue;
    if (Math.random() >= CROSS_CHANCE) continue;
    S.seeds[id] = (S.seeds[id] || 0) + 1; drawSeeds(); puff(x + 0.5, y + 0.5, CROPS[id].glow, 24); SFX.play('rare');
    toast(`ผสมพันธุ์สำเร็จ! ได้เมล็ด${CROPS[id].name} 1 เมล็ด`, 4);
  }
}
// the collection book: one bit per level picked; all four of a kind pays once
function collect(id, lv) {
  const had = S.book[id] || 0, now = had | 1 << lv;
  if (now === had) return;
  S.book[id] = now;
  if (now === 15) { const pay = CROPS[id].hybrid ? 600 : 300; S.money += pay; SFX.play('coin'); toast(`สะสม${CROPS[id].name}ครบทุกระดับ! ได้ ${pay} เหรียญ`, 4); }
}
function openBook() {
  const ids = Object.keys(CROPS), got = ids.reduce((a, id) => a + LEVELS.filter((l, i) => S.book[id] & 1 << i).length, 0);
  panel('สมุดสะสมผัก', `<p class="note">เก็บแล้ว ${got}/${ids.length * 4} · ครบ 4 ระดับของผักชนิดใดได้เหรียญรางวัล</p>` + ids.map(id => {
    const d = CROPS[id], known = !d.hybrid || S.book[id] || S.seeds[id] > 0;
    return `<div class="row">${known ? ico(d.icon) : '<span class="ico unknown">?</span>'}<div class="grow"><b>${known ? d.name : 'พันธุ์ปริศนา'}</b>
      <div class="chips">${LEVELS.map((l, i) => `<span class="${S.book[id] & 1 << i ? 'got' : ''}">${l.name}</span>`).join('')}</div>` +
      (d.hybrid ? `<div class="note">${crossHint(id)}</div>` : '') + '</div></div>';
  }).join('') + nbBook());
  paintIcons($('#pBody'));
}
// one ripe plant into the bag
function reap(k) {
  const c = S.cells[k], d = CROPS[c.crop], [x, y] = k.split(',').map(Number);
  if (inBag(c.crop) >= barnCap()) { fullToast(c.crop); return false; }   // stays on the plant
  // what the neighbours add: a better level, a second one, a seed back
  const help = harvestBuffs(k), lv = c.lv < LEVELS.length - 1 && Math.random() < help.level ? c.lv + 1 : c.lv;
  const got = c.crop + ':' + lv + (c.f ? ':' + c.f : '');
  S.bag[got] = (S.bag[got] || 0) + 1; count('pick'); farmerGain();
  const more = Math.random() < help.extra && inBag(c.crop) < barnCap(), seedBack = Math.random() < help.seed;
  if (more) S.bag[got]++;
  if (seedBack) S.seeds[c.crop] = (S.seeds[c.crop] || 0) + 1;
  toast(`ได้ ${d.name} ระดับ${LEVELS[lv].name}${c.f ? ' ' + formName(c.f) : ''}${more ? ' ×2' : ''}${lv > c.lv ? ' · เพื่อนบ้านช่วยเลื่อนระดับ' : ''}${seedBack ? ' · ได้เมล็ดคืน' : ''}`);
  puff(x + 0.5, y + 0.5, LEVELS[lv].color || [1, 1, 0.7], 14);
  if (lv >= 2) cheer(x, y, lv, d.name);
  collect(c.crop, lv);
  delete c.nb;
  cross(c.crop, x, y);
  c.picks = (c.picks || 0) + 1;
  if (d.regrow && !(d.times && c.picks > d.times)) c.g = daysOf(c) - d.regrow;
  else {
    if (d.big) for (const [a, b] of footprint(x, y).slice(1)) S.cells[key(a, b)] = { w: false };
    S.cells[k] = { w: false };
  }
}
function harvest(x, y) {
  const k = cellKey(x, y), c = S.cells[k], d = CROPS[c.crop];
  if (d.wake && !c.awake) {
    if (S.mana < d.wake) return toast('มานาไม่พอจะปลุกฟักทอง');
    S.mana -= d.wake; return play('cast', () => { c.awake = true; toast('ฟักทองตื่นแล้ว เก็บได้'); });
  }
  play('harvest', () => {
    if (reap(k) === false) return;
    drawSeeds();
    if (!hasSkill('bolt')) return;
    // lightning hands: the nearest other ripe plants come in too (a sleeping pumpkin stays)
    const dist = o => { const [a, b] = o.split(',').map(Number); return Math.hypot(a - x, b - y); };
    const more = Object.keys(S.cells).filter(o => o !== k && !S.cells[o].ref && ripe(S.cells[o]) && !(CROPS[S.cells[o].crop].wake && !S.cells[o].awake))
      .sort((p, q) => dist(p) - dist(q)).slice(0, legend('bolt') ? Infinity : Math.floor(3 * power()) - 1);
    const got = more.filter(o => reap(o) !== false).length;
    drawSeeds();
    if (got) toast(`สายฟ้าเก็บให้ ${got + 1} ต้น`);
  });
}
function clearRock(k, kind) {
  if (kind === 'ice' && !hasSkill('fire')) return toast('หินน้ำแข็ง ต้องกินพริกเพลิง (สกิลมือเพลิง) ก่อน');
  if (kind === 'big' && !hasSkill('giant')) return toast('หินใหญ่เกินไป ต้องกินฟักทอง (สกิลพลังยักษ์) ก่อน');
  if (!spend(5)) return;
  play(kind === 'ice' ? 'cast' : 'harvest', () => {
    delete S.rocks[k]; count('rock'); const reward = kind === 'ice' ? 40 : 200; S.money += reward;
    toast(`ใต้หินมีเหรียญ ${reward}`);
  });
}
function takeSparkle() {
  if (S.sparkleDay === S.rday) return;
  const ids = PLAIN, id = ids[Math.floor(Math.random() * ids.length)];
  play('harvest', () => { S.seeds[id] = (S.seeds[id] || 0) + 3; S.sparkle = null; S.sparkleDay = S.rday; toast(`เจอเมล็ด${CROPS[id].name} 3 เมล็ด`); drawSeeds(); });
}

function rest() {
  if (S.rested === S.rday) return toast('วันนี้นั่งพักไปแล้ว');
  if (S.en >= maxEn()) return toast('แรงเต็มอยู่แล้ว');
  S.rested = S.rday; S.en = Math.min(maxEn(), S.en + 30); save(); toast('นั่งพักสักครู่ แรง +30');
}

// ---------- spells ----------
const inGreenhouse = () => S.builds.some(b => b.k === 'greenhouse');
function castSpell() {
  if (P.anim) return;
  if (S.away) return toast('ในป่าหมอก เวทปลูกผักใช้ไม่ได้');
  const id = spell, s = SPELLS[id], [x, y] = front(), c = cellAt(x, y);
  if (S.mana < manaOf(s)) return toast('มานาไม่พอ นอนเพื่อฟื้น');
  if (spell === 'root' && !(c && c.crop && !ripe(c) && c.rooted !== S.day)) return toast('หันหน้าเข้าหาผักที่ยังไม่โต (วันละครั้งต่อต้น)');
  if (spell === 'moonlight' && !(c && c.crop === 'carrot')) return toast('ใช้กับแครอทแสงจันทร์ตรงหน้า');
  S.mana -= manaOf(s);
  play('cast', () => {
    if (id === 'rain') for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { wet(x + dx, y + dy); puff(x + dx + 0.5, y + dy + 0.5, [0.4, 0.7, 1], 4); }
    if (id === 'root') { c.g++; c.rooted = S.day; puff(x + 0.5, y + 0.5, [0.4, 1, 0.5], 16); }
    if (id === 'moonlight') { c.moonlit = true; puff(x + 0.5, y + 0.5, [0.6, 0.8, 1], 16); }
  });
}
function chooseSpell() {
  panel('เลือกเวท', Object.entries(SPELLS).map(([id, s]) => `<div class="row"><div class="grow"><b>${s.name}</b> · มานา ${manaOf(s)}
    <div class="note">${s.desc}${S.tree < s.stage ? ` · ปลดล็อกเมื่อฟื้นต้นไม้แม่ขั้นที่ ${s.stage}` : ''}</div></div>
    <button data-a="${id}" ${S.tree < s.stage ? 'disabled' : ''} class="${spell === id ? 'sel' : ''}">เลือก</button></div>`).join(''),
    a => { spell = a; closePanel(); spellLabel(); });
}
const spellLabel = () => { $('#bSpell').textContent = build ? 'หมุน' : SPELLS[spell].name; };

// ---------- eating, selling, shop ----------
const bagList = () => Object.entries(S.bag).filter(e => e[1] > 0).map(([k, n]) => { const [id, lv, f] = k.split(':'); return { k, id, lv: +lv, f: +(f || 0), n }; }).sort((p, q) => p.f - q.f || p.lv - q.lv);
const priceOf = it => Math.round(CROPS[it.id].sell * LEVELS[it.lv].price * WATER_RANKS[it.f || 0].price * charm());
function eat(k, quick) {
  const [id, l, fm] = k.split(':'), lv = +l, f = +(fm || 0), d = CROPS[id], s = SKILLS[d.skill];
  const go = () => {
    S.bag[k]--; count('eat');
    const secs = s.secs * LEVELS[lv].time * (S.house >= 1 ? 1.25 : 1) * (d.long || 1) * (1 + 0.25 * f);
    S.skill = { id: d.skill, lv, f, left: secs || null };
    S.en = Math.min(maxEn(), S.en + d.en);
    toast(`ได้สกิล ${s.name} (ระดับ${LEVELS[lv].name})`); if (quick) { closePanel(); SFX.play('cast'); save(); } else openBag();
  };
  if (S.skill && S.skill.id !== d.skill) ask(`สกิล ${SKILLS[S.skill.id].name} จะหายไป แล้วได้ ${s.name} แทน`, go); else go();
}
function openBag() {
  const items = bagList();
  panel('กระเป๋า', `<div class="row"><div class="grow">สมุดสะสมผัก</div><button data-a="book">เปิด</button></div><p class="note">กินผักเพื่อฟื้นพลังงานและรับสกิล มีสกิลได้ครั้งละ 1 อย่าง</p>` + (items.map(it => {
    const d = CROPS[it.id], s = SKILLS[d.skill];
    return `<div class="row">${veg(it.id, it.n)}<div class="grow"><b>${d.name}</b> · ${LEVELS[it.lv].name}${it.f ? ' · ' + formName(it.f) : ''}
      <div class="note">${s.name}: ${s.desc}${it.lv === 3 ? ' + ' + s.legend : ''} · ขายได้ ${priceOf(it)}</div></div>
      <button data-a="eat" data-v="${it.k}">กิน</button></div>`;
  }).join('') || '<p>ยังไม่มีผลผลิต</p>') + (potionList().length ? '<h3>ยาเวท</h3>' + potionRows('drink', () => 'ดื่ม') : ''), (a, v) => a === 'book' ? openBook() : a === 'drink' ? drink(v) : eat(v));
  paintIcons($('#pBody'));
}
// what eating each vegetable does, level by level. Numbers come from the same formulas the game plays by.
function skillNumber(skill, p) {
  if (skill === 'wind') return `เร็วขึ้น ${Math.round(50 * p)}%`;
  if (skill === 'fire') return `พรวน ${Math.floor(3 * p)} ช่อง`;
  if (skill === 'giant') return `พลังงานสูงสุด ${Math.round(100 * (1 + 0.5 * p))}`;
  if (skill === 'bolt') return `เก็บครั้งละ ${Math.floor(3 * p)} ต้น`;
  if (skill === 'calm') return `เวลาช้าลง ${Math.round(100 * (1 - 1 / (1 + p)))}%`;
  if (skill === 'charm') return `หัวใจเพิ่ม ${p === LEVELS[3].power ? 3 : 2} เท่า`;
  return '';
}
function openEffects(open) {
  const house = S.house >= 1 ? 1.25 : 1;
  const time = secs => secs ? `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')} นาที` : 'ถึงเข้านอน';
  panel('ผลพิเศษของผัก', `<p class="note">แตะผักเพื่อดูผลเมื่อกิน มีสกิลได้ครั้งละ 1 อย่าง</p><div id="fxPick">` +
    Object.entries(CROPS).map(([id, d]) => `<button data-a="fx" data-v="${id}" class="${id === open ? 'sel' : ''}">${ico(d.icon)}<small>${SKILLS[d.skill].name}</small></button>`).join('') + '</div>' +
    (() => {
      const d = CROPS[open], s = d && SKILLS[d.skill];
      if (!d) return '';
      const luck = d.skill === 'luck' ? '<p class="note">โอกาสได้ระดับหายากหรือตำนานตอนหว่าน เพิ่มจาก 8% เป็น 15%</p>' : '';
      return `<h3>${d.name}</h3><p><b>${s.name}</b>: ${s.desc}<br><span class="note">กินแล้วฟื้นพลังงาน ${d.en}${d.long ? ` · สกิลนาน ${d.long} เท่า` : ''}</span></p>` + (d.hybrid ? `<p class="note">พันธุ์ผสม: ${crossHint(open)}</p>` : '') + luck +
        LEVELS.map((l, i) => `<div class="row"><div class="grow"><b>ระดับ${l.name}</b><div class="note">${[skillNumber(d.skill, l.power), time(s.secs * l.time * house * (d.long || 1))].filter(Boolean).join(' · ')}</div>` +
          (i === 3 ? `<div class="fxLegend">★ ผลพิเศษ: ${s.legend}</div>` : '') + '</div></div>').join('');
    })(), (a, v) => openEffects(v));
  paintIcons($('#pBody'));
}
// which of these would use up rare or legendary produce
function rareNote(items) {
  const n = items.filter(i => i.lv >= 2 || i.f).reduce((a, i) => a + i.n, 0);
  return n ? ` (มีระดับหายาก ตำนาน หรือร่างเวท ${n} ชิ้น)` : '';
}
// the lowest levels first, up to the number needed
function pick(items, need) {
  return items.map(i => { const t = Math.min(need, i.n); need -= t; return { ...i, n: t }; }).filter(i => i.n > 0);
}
function sellAll(after) {
  let sum = 0;
  for (const it of bagList()) sum += priceOf(it) * it.n;
  if (!sum) return toast('ไม่มีผลผลิตให้ขาย');
  ask(`ขายผลผลิตทั้งหมด ได้ ${sum} เหรียญ${rareNote(bagList())}`, () => { SFX.play('coin'); S.bag = {}; S.money += sum; toast(`ได้ ${sum} เหรียญ`); save(); if (after) after(); }, after);
}
// one or all of a single kind; rare ones ask first
function sellItem(k, n) {
  const it = bagList().find(i => i.k === k); if (!it) return;
  const count = Math.min(n, it.n), sum = priceOf(it) * count;
  const go = () => { SFX.play('coin'); S.bag[k] -= count; S.money += sum; toast(`ขาย ${CROPS[it.id].name} ×${count} ได้ ${sum} เหรียญ`); save(); openShop(); };
  if (it.lv >= 2 || it.f) ask(`ขาย ${CROPS[it.id].name} ระดับ${LEVELS[it.lv].name} ${formName(it.f)} ×${count} ได้ ${sum} เหรียญ`, go, openShop); else go();
}
function bagRows() {
  const items = bagList();
  if (!items.length) return '<p class="note">ยังไม่มีผลผลิตในกระเป๋า</p>';
  const total = items.reduce((a, i) => a + priceOf(i) * i.n, 0);
  return items.map(it => `<div class="row">${veg(it.id, it.n)}<div class="grow"><b>${CROPS[it.id].name}</b> · ${LEVELS[it.lv].name}${it.f ? ' · ' + formName(it.f) : ''}
    <div class="note">ชิ้นละ ${priceOf(it)} เหรียญ · คลัง ${inBag(it.id)}/${barnCap()}</div></div>
    <span class="acts"><button data-a="sell1" data-v="${it.k}">ขาย 1</button>
    <button data-a="sellk" data-v="${it.k}">ขายหมด ${priceOf(it) * it.n}</button></span></div>`).join('') +
    `<div class="row"><div class="grow note">ขายทุกอย่างในกระเป๋า</div><button data-a="sell">ขายทั้งหมด ${total}</button></div>`;
}
function newOrder() {
  const ids = S.day < 4 ? ['morning', 'kale'] : PLAIN;
  const id = ids[Math.floor(Math.random() * ids.length)], n = id === 'pumpkin' ? 1 : 2 + Math.floor(Math.random() * 3);
  S.order = { id, n, pay: Math.round(CROPS[id].sell * n * 1.8), done: false };
}
let shopTab = 'sell';
function openShop() {
  if (!S.order) newOrder();
  const o = S.order, have = bagList().filter(i => i.id === o.id).reduce((a, i) => a + i.n, 0);
  let html = tabBar([['sell', 'ขายของ'], ['seeds', 'ซื้อเมล็ด']], shopTab);
  if (shopTab === 'sell') html += `<h3>คำสั่งซื้อวันนี้</h3><div class="row">${veg(o.id, have)}<div class="grow">${CROPS[o.id].name} ×${o.n} ได้ ${orderPay(o.pay)} เหรียญ
    <div class="note">มี ${have}</div></div><button data-a="order" ${o.done || have < o.n ? 'disabled' : ''}>${o.done ? 'ส่งแล้ว' : 'ส่งของ'}</button></div>
    ${potionOrderRow()}
    <h3>ของในกระเป๋า</h3>${bagRows()}${goodsRows()}${potionList().length ? '<h3>ยาเวท</h3>' + potionRows('psell', p => `ขาย 1 · ${potionPrice(p.id, p.q)}`) : ''}`;
  else html += PLAIN.map(id => [id, CROPS[id]]).map(([id, d]) => `<div class="row">${veg(id, held(id))}<div class="grow">${d.name}
    <div class="note">${d.days} วัน · เมล็ด ${seedPrice(id)} · ขาย ${d.sell} · มีเมล็ด ${S.seeds[id] || 0}<br>คลัง ${held(id)}/${barnCap()} (รวมที่ปลูกอยู่)${full(id) ? ' <span class="full">เต็ม ไปขายก่อน</span>' : ''}</div></div>
    <span class="acts"><button data-a="buy" data-v="${id}" ${full(id) || S.money < seedPrice(id) ? 'disabled' : ''}>ซื้อ 1</button>
    <button data-a="buy5" data-v="${id}" ${full(id) || S.money < seedPrice(id) * 5 ? 'disabled' : ''}>ซื้อ 5</button></span></div>`).join('');
  const bigger = BARN[(S.barn || 0) + 1];
  if (shopTab === 'seeds' && bigger) html += `<h3>ขยายคลัง</h3><div class="row"><div class="grow">เก็บได้ชนิดละ ${bigger.cap} (ตอนนี้ ${barnCap()})</div><button data-a="barn" ${S.money < bigger.cost ? 'disabled' : ''}>${bigger.cost}</button></div>`;
  const nx = PLOTS[S.plot + 1];
  if (nx && shopTab === 'seeds') html += `<h3>ขยายแปลง</h3><div class="row"><div class="grow">เป็น ${nx.size}×${nx.size} ช่อง</div><button data-a="plot" ${S.money < nx.cost ? 'disabled' : ''}>${nx.cost}</button></div>`;
  panel(`ตลาดหมู่บ้าน · ${S.money} เหรียญ`, html, (a, v) => {
    if (a === 'tab') { shopTab = v; openShop(); toTop(); }
    if (a === 'buy' || a === 'buy5') { const n = a === 'buy' ? 1 : 5; S.money -= seedPrice(v) * n; S.seeds[v] = (S.seeds[v] || 0) + n; drawSeeds(); openShop(); }
    if (a === 'barn') { const b = BARN[(S.barn || 0) + 1]; if (b && S.money >= b.cost) { S.money -= b.cost; S.barn = (S.barn || 0) + 1; save(); drawSeeds(); SFX.play('coin'); } openShop(); }
    if (a === 'sell') sellAll(openShop);
    if (a === 'goods') { sellGoods(v); openShop(); }
    if (a === 'psell') { sellPotion(v); openShop(); }
    if (a === 'porder') { sendPotion(); openShop(); }
    if (a === 'sell1') sellItem(v, 1);
    if (a === 'sellk') sellItem(v, Infinity);
    if (a === 'order') {
      const use = pick(bagList().filter(i => i.id === o.id).sort((p, q) => priceOf(p) - priceOf(q)), o.n);
      const go = () => { for (const it of use) S.bag[it.k] -= it.n; o.done = true; count('order'); SFX.play('coin'); S.money += orderPay(o.pay); save(); openShop(); };
      if (rareNote(use)) ask(`ส่งของตามคำสั่งซื้อ${rareNote(use)}`, go, openShop); else go();
    }
    if (a === 'plot') {
      const h = house(), end = [PLOT_X + nx.size, PLOT_Y + nx.size];
      if (h.x < end[0] && h.x + h.w > PLOT_X && h.y < end[1] && h.y + h.h > PLOT_Y) { closePanel(); return toast('บ้านขวางแปลงใหม่อยู่ ย้ายบ้านก่อน'); }
      S.money -= nx.cost; S.plot++;
      // whatever stood on the new ground moves out of the way
      for (const k of Object.keys(S.rocks)) { const [x, y] = k.split(',').map(Number); if (inPlot(x, y)) { S.money += S.rocks[k] === 'ice' ? 40 : 200; delete S.rocks[k]; } }
      S.builds = S.builds.filter(b => { if (BUILDS[b.k].fixed) return true; const d = rectOf(b); for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) if (d.w * d.h > 1 && inPlot(b.x + i, b.y + j)) { S.store[b.k] = (S.store[b.k] || 0) + 1; return false; } return true; });
      openShop();
    }
  });
  paintIcons($('#pBody'));
}
function openTree() {
  const need = TREE_NEED[S.tree], hearts = (S.hearts || []).length;
  if (!need && !S.chapter && hearts) return panel('ต้นไม้แม่', `<p>หัวใจเมล็ด ${hearts}/3</p>
    <p class="note">${hearts < 3 ? heartHint() : 'ครบทั้ง 3 ดวงแล้ว รากของต้นไม้แม่กำลังเรียกหา'}</p>
    <div class="row"><button data-a="hearts" ${hearts < 3 ? 'disabled' : ''}>ถวายหัวใจเมล็ด</button></div>`, chapterEnd);
  panel('ต้นไม้แม่', need ? `<p>ต้นไม้ยังอ่อนแรง ส่งผลผลิตเพื่อฟื้น: ${S.given}/${need}</p>
    <p class="note">ขั้นต่อไปปลดล็อกเวท ${S.tree === 0 ? SPELLS.root.name : SPELLS.moonlight.name}</p>
    <div class="row"><button data-a="give">ส่งผลผลิตทั้งหมดที่มี (ระดับต่ำก่อน)</button></div>`
    : S.chapter ? '<p>หัวใจเมล็ดทั้งสามเต้นอยู่ในลำต้น หมอกเวทจะอยู่กับเกาะนี้ตลอดไป ขอบคุณนะ นักปลูก</p><p class="note">จบบทที่ 1 · มานาสูงสุด +20</p>'
    : '<p>ต้นไม้แม่ตื่นเต็มที่แล้ว แต่ยังอ่อนแรง หัวใจเมล็ด 3 ดวงหลับอยู่ในถ้ำรากลึกของเกาะป่าหมอก</p>', () => {
    const use = pick(bagList().sort((p, q) => priceOf(p) - priceOf(q)), need - S.given);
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
// the end of the first chapter: the three hearts go back into the tree
function chapterEnd() {
  if (S.chapter || (S.hearts || []).length < 3) return;
  S.chapter = 1; S.money += 1500; S.mana = maxMana(); SFX.play('cast'); save();
  for (let i = 0; i < 5; i++) puff(TREE.x + 0.5 + i * 0.5, TREE.y + 1.5, i % 2 ? [1, 0.5, 0.75] : [0.3, 1, 0.9], 24);
  panel('จบบทที่ 1: หมอกเวทคืนสู่เกาะ', `<p>หัวใจเมล็ดทั้งสามจมลงในลำต้น รากของต้นไม้แม่สว่างวาบ หมอกเวทไหลกลับมาห่มเกาะ และครั้งนี้มันจะไม่จางอีก</p>
    <p>ท่านหมอกยิ้มเป็นครั้งแรก "เจ้าไม่ได้แค่ปลูกผัก เจ้าปลูกเกาะนี้ขึ้นมาใหม่"</p>
    <p class="note">ได้ 1,500 เหรียญ · มานาสูงสุด +20 ตลอดไป</p>`);
}
function openHouse() {
  const nx = HOUSES[S.house + 1];
  let html = `<p>${HOUSES[S.house].name}</p><div class="row"><div class="grow">เข้านอน จบวัน ฟื้นพลังงานและมานา</div><button data-a="sleep">นอน</button></div>`;
  html += NAPS.filter(([h]) => napTime(h) > S.time).map(([h, name]) => `<div class="row"><div class="grow">งีบถึง${name}<div class="note">ไม่ข้ามวัน ผักยังไม่โต</div></div><button data-a="nap" data-v="${h}">งีบ</button></div>`).join('');
  if (nx) html += `<div class="row"><div class="grow">อัปเกรดเป็น ${nx.name}<div class="note">${nx.perk}</div></div><button data-a="up" ${S.money < buildPrice(nx.cost) ? 'disabled' : ''}>${buildPrice(nx.cost)}</button></div>`;
  if (S.house >= 3) html += `<div class="row"><div class="grow">ห้องเพาะ: สุ่มระดับต้นที่ใกล้บ้านที่สุดใหม่ (ระดับธรรมดา)</div><button data-a="roll" ${S.rerolled === S.rday ? 'disabled' : ''}>สุ่ม</button></div>`;
  panel('บ้าน', html, (a, v) => {
    if (a === 'sleep') { closePanel(); sleep(); }
    if (a === 'nap') { closePanel(); nap(+v); }
    if (a === 'up') { S.money -= buildPrice(nx.cost); S.house++; openHouse(); toast(`บ้านเป็น${nx.name}แล้ว`); }
    if (a === 'roll') {
      const h = house(), far = k => { const [x, y] = k.split(',').map(Number); return Math.hypot(x + 0.5 - h.x - h.w / 2, y + 0.5 - h.y - h.h / 2); };
      const c = Object.entries(S.cells).filter(([, c]) => c.crop && c.lv === 0 && !ripe(c)).sort((p, q) => far(p[0]) - far(q[0])).map(e => e[1])[0];
      if (!c) return toast('ไม่มีต้นระดับธรรมดาให้สุ่ม');
      c.lv = rollLevel(); S.rerolled = S.rday; toast(`${CROPS[c.crop].name}: ระดับ${LEVELS[c.lv].name}`); openHouse();
    }
  });
}
function sleep(forced) {
  if (S.away) goHome();
  if (build) endBuild();
  while (impWater(true));   // the spirit finishes its round while you sleep
  const carrotOk = c => c.wetNight || c.moonlit || inGreenhouse();
  let grown = 0, warmed = 0;
  // a grown chili keeps the tiles around it warm: watered neighbours sometimes grow an extra step
  const warm = new Set();
  for (const [k, c] of Object.entries(S.cells)) if (c.crop === 'chili' && ripe(c)) {
    const [x, y] = k.split(',').map(Number); for (const [dx, dy] of Object.values(DV)) warm.add(key(x + dx, y + dy));
  }
  const linkGrow = {}; let linked = 0;
  for (const k of plantKeys()) linkGrow[k] = buffs(k).grow;
  for (const [k, c] of Object.entries(S.cells)) {
    if (!c.crop) { c.w = false; continue; }
    const d = CROPS[c.crop];
    if (c.w && c.g < daysOf(c) && (!d.night || carrotOk(c))) { c.g++; grown++; if (c.g < daysOf(c) && warm.has(k) && Math.random() < 0.3) { c.g++; warmed++; } if (c.g < daysOf(c) && Math.random() < (linkGrow[k] || 0)) { c.g++; linked++; } }
    c.w = false; c.wetNight = false;
  }
  keepBuffs();
  S.day++; S.time = 0; S.mana = maxMana(); S.skill = null; S.en = forced ? 60 : maxEn();
  // morning helpers: jade kale waters its neighbours, fairy shrines water around themselves
  for (const [k, c] of Object.entries(S.cells)) if (c.crop === 'kale' && c.g > 0) {
    const [x, y] = k.split(',').map(Number); for (const [dx, dy] of Object.values(DV)) wet(x + dx, y + dy);
  }
  for (const b of S.builds) if (b.k === 'shrine') for (let y = b.y - 2; y < b.y + 3; y++) for (let x = b.x - 2; x < b.x + 3; x++) wet(x, y);
  // daily things (windmill, orders, villagers, bench) come round again only after a real day's play
  const full = forced || (S.awake || 0) >= MIN_AWAKE;
  if (full) { S.rday++; newOrder(); }
  S.awake = 0;
  const mill = full && has('windmill') ? 40 : 0; S.money += mill;
  if (full && has('shroombed')) { S.goods = S.goods || {}; S.goods.shroom = (S.goods.shroom || 0) + 2; }
  SFX.play('sleep');
  fx = []; S.sparkle = null; wakeUp(); P.dir = 'south';
  save();
  toast(`${forced ? 'ดึกเกินไป เผลอหลับ · ' : ''}วันที่ ${S.day} · ผักโตขึ้น ${grown} ต้น${warmed ? ` · พริกเพลิงอุ่นให้โตเพิ่ม ${warmed} ต้น` : ''}${linked ? ` · คู่หูช่วยให้โตเพิ่ม ${linked} ต้น` : ''}${mill ? ` · กังหันลมได้ ${mill} เหรียญ` : ''}${full ? '' : ' · นอนเร็วไป กังหันลมและของประจำวันยังไม่รีเซ็ต'}`, full ? 3.5 : 5);
  rescue();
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
const SHELVES = [['deco', 'ตกแต่ง'], ['use', 'ใช้งาน'], ['forest', 'จากป่า']];
const USEFUL = ['cauldron', 'bench', 'fountain', 'windmill', 'marketbox', 'crate', 'shrine', 'greenhouse'];
const shelfOf = (k, d) => d.goods ? 'forest' : USEFUL.includes(k) ? 'use' : 'deco';
let buildTab = 'deco';
const thumb = d => `<img class="thumb" src="assets/${d.img}.png" alt="">`;
function openBuild() {
  let html = `<div class="duo"><button data-a="move">ย้ายของที่วางแล้ว</button><button data-a="pick">เก็บเข้าโกดัง</button></div>`;
  const st = Object.entries(S.store).filter(e => e[1] > 0);
  if (st.length) html += '<h3>โกดัง</h3>' + st.map(([k, n]) => `<div class="row">${thumb(BUILDS[k])}<div class="grow"><b>${BUILDS[k].name}</b> ×${n}</div>
    <span class="acts"><button data-a="place" data-v="${k}">วาง</button><button data-a="sellb" data-v="${k}">ขาย ${Math.floor(BUILDS[k].cost / 2)}</button></span></div>`).join('');
  html += '<h3>สร้าง</h3>' + tabBar(SHELVES, buildTab);
  html += Object.entries(BUILDS).filter(([k, d]) => !d.fixed && shelfOf(k, d) === buildTab).map(([k, d]) => `<div class="row">${thumb(d)}<div class="grow"><b>${d.name}</b> <span class="note">${d.w}×${d.h}</span><div class="note">${d.desc || ''}${goodsNeed(d)}</div></div>
    <button data-a="buy" data-v="${k}" ${S.money < buildPrice(d.cost) || !hasGoods(d) || (k === 'cauldron' && farmerLv() < CAULDRON_LV) ? 'disabled' : ''}>${buildPrice(d.cost)} เหรียญ</button></div>`).join('');
  panel('โหมดจัดสวน', html, (a, v) => {
    if (a === 'tab') { buildTab = v; return openBuild(); }
    if (a === 'sellb') { S.store[v]--; S.money += Math.floor(BUILDS[v].cost / 2); return openBuild(); }
    closePanel();
    build = a === 'buy' ? { mode: 'buy', item: v } : a === 'place' ? { mode: 'store', item: v } : { mode: a, item: null };
    $('#menu [data-open=build]').textContent = 'เลิกจัด';
    spellLabel();
    toast(a === 'move' ? 'หันหน้าเข้าหาของหรือบ้าน กด "หยิบ" แล้วกด "หมุน" ได้' : a === 'pick' ? 'หันหน้าเข้าหาของ แล้วกด "วาง" เพื่อเก็บ' : 'กรอบเขียววางได้ ส้มคือมีของอยู่ แดงวางไม่ได้ กด "หมุน" เปลี่ยนทิศ', 3.5);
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
// why the last spot was refused, to tell the player what is already there
let occupied = '';
function canPlace(r) {
  const no = what => { occupied = what; return null; };
  // the player's whole body, not just the tile under their feet
  if (build.item !== 'path' && S.x + 0.25 >= r.x && S.x - 0.25 < r.x + r.w && S.y + 0.15 >= r.y && S.y - 0.1 < r.y + r.h) return no('คุณยืนอยู่ตรงนั้น ถอยออกมาก่อน');
  const under = new Set();
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    if (!inIsland(x, y)) return no('วางนอกเกาะไม่ได้');
    if (blocked(x, y)) return no('ตรงนี้มีของในฉากอยู่แล้ว');
    if (water(x, y)) return no('วางบนน้ำไม่ได้');
    if (S.rocks[key(x, y)]) return no('ตรงนี้มีหินอยู่ เก็บออกก่อน');
    if (inRect(x, y, STALL)) return no('ตรงนี้มีแผงตลาดอยู่แล้ว');
    if (inRect(x, y, TREE)) return no('ตรงนี้มีต้นไม้แม่อยู่แล้ว');
    if (inRect(x, y, PORTAL)) return no('ตรงนี้มีประตูรากไม้อยู่แล้ว');
    const c = cellAt(x, y);
    if (c && c.crop) return no(`ตรงนี้มี${CROPS[c.crop].name}ปลูกอยู่ เก็บหรือขุดออกก่อน`);
    if (build.item !== 'path' && NPC_TILES.includes(key(x, y))) return no('ตรงนี้มีชาวบ้านยืนอยู่');
    const b = buildAt(x, y); if (b) { if (b.k === 'house') return no('ตรงนี้มีบ้านอยู่แล้ว'); under.add(b); }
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
  if (!under) return toast(occupied);
  // the very same thing in the very same place: nothing to replace, and nothing is charged
  const twin = under.find(b => b.k === build.item && b.x === r.x && b.y === r.y && (b.r || 0) === (build.r || 0));
  if (twin) return toast(`ตรงนี้มี${BUILDS[twin.k].name}อยู่แล้ว`);
  const d = BUILDS[build.item];
  const go = () => {
    if (build.mode === 'buy') { if (S.money < buildPrice(d.cost)) return toast('เงินไม่พอ'); if (!hasGoods(d)) return toast('ของจากป่าไม่พอ'); S.money -= buildPrice(d.cost); for (const [k, n] of Object.entries(d.goods || {})) S.goods[k] -= n; }
    if (build.mode === 'store') { if (!(S.store[build.item] > 0)) return endBuild(); S.store[build.item]--; }
    for (const b of under) { S.builds.splice(S.builds.indexOf(b), 1); S.store[b.k] = (S.store[b.k] || 0) + 1; }
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) delete S.cells[key(r.x + i, r.y + j)];
    S.builds.push({ k: build.item, x: r.x, y: r.y, r: build.r || 0 });
    if (build.mode === 'move') { build.item = null; build.from = null; }
    else if (build.mode === 'store' && !(S.store[build.item] > 0)) endBuild();
  };
  if (under.length) ask(`ตรงนี้มีของอยู่แล้ว: ${[...new Set(under.map(b => BUILDS[b.k].name))].join(', ')}<br>ต้องการวางทับไหม ของเดิมจะเก็บเข้าโกดัง`, go); else go();
}

// ---------- ground ----------
const ground = document.createElement('canvas'); ground.width = MW * 32; ground.height = MH * 32;
let groundTex = null, groundSig = '', runeTex = null, runeSize = 0;
// the moon pond on the right, and the pool that feeds the waterfall
const POOLS = [{ x: 20.4, y: 12.5, rx: 2.25, ry: 1.8 }, { x: 5.1, y: 16.6, rx: 1.25, ry: 2 }];
const noise = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
// pixel water: bands of depth with a ragged edge, soft swells, and a ring of stones
function paintPool(g, p) {
  const cx = p.x * 32, cy = p.y * 32, rx = p.rx * 32, ry = p.ry * 32;
  for (let y = cy - ry - 8; y < cy + ry + 8; y += 2) for (let x = cx - rx - 8; x < cx + rx + 8; x += 2) {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (noise(x >> 2, y >> 2) - 0.5) * 0.07;
    if (d > 1.1) continue;
    const swell = Math.sin(x * 0.13 + Math.sin(y * 0.09) * 2) + Math.sin(y * 0.21 - x * 0.05);
    g.fillStyle = d > 1.02 ? '#24505c' : d > 0.95 ? '#d8fbff' : d > 0.86 ? '#7fd6e2'
      : d > 0.62 ? (swell > 1.1 ? '#6cc7df' : '#48a6cb') : d > 0.35 ? (swell > 1.2 ? '#54acd4' : '#368cbd') : (swell > 1.3 ? '#3f93c4' : '#2a74a8');
    g.fillRect(x, y, 2, 2);
  }
  const n = Math.round((p.rx + p.ry) * 9);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + noise(i, p.x) * 0.2, w = 4 + noise(i, 3) * 4;
    const x = cx + Math.cos(a) * (rx + 6), y = cy + Math.sin(a) * (ry + 6);
    g.fillStyle = '#3d3650'; g.beginPath(); g.ellipse(x, y + 2, w, w * 0.75, 0, 0, 7); g.fill();
    g.fillStyle = noise(i, 7) > 0.5 ? '#8a86a8' : '#76728f'; g.beginPath(); g.ellipse(x, y, w, w * 0.7, 0, 0, 7); g.fill();
    g.fillStyle = '#b9b5d4'; g.fillRect(x - w / 2, y - w / 2, w * 0.7, 2);
  }
  if (p.x > 12) {   // the moon resting in the pond
    for (const [r, col] of [[24, 'rgba(190,240,255,.3)'], [17, '#e4fdff']]) { g.fillStyle = col; g.beginPath(); g.arc(cx, cy - 6, r, 0, 7); g.fill(); }
    g.fillStyle = '#bfeaf2'; for (const [dx, dy, r] of [[-6, -3, 5], [5, 4, 4], [3, -8, 3]]) { g.beginPath(); g.arc(cx + dx, cy - 6 + dy, r, 0, 7); g.fill(); }
  }
}
// glints that drift across the water and fade in and out
function ripples(now) {
  for (const p of POOLS) for (let i = 0, n = Math.round(p.rx * p.ry * 6); i < n; i++) {
    const t = now * (0.25 + noise(i, 1) * 0.2) + noise(i, 2), k = t % 1, turn = Math.floor(t);
    const a = noise(i, turn) * Math.PI * 2, r = Math.sqrt(noise(turn, i)) * 0.8;
    const w = Math.sin(k * Math.PI) * (0.14 + noise(i, 5) * 0.2);
    if (w < 0.05) continue;
    R.floor(R.white, p.x + Math.cos(a) * r * p.rx + k * 0.3 - w / 2, p.y + Math.sin(a) * r * p.ry, w, 0.06, [0, 0, 1, 1], [0.72, 0.95, 1, 1], 0.015);
  }
}
function paintGround() {
  const sig = S.plot + '|' + Object.entries(S.cells).map(([k, c]) => k + (c.w ? 'w' : '') + (c.ref ? 'r' + (S.cells[c.ref].w ? 'w' : '') : '')).join(';');
  if (sig === groundSig) return;
  groundSig = sig;
  const g = ground.getContext('2d'), W = MW * 32, H = MH * 32;
  g.clearRect(0, 0, W, H);
  const shore = new Path2D();
  for (let i = 0; i <= 200; i++) {
    const a = i / 200 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    shore[i ? 'lineTo' : 'moveTo'](W / 2 + Math.sign(c) * Math.sqrt(Math.abs(c)) * W / 2, H / 2 + Math.sign(s) * Math.sqrt(Math.abs(s)) * H / 2);
  }
  g.save(); g.clip(shore);
  g.fillStyle = g.createPattern(img['map/grass'], 'repeat'); g.fillRect(0, 0, W, H);
  for (const p of POOLS) paintPool(g, p);
  // stone paths from the plot to the tree, the house, the stall and the front edge
  const stones = img['map/stones'], mid = PLOT_X + plotSize() / 2, foot = PLOT_Y + plotSize();
  for (const [a, b, c, d] of [[12.5, PLOT_Y, 12.5, 3.3], [PLOT_X + plotSize(), 8, 18.5, 5.5], [PLOT_X + plotSize(), 9.5, 19, 9.5], [mid, foot, mid, MH]]) {
    const len = Math.hypot(c - a, d - b);
    if (len < 0.6 || (b === PLOT_Y && d > b)) continue;
    g.strokeStyle = '#6d5548'; g.lineWidth = 30; g.lineCap = 'round';
    g.beginPath(); g.moveTo(a * 32, b * 32); g.lineTo(c * 32, d * 32); g.stroke();
    for (let t = 0; t < len; t += 0.8) g.drawImage(stones, 0, 0, stones.width, 30, (a + (c - a) * t / len) * 32 - 17, (b + (d - b) * t / len) * 32 - 13, 34, 27);
  }
  // the garden's bare soil, ready to till
  const side = plotSize() * 32;
  g.fillStyle = '#5d4150'; g.fillRect(PLOT_X * 32, PLOT_Y * 32, side, side);
  for (let i = 0; i < plotSize() * plotSize() * 7; i++) { g.fillStyle = i % 2 ? '#6e4d58' : '#4d3544'; g.fillRect(PLOT_X * 32 + (i * 53) % (side - 4), PLOT_Y * 32 + (i * 97) % (side - 3), 4, 3); }
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const c = S.cells[key(x, y)];
    if (c) {
      g.drawImage(img.tiles_grass, 0, 0, 32, 32, x * 32 + 1, y * 32 + 1, 30, 30);
      if (cellAt(x, y).w) { g.fillStyle = 'rgba(20,40,110,.38)'; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); }
    }
  }
  const n = plotSize() * 32;
  for (const [col, w, dash] of [['#3d3650', 12, []], ['#8a86a8', 8, [13, 3]]]) {
    g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash);
    g.beginPath(); g.roundRect ? g.roundRect(PLOT_X * 32 - 5, PLOT_Y * 32 - 5, n + 10, n + 10, 14) : g.rect(PLOT_X * 32 - 5, PLOT_Y * 32 - 5, n + 10, n + 10); g.stroke();
  }
  g.setLineDash([]);
  g.strokeStyle = '#1d4a4a'; g.lineWidth = 14; g.stroke(shore);
  g.restore();
  if (!groundTex) groundTex = R.texture(ground); else R.update(groundTex, ground);
}
// the rune circle round the plot, drawn to fit its current size
const runeRadius = () => plotSize() * 0.72 + 0.7;
function paintRunes() {
  if (runeSize === plotSize()) return;
  runeSize = plotSize();
  const r = runeRadius() * 32, c = document.createElement('canvas'); c.width = c.height = Math.ceil(r * 2 + 8);
  const g = c.getContext('2d'), m = c.width / 2;
  g.strokeStyle = '#b8fff4';
  for (const [rr, w] of [[r, 4], [r - 22, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(m, m, rr, 0, 7); g.stroke(); }
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = Math.floor(r * 6.28 / 22);
  g.lineWidth = 2;
  for (let i = 0; i < count; i++) {
    g.save(); g.translate(m, m); g.rotate(i / count * Math.PI * 2); g.translate(0, -r + 11);
    g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 7);
    for (let k = 0; k < 2; k++) { const y = -7 + Math.floor(rnd() * 3) * 5; g.moveTo(0, y); g.lineTo(rnd() < 0.5 ? -5 : 5, y + (rnd() < 0.5 ? 5 : -3)); }
    g.stroke(); g.restore();
  }
  if (!runeTex) runeTex = R.texture(c); else R.update(runeTex, c);
}
// rock hanging under the shore, and the water spilling over it
// The rock under the island: one painted strip, bent along the front of the shore.
const UNDER_H = 4;   // tiles
let under = null;
function buildUnderside() {
  const pts = [], N = 160;
  for (let i = 0; i <= N; i++) {
    const a = -0.45 + (Math.PI + 0.9) * i / N, c = Math.cos(a), s = Math.sin(a);
    pts.push([MW / 2 + Math.sign(c) * Math.sqrt(Math.abs(c)) * MW / 2, MH / 2 + Math.sign(s) * Math.sqrt(Math.abs(s)) * MH / 2]);
  }
  const len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const W = Math.min(2048, Math.ceil(len[N] * 32)), H = UNDER_H * 32, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), beads = [];
  // how far the rock reaches in each column: deepest in the middle, broken into points
  const depth = x => {
    const mid = 1 - Math.pow(Math.abs(x / W - 0.5) * 2, 2), k = x / 46, i = Math.floor(k), t = k - i;
    const tip = 1 - Math.abs(t - 0.5) * 2;   // one hanging point per 46 px
    return H * (0.3 + 0.27 * mid + (0.12 + 0.28 * noise(i, 9)) * tip * tip) + (noise(x >> 3, 5) - 0.5) * 7;
  };
  const tones = [['#6b4f63', '#54384f', '#3d2840'], ['#7a5a62', '#5f404e', '#452b3c'], ['#5d4a68', '#483655', '#33253f']];
  const S0 = 17;
  for (let x = 0; x < W; x += 2) {
    const d = Math.min(H, depth(x));
    for (let y = 0; y < d; y += 2) {
      // boulders: the two nearest jittered centres give the stone and the crack between stones
      let a = 1e9, b = 1e9, id = 0, ly = 0;
      const gx = Math.floor(x / S0), gy = Math.floor(y / S0);
      for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
        const px = (i + 0.15 + noise(i, j) * 0.7) * S0, py = (j + 0.15 + noise(j, i + 31) * 0.7) * S0, q = Math.hypot(x - px, (y - py) * 1.15);
        if (q < a) { b = a; a = q; id = noise(i + 7, j + 3); ly = y - py; } else if (q < b) b = q;
      }
      const t = tones[Math.floor(id * 3)];
      g.fillStyle = b - a < 2.6 || d - y < 3 ? '#241830' : ly < -4 ? t[0] : ly < 4 ? t[1] : t[2];
      g.fillRect(x, y, 2, 2);
      const fade = Math.max(0, y / H - 0.3) * 0.9;   // the deeper, the more it melts into the dusk
      if (fade > 0) { g.fillStyle = `rgba(52,34,86,${fade})`; g.fillRect(x, y, 2, 2); }
    }
    // turf hanging over the lip
    const lip = 8 + Math.floor(noise(x >> 3, 2) * 9) + (noise(x >> 1, 4) > 0.86 ? 7 : 0);
    g.fillStyle = '#2f6a5c'; g.fillRect(x, 0, 2, lip);
    g.fillStyle = '#1d4a4a'; g.fillRect(x, lip - 3, 2, 3);
    g.fillStyle = '#4f8f6e'; g.fillRect(x, 0, 2, 3 + (noise(x >> 2, 8) > 0.6 ? 2 : 0));
  }
  for (let i = 0, x = 20; x < W - 10; i++, x += 46 + Math.floor(noise(i, 12) * 50)) {
    const n = 18 + Math.floor(noise(i, 13) * 46);
    let vx = x;
    for (let y = 6; y < n; y += 2) {
      vx = x + Math.round(Math.sin(y * 0.11 + i) * 2) * 2;
      g.fillStyle = '#2c8079'; g.fillRect(vx, y, 2, 2);
      if (y % 12 === 0) { g.fillStyle = '#3fb49a'; g.fillRect(vx + 2, y, 4, 2); }
    }
    g.fillStyle = '#9ff7ff'; g.fillRect(vx - 2, n, 6, 6); g.fillStyle = '#fff'; g.fillRect(vx, n + 2, 2, 2);
    beads.push([vx / W * len[N], n / 32]);
  }
  // where each bead hangs in the world, for its glow
  const at = s => { let i = 1; while (i < N && len[i] < s) i++; const t = (s - len[i - 1]) / (len[i] - len[i - 1]);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
  under = { tex: R.texture(cv), pts, len, glows: beads.map(([s, y]) => [...at(Math.min(s, len[N])), y]) };
}
function drawIsland(now) {
  if (!under) buildUnderside();
  const { pts, len, glows } = under, total = len[len.length - 1];
  const foot = ([x, z]) => [MW / 2 + (x - MW / 2) * 0.95, -UNDER_H, MH / 2 + (z - MH / 2) * 0.97];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], side = 0.72 + 0.28 * Math.max(0, Math.sin(-0.45 + (Math.PI + 0.9) * i / 160));
    R.wall(under.tex, [[a[0], 0, a[1]], [b[0], 0, b[1]], foot(b), foot(a)], [len[i - 1] / total, 0, len[i] / total, 1], [side, side, side, 1]);
  }
  glows.forEach(([x, z, y], i) => R.glow(x, -y, z + 0.1, 0.7, [0.45, 0.95, 1], 0.35 + 0.25 * Math.sin(now * 1.6 + i)));
  const o = (now * 0.9) % 1;
  // the home pool spills at the left; in the mist forest the stream pours off along its whole width
  for (const [x, p] of S.away === 'stream' ? [[11.4, 0], [12.05, 0.45], [12.7, 0.2], [13.35, 0.7]] : S.away ? [] : [[4.6, 0], [5.5, 0.37]]) {
    const z = edgeZ(x, 1) + 0.04, v = (o + p) % 1, H = 3.4;
    if (v > 0.01) R.sprite(tex['map/fall'], x, z, 0.75, H * v, { ay: 0, uv: [0, 1 - v, 1, 1] });
    R.sprite(tex['map/fall'], x, z, 0.75, H * (1 - v), { ay: 0, lift: -H * v, uv: [0, 0, 1, 1 - v] });
    R.glow(x, -H, z + 1, 1.6, [0.5, 0.8, 1], 0.5);
  }
}

// ---------- drawing ----------
function puff(x, z, c, n = 8) { for (let i = 0; i < n; i++) fx.push({ x: x + (Math.random() - 0.5) * 0.7, y: 0.1, z: z + (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random(), t: 0.9, c }); }
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function daylight() {
  const h = 6 + S.time / DAY_SECONDS * 20;    // 6..26
  const keys = [[6, [0.96, 0.86, 0.92], [0.66, 0.52, 0.72]], [9, [1.04, 1.02, 1.08], [0.52, 0.48, 0.72]], [16, [1.04, 0.98, 1.04], [0.52, 0.46, 0.72]],
    [18.5, [0.98, 0.72, 0.72], [0.7, 0.45, 0.66]], [20.5, [0.42, 0.44, 0.74], [0.16, 0.13, 0.34]], [26, [0.36, 0.38, 0.68], [0.1, 0.08, 0.24]]];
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
const itemUV = n => { const c = n % 10, r = Math.floor(n / 10); return [c / 10, r / 5, (c + 1) / 10, (r + 1) / 5]; };
const item = (n, x, z, s, o = {}) => R.sprite(tex.items, x, z, s, s, { ay: 0.9, uv: itemUV(n), ...o });

// Fences are drawn from posts and rails so that they really turn: r even runs
// left-right, r odd runs front-back. A neighbour pointing at this tile joins it.
const WOOD = [0.66, 0.45, 0.25, 1], WOOD_TOP = [0.8, 0.6, 0.36, 1], WOOD_DARK = [0.34, 0.21, 0.12, 1];
// ---------- windmill ----------
// the tower is a picture without its sails; the sails are drawn here and turned every frame.
// per facing: hub position in the picture, how much the wheel is narrowed, and if it is behind the tower
const MILL = [[45, 40, 1, false], [57, 40, 0.3, false], [40, 34, 1, true], [23, 40, 0.3, false]];
let millTex = null;
function millTextures() {
  const sails = document.createElement('canvas'); sails.width = sails.height = 104;
  const g = sails.getContext('2d'), box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  for (let i = 0; i < 4; i++) {
    g.setTransform(1, 0, 0, 1, 52, 52); g.rotate(i * Math.PI / 2);
    box('#1b1210', 0, -50, 15, 38); box('#7a4a2a', 1, -49, 13, 36); box('#e8dfc4', 3, -47, 9, 32);
    for (let y = -41; y < -18; y += 7) box('#7a4a2a', 3, y, 9, 2);
    box('#7a4a2a', 7, -47, 1, 32);
    box('#1b1210', -3, -51, 6, 52); box('#8b5630', -2, -50, 4, 50); box('#b9784a', -2, -50, 1, 50);
  }
  const gem = document.createElement('canvas'); gem.width = gem.height = 16;
  const q = gem.getContext('2d'), sq = (c, x, y, w, h) => { q.fillStyle = c; q.fillRect(x, y, w, h); };
  sq('#10303a', 1, 1, 14, 14); sq('#14c8d8', 2, 2, 12, 12); sq('#5ff0f4', 3, 3, 8, 8); sq('#e6ffff', 4, 4, 3, 3); sq('#0c93a8', 11, 5, 2, 8);
  millTex = { sails: R.texture(sails), gem: R.texture(gem) };
}
function drawMill(x, z, r, scale, now, o) {
  if (!millTex) millTextures();
  const name = turned('mill_body', r), I = img[name], [hx, hy, sx, behind] = MILL[img['mill_body_' + r] ? r : 0], k = scale / 32;
  art(name, x, z, scale, o);
  const px = x + (hx - I.width / 2) * k, py = (I.height - hy) * k;
  R.spin(millTex.sails, px, z + (behind ? -0.03 : 0.03), py, 104 * k, now * 1.2, sx, o);
  if (!behind) R.spin(millTex.gem, px, z + 0.06, py, 16 * k, 0, 1, o);
}

// ---------- things that move on buildings ----------
// drawn over the still picture; places are given in the picture's own pixels
function buildFx(name, pic, x, z, scale, now, night) {
  const I = img[pic]; if (!I) return;
  const k = scale / 32, seed = x * 7.3 + z * 3.1, t = (i, speed) => (now * speed + i * 0.37 + seed) % 1;
  const at = (px, py) => { const Y = (I.height - py) * k; return [x + (px - I.width / 2) * k, Y, z - Y * 0.3 + 0.04]; };
  const glow = (px, py, size, c, a) => { const p = at(px, py); R.glow(p[0], p[1], p[2], size, c, a); };
  const dot = (px, py, w, h, c) => { const p = at(px, py); R.sprite(R.white, p[0], p[2], w * k, h * k, { lift: p[1], col: [...c, 1] }); };
  const wave = (i, speed = 1) => Math.sin(now * speed + seed + i * 2.1);
  if (name === 'fountain') {   // drops thrown from the spout into the basin
    for (let i = 0; i < 14; i++) { const u = t(i, 0.9), side = i % 2 ? 1 : -1, reach = 7 + (i % 5) * 3; dot(29 + side * reach * u, 6 - 14 * u * (1 - u) + 27 * u * u, 3, 4, i % 3 ? [0.55, 0.92, 1] : [0.95, 1, 1]); }
    for (let i = 0; i < 4; i++) glow(14 + i * 10, 33 + 2 * wave(i, 3), 0.25, [0.5, 0.95, 1], 0.35 + 0.3 * wave(i, 4));
  } else if (name === 'marketbox') {   // the mirror screen shimmers and coins of light drift up
    glow(25, 38, 0.55 + 0.06 * wave(0, 3), [0.4, 0.9, 1], 0.35 + 0.15 * wave(1, 2.2));
    for (let i = 0; i < 4; i++) { const u = t(i, 0.3); glow(8 + 3 * wave(i, 2), 30 - 26 * u, 0.13, [1, 0.85, 0.35], 0.9 * (1 - u)); }
  } else if (name === 'shrine') {
    glow(24, 13 + wave(0, 9), 0.55 + 0.08 * wave(1, 13), [0.35, 0.75, 1], 0.55 + 0.15 * wave(2, 11));
    for (let i = 0; i < 4; i++) { const u = t(i, 0.6); dot(24 + 5 * wave(i, 3), 16 - 20 * u, 3, 3, [0.6, 0.95, 1]); }
    for (let i = 0; i < 3; i++) { const a = now * 1.4 + i * 2.1; glow(24 + 19 * Math.cos(a), 30 + 7 * Math.sin(a), 0.3, [0.5, 0.85, 1], 0.8); }
  } else if (name === 'lantern') {
    glow(8, 11, 0.45 + 0.05 * wave(0, 11) + 0.04 * wave(1, 23), [1, 0.7, 0.25], 0.5 + 0.12 * wave(2, 17));
    glow(8 + 9 * wave(3, 1.7), 8 + 6 * wave(4, 2.3), 0.12, [1, 0.9, 0.5], 0.3 + 0.6 * night);
  } else if (name === 'shroomlamp') {
    glow(24, 16, 1 + 0.12 * wave(0, 1.6), [0.35, 0.95, 1], 0.3 + 0.18 * wave(0, 1.6));
    for (let i = 0; i < 6; i++) { const u = t(i, 0.22); glow(24 + 15 * Math.sin(i * 2.4 + u * 4), 22 + 34 * u, 0.14, [0.6, 1, 1], 0.9 * (1 - u)); }
  } else if (name === 'shroombed') {
    for (let i = 0; i < 8; i++) { const u = t(i, 0.25); glow(20 + (i * 11) % 26 + 2 * wave(i, 2), 22 - 18 * u, 0.13, [0.5, 0.85, 1], 0.9 * (1 - u)); }
  } else if (name === 'totem') {
    glow(24, 30, 0.7, [0.4, 1, 0.5], 0.18 + 0.14 * wave(0, 1.8));
    for (let i = 0; i < 5; i++) { const a = now * 0.9 + i * 1.26; glow(24 + 19 * Math.cos(a), 34 - 16 * Math.sin(now * 0.5 + i * 1.7), 0.16, [0.6, 1, 0.5], 0.85); }
  } else if (name === 'well') {
    for (let i = 0; i < 5; i++) glow(14 + (i * 7) % 18, 9 + (i * 5) % 6, 0.2, [0.8, 1, 1], Math.max(0, wave(i, 2.6)) * 0.8);
  } else if (name === 'flowers') {
    for (let i = 0; i < 4; i++) { const u = t(i, 0.3); glow(12 + 9 * Math.sin(i * 1.9 + u * 3), 14 - 14 * u, 0.14, [0.6, 0.8, 1], Math.sin(u * Math.PI)); }
  } else if (name === 'arch') {   // petals drifting down
    for (let i = 0; i < 7; i++) { const u = t(i, 0.16); dot(10 + (i * 13) % 40 + 5 * Math.sin(u * 9 + i), 12 + 58 * u, 4, 3, i % 2 ? [1, 0.55, 0.75] : [1, 0.82, 0.9]); }
  } else if (name === 'greenhouse') {   // a glint running down the glass
    const u = t(0, 0.25);
    if (u < 0.6) glow(48 + 26 * u, 8 + 40 * u, 0.5, [0.95, 1, 1], Math.sin(u / 0.6 * Math.PI) * 0.7);
    for (let i = 0; i < 3; i++) glow(25 + i * 22, 50 + 8 * wave(i, 1.2), 0.13, [0.7, 1, 0.5], 0.2 + 0.6 * night);
  }
}
// smoke from the chimney, on the two houses whose chimney shows when they face front
function chimneySmoke(x, z, scale, now) {
  const at = { 0: [119, 14], 1: [52, 4] }[S.house], I = img[houseArt()];
  if (!at) return;
  for (let i = 0; i < 5; i++) {
    const u = (now * 0.22 + i * 0.2) % 1, Y = (I.height - at[1]) * scale / 32 + u * 1.4;
    R.glow(x + (at[0] - I.width / 2) * scale / 32 + u * 0.7 + 0.08 * Math.sin(now * 2 + i), Y, z - (I.height - at[1]) * scale / 32 * 0.3 + 0.04, 0.3 + u * 0.55, [0.62, 0.6, 0.75], 0.45 * (1 - u));
  }
}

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
  const o = { ax: c.ax, ay: c.ay, uv: [col / cols, row / rows, (col + 1) / cols, (row + 1) / rows] };
  R.sprite(t, S.x, S.y, c.w * s, c.h * s, o);
  R.sprite(t, S.x, S.y, c.w * s, c.h * s, { ...o, ghost: true, col: [1, 1, 1, 0.4] });
}
function frame(dt, now) {
  const d = daylight(), lights = [];
  if (S.away === 'cave') { d.amb = [0.62, 0.56, 0.82]; d.night = 1; }
  R.camera(Math.max(5, Math.min(MW - 5, S.x)), Math.max(4.5, Math.min(MH - 2.5, S.y - 0.3)));
  $('#sky').style.filter = `brightness(${0.78 - 0.45 * d.night})`;
  R.begin();
  if (S.away) forestScene(now, d, lights); else {
  paintGround();
  paintRunes();
  R.floor(groundTex, 0, 0, MW, MH);
  drawIsland(now);
  const rr = runeRadius() + 0.12, pcx = PLOT_X + plotSize() / 2, pcz = PLOT_Y + plotSize() / 2;
  R.floor(runeTex, pcx - rr, pcz - rr, rr * 2, rr * 2, [0, 0, 1, 1], [1, 1, 1, 1], 0.006);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + now * 0.15; R.glow(pcx + Math.cos(a) * runeRadius(), 0.15, pcz + Math.sin(a) * runeRadius(), 0.8, [0.3, 1, 0.9], 0.18 + 0.3 * d.night); }
  ripples(now);
  // lotus on the water
  R.glow(20.3, 0.1, 12.8, 2.6 + 0.15 * Math.sin(now), [0.55, 0.85, 1], 0.45 + 0.3 * d.night);
  for (const [x, z] of [[19.3, 12.2], [21.4, 12.4], [19.8, 13.8]]) R.floor(tex['map/lotus'], x, z, 0.85, 0.63, [0, 0, 1, 1], [1, 1, 1, 1], 0.02);
  for (const [a, b] of [[5.2, 10.4], [15.2, 17.2]]) for (let x = a; x <= b; x += 1) {
    const z = edgeZ(x, -1) + 0.45;
    R.sprite(R.white, x, z + 0.01, 0.2, 0.7, { col: WOOD_DARK }); R.sprite(R.white, x, z + 0.02, 0.13, 0.66, { col: WOOD });
    if (x + 1 <= b) for (const h of [0.22, 0.45]) R.sprite(R.white, x + 0.5, z, 1, 0.09, { lift: h, col: WOOD });
  }
  for (let i = 0; i < 14; i++) {
    const x = 2 + (i * 7.3) % 20 + Math.sin(now * 0.7 + i) * 0.5, z = 2 + (i * 4.9) % 14 + Math.cos(now * 0.5 + i * 2) * 0.4;
    R.glow(x, 0.8 + Math.sin(now * 2 + i) * 0.3, z, 0.22, [1, 0.95, 0.4], (0.35 + 0.65 * Math.abs(Math.sin(now * 2.3 + i))) * (0.5 + 0.5 * d.night));
  }
  for (const s of SCENERY) {
    if (!s.img) continue;
    const [x, z] = s.at || [s.x + s.w / 2, s.y + s.h - 0.1];
    art(s.img, x, z, s.s);
    if (s.light) { R.glow(x, 0.7, z + 0.05, 1.3, s.light, 0.25 + 0.5 * d.night); if (lights.length < 7) lights.push({ x, y: 1, z: z + 0.4, r: 3, c: s.light.map(v => v * d.night * 0.8) }); }
  }
  for (const b of S.builds) if (BUILDS[b.k].flat) R.floor(tex.path, b.x, b.y, 1, 1, [0, 0, 1, 1], [1, 1, 1, 1], 0.01);

  const he = S.builds.find(b => b.k === 'house'), h = house();
  if (he) { art(turned(houseArt(), he.r), h.x + h.w / 2, h.y + h.h, houseScale()); if (!he.r) chimneySmoke(h.x + h.w / 2, h.y + h.h, houseScale(), now); }
  lights.push({ x: h.x + h.w / 2, y: 0.8, z: h.y + h.h + 0.4, r: 4, c: [1.1 * d.night, 0.75 * d.night, 0.35 * d.night] });
  art('stall', STALL.x + 1.5, STALL.y + 2, 1.5);
  const ts = 0.78 + S.tree * 0.11;
  art('map/worldtree', TREE.x + 1.5, TREE.y + 2.2, ts, { col: S.tree ? [1, 1, 1, 1] : [0.82, 0.8, 0.86, 1] });
  R.glow(TREE.x + 1.5, 2.1 * ts, TREE.y + 2.3, 1.4, [0.3, 1, 0.9], 0.2 + 0.15 * S.tree + 0.3 * d.night);
  if (S.chapter) for (let i = 0; i < 24; i++) { const t = (now * 0.09 + i / 24) % 1, a = i * 2.4; R.glow(TREE.x + 1.5 + Math.cos(a + now * 0.2) * (1 + 3 * t), 3 * (1 - t) + 0.2, TREE.y + 2.2 + Math.sin(a) * (0.5 + t), 0.22, i % 3 ? [0.4, 1, 0.9] : [1, 0.55, 0.8], 0.8 * Math.sin(t * Math.PI)); }
  if (S.tree) for (let i = 0; i < 6 * S.tree; i++) {
    const a = now * 0.3 + i * 2.4; R.glow(TREE.x + 1.5 + Math.cos(a) * 1.6, 2 + Math.sin(a * 1.7) * 0.8, TREE.y + 1.9 + Math.sin(a) * 0.3, 0.3, [0.3, 1, 0.85], 0.7);
  }
  lights.push({ x: TREE.x + 1.5, y: 2, z: TREE.y + 2.5, r: 4 + S.tree, c: [0.15 * S.tree * d.night, 0.7 * S.tree * d.night, 0.6 * S.tree * d.night] });

  for (const [k, r] of Object.entries(S.rocks)) { const [x, y] = k.split(',').map(Number); art(r === 'ice' ? 'icerock' : 'boulder', x + 0.5, y + 0.85, r === 'ice' ? 1.1 : 1.2); }
  for (const b of S.builds) {
    const def = BUILDS[b.k]; if (def.flat || def.fixed) continue;
    if (b.k === 'fence') { drawFence(b.x, b.y, b.r); continue; }
    const q = rectOf(b), x = q.x + q.w / 2, z = q.y + q.h - 0.1;
    if (b.k === 'windmill') drawMill(x, z, b.r, def.scale || 1, now);
    else {
      const pic = turned(def.img, b.r);
      art(pic, x, z, def.scale || 1, b.k === 'scarecrow' ? { sway: 0.07 * Math.sin(now * 1.7 + b.x) + 0.02 * Math.sin(now * 5.3 + b.y) } : undefined);
      buildFx(b.k, pic, x, z, def.scale || 1, now, d.night);
    }
    if (def.light) { R.glow(x, def.img === 'lantern' ? 1 : 1.5, z + 0.05, 1.1, def.light, 0.25 + 0.55 * d.night);
      lights.push({ x, y: 1, z: z + 0.4, r: 4, c: def.light.map(v => v * d.night) }); }
  }
  for (const [k, c] of Object.entries(S.cells)) {
    if (!c.crop) continue;
    const [x, y] = k.split(',').map(Number), def = CROPS[c.crop], st = stageOf(c);
    const cx = x + (def.big ? 1 : 0.5), cz = y + (def.big ? 1.8 : 0.82);
    item(def.stages[st], cx, cz, (def.big ? 1.7 : 0.95) * (1 + 0.07 * (c.f || 0) * st / 3));
    if (c.f && st >= 1) {
      const fg = WATER_RANKS[c.f].glow;
      R.glow(cx, 0.25, cz + 0.04, (def.big ? 1.8 : 1) + 0.12 * c.f, fg, 0.3);
      for (let i = 0; i < c.f; i++) { const a = now * 1.4 + i * 6.283 / c.f + x; R.glow(cx + Math.cos(a) * 0.38, 0.55 + 0.12 * Math.sin(a * 2), cz + Math.sin(a) * 0.22, 0.17, fg, 0.9); }
    }
    if (st >= 2 || legend('moon')) {
      const lc = LEVELS[c.lv].color;
      if (lc) { R.glow(cx, 0.35, cz + 0.05, def.big ? 2 : 1.1, lc, 0.35 + 0.15 * Math.sin(now * 3 + x));
        if (Math.random() < dt * c.lv) puff(cx, cz - 0.2, lc, 1); }
    }
    if (def.glow && st === 3) {
      R.glow(cx, 0.45, cz + 0.06, 0.8, def.glow, 0.15 + 0.45 * d.night);
      if (d.night > 0.3 && lights.length < 11) lights.push({ x: cx, y: 0.6, z: cz, r: 2, c: def.glow.map(v => v * d.night * 0.7) });
    }
    if (st === 0) R.glow(cx, 0.2, cz + 0.05, 0.34, rgb(VEG_COLOR[c.crop]), 0.85);   // tells the seeds apart
    if (st === 3) R.glow(cx + Math.sin(now * 2 + y) * 0.2, 1.05 + Math.sin(now * 4 + x) * 0.08, cz, 0.26, rgb(VEG_COLOR[c.crop]), 0.95);
  }
  drawNeighbors(now);
  if (S.sparkle && hasSkill('moon')) { R.glow(S.sparkle[0] + 0.5, 0.4, S.sparkle[1] + 0.5, 0.9 + 0.2 * Math.sin(now * 5), [0.7, 0.9, 1]); }

  art('forest/portal', PORTAL.x + 1, PORTAL.y + 1, 0.8, { col: S.portal ? [1, 1, 1, 1] : [0.6, 0.6, 0.72, 1] });
  if (S.portal) R.glow(PORTAL.x + 1, 1.2, PORTAL.y + 1.1, 1.7 + 0.2 * Math.sin(now * 2), [0.3, 1, 0.9], 0.3 + 0.3 * d.night);
  }

  if (build) {
    if (build.item) {
      const r = ghost(), ok = canPlace(r);
      R.floor(R.white, r.x, r.y, r.w, r.h, [0, 0, 1, 1], !ok ? [1, 0.3, 0.3, 1] : ok.length ? [1, 0.65, 0.15, 1] : [0.3, 1, 0.4, 1], 0.015);   // orange: something is there
      const def = BUILDS[build.item], isHouse = build.item === 'house';
      if (build.item === 'fence') drawFence(r.x, r.y, build.r);
      else if (build.item === 'windmill') drawMill(r.x + r.w / 2, r.y + r.h - 0.1, build.r, def.scale || 1, now, { col: [1, 1, 1, 0.8] });
      else if (!def.flat) art(turned(isHouse ? houseArt() : def.img, build.r), r.x + r.w / 2, r.y + r.h - 0.1, isHouse ? houseScale() : def.scale || 1, { col: [1, 1, 1, 0.8] });
    }
  } else {
    const [x, y] = front();
    for (const [a, b, w, h] of [[x, y, 1, 0.06], [x, y + 0.94, 1, 0.06], [x, y, 0.06, 1], [x + 0.94, y, 0.06, 1]])
      R.floor(R.white, a, b, w, h, [0, 0, 1, 1], [1, 0.95, 0.6, 1], 0.012);
  }

  if (!S.away) { drawNpcs(now); drawImps(now, dt); drawScoop(now); }
  const tags = $('#npcLabels'); if (tags) tags.hidden = !!S.away;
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
  SFX.night(d.night > 0.5);
  for (const s of shine) {   // the pillar of light over a rare pick, with sparks circling it
    s.t -= dt; const k = Math.max(0, s.t / s.len);
    for (let i = 0; i < (s.big ? 7 : 4); i++) R.glow(s.x, 0.3 + i * 0.45, s.z, (s.big ? 0.9 : 0.6) * (1 - i * 0.08), s.col, k * 0.8);
    for (let i = 0; i < (s.big ? 10 : 5); i++) { const a = now * 3 + i * 6.283 / (s.big ? 10 : 5), r = (s.big ? 1.3 : 0.8) * (1.2 - k * 0.4);
      R.glow(s.x + Math.cos(a) * r, 0.4 + (1 - k) * 1.6, s.z + Math.sin(a) * r * 0.6, 0.18, s.col, k); }
  }
  shine = shine.filter(s => s.t > 0);

  R.end({ amb: S.opt.hd ? d.amb : d.amb.map(v => Math.max(v, 0.75)), sky: d.sky, lights: S.opt.hd ? lights : [] });
  labels();
}
function labels() {
  const list = S.away ? forestSigns()
    : [[house(), HOUSES[S.house].name, 3.2], [STALL, 'ตลาด', 3], [TREE, 'ต้นไม้แม่', 4.6]];
  const el = $('#labels');
  if (el.children.length !== list.length + 1) el.innerHTML = '<span></span>'.repeat(list.length + 1);
  list.forEach(([r, t, h], i) => { const [x, y] = R.project(r.x + r.w / 2, h, r.y + r.h - 0.8); const e = el.children[i]; e.textContent = t; e.style.left = x + 'px'; e.style.top = Math.max(96, y) + 'px'; });
  const m = $('#menu').getBoundingClientRect();
  for (let i = 0; i < list.length; i++) { const b = el.children[i].getBoundingClientRect(); el.children[i].style.visibility = b.right > m.left && b.top < m.bottom ? 'hidden' : ''; }
  const [x, y] = R.project(S.x, 2.1, S.y - 0.3); const me = el.children[list.length]; me.textContent = S.name; me.style.left = x + 'px'; me.style.top = y + 'px';
  // the cave is dark: a small ring of sight round the player, a wide one with Moon Sight
  const dark = $('#dark'); dark.hidden = S.away !== 'cave';
  if (!dark.hidden) { const [a, b] = R.project(S.x, 0.8, S.y), r = Math.min(innerWidth, innerHeight) * (hasSkill('moon') ? 0.62 : 0.17);
    dark.style.setProperty('--x', a + 'px'); dark.style.setProperty('--y', b + 'px'); dark.style.setProperty('--r', r + 'px'); }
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
  if (k === 'x') setSpade(!spade);
  if ('zcv'.includes(k) && k.length === 1) quickEat('zcv'.indexOf(k));
  const n = Number(k); if (n >= 1 && n <= seedIds().length) { seed = seedIds()[n - 1]; drawSeeds(); }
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
$('#bSpade').onpointerdown = e => { e.preventDefault(); setSpade(!spade); };
$('#bSpell').oncontextmenu = e => { e.preventDefault(); clearTimeout(spellHold); spellHold = null; if (!build) chooseSpell(); };
$('#pClose').onclick = closePanel;
$('#menu').onclick = e => {
  const o = e.target.dataset.open;
  if (o === 'bag') openBag();
  if (o === 'fx') openEffects(S.skill ? Object.keys(CROPS).find(k => CROPS[k].skill === S.skill.id) : 'morning');
  if (o === 'build') { if (S.away) toast('จัดสวนได้เฉพาะที่เกาะบ้าน'); else if (build) endBuild(); else openBuild(); }
  if (o === 'spirit') { if (build) endBuild(); openSpirit(); }
  if (o === 'market') { if (build) endBuild(); openShop(); }
  if (o === 'help') openGuide();
  // voluntary: nothing in the game is unlocked by it. Ko-fi lets the giver type the amount (50 baht up)
  if (o === 'tip') panel('บริจาค', `<p>ถ้าชอบเกมนี้ สนับสนุนคนทำได้ตามใจครับ ใส่จำนวนเท่าไหร่ก็ได้ (ขั้นต่ำ 50 บาท)</p>
    <p class="note">จ่ายผ่าน Ko-fi ในหน้าใหม่ การบริจาคไม่ได้ของในเกม เกมเล่นฟรีทุกอย่างเหมือนเดิม</p>
    <p><a class="tipLink" href="https://ko-fi.com/woodgatesupport" target="_blank" rel="noopener">เปิดหน้าบริจาค</a></p>`);
  if (o === 'ach') openAch();
  if (o === 'opt') panel('ตั้งค่า', `<div class="row"><div class="grow">เพลง</div><button data-a="music">${SFX.on.music ? 'เปิดอยู่' : 'ปิดอยู่'}</button></div>
    <div class="row"><div class="grow">เสียงเอฟเฟกต์</div><button data-a="sound">${SFX.on.fx ? 'เปิดอยู่' : 'ปิดอยู่'}</button></div>
    <div class="row"><div class="grow">ภาพ HD-2D (แสงและเบลอ)</div><button data-a="hd">${S.opt.hd ? 'เปิดอยู่' : 'ปิดอยู่'}</button></div>
    <div class="row"><div class="grow">สีผม: ${HAIRS[S.hair][0]}</div><button data-a="hair">เปลี่ยน</button></div>
    <div class="row"><div class="grow">สำรองเซฟเป็นไฟล์</div><span class="acts"><button data-a="exp">บันทึก</button><button data-a="imp">โหลด</button></span></div>
    <div class="row"><div class="grow">เวอร์ชัน v${CURRENT}</div><button data-a="news">มีอะไรใหม่</button></div>
    <div class="row"><div class="grow">ออกไปหน้าแรก</div><button data-a="title">ออก</button></div>`, a => {
    if (a === 'music' || a === 'sound') { const k = a === 'music' ? 'music' : 'fx'; SFX.set(k, !SFX.on[k]); SFX.play('harvest'); $('#menu [data-open=opt]').click(); }
    if (a === 'hair') { S.hair = (S.hair + 1) % HAIRS.length; tex.player = R.texture(dressed(S.who, S.cloak, S.hair)); save(); $('#menu [data-open=opt]').click(); }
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
// first-day guide, for new gardens only: each line stays until the thing it asks for is done
const TUT = [
  ['เดินเข้าแปลงกลางเกาะ แล้วกด “พรวน”', () => Object.keys(S.cells).length],
  ['เลือกเมล็ดด้านล่าง แล้วกด “หว่าน” บนดินที่พรวน', () => Object.values(S.cells).some(c => c.crop)],
  ['กด “รดน้ำ” ที่ผัก', () => Object.values(S.cells).some(c => c.crop && c.w)],
  ['ไปที่บ้านมุมขวาบน กด “บ้าน” แล้ว “นอน”', () => S.day > 1],
  ['รดน้ำแล้วนอนทุกวันจนผักโต แล้วกด “เก็บ”', () => bagList().length],
  ['กินผักใน “กระเป๋า” เพื่อรับสกิล หรือขายที่ตลาด', () => S.skill || !bagList().length],
];
function guide() {
  const el = $('#tut');
  if (typeof S.tut !== 'number') { el.hidden = true; return; }   // gardens from before the guide
  while (S.tut < TUT.length && TUT[S.tut][1]()) S.tut++;
  el.hidden = S.tut >= TUT.length;
  const text = el.hidden ? '' : `${S.tut + 1}/${TUT.length} · ${TUT[S.tut][0]}`;
  if ($('#tutText').textContent !== text) $('#tutText').textContent = text;
}
$('#tutSkip').onclick = () => { S.tut = TUT.length; guide(); save(); };
const seedIds = () => Object.keys(CROPS).filter(id => !CROPS[id].hybrid || S.seeds[id] > 0);
// three slots that eat a chosen vegetable in one tap. S.quick = [id or null]
const quickSlots = () => S.quick || (S.quick = [null, null, null]);
function quickEat(i) {
  if (!running || build || !$('#panel').hidden) return;
  const id = quickSlots()[i];
  if (!id) return pickQuick(i);
  const it = bagList().filter(o => o.id === id).sort((p, q) => priceOf(p) - priceOf(q))[0];   // the cheapest one first
  if (!it) return toast(`${CROPS[id].name} หมดแล้ว (กดค้างที่ช่องเพื่อเปลี่ยนผัก)`, 3);
  const go = () => eat(it.k, true);
  if (it.lv >= 2 || it.f) ask(`จะกิน ${CROPS[id].name} ระดับ${LEVELS[it.lv].name}${it.f ? ' ' + formName(it.f) : ''} ใช่ไหม`, () => { closePanel(); go(); });
  else go();
}
function pickQuick(i) {
  if (!running || build) return;
  const now = quickSlots()[i];
  const ids = Object.keys(CROPS).filter(id => inBag(id) > 0 || id === now);
  panel(`ช่องกินด่วน ${i + 1}`, '<p class="note">เลือกผักใส่ช่องนี้ แตะช่องเพื่อกิน กดค้างเพื่อเปลี่ยน</p>' + (ids.map(id => {
    const d = CROPS[id];
    return `<div class="row">${veg(id, inBag(id))}<div class="grow"><b>${d.name}</b><div class="note">${SKILLS[d.skill].name}: ${SKILLS[d.skill].desc}</div></div><button data-a="set" data-v="${id}">${id === now ? 'ใช้อยู่' : 'เลือก'}</button></div>`;
  }).join('') || '<p>ยังไม่มีผลผลิตในกระเป๋า เก็บผักก่อน</p>') + (now ? '<div class="row"><div class="grow"></div><button data-a="none">เอาออกจากช่อง</button></div>' : ''),
    (a, v) => { quickSlots()[i] = a === 'set' ? v : null; closePanel(); drawQuick(); save(); });
  paintIcons($('#pBody'));
}
let quickShown = '';
function drawQuick() {
  const el = $('#quick'); el.hidden = !!build;
  const now = quickSlots().map(id => id ? `${id}:${inBag(id)}` : '').join('|');
  if (now === quickShown && el.childElementCount) return;
  quickShown = now;
  el.innerHTML = quickSlots().map((id, i) => id
    ? `<button data-q="${i}" class="${inBag(id) ? '' : 'none'}" style="--c:${VEG_COLOR[id]}" title="กิน${CROPS[id].name}">${ico(CROPS[id].icon)}<small>${inBag(id)}</small></button>`
    : `<button data-q="${i}" class="empty" title="เลือกผักใส่ช่องกินด่วน">+<small>กิน</small></button>`).join('');
  paintIcons(el);
}
{
  // tap eats, holding (or a right click) changes the vegetable
  const el = $('#quick'); let held_ = null, timer = 0;
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b || e.button) return;
    held_ = +b.dataset.q; timer = setTimeout(() => { const i = held_; held_ = null; if (i !== null) pickQuick(i); }, 500);
  });
  el.addEventListener('pointerup', e => { clearTimeout(timer); const b = e.target.closest('button'), i = held_; held_ = null; if (i !== null && b && +b.dataset.q === i) quickEat(i); });
  for (const ev of ['pointercancel', 'pointerleave']) el.addEventListener(ev, () => { clearTimeout(timer); held_ = null; });
  el.addEventListener('contextmenu', e => { e.preventDefault(); const b = e.target.closest('button'); if (b) { clearTimeout(timer); held_ = null; pickQuick(+b.dataset.q); } });
}
// broke with nothing to grow or sell: a few free seeds, so the game can't get stuck
function rescue() {
  const none = o => !Object.values(o || {}).some(n => n > 0);
  if (S.money >= CROPS.morning.seed || !none(S.seeds) || !none(S.bag) || !none(S.potions) || !none(S.goods) || Object.values(S.cells).some(c => c.crop)) return;
  S.seeds.morning = 5; drawSeeds(); save(); toast('ท่านหมอกฝากเมล็ดผักบุ้งสายลมมาให้ 5 เมล็ด', 5);
}
// the pill that says the watering is done
function restTip() {
  let text = '';
  if (!S.away && !build) {
    const growing = Object.values(S.cells).filter(c => c.crop && !ripe(c));
    if (growing.length && growing.every(c => c.w)) {
      const moon = growing.some(c => CROPS[c.crop].night && !c.wetNight && !c.moonlit && !inGreenhouse());
      text = !moon ? '🌙 รดน้ำครบแล้ว กลับบ้านไปนอนได้เลย'
        : evening() ? '🥕 แครอทแสงจันทร์ยังรอน้ำรอบเย็น' : '🥕 แครอทแสงจันทร์รอรดตอนเย็น · กลับบ้านกด "งีบถึง 17:00"';
    }
  }
  const e = $('#rest'); if (e.textContent !== text) e.textContent = text; e.hidden = !text || !$('#nb').hidden;   // the neighbour label has the spot
}
// sleeping on the same day: jump the clock forward, nothing grows and nothing resets
const NAPS = [[12, 'เที่ยง 12:00'], [17, 'ตอนเย็น 17:00'], [20, 'กลางคืน 20:00']];
const napTime = h => (h - 6) / 20 * DAY_SECONDS;
function nap(h) { S.time = napTime(h); SFX.play('sleep'); save(); hud(); toast(`งีบหลับไป ตื่นตอน ${h}:00 ยังเป็นวันเดิม`, 3); }
function drawSeeds() {
  const el = $('#seeds');
  if (!seedIds().includes(seed)) seed = 'morning';
  document.body.classList.toggle('manyseeds', seedIds().length > 9);
  el.innerHTML = seedIds().map(id => [id, CROPS[id]]).map(([id, d]) => `<button data-s="${id}" class="${seed === id ? 'sel' : ''}${full(id) ? ' isfull' : ''}" style="--c:${VEG_COLOR[id]}" title="${d.name}">${ico(d.icon)}<small>${S.seeds[id] || 0}</small>${full(id) ? '<em>เต็ม</em>' : ''}</button>`).join('');
  paintIcons(el);
  el.querySelectorAll('button').forEach(b => b.onclick = () => { seed = b.dataset.s; drawSeeds(); toast(CROPS[seed].name, 1.2); });
}
function hud() {
  nbHud();
  restTip();
  drawQuick();
  const h = hour();
  guide();
  if (S.away) $('#tut').hidden = true;
  $('#hDay').textContent = `วันที่ ${S.day} · ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`;
  $('#hMoney').textContent = `${S.money} เหรียญ`;
  $('#menu [data-open=spirit]').hidden = !(farmerLv() >= 5 || (S.imp && S.imp.tier));
  $('#menu [data-open=market]').hidden = !has('marketbox');   // a placed market booth brings the market to the menu
  $('#bEn').style.width = S.en / maxEn() * 100 + '%'; $('#tEn').textContent = 'แรง ' + Math.round(S.en);
  $('#bWater').style.width = Math.min(1, S.water / tankCap()) * 100 + '%'; $('#tWater').textContent = `น้ำ ${S.water}/${tankCap()}`;
  $('#bMana').style.width = S.mana / maxMana() * 100 + '%'; $('#tMana').textContent = 'มานา ' + Math.round(S.mana);
  const sk = $('#skill'); sk.hidden = !S.skill;
  if (S.skill) { const l = S.skill.left; sk.textContent = `${SKILLS[S.skill.id].name} · ${LEVELS[S.skill.lv].name}${S.skill.f ? ' · ' + formName(S.skill.f) : ''}` + (l === null ? ' · ถึงเข้านอน' : ` · ${Math.floor(l / 60)}:${String(Math.floor(l % 60)).padStart(2, '0')}`); }
  $('#bAct').textContent = actionFor().label;
  $('#bSpade').hidden = !!(S.away || build);
}

// ---------- main loop ----------
function update(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').classList.remove('on');
  P.t += dt;
  if ($('#panel').hidden) checkAch(dt);
  if (P.anim && P.t * 13 >= 8) { const done = P.done; P.anim = null; P.done = null; P.t = 0; if (done) done(); save(); }
  if (!$('#panel').hidden) { P.moving = false; return; }    // time stands still while a panel is open
  S.awake = (S.awake || 0) + dt;   // real play since waking, whatever the game clock does
  impUpdate(dt);
  scoopUpdate(dt);
  brewUpdate(dt);
  S.time += dt * (legend('calm') ? 0 : hasSkill('calm') ? 1 / (1 + power()) : 1);
  if (S.time >= DAY_SECONDS) return sleep(true);
  if (S.skill && S.skill.left !== null && (S.skill.left -= dt) <= 0) { S.skill = null; S.en = Math.min(S.en, maxEn()); toast('สกิลหมดเวลาแล้ว'); }
  if (!S.away && hasSkill('moon') && !S.sparkle && S.sparkleDay !== S.rday && daylight().night > 0.5) {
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
    // people block the way, but never trap: stepping away from one is always allowed
    const open = (x, y) => free(x, y) && (S.away || !Object.keys(NPCS).some(id => { const p = npcAt(id); if (!p) return false;
      const d = Math.hypot(p.x - x, p.y - y); return d < 0.45 && d < Math.hypot(p.x - S.x, p.y - S.y); }));
    if (open(S.x + dx * speed, S.y)) S.x = Math.max(0.3, Math.min(MW - 0.3, S.x + dx * speed));
    if (open(S.x, S.y + dy * speed)) S.y = Math.max(0.3, Math.min(MH - 0.3, S.y + dy * speed));
  }
  P.moving = moving;
}
let last = 0, saveT = 0;
function loop(t) {
  requestAnimationFrame(loop);   // first, so one failed frame never freezes the game
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
  if (running) {
    update(dt); frame(dt, t / 1000); hud();
    if ((saveT += dt) > 5) { saveT = 0; save(); }
  }
}
addEventListener('pagehide', () => { if (running) save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running) save(); });

// ---------- title screen ----------
// an older bug let the seed change mid-sowing: pumpkins on one tile, or soil held by another crop
function repairCells() {
  for (const [k, c] of Object.entries(S.cells)) {
    const owner = c.ref && S.cells[c.ref];
    if (c.ref && !(owner && owner.crop && CROPS[owner.crop].big)) S.cells[k] = { w: false };
  }
  for (const [k, c] of Object.entries(S.cells)) {
    if (!c.crop || !CROPS[c.crop].big) continue;
    const [x, y] = k.split(',').map(Number);
    if (footprint(x, y).slice(1).every(([a, b]) => S.cells[key(a, b)] && S.cells[key(a, b)].ref === k)) continue;
    S.seeds[c.crop] = (S.seeds[c.crop] || 0) + 1; S.cells[k] = { w: c.w };
  }
  for (const id in S.seeds) S.seeds[id] = Math.max(0, S.seeds[id]);
}
function start(state) {
  S = state; who = S.who;
  S.rday = S.rday || S.day;
  S.tools = S.tools || { hoe: 0, can: 0 }; S.hair = S.hair || 0;
  if (S.farmXp === undefined) S.farmXp = (S.st && S.st.pick) || 0;
  S.waterXp = S.waterXp || 0; S.form = S.form || 0; if (S.water === undefined) S.water = tankCap();
  if (!S.book) { S.book = {}; for (const i of bagList()) S.book[i.id] = (S.book[i.id] || 0) | 1 << i.lv; }
  // saves from the square map: the house goes to its new home, and nothing is left under the new scenery
  const rect = q => ({ x: q.x, y: q.y, w: q.w, h: q.h });
  const over = (p, q) => p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y;
  const clear = q => { for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (blocked(x, y) || water(x, y) || inRect(x, y, STALL) || inRect(x, y, TREE) || inRect(x, y, PORTAL)) return false; return true; };
  const toStore = test => { S.builds = S.builds.filter(b => { const out = b.k !== 'house' && test(rectOf(b)); if (out) S.store[b.k] = (S.store[b.k] || 0) + 1; return !out; }); };
  let he = S.builds.find(b => b.k === 'house');
  // the old default corner is now hidden behind the big trees
  if (!he || !clear(rectOf(he)) || (S.map !== 2 && he.x === 3 && he.y === 2)) {
    if (!he) S.builds.push(he = { k: 'house' });
    Object.assign(he, { x: HOME.x, y: HOME.y, r: 0 });
    const h = rect(rectOf(he)); toStore(q => over(q, h));
  }
  toStore(q => !clear(q));
  for (const k of Object.keys(S.rocks)) { const [x, y] = k.split(',').map(Number); if (!clear({ x, y, w: 1, h: 1 })) delete S.rocks[k]; }
  if (S.sparkle && !clear({ x: S.sparkle[0], y: S.sparkle[1], w: 1, h: 1 })) S.sparkle = null;
  S.map = 2;
  if (S.away) { S.away = false; S.x = PORTAL.x + 1; S.y = PORTAL.y + 1.6; }   // closed while in the forest: wake at the gate
  repairCells();
  tex.player = R.texture(dressed(S.who, S.cloak, S.hair));
  document.body.classList.toggle('flat', !S.opt.hd);
  $('#start').hidden = true; $('#hud').hidden = false;
  drawSeeds(); spellLabel(); setSpade(false); groundSig = ''; running = true;
  if (!S.order) newOrder();
  save();
  rescue();
}
function previews() {
  document.querySelectorAll('#who button').forEach(b => {
    const w = b.dataset.who, c = CHARS[w], g = b.querySelector('canvas').getContext('2d');
    g.clearRect(0, 0, 86, 80);
    g.drawImage(dressed(w, cloak, hair), 0, 24 * c.h, c.w, c.h, Math.round(43 - c.w * c.ax), Math.round(74 - c.h * c.ay), c.w, c.h);
    b.classList.toggle('sel', w === who);
  });
}
loadAll.then(() => {
  if ((typeof drawNpcs !== 'function' || !$('#sky')) && !sessionStorage.getItem('sky-farm-refetch')) {
    sessionStorage.setItem('sky-farm-refetch', '1');
    return fetch('./', { cache: 'reload' }).then(() => location.reload());
  }
  for (const n of IMAGES) if (n !== 'boy' && n !== 'girl') tex[n] = R.texture(img[n]);
  const sh = document.createElement('canvas'); sh.width = 32; sh.height = 16;
  const g = sh.getContext('2d'); g.fillStyle = '#000'; g.beginPath(); g.ellipse(16, 8, 15, 7, 0, 0, 7); g.fill();
  tex.shadow = R.texture(sh);
  const sw = ['#4a8a86', '#7d55a8', '#a8504e', '#b09a3c'];
  CLOAKS.forEach(([name], i) => {
    const b = document.createElement('button'); b.style.background = sw[i]; b.title = name; b.className = i ? '' : 'sel';
    b.onclick = () => { cloak = i; $('#cloaks').querySelectorAll('button').forEach((x, j) => x.classList.toggle('sel', j === i)); previews(); };
    $('#cloaks').appendChild(b);
  });
  HAIRS.forEach(([name, colour], i) => {
    const b = document.createElement('button'); b.style.background = colour; b.title = name; b.setAttribute('aria-label', 'ผม' + name); b.className = i ? '' : 'sel';
    b.onclick = () => { hair = i; $('#hairs').querySelectorAll('button').forEach((x, j) => x.classList.toggle('sel', j === i)); previews(); };
    $('#hairs').appendChild(b);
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

$('#waterBar').onclick = () => { if (S) openWater(); };
