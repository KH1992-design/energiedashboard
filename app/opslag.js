// Opslag in de browser (IndexedDB) en het rekenblad dat de schermen bijwerkt
const OPSLAG=(()=>{
 let db=null;const mem=new Map(),luister=[];
 const kopie=v=>JSON.parse(JSON.stringify(v));
 // Alles in een transactie: ofwel lukt het volledig, ofwel verandert er niets
 const schrijf=(wis,zet)=>new Promise((ok,mis)=>{if(!db){mis(new Error('geen opslag'));return;}
  const t=db.transaction('docs','readwrite'),s=t.objectStore('docs');t.oncomplete=()=>{wis.forEach(p=>mem.delete(p));zet.forEach(([p,v])=>mem.set(p,v));ok();};t.onabort=t.onerror=()=>mis(t.error||new Error('niet bewaard'));
  try{wis.forEach(p=>s.delete(p));zet.forEach(([p,v])=>s.put(v,p));}catch(e){try{t.abort();}catch(x){}mis(e);}});
 const meld=paden=>luister.forEach(f=>f(paden));
 const doc=pad=>({
  get:()=>mem.get(pad),
  set:async v=>{await schrijf([],[[pad,kopie(v)]]);meld([pad]);},
  // Bewaart zonder de schermen opnieuw te tekenen
  stil:v=>schrijf([],[[pad,kopie(v)]]),
  delete:async()=>{await schrijf([pad],[]);meld([pad]);}
 });
 const nieuwid=()=>[...crypto.getRandomValues(new Uint8Array(10))].map(b=>b.toString(16).padStart(2,'0')).join('');
 return {doc,
  collection:pad=>({add:async v=>{const id=nieuwid();await doc(pad+'/'+id).set(v);return id;}}),
  lijst:pad=>[...mem].filter(([p])=>p.startsWith(pad+'/')).map(([p,v])=>({...v,id:p.slice(pad.length+1)})).sort((a,b)=>a.id<b.id?-1:1),
  // Alleen wat in een back-up hoort
  alles:()=>Object.fromEntries([...mem].filter(([p])=>p.startsWith('data/huis/'))),
  vervang:async(wat,nieuw)=>{const wis=[...mem.keys()].filter(p=>wat(p)&&!(p in nieuw)),zet=Object.entries(kopie(nieuw));await schrijf(wis,zet);meld([...wis,...zet.map(x=>x[0])]);},
  bijwijziging:f=>luister.push(f),
  open:()=>new Promise((ok,mis)=>{if(!window.indexedDB){mis(new Error('geen IndexedDB'));return;}
   const r=indexedDB.open('energiedashboard',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');};r.onerror=()=>mis(r.error);
   r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();const c=db.transaction('docs').objectStore('docs').openCursor();c.onerror=()=>mis(c.error);c.onsuccess=()=>{const k=c.result;if(!k){ok();return;}mem.set(k.key,k.value);k.continue();};};})
 };
})();
const dash=(()=>{
 const STANDAARD={hef:'2027',scop:'4',scopwp:'3',net:'Imewo',cat:'12',ketel:'nee',elk:'',gask:'',schuif:'1'};
 const vast={},calcs={},tekenaars={},luister=[];let klaar=false,params={...STANDAARD},gevraagd=false;
 // Bronnen uit de browser: naam en pad. markt vult de startfiches uit basis.json aan
 const PAD={meter_nieuw:'data/huis/meter',eigen:'data/huis/tarieven',markt:'data/huis/markt',beurs_nieuw:'data/huis/beurs',weer_nieuw:'data/huis/weer',offertes:'data/huis/offertes',pieknotities:'data/huis/pieken',instellingen:'data/huis/instellingen'};
 let bron={};
 const lees=id=>{if(!klaar)return {status:'laden',data:[]};if(bron[id])return bron[id];
  let d;if(PAD[id]){d=OPSLAG.lijst(PAD[id]);if(id==='markt')d=[...vast.markt.filter(r=>!d.some(x=>x.id===r.id)),...d];}else if(id in vast)d=vast[id];else throw new Error('onbekende bron '+id);
  return bron[id]={status:'ok',data:d};};
 const data=id=>{const c=calcs[id];if(!c)return lees(id);if(!klaar)return {status:'laden',data:[]};
  const inv=c.inputs.map(data);if(inv.some(r=>r.status==='error'))return {status:'error',data:[]};
  const p=JSON.stringify(params);if(c.uit&&c.inv.every((r,i)=>r===inv[i].data)&&(!c.metparams||c.p===p))return c.uit;
  gevraagd=false;let uit;try{uit={status:'ok',data:c.fn(...inv.map(r=>r.data))};}catch(e){console.error(id,e);uit={status:'error',data:[]};}
  Object.assign(c,{uit,inv:inv.map(r=>r.data),p,metparams:gevraagd});return uit;};
 const teken=el=>{const f=tekenaars[el.dataset.draw];if(!f)return;if(el.closest('[hidden].en-tab')){el.dataset.oud='1';return;}delete el.dataset.oud;try{f(el);}catch(e){console.error(el.dataset.draw,e);}};
 const allemaal=q=>document.querySelectorAll(q).forEach(teken);
 const knoppen=()=>document.querySelectorAll('input[data-param]').forEach(i=>{i.checked=params[i.dataset.param]===i.value;});
 const ververs=()=>{luister.forEach(f=>{try{f();}catch(e){console.error(e);}});allemaal('[data-draw]');};
 // Meerdere wijzigingen kort na elkaar geven een keer hertekenen
 let wacht=0;const straks=()=>{clearTimeout(wacht);wacht=setTimeout(ververs,80);};
 const leesparams=()=>{params={...STANDAARD,...(OPSLAG.doc('dash/params').get()||{})};knoppen();};
 OPSLAG.bijwijziging(paden=>{for(const id in PAD)if(paden.some(p=>p.startsWith(PAD[id]+'/')))delete bron[id];if(paden.includes('dash/params'))leesparams();straks();});
 return {
  colors:['var(--k-stroom)','var(--k-gas)','var(--k-zon)'],
  calc:(id,c)=>{calcs[id]={...c};},data,
  draw:(naam,f)=>{if(f)tekenaars[naam]=f;if(klaar)allemaal('[data-draw="'+naam+'"]');},
  onData:f=>{luister.push(f);},
  params:()=>{gevraagd=true;return {...params};},
  setParams:p=>{params={...params,...p};knoppen();straks();OPSLAG.doc('dash/params').stil(params).catch(e=>console.error(e));},
  setLink:id=>history.replaceState(null,'','#'+id),
  // Geeft een fout terug als de browser niets kan bewaren; gooit een fout als de app zelf niet laadt
  start:async()=>{const haal=async f=>{const r=await fetch('app/'+f);if(!r.ok)throw new Error(f+': '+r.status);return r.json();};
   const [b,beurs,weer]=await Promise.all(['basis.json','beurs.json','weer.json'].map(haal));Object.assign(vast,b,{beurs,weer,meter:[]});
   try{await OPSLAG.open();}catch(e){return e||new Error('geen opslag');}
   klaar=true;leesparams();ververs();
   new MutationObserver(ms=>ms.forEach(m=>{if(!m.target.hidden)m.target.querySelectorAll('[data-oud]').forEach(teken);})).observe(document.getElementById('dash-root'),{subtree:true,attributes:true,attributeFilter:['hidden']});
   let breed=innerWidth;addEventListener('resize',()=>{if(innerWidth===breed)return;breed=innerWidth;straks();});
   return null;}
 };
})();
