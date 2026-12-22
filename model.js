// Rekenmodel: leest meterdata per maand, simuleert batterij, airco, warmtepomp en verschuiven per kwartier
const MODEL=(()=>{
 const DAG=864e5,dagen=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate(),t0=m=>Date.UTC(+m.slice(0,4),+m.slice(5,7)-1,1)/DAG;
 const iso=d=>new Date(d*DAG).toISOString().slice(0,10);
 const lijst=s=>s?String(s).split(',').map(x=>x===''?null:Number(x)):[];
 const samen=(basis,nieuw)=>{const o={};[...(basis||[]),...(nieuw||[])].forEach(r=>{o[r.maand]={...(o[r.maand]||{}),...Object.fromEntries(Object.entries(r).filter(([k,v])=>k!=='id'&&v!=null&&v!==''))};});return Object.values(o).sort((a,b)=>a.maand<b.maand?-1:1);};
 const hash=rs=>{let h=2166136261;for(const r of rs)for(const k of ['maand','a','i','g','p','t']){const s=r[k];if(s==null)continue;h=Math.imul(h^k.charCodeAt(0),16777619);for(let j=0;j<s.length;j++)h=Math.imul(h^s.charCodeAt(j),16777619);}return h;};
 let S=null,sleutel='';
 function lees(meter,prijzen,weer){
  const k=[meter,prijzen,weer].map(hash).join();if(k===sleutel)return S;
  const M=meter.filter(r=>r.a||r.g);if(!M.length)return null;
  const d0=t0(M[0].maand),lm=M[M.length-1].maand,n=t0(lm)+dagen(lm)-d0,N=n*96;
  const off=new Float64Array(N),inj=new Float64Array(N),nE=new Int16Array(n),nG=new Int16Array(n),gu=new Float64Array(n*24),gd=new Float64Array(n);
  for(const r of M){const b=t0(r.maand)-d0;lijst(r.a).forEach((v,j)=>{if(v!=null){off[b*96+j]=v/1000;nE[b+(j/96|0)]++;}});lijst(r.i).forEach((v,j)=>{if(v!=null)inj[b*96+j]=v/1000;});lijst(r.g).forEach((v,j)=>{if(v!=null){gu[b*24+j]=v/1000;gd[b+(j/24|0)]+=v/1000;nG[b+(j/24|0)]++;}});}
  let le=-1,lg=-1,e0=-1;for(let d=0;d<n;d++){if(nE[d]>=90){le=d;if(e0<0)e0=d;}if(nG[d]>=20)lg=d;}
  // De gasdag loopt tot 6 uur, dus gas loopt altijd een dag achter
  const eind=lg<0?le:Math.min(le,lg+1);
  const p15=new Float32Array(N).fill(NaN),p60=new Float32Array(N).fill(NaN);
  for(const r of prijzen){const b=t0(r.maand)-d0,v=lijst(r.p);if(!v.length)continue;const per=v.length>dagen(r.maand)*24?96:24;
   v.forEach((x,j)=>{if(x==null)return;if(per===24){for(let q=0;q<4;q++){const z=b*96+j*4+q;if(z>=0&&z<N)p15[z]=x/10;}}else{const z=b*96+j;if(z>=0&&z<N)p15[z]=x/10;}});}
  for(let h=0;h<N;h+=4){let s=0,c=0;for(let q=0;q<4;q++)if(p15[h+q]===p15[h+q]){s+=p15[h+q];c++;}if(c)for(let q=0;q<4;q++)p60[h+q]=s/c;}
  const temp=new Float32Array(n+2).fill(NaN);for(const r of weer){const b=t0(r.maand)-d0;lijst(r.t).forEach((x,j)=>{if(x!=null&&b+j>=-2&&b+j<n)temp[b+j+2]=x/10;});}
  // Jaren: telkens tot dezelfde datum als de laatste volledige dag
  const jaren=[],E=new Date((d0+eind)*DAG);
  for(let k=0;k<3;k++){const v=Date.UTC(E.getUTCFullYear()-k-1,E.getUTCMonth(),E.getUTCDate())/DAG-d0+1,z=Date.UTC(E.getUTCFullYear()-k,E.getUTCMonth(),E.getUTCDate())/DAG-d0;const van=Math.max(v,e0);if(z-van+1<355)break;jaren.unshift({van,tot:z});}
  jaren.forEach((j,i)=>{j.jaar=3-jaren.length+i+1;});
  const mnd=new Array(n),ymd=new Array(n);for(let d=0;d<n;d++){ymd[d]=iso(d0+d);mnd[d]=+ymd[d].slice(5,7);}
  const heat=new Float64Array(n),ww=new Float64Array(n);const start=jaren.length?jaren[0].van:e0;
  jaren.forEach(j=>{let s=0,c=0;for(let d=j.van;d<=j.tot;d++)if(mnd[d]>=6&&mnd[d]<=8){s+=gd[d];c++;}j.ww=c?s/c:0;for(let d=j.van;d<=j.tot;d++)heat[d]=mnd[d]>=6&&mnd[d]<=8?0:Math.max(0,gd[d]-j.ww);});
  let maxH=0;for(let d=start;d<=eind;d++){ww[d]=gd[d]-heat[d];maxH=Math.max(maxH,heat[d]);}
  // Maanden voor de piek: volledige maanden, de lopende maand telt mee vanaf dag 20
  const mi=[];for(let d=start;d<=eind;d++){const y=ymd[d].slice(0,7);const l=mi[mi.length-1];if(!l||l.m!==y)mi.push({m:y,van:d,tot:d});else l.tot=d;}
  if(mi.length&&mi[0].tot-mi[0].van<19)mi.shift();if(mi.length&&mi[mi.length-1].tot-mi[mi.length-1].van<19)mi.pop();
  S={d0,n,N,off,inj,gu,gd,nE,nG,p15,p60,temp,jaren,eind,start,mnd,ymd,heat,ww,maxH,mi:mi.slice(-12*Math.max(1,jaren.length))};sleutel=k;return S;
 }
 // Elektriciteitsvraag van een verwarmingstoestel, per kwartier
 function vraag(s,share,scop,wijze){
  const f=d=>1.3-.55*s.heat[d]/s.maxH;let a=0,b=0;for(let d=s.start;d<=s.eind;d++){a+=s.heat[d]/f(d);b+=s.heat[d];}const k=b?scop*a/b:scop,e=new Float64Array(s.N);
  for(let d=s.start;d<=s.eind;d++){const el=s.heat[d]*share*.9/(k*f(d));
   if(wijze==='airco')for(let q=24;q<88;q++)e[d*96+q]+=el/64;else for(let q=0;q<96;q++)e[d*96+q]+=el/96;
   if(wijze==='wp'){const w=s.ww[d]*.9/2.5/16;for(let q=44;q<60;q++)e[d*96+q]+=w;}}
  return e;
 }
 function sim(s,spec){
  const o=Float64Array.from(s.off),i=Float64Array.from(s.inj);let gas=0,elek=0;const a=s.start*96,z=(s.eind+1)*96;const nj=s.jaren.length||1;
  if(spec.min){for(let q=a;q<z;q++){const u=Math.min(spec.min/4000,o[q]);o[q]-=u;if(s.nE[q/96|0]>0)i[q]+=spec.min/4000-u;}}
  if(spec.schuif){let v=0,zon=0;for(let d=s.start;d<=s.eind;d++){let t=0;const ruim=q=>Math.max(0,o[d*96+q]-.035);for(let q=68;q<88;q++)t+=ruim(q);const m=Math.min(spec.schuif,t);if(!m)continue;for(let q=68;q<88;q++)o[d*96+q]-=ruim(q)*m/t;v+=m;for(let q=44;q<60;q++){const x=d*96+q,u=Math.min(m/16,i[x]);i[x]-=u;o[x]+=m/16-u;zon+=u;if(spec.uit)spec.uit(d,m/16,u);}}}
  if(spec.verwarm){const {share,scop,wijze}=spec.verwarm,e=vraag(s,share,scop,wijze);for(let q=a;q<z;q++){const u=Math.min(e[q],i[q]);o[q]+=e[q]-u;i[q]-=u;elek+=e[q];}for(let d=s.start;d<=s.eind;d++)gas+=s.heat[d]*share+(wijze==='wp'?s.ww[d]:0);}
  if(spec.bat){const {C,P,r}=spec.bat,pm=P/4,w=Math.sqrt(r);let c=0;for(let q=a;q<z;q++){const net=i[q]-o[q];if(net>0){const x=Math.min(net,pm,(C-c)/w);c+=x*w;i[q]-=x;}else if(net<0){const x=Math.min(-net,pm,c*w);c-=x/w;o[q]-=x;}}}
  return {o,i,gas:gas/nj,elek:elek/nj};
 }
 const pieken=(s,o)=>s.mi.map(m=>{let p=0;for(let q=m.van*96;q<(m.tot+1)*96;q++)if(o[q]>p)p=o[q];return p*4;});
 const gem=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
 function som(s,r,j){let a=0,b=0;const w={af15:0,inj15:0,af60:0,inj60:0},ga=[0,0];for(let q=j.van*96;q<(j.tot+1)*96;q++){a+=r.o[q];b+=r.i[q];const p=s.p15[q];if(p===p){w.af15+=r.o[q]*p;w.inj15+=r.i[q]*p;w.af60+=r.o[q]*s.p60[q];w.inj60+=r.i[q]*s.p60[q];ga[0]+=r.o[q];ga[1]+=r.i[q];}}
  return {afname:a,injectie:b,af15:ga[0]?w.af15/ga[0]:0,af60:ga[0]?w.af60/ga[0]:0,inj15:ga[1]?w.inj15/ga[1]:0,inj60:ga[1]?w.inj60/ga[1]:0,dekking:a?ga[0]/a:0};}
 const rond=(v,d)=>Math.round(v*10**d)/10**d;
 function rij(s,id,scop,spec){const r=sim(s,spec),T=s.jaren.map(j=>som(s,r,j)),L=T[T.length-1];return {id,scop,afname:rond(gem(T.map(t=>t.afname)),1),injectie:rond(gem(T.map(t=>t.injectie)),1),piek:rond(gem(pieken(s,r.o).map(p=>Math.max(2.5,p))),3),gas:rond(r.gas,1),elek:rond(r.elek,1),af15:rond(L.af15,2),af60:rond(L.af60,2),inj15:rond(L.inj15,2),inj60:rond(L.inj60,2)};}
 const BAT={'2.5':{C:2.5,P:.8,r:.77},'5':{C:5,P:2.5,r:.9},'10':{C:10,P:5,r:.9}};
 function scenarios(s){if(s.sc)return s.sc;const R=[rij(s,'nu',0,{}),rij(s,'sluip',0,{min:40})];
  for(const b in BAT)R.push(rij(s,'bat'+b,0,{bat:BAT[b]}));
  for(const sc of [3.5,4,4.5,5]){for(const sh of [.3,.5,.7])R.push(rij(s,'airco'+Math.round(sh*100),sc,{verwarm:{share:sh,scop:sc,wijze:'airco'}}));R.push(rij(s,'airco50bat5',sc,{verwarm:{share:.5,scop:sc,wijze:'airco'},bat:BAT['5']}));}
  for(const sc of [3,3.5,4,4.5]){R.push(rij(s,'wp',sc,{verwarm:{share:1,scop:sc,wijze:'wp'}}),rij(s,'wpbat5',sc,{verwarm:{share:1,scop:sc,wijze:'wp'},bat:BAT['5']}),rij(s,'hybride',sc,{verwarm:{share:.7,scop:sc,wijze:'hybride'}}));}
  for(const x of [.5,1,2])R.push(rij(s,'schuif'+x,0,{schuif:x}));
  return s.sc=R;}
 function offerte(s,o){const sc=Number(o.scop)||3,c=Number(o.capaciteit)||5;
  const spec={batterij:{bat:{C:c,P:o.stekker?.8:Math.min(5,Math.max(1.5,c/2)),r:o.stekker?.77:.9}},airco:{verwarm:{share:(Number(o.aandeel)||50)/100,scop:sc,wijze:'airco'}},warmtepomp:{verwarm:{share:1,scop:sc,wijze:'wp'}},hybride:{verwarm:{share:.7,scop:sc,wijze:'hybride'}}}[o.soort];
  if(!spec)return null;s.of=s.of||{};const k=JSON.stringify(spec);return s.of[k]||(s.of[k]=rij(s,'offerte',sc,spec));}
 const dat=d=>d.toLocaleDateString('nl-BE',{month:'short',year:'numeric',timeZone:'UTC'}).replace('.','');
 function jaren(s){if(s.ja)return s.ja;const P=pieken(s,s.off).map(p=>Math.max(2.5,p));return s.ja=s.jaren.map((j,i)=>{let a=0,b=0,g=0,h=0;const nacht=[];for(let d=j.van;d<=j.tot;d++){g+=s.gd[d];h+=s.heat[d];for(let q=0;q<96;q++){a+=s.off[d*96+q];b+=s.inj[d*96+q];}if(s.nE[d]>=90)for(let q=4;q<20;q++)nacht.push(s.off[d*96+q]*4000);}
   nacht.sort((x,y)=>x-y);const van=new Date((s.d0+j.van)*DAG),tot=new Date((s.d0+j.tot)*DAG),u=s.jaren.length-i;
   return {jaar:j.jaar,periode:dat(van)+' – '+dat(tot),van:iso(s.d0+j.van),tot:iso(s.d0+j.tot),afname:Math.round(a),injectie:Math.round(b),gas:Math.round(g),verwarming:Math.round(h),warm_water:Math.round(g-h),piek:rond(gem(P.slice(P.length-12*u,P.length-12*(u-1)||undefined)),2),basis_w:Math.round(nacht[nacht.length>>1]||0)};});}
 function maanden(s){if(s.ma)return s.ma;const o={};for(let d=0;d<=s.eind;d++){const m=s.ymd[d].slice(0,7),r=o[m]||(o[m]={maand:m,afname:0,injectie:0,gas:0,piek:0,n:0});r.gas+=s.gd[d];if(s.nE[d]>=90)r.n++;for(let q=d*96;q<(d+1)*96;q++){r.afname+=s.off[q];r.injectie+=s.inj[q];if(s.off[q]*4>r.piek)r.piek=s.off[q]*4;}}
  return s.ma=Object.values(o).filter((r,i,a)=>r.n>=20||i===a.length-1&&r.n>0).slice(-36).map(r=>({maand:r.maand,afname:rond(r.afname,1),injectie:rond(r.injectie,1),gas:rond(r.gas,1),piek:rond(r.piek,2)}));}
 function uren(s){if(s.uu)return s.uu;const R=[];for(const [sz,ms] of [['winter',[12,1,2]],['zomer',[6,7,8]]])for(let u=0;u<24;u++){let a=0,b=0,n=0;for(let d=s.start;d<=s.eind;d++)if(ms.includes(s.mnd[d])&&s.nE[d]>=90){n++;for(let q=0;q<4;q++){a+=s.off[d*96+u*4+q];b+=s.inj[d*96+u*4+q];}}R.push({seizoen:sz,uur:u,afname:rond(n?a/n:0,3),injectie:rond(n?b/n:0,3)});}return s.uu=R;}
 function warmte(s){if(s.wa)return s.wa;const k=[];for(let d=s.start;d<=s.eind;d++)if(s.nG[d]>=20)k.push(s.gd[d]*.9/24);k.sort((a,b)=>b-a);const nj=s.jaren.length||1,R=[];for(let i=0;(i+1)*nj<=k.length&&i<365;i++)R.push({dag:i+1,kw:rond(gem(k.slice(i*nj,(i+1)*nj)),2)});return s.wa=R;}
 // Graaddagen 16,5: 60% dag zelf, 30% dag ervoor, 10% twee dagen ervoor
 function weer(s,normaal){return s.jaren.map(j=>{let g=0,mis=0,h=0,tot=0;for(let d=j.van;d<=j.tot;d++){const G=x=>{const t=s.temp[x+2];return t===t?Math.max(0,16.5-t):null;};const a=G(d),b=G(d-1),c=G(d-2);tot+=s.gd[d];h+=s.heat[d];if(a==null){mis++;continue;}g+=.6*a+.3*(b??a)+.1*(c??a);}
   const ja=jaren(s).find(x=>x.jaar===j.jaar),ok=mis<=7;return {jaar:j.jaar,periode:ja.periode,graaddagen:ok?Math.round(g):null,gas:Math.round(tot),gecorrigeerd:ok?Math.round(h*normaal/g+tot-h):null,per_graaddag:ok?rond(h/g,2):null,ontbreekt:mis};});}
 const DW=['zo','ma','di','wo','do','vr','za'];
 function piekmoment(s){if(s.pm)return s.pm;return s.pm=s.mi.slice(-12).map(m=>{let x=m.van*96;for(let q=m.van*96;q<(m.tot+1)*96;q++)if(s.off[q]>s.off[x])x=q;const d=x/96|0,kw=s.off[x]*4;let a=x,b=x;while(a>0&&s.off[a-1]*4>=1.5)a--;while(b<s.N-1&&s.off[b+1]*4>=1.5)b++;const min=(b-a+1)*15,u=(x%96)/4;let tw=0;for(let e=m.van;e<=m.tot;e++){if(e===d)continue;for(let q=0;q<96;q++)tw=Math.max(tw,s.off[e*96+q]*4);}
   const hoe=min<=15?'Heel kort':min<=45?'Kort':min<=90?'Ongeveer een uur':'Langdurig';const w=u>=10.5&&u<13.5?'rond de middag':u>=17&&u<20?'rond het avondeten':u<10.5?'in de ochtend':u<17?'in de namiddag':'in de avond';
   const wat=min<=15?'vaak een toestel dat opwarmt, samen met iets anders':w==='rond de middag'||w==='rond het avondeten'?'vaak kookplaat of oven, samen met een ander toestel':min>90?'vaak was, droogkast of vaatwas na elkaar of samen':'vaak was, droogkast of vaatwas samen met een ander toestel';
   const wd=new Date((s.d0+d)*DAG).getUTCDay();return {id:s.ymd[d]+'-'+String(x%96).padStart(2,'0'),maand:m.m,moment:DW[wd]+' '+s.ymd[d].slice(8)+'/'+s.ymd[d].slice(5,7)+', '+Math.floor(u)+'.'+String((x%4)*15).padStart(2,'0')+' uur',piek:rond(kw,2),duur:min,andere:rond(tw,2),patroon:hoe+' '+w+': '+wat};});}
 function piekuren(s){if(s.pu)return s.pu;const R=[],J=s.jaren.length?s.jaren:[{van:s.start,tot:s.eind}];for(let w=0;w<7;w++)for(let u=6;u<23;u++){let c=0;J.forEach(j=>{for(let d=j.van;d<=j.tot;d++)if((new Date((s.d0+d)*DAG).getUTCDay()+6)%7===w)for(let q=0;q<4;q++)if(s.off[d*96+u*4+q]*4>2.5)c++;});R.push({rij:w,uur:u,aantal:c});}return s.pu=R;}
 function zonuren(s){if(s.zu)return s.zu;const R=[];for(let m=1;m<=12;m++)for(let u=7;u<21;u++){let c=0,n=0;for(let d=s.start;d<=s.eind;d++)if(s.mnd[d]===m&&s.nE[d]>=90){n++;let e=0;for(let q=0;q<4;q++)e+=s.inj[d*96+u*4+q];if(e>=.5)c++;}R.push({rij:m-1,uur:u,kans:n?Math.round(c/n*100):0});}return s.zu=R;}
 function schuif(s,kwh){const M=Array.from({length:12},(_,i)=>({maand:i+1,verschoven:0,uit_zon:0}));sim(s,{schuif:kwh,uit:(d,v,z)=>{M[s.mnd[d]-1].verschoven+=v;M[s.mnd[d]-1].uit_zon+=z;}});const nj=s.jaren.length||1;return M.map(r=>({maand:r.maand,verschoven:rond(r.verschoven/nj,1),uit_zon:rond(r.uit_zon/nj,1)}));}
 function spot(s){if(s.sp)return s.sp;const g=(a,b)=>{let t=0,c=0;for(let q=Math.max(0,a);q<b;q++)if(s.p15[q]===s.p15[q]){t+=s.p15[q];c++;}return c?t/c:0;};const z=(s.eind+1)*96,niveau=g(z-90*96,z),R=[];
  for(const [geval,spec] of [['nu',{}],['bat5',{bat:BAT['5']}]]){const r=sim(s,spec),P=pieken(s,r.o).map(p=>Math.max(2.5,p));s.jaren.forEach((j,i)=>{const u=s.jaren.length-i,t=som(s,r,j);R.push({geval,jaar:j.jaar,...t,piek:gem(P.slice(P.length-12*u,P.length-12*(u-1)||undefined)),beurs:g(j.van*96,(j.tot+1)*96),niveau});});}return s.sp=R;}
 function status(s){return {elektriciteit:iso(s.d0+(()=>{let d=s.n-1;while(d>0&&s.nE[d]<90)d--;return d;})()),gas:iso(s.d0+(()=>{let d=s.n-1;while(d>0&&s.nG[d]<20)d--;return d;})()),eind:iso(s.d0+s.eind)};}
 // Bestanden inlezen
 function csv(tekst){
  const kop=tekst.slice(0,tekst.indexOf('\n')).replace(/^\uFEFF/,'').trim(),out={};const zet=(m,k,len,j,v)=>{const r=out[m]||(out[m]={});const a=r[k]||(r[k]=new Array(len).fill(null));a[j]=a[j]==null?v:a[j]+v;};
  const regels=function*(){let p=tekst.indexOf('\n')+1;while(p>0&&p<tekst.length){let e=tekst.indexOf('\n',p);if(e<0)e=tekst.length;yield tekst.slice(p,e).trim();p=e+1;}};
  if(/price_eur_mwh/.test(kop)){const K=kop.split(','),iD=K.indexOf('datetime_brussels'),iP=K.indexOf('price_eur_mwh'),W={};
   for(const l of regels()){const c=l.split(',');if(c.length<K.length)continue;const t=c[iD],m=t.slice(0,7),D=+t.slice(8,10)-1,u=+t.slice(11,13),q=+t.slice(14,16)/15,v=Number(c[iP]);const w=W[m]||(W[m]={kw:false,x:{}});if(q)w.kw=true;const s=D*96+u*4+q;(w.x[s]=w.x[s]||[]).push(v);}
   for(const m in W){const w=W[m],n=dagen(m)*(w.kw?96:24),a=new Array(n).fill(null);for(const s in w.x){const j=w.kw?+s:+s/4;a[j]=Math.round(w.x[s].reduce((x,y)=>x+y,0)/w.x[s].length*10);}if(w.kw)for(let j=0;j<n;j+=4)if(a[j]!=null&&a[j+1]==null)a[j+1]=a[j+2]=a[j+3]=a[j];out[m]={p:a};}
   return {soort:'prijzen',maanden:out};}
  if(/temp_avg_c/.test(kop)){const K=kop.split(','),i=K.indexOf('temp_avg_c');for(const l of regels()){const c=l.split(',');if(c[i]===''||c[i]==null)continue;zet(c[0].slice(0,7),'t',dagen(c[0]),+c[0].slice(8,10)-1,Math.round(Number(c[i])*10));}return {soort:'weer',maanden:out};}
  const K=kop.split(';'),f=n=>K.indexOf(n),iD=f('Van (datum)'),iT=f('Van (tijdstip)'),iR=f('Register'),iV=f('Volume'),iE=f('Eenheid');if(iD<0||iV<0||iR<0)return {fout:'onbekend'};
  let gas=/Calorische/.test(kop),kwart=false,n=0;
  for(const l of regels()){const c=l.split(';');if(c.length<=iE)continue;const e=c[iE],reg=c[iR];if(/Piek/i.test(reg))return {fout:'piek'};if(e!=='kWh'||c[iV]==='')continue;const D=c[iD],m=D.slice(6,10)+'-'+D.slice(3,5),d=+D.slice(0,2)-1,u=+c[iT].slice(0,2),q=+c[iT].slice(3,5)/15,v=Math.round(Number(c[iV].replace(',','.'))*1000);if(!Number.isFinite(v))continue;n++;
   if(gas)zet(m,'g',dagen(m)*24,d*24+u,v);else{if(q)kwart=true;zet(m,/^Injectie/i.test(reg)?'i':'a',dagen(m)*96,d*96+u*4+q,v);}}
  if(!n)return {fout:'leeg'};if(!gas&&!kwart)return {fout:'uur'};return {soort:gas?'gas':'elektriciteit',maanden:out};
 }
 // Voegt nieuwe waarden bij de bestaande en geeft enkel gewijzigde maanden terug
 function voegbij(bestaand,nieuw){const oud=Object.fromEntries(bestaand.map(r=>[r.maand,r])),uit=[];for(const m of Object.keys(nieuw).sort()){const r={maand:m};let anders=false;for(const k in nieuw[m]){let a=nieuw[m][k];const o=oud[m]&&oud[m][k]?lijst(oud[m][k]):[];if(o.length>a.length)a=o.map((v,j)=>a[j*(a.length/o.length)|0]??v);else if(o.length===a.length)a=a.map((v,j)=>v??o[j]);const s=a.map(v=>v==null?'':v).join(',');r[k]=s;if(!oud[m]||oud[m][k]!==s)anders=true;}if(anders)uit.push(r);}return uit;}
 return {samen,lees,scenarios,offerte,jaren,maanden,uren,warmte,weer,piekmoment,piekuren,zonuren,schuif,spot,status,csv,voegbij};
})();
window.MODEL=MODEL;
