'use strict';
// Vegetables planted side by side help each other. A plant counts once it is half grown.
// Every morning each plant keeps what it has (c.nb), so picking its neighbours first takes nothing away.
const PAIRS = [
  { a: 'morning', b: 'corn', name: 'ลมพาฟ้า', key: 'grow', per: 0.08, col: [0.7, 1, 0.45] },
  { a: 'kale', b: 'berry', name: 'หยกหวาน', key: 'extra', per: 0.08, col: [0.35, 1, 0.75] },
  { a: 'carrot', b: 'radish', name: 'จันทร์น้ำแข็ง', key: 'level', per: 0.04, col: [0.55, 0.75, 1] },
  { a: 'chili', b: 'pumpkin', name: 'เตาอุ่น', key: 'extra', per: 0.06, col: [1, 0.55, 0.2] },
  { a: 'tomato', b: 'morning', name: 'ดาวร่อนลม', key: 'seed', per: 0.08, col: [0.85, 0.5, 1] },
];
const NB_WHAT = { grow: 'โอกาสโตเร็วขึ้น', extra: 'โอกาสได้ผลเพิ่ม', level: 'โอกาสระดับสูงขึ้น', seed: 'โอกาสได้เมล็ดคืน' };
const NB_CAP = { grow: 0.32, extra: 0.5, level: 0.2, seed: 0.32 };
const KIN = [[9, 0.25], [5, 0.15], [3, 0.08]];
const BALANCE = 0.1;
const grownHalf = c => c && c.crop && c.g >= CROPS[c.crop].days / 2;
// the plants touching this one, one entry per side (a pumpkin has more sides)
function beside(k) {
  const c = S.cells[k], [x, y] = k.split(',').map(Number);
  const own = CROPS[c.crop].big ? footprint(x, y) : [[x, y]];
  const mine = new Set(own.map(([a, b]) => key(a, b))), out = [];
  for (const [a, b] of own) for (const [dx, dy] of Object.values(DV)) {
    if (mine.has(key(a + dx, b + dy))) continue;
    const raw = S.cells[key(a + dx, b + dy)]; if (!raw) continue;
    const nk = raw.ref || key(a + dx, b + dy), n = S.cells[nk];
    if (grownHalf(n)) out.push({ k: nk, crop: n.crop, dx, dy, at: [a, b] });
  }
  return out;
}
// how many plants of the same kind are joined to this one
function kinSize(k) {
  const crop = S.cells[k].crop, seen = new Set([k]), todo = [k];
  while (todo.length) for (const n of beside(todo.pop())) if (n.crop === crop && !seen.has(n.k)) { seen.add(n.k); todo.push(n.k); }
  return seen.size;
}
function buffs(k) {
  const out = { grow: 0, extra: 0, level: 0, seed: 0, tags: [] }, c = S.cells[k];
  if (!c || !grownHalf(c)) return out;
  const near_ = beside(k);
  for (const p of PAIRS) {
    if (c.crop !== p.a && c.crop !== p.b) continue;
    const other = c.crop === p.a ? p.b : p.a, n = Math.min(4, near_.filter(o => o.crop === other).length);
    if (!n) continue;
    out[p.key] += p.per * n; out.tags.push(`${p.name}: ${NB_WHAT[p.key]} +${Math.round(p.per * n * 100)}%`);
  }
  const size = kinSize(k), kin = KIN.find(([n]) => size >= n);
  if (kin) { out.extra += kin[1]; out.tags.push(`พวกพ้อง ${size} ต้น: ${NB_WHAT.extra} +${Math.round(kin[1] * 100)}%`); }
  if (!CROPS[c.crop].big && near_.length === 4 && new Set(near_.map(o => o.crop)).size === 4) {
    out.level += BALANCE; out.balanced = true; out.tags.push(`วงเวทสมดุล: ${NB_WHAT.level} +${BALANCE * 100}%`);
  }
  for (const f in NB_CAP) out[f] = Math.min(NB_CAP[f], out[f]);
  return out;
}
const plantKeys = () => Object.keys(S.cells).filter(k => S.cells[k].crop && !S.cells[k].ref);
// what a plant has at picking time: the better of this morning's and now
function harvestBuffs(k) {
  const now = buffs(k), was = S.cells[k].nb || {};
  return { extra: Math.max(now.extra, was.extra || 0), level: Math.max(now.level, was.level || 0), seed: Math.max(now.seed, was.seed || 0) };
}
function keepBuffs() {
  for (const k of plantKeys()) { const b = buffs(k); S.cells[k].nb = { extra: b.extra, level: b.level, seed: b.seed }; }
}
// the lines of light between helpers, worked out twice a second
let nbLines = [], nbRings = [], nbNext = 0, nbState = null;
function nbScan() {
  nbLines = []; nbRings = [];
  S.nbFound = S.nbFound || {};
  for (const k of plantKeys()) {
    if (!grownHalf(S.cells[k])) continue;
    const crop = S.cells[k].crop, near_ = beside(k);
    let kin = null;
    for (const o of near_) {
      const i = PAIRS.findIndex(p => (p.a === crop && p.b === o.crop) || (p.b === crop && p.a === o.crop));
      if (i >= 0 && !S.nbFound[i]) { S.nbFound[i] = 1; toast(`ค้นพบพลังคู่หู "${PAIRS[i].name}"!`, 4); SFX.play('rare'); }
      if (!(o.dx > 0 || o.dy > 0)) continue;
      if (i >= 0) nbLines.push({ at: o.at, dx: o.dx, dy: o.dy, col: PAIRS[i].col, a: 0.85 });
      else if (o.crop === crop && (kin ?? (kin = kinSize(k) >= 3))) nbLines.push({ at: o.at, dx: o.dx, dy: o.dy, col: [1, 1, 0.85], a: 0.45 });
    }
    if (!CROPS[crop].big && near_.length === 4 && new Set(near_.map(o => o.crop)).size === 4) nbRings.push(k.split(',').map(Number));
  }
}
function drawNeighbors(now) {
  if (S.away) return;
  if (nbState !== S || now >= nbNext || now < nbNext - 1) { nbState = S; nbNext = now + 0.5; nbScan(); }
  const pulse = 0.85 + 0.15 * Math.sin(now * 3);
  for (const l of nbLines) {
    const cx = l.at[0] + 0.5 + l.dx * 0.5, cz = l.at[1] + 0.5 + l.dy * 0.5;
    R.floor(R.white, cx - (l.dx ? 0.3 : 0.04), cz - (l.dy ? 0.3 : 0.04), l.dx ? 0.6 : 0.08, l.dy ? 0.6 : 0.08, [0, 0, 1, 1], [...l.col, l.a * pulse], 0.03);
    R.glow(cx, 0.08, cz, 0.2, l.col, l.a * pulse);
  }
  for (const [x, y] of nbRings) for (let i = 0; i < 6; i++) {
    const a = now * 1.5 + i * 1.047, hue = [[1, 0.4, 0.4], [1, 0.75, 0.3], [1, 1, 0.4], [0.4, 1, 0.5], [0.45, 0.7, 1], [0.85, 0.5, 1]][i];
    R.glow(x + 0.5 + Math.cos(a) * 0.45, 0.12, y + 0.5 + Math.sin(a) * 0.35, 0.16, hue, 0.95);
  }
}
let nbShown = '';
function nbHud() {
  let text = '';
  if (!S.away && !build && inPlot(...front())) {
    const [x, y] = front(), raw = S.cells[key(x, y)], k = raw && (raw.ref || key(x, y));
    if (k && S.cells[k].crop) text = buffs(k).tags.join('<br>');
  }
  if (text !== nbShown) { nbShown = text; const e = $('#nb'); e.innerHTML = text; e.hidden = !text; }
}
const nbBook = () => '<h3>พลังเพื่อนบ้าน</h3><p class="note">ปลูกติดกัน บน ล่าง ซ้าย ขวา ต้นต้องโตอย่างน้อยครึ่งทาง ยิ่งล้อมหลายช่องยิ่งแรง</p>' +
  PAIRS.map((p, i) => (S.nbFound || {})[i]
    ? `<div class="row">${ico(CROPS[p.a].icon)}${ico(CROPS[p.b].icon)}<div class="grow"><b>${p.name}</b><div class="note">${NB_WHAT[p.key]} +${p.per * 100}% ต่อช่อง</div></div></div>`
    : `<div class="row"><span class="ico unknown">?</span><div class="grow"><b>คู่ปริศนา</b><div class="note">${ico(CROPS[p.a].icon)} ปลูกคู่กับผักอีกชนิด: ${NB_WHAT[p.key]}</div></div></div>`).join('') +
  `<p class="note">พวกพ้อง: ชนิดเดียวกันติดกัน 3, 5, 9 ต้น ได้ผลเพิ่ม 8%, 15%, 25%<br>วงเวทสมดุล: ล้อมด้วยผัก 4 ชนิดไม่ซ้ำกัน ระดับสูงขึ้น +${BALANCE * 100}%</p>`;
