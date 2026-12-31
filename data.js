// Alles wat van het internet komt. Geen sleutels, geen account: de app praat rechtstreeks met open weerdata.
import { BRONNEN, leesPerBron, leesMeting, dichtsteStations } from './weer.js';

const MODELLEN = BRONNEN.map((b) => b.id).join(',');
export const VELDEN = {
  temp: 'temperature_2m', voelt: 'apparent_temperature', regen: 'precipitation', code: 'weather_code',
  wind: 'wind_speed_10m', stoot: 'wind_gusts_10m',
};

async function json(url, ms = 15000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw Object.assign(new Error(`${new URL(url).hostname} gaf fout ${r.status}`), { status: r.status });
  return r.json();
}
// Plaats afronden op ongeveer 1 km: genoeg voor het weer, en we sturen je exacte adres nergens heen.
const plekVan = (p) => `latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}`;

export async function haalVoorspelling(p) {
  const j = await json(`https://api.open-meteo.com/v1/forecast?${plekVan(p)}&hourly=${Object.values(VELDEN).join(',')}&daily=sunrise,sunset&models=${MODELLEN}&forecast_days=7&timezone=auto`);
  const vs = leesPerBron(j, VELDEN);
  if (!Object.keys(vs.bron).length) throw new Error('Geen enkele bron gaf een voorspelling voor deze plaats');
  const dagveld = (naam) => { const k = Object.keys(j.daily || {}).find((x) => x.startsWith(naam) && j.daily[x]?.some(Boolean)); return k ? j.daily[k] : []; };
  return { ...vs, zone: j.timezone, verschil: j.utc_offset_seconds || 0, zonop: dagveld('sunrise'), zononder: dagveld('sunset') };
}

export async function haalLucht(p) {
  const j = await json(`https://air-quality-api.open-meteo.com/v1/air-quality?${plekVan(p)}&hourly=european_aqi,uv_index&forecast_days=3&timezone=auto`);
  const uv = {}, aqi = {};
  j.hourly.time.forEach((t, i) => { uv[t] = j.hourly.uv_index[i]; aqi[t] = j.hourly.european_aqi[i]; });
  return { uv, aqi };
}

// De KMI-metingen staan klaar naast de app; een taak op de website ververst ze elk uur (scripts/haal-metingen.mjs).
async function kmi() {
  const r = await fetch('metingen.json', { cache: 'no-cache', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('De KMI-metingen zijn niet beschikbaar');
  return r.json();
}
let bewaard;
async function inDeBuurt(p) {
  if (!bewaard || Date.now() - bewaard.om > 6e5) bewaard = { om: Date.now(), m: await kmi() };
  return { begin: bewaard.m.begin, stations: dichtsteStations(bewaard.m.stations, p) };
}

/** Wat mat het dichtstbijzijnde station het laatst? Ouder dan 3 uur tonen we niet. */
export async function haalNu(p) {
  const s = (await inDeBuurt(p)).stations.find((x) => x.nu && Date.now() - x.nu[0] < 3 * 36e5);
  return s ? { station: s, tijd: s.nu[0], temp: s.nu[1] } : null;
}

/** De voorspellingen van telkens 1 dag vooraf, en wat er daarna echt gemeten is. */
export async function haalVerleden(p, dagen = 30) {
  const velden = { temp: 'temperature_2m_previous_day1', regen: 'precipitation_previous_day1', wind: 'wind_speed_10m_previous_day1' };
  const j = await json(`https://previous-runs-api.open-meteo.com/v1/forecast?${plekVan(p)}&hourly=${Object.values(velden).join(',')}&models=${MODELLEN}&past_days=${dagen}&forecast_days=1&timezone=GMT`, 30000);
  const verleden = leesPerBron(j, velden);
  const nu = new Date().toISOString().slice(0, 16);
  const n = verleden.tijden.filter((t) => t <= nu).length;
  verleden.tijden = verleden.tijden.slice(0, n);
  for (const b of Object.values(verleden.bron)) for (const k in b) b[k] = b[k].slice(0, n);

  const buurt = await inDeBuurt(p).catch(() => null); // zonder KMI volgt hieronder het alternatief
  for (const s of buurt?.stations.slice(0, 4) || []) {
    const m = leesMeting(s, buurt.begin, verleden.tijden);
    if (m.temp.filter((x) => x !== null).length > n * 0.6) return { verleden, meting: m, maat: { soort: 'station', naam: s.naam, km: Math.round(s.km) } };
  }
  const van = verleden.tijden[0].slice(0, 10), tot = verleden.tijden[n - 1].slice(0, 10);
  const a = await json(`https://archive-api.open-meteo.com/v1/archive?${plekVan(p)}&start_date=${van}&end_date=${tot}&hourly=temperature_2m,precipitation,wind_speed_10m&models=era5_seamless&timezone=GMT`, 30000);
  const op = new Map(a.hourly.time.map((t, i) => [t, i]));
  const pak = (r) => verleden.tijden.map((t) => (op.has(t) ? r[op.get(t)] : null));
  return { verleden, meting: { temp: pak(a.hourly.temperature_2m), regen: pak(a.hourly.precipitation), wind: pak(a.hourly.wind_speed_10m) }, maat: { soort: 'archief' } };
}

export async function zoekPlaats(tekst) {
  const j = await json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(tekst)}&count=8&language=nl&format=json`);
  return (j.results || []).map((r) => ({ naam: r.name, streek: [...new Set([r.admin2 || r.admin1, r.country])].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}

export function mijnLocatie() {
  return new Promise((goed, fout) => {
    if (!navigator.geolocation) return fout(new Error('Je gsm geeft geen locatie door.'));
    navigator.geolocation.getCurrentPosition(
      (x) => goed({ lat: +x.coords.latitude.toFixed(2), lon: +x.coords.longitude.toFixed(2) }),
      (e) => fout(new Error(e.code === 1 ? 'Weerwijs mag je locatie niet zien. Zoek je gemeente hieronder, of sta locatie toe bij Instellingen, Privacy, Locatievoorzieningen, Safari-websites.' : 'Je locatie werd niet gevonden. Zoek je gemeente hieronder.')),
      { timeout: 12000, maximumAge: 600000 },
    );
  });
}
