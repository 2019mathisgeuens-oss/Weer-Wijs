// Rekenhart van Weerwijs: geen schermcode, enkel cijfers. Wordt getest in test/weer.test.mjs.

export const BRONNEN = [
  { id: 'ecmwf_ifs', naam: 'ECMWF', wie: 'Europees weercentrum' },
  { id: 'dwd_icon_seamless', naam: 'DWD', wie: 'Duitse weerdienst' },
  { id: 'meteofrance_seamless', naam: 'Météo-France', wie: 'Franse weerdienst' },
  { id: 'knmi_harmonie_arome_europe', naam: 'KNMI', wie: 'Nederlandse weerdienst' },
  { id: 'ukmo_seamless', naam: 'Met Office', wie: 'Britse weerdienst' },
  { id: 'ncep_gfs_seamless', naam: 'NOAA', wie: 'Amerikaanse weerdienst' },
];

export const NAT_UUR = 0.1;     // mm in een uur: vanaf hier noemen we het regen
export const NAT_BLOK = 0.3;    // mm in een dagdeel van 6 uur
export const NAT_DAG = 1;       // mm op een dag

const uurVan = (t) => +t.slice(11, 13);
const isGetal = (x) => typeof x === 'number' && Number.isFinite(x);
const som = (a) => a.reduce((s, x) => s + x, 0);
const gem = (a) => (a.length ? som(a) / a.length : null);
const klem = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// ---------- weertypes ----------

export function soort(code) {
  if (!isGetal(code)) return null;
  if (code <= 1) return 'helder';
  if (code === 2) return 'half';
  if (code === 3) return 'bewolkt';
  if (code === 45 || code === 48) return 'mist';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'sneeuw';
  if (code >= 95) return 'onweer';
  if (code >= 51) return 'regen';
  return 'bewolkt';
}
export const SOORTNAAM = {
  helder: 'Helder', half: 'Half bewolkt', bewolkt: 'Bewolkt', mist: 'Mist',
  regen: 'Regen', sneeuw: 'Sneeuw', onweer: 'Onweer',
};
const isIJzel = (c) => [56, 57, 66, 67].includes(c);

// ---------- inlezen ----------

/** Zet het antwoord van Open-Meteo (meerdere modellen) om naar reeksen per bron. */
export function leesPerBron(json, velden, bronnen = BRONNEN) {
  const h = json.hourly || {};
  const uit = {};
  for (const b of bronnen) {
    const r = {};
    for (const [kort, veld] of Object.entries(velden)) {
      const reeks = h[`${veld}_${b.id}`] ?? (bronnen.length === 1 ? h[veld] : undefined);
      r[kort] = Array.isArray(reeks) ? reeks : new Array((h.time || []).length).fill(null);
    }
    if (r[Object.keys(velden)[0]].some(isGetal)) uit[b.id] = r;
  }
  return { tijden: h.time || [], bron: uit };
}

// ---------- hoe goed klopte elke bron? ----------

const punten = {
  temp: (fout) => klem(100 - 20 * fout, 0, 100),
  wind: (fout) => klem(100 - 5 * fout, 0, 100),
  regen: (juist) => klem(100 * juist, 0, 100),
};
const DEEL = { temp: 0.4, regen: 0.4, wind: 0.2 };

export function totaal(p) {
  let s = 0, d = 0;
  for (const k of Object.keys(DEEL)) if (isGetal(p[k])) { s += p[k] * DEEL[k]; d += DEEL[k]; }
  return d ? s / d : null;
}

/** Fouten per dag: zo kunnen we later een dag weglaten bij het bepalen van de gewichten. */
function foutenPerDag(tijden, reeks, meting) {
  const dagen = new Map();
  const vak = (dag) => {
    if (!dagen.has(dag)) dagen.set(dag, { temp: [0, 0], wind: [0, 0], regen: [0, 0] });
    return dagen.get(dag);
  };
  const blok = new Map();
  tijden.forEach((t, i) => {
    const dag = t.slice(0, 10), v = vak(dag);
    for (const k of ['temp', 'wind']) {
      if (isGetal(reeks[k]?.[i]) && isGetal(meting[k]?.[i])) {
        v[k][0] += Math.abs(reeks[k][i] - meting[k][i]); v[k][1]++;
      }
    }
    if (isGetal(reeks.regen?.[i]) && isGetal(meting.regen?.[i])) {
      const b = `${dag}/${Math.floor(+t.slice(11, 13) / 6)}`;
      const x = blok.get(b) || [0, 0, 0];
      x[0] += reeks.regen[i]; x[1] += meting.regen[i]; x[2]++;
      blok.set(b, x);
    }
  });
  for (const [b, [vs, ms, n]] of blok) {
    if (n < 6) continue;
    const v = vak(b.slice(0, 10));
    v.regen[0] += (vs >= NAT_BLOK) === (ms >= NAT_BLOK) ? 0 : 1; v.regen[1]++;
  }
  return dagen;
}

const MIN = { temp: 48, wind: 48, regen: 8 };
function vatSamen(dagen, zonder) {
  const t = { temp: [0, 0], wind: [0, 0], regen: [0, 0] };
  for (const [dag, v] of dagen) if (dag !== zonder) for (const k in t) { t[k][0] += v[k][0]; t[k][1] += v[k][1]; }
  const f = {};
  for (const k in t) f[k] = t[k][1] >= MIN[k] ? t[k][0] / t[k][1] : null;
  return f;
}
function naarScore(f) {
  const p = {
    temp: f.temp === null ? null : punten.temp(f.temp),
    regen: f.regen === null ? null : punten.regen(1 - f.regen),
    wind: f.wind === null ? null : punten.wind(f.wind),
  };
  return { fout: f, punten: { ...p, totaal: totaal(p) } };
}

const BODEM = { temp: 0.3, wind: 1, regen: 0.04 };
/** Gewicht per bron en per onderdeel: hoe kleiner de fout, hoe zwaarder. Onbekend = gemiddeld gewicht. */
export function gewichten(fouten) {
  const uit = {};
  for (const k of ['temp', 'regen', 'wind']) {
    const w = {};
    for (const id in fouten) if (isGetal(fouten[id]?.[k])) w[id] = 1 / Math.max(fouten[id][k], BODEM[k]) ** 2;
    const m = gem(Object.values(w));
    uit[k] = {};
    for (const id in fouten) uit[k][id] = m ? (w[id] ?? m) / m : 1;
  }
  return uit;
}

function gewogen(ids, waarde, w) {
  let s = 0, d = 0;
  for (const id of ids) { const x = waarde(id); if (isGetal(x)) { s += x * (w?.[id] ?? 1); d += w?.[id] ?? 1; } }
  return d ? s / d : null;
}

/**
 * Vergelijkt oude voorspellingen (1 dag vooraf) met wat er echt gemeten is.
 * `verleden` = {tijden, bron}, `meting` = {temp, regen, wind} op dezelfde tijden.
 */
export function beoordeel(verleden, meting) {
  const ids = Object.keys(verleden.bron);
  const perDag = {}, scores = {}, fouten = {};
  for (const id of ids) {
    perDag[id] = foutenPerDag(verleden.tijden, verleden.bron[id], meting);
    fouten[id] = vatSamen(perDag[id]);
    scores[id] = naarScore(fouten[id]);
  }
  // Het slimme gemiddelde eerlijk testen: de gewichten van een dag komen enkel uit de andere dagen.
  const mix = { temp: [], regen: [], wind: [] };
  let dag = null, w = null;
  verleden.tijden.forEach((t, i) => {
    if (t.slice(0, 10) !== dag) {
      dag = t.slice(0, 10);
      const f = {};
      for (const id of ids) f[id] = vatSamen(perDag[id], dag);
      w = gewichten(f);
    }
    for (const k in mix) mix[k].push(gewogen(ids, (id) => verleden.bron[id][k][i], w[k]));
  });
  scores.samen = naarScore(vatSamen(foutenPerDag(verleden.tijden, mix, meting)));
  const dagen = new Set(verleden.tijden.filter((_, i) => isGetal(meting.temp?.[i]) || isGetal(meting.regen?.[i])).map((t) => t.slice(0, 10)));
  return { scores, gewicht: gewichten(fouten), mix, dagen: dagen.size };
}

/** Bronnen van best naar slechtst voor een onderdeel ('totaal', 'temp', 'regen', 'wind'). */
export function rangorde(scores, onderdeel = 'totaal', metSamen = false) {
  return Object.keys(scores)
    .filter((id) => (metSamen || id !== 'samen') && isGetal(scores[id].punten[onderdeel]))
    .sort((a, b) => scores[b].punten[onderdeel] - scores[a].punten[onderdeel]);
}

/** Dagcijfers voor de grafiek voorspeld/gemeten. */
export function perDagReeks(tijden, reeks, onderdeel) {
  const d = new Map();
  tijden.forEach((t, i) => { if (isGetal(reeks?.[i])) { const k = t.slice(0, 10); (d.get(k) || d.set(k, []).get(k)).push(reeks[i]); } });
  const uit = {};
  for (const [k, a] of d) if (a.length >= 20) uit[k] = onderdeel === 'temp' ? Math.max(...a) : onderdeel === 'regen' ? som(a) : gem(a);
  return uit;
}

// ---------- combineren ----------

function stem(ids, codeVan, w) {
  const t = {};
  for (const id of ids) { const s = soort(codeVan(id)); if (s) t[s] = (t[s] || 0) + (w?.[id] ?? 1); }
  return Object.entries(t).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function combineer(vs, gewicht) {
  const ids = Object.keys(vs.bron);
  return vs.tijden.map((tijd, i) => {
    const v = (k) => (id) => vs.bron[id][k][i];
    const temps = ids.map(v('temp')).filter(isGetal);
    const regens = ids.map(v('regen')).filter(isGetal);
    const nat = regens.filter((x) => x >= NAT_UUR).length;
    const kans = gewogen(ids, (id) => { const x = v('regen')(id); return isGetal(x) ? +(x >= NAT_UUR) : null; }, gewicht?.regen);
    let weer = stem(ids, v('code'), gewicht?.regen);
    // Het icoon mag de regenstemming niet tegenspreken.
    if (kans !== null && kans >= 0.5 && !['regen', 'sneeuw', 'onweer'].includes(weer)) {
      weer = stem(ids.filter((id) => ['regen', 'sneeuw', 'onweer'].includes(soort(v('code')(id)))), v('code'), gewicht?.regen) || 'regen';
    } else if (kans !== null && kans < 0.5 && ['regen', 'onweer'].includes(weer)) {
      weer = stem(ids.filter((id) => !['regen', 'onweer'].includes(soort(v('code')(id)))), v('code'), gewicht?.regen) || 'bewolkt';
    }
    return {
      tijd, weer, kans, nat, aantal: temps.length, aantalRegen: regens.length,
      temp: gewogen(ids, v('temp'), gewicht?.temp),
      voelt: gewogen(ids, v('voelt'), gewicht?.temp),
      laag: temps.length ? Math.min(...temps) : null,
      hoog: temps.length ? Math.max(...temps) : null,
      regen: gewogen(ids, v('regen'), gewicht?.regen),
      wind: gewogen(ids, v('wind'), gewicht?.wind),
      stoot: gewogen(ids, v('stoot'), gewicht?.wind),
    };
  }).filter((u) => u.temp !== null);
}

// ---------- per dag ----------

export function zekerheid(maxen, natFracties) {
  const spreiding = maxen.length > 1 ? Math.max(...maxen) - Math.min(...maxen) : 0;
  const eens = Math.abs(2 * natFracties - 1);
  const score = klem(100 - klem(spreiding * 8, 0, 60) - (1 - eens) * 40 - (maxen.length < 4 ? 10 : 0), 0, 100);
  const niveau = score >= 72 ? 3 : score >= 48 ? 2 : 1;
  const tempOnzeker = spreiding >= 4, regenOnzeker = eens < 0.4;
  const reden = tempOnzeker && regenOnzeker ? 'De bronnen spreken elkaar tegen over temperatuur en regen.'
    : regenOnzeker ? 'De bronnen zijn het niet eens of het gaat regenen.'
    : tempOnzeker ? `De maximumtemperatuur verschilt ${Math.round(spreiding)}° tussen de bronnen.`
    : niveau === 3 ? 'De bronnen zijn het eens.' : 'De bronnen verschillen een beetje.';
  return { score, niveau, woord: ['', 'Onzeker', 'Vrij zeker', 'Zeker'][niveau], reden };
}

/** Het weer dat een dag het best samenvat: het vaakst voorkomende natte of droge type. */
function dagWeer(soorten, nat) {
  const telling = {};
  for (const x of soorten) if (x) telling[x] = (telling[x] || 0) + 1;
  const lijst = nat ? ['sneeuw', 'onweer', 'regen'] : ['helder', 'half', 'bewolkt', 'mist'];
  return Object.entries(telling).filter(([k]) => lijst.includes(k)).sort((a, b) => b[1] - a[1])[0]?.[0] || (nat ? 'regen' : 'bewolkt');
}

export function perDag(vs, uren, gewicht) {
  const dagen = [...new Set(vs.tijden.map((t) => t.slice(0, 10)))];
  return dagen.map((dag) => {
    const idx = vs.tijden.flatMap((t, i) => (t.startsWith(dag) ? [i] : []));
    const bronnen = {};
    for (const id in vs.bron) {
      const b = vs.bron[id];
      const pak = (k) => idx.map((i) => b[k][i]).filter(isGetal);
      const t = pak('temp');
      if (t.length < 20) continue; // halve dagen niet meetellen
      const codes = pak('code'), s = pak('stoot');
      bronnen[id] = {
        min: Math.min(...t), max: Math.max(...t), regen: som(pak('regen')),
        wind: pak('wind').length ? Math.max(...pak('wind')) : null, stoot: s.length ? Math.max(...s) : null,
        onweer: codes.some((c) => c >= 95), sneeuw: codes.some((c) => soort(c) === 'sneeuw'), ijzel: codes.some(isIJzel),
      };
    }
    const ids = Object.keys(bronnen);
    if (!ids.length) return null;
    const opDag = idx.filter((i) => uurVan(vs.tijden[i]) >= 7 && uurVan(vs.tijden[i]) <= 21);
    for (const id of ids) bronnen[id].weer = dagWeer(opDag.map((i) => soort(vs.bron[id].code[i])), bronnen[id].regen >= NAT_DAG);
    const v = (k) => (id) => bronnen[id][k];
    const nat = ids.filter((id) => bronnen[id].regen >= NAT_DAG).length;
    const weer = dagWeer(uren.filter((u) => u.tijd.startsWith(dag) && uurVan(u.tijd) >= 7 && uurVan(u.tijd) <= 21).map((u) => u.weer), nat / ids.length >= 0.5);
    return {
      dag, bronnen, nat, aantal: ids.length, weer,
      min: gewogen(ids, v('min'), gewicht?.temp), max: gewogen(ids, v('max'), gewicht?.temp),
      regen: gewogen(ids, v('regen'), gewicht?.regen),
      wind: gewogen(ids, v('wind'), gewicht?.wind), stoot: gewogen(ids, v('stoot'), gewicht?.wind),
      zeker: zekerheid(ids.map(v('max')), nat / ids.length),
    };
  }).filter(Boolean);
}

// ---------- waarschuwingen ----------

export function waarschuwingen(dagen) {
  const uit = [];
  for (const d of dagen) {
    const ids = Object.keys(d.bronnen), n = ids.length;
    const tel = (f) => ids.filter((id) => f(d.bronnen[id])).length;
    const voeg = (type, titel, tekst, aantal, ernst = 1, mate = aantal) => uit.push({ dag: d.dag, type, titel, tekst, aantal, van: n, ernst, mate });
    if (d.stoot >= 80) voeg('wind', 'Zware windstoten', `Tot ongeveer ${Math.round(d.stoot)} km/u. Zet losse spullen binnen.`, tel((b) => b.stoot >= 75), 2, d.stoot);
    else if (d.stoot >= 60) voeg('wind', 'Stevige wind', `Windstoten tot ongeveer ${Math.round(d.stoot)} km/u.`, tel((b) => b.stoot >= 55), 1, d.stoot);
    if (d.regen >= 20) voeg('regen', 'Veel regen', `Ongeveer ${Math.round(d.regen)} mm op één dag.`, tel((b) => b.regen >= 15), d.regen >= 35 ? 2 : 1, d.regen);
    if (d.max >= 30) voeg('hitte', 'Hitte', `Tot ongeveer ${Math.round(d.max)}°. Drink genoeg en zoek de schaduw op.`, tel((b) => b.max >= 29), d.max >= 33 ? 2 : 1, d.max);
    if (d.min <= -5) voeg('vorst', 'Strenge vorst', `Tot ongeveer ${Math.round(d.min)}°.`, tel((b) => b.min <= -4), 2, -d.min);
    else if (d.min <= 0) voeg('vorst', 'Vorst', `Minimum rond ${Math.round(d.min) || 0}°. Let op voor gladde plekken.`, tel((b) => b.min <= 0.5), 1, -d.min);
    const half = Math.max(2, n / 3);
    if (tel((b) => b.ijzel) >= half) voeg('vorst', 'Kans op ijzel', 'Regen kan op de grond bevriezen.', tel((b) => b.ijzel), 2);
    if (tel((b) => b.sneeuw) >= half) voeg('sneeuw', 'Kans op sneeuw', 'Hou rekening met vertraging onderweg.', tel((b) => b.sneeuw));
    if (tel((b) => b.onweer) >= half) voeg('onweer', 'Kans op onweer', 'Schuil niet onder bomen.', tel((b) => b.onweer));
  }
  return uit;
}

// ---------- advies ----------

const u = (n) => `${n}u`;

/** Zelfde waarschuwing op meerdere dagen wordt één melding, met de tekst van de ergste dag. */
export function bundel(lijst) {
  const uit = [];
  for (const w of lijst) {
    const b = uit.find((x) => x.type === w.type && x.titel === w.titel);
    if (!b) uit.push({ ...w, dagen: [w.dag] });
    else { b.dagen.push(w.dag); if (w.mate > b.mate) Object.assign(b, { mate: w.mate, tekst: w.tekst, aantal: w.aantal, van: w.van }); }
  }
  return uit.sort((a, b) => b.ernst - a.ernst);
}

/** Aaneengesloten stukken waar `f` waar is: [[start, einde], ...] in uren (einde niet inbegrepen). */
export function stukken(uren, f) {
  const uit = [];
  uren.forEach((x, i) => {
    if (!f(x)) return;
    const vorig = uit[uit.length - 1];
    if (vorig && vorig[2] === i - 1) { vorig[1] = uurVan(x.tijd) + 1; vorig[2] = i; } else uit.push([uurVan(x.tijd), uurVan(x.tijd) + 1, i]);
  });
  return uit.map(([a, b]) => [a, b]);
}

export function kledij(voelt) {
  if (voelt < 0) return 'Dikke winterjas, muts en handschoenen';
  if (voelt < 8) return 'Winterjas aan';
  if (voelt < 14) return 'Neem een jas mee';
  if (voelt < 19) return 'Een trui of dunne jas volstaat';
  if (voelt < 25) return 'T-shirtweer';
  return 'Luchtige kledij';
}

/** `uren` = de uren waarover het advies gaat (rest van vandaag, of morgen). */
export function advies(uren, uv = {}) {
  const dagUren = uren.filter((x) => uurVan(x.tijd) >= 7 && uurVan(x.tijd) <= 22);
  if (!dagUren.length) return [];
  const uit = [];
  const nat = stukken(dagUren, (x) => x.kans >= 0.5 && x.regen >= NAT_UUR);
  const stoot = Math.max(...dagUren.map((x) => x.stoot ?? 0));
  if (nat.length) {
    const lijst = nat.slice(0, 2).map(([a, b]) => (b - a === 1 ? `rond ${u(a)}` : `van ${u(a)} tot ${u(b)}`)).join(' en ');
    const totaalNat = nat.reduce((s, [a, b]) => s + b - a, 0);
    const wanneer = totaalNat >= dagUren.length * 0.7 && dagUren.length > 4 ? 'bijna de hele tijd' : lijst + (nat.length > 2 ? ', en later nog' : '');
    uit.push({ icoon: 'paraplu', kop: stoot >= 50 ? 'Neem een regenjas mee' : 'Neem een paraplu mee', tekst: `Regen ${wanneer}${stoot >= 50 ? ', met te veel wind voor een paraplu' : ''}.` });
  } else {
    const kans = dagUren.filter((x) => x.nat > 0).sort((a, b) => b.kans - a.kans)[0];
    uit.push(kans
      ? { icoon: 'paraplu', kop: 'Waarschijnlijk droog', tekst: `${kans.nat} van ${kans.aantalRegen} bronnen ${kans.nat === 1 ? 'ziet' : 'zien'} een bui rond ${u(uurVan(kans.tijd))}.` }
      : { icoon: 'droog', kop: 'Geen paraplu nodig', tekst: 'Alle bronnen houden het droog.' });
  }
  const voelt = dagUren.map((x) => x.voelt ?? x.temp);
  const laag = Math.min(...voelt), hoog = Math.max(...voelt);
  uit.push({ icoon: 'jas', kop: kledij((laag + hoog) / 2), tekst: Math.round(laag) === Math.round(hoog) ? `Het voelt als ${Math.round(laag)}°.` : `Het voelt als ${Math.round(laag)}° tot ${Math.round(hoog)}°.` });

  const buiten = uren.filter((x) => uurVan(x.tijd) >= 8 && uurVan(x.tijd) <= 20);
  let best = null;
  for (let i = 0; i + 3 <= buiten.length; i++) {
    const s = buiten.slice(i, i + 3);
    const straf = som(s.map((x) => x.kans * 30 + Math.min(x.regen, 3) * 10 + Math.abs((x.voelt ?? x.temp) - 20) + (x.wind ?? 0) / 4));
    if (!best || straf < best.straf - 0.5) best = { straf, van: uurVan(s[0].tijd), droog: s.every((x) => x.kans < 0.4) };
  }
  if (best?.droog) uit.push({ icoon: 'buiten', kop: `Naar buiten: ${u(best.van)} tot ${u(best.van + 3)}`, tekst: 'Beste moment om te fietsen, te wandelen of te sporten.' });
  else if (best) uit.push({ icoon: 'buiten', kop: 'Liever binnen vandaag', tekst: 'Er is geen droog moment van drie uur te vinden.' });

  const zon = stukken(uren, (x) => (uv[x.tijd] ?? 0) >= 3);
  if (zon.length) {
    const top = Math.round(Math.max(...uren.map((x) => uv[x.tijd] ?? 0)));
    uit.push({ icoon: 'zon', kop: 'Smeer je in', tekst: `Sterke zon van ${u(zon[0][0])} tot ${u(zon[zon.length - 1][1])}, UV tot ${top}.` });
  }
  return uit;
}

// ---------- lucht, uv, maan ----------

export function luchtWoord(aqi) {
  if (!isGetal(aqi)) return null;
  return aqi <= 20 ? 'Goed' : aqi <= 40 ? 'Redelijk' : aqi <= 60 ? 'Matig' : aqi <= 80 ? 'Slecht' : aqi <= 100 ? 'Heel slecht' : 'Extreem slecht';
}
export function uvWoord(x) {
  if (!isGetal(x)) return null;
  const r = Math.round(x);
  return r < 3 ? 'Laag' : r < 6 ? 'Matig' : r < 8 ? 'Hoog' : r < 11 ? 'Zeer hoog' : 'Extreem';
}
/** Maanfase 0..1 (0 = nieuwe maan, 0.5 = volle maan). */
export function maan(datum) {
  const f = (((datum.getTime() / 86400000 - 10962.7597) / 29.530588853) % 1 + 1) % 1; // nieuwe maan op 6 jan 2000, 18:14 UTC
  const namen = ['Nieuwe maan', 'Wassende sikkel', 'Eerste kwartier', 'Wassende maan', 'Volle maan', 'Afnemende maan', 'Laatste kwartier', 'Afnemende sikkel'];
  return { fase: f, licht: (1 - Math.cos(2 * Math.PI * f)) / 2, naam: namen[Math.round(f * 8) % 8] };
}

// ---------- meetstations ----------

export function afstandKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export function dichtsteStations(stations, plek, maxKm = 50) {
  return stations.map((s) => ({ ...s, km: afstandKm(plek, s) })).filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km);
}
/** Uurwaarden van een station (vanaf `begin`, alles in UTC) op de tijden van de voorspelling leggen. */
export function leesMeting(station, begin, tijden) {
  const b = Date.parse(begin + 'Z');
  const pak = (k) => tijden.map((t) => { const x = station[k][Math.round((Date.parse(t + 'Z') - b) / 36e5)]; return isGetal(x) ? x : null; });
  return { temp: pak('temp'), regen: pak('regen'), wind: pak('wind') };
}
