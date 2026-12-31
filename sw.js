// network first, so a new release shows up at once; the cache is for offline play
const C='sky-farm-v42';
const FILES=['./','index.html','style.css','chars.js','data.js','sfx.js','render.js','game.js','npc.js','forest.js','spirit.js','potion.js','neighbors.js','assets/cauldron.png','assets/potion/heal.png','assets/potion/water.png','assets/potion/mana.png','assets/potion/spirit.png','assets/potion/extend.png','assets/potion/charm.png','assets/potion/root.png','assets/spirit/imp1.png','assets/spirit/imp2.png','assets/spirit/imp3.png','assets/spirit/foreman.png','assets/spirit/bucket.png','guide.js','ach.js','patches.js','update.js','manifest.webmanifest',
  ...['panel','button','tab','slot','hudbtn','bar','card','action'].map(n=>'assets/ui/'+n+'.png'),
  ...['portal','bramble','shroom','wood','pod','cave','heart','stone','stalagmite'].map(n=>'assets/forest/'+n+'.png'),
  ...['mali','mek','dao','elder','mali_walk','mek_walk','dao_walk','elder_walk'].map(n=>'assets/npc/'+n+'.png'),
  ...['boy','girl','items','house1','house2','house3','house4','stall',...['worldtree','grove_front','grove_back','grove_caps','mushrooms','crystal','lotus','cliff','fall','grass','stones','sky'].map(n=>'map/'+n),'lantern','crate','well','shrine','greenhouse','fence','path','shroomlamp','shroombed','totem','marketbox','windmill','mill_body','fountain','bench','scarecrow','flowers','arch','icerock','boulder','tiles_grass','icon',...['house1','house2','house3','house4','greenhouse','crate','fence','shrine','windmill','mill_body','bench','arch'].flatMap(n=>[n+'_1',n+'_2',n+'_3'])].map(n=>'assets/'+n+'.png')];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  if(new URL(e.request.url).searchParams.has('t'))return;
  e.respondWith(fetch(e.request.url,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})));});
