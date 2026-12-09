import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeNoteHistory } from '../src/utils/noteHistorySummary.ts';

describe('noteHistorySummary', () => {
  it('picks newest ISO date as lastDate even when dates array is sorted descending', () => {
    const meta = {
      ops: ['M', 'T'] as ('M' | 'T')[],
      tiers: ['1st', '2nd', '3rd', 'Special', 'Consolation'] as (
        | '1st'
        | '2nd'
        | '3rd'
        | 'Special'
        | 'Consolation'
      )[],
      // Descending order like public/data/history/dates.json
      dates: ['2026-12-08', '2020-05-10', '1985-05-04']
    };
    const rows: [number, number, string, number][] = [
      [0, 2, '8842', 0], // 1985-05-04 (oldest, highest index)
      [1, 0, '8842', 3], // 2026-12-08 (newest, index 0)
      [0, 1, '4288', 4]  // 2020-05-10 (box hit)
    ];

    const summary = summarizeNoteHistory(rows, meta, '8842');
    assert.equal(summary.straightHits, 2);
    assert.equal(summary.top3Hits, 1);
    assert.equal(summary.boxHits, 3);
    assert.equal(summary.lastDate, '2026-12-08');
  });
});
