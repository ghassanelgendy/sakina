import { useEffect } from 'react';
import { QuranMemorizerMain } from '../quran';
import { loadBundledQuranData } from '../quran/services/quranApi';
import { useQuranCloudSync } from '../hooks/useQuranCloudSync';

export default function QuranRoute() {
  useQuranCloudSync();

  // Warm up the locally bundled 604-page Mushaf + Tafsir into memory/IndexedDB (100% offline, zero network)
  useEffect(() => {
    void loadBundledQuranData();
  }, []);

  return <QuranMemorizerMain />;
}
