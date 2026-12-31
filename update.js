// Tells a player who is online but still on an old version that a new one is out, and lists what changed.
const versions = () => { let major = 0, minor = 0; return PATCHES.map((p, i) => { if (p.big || i === 0) { major++; minor = 0; } else minor++; return { ...p, v: `${major}.${minor}.${i + 1}` }; }); };
const CURRENT = versions().at(-1).v;
const SEEN = 'sky-farm-seen-version';
const patchHtml = p => `<h3>v${p.v}${p.big ? ' · อัปเดตใหญ่' : ''} <span class="note">${p.date.split('-').reverse().join('/')}</span></h3>
  <ul class="patch">${p.notes.map(n => `<li>${n}</li>`).join('')}</ul>`;
const openPatches = (list = versions().reverse()) => panel(`อัปเดต v${CURRENT}`, list.map(patchHtml).join(''));
// once per version: what changed since this device last looked (newest 3). A new player sees nothing.
function showWhatsNew(newPlayer) {
  let seen = null; try { seen = localStorage.getItem(SEEN); localStorage.setItem(SEEN, CURRENT); } catch {}
  if (newPlayer || seen === CURRENT) return;
  const all = versions(), list = all.slice(all.findIndex(p => p.v === seen) + 1).reverse().slice(0, 3);
  if (list.length) openPatches(list);
}

// the last number counts every update, so it alone says which version is newer
let newCount = 0, snoozeTo = 0, lastLook = 0, looking = false, updating = false;
function drawUpdate(html, go) {
  const b = document.querySelector('#update');
  b.innerHTML = `<span>${html}</span>` + (go ? `<button id="uGo">${go}</button><button id="uX">ไว้ทีหลัง</button>` : '');
  b.hidden = false;
  if (go) { b.querySelector('#uGo').onclick = runUpdate; b.querySelector('#uX').onclick = () => { b.hidden = true; snoozeTo = Date.now() + 30 * 60e3; }; }
}
function showUpdate() {
  if (!updating && newCount > PATCHES.length && Date.now() >= snoozeTo) drawUpdate(`<b>มีอัปเดตใหม่</b><small>คุณเล่น v${CURRENT} อยู่</small>`, 'อัปเดต');
}
async function look(force) {
  if (navigator.onLine === false || document.hidden || looking || (!force && Date.now() - lastLook < 60e3)) return;
  looking = true; lastLook = Date.now();
  try {
    const r = await fetch('patches.js?t=' + Date.now(), { cache: 'no-store' });
    if (r.ok) newCount = ((await r.text()).match(/^\s*\{ date:/gm) || []).length;
    showUpdate();
  } catch {}   // offline: nothing happens
  looking = false;
}
async function runUpdate() {
  if (updating) return;
  updating = true; drawUpdate('<b>กำลังโหลดอัปเดต</b><small>เสร็จแล้วเกมจะเปิดใหม่เอง</small>');
  try {
    // refresh the browser's own copies, or the reload would hand back the old files
    await Promise.all(['./', 'index.html', 'style.css', 'chars.js', 'data.js', 'sfx.js', 'render.js', 'game.js', 'npc.js', 'forest.js', 'spirit.js', 'potion.js', 'neighbors.js', 'guide.js', 'ach.js', 'patches.js', 'update.js', 'sw.js']
      .map(f => fetch(f, { cache: 'reload' }).then(r => { if (!r.ok) throw new Error(f); })));
    if (running) save();
    location.reload();
  } catch { updating = false; drawUpdate('<b>โหลดอัปเดตไม่สำเร็จ</b><small>เซฟอยู่ครบ ตรวจเน็ตแล้วลองใหม่</small>', 'ลองใหม่'); }
}
setInterval(() => { if (Date.now() - lastLook >= 10 * 60e3) look(); showUpdate(); }, 30e3);
addEventListener('online', () => look(true));
document.addEventListener('visibilitychange', () => look());
setTimeout(() => look(true), 6e3);
