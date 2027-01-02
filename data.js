'use strict';
// All game numbers live here. "items" indexes are cells of assets/items.png (10 per row, 32px).
const CROPS = {
  morning: { name: 'ผักบุ้งสายลม', days: 2, seed: 10, sell: 20, stages: [0, 1, 2, 3], icon: 19, regrow: 1, times: 2,
    skill: 'wind', en: 10 },
  kale: { name: 'คะน้าหยกน้ำค้าง', days: 3, seed: 15, sell: 50, stages: [0, 4, 5, 6], icon: 20, skill: 'dew', en: 15 },
  carrot: { name: 'แครอทแสงจันทร์', days: 4, seed: 20, sell: 60, stages: [0, 7, 8, 9], icon: 21, skill: 'moon', en: 15,
    night: true, glow: [0.35, 0.75, 1] },
  chili: { name: 'พริกเพลิง', days: 5, seed: 35, sell: 30, stages: [0, 10, 11, 12], icon: 22, regrow: 2, skill: 'fire', en: 10,
    glow: [1, 0.45, 0.15] },
  tomato: { name: 'มะเขือดาว', days: 6, seed: 45, sell: 36, stages: [0, 13, 14, 15], icon: 23, regrow: 2, skill: 'luck', en: 20,
    glow: [1, 0.85, 0.3] },
  pumpkin: { name: 'ฟักทองยักษ์หลับ', days: 8, seed: 60, sell: 550, stages: [0, 16, 17, 18], icon: 24, skill: 'giant', en: 60,
    big: true, wake: 10 },
  corn: { name: 'ข้าวโพดสายฟ้า', days: 4, seed: 30, sell: 75, stages: [0, 30, 31, 32], icon: 39, skill: 'bolt', en: 15,
    glow: [1, 0.9, 0.35] },
  radish: { name: 'หัวไชเท้าน้ำแข็ง', days: 3, seed: 25, sell: 52, stages: [0, 33, 34, 35], icon: 40, skill: 'calm', en: 15,
    glow: [0.5, 0.85, 1] },
  berry: { name: 'สตรอว์เบอร์รีหัวใจ', days: 5, seed: 40, sell: 28, stages: [0, 36, 37, 38], icon: 41, regrow: 2, skill: 'charm', en: 20,
    glow: [1, 0.45, 0.7] },
  // hybrids: no seed in the market, only from growing the two parents side by side. Their skill lasts `long` times longer
  mist: { name: 'ผักไอหมอก', days: 4, seed: 0, sell: 150, stages: [0, 42, 43, 44], icon: 45, skill: 'dew', en: 40, hybrid: ['chili', 'kale'], long: 2,
    glow: [0.7, 0.6, 1] },
  moonstar: { name: 'แตงดาวจันทร์', days: 6, seed: 0, sell: 320, stages: [0, 46, 47, 48], icon: 49, skill: 'luck', en: 50, hybrid: ['tomato', 'carrot'], long: 2,
    glow: [0.6, 0.75, 1] },
};
// each vegetable's own colour: its badge, and the light over a ripe plant
const VEG_COLOR = { morning: '#7ed957', kale: '#19a974', carrot: '#2f6bff', chili: '#e53935', tomato: '#9b4dff', pumpkin: '#ff8c1a',
  corn: '#ffd91a', radish: '#7fd4ff', berry: '#ff6fae', mist: '#b8bfd0', moonstar: '#4b3fb5' };
// how many of one vegetable the store takes (growing plants counted)
const BARN = [{ cap: 99, cost: 0 }, { cap: 199, cost: 1500 }, { cap: 299, cost: 5000 }];
// magic water. xp = units poured on so far; each rank unlocks a form: how much water a tile of it drinks, what it sells for
const WATER_RANKS = [
  { name: 'น้ำใส', xp: 0, form: 'ร่างต้น', use: 1, price: 1, slow: 0, glow: null },
  { name: 'น้ำค้างเวท', xp: 200, form: 'ร่างเรือง', use: 2, price: 1.5, slow: 0, glow: [0.3, 0.95, 1] },
  { name: 'น้ำจันทร์', xp: 800, form: 'ร่างจันทรา', use: 3, price: 2, slow: 1, glow: [0.65, 0.65, 1] },
  { name: 'น้ำดารา', xp: 2500, form: 'ร่างดารา', use: 4, price: 2.5, slow: 1, glow: [1, 0.75, 0.3] },
  { name: 'น้ำต้นไม้แม่', xp: 6000, form: 'ร่างเทพพฤกษา', use: 5, price: 3, slow: 2, glow: [0.4, 1, 0.55] },
];
const PLAIN = Object.keys(CROPS).filter(id => !CROPS[id].hybrid);
const CROSS_CHANCE = 0.2;
// hoe and watering can: tiles worked at once, side by side
const TOOLS = { hoe: 'จอบ', can: 'บัวรดน้ำ' };
const TOOL_LEVELS = [{ tiles: 1, cost: 0 }, { tiles: 3, cost: 800 }, { tiles: 5, cost: 3000 }];
// secs: real seconds; 0 = lasts until you sleep
const SKILLS = {
  wind: { name: 'ก้าวลม', desc: 'เดินเร็วขึ้น', secs: 120, legend: 'ข้ามน้ำได้' },
  dew: { name: 'มือน้ำค้าง', desc: 'รดน้ำไม่เสียพลังงาน', secs: 180, legend: 'รดครั้งเดียวได้ทั้งแถว' },
  moon: { name: 'ตาจันทร์', desc: 'กลางคืนสว่าง และเห็นเมล็ดเรืองแสง', secs: 0, legend: 'เห็นระดับของต้นที่เพิ่งปลูก' },
  fire: { name: 'มือเพลิง', desc: 'พรวนครั้งละ 3 ช่อง และละลายหินน้ำแข็ง', secs: 180, legend: 'ดินที่พรวนชุ่มน้ำเอง' },
  luck: { name: 'โชคดาว', desc: 'สุ่มได้ระดับสูงบ่อยขึ้น', secs: 0, legend: 'ปลูกได้ระดับดีขึ้นไปแน่นอน' },
  giant: { name: 'พลังยักษ์', desc: 'พลังงานสูงสุด +50% และยกหินใหญ่ได้', secs: 0, legend: 'ทำงานไม่เสียพลังงาน' },
  bolt: { name: 'มือสายฟ้า', desc: 'เก็บผักสุกใกล้ ๆ ได้หลายต้นในครั้งเดียว', secs: 180, legend: 'เก็บผักสุกทั้งแปลง' },
  calm: { name: 'ใจเย็น', desc: 'เวลาในเกมเดินช้าลง', secs: 180, legend: 'เวลาหยุดเดิน' },
  charm: { name: 'เสน่ห์หัวใจ', desc: 'ชาวบ้านสนิทเร็วขึ้น', secs: 0, legend: 'หัวใจเพิ่ม 3 เท่า' },
};
const LEVELS = [
  { name: 'ธรรมดา', p: 0.70, lp: 0.55, power: 1, time: 1, price: 1, color: null },
  { name: 'ดี', p: 0.22, lp: 0.30, power: 1.25, time: 1.5, price: 1.5, color: [0.35, 1, 0.45] },
  { name: 'หายาก', p: 0.07, lp: 0.12, power: 1.5, time: 2, price: 3, color: [0.35, 0.65, 1] },
  { name: 'ตำนาน', p: 0.01, lp: 0.03, power: 2, time: 3, price: 8, color: [1, 0.8, 0.2] },
];
const SPELLS = {
  rain: { name: 'ฝนน้อย', mana: 20, stage: 0, desc: 'รดน้ำ 3×3 ช่อง' },
  root: { name: 'เร่งราก', mana: 30, stage: 1, desc: 'ผักตรงหน้าโตเพิ่ม 1 วัน' },
  moonlight: { name: 'แสงจันทร์จำลอง', mana: 25, stage: 2, desc: 'แครอทแสงจันทร์ตรงหน้าโตได้แม้รดตอนกลางวัน' },
};
const HOUSES = [
  { name: 'กระท่อม', cost: 0 },
  { name: 'บ้านไม้', cost: 1500, perk: 'ครัว: สกิลจากผักนานขึ้น 25%' },
  { name: 'บ้านหินเวท', cost: 6000, perk: 'มานาสูงสุด +50' },
  { name: 'คฤหาสน์หมอก', cost: 20000, perk: 'ห้องเพาะ: สุ่มระดับต้นธรรมดาที่ใกล้บ้านที่สุดใหม่ วันละ 1 ครั้ง' },
];
// w/h: footprint in tiles; scale: pixels of art per world tile is 32
const BUILDS = {
  // the house can be moved and turned, never sold or stored
  house: { name: 'บ้าน', cost: 0, w: 3, h: 2, turns: true, fixed: true },
  fence: { name: 'รั้ว', turns: true, cost: 5, w: 1, h: 1, img: 'fence', desc: 'กดหมุนเพื่อสลับแนวนอนและแนวตั้ง' },
  flowers: { name: 'แปลงดอกไม้เรืองแสง', walk: true, desc: 'เดินผ่านได้', cost: 60, w: 1, h: 1, img: 'flowers', light: [0.35, 0.6, 1] },
  scarecrow: { name: 'หุ่นไล่กาเวท', cost: 150, w: 1, h: 1, img: 'scarecrow' },
  bench: { name: 'ม้านั่ง', turns: true, cost: 200, w: 2, h: 1, img: 'bench', desc: 'นั่งพักวันละครั้ง ฟื้นแรง 30' },
  arch: { name: 'ซุ้มดอกไม้', turns: true, walk: true, cost: 250, w: 2, h: 1, img: 'arch', desc: 'เดินลอดได้' },
  fountain: { name: 'น้ำพุมานา', cost: 900, w: 2, h: 2, img: 'fountain', light: [0.3, 0.7, 1], desc: 'มานาสูงสุด +30 (มีผลหลังเดียว)' },
  windmill: { name: 'กังหันลมเวท', turns: true, cost: 2500, w: 3, h: 2, img: 'windmill', desc: 'ทุกเช้าได้ 40 เหรียญ (มีผลหลังเดียว)' },
  // made from what the forest gives: coins and goods
  shroomlamp: { name: 'โคมเห็ด', cost: 50, goods: { shroom: 6, wood: 2 }, w: 1, h: 1, img: 'shroomlamp', light: [0.35, 0.9, 1], desc: 'แสงฟ้าจากป่าหมอก' },
  shroombed: { name: 'แปลงเพาะเห็ด', cost: 100, goods: { shroom: 4, wood: 10 }, w: 2, h: 1, img: 'shroombed', light: [0.3, 0.7, 1], desc: 'ทุกเช้าได้เห็ดเรืองแสง 2 ดอก (มีผลหลังเดียว)' },
  totem: { name: 'รูปสลักภูตป่า', cost: 200, goods: { shroom: 8, wood: 14 }, w: 1, h: 1, img: 'totem', light: [0.4, 1, 0.5], desc: 'พลังงานสูงสุด +20 (มีผลหลังเดียว)' },
  path: { name: 'ทางเดิน', cost: 5, w: 1, h: 1, img: 'path', flat: true },
  lantern: { name: 'โคมเวท', cost: 120, w: 1, h: 1, img: 'lantern', light: [1, 0.75, 0.35] },
  crate: { name: 'กล่องขายผลผลิต', turns: true, cost: 300, w: 2, h: 1, img: 'crate', scale: 1.2, desc: 'ขายได้โดยไม่ต้องไปตลาด' },
  cauldron: { name: 'หม้อปรุงยาเวท', cost: 800, w: 1, h: 1, img: 'cauldron', scale: 1, light: [0.7, 0.35, 1], desc: 'ปรุงยาจากผัก ต้องฝีมือผู้ปลูกระดับ 3' },
  marketbox: { name: 'ตู้ตลาดเวท', cost: 600, w: 2, h: 1, img: 'marketbox', scale: 1.15, light: [0.35, 0.8, 1], desc: 'ได้ปุ่ม ตลาด ในเมนู เปิดตลาดได้จากทุกที่' },
  well: { name: 'บ่อน้ำเล็ก', cost: 500, w: 2, h: 2, img: 'well', scale: 1.3 },
  shrine: { name: 'แท่นภูต', turns: true, cost: 1200, w: 2, h: 2, img: 'shrine', light: [0.3, 0.6, 1], desc: 'รดน้ำ 5×5 รอบแท่นทุกเช้า' },
  greenhouse: { name: 'เรือนกระจก', turns: true, cost: 5000, w: 4, h: 3, img: 'greenhouse', desc: 'แครอทแสงจันทร์โตได้แม้รดตอนกลางวัน' },
};
const PLOTS = [ { size: 4, cost: 0 }, { size: 6, cost: 300 }, { size: 8, cost: 1000 }, { size: 10, cost: 2200 }, { size: 12, cost: 4000 } ];
const TREE_NEED = [10, 30]; // crops donated to reach stage 1 and 2
const DAY_SECONDS = 600;
const MIN_AWAKE = 120; // real seconds up before a night's sleep renews the daily things
