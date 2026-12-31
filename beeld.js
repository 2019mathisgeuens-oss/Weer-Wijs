// Tekeningen: iconen, de lucht bovenaan, de uurstrook en de grafiek.
import { maan } from './weer.js';

const svg = (inhoud, k = '', vb = '0 0 24 24') => `<svg class="ic ${k}" viewBox="${vb}" aria-hidden="true">${inhoud}</svg>`;
const wolkje = 'M7 18.5a4.2 4.2 0 0 1-.4-8.4 5.6 5.6 0 0 1 10.8-.9A4.7 4.7 0 0 1 17 18.5Z';
const hoog = 'M7 14.5a3.7 3.7 0 0 1-.3-7.4 5.2 5.2 0 0 1 10-.8 4.1 4.1 0 0 1 .3 8.2Z';
const maantje = 'M19.5 14.2A8 8 0 1 1 10 4.3a6.6 6.6 0 0 0 9.5 9.9Z';
const stralen = 'M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M19.1 4.9l-1.9 1.9M6.8 17.2l-1.9 1.9';

export function weerIcoon(soort, nacht = false) {
  const i = {
    helder: nacht ? `<path class="geel" d="${maantje}"/>` : `<circle class="geel" cx="12" cy="12" r="4.8"/><path class="lijn geellijn" d="${stralen}"/>`,
    half: `${nacht ? '<path class="geel" d="M19.6 9.3a5 5 0 1 1-5.4-6.4 4.2 4.2 0 0 0 5.4 6.4Z"/>' : '<circle class="geel" cx="15.8" cy="7.6" r="4.6"/>'}<path class="wolk" d="M6.6 20a3.9 3.9 0 0 1-.4-7.8 5.2 5.2 0 0 1 10-.8 4.3 4.3 0 0 1-.4 8.6Z"/>`,
    bewolkt: `<path class="wolk" d="${wolkje}"/>`,
    mist: '<path class="lijn" d="M4 8h13M7 12h13M4 16h11"/>',
    regen: `<path class="wolk" d="${hoog}"/><path class="lijn" d="M8.5 17l-1.2 3.6M12.6 17l-1.2 3.6M16.7 17l-1.2 3.6"/>`,
    sneeuw: `<path class="wolk" d="${hoog}"/><g class="wolk"><circle cx="8" cy="18" r="1.3"/><circle cx="12" cy="21" r="1.3"/><circle cx="16" cy="18" r="1.3"/></g>`,
    onweer: `<path class="wolk" d="${hoog}"/><path class="geel" d="M12.6 12.5 8.8 18h2.6l-1 4.2 4.6-6h-2.8l1.6-3.7Z"/>`,
  };
  return svg(i[soort] || i.bewolkt, 'weer');
}

const I = {
  paraplu: '<path class="vol" d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9Z"/><path class="lijn" d="M12 12v6.5a2 2 0 0 1-4 0"/>',
  droog: '<path class="lijn" d="M12 3.5s6 6.4 6 10.6a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5ZM4 4l16 16"/>',
  jas: '<path class="vol" d="M9 3 4 6.2 2.5 14l3 .8V21h13v-6.2l3-.8L20 6.2 15 3a3 3 0 0 1-6 0Z"/>',
  buiten: '<g class="lijn"><circle cx="5.5" cy="16.5" r="3.7"/><circle cx="18.5" cy="16.5" r="3.7"/><path d="M5.5 16.5 9 8.5h6l3.5 8M9 8.5l3.5 8 2.7-6M7.5 8.5H10M15 8.5V6h2.5"/></g>',
  zon: `<circle class="vol" cx="12" cy="12" r="4.8"/><path class="lijn" d="${stralen}"/>`,
  wind: '<path class="lijn" d="M3 9h11a3 3 0 1 0-3-3M3 13.5h15.5a2.8 2.8 0 1 1-2.8 2.8M3 18h7"/>',
  regen: '<path class="vol" d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3Z"/>',
  hitte: '<path class="lijn" d="M10 13.5V5a2 2 0 0 1 4 0v8.5a4.5 4.5 0 1 1-4 0Z"/><circle class="vol" cx="12" cy="17.3" r="2"/>',
  vorst: '<path class="lijn" d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.5 4 12 6.5 14.5 4M9.5 20l2.5-2.5 2.5 2.5"/>',
  sneeuw: '<path class="lijn" d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"/>',
  onweer: '<path class="vol" d="M13.5 2 5 13.5h5.5L9 22l9.5-12.5h-6L13.5 2Z"/>',
  pijl: '<path class="lijn" d="m6 9 6 6 6-6"/>',
  plus: '<path class="lijn" d="M12 5v14M5 12h14"/>',
  kruis: '<path class="lijn" d="M6 6l12 12M18 6 6 18"/>',
  hier: '<path class="vol" d="M20.5 3.5 3.5 10.7l7 2.8 2.8 7 7.2-17Z"/>',
  zoek: '<circle class="lijn" cx="10.5" cy="10.5" r="6.5"/><path class="lijn" d="m15.5 15.5 5 5"/>',
  deel: '<path class="lijn" d="M12 15V3.5M8 7l4-3.5L16 7M7 10.5H5.5V21h13V10.5H17"/>',
};
export const icoon = (n, k = '') => svg(I[n] || '', k);

// ---------- de lucht ----------

const LUCHT = { helder: '#1268C9', half: '#1F66B0', bewolkt: '#3D617F', regen: '#164D61', sneeuw: '#3F6891', mist: '#53666C', onweer: '#38305E', nacht: '#14224F' };
export const luchtKleur = (soort, nacht) => (nacht ? (soort === 'regen' || soort === 'onweer' ? '#101C3A' : LUCHT.nacht) : LUCHT[soort] || LUCHT.bewolkt);

const wolk = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><path d="M30 80a28 28 0 0 1-2-56 40 40 0 0 1 77-7 33 33 0 0 1 1 63Z"/></g>`;
const zon = '<circle cx="292" cy="78" r="66" fill="#FFD60A"/>';
export function tafereel(soort, nacht, datum) {
  const sterren = '<g fill="#fff"><circle cx="196" cy="44" r="1.6"/><circle cx="222" cy="132" r="1.3"/><circle cx="238" cy="30" r="1.2"/><circle cx="342" cy="150" r="1.6"/><circle cx="206" cy="92" r="1"/></g>';
  const bol = nacht ? maanVorm(292, 78, 44, maan(datum).fase) + sterren : zon;
  const druppels = (n) => `<g stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".75">${Array.from({ length: n }, (_, i) => `<path d="m${214 + i * 26} ${150 + (i % 2) * 16}-7 20"/>`).join('')}</g>`;
  const s = {
    helder: bol,
    half: bol + wolk(196, 76, 1, nacht ? 0.35 : 0.95),
    bewolkt: wolk(236, 22, 1.05, 0.28) + wolk(186, 66, 1.15, 0.6),
    regen: wolk(238, 18, 1, 0.25) + wolk(192, 48, 1.15, 0.75) + druppels(6),
    onweer: wolk(238, 18, 1, 0.22) + wolk(192, 48, 1.15, 0.6) + '<path d="m280 118-30 44h20l-9 38 38-52h-21l14-30Z" fill="#FFD60A"/>',
    sneeuw: wolk(192, 40, 1.15, 0.85) + `<g fill="#fff">${[218, 246, 274, 302, 330].map((x, i) => `<circle cx="${x}" cy="${154 + (i % 2) * 20}" r="5"/>`).join('')}</g>`,
    mist: '<g stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".5"><path d="M216 48h110M192 80h150M230 112h130M204 144h90"/></g>',
  };
  return `<svg class="tafereel" viewBox="0 0 360 210" preserveAspectRatio="xMaxYMin meet" aria-hidden="true">${s[soort] || s.bewolkt}</svg>`;
}

/** Maanschijf met het verlichte deel op de juiste plaats (noordelijk halfrond). */
export function maanVorm(cx, cy, r, fase, donker = 'rgba(255,255,255,.14)', licht = '#FFE680') {
  const wassend = fase <= 0.5, k = Math.cos(2 * Math.PI * fase), rx = Math.abs(k) * r;
  const kant = wassend ? 1 : 0;                      // buitenrand: rechts bij wassend, links bij afnemend
  const terug = (k > 0) === wassend ? 0 : 1;         // binnenrand: hol bij een sikkel, bol bij meer dan de helft
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${donker}"/><path fill="${licht}" d="M${cx} ${cy - r}A${r} ${r} 0 0 ${kant} ${cx} ${cy + r}A${rx.toFixed(2)} ${r} 0 0 ${terug} ${cx} ${cy - r}Z"/>`;
}

// ---------- uurstrook: elke bron een eigen kleur, alles samen de dikke gele lijn ----------

export const KOL = 54;
/** `bronnen` = [{id, k}] in vaste volgorde (k = kleurnummer), `kies` = id van de bron die je apart bekijkt, of null. */
export function draden(uren, vs, bronnen, kies, natUur) {
  const B = uren.length * KOL, top = 92, onder = 164, rij = 9, dots = 190;
  const alle = uren.flatMap((u) => [u.laag, u.hoog]);
  const lo = Math.min(...alle), hi = Math.max(...alle), marge = Math.max(0, (6 - (hi - lo)) / 2);
  const y = (t) => onder - ((t - lo + marge) / (hi - lo + 2 * marge)) * (onder - top);
  const x = (i) => i * KOL + KOL / 2;
  const plaats = new Map(vs.tijden.map((t, i) => [t, i]));
  const van = (id, veld, u) => vs.bron[id][veld][plaats.get(u.tijd)];
  const lijn = (f) => {
    let d = '', pen = false;
    uren.forEach((u, i) => { const v = f(u); if (typeof v !== 'number') { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i)} ${y(v).toFixed(1)}`; pen = true; });
    return d;
  };
  const rust = kies ? bronnen.filter((b) => b.id !== kies) : bronnen, ster = bronnen.find((b) => b.id === kies);
  const dun = rust.map((b) => `<path class="k${b.k}" d="${lijn((u) => van(b.id, 'temp', u))}"/>`).join('');
  const dik = ster ? `<path class="dik k${ster.k}" d="${lijn((u) => van(ster.id, 'temp', u))}"/>` : `<path class="dik" d="${lijn((u) => u.temp)}"/>`;
  const stip = uren.map((u, i) => bronnen.map((b, r) => {
    const mm = van(b.id, 'regen', u);
    if (typeof mm !== 'number') return '';
    const nat = mm >= natUur;
    return `<circle class="k${b.k}${kies && kies !== b.id ? ' flets' : ''}${nat ? '' : ' droog'}" cx="${x(i)}" cy="${dots + r * rij}" r="${nat ? 3.8 : 1.4}"/>`;
  }).join('')).join('');
  return `<svg width="${B}" height="248" viewBox="0 0 ${B} 248" aria-hidden="true">
    <g class="dun${kies ? ' flets' : ''}">${dun}</g>${dik}<g class="stippen">${stip}</g></svg>`;
}

// ---------- voorspeld tegenover gemeten ----------

export function vergelijk({ dagen, gemeten, voorspeld, staaf, eenheid, breedte, label }) {
  const H = 190, L = 34, R = 10, T = 12, O = 24;
  const w = breedte - L - R, h = H - T - O;
  const alle = dagen.flatMap((d) => [gemeten[d], voorspeld[d]]).filter((v) => typeof v === 'number');
  let lo = staaf ? 0 : Math.min(...alle), hi = Math.max(...alle, staaf ? 5 : -99);
  const ruw = (hi - lo) / 3 || 1, stap = [1, 2, 5, 10, 20, 50].find((s) => s >= ruw) || 100;
  lo = Math.floor(lo / stap) * stap; hi = Math.ceil(hi / stap) * stap;
  if (hi === lo) hi += stap;
  const y = (v) => T + h - ((v - lo) / (hi - lo)) * h;
  const vak = w / dagen.length, x = (i) => L + vak * (i + 0.5);
  let s = '';
  for (let v = lo; v <= hi + 1e-9; v += stap) s += `<path class="as" d="M${L} ${y(v)}H${breedte - R}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const om = Math.ceil(dagen.length / 5);
  dagen.forEach((d, i) => { if ((dagen.length - 1 - i) % om === 0) s += `<text x="${x(i)}" y="${H - 4}" text-anchor="${dagen.length - 1 === i ? 'end' : 'middle'}">${label(d)}</text>`; });
  if (staaf) {
    const b = Math.min(10, Math.max(2, (vak - 4) / 2));
    const st = (v, x0, k) => (v > 0 ? `<path class="${k}" d="M${x0} ${y(0)}V${Math.min(y(v) + 2, y(0))}q0-2 ${Math.min(2, b / 2)}-2h${Math.max(0, b - 4)}q${Math.min(2, b / 2)} 0 ${Math.min(2, b / 2)} 2V${y(0)}Z"/>` : '');
    dagen.forEach((d, i) => { s += st(voorspeld[d], x(i) - b - 1, 'vv') + st(gemeten[d], x(i) + 1, 'vm'); });
  } else {
    const lijn = (r) => { let p = false; return dagen.map((d, i) => { if (typeof r[d] !== 'number') { p = false; return ''; } const c = `${p ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[d]).toFixed(1)}`; p = true; return c; }).join(''); };
    s += `<path class="lv" d="${lijn(voorspeld)}"/><path class="lm" d="${lijn(gemeten)}"/>`;
  }
  s += `<path class="wijzer" d="M0 ${T}V${T + h}" visibility="hidden"/>`;
  return { html: `<svg width="${breedte}" height="${H}" viewBox="0 0 ${breedte} ${H}" role="img" aria-label="Voorspeld en gemeten per dag, in ${eenheid}">${s}</svg>`, x, index: (px) => Math.min(dagen.length - 1, Math.max(0, Math.floor((px - L) / vak))) };
}
