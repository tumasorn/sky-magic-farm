'use strict';
// The villagers (GDD 7.2): where they stand, what they say, friendship and what five hearts give.
const NPCS = {
  mali: { name: 'ยายมะลิ', job: 'แม่ค้าเมล็ดพันธุ์', likes: 'kale', perk: 'เมล็ดถูกลง 10%', role: 'เปิดตลาด',
    lines: ['มาแล้วหรือหลาน เมล็ดใหม่ ๆ ยายคัดไว้ให้แล้ว', 'รดน้ำให้สม่ำเสมอนะ ผักเวทขี้น้อยใจ', 'สมัยยายสาว ๆ เกาะนี้เขียวไปทั้งเกาะเลยล่ะ', 'คะน้าหยกน่ะ ผัดกินแล้วมือเย็นสบาย ยายชอบที่สุด'] },
  mek: { name: 'ลุงเมฆ', job: 'ช่างไม้', likes: 'chili', perk: 'สิ่งก่อสร้างและอัปเกรดบ้านถูกลง 10%', role: 'สั่งงานสร้าง',
    lines: ['...อยากได้อะไร บอกมา', 'ไม้ดี สร้างทีเดียวอยู่ได้ร้อยปี', 'ของวางผิดที่ก็ย้ายได้ ไม่คิดเงิน', 'พริกเพลิง... กินแล้วมีแรงเลื่อยไม้'] },
  dao: { name: 'น้องดาว', job: 'เด็กส่งจดหมาย', likes: 'tomato', perk: 'คำสั่งซื้อจ่ายเพิ่ม 20%', role: 'ดูคำสั่งซื้อพิเศษ',
    lines: ['พี่! วันนี้มีจดหมายมาด้วยนะ', 'หนูวิ่งรอบเกาะทุกเช้าเลย ไม่เหนื่อยสักนิด', 'ตอนกลางคืนสระพระจันทร์สวยมาก พี่เคยดูไหม', 'มะเขือดาววิบวับเหมือนชื่อหนูเลย หนูชอบ!'] },
  elder: { name: 'ท่านหมอก', job: 'ผู้เฝ้าต้นไม้แม่', likes: 'carrot', perk: 'เวทใช้มานาน้อยลง 20%', role: 'ถวายผลผลิตแก่ต้นไม้แม่',
    lines: ['ต้นไม้แม่หลับมานาน ผลผลิตของเจ้าจะปลุกนาง', 'หมอกเวทจาง สวนจึงเหี่ยว จงปลูกด้วยใจ', 'ผักแต่ละอย่างให้พลังต่างกัน แต่เจ้าถือได้ทีละอย่าง', 'แครอทแสงจันทร์โตใต้แสงจันทร์ จงรดมันยามเย็น'] },
};
// morning walk of the mail child: there and back along the edge of the garden
const DAO_WALK = [[8.9, 4.7], [10.5, 4.7], [15.8, 4.7]];
// where the others stand (mali, mek, elder, dao after noon): nothing is built there
const NPC_TILES = ['18,9', '2,14', '10,3', '5,8'];
const friend = id => (S.npc || (S.npc = {}))[id] || (S.npc[id] = { pts: 0, talked: 0, gifted: 0 });
const hearts = id => Math.min(5, Math.floor(friend(id).pts / 20));
const bond = (id, n) => { const f = friend(id); f.pts = Math.min(100, f.pts + n * (legend('charm') ? 3 : hasSkill('charm') ? 2 : 1)); };
const buildPrice = cost => hearts('mek') >= 5 ? Math.floor(cost * 0.9) : cost;
const seedPrice = id => hearts('mali') >= 5 ? Math.floor(CROPS[id].seed * 0.9) : CROPS[id].seed;
const orderPay = pay => hearts('dao') >= 5 ? Math.round(pay * 1.2) : pay;
const manaOf = s => hearts('elder') >= 5 ? Math.round(s.mana * 0.8) : s.mana;

// where each one is right now, or null when gone home for the night
// villagers walk on open ground only: never through anything built, grown wild or wet
// nor into the ground the grove's crowns and caps hide, where they would seem to walk into it
const shut = (x, y) => solid(x, y) || water(x, y) || inRect(x, y, { x: 1, y: 2, w: 5, h: 3 });
function openSpot(p) {
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  if (!shut(tx, ty)) return p;
  let best = null;
  for (let r = 1; r <= 5 && !best; r++) for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
    if (shut(x, y)) continue;
    const d = Math.hypot(x + 0.5 - p.x, y + 0.6 - p.y);
    if (!best || d < best.d) best = { x: x + 0.5, y: y + 0.6, d };
  }
  return best ? { x: best.x, y: best.y } : p;
}
// tile by tile from one spot to another, going round whatever is in the way
function wayBetween(a, b) {
  const start = key(Math.floor(a.x), Math.floor(a.y)), goal = key(Math.floor(b.x), Math.floor(b.y));
  const from = { [start]: null }, todo = [start];
  for (let i = 0; i < todo.length && !(goal in from); i++) {
    const [x, y] = todo[i].split(',').map(Number);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const k = key(nx, ny);
      if (k in from || shut(nx, ny) || (k !== goal && NPC_TILES.includes(k))) continue;
      from[k] = todo[i]; todo.push(k);
    }
  }
  if (!(goal in from)) return null;
  const out = [];
  for (let k = goal; k; k = from[k]) { const [x, y] = k.split(',').map(Number); out.unshift({ x: x + 0.5, y: y + 0.6 }); }
  return out;
}
// everyone really walks: the way is planned from where they are now, and planned again
// whenever something is built, so they turn round the new thing without jumping.
// They stop and turn to you when you come close.
const DAO_REST = { x: 5.6, y: 8.7 };
// where the other three potter about, and how long they stand at each end
const STROLL = { mali: [[18.5, 9.7], [18.5, 11.7]], mek: [[2.5, 14.6], [4.7, 14.6]], elder: [[10.5, 3.7], [12.6, 3.8]] };
const PACE = { dao: 1.3, mali: 0.55, mek: 0.75, elder: 0.5 };
let walkers = {}, walkSave = null;
function walker(id) {
  if (walkSave !== S) { walkers = {}; walkSave = S; }
  const rest = id === 'dao' && hour() >= 12, route = id === 'dao' ? DAO_WALK : STROLL[id];
  const stop = i => openSpot(rest ? DAO_REST : { x: route[i][0], y: route[i][1] });
  let w = walkers[id];
  if (!w || S.time < w.at || S.time - w.at > 5)   // a new day, or a save just loaded
    w = walkers[id] = { ...stop(0), goal: 1, step: 1, at: S.time, idle: 0, path: null, dir: 'south', gone: 0 };
  const sig = rest + JSON.stringify([S.builds, Object.keys(S.rocks)]);
  if (sig !== w.sig) {
    w.sig = sig; w.path = null;
    if (shut(Math.floor(w.x), Math.floor(w.y))) Object.assign(w, openSpot(w));   // built right on top of them
  }
  let left = (S.time - w.at) * PACE[id]; const passed = S.time - w.at; w.at = S.time;
  if (passed > 0) w.walking = false;
  if (Math.hypot(w.x - S.x, w.y - S.y) < 1.5) {
    const dx = S.x - w.x, dy = S.y - w.y;
    return { x: w.x, y: w.y, walking: false, gone: w.gone, dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north') };
  }
  if (w.idle > 0) { w.idle -= passed; left = 0; }
  for (let tries = 0; left > 0 && tries < 12; tries++) {
    if (!w.path || !w.path.length) {
      const to = stop(w.goal), there = Math.floor(to.x) === Math.floor(w.x) && Math.floor(to.y) === Math.floor(w.y);
      if (rest && there) break;                                  // arrived for the afternoon
      const way = there ? null : wayBetween(w, to);
      if (way && way.length > 1) w.path = way;
      else if (rest) break;                                      // walled off: wait here
      else {                                                     // that stop is done or cut off: on to the next
        if (!route[w.goal + w.step]) w.step = -w.step;
        w.goal += w.step;
        if (id !== 'dao') { w.idle = 6 + Math.random() * 6; break; }
        continue;
      }
    }
    const n = w.path[0], dx = n.x - w.x, dy = n.y - w.y, d = Math.hypot(dx, dy);
    // face the way the step goes
    if (d > 0.05) w.dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
    if (d > 0.001) w.walking = true;
    w.gone += Math.min(d, left);
    if (d <= left) { w.x = n.x; w.y = n.y; left -= d; w.path.shift(); }
    else { w.x += dx / d * left; w.y += dy / d * left; left = 0; }
  }
  // standing still, they face the player's side of the screen
  return { x: w.x, y: w.y, walking: w.walking, dir: w.walking ? w.dir : 'south', gone: w.gone };
}
function npcAt(id) {
  const h = hour();
  if (id !== 'elder' && (h >= 20 || h < 6)) return null;
  return walker(id);
}
function npcNear() {
  let best = null;
  for (const id in NPCS) { const p = npcAt(id); if (!p) continue; const d = Math.hypot(p.x - S.x, p.y - S.y); if (d < 1.15 && (!best || d < best.d)) best = { id, d }; }
  return best && best.id;
}
function daoOrder() {
  if (!S.daoOrder || S.daoOrder.day !== S.rday) {
    const ids = S.day < 4 ? ['morning', 'kale'] : PLAIN;
    const id = ids[Math.floor(Math.random() * ids.length)], n = id === 'pumpkin' ? 1 : 1 + Math.floor(Math.random() * 3);
    S.daoOrder = { day: S.rday, id, n, pay: Math.round(CROPS[id].sell * n * 2.2), done: false };
  }
  return S.daoOrder;
}
function openTalk(id) {
  const n = NPCS[id], f = friend(id);
  if (f.talked !== S.rday) { f.talked = S.rday; bond(id, 5); }
  save();
  const liked = bagList().filter(i => i.id === n.likes).sort((a, b) => priceOf(a) - priceOf(b))[0], h = hearts(id);
  const line = n.lines[(S.day + Object.keys(NPCS).indexOf(id)) % n.lines.length];
  let html = `<div class="row"><img class="face" src="assets/npc/${id}.png" alt=""><div class="grow">${n.job}<div class="hearts">${'♥'.repeat(h)}${'♡'.repeat(5 - h)}</div></div></div>
    <p>“${line}”</p>
    <div class="row">${ico(CROPS[n.likes].icon)}<div class="grow">ชอบ${CROPS[n.likes].name}<div class="note">ให้วันละครั้ง สนิทขึ้น · มี ${liked ? liked.n : 0}</div></div>
    <button data-a="gift" ${!liked || f.gifted === S.rday ? 'disabled' : ''}>${f.gifted === S.rday ? 'ให้แล้ว' : 'ให้'}</button></div>`;
  if (id === 'dao') {
    const o = daoOrder(), have = bagList().filter(i => i.id === o.id).reduce((a, i) => a + i.n, 0);
    html += `<h3>คำสั่งซื้อพิเศษวันนี้</h3><div class="row">${ico(CROPS[o.id].icon)}<div class="grow">${CROPS[o.id].name} ×${o.n} ได้ ${orderPay(o.pay)} เหรียญ<div class="note">มี ${have}</div></div>
      <button data-a="send" ${o.done || have < o.n ? 'disabled' : ''}>${o.done ? 'ส่งแล้ว' : 'ส่งของ'}</button></div>`;
  } else html += `<div class="row"><div class="grow"></div><button data-a="role">${n.role}</button></div>`;
  if (id === 'mek') html += '<h3>อัปเกรดเครื่องมือ</h3>' + Object.entries(TOOLS).map(([t, name]) => {
    const lv = S.tools[t], nx = TOOL_LEVELS[lv + 1];
    return `<div class="row"><div class="grow">${name} ขั้น ${lv + 1}<div class="note">ทำครั้งละ ${TOOL_LEVELS[lv].tiles} ช่อง${nx ? ` → ${nx.tiles} ช่อง` : ' (สูงสุดแล้ว)'}</div></div>` +
      (nx ? `<button data-a="tool" data-v="${t}" ${S.money < buildPrice(nx.cost) ? 'disabled' : ''}>${buildPrice(nx.cost)}</button>` : '') + '</div>';
  }).join('');
  html += `<p class="note">ครบ 5 หัวใจ: ${n.perk}${h >= 5 ? ' (ได้แล้ว)' : ''}</p>`;
  panel(`${n.name} · ${S.money} เหรียญ`, html, (a, v) => {
    if (a === 'tool') { const nx = TOOL_LEVELS[S.tools[v] + 1]; if (!nx || S.money < buildPrice(nx.cost)) return; S.money -= buildPrice(nx.cost); S.tools[v]++; SFX.play('coin'); save(); openTalk(id); toast(`อัปเกรด${TOOLS[v]}แล้ว`); }
    if (a === 'role') { closePanel(); if (id === 'mali') openShop(); if (id === 'mek') openBuild(); if (id === 'elder') openTree(); }
    if (a === 'gift') {
      const go = () => { S.bag[liked.k]--; f.gifted = S.rday; bond(id, 10); save(); openTalk(id); toast(`${n.name}ดีใจมาก`); };
      if (liked.lv >= 2) ask(`ให้${CROPS[liked.id].name} ระดับ${LEVELS[liked.lv].name} แก่${n.name}`, go, () => openTalk(id)); else go();
    }
    if (a === 'send') {
      const o = daoOrder(), use = pick(bagList().filter(i => i.id === o.id).sort((p, q) => priceOf(p) - priceOf(q)), o.n);
      const go = () => { for (const it of use) S.bag[it.k] -= it.n; o.done = true; count('order'); SFX.play('coin'); S.money += orderPay(o.pay); bond(id, 10); save(); openTalk(id); };
      if (rareNote(use)) ask(`ส่งของตามคำสั่งซื้อ${rareNote(use)}`, go, () => openTalk(id)); else go();
    }
  });
  paintIcons($('#pBody'));
}
// draw everyone who is out, with a name over whoever is near
// height in tiles, true to life beside the player (1.55): the child is the shortest
const NPC_H = { mali: 1.42, mek: 1.68, dao: 1.18, elder: 1.66 };
// going home at night (and coming back in the morning) is a warp: a column of light,
// the villager thins into it and rises, or drops back out of it
// each sheet: a row per facing, the standing pose then six steps.
// [height of the standing figure, row of the soles] in the sheet's pixels
const WALK_ROWS = ['south', 'east', 'north', 'west'], SHEET = { mali: [55, 55], mek: [57, 61], dao: [60, 62], elder: [56, 61] };
function walkArt(id, p) {
  const name = 'npc/' + id + '_walk', pic = img[name], cw = pic.width / 7, ch = pic.height / 4, [body, foot] = SHEET[id], s = NPC_H[id] / body;
  const col = p.walking ? 1 + Math.floor(p.gone * 5) % 6 : 0, row = WALK_ROWS.indexOf(p.dir);
  R.sprite(tex[name], p.x, p.y, cw * s, ch * s, { ay: foot / ch, uv: [col / 7, row / 4, (col + 1) / 7, (row + 1) / 4] });
}
const WARP_SECS = 1.3;
let seen = {}, warps = {}, seenSave = null, seenDay = 0;
function warpArt(id, at, k, out) {
  const vis = Math.max(0, Math.min(1, out ? 1 - k : k)), flash = Math.sin(Math.PI * Math.min(1, k));
  const pic = img['npc/' + id], h = NPC_H[id], w = h * pic.width / pic.height;
  if (vis > 0.04) R.sprite(tex['npc/' + id], at.x, at.y, w * vis, h * (1 + (1 - vis) * 0.7),
    { lift: (1 - vis) * 0.6, col: [1 + (1 - vis) * 2, 1 + (1 - vis) * 2.4, 1 + (1 - vis) * 3, 1] });
  for (let i = 0; i < 6; i++) R.glow(at.x, 0.15 + i * 0.45, at.y + 0.05, 1.1 - i * 0.08, [0.55, 0.8, 1], 0.75 * flash);
  R.glow(at.x, 0.1, at.y + 0.1, 0.6 + 2 * flash, [0.7, 0.9, 1], 0.8 * flash);
  for (let i = 0; i < 10; i++) {   // sparks spiralling upwards
    const a = i * 2.4 + k * 7, up = (k * 1.6 + i / 10) % 1;
    R.glow(at.x + Math.cos(a) * 0.55 * (1 - up * 0.5), up * 2.4, at.y + Math.sin(a) * 0.3, 0.2, [0.85, 0.95, 1], flash);
  }
}
function drawNpcs(now) {
  let el = $('#npcLabels');
  if (!el) { el = document.createElement('div'); el.id = 'npcLabels'; $('#labels').after(el); for (const id in NPCS) el.appendChild(document.createElement('span')).textContent = NPCS[id].name; }
  // a loaded save shows people as they are; a new morning brings them back with a warp
  if (seenSave !== S) { seen = {}; warps = {}; } else if (seenDay !== S.day) { warps = {}; for (const id in seen) if (id !== 'elder') seen[id] = null; }
  seenSave = S; seenDay = S.day;
  Object.keys(NPCS).forEach((id, i) => {
    const p = npcAt(id), tag = el.children[i];
    tag.hidden = !p || Math.hypot(p.x - S.x, p.y - S.y) > 3.5;
    if (seen[id] !== undefined && !p !== !seen[id]) warps[id] = { since: now, out: !p, at: p || seen[id] };
    seen[id] = p ? { x: p.x, y: p.y } : null;
    const warp = warps[id];
    if (warp) {
      const k = (now - warp.since) / WARP_SECS;
      if (k >= 1) delete warps[id];
      else { warpArt(id, p || warp.at, k, warp.out); if (p) tag.hidden = true; return; }
    }
    if (!p) return;
    const h = NPC_H[id];
    walkArt(id, p);
    if (friend(id).talked !== S.rday) R.glow(p.x, h + 0.4 + Math.sin(now * 4) * 0.06, p.y - 0.2, 0.3, [1, 0.85, 0.3], 0.9);   // something to say today
    if (!tag.hidden) { const [x, y] = R.project(p.x, h + 0.1, p.y - 0.3); tag.style.left = x + 'px'; tag.style.top = y + 'px'; }
  });
}
