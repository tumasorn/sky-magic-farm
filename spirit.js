'use strict';
// Water spirits: bought as the grower gets skilled, they water on the spirit power the player hands them.
// S.farmXp = plants ever picked. S.imp = {tier 0..3, power, day, done, on, first}
const IMPS = [null,
  { name: 'ภูตหยดน้ำ', lv: 5, cost: 2000, tiles: 8 },
  { name: 'ภูตสายธาร', lv: 10, cost: 6000, tiles: 20 },
  { name: 'ภูตฝน', lv: 15, cost: 15000, tiles: Infinity },
];
const IMP_POWER = 200;
const FOREMAN = { x: PLOT_X - 1.4, y: PLOT_Y + 3.6, w: 1, h: 1 };   // left of the plot, clear of the grove
const farmerLv = () => 1 + Math.floor(Math.sqrt((S.farmXp || 0) / 2.5));
const lvXp = lv => Math.ceil(2.5 * (lv - 1) ** 2);
const impState = () => {
  const m = S.imp || (S.imp = { tier: 0, power: 0, day: 0, done: 0, on: true, first: 'plot' });
  if (m.day !== S.day) { m.day = S.day; m.done = 0; }
  return m;
};
let impWait = 0, impAt = null, impGoal = null;

// one tile. night = the watering done while the player sleeps (moon carrots count it)
function impWater(night) {
  const m = impState();
  if (!m.tier || !m.on || m.done >= IMPS[m.tier].tiles) return false;
  if (night) for (const c of Object.values(S.cells)) if (c.crop && c.w && CROPS[c.crop].night) c.wetNight = true;
  const dry = Object.entries(S.cells).filter(([, c]) => c.crop && !c.w && !ripe(c));
  if (m.first === 'form') dry.sort((p, q) => (q[1].f || 0) - (p[1].f || 0));
  const next = dry.find(([, c]) => useOf(c) <= m.power);
  if (!next) return false;
  const [k, c] = next, [x, y] = k.split(',').map(Number), before = waterRank();
  m.power -= useOf(c); m.done++; S.waterXp += useOf(c);
  wet(x, y); if (night) c.wetNight = true;
  impGoal = { x: x + 0.5, y: y + 0.5 };
  if (waterRank() > before) toast(`น้ำเวทเลื่อนเป็น ${WATER_RANKS[waterRank()].name}! ปลดล็อก${WATER_RANKS[waterRank()].form}`, 6);
  return true;
}
function impUpdate(dt) {
  if ((impWait -= dt) > 0) return;
  impWait = 0.7;
  if (S.imp && S.imp.tier && impWater(false)) save();
}
function farmerGain() {
  const before = farmerLv(); S.farmXp = (S.farmXp || 0) + 1;
  const now = farmerLv(), open = IMPS.find(t => t && t.lv === now);
  if (now > before && open) toast(`ฝีมือผู้ปลูกระดับ ${now}! ซื้อ${open.name}ได้แล้ว กดปุ่ม ภูต`, 6);
}
function drawImps(now, dt) {
  const m = S.imp;
  if (!m || !m.tier) return;
  art('spirit/foreman', FOREMAN.x + 0.5, FOREMAN.y + 0.8, 0.85);
  const home = { x: FOREMAN.x + 1.1, y: FOREMAN.y + 1.6 }, goal = impGoal && m.on && m.power > 0 ? impGoal : home;
  impAt = impAt || { ...home };
  const t = Math.min(1, dt * 5); impAt.x += (goal.x - impAt.x) * t; impAt.y += (goal.y - impAt.y) * t;
  art('spirit/imp' + m.tier, impAt.x, impAt.y + 0.1, 0.8, { lift: 0.55 + 0.1 * Math.sin(now * 3) });
  R.glow(impAt.x, 1, impAt.y + 0.1, 0.8, [0.35, 0.85, 1], m.power > 0 ? 0.35 : 0.08);
  if (m.on && m.power > 0 && impGoal && Math.random() < dt * 8) puff(impAt.x, impAt.y, [0.35, 0.65, 1], 1);
}
function openSpirit() {
  const m = impState(), lv = farmerLv(), give = Math.floor(Math.min(S.mana, IMP_POWER - m.power)), tier = IMPS[m.tier];
  let html = `<p><b>ฝีมือผู้ปลูก ระดับ ${lv}</b></p><p class="note">เก็บอีก ${lvXp(lv + 1) - (S.farmXp || 0)} ครั้งจะขึ้นระดับ ${lv + 1}</p>`;
  if (tier) html += `<div class="row"><div class="grow"><b>พลังภูต ${m.power}/${IMP_POWER}</b><div class="note">มานาของคุณ ${Math.round(S.mana)} · ใช้พลังเท่ากับน้ำที่ต้นนั้นต้องการ${m.power ? '' : '<br><span class="full">พลังหมด ภูตหยุดรออยู่</span>'}</div></div>
      <button data-a="give" ${give < 1 ? 'disabled' : ''}>โอนมานา ${Math.max(0, give)}</button></div>
    <div class="row"><div class="grow"><b>${tier.name}</b><div class="note">${m.on ? 'กำลังรดน้ำ' : 'สั่งพักอยู่'} · วันนี้รดแล้ว ${m.done}${tier.tiles === Infinity ? '' : '/' + tier.tiles} ช่อง</div></div>
      <button data-a="on">${m.on ? 'ให้พัก' : 'ให้ทำงาน'}</button></div>
    <div class="row"><div class="grow"><b>ลำดับการรด</b><div class="note">ผู้คุมสวนสั่งภูตตามนี้</div></div>
      <button data-a="first">${m.first === 'form' ? 'ร่างเวทสูงก่อน' : 'ตามลำดับแปลง'}</button></div>`;
  html += '<h3>ภูตรับใช้</h3>' + IMPS.slice(1).map((t, j) => {
    const i = j + 1, have = m.tier >= i, open = m.tier === i - 1 && lv >= t.lv;
    return `<div class="row"><div class="grow"><b>${t.name}</b><div class="note">รดวันละ${t.tiles === Infinity ? 'ทั้งแปลง' : ` ${t.tiles} ช่อง`} · ต้องฝีมือ ${t.lv}${!have && m.tier < i - 1 ? ' · ต้องมีขั้นก่อนหน้า' : ''}</div></div>
      <button data-a="buy" data-v="${i}" ${have || !open || S.money < t.cost ? 'disabled' : ''}>${have ? 'มีแล้ว' : t.cost}</button></div>`;
  }).join('') + '<p class="note">ภูตรดต้นที่ยังแห้งตลอดวัน และรดส่วนที่เหลือให้ตอนคุณหลับ เข้าป่าหรือนอนพักได้เลย</p>';
  panel(`ภูต · ${S.money} เหรียญ`, html, (a, v) => {
    if (a === 'give') { const n = Math.floor(Math.min(S.mana, IMP_POWER - m.power)); S.mana -= n; m.power += n; SFX.play('cast'); }
    if (a === 'on') m.on = !m.on;
    if (a === 'first') m.first = m.first === 'form' ? 'plot' : 'form';
    if (a === 'buy') { const t = IMPS[+v]; if (S.money < t.cost || farmerLv() < t.lv || m.tier !== +v - 1) return; S.money -= t.cost; m.tier = +v; SFX.play('rare'); toast(`${t.name}มาช่วยแล้ว โอนมานาให้เพื่อเริ่มรด`, 5); }
    save(); openSpirit();
  });
}
