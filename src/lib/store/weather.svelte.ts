// The cloud forecast for the selected site, from Open-Meteo, cached in local storage.
// The App calls startWeather() once (an $effect.root, like startNight); it returns a cleanup.
import { untrack } from 'svelte';
import {
  forecastUrl, parseForecast, loadCached, saveCached, roundCoord, cacheKey, STALE_MS, type CloudForecast,
} from '../weather/cloud';
import { appState } from './state.svelte';

// Merely reading `localStorage` can throw (blocked site data), so guard the access itself (as state.svelte.ts).
let storage: Storage | null = null;
try {
  storage = typeof localStorage !== 'undefined' ? localStorage : null;
} catch {
  storage = null;
}

class Weather {
  /** Only ever the forecast for the selected site's rounded lat/lon, and only while the switch is on. */
  forecast = $state.raw<CloudForecast | null>(null);
  failed = $state(false);
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
}

export const weather: { forecast: CloudForecast | null; failed: boolean; online: boolean } = new Weather();

const FETCH_TIMEOUT_MS = 15_000;

/** Locations (cache keys) with a request in flight. */
const inFlight = new Set<string>();

function selectedLoc(): { lat: number; lon: number } | null {
  const s = appState.sites.find((x) => x.id === appState.selectedSiteId);
  return s ? { lat: roundCoord(s.lat), lon: roundCoord(s.lon) } : null;
}

export function startWeather(): () => void {
  return $effect.root(() => {
    let visible = $state(document.visibilityState === 'visible');
    let active = true;
    let lastKey: string | null = null;

    // Primitives, so editing anything else about the site does not re-run the effect below.
    const lat = $derived(selectedLoc()?.lat ?? null);
    const lon = $derived(selectedLoc()?.lon ?? null);

    $effect(() => {
      const onVisibility = () => (visible = document.visibilityState === 'visible');
      const onNetwork = () => (weather.online = navigator.onLine);
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('online', onNetwork);
      window.addEventListener('offline', onNetwork);
      return () => {
        active = false;
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('online', onNetwork);
        window.removeEventListener('offline', onNetwork);
      };
    });

    $effect(() => {
      const on = appState.cloudForecast;
      const isVisible = visible;
      const online = weather.online;
      if (!on || lat === null || lon === null) {
        weather.forecast = null;
        weather.failed = false;
        lastKey = null;
        return;
      }
      const key = cacheKey(lat, lon);
      if (key !== lastKey) weather.failed = false;
      lastKey = key;

      // Keep an in-memory forecast for this spot when storage is unavailable.
      const current = untrack(() => weather.forecast);
      const kept = current && current.lat === lat && current.lon === lon ? current : null;
      // Whichever of stored/in-memory is newer (a failed save leaves the stored one older).
      const stored = loadCached(storage, lat, lon);
      const cached = stored && kept ? (kept.fetchedAt > stored.fetchedAt ? kept : stored) : (stored ?? kept);
      weather.forecast = cached;

      if (!online || !isVisible || inFlight.has(key)) return;
      if (cached && Date.now() - cached.fetchedAt <= STALE_MS) return;
      fetchForecast(lat, lon, key);
    });

    // A result is kept only if the switch is still on and the same rounded location is still selected.
    const stillWanted = (lat: number, lon: number): boolean => {
      const loc = selectedLoc();
      return active && appState.cloudForecast && loc !== null && loc.lat === lat && loc.lon === lon;
    };

    function fetchForecast(lat: number, lon: number, key: string): void {
      inFlight.add(key);
      fetch(forecastUrl(lat, lon), { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
        .then((r) => {
          if (!r.ok) throw new Error(`Open-Meteo answered ${r.status}`);
          return r.json() as Promise<unknown>;
        })
        .then((json) => parseForecast(json, Date.now(), lat, lon))
        .then(
          (f) => {
            if (!stillWanted(lat, lon)) return;
            saveCached(storage, f);
            weather.forecast = f;
            weather.failed = false;
          },
          () => {
            if (stillWanted(lat, lon)) weather.failed = true;
          },
        )
        .finally(() => inFlight.delete(key));
    }
  });
}
