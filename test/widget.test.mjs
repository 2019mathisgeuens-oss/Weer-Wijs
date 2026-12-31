import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { maakWidget } from '../scripts/maak-widget.mjs';
import { draai } from './scriptable-namaak.mjs';
const { maak } = createRequire(import.meta.url)('./namaak.cjs');

const code = await maakWidget();
const teksten = (n) => [n.tekst, ...(n.kinderen || []).flatMap(teksten)].filter((x) => x !== undefined);

test('elke grootte tekent, en de grote toont alle bronnen met naam', async () => {
  for (const familie of ['small', 'medium', 'large', 'accessoryInline', 'accessoryCircular', 'accessoryRectangular']) {
    const { widget } = await draai(code, { familie, net: maak() });
    const t = teksten(widget).join(' | ');
    assert.doesNotMatch(t, /laadt nu niet|NaN|undefined/, familie + ': ' + t);
    if (familie === 'large') for (const b of ['ECMWF', 'DWD', 'Météo-France', 'KNMI', 'Met Office', 'NOAA']) assert.ok(t.includes(b), b);
  }
});
test('zonder internet: laatste weer blijft staan, en zonder iets een duidelijke melding', async () => {
  const kast = {};
  await draai(code, { familie: 'medium', net: maak(), kast });
  const uit = () => { throw new Error('offline'); };
  assert.doesNotMatch(teksten((await draai(code, { familie: 'medium', net: uit, kast })).widget).join(' '), /laadt nu niet/);
  assert.match(teksten((await draai(code, { familie: 'medium', net: uit })).widget).join(' '), /laadt nu niet/);
});
test('gemeente als parameter en geweigerde locatie', async () => {
  assert.ok(teksten((await draai(code, { familie: 'small', net: maak(), parameter: 'Gent', geenLocatie: true })).widget).includes('Gent'));
  assert.match(teksten((await draai(code, { familie: 'small', net: maak(), geenLocatie: true })).widget).join(' '), /sta je locatie toe/);
});
