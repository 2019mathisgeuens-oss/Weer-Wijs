
// ================= de widget zelf =================
// Plaats kiezen: hou de widget ingedrukt, Wijzig widget, en typ een gemeente bij Parameter. Leeg = waar je bent.

const SITE = 'https://2019mathisgeuens-oss.github.io/Weer-Wijs/';
const VELDEN = { temp: 'temperature_2m', voelt: 'apparent_temperature', regen: 'precipitation', code: 'weather_code', wind: 'wind_speed_10m', stoot: 'wind_gusts_10m' };
const KLEUR = ['#5FD0FF', '#FF8A70', '#B9A2FF', '#6FE0A2', '#F59BE0', '#FFFFFF'];
const GEEL = new Color('#FFD60A'), WIT = Color.white(), ZACHT = new Color('#FFFFFF', 0.8);
const LUCHT = { helder: '#1268C9', half: '#1F66B0', bewolkt: '#3D617F', regen: '#164D61', sneeuw: '#3F6891', mist: '#53666C', onweer: '#38305E', nacht: '#14224F' };
const TEKEN = { helder: ['sun.max.fill', 'moon.stars.fill'], half: ['cloud.sun.fill', 'cloud.moon.fill'], bewolkt: ['cloud.fill'], mist: ['cloud.fog.fill'], regen: ['cloud.rain.fill'], sneeuw: ['cloud.snow.fill'], onweer: ['cloud.bolt.rain.fill'] };

const fm = FileManager.local(), kast = fm.joinPath(fm.documentsDirectory(), 'weerwijs.json');
const alles = (() => { try { return JSON.parse(fm.readString(kast)) || {}; } catch (e) { return {}; } })();
const vraag = String(args.widgetParameter || '').trim();
const bewaard = alles[vraag] || {};
const bewaar = () => { alles[vraag] = bewaard; try { fm.writeString(kast, JSON.stringify(alles)); } catch (e) { /* dan zonder geheugen */ } };

async function json(url) {
  const r = new Request(url); r.timeoutInterval = 20;
  const j = await r.loadJSON();
  if (r.response && r.response.statusCode >= 400) throw new Error('fout ' + r.response.statusCode);
  return j;
}
async function zoekPlek() {
  if (vraag) {
    if (bewaard.plek) return bewaard.plek;
    const r = ((await json('https://geocoding-api.open-meteo.com/v1/search?count=1&language=nl&format=json&name=' + encodeURIComponent(vraag))).results || [])[0];
    if (!r) throw new Error(vraag + ' niet gevonden');
    return { naam: r.name, lat: r.latitude, lon: r.longitude };
  }
  try {
    Location.setAccuracyToThreeKilometers();
    const l = await Location.current();
    let naam = 'Hier';
    try { naam = (await Location.reverseGeocode(l.latitude, l.longitude, 'nl'))[0].locality || naam; } catch (e) { /* naam is niet nodig */ }
    return { naam, lat: l.latitude, lon: l.longitude };
  } catch (e) { if (bewaard.plek) return bewaard.plek; throw new Error('Geen locatie'); }
}
const waar = (p) => 'latitude=' + p.lat.toFixed(2) + '&longitude=' + p.lon.toFixed(2) + '&models=' + BRONNEN.map((b) => b.id).join(',');

async function haalWeer(p) {
  const j = await json('https://api.open-meteo.com/v1/forecast?' + waar(p) + '&hourly=' + Object.values(VELDEN).join(',') + '&daily=sunrise,sunset&forecast_days=3&timezone=auto');
  const vs = leesPerBron(j, VELDEN);
  if (!Object.keys(vs.bron).length) throw new Error('Geen voorspelling');
  const dag = (n) => { const k = Object.keys(j.daily || {}).find((x) => x.startsWith(n) && j.daily[x].some(Boolean)); return k ? j.daily[k] : []; };
  return { ...vs, verschil: j.utc_offset_seconds || 0, op: dag('sunrise'), onder: dag('sunset') };
}
/** Zelfde slimme gewichten als in de app: wie hier de voorbije maand beter klopte, telt zwaarder. */
async function haalGewicht(p) {
  const v = { temp: 'temperature_2m_previous_day1', regen: 'precipitation_previous_day1', wind: 'wind_speed_10m_previous_day1' };
  const [j, m] = await Promise.all([json('https://previous-runs-api.open-meteo.com/v1/forecast?' + waar(p) + '&hourly=' + Object.values(v).join(',') + '&past_days=30&forecast_days=1&timezone=GMT'), json(SITE + 'metingen.json')]);
  const verleden = leesPerBron(j, v);
  for (const s of dichtsteStations(m.stations, p).slice(0, 4)) {
    const meting = leesMeting(s, m.begin, verleden.tijden);
    if (meting.temp.filter((x) => x !== null).length > 400) return beoordeel(verleden, meting).gewicht;
  }
  return null;
}

const graden = (x) => (typeof x === 'number' ? (Math.round(x) || 0) + '°' : '–');
const mm = (x) => (x < 0.05 ? 'droog' : x.toFixed(1).replace('.', ',') + ' mm');
function tekst(plek, s, grootte, dik, kleur) {
  const t = plek.addText(String(s)); t.font = dik ? Font.boldSystemFont(grootte) : Font.systemFont(grootte);
  t.textColor = kleur || WIT; t.lineLimit = 1; t.minimumScaleFactor = 0.7; return t;
}
function teken(plek, soort, nacht, grootte) {
  const n = TEKEN[soort] || TEKEN.bewolkt, sym = SFSymbol.named(nacht && n[1] ? n[1] : n[0]);
  if (!sym) return;
  sym.applyFont(Font.systemFont(grootte));
  const i = plek.addImage(sym.image); i.imageSize = new Size(grootte * 1.25, grootte * 1.1); i.tintColor = soort === 'helder' ? GEEL : WIT; i.resizable = true;
}
function lijnen(vs, uren, b, h) {
  const d = new DrawContext(); d.size = new Size(b, h); d.opaque = false; d.respectScreenScale = true;
  const u = uren.slice(0, 13), lo = Math.min(...u.map((x) => x.laag)), hi = Math.max(...u.map((x) => x.hoog)), marge = Math.max(0, (5 - (hi - lo)) / 2);
  const punt = (v, i) => new Point(2 + (i / (u.length - 1)) * (b - 4), 3 + (1 - (v - lo + marge) / (hi - lo + 2 * marge)) * (h - 6));
  const trek = (waarden, kleur, dikte) => {
    const p = new Path(); let pen = false;
    waarden.forEach((v, i) => { if (typeof v !== 'number') { pen = false; return; } if (pen) p.addLine(punt(v, i)); else p.move(punt(v, i)); pen = true; });
    d.addPath(p); d.setStrokeColor(kleur); d.setLineWidth(dikte); d.strokePath();
  };
  BRONNEN.forEach((br, k) => { const r = vs.bron[br.id]; if (r) trek(u.map((x) => r.temp[vs.tijden.indexOf(x.tijd)]), new Color(KLEUR[k], 0.85), 1.5); });
  trek(u.map((x) => x.temp), GEEL, 3.5);
  return d.getImage();
}

function bouw(vs, gewicht, naam, soortWidget) {
  const nu = new Date(Date.now() + vs.verschil * 1000).toISOString().slice(0, 16), alleUren = combineer(vs, gewicht), dagen = perDag(vs, alleUren, gewicht);
  const uren = alleUren.filter((x) => x.tijd.slice(0, 13) >= nu.slice(0, 13)), n = uren[0], vandaag = dagen.find((d) => d.dag === nu.slice(0, 10));
  if (!n || !vandaag) throw new Error('Voorspelling te oud');
  const iz = vs.op.findIndex((x) => x && x.startsWith(nu.slice(0, 10))), nacht = iz >= 0 && (nu < vs.op[iz] || nu >= vs.onder[iz]);
  const komt = uren.slice(0, 12), bui = komt.find((x) => x.kans >= 0.5), meest = Math.max(...komt.map((x) => x.nat));
  const regen = bui ? (bui === n ? 'Regen nu' : 'Regen om ' + +bui.tijd.slice(11, 13) + 'u') : meest ? 'Kans op een bui' : 'Blijft droog';
  const wie = bui ? bui.nat + ' van ' + bui.aantalRegen + ' bronnen' : meest ? meest + ' van ' + n.aantalRegen + ' bronnen' : 'alle bronnen eens';
  const w = new ListWidget();
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);

  if (soortWidget === 'accessoryInline') { w.addText(graden(n.temp) + ' ' + regen.toLowerCase()); return w; }
  if (soortWidget === 'accessoryCircular') { w.addAccessoryWidgetBackground = true; const t = tekst(w, graden(n.temp), 20, true); t.centerAlignText(); const k = tekst(w, graden(vandaag.min) + ' ' + graden(vandaag.max), 10); k.centerAlignText(); return w; }
  if (soortWidget === 'accessoryRectangular') { tekst(w, graden(n.temp) + ' ' + naam, 15, true); tekst(w, regen, 14); tekst(w, wie, 13, false, ZACHT); return w; }

  w.backgroundColor = new Color(nacht ? LUCHT.nacht : LUCHT[n.weer] || LUCHT.bewolkt);
  w.setPadding(14, 16, 14, 16);
  const kop = (plek, metTeken) => { const r = plek.addStack(); r.centerAlignContent(); tekst(r, naam, 15, false, ZACHT); if (metTeken) { r.addSpacer(); teken(r, n.weer, nacht, 20); } tekst(plek, graden(n.temp), 38, true); };
  const voet = (plek) => { tekst(plek, regen, 14, true); tekst(plek, wie, 13, false, ZACHT); };

  if (soortWidget === 'small') { kop(w, true); w.addSpacer(); const i = w.addImage(lijnen(vs, uren, 130, 26)); i.imageSize = new Size(130, 26); w.addSpacer(); voet(w); return w; }

  const boven = w.addStack(); boven.topAlignContent();
  const links = boven.addStack(); links.layoutVertically(); links.size = new Size(116, 0); kop(links, false); links.addSpacer(8); voet(links);
  boven.addSpacer(12);
  const rechts = boven.addStack(); rechts.layoutVertically();
  const r1 = rechts.addStack(); r1.centerAlignContent(); teken(r1, n.weer, nacht, 22); r1.addSpacer(8);
  const uitleg = r1.addStack(); uitleg.layoutVertically(); tekst(uitleg, SOORTNAAM[n.weer] || '', 14, true); tekst(uitleg, graden(vandaag.min) + ' tot ' + graden(vandaag.max), 13, false, ZACHT);
  rechts.addSpacer(8); const beeld = rechts.addImage(lijnen(vs, uren, 170, 52)); beeld.imageSize = new Size(170, 52); rechts.addSpacer(4);
  const as = rechts.addStack(); as.size = new Size(170, 0); [0, 6, 12].forEach((k, i) => { if (i) as.addSpacer(); if (uren[k]) tekst(as, k ? +uren[k].tijd.slice(11, 13) + 'u' : 'nu', 12, false, ZACHT); });
  if (soortWidget === 'medium') return w;

  w.addSpacer(12); tekst(w, 'Vandaag per bron', 15, true); w.addSpacer(6);
  BRONNEN.forEach((br, k) => {
    const b = vandaag.bronnen[br.id]; if (!b) return;
    const r = w.addStack(); r.centerAlignContent(); r.size = new Size(0, 25);
    const vak = r.addStack(); vak.size = new Size(11, 11); vak.cornerRadius = 3; vak.backgroundColor = new Color(KLEUR[k]); r.addSpacer(8);
    const cel = (breed, f) => { const c = r.addStack(); c.size = new Size(breed, 0); c.centerAlignContent(); f(c); };
    cel(104, (c) => { tekst(c, br.naam, 14, true); c.addSpacer(); }); r.addSpacer();
    cel(26, (c) => teken(c, b.weer, false, 15)); r.addSpacer();
    cel(76, (c) => { c.addSpacer(); tekst(c, (Math.round(b.min) || 0) + ' / ' + graden(b.max), 14, true); });
    cel(66, (c) => { c.addSpacer(); tekst(c, mm(b.regen), 14, false, ZACHT); });
  });
  w.addSpacer();
  return w;
}

async function start() {
  const soortWidget = config.widgetFamily || 'large';
  let w;
  try {
    const p = await zoekPlek();
    const zelfde = bewaard.plek && afstandKm(bewaard.plek, p) < 5;
    const gewichtOud = !zelfde || !bewaard.gewichtOp || Date.now() - bewaard.gewichtOp > 12 * 36e5;
    if (!zelfde) { bewaard.weer = null; bewaard.gewicht = null; }
    bewaard.plek = p;
    const [weer, gewicht] = await Promise.all([haalWeer(p).catch((e) => { if (bewaard.weer) return bewaard.weer; throw e; }), gewichtOud ? haalGewicht(p).catch(() => undefined) : undefined]);
    bewaard.weer = weer;
    if (gewicht !== undefined) { bewaard.gewicht = gewicht; bewaard.gewichtOp = Date.now(); }
    bewaar();
    w = bouw(weer, bewaard.gewicht, p.naam, soortWidget);
  } catch (e) {
    w = new ListWidget(); w.backgroundColor = new Color(LUCHT.half); w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
    tekst(w, 'Weerwijs', 15, true); w.addSpacer(4);
    const t = tekst(w, e.message === 'Geen locatie' ? 'Open Scriptable, tik op Weerwijs en sta je locatie toe.' : 'Het weer laadt nu niet. Straks probeert de widget opnieuw. (' + e.message + ')', 13, false, ZACHT); t.lineLimit = 5;
  }
  Script.setWidget(w);
  if (config.runsInApp) await w.presentLarge();
  Script.complete();
}
await start();
