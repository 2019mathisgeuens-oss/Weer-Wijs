// Maakt de Scriptable-widget: het rekenhart van de app (weer.js) plus de widgetcode, in één bestand om te kopiëren.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const lees = (p) => readFile(new URL('../' + p, import.meta.url), 'utf8');
export async function maakWidget() {
  const kop = '// Variables used by Scriptable.\n// These must be at the very top of the file. Do not edit.\n// icon-color: blue; icon-glyph: sun;\n// Weerwijs: zes weerdiensten in één widget\n\n';
  return kop + (await lees('weer.js')).replace(/^export /gm, '') + (await lees('widget/scriptable.js'));
}
if (process.argv[2]) await writeFile(join(process.argv[2], 'widget.txt'), await maakWidget());
