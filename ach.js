'use strict';
// Achievements: the "รางวัล" button. S.ach = ids already earned (and paid), S.st = things counted as they happen.
const count = k => { S.st = S.st || {}; S.st[k] = (S.st[k] || 0) + 1; };
const stat = k => (S.st && S.st[k]) || 0;
const bookBits = lv => Object.values(S.book).some(b => b & 1 << lv);
const kinds = () => Object.keys(S.book).filter(id => S.book[id]).length;
const bestHearts = () => Math.max(...Object.keys(NPCS).map(hearts));
// [id, name, what to do, reward, how far along, target]
const ACH = [
  ['pick1', 'ผลผลิตแรก', 'เก็บเกี่ยวผัก 1 ครั้ง', 20, () => stat('pick') || (kinds() ? 1 : 0), 1],
  ['pick50', 'นักปลูกขยัน', 'เก็บเกี่ยวผัก 50 ครั้ง', 150, () => stat('pick'), 50],
  ['pick300', 'เจ้าแห่งสวน', 'เก็บเกี่ยวผัก 300 ครั้ง', 800, () => stat('pick'), 300],
  ['eat1', 'รสชาติเวท', 'กินผักเพื่อรับสกิลครั้งแรก', 20, () => stat('eat'), 1],
  ['kind5', 'นักชิมพันธุ์', 'เก็บผักได้ 5 ชนิด', 100, kinds, 5],
  ['kindall', 'ครบทุกพันธุ์', 'เก็บผักได้ครบทุกชนิด', 1000, kinds, Object.keys(CROPS).length],
  ['rare', 'แสงสีฟ้า', 'เก็บผักระดับหายาก', 100, () => bookBits(2) || bookBits(3) ? 1 : 0, 1],
  ['legend', 'ตำนานในสวน', 'เก็บผักระดับตำนาน', 500, () => bookBits(3) ? 1 : 0, 1],
  ['hybrid', 'นักผสมพันธุ์', 'เก็บพันธุ์ผสมได้', 250, () => Object.keys(CROPS).some(id => CROPS[id].hybrid && S.book[id]) ? 1 : 0, 1],
  ['order10', 'พ่อค้าแม่ค้าคนโปรด', 'ส่งคำสั่งซื้อ 10 ครั้ง', 300, () => stat('order'), 10],
  ['rich', 'ถุงเงินตุง', 'มีเงิน 5,000 เหรียญ', 200, () => S.money, 5000],
  ['plot', 'ไร่ใหญ่', 'ขยายแปลงจนสุด', 500, () => S.plot, PLOTS.length - 1],
  ['house', 'คฤหาสน์หมอก', 'อัปเกรดบ้านจนสุด', 1000, () => S.house, HOUSES.length - 1],
  ['tool', 'ช่างมือหนึ่ง', 'อัปเกรดจอบและบัวจนสุด', 500, () => (S.tools.hoe || 0) + (S.tools.can || 0), 2 * (TOOL_LEVELS.length - 1)],
  ['rock', 'นักขุดสมบัติ', 'เปิดหินที่ขวางทาง 3 ก้อน', 100, () => stat('rock'), 3],
  ['friend', 'เพื่อนคนแรก', 'สนิทกับชาวบ้านครบ 5 หัวใจ', 300, bestHearts, 5],
  ['friends', 'ขวัญใจเกาะ', 'ครบ 5 หัวใจกับชาวบ้านทุกคน', 1200, () => Object.keys(NPCS).filter(id => hearts(id) >= 5).length, Object.keys(NPCS).length],
  ['tree', 'ปลุกต้นไม้แม่', 'ฟื้นต้นไม้แม่จนตื่นเต็มที่', 400, () => S.tree, 2],
  ['portal', 'ประตูเปิดแล้ว', 'ปลุกประตูรากไม้', 200, () => S.portal || 0, 1],
  ['forest', 'นักเดินป่า', 'เก็บของจากป่าหมอก 30 ชิ้น', 300, () => stat('find'), 30],
  ['hearts', 'หัวใจของป่า', 'พบหัวใจเมล็ดครบ 3 ดวง', 500, () => (S.hearts || []).length, 3],
  ['chapter', 'จบบทที่ 1', 'ถวายหัวใจเมล็ดให้ต้นไม้แม่', 800, () => S.chapter || 0, 1],
  ['pods', 'นักล่าฝักทอง', 'เก็บฝักเมล็ดหายากจากลำธารหมอก 5 ฝัก', 300, () => stat('pod'), 5],
  ['thorn', 'ฝ่าพุ่มหนาม', 'เผาพุ่มหนามเพื่อเข้าป่าลึก', 100, () => stat('burn'), 1],
  ['brew1', 'นักปรุงยาฝึกหัด', 'ปรุงยาขวดแรก', 100, () => S.brewed || 0, 1],
  ['brewall', 'ปรมาจารย์หม้อยา', 'ปรุงยาครบทุกสูตร', 1000, () => Object.keys(S.made || {}).length, Object.keys(POTIONS).length],
  ['day30', 'ครบหนึ่งเดือน', 'อยู่บนเกาะถึงวันที่ 30', 300, () => S.day, 30],
];
const earned = () => (S.ach || (S.ach = []));
// pays one that is newly reached and returns it
function claim() {
  const a = ACH.find(a => !earned().includes(a[0]) && a[4]() >= a[5]);
  if (a) { earned().push(a[0]); S.money += a[3]; }
  return a;
}
// called every frame of play; one announcement at a time, never over another message
let achWait = 0;
function checkAch(dt) {
  if ((achWait -= dt) > 0 || toastT > 0) return;
  achWait = 0.5;
  const a = claim();
  if (a) { toast(`🏆 ${a[1]} · ได้ ${a[3]} เหรียญ`, 3.5); SFX.play('coin'); save(); }
}
function openAch() {
  while (claim());   // anything already reached is paid before the list is shown
  save();
  const got = earned();
  panel(`รางวัลความสำเร็จ · ${got.length}/${ACH.length}`, ACH.map(([id, name, what, pay, at, to]) => {
    const done = got.includes(id), n = done ? to : Math.min(to, at());
    return `<div class="row${done ? ' ach-done' : ''}"><div class="ach-mark">${done ? '★' : '☆'}</div><div class="grow"><b>${name}</b><div class="note">${what} · ${pay} เหรียญ</div>
      <div class="ach-bar"><i style="width:${n / to * 100}%"></i></div></div><div class="note">${n}/${to}</div></div>`;
  }).join(''));
}
