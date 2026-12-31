import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../weer.js';

const IDS = W.BRONNEN.map((b) => b.id);
const pad = (n) => String(n).padStart(2, '0');
const tijden = (dagen, start = Date.UTC(2026, 5, 1)) => Array.from({ length: dagen * 24 }, (_, i) => new Date(start + i * 36e5).toISOString().slice(0, 16));
const vul = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('de bron met de kleinste fout wint, per onderdeel apart', () => {
  const t = tijden(20);
  const meting = { temp: t.map((_, i) => 15 + 5 * Math.sin(i / 4)), regen: t.map((_, i) => (Math.floor(i / 24) % 2 ? 0.5 : 0)), wind: t.map(() => 15) };
  const bron = {};
  IDS.forEach((id, k) => {
    bron[id] = { temp: meting.temp.map((x) => x + 0.5 + k), wind: meting.wind.map((x) => x + 12 - 2 * k), regen: meting.regen.map((x, i) => (Math.floor(i / 24) < k ? (x ? 0 : 1) : x)) };
  });
  const r = W.beoordeel({ tijden: t, bron }, meting);
  assert.equal(W.rangorde(r.scores, 'temp')[0], IDS[0]);
  assert.equal(W.rangorde(r.scores, 'wind')[0], IDS[5]);
  assert.equal(W.rangorde(r.scores, 'regen')[0], IDS[0]);
  assert.ok(Math.abs(r.scores[IDS[2]].fout.temp - 2.5) < 1e-9);
  assert.ok(Math.abs(r.scores[IDS[3]].fout.regen - 3 / 20) < 1e-9);
  assert.equal(r.dagen, 20);
  assert.ok(r.gewicht.temp[IDS[0]] > r.gewicht.temp[IDS[1]]);
});

test('tegengestelde fouten heffen elkaar op in het slimme gemiddelde', () => {
  const t = tijden(10), meting = { temp: t.map(() => 10), regen: t.map(() => 0), wind: t.map(() => 10) };
  const mk = (d) => ({ temp: t.map(() => 10 + d), regen: t.map(() => 0), wind: t.map(() => 10) });
  const r = W.beoordeel({ tijden: t, bron: { [IDS[0]]: mk(2), [IDS[1]]: mk(-2) } }, meting);
  assert.ok(r.scores.samen.fout.temp < 1e-9);
  assert.equal(W.rangorde(r.scores, 'totaal', true)[0], 'samen');
});

test('zonder metingen: geen score, gelijke gewichten, niets crasht', () => {
  const t = tijden(5), leeg = t.map(() => null);
  const r = W.beoordeel({ tijden: t, bron: { [IDS[0]]: { temp: t.map(() => 1), regen: t.map(() => 0), wind: leeg } } }, { temp: leeg, regen: leeg, wind: leeg });
  assert.equal(r.scores[IDS[0]].punten.totaal, null);
  assert.deepEqual(W.rangorde(r.scores), []);
  assert.equal(r.gewicht.temp[IDS[0]], 1);
});

const voorspelling = (f) => {
  const t = tijden(2), bron = {};
  IDS.forEach((id, k) => { bron[id] = f(k, t); });
  return { tijden: t, bron };
};
const effen = (t, o) => { const r = {}; for (const [k, v] of Object.entries({ temp: 15, voelt: 14, regen: 0, code: 1, wind: 10, stoot: 20, ...o })) r[k] = typeof v === 'function' ? t.map(v) : t.map(() => v); return r; };

test('combineren: gewicht telt, ontbrekende bron valt weg', () => {
  const vs = voorspelling((k, t) => effen(t, { temp: k === 0 ? 10 : 20 }));
  const zwaar = { temp: Object.fromEntries(IDS.map((id, k) => [id, k === 0 ? 5 : 1])) };
  assert.equal(W.combineer(vs, zwaar)[0].temp, 15);
  vs.bron[IDS[0]].temp = vs.tijden.map(() => null);
  const u = W.combineer(vs, zwaar)[0];
  assert.equal(u.temp, 20); assert.equal(u.aantal, 5);
});

test('icoon en regenstemming spreken elkaar niet tegen', () => {
  const nat = W.combineer(voorspelling((k, t) => effen(t, { regen: k < 4 ? 1 : 0, code: k < 2 ? 61 : 3 })));
  assert.equal(nat[0].weer, 'regen'); assert.equal(nat[0].nat, 4);
  const droog = W.combineer(voorspelling((k, t) => effen(t, { regen: k < 2 ? 1 : 0, code: k < 2 ? 61 : k })));
  assert.notEqual(droog[0].weer, 'regen');
});

test('zekerheid', () => {
  assert.equal(W.zekerheid([20, 20, 21, 20, 20, 21], 0).niveau, 3);
  assert.equal(W.zekerheid([20, 20, 21, 20, 20, 21], 0.5).niveau, 2);
  assert.equal(W.zekerheid([14, 20, 21, 17, 20, 21], 0.5).niveau, 1);
});

test('advies: paraplu, droog en zonnecrème', () => {
  const uren = (o) => W.combineer(voorspelling((k, t) => effen(t, o))).slice(0, 24);
  const nat = W.advies(uren({ regen: (t) => (+t.slice(11, 13) >= 15 && +t.slice(11, 13) < 18 ? 1 : 0) }));
  assert.equal(nat[0].kop, 'Neem een paraplu mee');
  assert.equal(nat[0].tekst, 'Regen van 15u tot 18u.');
  assert.match(nat[2].kop, /^Naar buiten: \d+u tot \d+u$/);
  const wind = W.advies(uren({ regen: 1, stoot: 70 }));
  assert.equal(wind[0].kop, 'Neem een regenjas mee');
  assert.equal(wind.at(-1).kop, 'Liever binnen vandaag');
  const d = uren({});
  const zon = W.advies(d, Object.fromEntries(d.map((x) => [x.tijd, +x.tijd.slice(11, 13) >= 11 && +x.tijd.slice(11, 13) < 16 ? 6 : 0])));
  assert.equal(zon[0].kop, 'Geen paraplu nodig');
  assert.equal(zon.at(-1).tekst, 'Sterke zon van 11u tot 16u, UV tot 6.');
  assert.deepEqual(W.advies([]), []);
});

test('waarschuwingen', () => {
  const dag = (o) => { const vs = voorspelling((k, t) => effen(t, o)); return W.waarschuwingen(W.perDag(vs, W.combineer(vs))).filter((w) => w.dag === '2026-06-01').map((w) => w.titel); };
  assert.deepEqual(dag({}), []);
  assert.deepEqual(dag({ stoot: 90, regen: 1 }), ['Zware windstoten', 'Veel regen']);
  assert.deepEqual(dag({ temp: -1, code: 71 }), ['Vorst', 'Kans op sneeuw']);
  assert.deepEqual(dag({ temp: 32, code: 95 }), ['Hitte', 'Kans op onweer']);
});

test('zelfde waarschuwing op meerdere dagen wordt gebundeld, ergste dag telt', () => {
  const vs = voorspelling((k, t) => effen(t, { stoot: (x) => (x.startsWith('2026-06-02') ? 110 : 85) }));
  const b = W.bundel(W.waarschuwingen(W.perDag(vs, W.combineer(vs))));
  assert.equal(b.length, 1); assert.deepEqual(b[0].dagen, ['2026-06-01', '2026-06-02']); assert.match(b[0].tekst, /110/); assert.equal(b[0].ernst, 2);
});

test('elke bron krijgt haar eigen dagweer', () => {
  const vs = voorspelling((k, t) => effen(t, k === 0 ? { code: 61, regen: 1 } : { code: k === 1 ? 3 : 0 }));
  const d = W.perDag(vs, W.combineer(vs))[0];
  assert.deepEqual([0, 1, 2].map((k) => d.bronnen[IDS[k]].weer), ['regen', 'bewolkt', 'helder']); assert.equal(d.weer, 'helder');
});

test('korte modellen vallen weg uit latere dagen', () => {
  const vs = voorspelling((k, t) => effen(t, k === 3 ? { temp: (x) => (x.startsWith('2026-06-02') && +x.slice(11, 13) > 11 ? null : 15) } : {}));
  const d = W.perDag(vs, W.combineer(vs));
  assert.equal(d[0].aantal, 6); assert.equal(d[1].aantal, 5);
});

test('maan', () => {
  assert.equal(W.maan(new Date('2024-01-25T18:00Z')).naam, 'Volle maan');
  assert.equal(W.maan(new Date('2024-04-08T18:00Z')).naam, 'Nieuwe maan');
});

test('meting op de juiste uren leggen en dichtste station vinden', () => {
  const m = W.leesMeting({ temp: [1, 12.5], regen: [null, 0.2], wind: [5, 18] }, '2026-06-01T00:00', ['2026-06-01T01:00', '2026-06-01T02:00']);
  assert.deepEqual(m, { temp: [12.5, null], regen: [0.2, null], wind: [18, null] });
  const s = W.dichtsteStations([{ naam: 'Ukkel', lat: 50.797, lon: 4.358 }, { naam: 'Melle', lat: 50.98, lon: 3.816 }], { lat: 51.054, lon: 3.725 });
  assert.equal(s[0].naam, 'Melle'); assert.ok(s[0].km < 12);
});
