import { registerPlugin } from '@capacitor/core';
import { CITIES, type CityOption } from '../data/cities';
import { isNativeAndroid } from '../lib/native';
import { useAthanStore } from '../stores/useAthanStore';

interface Coords {
  lat: number;
  lng: number;
}

/** android/app/src/main/java/app/husnmaab/quran/PlacePlugin.java */
const Place = registerPlugin<{
  locate(): Promise<Coords>;
  openSettings(options: { screen: 'app' | 'location' }): Promise<void>;
}>('Place');

export type PlaceProblem = 'DENIED' | 'OFF' | 'UNAVAILABLE';

/** Beyond this the nearest listed city says nothing useful about where the user is. */
const NAMED_WITHIN_KM = 40;
const NEAR_WITHIN_KM = 400;

function distanceKm(a: Coords, b: Coords): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function nearestCity(at: Coords): { city: CityOption; km: number } {
  return CITIES.map((city) => ({ city, km: distanceKm(at, city) })).reduce((a, b) => (b.km < a.km ? b : a));
}

async function getCoords(): Promise<Coords> {
  if (isNativeAndroid()) return Place.locate();
  if (!('geolocation' in navigator)) throw { code: 'UNAVAILABLE' };
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (error) => reject({ code: error.code === error.PERMISSION_DENIED ? 'DENIED' : 'UNAVAILABLE' }),
      { timeout: 20_000, maximumAge: 30 * 60_000 },
    ),
  );
}

/** Sets city, country and that country's calculation method from the phone's position. */
export async function locateMe(): Promise<PlaceProblem | null> {
  try {
    const { lat, lng } = await getCoords();
    const { city, km } = nearestCity({ lat, lng });
    const name = `${city.nameAr}، ${city.countryAr}`;
    useAthanStore.getState().setCustomCoords({
      lat,
      lng,
      label: km <= NAMED_WITHIN_KM ? name : km <= NEAR_WITHIN_KM ? `قرب ${name}` : 'موقعي الحالي',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || city.tz,
      method: km <= NEAR_WITHIN_KM ? city.method : undefined,
    });
    return null;
  } catch (error) {
    const code = (error as { code?: string }).code;
    return code === 'DENIED' || code === 'OFF' ? code : 'UNAVAILABLE';
  }
}

export const openPlaceSettings = (problem: PlaceProblem) =>
  Place.openSettings({ screen: problem === 'DENIED' ? 'app' : 'location' });
