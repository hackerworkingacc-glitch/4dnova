import type { HistoryMeta, ShardTuple } from './historyShard.ts';

export interface NoteHistorySummary {
  straightHits: number;
  top3Hits: number;
  boxHits: number;
  lastDate: string;
}

export function summarizeNoteHistory(
  rows: ShardTuple[],
  meta: HistoryMeta | null,
  num: string
): NoteHistorySummary {
  if (!meta || !/^\d{4}$/.test(num)) {
    return { straightHits: 0, top3Hits: 0, boxHits: 0, lastDate: '—' };
  }

  let straightHits = 0;
  let top3Hits = 0;
  let lastDate = '';

  for (const row of rows) {
    const dateStr = meta.dates[row[1]] || '';
    const drawn = row[2];
    const tier = meta.tiers[row[3]];

    if (dateStr && (!lastDate || dateStr > lastDate)) {
      lastDate = dateStr;
    }
    if (drawn === num) {
      straightHits++;
      if (tier === '1st' || tier === '2nd' || tier === '3rd') {
        top3Hits++;
      }
    }
  }

  return {
    straightHits,
    top3Hits,
    boxHits: rows.length,
    lastDate: lastDate || '—'
  };
}
