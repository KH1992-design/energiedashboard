// Haalt de tarieffiches van Energie.be en de beursprijzen op en bewaart ze in de map data.
// Met FICHES=nee worden alleen de beursprijzen bijgewerkt.
// Geen AI en geen extra pakketten: enkel Node.js 20 of nieuwer.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import vm from 'node:vm';

const API = 'https://www.energie.be/api/v1/data/contracts';
const BEURS = jaar => `https://raw.githubusercontent.com/kennethgev/belpex-prijzen/main/data/dayahead_${jaar}.csv`;
const TARIEVEN = 'data/tarieven.json';

// lezer.js en model.js zijn dezelfde bestanden als in het dashboard
const venster = {};
for (const b of ['./lezer.js', './model.js']) vm.runInThisContext(`(function(window){${await readFile(new URL(b, import.meta.url), 'utf8')}\n})`)(venster);

const nu = new Date();
const maand = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit'}).format(nu);
const vorige = new Date(Date.UTC(+maand.slice(0, 4), +maand.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
const problemen = [];
const metFiches = process.env.FICHES !== 'nee';

const haal = async (url, soort) => {
  let fout;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, {headers: {'user-agent': 'energie-data (persoonlijk gebruik)'}, signal: AbortSignal.timeout(30000)});
      if (!r.ok) throw new Error(`antwoord ${r.status}`);
      return soort === 'json' ? await r.json() : soort === 'tekst' ? await r.text() : await r.arrayBuffer();
    } catch (e) { fout = e; await new Promise(k => setTimeout(k, 3000 * (i + 1))); }
  }
  throw fout;
};

const lees = async (url, naam) => {
  try {
    const regels = await venster.pdfTekst(await haal(url, 'pdf'));
    const k = venster.leesKaart(regels);
    const m = String(k.datum).slice(0, 7);
    if (m !== maand && m !== vorige) throw new Error(`maand "${m || 'onbekend'}" is niet recent`);
    return k;
  } catch (e) { problemen.push(`${naam}: ${e.message}`); return null; }
};

// Alleen volledige en geloofwaardige fiches komen erdoor
const controle = (f, oud) => {
  const tussen = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
  const fout = [];
  const eis = (ok, wat) => { if (!ok) fout.push(wat); };
  eis(tussen(f.vast, 0, 250), 'vaste vergoeding');
  eis(tussen(f.accijns, 0, 15), 'accijns');
  eis(tussen(f.databeheer, 0, 100), 'databeheer');
  eis(Object.keys(JSON.parse(f.net || '{}')).length === 8, 'nettarieven');
  if (f.soort === 'gas') { eis(tussen(f.energie, 1, 40), 'energieprijs'); eis(tussen(f.transport, 0, 2), 'transport'); }
  else {
    eis(tussen(f.gsc, 0, 5), 'GSC'); eis(tussen(f.wkk, 0, 5), 'WKK');
    if (f.type === 'dynamisch') { eis(tussen(f.fa, 0.8, 1.5), 'formule afname'); eis(tussen(f.ta, -5, 10), 'toeslag afname'); eis(tussen(f.fi, 0.3, 1.5), 'formule teruglevering'); eis(tussen(f.ti, -10, 5), 'toeslag teruglevering'); }
    else { eis(tussen(f.energie, 3, 80), 'energieprijs'); eis(tussen(f.teruglevering, -5, 60), 'teruglevering'); }
  }
  if (oud && oud.energie && f.energie && (f.energie > oud.energie * 2.5 || f.energie < oud.energie / 2.5)) fout.push(`ongewone prijssprong (${oud.energie} naar ${f.energie})`);
  return fout;
};

let bestand = {fiches: []};
try { bestand = JSON.parse(await readFile(TARIEVEN, 'utf8')); } catch {}
const fiches = new Map((bestand.fiches || []).map(f => [f.id, f]));

if (metFiches) try {
  const {contracts} = await haal(API, 'json');
  const adres = (type, veld) => contracts?.find(c => c.tariffType === type)?.contractTypeElRes?.[veld];
  const terug = {
    variabel: adres('Variable', 'injectionDocument') && await lees(adres('Variable', 'injectionDocument'), 'teruglevering'),
    dynamisch: adres('Dynamic', 'injectionDocument') && await lees(adres('Dynamic', 'injectionDocument'), 'teruglevering dynamisch'),
  };
  const lijst = [
    ['Fixed', 'electricityDocument', 'vast', 'elektriciteit'], ['Variable', 'electricityDocument', 'variabel', 'elektriciteit'], ['Dynamic', 'electricityDocument', 'dynamisch', 'elektriciteit'],
    ['Fixed', 'gasDocument', 'vast', 'gas'], ['Variable', 'gasDocument', 'variabel', 'gas'],
  ];
  for (const [t, veld, type, soort] of lijst) {
    const naam = `${soort === 'gas' ? 'gas' : 'stroom'} ${type}`, url = adres(t, veld);
    if (!url) { problemen.push(`${naam}: geen link gevonden op energie.be`); continue; }
    const k = await lees(url, naam);
    if (!k) continue;
    if (k.soort !== soort || (k.type || 'vast') !== type) { problemen.push(`${naam}: de link gaf een andere fiche (${k.naam})`); continue; }
    if (soort === 'elektriciteit') {
      const r = terug[type === 'dynamisch' ? 'dynamisch' : 'variabel'];
      if (r && r.datum === k.datum) { if (type === 'dynamisch') { k.fi ??= r.fi; k.ti ??= r.ti; } else k.teruglevering ??= r.teruglevering; }
    }
    const m = k.datum.slice(0, 7), mt = new Intl.DateTimeFormat('nl-BE', {month: 'long', year: 'numeric', timeZone: 'UTC'}).format(new Date(k.datum));
    const label = {vast: 'Vast', variabel: 'Variabel', dynamisch: 'Dynamisch'}[type];
    const f = {id: `markt-${m}-energiebe-${type}-${soort}`, ...k, leverancier: 'energiebe', product: label, type, soort, naam: `Energie.be ${label}, ${soort === 'gas' ? 'gas' : 'stroom'}, ${mt}`, bron: url};
    const oud = [...fiches.values()].filter(x => x.type === type && x.soort === soort && x.id !== f.id).sort((a, b) => a.datum < b.datum ? 1 : -1)[0];
    const mis = controle(f, oud);
    if (mis.length) { problemen.push(`${naam}: niet goed gelezen (${mis.join(', ')})`); continue; }
    fiches.set(f.id, f);
  }
} catch (e) { problemen.push(`energie.be: ${e.message}`); }

const uit = [...fiches.values()].sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 5 * 24);
await mkdir('data/beurs', {recursive: true});

// Beursprijzen: huidige en vorige maand, telkens in een klein bestand
for (const m of new Set([vorige, maand])) {
  try {
    const p = venster.MODEL.csv(await haal(BEURS(m.slice(0, 4)), 'tekst')).maanden?.[m]?.p;
    if (!p) throw new Error('geen prijzen gevonden');
    await writeFile(`data/beurs/${m}.json`, JSON.stringify({maand: m, p: p.map(v => v ?? '').join(',')}) + '\n');
  } catch (e) { problemen.push(`beursprijzen ${m}: ${e.message}`); }
}

console.log(`${uit.filter(f => f.datum.startsWith(maand)).length} fiches van ${maand} in ${TARIEVEN}`);
const eerder = JSON.stringify(bestand.problemen || []);
if (metFiches) await writeFile(TARIEVEN, JSON.stringify({fiches: uit, problemen}, null, 1) + '\n');
if (problemen.length) {
  console.error('Problemen:\n- ' + problemen.join('\n- '));
  // Alleen bij een nieuw probleem laten mislukken: GitHub stuurt dan een mail, en niet telkens opnieuw
  if (JSON.stringify(problemen) !== eerder) process.exitCode = 1;
}
