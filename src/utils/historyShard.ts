import type { OperatorCode } from '../types/lottery';

export const SHARD_COUNT = 64;

export function canonicalKey(num4d: string): string {
  return String(num4d).split('').sort().join('');
}

export function shardForCanonical(canon: string): number {
  let h = 2166136261;
  for (let i = 0; i < canon.length; i++) {
    h ^= canon.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % SHARD_COUNT;
}

export interface HistoryMeta {
  ops: OperatorCode[];
  tiers: ('1st' | '2nd' | '3rd' | 'Special' | 'Consolation')[];
  dates: string[];
}

export interface DbStats {
  earliestDate: string;
  latestDate: string;
  drawDays: number;
  pastPageDays: number;
  operatorDraws: number;
  winningRecords: number;
  shardCount: number;
  updatedAt: string;
}

// Tuple: [opIdx, dateIdx, num4d, tierIdx]
export type ShardTuple = [number, number, string, number];
export type ShardMap = Record<string, ShardTuple[]>;

let metaPromise: Promise<HistoryMeta> | null = null;
const shardCache = new Map<number, Promise<ShardMap>>();

export function loadHistoryMeta(): Promise<HistoryMeta> {
  if (!metaPromise) {
    metaPromise = fetch('/data/history/dates.json').then((r) => {
      if (!r.ok) throw new Error('Failed to load history dates');
      return r.json();
    });
  }
  return metaPromise;
}

export function loadHistoryShardForNumber(num4d: string): Promise<{ canon: string; rows: ShardTuple[] }> {
  const canon = canonicalKey(num4d);
  const shardId = shardForCanonical(canon);
  if (!shardCache.has(shardId)) {
    const fname = `s${String(shardId).padStart(2, '0')}.json`;
    shardCache.set(
      shardId,
      fetch(`/data/history/${fname}`).then((r) => {
        if (!r.ok) throw new Error(`Failed to load shard ${fname}`);
        return r.json();
      })
    );
  }
  return shardCache.get(shardId)!.then((map) => ({
    canon,
    rows: map[canon] || []
  }));
}
