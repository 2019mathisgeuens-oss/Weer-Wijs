// Verzonnen weerdata voor de schermtest: elke bron krijgt een eigen, vaste afwijking.
const pad = (n) => String(n).padStart(2, '0');
const fout = { ecmwf_ifs: 0.5, dwd_icon_seamless: -0.8, meteofrance_seamless: 1.4, knmi_harmonie_arome_europe: 0.35, ukmo_seamless: -1.6, ncep_gfs_seamless: 2.6 };
const ids = Object.keys(fout);
const iso = (ms) => new Date(ms).toISOString().slice(0, 16);
function maak({ basis = 9, bui = true, zone = 3600, storm = false, uur: start } = {}) {
  const echtNu = Date.now(), nu = () => (start ? Date.parse(start) : echtNu);
  const uur = 36e5, dag0 = Math.floor((nu() + zone * 1000) / 864e5) * 864e5;
  const echt = (ms) => basis + 4 * Math.sin((ms / uur - 9) * Math.PI / 12) + 3 * Math.sin(ms / uur / 60);
  const nat = (ms) => { const h = ms / uur; return bui && Math.sin(h / 9) + Math.sin(h / 31) > 1.05 ? 0.9 : 0; };
  const wind = (ms) => 16 + 8 * Math.sin(ms / uur / 17) + (storm ? 35 : 0);
  const ruis = (k, h) => Math.sin(h * 1.7 + k * 9) * 0.6;
  return (url) => {
    const u = new URL(url), h = u.hostname, q = u.searchParams;
    if (h === 'api.open-meteo.com') {
      const t = Array.from({ length: 168 }, (_, i) => dag0 + i * uur), hourly = { time: t.map(iso) };
      ids.forEach((id, k) => {
        const eind = id.startsWith('knmi') ? 60 : id.startsWith('meteo') ? 96 : 168, m = (f) => t.map((ms, i) => (i < eind ? f(ms, i) : null));
        const T = (ms, i) => +(echt(ms) + fout[id] * (1 + i / 50) + ruis(k, i)).toFixed(1), R = (ms, i) => +(nat(ms + (k - 2) * uur * (1 + i / 40)) * (0.5 + k / 5)).toFixed(1);
        hourly[`temperature_2m_${id}`] = m(T); hourly[`apparent_temperature_${id}`] = m((a, i) => T(a, i) - 2);
        hourly[`precipitation_${id}`] = m(R); hourly[`weather_code_${id}`] = m((a, i) => (R(a, i) > 0 ? (basis < -1 ? 73 : 61) : [1, 2, 3, 2, 3, 1][(k + Math.floor(i / 5)) % 6]));
        hourly[`wind_speed_10m_${id}`] = m((a) => wind(a) + k); hourly[`wind_gusts_10m_${id}`] = m((a) => (wind(a) + k) * 1.7);
      });
      const d = Array.from({ length: 7 }, (_, i) => iso(dag0 + i * 864e5).slice(0, 10));
      return { utc_offset_seconds: zone, timezone: 'Europe/Brussels', hourly, daily: { time: d, sunrise_ecmwf_ifs: d.map((x) => x + 'T08:44'), sunset_ecmwf_ifs: d.map((x) => x + 'T16:46') } };
    }
    if (h === 'previous-runs-api.open-meteo.com') {
      const s = Math.floor(nu() / 864e5) * 864e5 - 30 * 864e5, t = Array.from({ length: 744 }, (_, i) => s + i * uur), hourly = { time: t.map(iso) };
      ids.forEach((id, k) => {
        hourly[`temperature_2m_previous_day1_${id}`] = t.map((ms, i) => echt(ms) + fout[id] + ruis(k, i));
        hourly[`precipitation_previous_day1_${id}`] = t.map((ms) => nat(ms + (k - 3) * uur * 1.6)); hourly[`wind_speed_10m_previous_day1_${id}`] = t.map((ms, i) => wind(ms) + (4 - k) * 1.3 + ruis(k, i));
      });
      return { hourly };
    }
    if (h === 'air-quality-api.open-meteo.com') { const t = Array.from({ length: 72 }, (_, i) => dag0 + i * uur); return { hourly: { time: t.map(iso), european_aqi: t.map(() => 34), uv_index: t.map((ms) => Math.max(0, (basis > 15 ? 6.4 : 0.8) * Math.sin((ms / uur % 24 - 6) * Math.PI / 12))) } }; }
    if (h === 'geocoding-api.open-meteo.com') return { results: q.get('name').toLowerCase().startsWith('x') ? undefined : [{ name: 'Gent', admin1: 'Vlaanderen', admin2: 'Oost-Vlaanderen', country: 'België', latitude: 51.05, longitude: 3.717 }, { name: 'Gentbrugge', admin2: 'Oost-Vlaanderen', country: 'België', latitude: 51.037, longitude: 3.766 }] };
    if (u.pathname.endsWith('/metingen.json')) {
      const s0 = Math.floor(nu() / 864e5) * 864e5 - 31 * 864e5, t = Array.from({ length: Math.floor((nu() - s0) / uur) + 1 }, (_, i) => s0 + i * uur);
      const st = (code, naam, lat, lon) => ({ code, naam, lat, lon, nu: [Math.floor(nu() / 6e5) * 6e5 - 6e5, +echt(nu() + zone * 1000).toFixed(1)], temp: t.map(echt), regen: t.map(nat), wind: t.map(wind) });
      return { op: nu(), begin: iso(s0), stations: [st(6434, 'Melle', 50.98, 3.816), st(6447, 'Ukkel', 50.797, 4.358)] };
    }
    if (h === 'archive-api.open-meteo.com') { const s = Date.parse(q.get('start_date')), n = (Date.parse(q.get('end_date')) - s) / uur, t = Array.from({ length: n }, (_, i) => s + i * uur); return { hourly: { time: t.map(iso), temperature_2m: t.map(echt), precipitation: t.map(nat), wind_speed_10m: t.map(wind) } }; }
    return null;
  };
}
module.exports = { maak };
