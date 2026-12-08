import type {
  DictionaryDatabase,
  DictionaryEntry,
  DictSourceKey,
  OperatorCode,
  PastDayContent
} from '../types/lottery';
import type { DbStats } from './historyShard';
import { DEFAULT_SPECIAL_DRAWS, type SpecialDrawEntry, type SpecialDrawsPayload } from './drawSchedule';

export interface PastIndexData {
  dates: string[];
  ops: OperatorCode[];
  masks: number[];
}

export interface DictArtManifest {
  version: number;
  sheetsCount: number;
  covered: number;
  map: Record<string, [string, number] | [string, number, number]>;
  crops?: Record<string, [number, number, number]>;
}

export type Dict4DShard = Partial<Record<DictSourceKey, Record<string, DictionaryEntry>>>;

let dictPromise: Promise<DictionaryDatabase> | null = null;
const dictShardCache = new Map<string, Promise<Dict4DShard>>();
let artManifestCache: DictArtManifest | null = null;
let artManifestPromise: Promise<DictArtManifest | null> | null = null;
let dbStatsPromise: Promise<DbStats> | null = null;
let pastIndexPromise: Promise<PastIndexData> | null = null;
const pastMonthCache = new Map<string, Promise<Record<string, PastDayContent>>>();
let aiAnalyticsPromise: Promise<unknown> | null = null;
let specialDrawsPromise: Promise<SpecialDrawEntry[]> | null = null;

/** Full 31,000-entry dictionary (cached in memory across all routes). */
export function loadDictionary(): Promise<DictionaryDatabase> {
  if (!dictPromise) {
    dictPromise = fetch('/data/dictionary.json?v=6')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load dictionary');
        return r.json() as Promise<DictionaryDatabase>;
      })
      .catch((err) => {
        dictPromise = null;
        throw err;
      });
  }
  return dictPromise;
}

/**
 * Tiny ~11 KB shard keyed by last 2 digits (`num4d.slice(-2)`), containing Magnum,
 * SportsToto, Damacai (4D), AND Tua Pek Kong (3D `num4d.slice(1)` shares the same suffix!).
 */
export function loadDictShardFor4D(num4d: string): Promise<Dict4DShard> {
  if (!/^\d{4}$/.test(num4d)) return Promise.resolve({});
  const suffix = num4d.slice(-2);
  if (!dictShardCache.has(suffix)) {
    const p = fetch(`/data/dict-4d/${suffix}.json?v=6`)
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load dict shard ${suffix}`);
        return r.json() as Promise<Dict4DShard>;
      })
      .catch((err) => {
        dictShardCache.delete(suffix);
        throw err;
      });
    dictShardCache.set(suffix, p);
  }
  return dictShardCache.get(suffix)!;
}

export function getCachedArtManifest(): DictArtManifest | null {
  return artManifestCache;
}

export function loadArtManifest(): Promise<DictArtManifest | null> {
  if (artManifestCache) return Promise.resolve(artManifestCache);
  if (!artManifestPromise) {
    artManifestPromise = fetch('/data/dict-art-manifest.json?v=6')
      .then((r) => (r.ok ? (r.json() as Promise<DictArtManifest>) : null))
      .then((data) => {
        if (data && data.map) {
          artManifestCache = data;
          return data;
        }
        artManifestPromise = null;
        return null;
      })
      .catch(() => {
        artManifestPromise = null;
        return null;
      });
  }
  return artManifestPromise;
}

export function loadDbStats(): Promise<DbStats> {
  if (!dbStatsPromise) {
    dbStatsPromise = fetch('/data/db-stats.json')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load db-stats');
        return r.json() as Promise<DbStats>;
      })
      .catch((err) => {
        dbStatsPromise = null;
        throw err;
      });
  }
  return dbStatsPromise;
}

export function loadPastIndex(): Promise<PastIndexData> {
  if (!pastIndexPromise) {
    pastIndexPromise = fetch('/data/past-index.json?v=4')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load past-index');
        return r.json() as Promise<PastIndexData>;
      })
      .catch((err) => {
        pastIndexPromise = null;
        throw err;
      });
  }
  return pastIndexPromise;
}

export function loadPastMonth(ym: string): Promise<Record<string, PastDayContent>> {
  if (!pastMonthCache.has(ym)) {
    const p = fetch(`/data/past/${ym}.json?v=2`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, PastDayContent>>) : {}))
      .catch((err) => {
        pastMonthCache.delete(ym);
        throw err;
      });
    pastMonthCache.set(ym, p);
  }
  return pastMonthCache.get(ym)!;
}

export function loadAiAnalytics<T = unknown>(): Promise<T> {
  if (!aiAnalyticsPromise) {
    aiAnalyticsPromise = fetch('/data/ai-analytics.json?v=1')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load ai-analytics');
        return r.json();
      })
      .catch((err) => {
        aiAnalyticsPromise = null;
        throw err;
      });
  }
  return aiAnalyticsPromise as Promise<T>;
}

export function loadSpecialDraws(): Promise<SpecialDrawEntry[]> {
  if (!specialDrawsPromise) {
    specialDrawsPromise = fetch('/data/special-draws.json?v=1')
      .then((r) => (r.ok ? (r.json() as Promise<SpecialDrawsPayload>) : null))
      .then((payload) => (payload?.draws && payload.draws.length > 0 ? payload.draws : DEFAULT_SPECIAL_DRAWS))
      .catch(() => DEFAULT_SPECIAL_DRAWS);
  }
  return specialDrawsPromise;
}
