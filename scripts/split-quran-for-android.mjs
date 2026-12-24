// Writes dist/data/surah/<n>.json so the Android app reads one surah at a time
// instead of parsing the whole Quran and tafsir on every launch. Run after `vite build`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`../dist/data/${name}`, import.meta.url))));
const tafsir = new Map(read('quran-muyassar.json.gz'));
const outDir = new URL('../dist/data/surah/', import.meta.url);

mkdirSync(outDir, { recursive: true });
const surahs = read('quran-uthmani.json.gz');
if (surahs.length !== 114) throw new Error(`Expected 114 surahs, found ${surahs.length}`);
for (const [number, ayahs] of surahs) {
  writeFileSync(new URL(`${number}.json`, outDir), JSON.stringify([ayahs, tafsir.get(number) ?? []]));
}
console.log('Wrote 114 surah files');
