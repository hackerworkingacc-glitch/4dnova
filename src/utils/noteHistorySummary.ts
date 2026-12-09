import type { OperatorCode } from '../types/lottery.ts';
import type { HistoryMeta, ShardTuple } from './historyShard.ts';

export interface NoteHistorySummary {
  straightHits: number;
  top3Hits: number;
  boxHits: number;
  lastDate: string;
}

export interface NoteOperatorSummaryRow {
  op: OperatorCode;
  top3: number;
  special: number;
  consolation: number;
  total: number;
}

export function summarizeNoteHistory(
  rows: ShardTuple[],
  meta: HistoryMeta | null,
  num: string,
  selectedOps?: Set<OperatorCode>
): NoteHistorySummary {
  if (!meta || !/^\d{4}$/.test(num)) {
    return { straightHits: 0, top3Hits: 0, boxHits: 0, lastDate: '—' };
  }

  let straightHits = 0;
  let top3Hits = 0;
  let boxHits = 0;
  let lastDate = '';

  for (const row of rows) {
    const op = meta.ops[row[0]];
    if (selectedOps && !selectedOps.has(op)) continue;

    boxHits++;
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
    boxHits,
    lastDate: lastDate || '—'
  };
}

export function summarizeNoteHistoryByOperator(
  rows: ShardTuple[],
  meta: HistoryMeta | null,
  num: string,
  opOrder: OperatorCode[]
): {
  rows: NoteOperatorSummaryRow[];
  totals: { top3: number; special: number; consolation: number; total: number };
} {
  const map = new Map<OperatorCode, NoteOperatorSummaryRow>();
  for (const op of opOrder) {
    map.set(op, { op, top3: 0, special: 0, consolation: 0, total: 0 });
  }

  if (meta && /^\d{4}$/.test(num)) {
    for (const row of rows) {
      const op = meta.ops[row[0]];
      const target = map.get(op);
      if (!target) continue;
      if (row[2] !== num) continue;

      const tier = meta.tiers[row[3]];
      target.total++;
      if (tier === '1st' || tier === '2nd' || tier === '3rd') {
        target.top3++;
      } else if (tier === 'Special') {
        target.special++;
      } else {
        target.consolation++;
      }
    }
  }

  const outRows = opOrder.map((op) => map.get(op)!);
  const totals = outRows.reduce(
    (acc, r) => ({
      top3: acc.top3 + r.top3,
      special: acc.special + r.special,
      consolation: acc.consolation + r.consolation,
      total: acc.total + r.total
    }),
    { top3: 0, special: 0, consolation: 0, total: 0 }
  );
  return { rows: outRows, totals };
}
