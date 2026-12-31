'use strict';
// Potions, brewed at the cauldron from the bag. S.potions = {"id:quality": n}; quality = average level of what went in.
// A potion never gives a skill: only eating does, one at a time.
const POTIONS = {
  heal: { name: 'ยาฟื้นแรง', need: { kale: 2, morning: 1 }, desc: m => `แรง +${Math.round(60 * m)}` },
  water: { name: 'ยาน้ำทิพย์', need: { radish: 2, kale: 1 }, desc: () => 'เติมน้ำเต็มถังได้จากทุกที่' },
  mana: { name: 'ยาจันทร์ใส', need: { carrot: 2, radish: 1 }, desc: () => 'มานาเต็ม' },
  spirit: { name: 'ยาพลังภูต', need: { corn: 2, chili: 1 }, desc: m => `พลังภูต +${Math.round(100 * m)}` },
  extend: { name: 'ยายืดมนตร์', need: { berry: 2, morning: 2 }, desc: m => `เวลาสกิลที่เหลือเพิ่มอีก ${Math.round(100 * m)}%` },
  charm: { name: 'ยาเสน่ห์ตลาด', need: { tomato: 2, berry: 1 }, desc: m => `ขายผลผลิตได้เพิ่ม ${Math.round(25 * m)}% จนเข้านอน` },
  root: { name: 'ยาเร่งราก', need: { carrot: 2 }, goods: { shroom: 3 }, desc: () => 'ผักทุกต้นโตเพิ่ม 1 วัน (วันละครั้ง)' },
};
const QUALITY = [1, 1.25, 1.5, 2];
const POTION_WATER = 10, POTION_MANA = 15, POTION_MAX = 20, CAULDRON_LV = 3;
const potionImg = id => `<img class="thumb" src="assets/potion/${id}.png" alt="">`;
const potionName = (id, q) => POTIONS[id].name + (q ? ` (${LEVELS[q].name})` : '');
// two recipes from the start; one more per 5 bottles brewed and per villager at 2 hearts
const recipesKnown = () => Math.min(Object.keys(POTIONS).length,
  2 + Math.floor((S.brewed || 0) / 5) + Object.keys(NPCS).filter(id => hearts(id) >= 2).length);
const bottles = id => Object.entries(S.potions || {}).reduce((a, [k, n]) => a + (k.split(':')[0] === id ? n : 0), 0);
// what a potion sells for: half as much again as its ingredients at that quality
const potionPrice = (id, q) => {
  const p = POTIONS[id];
  const veg = Object.entries(p.need).reduce((a, [c, n]) => a + CROPS[c].sell * n, 0) * LEVELS[q].price;
  const goods = Object.entries(p.goods || {}).reduce((a, [g, n]) => a + GOODS[g].sell * n, 0);
  return Math.round((veg + goods) * 1.5 * charm());
};
const charm = () => 1 + (S.charm && S.charm.day === S.day ? S.charm.k : 0);
// the cheapest produce first
function ingredients(id) {
  const use = [];
  for (const [crop, n] of Object.entries(POTIONS[id].need)) {
    const got = pick(bagList().filter(i => i.id === crop).sort((p, q) => priceOf(p) - priceOf(q)), n);
    if (got.reduce((a, i) => a + i.n, 0) < n) return null;
    use.push(...got);
  }
  return use;
}
const hasForest = p => Object.entries(p.goods || {}).every(([g, n]) => ((S.goods || {})[g] || 0) >= n);
// why it can't be brewed now, or ''
function lacks(id) {
  const p = POTIONS[id];
  if (!ingredients(id) || !hasForest(p)) return 'วัตถุดิบไม่พอ';
  if (S.water < POTION_WATER) return `น้ำในถังไม่พอ ${POTION_WATER}`;
  if (S.mana < POTION_MANA) return `มานาไม่พอ ${POTION_MANA}`;
  if (bottles(id) >= POTION_MAX) return `มีครบ ${POTION_MAX} ขวดแล้ว`;
  return '';
}
let brewing = null;
function brew(id) {
  if (lacks(id)) return toast(lacks(id));
  const use = ingredients(id);
  const go = () => {
    const n = use.reduce((a, i) => a + i.n, 0), q = Math.round(use.reduce((a, i) => a + i.lv * i.n, 0) / n);
    for (const it of use) S.bag[it.k] -= it.n;
    for (const [g, c] of Object.entries(POTIONS[id].goods || {})) S.goods[g] -= c;
    S.water -= POTION_WATER; S.mana -= POTION_MANA;
    S.potions = S.potions || {}; const k = id + ':' + q; S.potions[k] = (S.potions[k] || 0) + 1;
    const before = recipesKnown(); S.brewed = (S.brewed || 0) + 1; (S.made || (S.made = {}))[id] = 1; count('brew');
    const [x, y] = front(); closePanel(); brewing = { t: 1.6, x: x + 0.5, y: y + 0.5, state: S };
    play('cast'); save(); drawSeeds();
    toast(`ปรุง${potionName(id, q)} สำเร็จ${recipesKnown() > before ? ' · ได้สูตรใหม่!' : ''}`, 3.5);
  };
  if (rareNote(use)) ask(`ใช้ปรุงยา${rareNote(use)}`, go, openBrew); else go();
}
function brewUpdate(dt) {
  if (!brewing) return;
  if (brewing.state !== S || (brewing.t -= dt) <= 0) { if (brewing.state === S && brewing.t <= 0) { puff(brewing.x, brewing.y, [1, 0.85, 0.4], 24); SFX.play('rare'); } brewing = null; return; }
  if (Math.random() < dt * 14) puff(brewing.x, brewing.y, [0.75, 0.4, 1], 2);
}
function openBrew() {
  const known = recipesKnown();
  panel('หม้อปรุงยาเวท', `<p class="note">ใช้น้ำ ${POTION_WATER} และมานา ${POTION_MANA} ต่อขวด · น้ำ ${S.water} · มานา ${Math.round(S.mana)}<br>ใช้ผักระดับสูง ยาจะแรงและขายได้แพงขึ้น</p>` +
    Object.entries(POTIONS).map(([id, p], i) => {
      if (i >= known) return `<div class="row"><span class="ico unknown">?</span><div class="grow"><b>สูตรปริศนา</b><div class="note">ปรุงครบทุก 5 ขวด หรือสนิทกับชาวบ้าน 2 หัวใจ</div></div></div>`;
      const need = Object.entries(p.need).map(([c, n]) => `${veg(c, inBag(c))} <span class="${inBag(c) < n ? 'full' : ''}">×${n}</span>`).join(' ') +
        Object.entries(p.goods || {}).map(([g, n]) => ` ${GOODS[g].name} ${(S.goods || {})[g] || 0}/${n}`).join('');
      return `<div class="row">${potionImg(id)}<div class="grow"><b>${p.name}</b> <span class="note">มี ${bottles(id)}</span><div class="note">${p.desc(1)}</div><div class="need">${need}</div></div>
        <button data-a="brew" data-v="${id}" ${lacks(id) ? 'disabled' : ''}>ปรุง</button></div>`;
    }).join(''), (a, v) => brew(v));
  paintIcons($('#pBody'));
}
// returns why it would be wasted, or does it
function potionEffect(id, m) {
  if (id === 'heal') { if (S.en >= maxEn()) return 'แรงเต็มอยู่แล้ว'; S.en = Math.min(maxEn(), S.en + 60 * m); }
  if (id === 'water') { if (S.water >= tankCap()) return 'ถังน้ำเต็มแล้ว'; S.water = tankCap(); }
  if (id === 'mana') { if (S.mana >= maxMana()) return 'มานาเต็มอยู่แล้ว'; S.mana = maxMana(); }
  if (id === 'spirit') { const s = S.imp; if (!s || !s.tier) return 'ยังไม่มีภูต'; if (s.power >= IMP_POWER) return 'พลังภูตเต็มแล้ว'; s.power = Math.min(IMP_POWER, s.power + Math.round(100 * m)); }
  if (id === 'extend') { if (!S.skill || S.skill.left === null) return 'ใช้ได้กับสกิลที่จับเวลาอยู่เท่านั้น'; S.skill.left += S.skill.left * m; }
  if (id === 'charm') { if (charm() >= 1 + 0.25 * m) return 'ฤทธิ์ยาเสน่ห์ยังอยู่'; S.charm = { day: S.day, k: 0.25 * m }; }
  if (id === 'root') {
    if (S.rootDay === S.rday) return 'วันนี้ใช้ยาเร่งรากไปแล้ว';
    const grow = Object.entries(S.cells).filter(([, c]) => c.crop && !ripe(c));
    if (!grow.length) return 'ไม่มีผักที่กำลังโต';
    for (const [k, c] of grow) { c.g++; const [x, y] = k.split(',').map(Number); puff(x + 0.5, y + 0.5, [0.4, 1, 0.5], 6); }
    S.rootDay = S.rday;
  }
  return '';
}
function drink(k) {
  const [id, q] = k.split(':');
  if (!(S.potions[k] > 0)) return;
  const why = potionEffect(id, QUALITY[+q]);
  if (why) return toast(why);
  S.potions[k]--; SFX.play('cast'); save(); toast(`ดื่ม${potionName(id, +q)}แล้ว`); openBag();
}
function sellPotion(k) {
  const [id, q] = k.split(':');
  if (!(S.potions[k] > 0)) return;
  const pay = potionPrice(id, +q);
  S.potions[k]--; S.money += pay; SFX.play('coin'); save(); toast(`ขาย${potionName(id, +q)} ได้ ${pay} เหรียญ`);
}
const potionList = () => Object.entries(S.potions || {}).filter(e => e[1] > 0).map(([k, n]) => { const [id, q] = k.split(':'); return { k, id, q: +q, n }; });
const potionRows = (act, label) => potionList().map(p => `<div class="row">${potionImg(p.id)}<div class="grow"><b>${potionName(p.id, p.q)}</b> ×${p.n}<div class="note">${POTIONS[p.id].desc(QUALITY[p.q])}</div></div>
  <button data-a="${act}" data-v="${p.k}">${label(p)}</button></div>`).join('');
// some days the village wants a bottle as well
function potionOrder() {
  if (!S.brewed) return null;
  if (!S.potionOrder || S.potionOrder.day !== S.rday) {
    const ids = Object.keys(POTIONS).slice(0, recipesKnown()), id = ids[Math.floor(Math.random() * ids.length)];
    S.potionOrder = { day: S.rday, id, want: Math.random() < 0.5, done: false };
  }
  return S.potionOrder.want ? S.potionOrder : null;
}
const potionOrderPay = o => orderPay(Math.round(potionPrice(o.id, 0) * 1.7));
function potionOrderRow() {
  const o = potionOrder(); if (!o) return '';
  const have = bottles(o.id);
  return `<div class="row">${potionImg(o.id)}<div class="grow">ชาวบ้านต้องการ ${POTIONS[o.id].name} 1 ขวด ได้ ${potionOrderPay(o)} เหรียญ<div class="note">มี ${have}</div></div>
    <button data-a="porder" ${o.done || !have ? 'disabled' : ''}>${o.done ? 'ส่งแล้ว' : 'ส่งยา'}</button></div>`;
}
function sendPotion() {
  const o = potionOrder(), p = o && potionList().filter(i => i.id === o.id).sort((a, b) => a.q - b.q)[0];
  if (!p || o.done) return;
  S.potions[p.k]--; o.done = true; count('order'); S.money += potionOrderPay(o); SFX.play('coin'); save();
}
