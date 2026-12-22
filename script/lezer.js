// Leest tekst met posities uit een pdf (FlateDecode, ToUnicode)
async function pdfTekst(buf){
 const u8=new Uint8Array(buf);let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
 const inflate=async b=>{const ds=new DecompressionStream('deflate');const w=ds.writable.getWriter();w.write(b).catch(()=>{});w.close().catch(()=>{});const r=ds.readable.getReader(),p=[];try{for(;;){const {done,value}=await r.read();if(done)break;p.push(value);}}catch(e){}let o='';p.forEach(a=>{for(let i=0;i<a.length;i+=8192)o+=String.fromCharCode.apply(null,a.subarray(i,i+8192));});return o;};
 const obj={};
 const re=/(\d+)\s+\d+\s+obj\b/g;let m;
 while((m=re.exec(s))){const st=m.index+m[0].length,end=s.indexOf('endobj',st);if(end<0)break;let body=s.slice(st,end);const k=body.search(/stream\r?\n/);
  if(k>=0){const dict=body.slice(0,k),hs=st+k+(s[st+k+6]==='\r'?8:7);const L=dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);let e=L?hs+Number(L[1]):s.indexOf('endstream',hs);const raw=u8.subarray(hs,e);obj[m[1]]={dict,data:/FlateDecode/.test(dict)?await inflate(raw):s.slice(hs,e)};re.lastIndex=Math.max(e,end);}
  else obj[m[1]]={dict:body};}
 for(const o of Object.values({...obj}))if(/\/Type\s*\/ObjStm/.test(o.dict)){const n=+o.dict.match(/\/N\s+(\d+)/)[1],f=+o.dict.match(/\/First\s+(\d+)/)[1],h=o.data.slice(0,f).trim().split(/\s+/).map(Number);for(let i=0;i<n;i++)obj[h[2*i]]={dict:o.data.slice(f+h[2*i+1],i+1<n?f+h[2*i+3]:undefined)};}
 const ref=(d,k)=>{const x=d.match(new RegExp('/'+k+'\\s+(\\d+)\\s+\\d+\\s+R'));return x&&obj[x[1]];};
 const cmap=t=>{const c={};const hx=h=>{let o='';for(let i=0;i<h.length;i+=4)o+=String.fromCharCode(parseInt(h.substr(i,4),16));return o;};
  (t.match(/beginbfchar[\s\S]*?endbfchar/g)||[]).forEach(b=>{for(const x of b.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g))c[parseInt(x[1],16)]=hx(x[2]);});
  (t.match(/beginbfrange[\s\S]*?endbfrange/g)||[]).forEach(b=>{for(const x of b.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g)){const a=parseInt(x[1],16),z=parseInt(x[2],16);if(x[3]){const v=parseInt(x[3],16);for(let i=a;i<=z&&i-a<65536;i++)c[i]=String.fromCharCode(v+i-a);}else[...x[4].matchAll(/<([0-9A-Fa-f]+)>/g)].forEach((y,i)=>c[a+i]=hx(y[1]));}});return c;};
 const items=[];let pg=0;
 for(const o of Object.values(obj)){if(!/\/Type\s*\/Page\b(?!s)/.test(o.dict))continue;pg++;
  let R=o.dict;const rr=ref(R,'Resources');if(rr)R+=rr.dict;const fr=ref(R,'Font');if(fr)R+=' /Font '+fr.dict;const fonts={};
  const fb=R.match(/\/Font\s*<<([\s\S]*?)>>/);for(const x of (fb?fb[1]:'').matchAll(/\/([^\s\/]+)\s+(\d+)\s+\d+\s+R/g)){const f=obj[x[2]];if(!f)continue;const tu=ref(f.dict,'ToUnicode');fonts[x[1]]={two:/Type0/.test(f.dict),map:tu&&tu.data?cmap(tu.data):null};}
  const ids=(o.dict.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/)||[,''])[1].match(/\d+(?=\s+\d+\s+R)/g)||[];
  const c=ids.map(i=>obj[i]&&obj[i].data||'').join('\n');
  const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
  let ctm=[1,0,0,1,0,0],stk=[],tm=[1,0,0,1,0,0],lm=tm,font=null,lead=0,a=[];
  const dec=t=>{let b='';if(t[0]==='<'){const h=t.slice(1,-1).replace(/\s/g,'');for(let i=0;i<h.length;i+=2)b+=String.fromCharCode(parseInt(h.substr(i,2).padEnd(2,'0'),16));}else b=t.slice(1,-1).replace(/\\([0-7]{1,3}|\r?\n|.)/g,(_,e)=>/^[0-7]/.test(e)?String.fromCharCode(parseInt(e,8)):({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'}[e]??(/\n/.test(e)?'':e)));
   if(!font)return b;let r='';if(font.two)for(let i=0;i+1<b.length;i+=2){const k=b.charCodeAt(i)*256+b.charCodeAt(i+1);r+=font.map&&font.map[k]!=null?font.map[k]:'';}else for(const ch of b){const k=ch.charCodeAt(0);r+=font.map&&font.map[k]!=null?font.map[k]:k===128?'€':ch;}return r;};
  const show=t=>{const p=mul(tm,ctm);items.push({p:pg,x:p[4],y:p[5],t});};
  for(const x of c.matchAll(/\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\)|<<|>>|<[0-9A-Fa-f\s]*>|\[|\]|\/[^\s\/\[\]()<>]+|[-+]?\d*\.?\d+|[A-Za-z'"*]+\d?/g)){const t=x[0];
   if(/^[-+.\d(<\/\[\]]/.test(t)){a.push(t);continue;}const n=a.filter(z=>/^[-+.\d]/.test(z)).map(Number);
   if(t==='q')stk.push(ctm);else if(t==='Q')ctm=stk.pop()||ctm;else if(t==='cm')ctm=mul(n.slice(-6),ctm);else if(t==='BT')tm=lm=[1,0,0,1,0,0];
   else if(t==='Tf')font=fonts[(a.find(z=>z[0]==='/')||'').slice(1)]||null;else if(t==='Tm')tm=lm=n.slice(-6);else if(t==='TL')lead=n[0];
   else if(t==='Td'||t==='TD'){if(t==='TD')lead=-n[1];tm=lm=mul([1,0,0,1,n[0],n[1]],lm);}else if(t==='T*')tm=lm=mul([1,0,0,1,0,-lead],lm);
   else if(t==='Tj')show(a.filter(z=>/^[(<]/.test(z)).map(dec).join(''));
   else if(t==='TJ'){let r='';for(const z of a)if(/^[(<]/.test(z))r+=dec(z);else if(/^[-+.\d]/.test(z)&&Number(z)<-250)r+=' ';show(r);}
   a=[];}
 }
 items.sort((a,b)=>a.p-b.p||b.y-a.y||a.x-b.x);const L=[];
 for(const i of items){const l=L[L.length-1];if(l&&l.p===i.p&&Math.abs(l.y-i.y)<3)l.i.push(i);else L.push({p:i.p,y:i.y,i:[i]});}
 const uit=L.map(l=>l.i.sort((a,b)=>a.x-b.x).map(i=>i.t).join('')).filter(t=>t.trim());uit.pos=L;return uit;
}
function kolommen(L){const o={};for(const l of L||[])for(const i of l.i){const k=l.p+(i.x<300?'a':'b');o[k]=(o[k]||'')+i.t;}return Object.values(o).join('\n');}
function dyn(t){const F=[...t.matchAll(/\(\s*(\d+,\s*\d+)\s*x\s*Belpex\s*([+\-–])\s*(\d+,\s*\d+)\s*\)/g)].map(m=>{const n=s=>Number(s.replace(/\s/g,'').replace(',','.'));return {f:n(m[1]),t:n(m[3])*(m[2]==='+'?1:-1)};}),a=F.find(x=>x.t>=0),i=F.find(x=>x.t<0);return {...(a?{fa:a.f,ta:a.t}:{}),...(i?{fi:i.f,ti:i.t}:{})};}
// Haalt de prijzen uit de tekst van een Energie.be-tariefkaart
// Nieuwe opmaak: het getal staat vlak onder zijn titel, op ongeveer dezelfde plaats van links
function onder(L,titel){for(const l of L||[]){const k=l.i.find(i=>i.t.trim()===titel);if(!k)continue;for(const r of L){if(r.p!==l.p||r.y>=l.y-5||r.y<l.y-55)continue;const t=r.i.filter(i=>i.x>=k.x-25&&i.x<=k.x+40).map(i=>i.t).join('').replace(/\s/g,''),m=t.match(/^-?\d+(?:,\d+)?/);if(m)return Number(m[0].replace(',','.'));}}return null;}
function leesKaart(regels){
 const t=regels.join('\n'),G=['Antwerpen','Halle-Vilvoorde','Imewo','Kempen','Limburg','Midden-Vlaanderen','West','Zenne-Dijle'];
 const n=s=>s==null?null:Number(s.replace(/\s/g,'').replace(',','.')),v=r=>{const m=t.match(r);return m?n(m[1]):null;};
 const kop=regels.find(r=>/^\s*(Gas|Elektriciteit)/.test(r))||'';
 const soort=/^\s*Gas/.test(kop)?'gas':/^\s*Elektriciteit/.test(kop)?'elektriciteit':/aardgas/i.test(t.slice(0,2500))?'gas':'elektriciteit';
 const M=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
 const dm=(kop+'\n'+t).match(new RegExp('('+M.join('|')+')\\s+(20\\d\\d)','i'));
 const datum=dm?dm[2]+'-'+String(M.indexOf(dm[1].toLowerCase())+1).padStart(2,'0')+'-01':'';
 const lev=/Energie\.be/i.test(t)?'Energie.be ':'';
 const k={soort,datum,naam:lev+(soort==='gas'?'gas':'elektriciteit')+(/dynamisch/i.test(kop)?' dynamisch':/vast/i.test(kop)?' vast':/variabel/i.test(kop)?' variabel':'')+(dm?', '+dm[1].toLowerCase()+' '+dm[2]:''),
  ...(/dynamisch/i.test(kop)?{type:'dynamisch',index:'kwartier',...dyn(t+'\n'+kolommen(regels.pos))}:/variabele prijs|energieprijs is variabel/i.test(t)?{type:'variabel'}:{}),energie:v(/Energieprijs\s*\n?\s*(-?\d+,\d+)/),vast:v(/Vaste vergoeding\s*\n?\s*(\d+(?:,\d+)?)\s*\n?\s*\(€/),bijdrage:v(/Bijdrage op de Energie[^\n]*?\)\s*(\d+,\s*\d+)/)??0};
 if(k.type==='dynamisch')delete k.energie;
 const nieuw=onder(regels.pos,'Energieprijs');if(nieuw!=null){if(k.type!=='dynamisch')k.energie=nieuw;k.vast=onder(regels.pos,'Vaste vergoeding');}
 const net={};let vorige='',db=null,tr=null;
 for(const [ri,r] of regels.entries()){const nm=r.match(/^Fluvius\s*\(\s*([A-Za-z]+(?:\s*-\s*[A-Za-z]*)?)/);const g=x=>x&&G.find(z=>z.startsWith(x.replace(/\s/g,'')));const nv=!nm&&!vorige&&(regels[ri+1]||'').match(/^Fluvius\s*\(\s*([A-Za-z]+(?:\s*-\s*[A-Za-z]*)?)\)?\s*$/);const naam=g(nm?nm[1]:vorige||(nv?nv[1]:''));
  if(naam){if(soort==='gas'){const m=r.match(/(\d+,\d\d)\s*(\d+,\d\d)\s*(\d+,\d\d)\s*(\d+,\d\d)\s*(\d,\d{3,4})\s*(\d+,\d\d)\s*$/);if(m){net[naam]=[1,2,3,4].map(i=>n(m[i]));tr=n(m[5]);db=n(m[6]);}}
   else{const a=r.match(/\d+,\d\d/g)||[];if(a.length>=8){db=n(a[0]);net[naam]=[n(a[1]),n(a[2])];}}}
  vorige=nm?nm[1]:'';}
 if(/teruglevering/i.test(kop)){const dn=/dynamisch/i.test(kop),F=dyn(t+'\n'+kolommen(regels.pos));return {soort:'teruglevering',type:dn?'dynamisch':'variabel',datum,naam:lev+'teruglevering'+(dn?' dynamisch':'')+(dm?', '+dm[1].toLowerCase()+' '+dm[2]:''),teruglevering:onder(regels.pos,'Terugleververgoeding')??onder(regels.pos,'Terugleveringsvergoeding'),...(dn?{fi:F.fi??null,ti:F.ti??null}:{})};}
 if(k.type==='variabel'&&!/variabel/.test(k.naam))k.naam=k.naam.replace(/^(Energie\.be )?(gas|elektriciteit)/,'$1$2 variabel');
 k.databeheer=db;k.net=JSON.stringify(net);
 if(soort==='gas'){k.transport=tr;k.accijns=v(/Bijzondere accijns[^\n]*kleiner[^\n]*?kWh\s*(\d+,\s*\d+)/);}
 else{k.accijns=v(/Bijzondere accijns[^\n]*?\)\**\s*(\d+,\s*\d+)/);k.teruglevering=v(/Zonnestroom\s*\n?\s*(-?\d+,\d+)/);k.gsc=v(/GSC\s*\n?\s*(\d+,\d+)/);k.wkk=v(/WKK\s*\n\s*(\d+,\d+)/);if(nieuw!=null){k.gsc=onder(regels.pos,'GSC');k.wkk=onder(regels.pos,'WKK');}}
 return k;
}
window.pdfTekst=pdfTekst;window.leesKaart=leesKaart;
