import { useEffect } from 'react';
import { QuranMemorizerMain } from '../quran';
import { loadBundledQuranData } from '../quran/services/quranApi';
import { isNativePlatform } from '../lib/native';
import { useQuranCloudSync } from '../hooks/useQuranCloudSync';

export default function QuranRoute() {
  useQuranCloudSync();

  // Browsers store the whole text for offline use. Android ships it and reads one surah at a time.
  useEffect(() => {
    if (!isNativePlatform()) void loadBundledQuranData();
  }, []);

  return <QuranMemorizerMain />;
}
