// Kleine nabootsing van de Scriptable-app, zodat de widget ook zonder iPhone getest en getekend kan worden.
class Kleur { constructor(hex, a = 1) { this.hex = hex; this.a = a; } static white() { return new Kleur('#FFFFFF'); } }
class Maat { constructor(width, height) { Object.assign(this, { width, height }); } }
class Punt { constructor(x, y) { Object.assign(this, { x, y }); } }
class Pad { d = ''; move(p) { this.d += `M${p.x} ${p.y}`; } addLine(p) { this.d += `L${p.x} ${p.y}`; } }
class Teken { delen = []; addPath(p) { this.p = p; } setStrokeColor(k) { this.k = k; } setLineWidth(b) { this.b = b; } strokePath() { this.delen.push({ d: this.p.d, k: this.k, b: this.b }); } getImage() { return { size: this.size, delen: this.delen }; } }
class Vak {
  kinderen = [];
  addText(tekst) { const t = { soort: 'tekst', tekst, centerAlignText() {} }; this.kinderen.push(t); return t; }
  addImage(beeld) { const i = { soort: 'beeld', beeld }; this.kinderen.push(i); return i; }
  addSpacer(n) { this.kinderen.push({ soort: 'ruimte', n }); }
  addStack() { const v = new Vak(); v.soort = 'vak'; this.kinderen.push(v); return v; }
  layoutVertically() { this.verticaal = true; } centerAlignContent() { this.midden = true; } topAlignContent() { this.boven = true; }
  setPadding(...p) { this.padding = p; } async presentLarge() { this.getoond = true; }
}
export async function draai(code, { familie, net, parameter = null, kast = {}, geenLocatie = false }) {
  let widget;
  const wereld = {
    Color: Kleur, Size: Maat, Point: Punt, Path: Pad, DrawContext: Teken, ListWidget: Vak,
    Font: { systemFont: (n) => ({ n }), boldSystemFont: (n) => ({ n, dik: true }) },
    SFSymbol: { named: (naam) => ({ applyFont() {}, image: { symbool: naam } }) },
    FileManager: { local: () => ({ joinPath: (a, b) => a + '/' + b, documentsDirectory: () => '', readString: (p) => kast[p] ?? null, writeString: (p, s) => { kast[p] = s; } }) },
    Request: class { constructor(url) { this.url = url; } async loadJSON() { this.response = { statusCode: 200 }; return JSON.parse(JSON.stringify(net(this.url))); } },
    Location: { setAccuracyToThreeKilometers() {}, async current() { if (geenLocatie) throw new Error('geweigerd'); return { latitude: 51.05, longitude: 3.72 }; }, async reverseGeocode() { return [{ locality: 'Gent' }]; } },
    Script: { setWidget: (w) => { widget = w; }, complete() {} }, args: { widgetParameter: parameter }, config: { widgetFamily: familie, runsInApp: false },
  };
  const Async = (async () => {}).constructor;
  await new Async(...Object.keys(wereld), code)(...Object.values(wereld));
  return { widget };
}
