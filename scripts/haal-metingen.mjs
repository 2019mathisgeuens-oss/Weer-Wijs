// Haalt de echte metingen van de KMI-weerstations op en schrijft ze klein weg naast de app.
// Nodig omdat het KMI geen rechtstreekse toegang vanuit een webapp toelaat. Gebruik: node scripts/haal-metingen.mjs <map>
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const KMI = 'https://opendata.meteo.be/service/aws/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json';
const DAGEN = 31, UUR = 36e5;
const NAAM = { UCCLE: 'Ukkel' };
const netjes = (s) => NAAM[s] || String(s).toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const rond = (x, n = 1) => (typeof x === 'number' && Number.isFinite(x) ? +x.toFixed(n) : null);
const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';

async function haal(vraag, pogingen = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(KMI + vraag, { signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error(`KMI gaf fout ${r.status}`);
      return (await r.json()).features;
    } catch (e) {
      if (i >= pogingen) throw e;
      await new Promise((k) => setTimeout(k, 5000 * i));
    }
  }
}

export async function metingen(nu = Date.now()) {
  const begin = Math.floor(nu / 864e5) * 864e5 - DAGEN * 864e5, n = Math.floor((nu - begin) / UUR) + 1;
  const filter = (ms) => `&cql_filter=${encodeURIComponent(`timestamp >= ${iso(ms)}`)}`;
  const [plaatsen, uren, vers] = [
    await haal('&typeNames=aws:aws_station'),
    await haal(`&typeNames=aws:aws_1hour&count=50000&propertyName=code,timestamp,temp_dry_shelter_avg,precip_quantity,wind_speed_10m${filter(begin)}`),
    await haal(`&typeNames=aws:aws_10min&count=5000&propertyName=code,timestamp,temp_dry_shelter_avg${filter(nu - 3 * UUR)}`),
  ];
  const stations = plaatsen.filter((f) => !f.properties.date_end).map((f) => {
    // De dienst geeft [breedte, lengte] of andersom; in België is de breedte altijd de grootste.
    const [a, b] = f.geometry.coordinates;
    return { code: f.properties.code, naam: netjes(f.properties.name), lat: rond(Math.max(a, b), 3), lon: rond(Math.min(a, b), 3), nu: null, temp: Array(n).fill(null), regen: Array(n).fill(null), wind: Array(n).fill(null) };
  });
  const op = new Map(stations.map((s) => [s.code, s]));
  for (const { properties: p } of uren) {
    const s = op.get(p.code), i = Math.round((Date.parse(p.timestamp) - begin) / UUR);
    if (!s || i < 0 || i >= n) continue;
    s.temp[i] = rond(p.temp_dry_shelter_avg); s.regen[i] = rond(p.precip_quantity, 2); s.wind[i] = rond(p.wind_speed_10m === null ? null : p.wind_speed_10m * 3.6);
  }
  for (const { properties: p } of vers) {
    const s = op.get(p.code), t = rond(p.temp_dry_shelter_avg), ms = Date.parse(p.timestamp);
    if (s && t !== null && (!s.nu || ms > s.nu[0])) s.nu = [ms, t];
  }
  const bruikbaar = stations.filter((s) => s.temp.some((x) => x !== null));
  if (!bruikbaar.length) throw new Error('Geen enkel station gaf metingen');
  return { op: nu, begin: iso(begin).slice(0, 16), stations: bruikbaar };
}

if (process.argv[2]) {
  const m = await metingen();
  await writeFile(join(process.argv[2], 'metingen.json'), JSON.stringify(m));
  console.log(`${m.stations.length} stations vanaf ${m.begin}`);
}
