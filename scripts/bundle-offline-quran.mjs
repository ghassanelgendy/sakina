import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/data');

function stripBasmalah(text, surahNumber, numberInSurah) {
  let out = text;
  if (numberInSurah === 1 && surahNumber !== 1 && surahNumber !== 9) {
    out = out
      .replace(/^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/, '')
      .replace(/^بِسْمِ\s+اللَّهِ\s+الرَّحْمَٰنِ\s+الرَّحِيمِ\s*/, '')
      .replace(/^بْسمِ\s+اللَّهِ\s+الرَّحْمٰنِ\s+الرَّحيمِ\s*/, '')
      .trim();
  }
  // Attach Quranic Waqf stop marks (U+06D6-U+06DC) to the preceding word so HarfBuzz
  // renders authentic Medina Mushaf marks instead of missing-base boxes after spaces.
  return out.replace(/[ \u00A0]+([\u06D6-\u06DC])/g, '$1');
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  console.log('Fetching quran-uthmani and ar.muyassar from api.alquran.cloud...');
  const [uthmaniJson, tafsirJson] = await Promise.all([
    fetchJson('https://api.alquran.cloud/v1/quran/quran-uthmani'),
    fetchJson('https://api.alquran.cloud/v1/quran/ar.muyassar'),
  ]);

  const uSurahs = uthmaniJson?.data?.surahs;
  const tSurahs = tafsirJson?.data?.surahs;
  if (!Array.isArray(uSurahs) || uSurahs.length !== 114) {
    throw new Error(`Unexpected uthmani surah count: ${uSurahs?.length}`);
  }
  if (!Array.isArray(tSurahs) || tSurahs.length !== 114) {
    throw new Error(`Unexpected tafsir surah count: ${tSurahs?.length}`);
  }

  let totalAyahs = 0;
  const pageSet = new Set();

  const compactUthmani = uSurahs.map((s) => [
    s.number,
    s.ayahs.map((a) => {
      totalAyahs += 1;
      pageSet.add(a.page);
      return [
        a.number,
        a.numberInSurah,
        stripBasmalah(a.text, s.number, a.numberInSurah),
        a.juz,
        a.page,
        a.hizbQuarter,
      ];
    }),
  ]);

  const compactMuyassar = tSurahs.map((s) => [
    s.number,
    s.ayahs.map((a) => a.text || ''),
  ]);

  if (totalAyahs !== 6236) {
    throw new Error(`Expected 6236 ayahs, got ${totalAyahs}`);
  }
  for (let p = 1; p <= 604; p++) {
    if (!pageSet.has(p)) {
      throw new Error(`Missing Mushaf page ${p} in bundled dataset!`);
    }
  }

  const uGz = gzipSync(Buffer.from(JSON.stringify(compactUthmani), 'utf8'), { level: 9 });
  const tGz = gzipSync(Buffer.from(JSON.stringify(compactMuyassar), 'utf8'), { level: 9 });

  const uPath = path.join(OUT_DIR, 'quran-uthmani.json.gz');
  const tPath = path.join(OUT_DIR, 'quran-muyassar.json.gz');
  await Promise.all([writeFile(uPath, uGz), writeFile(tPath, tGz)]);

  console.log(`Done! 114 surahs, ${totalAyahs} ayahs, ${pageSet.size} pages.`);
  console.log(`  quran-uthmani.json.gz: ${(uGz.length / 1024).toFixed(1)} KB`);
  console.log(`  quran-muyassar.json.gz: ${(tGz.length / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
