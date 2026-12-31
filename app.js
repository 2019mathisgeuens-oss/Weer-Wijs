import * as W from './weer.js';
import * as D from './data.js';
import * as B from './beeld.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const BRON = Object.fromEntries(W.BRONNEN.map((b, k) => [b.id, { ...b, k }]));
const merk = (id) => (id === 'samen' ? '<i class="merk samen"></i>' : `<i class="merk k${BRON[id].k}"></i>`);
BRON.samen = { id: 'samen', naam: 'Alles samen', wie: 'het slimme gemiddelde' };

// ---------- bewaren op de gsm ----------
const doos = {
  lees(k, anders) { try { return JSON.parse(localStorage.getItem('ww:' + k)) ?? anders; } catch { return anders; } },
  schrijf(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem('ww:' + k, s); } catch {
      try { Object.keys(localStorage).filter((x) => x.startsWith('ww:weer:') || x.startsWith('ww:score:')).forEach((x) => localStorage.removeItem(x)); localStorage.setItem('ww:' + k, s); } catch { /* geen opslag: de app werkt, maar onthoudt niets */ }
    }
  },
  weg(k) { try { localStorage.removeItem('ww:' + k); } catch { /* idem */ } },
};

const staat = {
  tab: 'vandaag',
  plekken: doos.lees('plekken', []),
  actief: doos.lees('actief', 0),
  weer: null, score: null, nu: null, lucht: null,
  scoreStatus: 'bezig', fout: null, bezig: false,
  onderdeel: 'totaal', gekozen: null, toon: null,
};
const plek = () => staat.plekken[staat.actief] || staat.plekken[0];
const sleutel = (p) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
const plekNaam = (p) => p.label || p.naam;

// ---------- opmaak ----------
const getal = (x, n = 0) => (typeof x === 'number' ? x.toLocaleString('nl-BE', { minimumFractionDigits: n, maximumFractionDigits: n }).replace(/^-0$/, '0') : '–');
const gr = (x) => (typeof x === 'number' ? `${getal(x)}°` : '–');
const mm = (x) => (typeof x !== 'number' ? '–' : x < 0.05 ? 'droog' : `${getal(x, x < 10 ? 1 : 0)} mm`);
const datum = (d) => new Date(d + 'T12:00:00Z');
const dagNaam = (d, vorm = 'long') => datum(d).toLocaleDateString('nl-BE', { weekday: vorm, timeZone: 'UTC' });
const dagMaand = (d) => datum(d).toLocaleDateString('nl-BE', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const opsom = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} en ${a.at(-1)}` : a[0]);
const klok = (ms, zone) => new Date(ms).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: zone });
const uurVan = (t) => +t.slice(11, 13);
/** De plaatselijke tijd van de gekozen plek, als 2026-01-31T14:05. */
const nuDaar = () => new Date(Date.now() + (staat.weer?.verschil ?? 0) * 1000).toISOString().slice(0, 16);
const dagWoord = (d) => {
  const v = nuDaar().slice(0, 10), m = new Date(datum(v).getTime() + 864e5).toISOString().slice(0, 10);
  return d === v ? 'Vandaag' : d === m ? 'Morgen' : dagNaam(d).replace(/^./, (c) => c.toUpperCase());
};

// ---------- laden ----------
let beurt = 0;
async function laad(verplicht = false) {
  const p = plek();
  if (!p) return welkom();
  const mijn = ++beurt, k = sleutel(p), zelfde = () => mijn === beurt;
  const oud = doos.lees('weer:' + k);
  const oudeScore = doos.lees('score:' + k);
  staat.weer = oud; staat.lucht = oud?.lucht || null; staat.nu = null; staat.fout = null;
  staat.score = oudeScore; staat.scoreStatus = oudeScore ? 'klaar' : 'bezig'; staat.gekozen = null;
  if (oud && !verplicht && Date.now() - oud.op < 15 * 6e4 && oud.tijden.some((t) => t.startsWith(nuDaar().slice(0, 10)))) { teken(); laadNu(p, zelfde); return laadScore(p, oudeScore, zelfde); }
  staat.bezig = true; teken();
  if (p.hier) {
    try { const l = await D.mijnLocatie(); if (!zelfde()) return; if (sleutel(l) !== k) { Object.assign(p, l); doos.schrijf('plekken', staat.plekken); return laad(true); } } catch { /* laatste bekende plaats blijft gelden */ }
    if (!zelfde()) return;
  }
  try {
    const [weer, lucht] = await Promise.all([D.haalVoorspelling(p), D.haalLucht(p).catch(() => null)]);
    if (!zelfde()) return;
    staat.weer = { ...weer, lucht, op: Date.now() }; staat.lucht = lucht;
    doos.schrijf('weer:' + k, staat.weer);
  } catch (e) {
    if (!zelfde()) return;
    staat.druk = e.status === 429;
    staat.fout = navigator.onLine === false ? 'Geen internet.' : staat.druk ? 'De weerdienst kreeg te veel aanvragen van dit netwerk.' : 'De weergegevens konden niet geladen worden.';
    console.warn(e);
  }
  staat.bezig = false; teken();
  laadNu(p, zelfde);
  laadScore(p, oudeScore, zelfde);
}
async function laadNu(p, zelfde) {
  const nu = await D.haalNu(p).catch((e) => { console.warn(e); return null; });
  if (zelfde() && nu) { staat.nu = nu; if (staat.tab === 'vandaag') teken(); }
}
async function laadScore(p, oud, zelfde) {
  if (oud && Date.now() - oud.op < 6 * 36e5) return;
  try {
    const { verleden, meting, maat } = await D.haalVerleden(p);
    const r = W.beoordeel(verleden, meting);
    const reeksen = { gemeten: {} };
    for (const o of ['temp', 'regen', 'wind']) reeksen.gemeten[o] = W.perDagReeks(verleden.tijden, meting[o], o);
    for (const id in verleden.bron) { reeksen[id] = {}; for (const o of ['temp', 'regen', 'wind']) reeksen[id][o] = W.perDagReeks(verleden.tijden, verleden.bron[id][o], o); }
    reeksen.samen = {}; for (const o of ['temp', 'regen', 'wind']) reeksen.samen[o] = W.perDagReeks(verleden.tijden, r.mix[o], o);
    const score = { scores: r.scores, gewicht: r.gewicht, dagen: r.dagen, maat, reeksen, op: Date.now() };
    doos.schrijf('score:' + sleutel(p), score);
    if (!zelfde()) return;
    staat.score = score; staat.scoreStatus = W.rangorde(score.scores).length ? 'klaar' : 'leeg';
  } catch (e) {
    console.warn(e);
    if (!zelfde()) return;
    if (!staat.score) staat.scoreStatus = 'fout';
  }
  teken();
}

// ---------- tekenen ----------
function reken() {
  const w = staat.weer, g = staat.score?.gewicht;
  const uren = W.combineer(w, g), dagen = W.perDag(w, uren, g);
  const nu = nuDaar(), vandaag = nu.slice(0, 10);
  const komend = uren.filter((u) => u.tijd.slice(0, 13) >= nu.slice(0, 13));
  const iDag = w.zonop.findIndex((z) => z?.startsWith(vandaag));
  const donker = (t) => { const i = w.zonop.findIndex((z) => z?.startsWith(t.slice(0, 10))); return i >= 0 && (t < w.zonop[i] || t >= w.zononder[i]); };
  return { uren, komend, dagen: dagen.filter((d) => d.dag >= vandaag), nu, vandaag, donker, zonop: w.zonop[iDag], zononder: w.zononder[iDag] };
}

function teken() {
  const scherm = $('scherm');
  $('tabs').hidden = !plek();
  document.querySelectorAll('#tabs button').forEach((b) => (b.dataset.tab === staat.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (!plek()) return;
  if (!staat.weer) { scherm.innerHTML = staat.fout ? foutScherm() : laadScherm(); kleur('bewolkt', false); return; }
  const r = reken();
  if (!r.komend.length || !r.dagen.length) { scherm.innerHTML = staat.bezig ? laadScherm() : foutScherm(); return; }
  const strook = scherm.querySelector('.strook')?.scrollLeft;
  scherm.innerHTML = staat.tab === 'week' ? weekScherm(r) : staat.tab === 'bronnen' ? bronScherm(r) : vandaagScherm(r);
  kleur(r.komend[0].weer, r.donker(r.nu));
  if (strook) { const s = scherm.querySelector('.strook'); if (s) s.scrollLeft = strook; }
  scherm.querySelector('.chips [aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  if (staat.tab === 'bronnen') tekenGrafiek();
}
function kleur(soort, nacht) {
  const k = B.luchtKleur(soort, nacht);
  document.documentElement.style.setProperty('--lucht', k);
  document.querySelector('meta[name=theme-color]').content = k;
}

const chips = () => `<div class="chips" role="group" aria-label="Plaatsen">${staat.plekken.map((p, i) => `<button type="button" data-plek="${i}" ${i === staat.actief ? 'aria-current="true"' : ''}>${p.hier ? B.icoon('hier') : ''}${esc(plekNaam(p))}</button>`).join('')}<button type="button" class="rond" data-doe="plaatsen" aria-label="Plaatsen toevoegen of beheren">${B.icoon('plus')}</button></div>`;
const laadScherm = () => `<header class="lucht laag">${chips()}<h1>Even kijken wat de bronnen zeggen</h1><p>We vragen de voorspelling op bij ${W.BRONNEN.length} weerdiensten.</p><div class="balk" role="progressbar" aria-label="Laden"></div></header>`;
const foutScherm = () => `<header class="lucht laag">${chips()}<h1>${esc(staat.fout || 'Er is geen recente voorspelling.')}</h1><p>${staat.druk ? 'Schakel over van wifi naar mobiel internet, of omgekeerd, en probeer opnieuw.' : 'Kijk of je gsm internet heeft en probeer opnieuw.'}</p><button type="button" class="knop geel" data-doe="vernieuw">Opnieuw proberen</button></header>`;
const meter = (z) => `<span class="meter n${z.niveau}" aria-hidden="true"><i></i><i></i><i></i></span>`;

function vandaagScherm(r) {
  const n = r.komend[0], d = r.dagen[0], w = staat.weer, uren = r.komend.slice(0, 36);
  const lijst = Object.keys(w.bron).map((id) => ({ id, k: BRON[id].k })), toon = w.bron[staat.toon] ? staat.toon : null;
  const laat = uurVan(r.nu) >= 21, adviesDag = laat && r.dagen[1] ? r.dagen[1].dag : r.vandaag;
  const raad = W.advies(r.komend.filter((u) => u.tijd.startsWith(adviesDag)), w.lucht?.uv);
  const alarm = W.bundel(W.waarschuwingen(r.dagen.slice(0, 3)));
  const tabelDag = laat && r.dagen[1] ? r.dagen[1] : d;
  const best = staat.score && W.rangorde(staat.score.scores)[0];
  const volg = staat.score ? W.rangorde(staat.score.scores).filter((id) => tabelDag.bronnen[id]) : [];
  const ids = [...volg, ...Object.keys(tabelDag.bronnen).filter((id) => !volg.includes(id))];

  return `<header class="lucht">${B.tafereel(n.weer, r.donker(r.nu), new Date())}${chips()}
    <div class="nu"><h1><span class="groot">${gr(n.temp)}</span>${W.SOORTNAAM[n.weer] || ''}</h1>
    <p>Voelt als ${gr(n.voelt ?? n.temp)}. Vandaag ${gr(d.min)} tot ${gr(d.max)}.</p>
    <p class="zeker">${meter(d.zeker)}<strong>${d.zeker.woord}</strong> ${d.zeker.reden}</p>
    ${staat.nu ? `<p class="gemeten">Gemeten in ${esc(staat.nu.station.naam)} om ${klok(staat.nu.tijd, w.zone)}: <strong>${getal(staat.nu.temp, 1)}°</strong></p>` : ''}</div>
    ${staat.fout ? `<p class="melding">${esc(staat.fout)} Je ziet de gegevens van ${klok(w.op)}.</p>` : ''}
    <div class="strook" tabindex="0" role="group" aria-label="Weer per uur, schuif opzij"><div class="rol" style="width:${uren.length * B.KOL}px">${B.draden(uren, w, lijst, toon, W.NAT_UUR)}${uren.map((u, i) => uurKnop(u, i, r, toon)).join('')}</div></div>
    <div class="toon" role="group" aria-label="Kies wiens weerbericht je ziet"><button type="button" data-toon="" aria-pressed="${!toon}">${merk('samen')}Alles samen <b>${gr(n.temp)}</b></button>${lijst.map(({ id }) => `<button type="button" data-toon="${id}" aria-pressed="${toon === id}">${merk(id)}${BRON[id].naam} <b>${gr(w.bron[id].temp[w.tijden.indexOf(n.tijd)])}</b></button>`).join('')}</div>
    <p class="uitleg">${toon ? `Je ziet nu enkel het weerbericht van ${BRON[toon].naam} (${BRON[toon].wie}).` : 'Elke lijn is een bron. Een bolletje betekent dat die bron regen ziet. Tik op een naam om enkel dat weerbericht te zien.'}</p>
  </header>
  ${alarm.map((a) => `<section class="alarm ernst${a.ernst}">${B.icoon(a.type)}<div><h2>${a.titel} ${opsom(a.dagen.map((x) => dagWoord(x).toLowerCase()))}</h2><p>${a.tekst} ${a.aantal} van ${a.van} bronnen ${a.aantal === 1 ? 'verwacht' : 'verwachten'} dit.</p></div></section>`).join('')}
  ${alarm.length ? '<p class="klein alarmvoet">Zelf berekend uit de voorspellingen. Officiële waarschuwingen vind je op <a href="https://www.meteo.be/nl/weer/waarschuwingen" target="_blank" rel="noopener">meteo.be</a>.</p>' : ''}
  <section class="raad"><h2>${laat ? 'Voor morgen' : 'Voor vandaag'}</h2><ul>${raad.map((a) => `<li>${B.icoon(a.icoon)}<div><strong>${a.kop}</strong><p>${a.tekst}</p></div></li>`).join('') || '<li>Geen bijzonderheden meer vandaag.</li>'}</ul></section>
  <section><h2>Wat zegt elke bron over ${dagWoord(tabelDag.dag).toLowerCase()}?</h2>
    ${bronTabel(tabelDag, ids, best)}
    ${best && tabelDag.bronnen[best] ? `<p class="klein">Bovenaan staat de bron die hier het vaakst klopt.</p>` : ''}</section>
  ${luchtDeel(r)}
  <footer><p class="klein">Bijgewerkt om ${klok(w.op)}</p><button type="button" class="knop" data-doe="vernieuw" ${staat.bezig ? 'disabled' : ''}>${staat.bezig ? 'Bezig…' : 'Vernieuwen'}</button></footer>
  <section class="naarwidget"><button type="button" class="knop breed" data-doe="widget">Widget op je beginscherm zetten</button></section>`;
}

function uurKnop(u, i, r, toon) {
  const h = uurVan(u.tijd), kop = i === 0 ? 'Nu' : h === 0 ? dagNaam(u.tijd.slice(0, 10), 'short') : `${h}u`;
  const b = toon && staat.weer.bron[toon], j = b && staat.weer.tijden.indexOf(u.tijd);
  const temp = b ? b.temp[j] : u.temp, weer = b ? W.soort(b.code[j]) : u.weer;
  const regen = b ? (b.regen[j] >= W.NAT_UUR ? mm(b.regen[j]) : 'droog') : `${u.nat} van ${u.aantalRegen} bronnen zien regen`;
  return `<button type="button" class="uur${h === 0 && i ? ' dagstart' : ''}" data-uur="${u.tijd}" style="left:${i * B.KOL}px" aria-label="${dagWoord(u.tijd.slice(0, 10))} ${h} uur: ${getal(temp)} graden, ${(W.SOORTNAAM[weer] || '').toLowerCase()}, ${regen}"><b>${kop}</b>${typeof temp === 'number' ? B.weerIcoon(weer, r.donker(u.tijd)) : '<svg class="ic weer"></svg>'}<span>${gr(temp)}</span></button>`;
}

const tabelKop = '<thead><tr><th scope="col">Bron</th><th scope="col"><span class="vh">Weer</span></th><th scope="col">Graden</th><th scope="col">Regen</th><th scope="col">Wind</th></tr></thead>';
const weerCel = (soort, nacht) => `<td class="wc">${B.weerIcoon(soort, nacht)}<span class="vh">${W.SOORTNAAM[soort] || ''}</span></td>`;
const bronCel = (id, onder) => `<th scope="row"><span class="wie">${merk(id)}<span>${BRON[id].naam}${onder ? `<small>${onder}</small>` : ''}</span></span></th>`;
const bronTabel = (d, ids, best) => `<table>${tabelKop}<tbody>
  <tr class="samen">${bronCel('samen')}${weerCel(d.weer)}<td>${getal(d.min)} / ${gr(d.max)}</td><td>${mm(d.regen)}</td><td>${getal(d.wind)}</td></tr>
  ${ids.map((id) => { const b = d.bronnen[id]; return `<tr>${bronCel(id, id === best ? 'beste hier' : '')}${weerCel(b.weer)}<td>${getal(b.min)} / ${gr(b.max)}</td><td>${mm(b.regen)}</td><td>${getal(b.wind)}</td></tr>`; }).join('')}
  </tbody></table><p class="klein">Laagste en hoogste temperatuur, regen op de hele dag, hoogste wind in km/u.</p>`;

function luchtDeel(r) {
  const l = staat.weer.lucht, uurNu = r.nu.slice(0, 13) + ':00';
  const uvs = Object.entries(l?.uv || {}).filter(([t, v]) => t.startsWith(r.vandaag) && typeof v === 'number');
  const uvTop = uvs.length ? uvs.reduce((a, b) => (b[1] > a[1] ? b : a)) : null, aqi = l?.aqi?.[uurNu];
  const m = W.maan(new Date());
  const schaal = (x, max) => `<span class="schaal"><i style="left:${Math.min(100, Math.max(0, (x / max) * 100))}%"></i></span>`;
  const daglengte = r.zonop && r.zononder ? (Date.parse(r.zononder) - Date.parse(r.zonop)) / 6e4 : 0;
  return `<section class="duo"><h2>Zon, maan en lucht</h2><dl>
    ${uvTop ? `<div><dt>UV vandaag</dt><dd>${W.uvWoord(uvTop[1])}</dd>${schaal(uvTop[1], 11)}<p>Hoogste waarde ${getal(uvTop[1])}${uvTop[1] >= 0.5 ? ` rond ${uurVan(uvTop[0])}u` : ''}</p></div>` : ''}
    ${W.luchtWoord(aqi) ? `<div><dt>Luchtkwaliteit nu</dt><dd>${W.luchtWoord(aqi)}</dd>${schaal(aqi, 100)}<p>Europese index ${getal(aqi)}, lager is beter</p></div>` : ''}
    ${r.zonop ? `<div><dt>Zon</dt><dd>${r.zonop.slice(11)} tot ${r.zononder.slice(11)}</dd><p>${Math.floor(daglengte / 60)} uur en ${Math.round(daglengte % 60)} minuten daglicht</p></div>` : ''}
    <div class="maan"><dt>Maan</dt><dd>${m.naam}</dd><p>${Math.round(m.licht * 100)}% verlicht</p><svg viewBox="0 0 44 44" aria-hidden="true">${B.maanVorm(22, 22, 21, m.fase, 'var(--maandonker)', 'var(--maanlicht)')}</svg></div>
  </dl></section>`;
}

const kop = (h, p) => `<header class="lucht laag">${chips()}<h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</header>`;

function weekScherm(r) {
  const lo = Math.min(...r.dagen.map((d) => d.min)), hi = Math.max(...r.dagen.map((d) => d.max)), br = hi - lo || 1;
  const nat = r.dagen.filter((d) => d.nat / d.aantal >= 0.5).length;
  const titel = nat === 0 ? 'Een droge week' : nat === r.dagen.length ? 'Elke dag kans op regen' : `${nat} ${nat === 1 ? 'dag' : 'dagen'} met regen`;
  const best = staat.score && W.rangorde(staat.score.scores)[0];
  return `${kop(titel, 'Tik op een dag om te zien wat elke bron zegt.')}<section class="week">${r.dagen.map((d) => `<details name="dag"><summary>
      <strong class="dag">${dagWoord(d.dag)}<small>${dagMaand(d.dag)}</small></strong>${B.weerIcoon(d.weer)}
      <span class="bereik"><b>${gr(d.min)}</b><span class="baan"><i style="left:${((d.min - lo) / br) * 100}%;right:${((hi - d.max) / br) * 100}%"></i></span><b>${gr(d.max)}</b></span>${B.icoon('pijl', 'pijl')}
      <span class="regel"><span>${d.nat ? `Regen bij ${d.nat} van ${d.aantal} bronnen` : 'Droog bij alle bronnen'}</span><span class="zk">${meter(d.zeker)}${d.zeker.woord}</span></span></summary>
      <div class="open"><p>${d.zeker.reden}${d.aantal < W.BRONNEN.length ? ` Zo ver vooruit kijken ${d.aantal} van de ${W.BRONNEN.length} bronnen.` : ''}</p>${bronTabel(d, Object.keys(d.bronnen), best)}</div></details>`).join('')}</section>`;
}

const ONDERDEEL = {
  totaal: { naam: 'Totaal', best: 'algemeen', waarde: (s) => `${getal(s.punten.totaal)}` },
  temp: { naam: 'Temperatuur', best: 'temperatuur', waarde: (s) => `${getal(s.fout.temp, 1)}° ernaast`, eenheid: 'graden' },
  regen: { naam: 'Regen', best: 'regen', waarde: (s) => `${getal((1 - s.fout.regen) * 100)}% juist`, eenheid: 'mm' },
  wind: { naam: 'Wind', best: 'wind', waarde: (s) => `${getal(s.fout.wind, 1)} km/u ernaast`, eenheid: 'km/u' },
};

function bronScherm() {
  const s = staat.score, p = plek(), waar = p.hier ? 'bij jou' : `in ${esc(p.naam)}`;
  if (staat.scoreStatus !== 'klaar' || !s) {
    const t = { bezig: ['Even de voorbije maand nakijken', 'We leggen de voorspellingen van de laatste 30 dagen naast het echte weer.'], leeg: ['Nog geen vergelijking mogelijk', 'Voor deze plaats zijn er te weinig metingen.'], fout: ['De vergelijking lukte niet', 'De meetgegevens konden niet geladen worden.'] }[staat.scoreStatus];
    return `${kop(...t)}${staat.scoreStatus === 'fout' ? '<section><button type="button" class="knop" data-doe="vernieuw">Opnieuw proberen</button></section>' : staat.scoreStatus === 'bezig' ? '<div class="balk" role="progressbar" aria-label="Laden"></div>' : ''}`;
  }
  const best = W.rangorde(s.scores)[0], o = staat.onderdeel;
  const rij = W.rangorde(s.scores, o, true), nr1 = W.rangorde(s.scores, o)[0];
  const gek = staat.gekozen && s.reeksen[staat.gekozen] ? staat.gekozen : nr1 || best;
  const bron = s.maat.soort === 'station' ? `de metingen van het KMI in ${esc(s.maat.naam)}${s.maat.km ? ` (${s.maat.km} km verder)` : ''}` : 'het weerarchief ERA5 (er is hier geen KMI-meetstation dichtbij)';
  return `${kop(`${BRON[best].naam} klopt het best ${waar}`, `${s.dagen} dagen lang vergeleken: wat elke bron één dag vooraf zei, naast ${bron}.`)}
  <section class="winst"><h2>De beste voor</h2><dl>${['temp', 'regen', 'wind'].map((k) => { const w = W.rangorde(s.scores, k)[0]; return w ? `<div><dt>${ONDERDEEL[k].naam}</dt><dd>${merk(w)}${BRON[w].naam}</dd><p>${ONDERDEEL[k].waarde(s.scores[w])}</p></div>` : ''; }).join('')}</dl></section>
  <section><h2>Rangschikking</h2>
    <div class="keuze" role="group" aria-label="Rangschik op">${Object.entries(ONDERDEEL).map(([k, v]) => `<button type="button" data-onderdeel="${k}" aria-pressed="${k === o}">${v.naam}</button>`).join('')}</div>
    <ol class="rang">${rij.map((id) => `<li class="${id === 'samen' ? 'samen' : `k${BRON[id].k}`}"><div><strong>${BRON[id].naam}</strong> <small>${BRON[id].wie}</small><span>${ONDERDEEL[o].waarde(s.scores[id])}</span></div><i style="width:${Math.max(2, s.scores[id].punten[o])}%"></i></li>`).join('')}</ol>
    ${o === 'totaal' ? '<p class="klein">Punten op 100.</p>' : ''}</section>
  <section><h2>Voorspeld en gemeten</h2>
    <label class="kies">Bron <select id="kiesbron">${rij.map((id) => `<option value="${id}" ${id === gek ? 'selected' : ''}>${BRON[id].naam}</option>`).join('')}</select></label>
    <p class="grafkop">${{ regen: 'Regen per dag, in mm', wind: 'Gemiddelde wind per dag, in km/u' }[o] || 'Hoogste temperatuur per dag, in graden'}</p>
    <p class="legende"><span><i class="lg vm"></i>Gemeten</span><span><i class="lg vv ${gek === 'samen' ? 'samen' : `k${BRON[gek].k}`}"></i>Voorspeld${gek === 'samen' ? ', alles samen' : ` door ${BRON[gek].naam}`}</span></p>
    <div id="grafiek" tabindex="0" role="application" aria-label="Grafiek, gebruik pijltjes links en rechts"></div><p id="lezing" class="klein" aria-live="polite">Veeg over de grafiek om een dag te bekijken.</p></section>
  <section class="hoe"><details><summary>Hoe wordt dit berekend?${B.icoon('pijl', 'pijl')}</summary>
    <p><strong>Temperatuur en wind:</strong> hoeveel de voorspelling er gemiddeld per uur naast zat.</p>
    <p><strong>Regen:</strong> in hoeveel dagdelen van zes uur de bron juist zei of het droog of nat zou zijn.</p>
    <p><strong>Totaal:</strong> temperatuur en regen tellen elk voor 40%, wind voor 20%.</p>
    <p><strong>Alles samen</strong> is het slimme gemiddelde: bronnen die hier beter klopten, tellen zwaarder mee. Elke dag in de test is beoordeeld met gewichten uit de andere dagen.</p>
    <p>De bronnen zijn de weerdiensten zelf. Veel weerapps halen hun voorspelling bij een of meer van deze diensten.</p>
    <p>Weerdata: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0). Metingen: © KMI, <a href="https://opendata.meteo.be/" target="_blank" rel="noopener">opendata.meteo.be</a> (CC BY 4.0). Luchtkwaliteit: CAMS.</p>
  </details></section>`;
}

function tekenGrafiek() {
  const vak = $('grafiek'); if (!vak) return;
  const s = staat.score, o = staat.onderdeel === 'totaal' ? 'temp' : staat.onderdeel, id = $('kiesbron').value;
  const gemeten = s.reeksen.gemeten[o], voorspeld = s.reeksen[id][o];
  const dagen = Object.keys(gemeten).filter((d) => d in voorspeld).sort();
  if (dagen.length < 2) { vak.textContent = 'Te weinig metingen voor een grafiek.'; $('lezing').textContent = ''; return; }
  const eenheid = ONDERDEEL[o].eenheid;
  const g = B.vergelijk({ dagen, gemeten, voorspeld, staaf: o === 'regen', eenheid, breedte: vak.clientWidth, label: dagMaand });
  vak.className = id === 'samen' ? 'samen' : `k${BRON[id].k}`;
  vak.innerHTML = g.html;
  let k = dagen.length - 1;
  const toon = (i) => {
    k = i; const d = dagen[i], w = vak.querySelector('.wijzer');
    w.setAttribute('transform', `translate(${g.x(i)} 0)`); w.setAttribute('visibility', 'visible');
    const t = (v) => (o === 'temp' ? `${getal(v, 1)}°` : `${getal(v, 1)} ${eenheid}`);
    $('lezing').textContent = `${dagNaam(d)} ${dagMaand(d)}: gemeten ${t(gemeten[d])}, voorspeld ${t(voorspeld[d])}`;
  };
  const veeg = (e) => toon(g.index(e.clientX - vak.getBoundingClientRect().left));
  vak.onpointerdown = veeg; vak.onpointermove = veeg;
  vak.onkeydown = (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); toon(Math.min(dagen.length - 1, Math.max(0, k + s))); } };
}

// ---------- bladen (uur, plaatsen) ----------
function openBlad(html) { const b = $('blad'); b.innerHTML = `<button type="button" class="sluit" data-doe="sluit" aria-label="Sluiten">${B.icoon('kruis')}</button>${html}`; if (!b.open) b.showModal(); }

function uurBlad(tijd) {
  const w = staat.weer, i = w.tijden.indexOf(tijd), u = W.combineer(w, staat.score?.gewicht).find((x) => x.tijd === tijd);
  if (!u) return;
  const nacht = reken().donker(tijd);
  openBlad(`<h2 id="bladkop">${dagWoord(tijd.slice(0, 10))} om ${uurVan(tijd)}u</h2>
  <table>${tabelKop}<tbody>
  <tr class="samen">${bronCel('samen')}${weerCel(u.weer, nacht)}<td>${gr(u.temp)}</td><td>${mm(u.regen)}</td><td>${getal(u.wind)}</td></tr>
  ${Object.keys(w.bron).filter((id) => typeof w.bron[id].temp[i] === 'number').map((id) => { const b = w.bron[id]; return `<tr>${bronCel(id, BRON[id].wie)}${weerCel(W.soort(b.code[i]), nacht)}<td>${gr(b.temp[i])}</td><td>${mm(b.regen[i])}</td><td>${getal(b.wind[i])}</td></tr>`; }).join('')}</tbody></table><p class="klein">Wind in km/u.</p>`);
}

let widgetCode = null;
async function widgetBlad() {
  openBlad(`<h2 id="bladkop">Widget op je beginscherm</h2>
  <p>De widget draait in de gratis app Scriptable. Eén keer instellen, daarna ververst hij vanzelf.</p>
  <ol class="stappen">
    <li><strong>Installeer Scriptable</strong><a class="knop breed" href="https://apps.apple.com/app/id1405459188" target="_blank" rel="noopener">Openen in de App Store</a></li>
    <li><strong>Kopieer de widget</strong><button type="button" class="knop breed blauw" id="kopieer" data-doe="kopieer" disabled>Laden…</button><p id="kopieermelding" role="status"></p></li>
    <li><strong>Plak hem in Scriptable</strong><p>Tik rechtsboven op <b>+</b>, hou het lege scherm ingedrukt en kies <b>Plak</b>. Tik bovenaan op de naam en maak er <b>Weerwijs</b> van.</p></li>
    <li><strong>Start hem één keer</strong><p>Tik onderaan op het driehoekje en sta je locatie toe. Je ziet de widget. Tik daarna op <b>Done</b>.</p></li>
    <li><strong>Zet hem op je beginscherm</strong><p>Hou een lege plek ingedrukt, tik op <b>Wijzig</b>, <b>Voeg widget toe</b>, zoek <b>Scriptable</b> en kies een grootte. Alleen de grote toont elke bron met naam.</p></li>
    <li><strong>Kies Weerwijs</strong><p>Hou de nieuwe widget ingedrukt, tik op <b>Wijzig widget</b> en kies bij <b>Script</b> voor Weerwijs. Voor een vaste plaats typ je bij <b>Parameter</b> een gemeente.</p></li>
  </ol>`);
  const knop = $('kopieer');
  try {
    const r = widgetCode ? null : await fetch('widget.txt', { cache: 'no-cache' });
    if (r && !r.ok) throw new Error('widget.txt ' + r.status);
    if (r) widgetCode = await r.text(); // vooraf laden: iOS laat kopiëren enkel toe vlak na de tik
    knop.disabled = false; knop.textContent = 'Kopieer de widget';
  } catch { knop.textContent = 'Laden lukte niet'; $('kopieermelding').textContent = 'Kijk of je internet hebt, sluit dit venster en open het opnieuw.'; }
}
async function kopieer() {
  let gelukt = false;
  try { await navigator.clipboard.writeText(widgetCode); gelukt = true; } catch {
    const v = document.createElement('textarea'); v.value = widgetCode; v.readOnly = true; $('blad').append(v); v.select(); v.setSelectionRange(0, widgetCode.length);
    try { gelukt = document.execCommand('copy'); } catch { /* melding hieronder */ } v.remove();
  }
  $('kopieer').textContent = gelukt ? 'Gekopieerd' : 'Kopieer de widget';
  $('kopieermelding').textContent = gelukt ? 'Open nu Scriptable en plak.' : 'Kopiëren lukte niet. Probeer het nog eens.';
}

let gevonden = [];
function plaatsenBlad() {
  openBlad(`<h2 id="bladkop">Plaatsen</h2>
  <form id="zoek" role="search"><label for="zoekveld">Gemeente of stad toevoegen</label><div class="zoekrij"><input id="zoekveld" type="search" autocomplete="off" enterkeyhint="search" placeholder="bv. Leuven"><button class="knop" aria-label="Zoeken">${B.icoon('zoek')}</button></div></form>
  <div id="resultaten" aria-live="polite"></div>
  ${staat.plekken.some((p) => p.hier) ? '' : `<button type="button" class="knop breed" data-doe="hier">${B.icoon('hier')}Mijn locatie gebruiken</button>`}
  ${staat.plekken.length ? `<h3>Jouw plaatsen</h3><ul class="plekken">${staat.plekken.map((p, i) => `<li><div>${p.hier ? `<strong>${esc(p.naam)}</strong><small>volgt je gsm</small>` : `<input data-label="${i}" value="${esc(p.label || '')}" placeholder="${esc(p.naam)}" maxlength="20" aria-label="Eigen naam voor ${esc(p.naam)}"><small>${esc([p.naam, p.streek].filter(Boolean).join(', '))}</small>`}</div><button type="button" class="weg" data-weg="${i}" aria-label="${esc(plekNaam(p))} verwijderen">${B.icoon('kruis')}</button></li>`).join('')}</ul>${staat.plekken.some((p) => !p.hier) ? '<p class="klein">Tik op een naam om hem te veranderen, bijvoorbeeld in Thuis of School.</p>' : ''}` : ''}`);
}
let zoekTimer, zoekBeurt = 0;
async function zoek(tekst) {
  const uit = $('resultaten'), mijn = ++zoekBeurt;
  if (tekst.trim().length < 2) { uit.innerHTML = ''; gevonden = []; return; }
  try {
    const r = await D.zoekPlaats(tekst.trim());
    if (mijn !== zoekBeurt || !uit.isConnected) return;
    gevonden = r;
    uit.innerHTML = r.length ? r.map((p, i) => `<button type="button" class="res" data-res="${i}"><strong>${esc(p.naam)}</strong><small>${esc(p.streek)}</small></button>`).join('') : '<p>Niets gevonden. Kijk de spelling na.</p>';
  } catch { if (mijn === zoekBeurt && uit.isConnected) uit.innerHTML = '<p>Zoeken lukt nu niet. Kijk of je internet hebt.</p>'; }
}
function voegToe(p) {
  const i = staat.plekken.findIndex((x) => (p.hier ? x.hier : !x.hier && sleutel(x) === sleutel(p)));
  if (i >= 0) { Object.assign(staat.plekken[i], p.hier ? p : {}); staat.actief = i; }
  else if (p.hier) { staat.plekken.unshift(p); staat.actief = 0; }
  else { staat.plekken.push(p); staat.actief = staat.plekken.length - 1; }
  bewaarPlekken(); $('blad').close(); staat.tab = 'vandaag'; scrollTo(0, 0); laad();
}
function bewaarPlekken() { doos.schrijf('plekken', staat.plekken); doos.schrijf('actief', staat.actief); }
async function gebruikHier(knop) {
  const oud = knop.innerHTML; knop.disabled = true; knop.textContent = 'Locatie zoeken…';
  try { voegToe({ ...(await D.mijnLocatie()), naam: 'Mijn locatie', hier: true }); } catch (e) {
    knop.disabled = false; knop.innerHTML = oud;
    let m = knop.parentElement.querySelector('.locfout'); if (!m) { m = document.createElement('p'); m.className = 'locfout'; m.setAttribute('role', 'alert'); knop.after(m); }
    m.textContent = e.message;
  }
}

function welkom() {
  $('tabs').hidden = true; kleur('half', false);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), los = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('scherm').innerHTML = `<header class="lucht welkom"><div class="beeld">${B.tafereel('half', false, new Date())}</div>
    <h1>Zes weerberichten, één antwoord</h1><p>Weerwijs legt zes weerdiensten naast elkaar en kijkt na welke bij jou het vaakst klopt.</p>
    ${ios && !los ? `<div class="installeer">${B.icoon('deel')}<p><strong>Zet Weerwijs eerst op je beginscherm.</strong> Tik onderaan op Deel (soms eerst op de drie puntjes), en kies <b>Zet op beginscherm</b>.</p></div>` : ''}
    <button type="button" class="knop geel breed" data-doe="hier">${B.icoon('hier')}Gebruik mijn locatie</button>
    <button type="button" class="knop breed licht" data-doe="plaatsen">${B.icoon('zoek')}Zoek een gemeente</button></header>`;
}

// ---------- bediening ----------
document.addEventListener('click', (e) => {
  if (e.target === $('blad')) { if (e.clientY < $('blad').getBoundingClientRect().top) $('blad').close(); return; }
  const k = e.target.closest('button'); if (!k) return;
  const d = k.dataset;
  if (d.tab) { staat.tab = d.tab; teken(); scrollTo(0, 0); }
  else if (d.plek) { if (+d.plek !== staat.actief) { staat.actief = +d.plek; bewaarPlekken(); laad(); } else if (staat.tab !== 'vandaag') { staat.tab = 'vandaag'; teken(); } }
  else if (d.uur) uurBlad(d.uur);
  else if ('toon' in d) { staat.toon = d.toon || null; const y = scrollY; teken(); scrollTo(0, y); document.querySelector(`[data-toon="${d.toon}"]`)?.focus({ preventScroll: true }); }
  else if (d.onderdeel) { const y = scrollY; staat.onderdeel = d.onderdeel; staat.gekozen = null; teken(); scrollTo(0, y); document.querySelector(`[data-onderdeel="${d.onderdeel}"]`)?.focus({ preventScroll: true }); }
  else if (d.res) voegToe(gevonden[+d.res]);
  else if (d.weg) {
    const i = +d.weg, wasActief = i === staat.actief; doos.weg('weer:' + sleutel(staat.plekken[i])); doos.weg('score:' + sleutel(staat.plekken[i]));
    staat.plekken.splice(i, 1);
    if (i < staat.actief || staat.actief >= staat.plekken.length) staat.actief = Math.max(0, staat.actief - 1);
    bewaarPlekken(); if (!staat.plekken.length) { beurt++; $('blad').close(); welkom(); } else { plaatsenBlad(); if (wasActief) laad(); else teken(); }
  }
  else if (d.doe === 'plaatsen') plaatsenBlad();
  else if (d.doe === 'widget') widgetBlad();
  else if (d.doe === 'kopieer') kopieer();
  else if (d.doe === 'sluit') $('blad').close();
  else if (d.doe === 'vernieuw') { const p = plek(); if (staat.scoreStatus === 'fout') doos.weg('score:' + sleutel(p)); laad(true); }
  else if (d.doe === 'hier') gebruikHier(k);
});
document.addEventListener('input', (e) => { if (e.target.id === 'zoekveld') { clearTimeout(zoekTimer); zoekTimer = setTimeout(() => zoek(e.target.value), 300); } });
document.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(zoekTimer); zoek($('zoekveld').value); });
document.addEventListener('change', (e) => {
  if (e.target.id === 'kiesbron') { staat.gekozen = e.target.value; const y = scrollY; teken(); scrollTo(0, y); $('kiesbron').focus({ preventScroll: true }); }
  else if (e.target.dataset.label) { staat.plekken[+e.target.dataset.label].label = e.target.value.trim(); bewaarPlekken(); teken(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && plek() && Date.now() - (staat.weer?.op || 0) > 15 * 6e4) laad(); });
let breed = innerWidth;
addEventListener('resize', () => { if (innerWidth !== breed) { breed = innerWidth; if (staat.tab === 'bronnen') tekenGrafiek(); } });

if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
laad();
