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
const DAO_WALK = [[4.8, 4.6], [10.5, 4.7], [15.8, 4.7]];
// where the others stand (mali, elder, dao after noon): nothing is built there
const NPC_TILES = ['18,9', '10,3', '5,8'];
const friend = id => (S.npc || (S.npc = {}))[id] || (S.npc[id] = { pts: 0, talked: 0, gifted: 0 });
const hearts = id => Math.min(5, Math.floor(friend(id).pts / 20));
const bond = (id, n) => { const f = friend(id); f.pts = Math.min(100, f.pts + n); };
const buildPrice = cost => hearts('mek') >= 5 ? Math.floor(cost * 0.9) : cost;
const seedPrice = id => hearts('mali') >= 5 ? Math.floor(CROPS[id].seed * 0.9) : CROPS[id].seed;
const orderPay = pay => hearts('dao') >= 5 ? Math.round(pay * 1.2) : pay;
const manaOf = s => hearts('elder') >= 5 ? Math.round(s.mana * 0.8) : s.mana;

// where each one is right now, or null when gone home for the night
function npcAt(id) {
  const h = hour();
  if (id !== 'elder' && (h >= 20 || h < 6)) return null;
  if (id === 'mali') return { x: 18.5, y: 9.7 };
  if (id === 'elder') return { x: 10.5, y: 3.7 };
  if (id === 'dao') {
    if (h >= 12) return { x: 5.6, y: 8.7 };
    const len = DAO_WALK.slice(1).map((p, i) => Math.hypot(p[0] - DAO_WALK[i][0], p[1] - DAO_WALK[i][1]));
    const total = len.reduce((a, b) => a + b, 0);
    let t = (S.time * 1.3) % (total * 2); const back = t > total; if (back) t = total * 2 - t;
    let i = 0; while (i < len.length - 1 && t > len[i]) t -= len[i++];
    const a = DAO_WALK[i], b = DAO_WALK[i + 1], k = Math.min(1, t / len[i]);
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, walking: true, flip: back ? b[0] > a[0] : b[0] < a[0] };
  }
  // the carpenter waits beside the house, wherever it has been moved
  const q = house();
  for (const [x, y] of [[q.x, q.y + q.h], [q.x - 1, q.y + q.h - 1], [q.x + q.w - 1, q.y + q.h], [q.x + q.w, q.y + q.h - 1], [q.x, q.y - 1], [q.x - 1, q.y + q.h], [q.x + q.w, q.y + q.h], [q.x - 2, q.y + q.h - 1], [q.x + q.w + 1, q.y + q.h - 1], [q.x, q.y + q.h + 1]])
    if (!solid(x, y) && !inPlot(x, y) && !NPC_TILES.includes(key(x, y))) return { x: x + 0.5, y: y + 0.7 };
  return { x: q.x + q.w / 2, y: q.y + q.h + 0.5 };
}
// the villager close enough to talk to
function npcNear() {
  let best = null;
  for (const id in NPCS) { const p = npcAt(id); if (!p) continue; const d = Math.hypot(p.x - S.x, p.y - S.y); if (d < 1.15 && (!best || d < best.d)) best = { id, d }; }
  return best && best.id;
}
function daoOrder() {
  if (!S.daoOrder || S.daoOrder.day !== S.day) {
    const ids = S.day < 4 ? ['morning', 'kale'] : Object.keys(CROPS);
    const id = ids[Math.floor(Math.random() * ids.length)], n = id === 'pumpkin' ? 1 : 1 + Math.floor(Math.random() * 3);
    S.daoOrder = { day: S.day, id, n, pay: Math.round(CROPS[id].sell * n * 2.2), done: false };
  }
  return S.daoOrder;
}
function openTalk(id) {
  const n = NPCS[id], f = friend(id);
  if (f.talked !== S.day) { f.talked = S.day; bond(id, 5); }
  save();
  const liked = bagList().filter(i => i.id === n.likes).sort((a, b) => a.lv - b.lv)[0], h = hearts(id);
  const line = n.lines[(S.day + Object.keys(NPCS).indexOf(id)) % n.lines.length];
  let html = `<div class="row"><img class="face" src="assets/npc/${id}.png" alt=""><div class="grow">${n.job}<div class="hearts">${'♥'.repeat(h)}${'♡'.repeat(5 - h)}</div></div></div>
    <p>“${line}”</p>
    <div class="row">${ico(CROPS[n.likes].icon)}<div class="grow">ชอบ${CROPS[n.likes].name}<div class="note">ให้วันละครั้ง สนิทขึ้น · มี ${liked ? liked.n : 0}</div></div>
    <button data-a="gift" ${!liked || f.gifted === S.day ? 'disabled' : ''}>${f.gifted === S.day ? 'ให้แล้ว' : 'ให้'}</button></div>`;
  if (id === 'dao') {
    const o = daoOrder(), have = bagList().filter(i => i.id === o.id).reduce((a, i) => a + i.n, 0);
    html += `<h3>คำสั่งซื้อพิเศษวันนี้</h3><div class="row">${ico(CROPS[o.id].icon)}<div class="grow">${CROPS[o.id].name} ×${o.n} ได้ ${orderPay(o.pay)} เหรียญ<div class="note">มี ${have}</div></div>
      <button data-a="send" ${o.done || have < o.n ? 'disabled' : ''}>${o.done ? 'ส่งแล้ว' : 'ส่งของ'}</button></div>`;
  } else html += `<div class="row"><div class="grow"></div><button data-a="role">${n.role}</button></div>`;
  html += `<p class="note">ครบ 5 หัวใจ: ${n.perk}${h >= 5 ? ' (ได้แล้ว)' : ''}</p>`;
  panel(`${n.name} · ${S.money} เหรียญ`, html, a => {
    if (a === 'role') { closePanel(); if (id === 'mali') openShop(); if (id === 'mek') openBuild(); if (id === 'elder') openTree(); }
    if (a === 'gift') {
      const go = () => { S.bag[liked.k]--; f.gifted = S.day; bond(id, 10); save(); openTalk(id); toast(`${n.name}ดีใจมาก`); };
      if (liked.lv >= 2) ask(`ให้${CROPS[liked.id].name} ระดับ${LEVELS[liked.lv].name} แก่${n.name}`, go, () => openTalk(id)); else go();
    }
    if (a === 'send') {
      const o = daoOrder(), use = pick(bagList().filter(i => i.id === o.id).sort((p, q) => p.lv - q.lv), o.n);
      const go = () => { for (const it of use) S.bag[it.k] -= it.n; o.done = true; S.money += orderPay(o.pay); bond(id, 10); save(); openTalk(id); };
      if (rareNote(use)) ask(`ส่งของตามคำสั่งซื้อ${rareNote(use)}`, go, () => openTalk(id)); else go();
    }
  });
  paintIcons($('#pBody'));
}
// draw everyone who is out, with a name over whoever is near
// height in tiles, true to life beside the player (1.55): the child is the shortest
const NPC_H = { mali: 1.42, mek: 1.68, dao: 1.18, elder: 1.66 };
function drawNpcs(now) {
  let el = $('#npcLabels');
  if (!el) { el = document.createElement('div'); el.id = 'npcLabels'; $('#labels').after(el); for (const id in NPCS) el.appendChild(document.createElement('span')).textContent = NPCS[id].name; }
  Object.keys(NPCS).forEach((id, i) => {
    const p = npcAt(id), tag = el.children[i];
    tag.hidden = !p || Math.hypot(p.x - S.x, p.y - S.y) > 3.5;
    if (!p) return;
    const bob = p.walking ? Math.abs(Math.sin(now * 9)) * 0.1 : Math.sin(now * 2 + i) * 0.02 + 0.02;
    const h = NPC_H[id];
    art('npc/' + id, p.x, p.y, h * 32 / img['npc/' + id].height, { lift: bob, uv: p.flip ? [1, 0, 0, 1] : [0, 0, 1, 1] });
    if (friend(id).talked !== S.day) R.glow(p.x, h + 0.4 + Math.sin(now * 4) * 0.06, p.y - 0.2, 0.3, [1, 0.85, 0.3], 0.9);   // something to say today
    if (!tag.hidden) { const [x, y] = R.project(p.x, h + 0.1, p.y - 0.3); tag.style.left = x + 'px'; tag.style.top = y + 'px'; }
  });
}
