// Zelfstandig energiedashboard. Alle gegevens blijven in de browser.
const STROOM=dash.colors[0],GAS=dash.colors[1]||dash.colors[0],ZON=dash.colors[2]||dash.colors[0];
const nl=(v,d=0)=>Number(v).toLocaleString('nl-BE',{minimumFractionDigits:d,maximumFractionDigits:d});
const eur=v=>'€ '+nl(v);
const alle=(q,f)=>document.querySelectorAll(q).forEach(f);


const REEKS=['meter','meter_nieuw','beurs','beurs_nieuw','weer','weer_nieuw'];
const model=(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw)=>meter.length||meter_nieuw.length?MODEL.lees(MODEL.samen(meter,meter_nieuw),MODEL.samen(beurs,beurs_nieuw),MODEL.samen(weer,weer_nieuw)):null;
const reeks=(id,title,description,f)=>dash.calc(id,{inputs:REEKS,title,description,fn:(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw)=>{const s=model(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw);return s?f(s):[];}});
reeks('jaren','Verbruik per jaar','De laatste drie jaren tot de laatste volledige dag; de opsplitsing van gas is geschat uit het zomerverbruik',s=>MODEL.jaren(s));
reeks('maanden','Verbruik per maand','Maandtotalen en hoogste kwartier uit de Fluvius-meterdata',s=>MODEL.maanden(s));
reeks('uurprofiel','Uurprofiel winter en zomer','Gemiddeld vermogen per uur van de dag',s=>MODEL.uren(s));
reeks('warmtevraag','Warmtevraag per dag','Uit het gasverbruik bij 90% ketelrendement, van koudste naar zachtste dag',s=>MODEL.warmte(s));
reeks('scenarios','Simulatie per optie','Batterij, airco, warmtepomp en verschuiven, per kwartier gesimuleerd (model.js)',s=>MODEL.scenarios(s));
reeks('weercorrectie','Gas gecorrigeerd voor het weer','Verwarming herrekend naar een normaal jaar van 2.187 graaddagen (Synergrid, 1996-2025); temperatuur van KMI Ukkel',s=>MODEL.weer(s,2187));
reeks('piekuren','Kwartieren boven 2,5 kW','Per weekdag en uur, laatste drie jaar',s=>MODEL.piekuren(s));
reeks('zonuren','Kans op zonneoverschot','Aandeel dagen met minstens 0,5 kWh injectie in dat uur',s=>MODEL.zonuren(s));
reeks('verschuif','Verschoven verbruik per maand','Verplaatst van 17-22 uur naar 11-15 uur',s=>MODEL.schuif(s,Number(dash.params().schuif||1)));
reeks('spot','Verbruik tegen beursprijs','Gewogen beursprijs van afname en injectie per jaar, met en zonder batterij',s=>MODEL.spot(s));
dash.calc('stand',{inputs:REEKS,title:'Stand van de gegevens',description:'Laatste volledige dag per bron',fn:(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw)=>{const s=model(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw);if(!s)return [];const t=MODEL.status(s);
 const laatste=(rs,k)=>{const r=rs[rs.length-1];if(!r)return '';const v=String(r[k]).split(',');let i=v.length-1;while(i>0&&v[i]==='')i--;const nd=new Date(Date.UTC(+r.maand.slice(0,4),+r.maand.slice(5,7),0)).getUTCDate();return r.maand+'-'+String(Math.floor(i/(v.length/nd))+1).padStart(2,'0');};
 return [{elektriciteit:t.elektriciteit,gas:t.gas,beurs:laatste(MODEL.samen(beurs,beurs_nieuw),'p'),weer:laatste(MODEL.samen(weer,weer_nieuw),'t')}];}});
dash.calc('weerverschil',{inputs:['weercorrectie'],title:'Verschil per graaddag',description:'Laatste jaar tegenover het jaar ervoor',fn:(weercorrectie)=>{const a=weercorrectie.find(r=>r.jaar===3),b=weercorrectie.find(r=>r.jaar===2);return a&&b&&a.per_graaddag&&b.per_graaddag?[{procent:Math.round((a.per_graaddag/b.per_graaddag-1)*1000)/10}]:[];}});
dash.calc('kaarten',{inputs:['tariefkaarten','eigen','markt','instellingen'],title:'Alle tarieffiches',description:'Jullie eigen fiches en de recentste tarieven van Energie.be',fn:(tariefkaarten,eigen,markt,instellingen)=>{const k=instellingen.find(r=>r.id==='aanbieders'),mag=(l,v)=>!k||!k[l]||String(k[l]).split(',').includes(v),nieuwst={};
 markt.forEach(m=>{if(m.leverancier!=='energiebe'||!mag('types',m.type)||eigen.some(e=>e.soort===m.soort&&(e.type||'vast')===m.type&&String(e.datum)>=String(m.datum)))return;const s=[m.leverancier,m.type,m.soort].join();if(!nieuwst[s]||String(m.datum)>String(nieuwst[s].datum))nieuwst[s]=m;});
 return [...eigen.filter(e=>e.soort!=='teruglevering'),...tariefkaarten,...Object.values(nieuwst)].sort((a,b)=>String(a.soort).localeCompare(String(b.soort))||String(b.datum).localeCompare(String(a.datum)));}});
dash.calc('prijs',{inputs:['kaarten','tariefkaarten','instellingen'],title:'Gebruikte prijzen',description:'Prijzen per fiche in cent per kWh en euro per jaar, voor het gekozen netgebied en de gekozen heffingen, inclusief btw',fn:(kaarten,tariefkaarten,instellingen)=>{
 const p=dash.params(),vastgezet=instellingen.find(r=>r.id==='contract')||{},geb=p.net||'Imewo',hef=p.hef||'2027',x=v=>Number(v)||0;
 const net=k=>{let n={};try{n=typeof k.net==='string'?JSON.parse(k.net):k.net||{};}catch(e){}return n[geb];};
 // Accijnzen in euro per MWh zonder btw; 0,106 maakt er cent per kWh inclusief 6% btw van
 const h={'2027':{e:39.20*0.106,g:11.39*0.106},'2029':{e:(34.20-22.90)*0.106,g:(13.60+4.70)*0.106+1.294}}[hef];
 const eigen=s=>tariefkaarten.find(c=>c.soort===s);
 return kaarten.map(k=>{
  const gas=k.soort==='gas',keus=gas?p.gask||vastgezet.gask:p.elk||vastgezet.elk,bestaat=kaarten.some(c=>c.id===keus&&c.soort===k.soort);
  const gekozen=bestaat?k.id===keus:(eigen(k.soort)||{}).id===k.id;
  const basis=tariefkaarten.find(b=>b.soort===k.soort),nieuwst=kaarten.filter(c=>c.soort===k.soort&&net(c)).sort((a,b)=>String(b.datum).localeCompare(String(a.datum)))[0]||basis,n=net(nieuwst);
  const heffing=h?(gas?h.g:h.e):x(k.accijns)+x(k.bijdrage);
  const r={id:k.id,fiche:k.naam,soort:k.soort,type:k.type||'vast',gekozen,energieprijs:x(k.energie),vast:x(k.vast)+x(nieuwst.databeheer==null?basis.databeheer:nieuwst.databeheer)};
  if(gas){const b=x(k.energie)+(k.transport==null?x(basis.transport):x(k.transport))+heffing;return {...r,klein:b+n[0],klein_vast:n[1],middel:b+n[2],middel_vast:n[3]};}
  if(k.type==='dynamisch')return {...r,dynamisch:true,index:k.index==='uur'?60:15,basis:x(k.gsc)+x(k.wkk)+heffing+n[1],fa:x(k.fa)*1.06/10,ta:x(k.ta)*1.06,fi:x(k.fi)/10,ti:x(k.ti),capaciteit:n[0]};
  return {...r,afname:x(k.energie)+x(k.gsc)+x(k.wkk)+heffing+n[1],injectie:x(k.teruglevering),capaciteit:n[0]};
 });
}});
// Prijs in c€/kWh voor afname en injectie; g bevat de gewogen beursprijs in euro per MWh, m schaalt de beurs
const tarief=(E,g,m=1)=>E.dynamisch?{a:E.fa*g['af'+E.index]*m+E.ta+E.basis,i:E.fi*g['inj'+E.index]*m+E.ti}:{a:E.afname,i:E.injectie};
const elekkost=(E,r,m)=>{const t=tarief(E,r,m);return r.afname*t.a/100-r.injectie*t.i/100+r.piek*E.capaciteit;};
const gaskost=(G,v)=>v<5?0:(v<=5000?v*G.klein/100+G.klein_vast:v*G.middel/100+G.middel_vast)+G.vast;
dash.calc('fichekost',{inputs:['prijs','jaren','spot'],title:'Jaarkost per fiche',description:'Verbruik van het laatste jaar aan elke fiche, inclusief vaste kosten; dynamisch aan de echte beursprijzen',fn:(prijs,jaren,spot)=>{
 const j=jaren.find(r=>r.jaar===3),s=spot.find(r=>r.jaar===3&&r.geval==='nu');if(!j||!s)return [];
 return prijs.map(k=>{const gas=k.soort==='gas',kost=gas?gaskost(k,j.gas):elekkost(k,s)+k.vast;
  const energieprijs=k.dynamisch?Math.round((k.fa*s['af'+k.index]+k.ta)*100)/100:k.energieprijs;
  return {id:k.id,fiche:k.fiche,soort:(gas?'gas, ':'stroom, ')+k.type,gas,gekozen:k.gekozen,energieprijs,jaarkost:Math.round(kost)};}).sort((a,b)=>a.gas-b.gas||a.jaarkost-b.jaarkost);
}});
dash.calc('dynamiek',{inputs:['prijs','spot'],title:'Vast tegenover dynamisch',description:'Jaarkost elektriciteit per contract, inclusief netkosten, heffingen en vaste vergoeding',fn:(prijs,spot)=>{
 const g=(c,j)=>spot.find(r=>r.geval===c&&r.jaar===j),nu=g('nu',3),oud=g('nu',2),bat=g('bat5',3);if(!nu)return [];
 return prijs.filter(k=>k.soort!=='gas').map(k=>{const f=(r,m)=>r&&(!k.dynamisch||r.dekking>.95)?Math.round(elekkost(k,r,m)+k.vast):null;return {contract:k.fiche,gekozen:k.gekozen,laatste:f(nu),vorige:f(oud),duur:f(nu,nu.beurs?nu.niveau/nu.beurs:1),batterij:f(bat)};}).sort((a,b)=>a.laatste-b.laatste);
}});
dash.calc('beursniveau',{inputs:['spot'],title:'Niveau van de beursprijs',description:'Gemiddelde day-aheadprijs in euro per MWh',fn:(spot)=>{const r=spot.find(x=>x.geval==='nu'&&x.jaar===3);return r?[{jaar:Math.round(r.beurs),nu:Math.round(r.niveau)}]:[];}});
dash.calc('kost',{inputs:['fichekost'],title:'Jaarkost met het gekozen tarief',description:'Som van de gekozen fiche voor elektriciteit en die voor gas',fn:(fichekost)=>{
 const e=fichekost.find(k=>k.gekozen&&!k.gas),g=fichekost.find(k=>k.gekozen&&k.gas);
 return e&&g?[{post:'Elektriciteit',totaal:e.jaarkost},{post:'Gas',totaal:g.jaarkost},{post:'Totaal',totaal:e.jaarkost+g.jaarkost}]:[];
}});
dash.calc('opties',{inputs:['scenarios','prijs','jaren'],title:'Besparing per optie',description:'Jaarlijkse besparing tegenover vandaag, gemiddeld over drie jaar, bij de gekozen tarieven en instellingen',fn:(scenarios,prijs,jaren)=>{
 const p=dash.params(),E=prijs.find(k=>k.gekozen&&k.soort==='elektriciteit'),G=prijs.find(k=>k.gekozen&&k.soort==='gas');
 if(!E||!G||!jaren.length||!scenarios.length)return [];
 const gasNu=jaren.reduce((s,r)=>s+Number(r.gas),0)/jaren.length;
 const elek=r=>elekkost(E,r),gas=v=>gaskost(G,v);
 const nu=scenarios.find(r=>r.id==='nu'),cat=p.cat||'12',deel={'12':.2,'3':.35,'4':.5}[cat];
 const premie=(prijs,b)=>Math.min(b[cat],prijs/1.06*deel);
 const ketel=p.ketel==='ja'?3600:0,sa=Number(p.scop||4),sw=Number(p.scopwp||3);
 const wp=12000-premie(12000,{'12':1500,'3':4500,'4':6000})-ketel,hy=8750-premie(8750,{'12':800,'3':3000,'4':4000});
 return [['sluip','40 W minder sluipverbruik',0,0],['bat2.5','Stekkerbatterij 2,5 kWh',1000,0],['bat5','Vaste batterij 5 kWh',4200,0],['bat10','Vaste batterij 10 kWh',6700,0],['wp','Warmtepomp zonder gas',wp,sw],['hybride','Hybride warmtepomp',hy,sw],['wpbat5','Warmtepomp + batterij 5 kWh',wp+4200,sw],['airco30','Airco 30%',2400,sa],['airco50','Airco 50%',3500,sa],['airco70','Airco 70%',5000,sa],['airco50bat5','Airco 50% + batterij 5 kWh',7700,sa]].map(([id,optie,inv,sc])=>{
  const r=scenarios.find(x=>x.id===id&&Number(x.scop)===sc);
  const besparing=Math.round(elek(nu)+gas(gasNu)-elek(r)-gas(gasNu-r.gas)),investering=Math.round(inv);
  return {optie,besparing,investering,terugverdientijd:investering>0?(besparing>0?Math.round(investering/besparing):null):0,afname:Math.round(r.afname),piek:Math.round(r.piek*100)/100};
 });
}});

dash.calc('offertekost',{inputs:['offertes',...REEKS,'scenarios','prijs','jaren'],title:'Offertes doorgerekend',description:'Besparing met het gekozen tarief en terugverdientijd met de prijs uit de offerte',fn:(offertes,meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw,scenarios,prijs,jaren)=>{
 const s=offertes.length?model(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw):null,E=prijs.find(k=>k.gekozen&&k.soort==='elektriciteit'),G=prijs.find(k=>k.gekozen&&k.soort==='gas'),nu=scenarios.find(r=>r.id==='nu');if(!s||!E||!G||!nu)return [];
 const gasNu=jaren.reduce((t,r)=>t+Number(r.gas),0)/jaren.length,N={batterij:'Vaste batterij',stekker:'Stekkerbatterij',warmtepomp:'Warmtepomp zonder gas',hybride:'Hybride warmtepomp',airco:'Airco',andere:'Iets anders'};
 return offertes.map(o=>{const r=MODEL.offerte(s,{...o,soort:o.soort==='stekker'?'batterij':o.soort,stekker:o.soort==='stekker'});
  const besparing=Math.round(o.soort==='andere'?Number(o.eigen)||0:r?elekkost(E,nu)+gaskost(G,gasNu)-elekkost(E,r)-gaskost(G,gasNu-r.gas):0),netto=Math.round(Number(o.prijs)-(Number(o.premie)||0));
  const detail=o.capaciteit?String(o.capaciteit).replace('.',',')+' kWh':o.scop?'SCOP '+String(o.scop).replace('.',','):'';
  return {id:o.id,naam:o.naam,soort:N[o.soort]+(detail?', '+detail:''),netto,besparing,terugverdientijd:besparing>0?Math.round(netto/besparing*10)/10:null};});
}});
dash.calc('piekmoment',{inputs:[...REEKS,'prijs'],title:'Hoogste kwartier per maand',description:'Tijdstip, duur en meerkost boven het minimum van 2,5 kW, laatste twaalf maanden',fn:(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw,prijs)=>{const s=model(meter,meter_nieuw,beurs,beurs_nieuw,weer,weer_nieuw),E=prijs.find(k=>k.gekozen&&k.soort==='elektriciteit');return s&&E?MODEL.piekmoment(s).map(r=>({...r,meerkost:Math.round(Math.max(0,r.piek-2.5)*E.capaciteit/12*100)/100})).reverse():[];}});
dash.calc('pieksom',{inputs:['piekmoment'],title:'Meerkost van de pieken',description:'Som over twaalf maanden',fn:(piekmoment)=>piekmoment.length?[{meerkost:Math.round(piekmoment.reduce((t,r)=>t+r.meerkost,0))}]:[]});
dash.calc('schuifwinst',{inputs:['scenarios','prijs','verschuif'],title:'Winst van verschuiven',description:'Besparing per jaar met het gekozen tarief en aandeel eigen zonnestroom',fn:(scenarios,prijs,verschuif)=>{const E=prijs.find(k=>k.gekozen&&k.soort==='elektriciteit'),nu=scenarios.find(r=>r.id==='nu'),r=scenarios.find(x=>x.id==='schuif'+(dash.params().schuif||'1'));if(!E||!nu||!r)return [];const v=verschuif.reduce((t,x)=>t+x.verschoven,0),z=verschuif.reduce((t,x)=>t+x.uit_zon,0);return [{besparing:Math.round(elekkost(E,nu)-elekkost(E,r)),zon:v?Math.round(z/v*100):0}];}});
dash.calc('uitblinkers',{inputs:['opties'],title:'Beste opties',description:'Kortste terugverdientijd en grootste besparing, zonder de gratis optie sluipverbruik',fn:(opties)=>{
 const o=opties.filter(r=>r.investering>0&&r.terugverdientijd);if(!o.length)return [];
 const s=o.reduce((a,b)=>b.investering/b.besparing<a.investering/a.besparing?b:a),m=o.reduce((a,b)=>b.besparing>a.besparing?b:a);
 return [{snelst:s.optie,snelst_jaar:s.terugverdientijd,meest:m.optie,meest_eur:m.besparing}];
}});
dash.calc('verschil',{inputs:['jaren'],title:'Verandering tegenover het jaar ervoor',description:'Procentueel verschil tussen het laatste en het voorlaatste jaar',fn:(jaren)=>{
 const a=jaren.find(r=>Number(r.jaar)===3),b=jaren.find(r=>Number(r.jaar)===2);
 const f=k=>Math.round((a[k]/b[k]-1)*1000)/10;
 return a&&b?[{afname:f('afname'),injectie:f('injectie'),gas:f('gas')}]:[];
}});

const zet=(naam,id,kies)=>dash.draw(naam,el=>{const g=dash.data(id);const v=g.status==='ok'&&g.data&&g.data.length?kies(g.data):null;el.textContent=v==null?'—':v;});
[['k-tot','Totaal'],['k-el','Elektriciteit'],['k-gas','Gas']].forEach(([n,p])=>zet(n,'kost',d=>eur(d.find(r=>r.post===p).totaal)));
['snelst','meest'].forEach(k=>zet('u-'+k,'uitblinkers',d=>d[0][k]));
['snelst_jaar','meest_eur'].forEach(k=>zet('u-'+k,'uitblinkers',d=>nl(d[0][k])));
['afname','injectie','gas','basis_w'].forEach(k=>zet('v-'+k,'jaren',d=>nl(d.find(r=>Number(r.jaar)===3)[k])));
['afname','injectie','gas'].forEach(k=>zet('d-'+k,'verschil',d=>(d[0][k]>0?'+':'')+nl(d[0][k],1)+'%'));
const datum=v=>v?new Date(v+'T00:00:00Z').toLocaleDateString('nl-BE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'—';
['van','tot'].forEach(k=>zet('j-'+k,'jaren',d=>datum(d.find(r=>r.jaar===3)[k])));
[['elek','elektriciteit'],['gas','gas'],['beurs','beurs'],['weer','weer']].forEach(([n,k])=>zet('g-'+n,'stand',d=>datum(d[0][k])));
zet('w-verschil','weerverschil',d=>nl(Math.abs(d[0].procent),1)+'% '+(d[0].procent<0?'minder':'meer'));
zet('p-som','pieksom',d=>nl(d[0].meerkost));zet('s-euro','schuifwinst',d=>nl(d[0].besparing));zet('s-zon','schuifwinst',d=>nl(d[0].zon));
zet('b-jaar','beursniveau',d=>nl(d[0].jaar));zet('b-nu','beursniveau',d=>nl(d[0].nu));
zet('koudst','warmtevraag',d=>nl(d[0].kw,1));
dash.draw('split',el=>{const g=dash.data('kost');el.replaceChildren();if(g.status!=='ok'||!g.data||!g.data.length)return;const w=document.createElement('div');g.data.slice(0,2).forEach((r,i)=>{const s=document.createElement('span');s.style.flex=String(Math.max(1,r.totaal));s.style.background=i?GAS:STROOM;w.append(s);});el.append(w);});
alle('[data-kleur]',e=>{e.style.background={stroom:STROOM,gas:GAS,zon:ZON}[e.dataset.kleur];});
alle('input[data-param]',i=>i.addEventListener('change',()=>dash.setParams({[i.dataset.param]:i.value})));
dash.draw('f-net',sel=>{const g=dash.data('nettarieven');sel.replaceChildren(...(g.status==='ok'?g.data:[]).map(r=>new Option(r.netbeheerder)));sel.value=dash.params().net||'Imewo';sel.onchange=()=>dash.setParams({net:sel.value});});
[['elk','elektriciteit'],['gask','gas']].forEach(([p,soort])=>dash.draw('kies-'+p,sel=>{const g=dash.data('prijs'),d=(g.status==='ok'&&g.data||[]).filter(k=>k.soort===soort);sel.replaceChildren(...d.map(k=>new Option(kort(k.fiche),k.id)));const c=d.find(k=>k.gekozen);if(c)sel.value=c.id;sel.onchange=async()=>{const w=sel.value;dash.setParams({[p]:w});try{const db=OPSLAG,o=dash.data('instellingen'),r=o.status==='ok'&&o.data.find(x=>x.id==='contract')||{};await db.doc('data/huis/instellingen/contract').set({elk:r.elk||'',gask:r.gask||'',[p]:w});}catch(e){}};}));

const labels=tb=>{const T=tb.closest('table'),H=T?[...T.querySelectorAll('thead th')].map(t=>t.textContent):[];tb.querySelectorAll('tr').forEach(tr=>[...tr.children].forEach((td,i)=>{td.dataset.label=i?H[i]||'':'';if(i&&!H[i]&&!td.textContent&&!td.children.length)td.classList.add('niets');const h=T&&T.tHead.rows[0].cells[i];if(h&&h.dataset.kern!=null){td.classList.add('kern');td.dataset.voor=h.dataset.kern;td.dataset.na=h.dataset.na||'';}}));if(T&&T.matches('.klap'))klap(tb);};
// Op een smartphone toont elke rij alleen naam en kerncijfer; een tik toont de rest
const openrij=new Set(),smal=matchMedia('(max-width:700px)');
const klap=tb=>[...tb.rows].forEach(tr=>{const k=tb.dataset.draw+'|'+tr.dataset.key,c=tr.cells[0];const zet=()=>{const o=openrij.has(k);tr.classList.toggle('open',o);if(smal.matches){c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-expanded',String(o));}else{c.removeAttribute('tabindex');c.removeAttribute('role');c.removeAttribute('aria-expanded');}};
 const wissel=()=>{if(!smal.matches)return;openrij.has(k)?openrij.delete(k):openrij.add(k);zet();};tr.onclick=e=>{if(!e.target.closest('input,button,select,a')&&(!tr.classList.contains('open')||e.target.closest('td')===c||e.target.closest('.kern')))wissel();};c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();wissel();}};zet();});
const tabel=(naam,id,sleutel,cols,na)=>dash.draw(naam,tb=>{const g=dash.data(id),d=g.status==='ok'&&g.data||[];tb.replaceChildren(...d.map(r=>{const tr=document.createElement('tr');tr.dataset.key=r[sleutel];cols.forEach(([c,f])=>{const td=document.createElement('td');td.textContent=f(r[c]);if(na)na(td,c,r,d);tr.append(td);});if(r.gekozen)tr.className='gekozen';return tr;}));labels(tb);});
const s=v=>v,kort=v=>{const t=String(v).replace(/^Energie\.be /,'');return t.charAt(0).toUpperCase()+t.slice(1);};
const pil=(td,k)=>{const e=document.createElement('span');e.className='en-pil p-'+k;e.textContent=td.textContent;td.replaceChildren(e);};
const tvt=(td,v)=>pil(td,v==null||v>15?'slecht':v>10?'matig':'goed');
tabel('opties','opties','optie',[['optie',s],['besparing',v=>nl(v)],['investering',v=>nl(v)],['terugverdientijd',v=>v==null?'nooit':v===0?'meteen':nl(v)+' jaar'],['afname',v=>nl(v)],['piek',v=>nl(v,2)]],(td,c,r,d)=>{if(c==='terugverdientijd')tvt(td,r[c]);if(c==='besparing'){const m=Math.max(...d.map(x=>x.besparing),1),b=Math.max(0,r.besparing)/m*100;td.style.background='linear-gradient(to left,color-mix(in srgb,'+STROOM+' 24%,transparent) '+b+'%,transparent '+b+'%) no-repeat center/100% 60%';}});
tabel('jaren','jaren','periode',[['periode',s],['afname',v=>nl(v)],['injectie',v=>nl(v)],['gas',v=>nl(v)],['verwarming',v=>nl(v)],['warm_water',v=>nl(v)],['piek',v=>nl(v,2)]]);
const leeg=(v,d=0)=>v==null?'—':nl(v,d);
tabel('weer','weercorrectie','periode',[['periode',s],['graaddagen',v=>leeg(v)],['gas',v=>nl(v)],['gecorrigeerd',v=>leeg(v)],['per_graaddag',v=>leeg(v,2)]]);
tabel('dynamiek','dynamiek','contract',[['contract',kort],['laatste',v=>leeg(v)],['vorige',v=>leeg(v)],['duur',v=>leeg(v)],['batterij',v=>leeg(v)]],(td,c,r)=>{if(c==='contract'&&r.gekozen)td.style.fontWeight='700';});
const wisknop=(pad,mis)=>{const b=document.createElement('button');b.type='button';b.className='en-btn';b.textContent='Verwijder';let zeker=false;b.onclick=async()=>{if(!zeker){zeker=true;b.textContent='Zeker?';return;}try{const db=OPSLAG;await db.doc(pad).delete();}catch(e){mis();}};return b;};
const ofmeld=n=>alle('[data-ofmeld]',e=>{e.hidden=e.dataset.ofmeld!==n;});
tabel('offertes','offertekost','id',[['naam',s],['soort',s],['netto',v=>nl(v)],['besparing',v=>nl(v)],['terugverdientijd',v=>v==null?'nooit':nl(v,1)+' jaar'],['id',()=>'']],(td,c,r)=>{if(c==='terugverdientijd')tvt(td,r[c]);if(c==='id')td.append(wisknop('data/huis/offertes/'+r.id,()=>ofmeld('fout')));});
dash.onData(()=>{const g=dash.data('offertes');alle('[data-geen-offertes]',p=>{p.hidden=g.status!=='ok'||g.data.length>0;});});
dash.draw('pieken',tb=>{if(tb.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;const g=dash.data('piekmoment'),nt=dash.data('pieknotities'),N=Object.fromEntries((nt.status==='ok'?nt.data:[]).map(r=>[r.id,r.tekst]));
 tb.replaceChildren(...(g.status==='ok'&&g.data||[]).map(r=>{const tr=document.createElement('tr');tr.dataset.key=r.moment;[r.moment,nl(r.piek,2),nl(r.duur),nl(r.meerkost,2),r.patroon].forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i===4)td.className='links';tr.append(td);});
  const td=document.createElement('td'),inp=document.createElement('input');inp.className='en-noot';inp.maxLength=80;inp.placeholder='Wat stond aan?';inp.setAttribute('aria-label','Notitie bij '+r.moment);inp.value=N[r.id]||'';inp.onchange=async()=>{let ok=true;try{const db=OPSLAG;await db.doc('data/huis/pieken/'+r.id).set({tekst:inp.value.trim()});}catch(e){ok=false;}alle('[data-nootfout]',e=>{e.hidden=ok;});};td.append(inp);tr.append(td);return tr;}));labels(tb);});
const PAD='data/huis/tarieven';
const meld=n=>alle('[data-melding]',e=>{e.hidden=e.dataset.melding!==n;});
tabel('fiches','fichekost','fiche',[['fiche',kort],['soort',s],['energieprijs',v=>nl(v,2)],['jaarkost',v=>nl(v)],['id',()=>'']],(td,c,r)=>{
 if(c==='soort')pil(td,r.gas?'gas':'stroom');
 if(c!=='id')return;
 if(r.gekozen){td.textContent='in gebruik';pil(td,'goed');}
 if(!/^(basis|markt)-/.test(r.id)){td.append(wisknop(PAD+'/'+r.id,()=>meld('wisfout')));}
});

// Gevolgde aanbieders
const keuze=()=>{const g=dash.data('instellingen');return g.status==='ok'?g.data.find(r=>r.id==='aanbieders'):null;};
dash.onData(()=>{const k=keuze();if(k)alle('[data-aanbod]',i=>{i.checked=String(k[i.dataset.aanbod]).split(',').includes(i.value);});});
alle('[data-aanbod]',i=>i.addEventListener('change',async()=>{const r={types:[]};alle('[data-aanbod]',x=>{if(x.checked&&!r[x.dataset.aanbod].includes(x.value))r[x.dataset.aanbod].push(x.value);});let ok=true;try{const db=OPSLAG;await db.doc('data/huis/instellingen/aanbieders').set({types:r.types.join(',')||'geen'});}catch(e){ok=false;}alle('[data-aanbodfout]',e=>{e.hidden=ok;});}));
dash.draw('formules',el=>{const g=dash.data('kaarten'),t=v=>(v<0?' − ':' + ')+nl(Math.abs(v),2),d=(g.status==='ok'&&g.data||[]).filter(k=>k.type==='dynamisch');el.textContent=d.length?d.map(k=>k.naam+': '+nl(k.fa,3)+' × beurs'+t(Number(k.ta))).join('; ')+'.':'geen dynamische fiche gekozen.';});

// Op een smartphone starten de instellingen dichtgeklapt
if(matchMedia('(max-width:700px)').matches)alle('[data-smaldicht]',d=>{d.open=false;});
// Tabbladen
const toon=(id,link)=>{if(!['advies','verbruik','slim','tarieven','gegevens'].includes(id))return;alle('.en-tab',t=>{t.hidden=t.id!==id;});alle('[data-tab]',b=>b.setAttribute('aria-selected',String(b.dataset.tab===id)));if(link){dash.setLink(id);alle('[data-tab="'+id+'"]',b=>b.scrollIntoView({block:'nearest',inline:'center'}));}};
alle('[data-tab]',b=>b.addEventListener('click',()=>{toon(b.dataset.tab,true);if(smal.matches)scrollTo(0,0);}));
toon(location.hash.slice(1),false);
let open='verbruik';
window.addEventListener('beforeprint',()=>alle('.en-tab',t=>{if(!t.hidden)open=t.id;t.hidden=false;}));
window.addEventListener('afterprint',()=>toon(open,false));

// Fiche opladen
let gelezen=null;
const getal=v=>{const t=String(v).trim().replace(/\s/g,'').replace(',','.');return t===''?null:Number(t);};
const NETE=['capaciteit','netafname'],NETG=['kv','kf','mv','mf'];
const velden=f=>{const so=f.elements.soort.value;f.querySelectorAll('[data-soort]').forEach(l=>{l.hidden=!l.dataset.soort.split(' ').includes(so);});};
const vul=(f,k)=>{gelezen=k;f.reset();if(k){const n=JSON.parse(k.net||'{}')[dash.params().net||'Imewo']||[];const w={...k};(k.soort==='gas'?NETG:NETE).forEach((x,i)=>{w[x]=n[i];});
 [...f.elements].forEach(e=>{if(e.name==='soort')e.checked=e.value===(k.type==='dynamisch'?'dynamisch':k.soort);else if(e.name&&w[e.name]!=null)e.value=typeof w[e.name]==='number'?String(w[e.name]).replace('.',','):w[e.name];});}velden(f);f.hidden=false;};
let wachtrij=[],ficheregels=[];
dash.draw('fichestatus',el=>{el.replaceChildren(...ficheregels.map(([k,t])=>{const p=document.createElement('p');p.textContent=t;if(k)p.className='en-'+k;return p;}));
 const g=dash.data('eigen'),d=g.status==='ok'?g.data.filter(r=>r.soort==='teruglevering'):[];d.sort((a,b)=>String(b.datum).localeCompare(String(a.datum))).forEach(r=>{const p=document.createElement('div');p.className='en-rij';p.style.margin='8px 0';const s=document.createElement('span');s.textContent=r.naam+': '+(r.type==='dynamisch'?nl(r.fi,2)+' × beurs '+(r.ti<0?'− ':'+ ')+nl(Math.abs(r.ti),2):nl(r.teruglevering,2)+' c€/kWh');p.append(s,wisknop(PAD+'/'+r.id,()=>meld('wisfout')));el.append(p);});});
const fichezeg=(k,t)=>{ficheregels.push([k,t]);dash.draw('fichestatus');};
// Teruglevering van dezelfde maand: eerst een net gelezen of bewaarde fiche, dan de klaargezette tarieven
let terugnieuw=[];
const metterug=k=>{if(!k||k.soort!=='elektriciteit')return k;const dn=k.type==='dynamisch',rows=n=>{const g=dash.data(n);return g.status==='ok'?g.data:[];};
 const r=[...terugnieuw,...rows('eigen').filter(x=>x.soort==='teruglevering')].find(x=>x.datum===k.datum&&(x.type==='dynamisch')===dn)||rows('markt').find(x=>x.soort==='elektriciteit'&&x.datum===k.datum&&(x.type==='dynamisch')===dn);
 if(!r)return k;if(dn)return {...k,fi:k.fi??r.fi,ti:k.ti??r.ti};return {...k,teruglevering:k.teruglevering??r.teruglevering};};
const volgende=()=>{const k=wachtrij.shift();if(k===undefined)return false;const m=metterug(k);alle('[data-fiche]',f=>vul(f,m));
 const nodig=[...(m.type==='dynamisch'?[m.fa,m.ta,m.fi,m.ti]:[m.energie]),m.vast,m.accijns,m.datum||null,m.databeheer,...(m.soort==='gas'?[m.transport]:[m.type==='dynamisch'?0:m.teruglevering,m.gsc,m.wkk])],mist=nodig.filter(v=>v==null).length;
 meld(!mist?'gelezen':mist===1&&m.soort==='elektriciteit'&&m.type!=='dynamisch'&&m.teruglevering==null?'terug':'deels');if(wachtrij.length)fichezeg('','Hierna volgen nog '+wachtrij.length+' fiches.');return true;};
alle('[data-pdf]',inp=>inp.addEventListener('change',async()=>{const files=[...inp.files];if(!files.length)return;meld('bezig');ficheregels=[];wachtrij=[];terugnieuw=[];alle('[data-fiche]',f=>{f.hidden=true;});dash.draw('fichestatus');let slecht=0;
 for(const file of files){let k=null;try{const regels=await window.pdfTekst(await file.arrayBuffer());if(regels.join('').length>200)k=window.leesKaart(regels);}catch(e){k=null;}
  if(!k){slecht++;fichezeg('fout',file.name+' kon niet gelezen worden.');continue;}
  if(k.soort!=='teruglevering'){wachtrij.push(k);continue;}
  if(!k.datum||(k.type==='dynamisch'?k.fi==null||k.ti==null:k.teruglevering==null)){fichezeg('fout',k.naam+': de vergoeding werd niet gevonden.');continue;}
  terugnieuw.push(k);const g=dash.data('eigen'),oud=g.status==='ok'&&g.data.find(r=>r.soort==='teruglevering'&&r.datum===k.datum&&r.type===k.type);
  try{const db=OPSLAG;if(oud)await db.doc(PAD+'/'+oud.id).set(k);else await db.collection(PAD).add(k);fichezeg('ok',k.naam+' gelezen en bewaard.');}catch(e){fichezeg('fout',k.naam+': bewaren is niet gelukt.');}}
 inp.value='';if(!volgende()){meld(slecht===files.length&&files.length===1?'onleesbaar':'');if(slecht===files.length&&files.length===1)alle('[data-fiche]',f=>vul(f,null));}
}));
alle('[data-manueel]',b=>b.addEventListener('click',()=>{meld('');alle('[data-fiche]',f=>vul(f,null));}));
alle('[data-annuleer]',b=>b.addEventListener('click',()=>{meld('');alle('[data-fiche]',f=>{f.hidden=true;});ficheregels=ficheregels.filter(r=>r[0]);volgende();}));
alle('[data-fiche]',f=>{
 f.querySelectorAll('[name=soort]').forEach(r=>r.addEventListener('change',()=>velden(f)));
 f.addEventListener('submit',async ev=>{ev.preventDefault();const E=f.elements,so=E.soort.value,gas=so==='gas',dy=so==='dynamisch';
  const rij={soort:gas?'gas':'elektriciteit',naam:E.naam.value.trim(),datum:E.datum.value};let fout=!rij.naam||!rij.datum;
  const lees=n=>{const v=getal(E[n].value);if(v!=null&&!Number.isFinite(v))fout=true;return v;};
  [...(dy?['fa','ta','fi','ti']:['energie']),'vast','accijns','bijdrage','databeheer',...(gas?['transport']:[...(dy?[]:['teruglevering']),'gsc','wkk'])].forEach(n=>{rij[n]=lees(n);});
  if(!dy&&gelezen&&gelezen.type==='variabel'&&gelezen.soort===rij.soort)rij.type='variabel';
  if(dy){rij.type='dynamisch';rij.index=gelezen&&gelezen.index||'kwartier';}
  if(rij.vast==null||(dy?rij.fa==null||rij.ta==null||rij.fi==null||rij.ti==null:rij.energie==null||(!gas&&rij.teruglevering==null)))fout=true;
  const n=(gas?NETG:NETE).map(lees);if(n.some(v=>v==null)&&n.some(v=>v!=null))fout=true;
  if(fout){meld('getal');return;}
  const net=gelezen&&gelezen.soort===rij.soort?JSON.parse(gelezen.net||'{}'):{};const geb=dash.params().net||'Imewo';if(n.every(v=>v!=null))net[geb]=n;rij.net=JSON.stringify(net);
  try{const db=OPSLAG;await db.collection(PAD).add(rij);f.hidden=true;meld('bewaard');ficheregels=ficheregels.filter(r=>r[0]);fichezeg('ok',rij.naam+' bewaard.');volgende();}catch(e){meld('bewaarfout');}
 });
});


// Offerteformulier
alle('[data-offerte]',f=>{const E=f.elements,toonbij=()=>f.querySelectorAll('[data-bij]').forEach(l=>{l.hidden=!l.dataset.bij.split(' ').includes(E.soort.value);});E.soort.addEventListener('change',toonbij);toonbij();
 f.addEventListener('submit',async ev=>{ev.preventDefault();const so=E.soort.value,rij={soort:so,naam:E.naam.value.trim(),prijs:getal(E.prijs.value),premie:getal(E.premie.value)||0,datum:new Date().toISOString().slice(0,10)};const nodig={batterij:['capaciteit'],stekker:['capaciteit'],warmtepomp:['scop'],hybride:['scop'],airco:['scop','aandeel'],andere:['eigen']}[so];nodig.forEach(n=>{rij[n]=getal(E[n].value);});
  if(!rij.naam||!(rij.prijs>0)||!Number.isFinite(rij.premie)||nodig.some(n=>!(rij[n]>0))||rij.scop>8||rij.aandeel>100||rij.capaciteit>60){ofmeld('getal');return;}
  try{const db=OPSLAG;await db.collection('data/huis/offertes').add(rij);f.reset();toonbij();ofmeld('ok');}catch(e){ofmeld('fout');}});});
// Csv-bestanden
let csvregels=[];
dash.draw('csvstatus',el=>{el.replaceChildren(...csvregels.map(([k,t])=>{const p=document.createElement('p');p.textContent=t;if(k)p.className='en-'+k;return p;}));});
const csvzeg=(k,t,vervang)=>{if(vervang)csvregels.pop();csvregels.push([k,t]);dash.draw('csvstatus');};
const BRON={elektriciteit:['meter','meter_nieuw','data/huis/meter'],gas:['meter','meter_nieuw','data/huis/meter'],prijzen:['beurs','beurs_nieuw','data/huis/beurs'],weer:['weer','weer_nieuw','data/huis/weer']};
const NAAM={elektriciteit:'Elektriciteit',gas:'Gas',prijzen:'Beursprijzen',weer:'Temperatuur'};
const FOUT={onbekend:'dit bestand wordt niet herkend.',piek:'het piekvermogen is niet nodig, dat wordt uit de kwartierwaarden berekend.',leeg:'er staan geen meetwaarden in.',uur:'dit zijn geen kwartiertotalen. Download de kwartiertotalen bij Fluvius.'};
alle('[data-csv]',inp=>inp.addEventListener('change',async()=>{const files=[...inp.files];if(!files.length)return;csvregels=[];const vers={};
 for(const file of files){csvzeg('',file.name+': wordt gelezen…');await new Promise(r=>setTimeout(r,30));
  try{const u=MODEL.csv(await file.text());if(u.fout){csvzeg('fout',file.name+': '+FOUT[u.fout],true);continue;}
   const [b,n,pad]=BRON[u.soort],G=dash.data(b),N=dash.data(n);if(G.status!=='ok'||N.status!=='ok'){csvzeg('fout',file.name+': de bestaande gegevens zijn nog niet geladen. Probeer zo dadelijk opnieuw.',true);continue;}
   const eigen=vers[pad]=vers[pad]||[...N.data],alles=MODEL.samen(G.data,eigen),nieuw=MODEL.voegbij(alles,u.maanden).filter(r=>u.soort==='elektriciteit'||u.soort==='gas'||r.maand>=G.data[0].maand);
   if(!nieuw.length){csvzeg('',NAAM[u.soort]+': alles uit dit bestand stond er al in.',true);continue;}
   const db=OPSLAG;let i=0;for(const r of nieuw){const oud=eigen.find(x=>x.maand===r.maand),vol={...(oud||{}),...r};delete vol.id;await db.doc(pad+'/'+r.maand).set(vol);if(oud)Object.assign(oud,r);else eigen.push(r);csvzeg('',NAAM[u.soort]+': '+(++i)+' van '+nieuw.length+' maanden bewaard…',true);}
   csvzeg('ok',NAAM[u.soort]+': '+nieuw.length+(nieuw.length===1?' maand':' maanden')+' toegevoegd of bijgewerkt.',true);
  }catch(e){csvzeg('fout',file.name+': bewaren of lezen is niet gelukt.',true);}}
 inp.value='';}));
// Bijwerken: bestanden rechtstreeks van GitHub lezen, zonder account
let ghregels=[];
dash.draw('ghstatus',el=>{const r=OPSLAG.doc('lokaal/bijgewerkt').get(),rs=ghregels.length?ghregels:r?[['','Laatst nagekeken op '+tijdstip(r.op)+'.']]:[];el.replaceChildren(...rs.map(([k,t])=>{const p=document.createElement('p');p.textContent=t;if(k)p.className='en-'+k;return p;}));});
const tijdstip=v=>new Date(v).toLocaleString('nl-BE',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const ghzeg=(k,t,vervang)=>{if(vervang)ghregels.pop();ghregels.push([k,t]);dash.draw('ghstatus');};
// Adres van de eigen map volgt uit het webadres: naam.github.io/map/. GitHub Pages zelf ververst niet na elke automatische taak, raw.githubusercontent.com wel.
const EIGEN=(()=>{const u=location.hostname.match(/^([\w-]+)\.github\.io$/i);return u?'https://raw.githubusercontent.com/'+u[1]+'/'+(location.pathname.split('/').filter(x=>x&&!/\.html$/.test(x))[0]||u[0])+'/HEAD/':'';})();
const WEER='https://raw.githubusercontent.com/kennethgev/belpex-prijzen/HEAD/';
const haal=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Object.assign(new Error('antwoord '+r.status),{weg:r.status===404});return r.text();};
const uitleg=e=>e&&e.weg?'niet gevonden op GitHub.':'ophalen is niet gelukt. Controleer je internetverbinding en probeer opnieuw.';
const reeksbewaar=async(soort,maanden)=>{const [b,n,pad]=BRON[soort],G=dash.data(b),N=dash.data(n);const nieuw=MODEL.voegbij(MODEL.samen(G.data,N.data),maanden).filter(r=>r.maand>=G.data[0].maand);for(const r of nieuw){const oud=N.data.find(x=>x.maand===r.maand),v={...(oud||{}),...r};delete v.id;await OPSLAG.doc(pad+'/'+r.maand).set(v);}return nieuw.length;};
const laatstemaand=soort=>{const [b,n]=BRON[soort],r=MODEL.samen(dash.data(b).data,dash.data(n).data);return r[r.length-1].maand;};
let ghbezig=false;
const bijwerken=async()=>{if(ghbezig)return;ghbezig=true;alle('[data-bijwerken]',b=>{b.disabled=true;});ghregels=[];let mis=0;
 // Een ontbrekend bestand voor een nieuwe maand of een nieuw jaar is geen fout zolang er iets anders wel gelezen is
 const stap=async(naam,werk)=>{ghzeg('',naam+': ophalen…');try{const n=await werk();ghzeg('ok',naam+(n?' bijgewerkt.':' waren al bijgewerkt.'),true);}catch(e){mis++;ghzeg('fout',naam+': '+uitleg(e),true);}};
 const reeksen=async(lijst,lees)=>{let n=0,goed=0,fout=null;for(const x of lijst){try{n+=await lees(x);goed++;}catch(e){fout=e;}}if(!goed)throw fout;return n;};
 try{
  const nu=new Date(),dm=nu.getFullYear()+'-'+String(nu.getMonth()+1).padStart(2,'0');
  const jaren=[];for(let j=+laatstemaand('weer').slice(0,4);j<=nu.getFullYear();j++)jaren.push(j);if(!jaren.length)jaren.push(nu.getFullYear());
  await stap('Temperaturen',()=>reeksen(jaren,async j=>{const u=MODEL.csv(await haal(WEER+'data/weer_ukkel_'+j+'.csv'));if(u.soort!=='weer')throw new Error('onbekend bestand');return reeksbewaar('weer',u.maanden);}));
  await stap('Tarieven',async()=>{const j=JSON.parse(await haal(EIGEN+'data/tarieven.json')),M=dash.data('markt').data;let n=0;
   for(const f of j.fiches||[]){if(!/^markt-20\d\d-\d\d-energiebe-(vast|variabel|dynamisch)-(elektriciteit|gas)$/.test(f.id))continue;const {id,...v}=f,oud=M.find(r=>r.id===id);if(oud&&Object.keys(v).every(k=>String(oud[k])===String(v[k])))continue;await OPSLAG.doc('data/huis/markt/'+id).set(v);n++;}return n;});
  const mnden=[];for(let m=laatstemaand('prijzen');m<=dm;m=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),1)).toISOString().slice(0,7))mnden.push(m);
  await stap('Beursprijzen',()=>reeksen(mnden.length?mnden:[dm],async m=>{const t=JSON.parse(await haal(EIGEN+'data/beurs/'+m+'.json'));if(t.maand!==m)throw new Error('andere maand');return reeksbewaar('prijzen',{[m]:{p:String(t.p).split(',').map(v=>v===''?null:Number(v))}});}));
  if(!mis)await OPSLAG.doc('lokaal/bijgewerkt').stil({op:nu.toISOString()});
 }catch(e){ghzeg('fout','Bijwerken is niet gelukt.');}
 finally{ghbezig=false;alle('[data-bijwerken]',b=>{b.disabled=false;});}};
alle('[data-bijwerken]',b=>b.addEventListener('click',bijwerken));

// Back-up
let bkregels=[],terug=null;
dash.draw('backupstatus',el=>{el.replaceChildren(...bkregels.map(([k,t])=>{const p=document.createElement('p');p.textContent=t;p.className='en-'+k;return p;}));});
const bkzeg=(k,t)=>{bkregels=t?[[k,t]]:[];dash.draw('backupstatus');};
const PRIVE=/^data\/huis\/(meter|tarieven|offertes|pieken|instellingen)\//,OPENBAAR=/^data\/huis\/(markt|beurs|weer)\//;
const vinger=()=>{const s=JSON.stringify([Object.entries(OPSLAG.alles()).filter(([p])=>PRIVE.test(p)).sort((a,b)=>a[0]<b[0]?-1:1),Object.entries(dash.params()).sort()]);let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
const heeftmeter=()=>dash.data('meter_nieuw').data.length>0;
const backupstand=()=>{const r=OPSLAG.doc('lokaal/backup').get();alle('[data-backupstand]',e=>{e.textContent=!heeftmeter()?'Er valt nog niets te bewaren.':!r?'Op dit toestel is nog geen back-up gemaakt.':'Laatste back-up: '+tijdstip(r.op)+'. '+(r.v===vinger()?'Daarna is er niets gewijzigd.':'Daarna zijn er wijzigingen. Maak best een nieuwe.');});alle('[data-backup]',b=>{b.disabled=!heeftmeter();});};
dash.onData(()=>{if(dash.data('meter_nieuw').status!=='ok')return;const vol=heeftmeter();alle('#start',e=>{e.hidden=vol;});alle('.en',e=>{e.classList.remove('laden');e.classList.toggle('leeg',!vol);});backupstand();});
alle('[data-begin]',b=>b.addEventListener('click',()=>document.querySelector('[data-'+b.dataset.begin+']').click()));
alle('[data-backup]',b=>b.addEventListener('click',async()=>{try{const nu=new Date(),blob=new Blob([JSON.stringify({soort:'energie-backup',versie:1,gemaakt:nu.toISOString(),params:dash.params(),docs:OPSLAG.alles()})],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='energie-backup-'+nu.toLocaleDateString('sv-SE')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 bkzeg('ok','Back-up gemaakt: '+a.download+'. Je vindt het bestand bij je downloads.');await OPSLAG.doc('lokaal/backup').stil({op:nu.toISOString(),v:vinger()}).catch(()=>{});backupstand();}catch(e){bkzeg('fout','Back-up maken is niet gelukt.');}}));
const leesbackup=t=>{const j=JSON.parse(t),gewoon=o=>o&&typeof o==='object'&&!Array.isArray(o);if(!gewoon(j)||j.soort!=='energie-backup'||j.versie!==1||!gewoon(j.docs))throw new Error('soort');
 for(const [p,v] of Object.entries(j.docs)){if(!(PRIVE.test(p)||OPENBAAR.test(p))||!/^data\/huis\/[a-z]+\/[\w.:-]{1,100}$/.test(p)||!gewoon(v)||Object.values(v).some(x=>x!==null&&typeof x==='object'))throw new Error('inhoud');
  if(/\/(meter|beurs|weer)\//.test(p)&&(!/^20\d\d-(0[1-9]|1[0-2])$/.test(v.maand)||!p.endsWith('/'+v.maand)||['a','i','g','p','t'].some(k=>v[k]!=null&&!/^[\d,.-]*$/.test(v[k]))))throw new Error('reeks');}
 const params={};for(const k of Object.keys(dash.params()))if(gewoon(j.params)&&typeof j.params[k]==='string')params[k]=j.params[k];return {...j,params};};
const terugdicht=()=>{terug=null;alle('[data-terugvraag]',e=>{e.hidden=true;});};
alle('[data-terugzetten]',inp=>inp.addEventListener('change',async()=>{const f=inp.files[0];if(!f)return;terugdicht();bkzeg();
 try{terug=leesbackup(await f.text());const n=c=>Object.keys(terug.docs).filter(p=>p.startsWith('data/huis/'+c+'/')).length,m=(a,een,meer)=>a+' '+(a===1?een:meer);
  alle('[data-terugtekst]',e=>{e.textContent='Back-up van '+tijdstip(terug.gemaakt)+': '+[m(n('meter'),'maand','maanden')+' meterdata',m(n('tarieven'),'eigen fiche','eigen fiches'),m(n('offertes'),'offerte','offertes'),m(n('pieken'),'notitie','notities')].join(', ')+'.'+(heeftmeter()?' Terugzetten vervangt de meterdata, fiches, offertes, notities en instellingen die nu op dit toestel staan.':'');});
  if(heeftmeter())alle('[data-terugvraag]',e=>{e.hidden=false;});else await terugzetten();}
 catch(e){terug=null;bkzeg('fout',f.name+' is geen geldige back-up van dit dashboard. Er is niets gewijzigd.');}
 inp.value='';}));
alle('[data-terugnee]',b=>b.addEventListener('click',()=>{terugdicht();bkzeg('ok','Geannuleerd. Er is niets gewijzigd.');}));
const terugzetten=async()=>{if(!terug)return;const j=terug,nu=OPSLAG.alles(),nieuw={'dash/params':j.params};
 // Openbare gegevens: de volledigste versie wint, zodat een oude back-up niets nieuws wist
 for(const [p,v] of Object.entries(j.docs))if(PRIVE.test(p)||!nu[p]||JSON.stringify(v).length>JSON.stringify(nu[p]).length)nieuw[p]=v;
 terugdicht();try{await OPSLAG.vervang(p=>PRIVE.test(p),nieuw);bkzeg('ok','Back-up teruggezet.');await OPSLAG.doc('lokaal/backup').stil({op:j.gemaakt,v:vinger()});backupstand();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){bkzeg('fout','Terugzetten is niet gelukt. De gegevens op dit toestel zijn niet gewijzigd.');}};
alle('[data-terugja]',b=>b.addEventListener('click',terugzetten));

const M=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
const mnd=m=>M[Number(m.slice(5))-1]+' '+m.slice(0,4);
function basis(el,label){
 el.replaceChildren();const W=el.clientWidth,H=230,m={t:10,r:8,b:24,l:44};
 const svg=d3.select(el).append('svg').attr('width',W).attr('height',H).attr('role','img').attr('aria-label',label);
 const tip=d3.select(el).append('div').attr('class','en-tip');
 const toon=(x,t)=>{tip.text(t).style('opacity',1);const w=tip.node().offsetWidth;tip.style('left',Math.max(0,Math.min(W-w,x-w/2))+'px');};
 return {W,H,m,svg,toon,weg:()=>tip.style('opacity',0)};
}
function yas(b,y,f){
 b.svg.append('g').selectAll('g').data(y.ticks(5)).join('g').attr('transform',d=>`translate(0,${y(d)})`).call(g=>{
  g.append('line').attr('x1',b.m.l).attr('x2',b.W-b.m.r).style('stroke','var(--cds-chart-grid)');
  g.append('text').attr('x',b.m.l-8).attr('dy','.32em').attr('text-anchor','end').text(f);});
}
function klaar(el,id){const g=dash.data(id);if(g.status==='ok'&&g.data.length)return g.data;el.textContent=g.status==='error'?'Deze grafiek kon niet laden.':'—';return null;}
function maandgrafiek(naam,label,lagen,opt){
 dash.draw(naam,el=>{const d=klaar(el,'maanden');if(!d)return;const b=basis(el,label);
  const x=d3.scaleBand(d.map(r=>r.maand),[b.m.l,b.W-b.m.r]).padding(.2);
  const hi=d3.max(d,r=>Math.max(...lagen.map(l=>l.t*Number(r[l.k])))),lo=Math.min(0,d3.min(d,r=>Math.min(...lagen.map(l=>l.t*Number(r[l.k])))));
  const y=d3.scaleLinear([lo,hi],[b.H-b.m.b,b.m.t]).nice();yas(b,y,v=>nl(Math.abs(v)));
  lagen.forEach(l=>b.svg.append('g').selectAll('rect').data(d).join('rect').attr('x',r=>x(r.maand)).attr('width',x.bandwidth()).attr('y',r=>Math.min(y(0),y(l.t*r[l.k]))).attr('rx',2).attr('height',r=>Math.abs(y(0)-y(l.t*r[l.k]))).style('fill',l.c));
  if(opt.lijn!=null)b.svg.append('line').attr('x1',b.m.l).attr('x2',b.W-b.m.r).attr('y1',y(opt.lijn)).attr('y2',y(opt.lijn)).style('stroke','var(--cds-chart-reference)').style('stroke-dasharray','4 3');
  b.svg.append('g').selectAll('text').data(d.filter(r=>r.maand.endsWith('-01'))).join('text').attr('x',r=>x(r.maand)).attr('y',b.H-4).text(r=>r.maand.slice(0,4));
  b.svg.append('g').selectAll('rect').data(d).join('rect').attr('x',r=>x(r.maand)).attr('width',x.step()).attr('y',0).attr('height',b.H).style('fill','transparent').on('pointerenter pointerdown',(e,r)=>b.toon(x(r.maand),mnd(r.maand)+'\n'+lagen.map(l=>l.n+': '+nl(r[l.k],opt.dec||0)+' '+opt.u).join('\n'))).on('pointerleave',b.weg);
 });}
maandgrafiek('stroom','Afname en injectie van elektriciteit per maand',[{k:'afname',t:1,c:STROOM,n:'Afname'},{k:'injectie',t:-1,c:ZON,n:'Injectie'}],{u:'kWh'});
maandgrafiek('gas','Gasverbruik per maand',[{k:'gas',t:1,c:GAS,n:'Gas'}],{u:'kWh'});
maandgrafiek('piek','Maandpiek elektriciteit',[{k:'piek',t:1,c:STROOM,n:'Piek'}],{u:'kW',dec:2,lijn:2.5});
['winter','zomer'].forEach(sz=>dash.draw(sz,el=>{const a=klaar(el,'uurprofiel');if(!a)return;const d=a.filter(r=>r.seizoen===sz);
 const b=basis(el,'Gemiddelde afname en injectie per uur, '+sz);
 const x=d3.scaleLinear([0,23],[b.m.l,b.W-b.m.r]),y=d3.scaleLinear([0,d3.max(a,r=>Math.max(r.afname,r.injectie))],[b.H-b.m.b,b.m.t]).nice();yas(b,y,v=>nl(v,1));
 [['afname',STROOM,'Afname'],['injectie',ZON,'Injectie']].forEach(([k,c,n])=>{
  b.svg.append('path').attr('d',d3.line(r=>x(r.uur),r=>y(r[k]))(d)).style('fill','none').style('stroke',c).style('stroke-width',2);
  const top=k==='injectie'?d.find(r=>Number(r.uur)===12):d.find(r=>Number(r.uur)===20);
  b.svg.append('text').attr('x',x(top.uur)).attr('y',y(top[k])-8).attr('text-anchor',k==='injectie'?'middle':'start').text(n);});
 b.svg.append('g').selectAll('text').data([0,6,12,18]).join('text').attr('x',x).attr('y',b.H-4).attr('text-anchor','middle').text(v=>v+' u');
 const st=x(1)-x(0);
 b.svg.append('g').selectAll('rect').data(d).join('rect').attr('x',r=>x(r.uur)-st/2).attr('width',st).attr('y',0).attr('height',b.H).style('fill','transparent').on('pointerenter pointerdown',(e,r)=>b.toon(x(r.uur),r.uur+' uur\nAfname: '+nl(r.afname,2)+' kW\nInjectie: '+nl(r.injectie,2)+' kW')).on('pointerleave',b.weg);
}));

dash.draw('vermogen',el=>{const d=klaar(el,'warmtevraag');if(!d)return;const b=basis(el,'Gemiddelde warmtevraag per dag, van koudste naar zachtste dag');
 const x=d3.scaleLinear([1,d.length],[b.m.l,b.W-b.m.r]),y=d3.scaleLinear([0,d3.max(d,r=>Number(r.kw))],[b.H-b.m.b,b.m.t]).nice();yas(b,y,v=>nl(v,y.domain()[1]<3?1:0));
 b.svg.append('path').attr('d',d3.area(r=>x(r.dag),y(0),r=>y(r.kw))(d)).style('fill',GAS).style('opacity',.18);
 b.svg.append('path').attr('d',d3.line(r=>x(r.dag),r=>y(r.kw))(d)).style('fill','none').style('stroke',GAS).style('stroke-width',2);
 b.svg.append('g').selectAll('text').data([1,100,200,300]).join('text').attr('x',x).attr('y',b.H-4).attr('text-anchor',v=>v===1?'start':'middle').text(v=>'dag '+v);
 b.svg.append('rect').attr('width',b.W).attr('height',b.H).style('fill','transparent').on('pointermove pointerdown',e=>{const i=Math.max(0,Math.min(d.length-1,Math.round(x.invert(d3.pointer(e)[0]))-1));b.toon(x(d[i].dag),'Dag '+d[i].dag+'\n'+nl(d[i].kw,1)+' kW');}).on('pointerleave',b.weg);
});
const warmtekaart=(naam,id,rijen,uren,veld,kleur,label,zeg)=>dash.draw(naam,el=>{const d=klaar(el,id);if(!d)return;el.replaceChildren();const mx=Math.max(1,...d.map(r=>r[veld]));const k=document.createElement('div');k.className='en-kaart';k.setAttribute('role','img');k.setAttribute('aria-label',label);const tip=document.createElement('div');tip.className='en-tip';
 const vak=(t,c)=>{const e=document.createElement('span');e.textContent=t;if(c)e.className=c;return e;},regel=c=>{const r=document.createElement('div');r.style.gridTemplateColumns='28px repeat('+uren.length+',minmax(0,1fr))';r.append(...c);return r;},smal=el.clientWidth<420;
 k.append(regel([vak(''),...uren.map((u,i)=>vak(i%(smal?3:2)?'':String(u),'kop'))]));
 rijen.forEach((n,i)=>k.append(regel([vak(n,'rij'),...uren.map(u=>{const r=d.find(x=>x.rij===i&&x.uur===u),v=r?r[veld]:0,e=vak(v&&!smal?String(v):'');e.style.background=v?'color-mix(in srgb,'+kleur+' '+Math.round(10+75*v/mx)+'%,transparent)':'var(--color-bg)';const op=()=>{tip.textContent=n+', '+u+' tot '+(u+1)+' uur: '+zeg(v);tip.style.opacity=1;const a=e.getBoundingClientRect(),b=el.getBoundingClientRect();tip.style.left=Math.max(0,Math.min(el.clientWidth-tip.offsetWidth,a.left-b.left-tip.offsetWidth/2))+'px';tip.style.top=(a.bottom-b.top+4)+'px';};e.onpointerenter=op;e.onpointerdown=op;e.onpointerleave=()=>{tip.style.opacity=0;};return e;})])));
 el.append(k,tip);});
warmtekaart('piekuren','piekuren',['ma','di','wo','do','vr','za','zo'],d3.range(6,23),'aantal',GAS,'Kwartieren boven 2,5 kW per weekdag en uur',v=>v+' kwartieren');
warmtekaart('zonuren','zonuren',M,d3.range(7,21),'kans',ZON,'Kans op zonneoverschot per maand en uur',v=>v+'% kans');
dash.draw('schuif',el=>{const d=klaar(el,'verschuif');if(!d)return;const b=basis(el,'Verschoven verbruik per maand'),x=d3.scaleBand(d.map(r=>r.maand),[b.m.l,b.W-b.m.r]).padding(.25),y=d3.scaleLinear([0,d3.max(d,r=>r.verschoven)||1],[b.H-b.m.b,b.m.t]).nice();yas(b,y,v=>nl(v));
 [[r=>y(r.uit_zon),r=>y(0)-y(r.uit_zon),ZON],[r=>y(r.verschoven),r=>y(r.uit_zon)-y(r.verschoven),STROOM]].forEach(([t,hh,c])=>b.svg.append('g').selectAll('rect').data(d).join('rect').attr('x',r=>x(r.maand)).attr('width',x.bandwidth()).attr('y',t).attr('height',r=>Math.max(0,hh(r))).attr('rx',2).style('fill',c));
 b.svg.append('g').selectAll('text').data(d).join('text').attr('x',r=>x(r.maand)+x.bandwidth()/2).attr('y',b.H-4).attr('text-anchor','middle').text(r=>b.W<420?M[r.maand-1][0]:M[r.maand-1]);
 b.svg.append('g').selectAll('rect').data(d).join('rect').attr('x',r=>x(r.maand)).attr('width',x.step()).attr('y',0).attr('height',b.H).style('fill','transparent').on('pointerenter pointerdown',(e,r)=>b.toon(x(r.maand),M[r.maand-1]+'\nVerschoven: '+nl(r.verschoven,1)+' kWh\nOp zonnestroom: '+nl(r.uit_zon,1)+' kWh')).on('pointerleave',b.weg);
});
dash.start().then(fout=>{if(fout){console.error(fout);alle('[data-geenopslag]',e=>{e.hidden=false;});return;}
 const r=OPSLAG.doc('lokaal/bijgewerkt').get();if(!r||Date.now()-Date.parse(r.op)>20*36e5)setTimeout(bijwerken,1500);
}).catch(e=>{console.error(e);alle('[data-geenopslag]',p=>{p.textContent='Het dashboard kon niet laden. Controleer je internetverbinding en open de pagina opnieuw.';p.hidden=false;});});
