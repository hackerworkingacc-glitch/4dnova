import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeNoteHistory,
  summarizeNoteHistoryByOperator,
  getNoteDrawDates
} from '../src/utils/noteHistorySummary.ts';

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

  it('filters summary and computes per-operator Top 3 / Special / Consolation / Total counts', () => {
    const meta = {
      ops: ['M', 'D', 'T'] as ('M' | 'D' | 'T')[],
      tiers: ['1st', '2nd', '3rd', 'Special', 'Consolation'] as (
        | '1st'
        | '2nd'
        | '3rd'
        | 'Special'
        | 'Consolation'
      )[],
      dates: ['2026-12-08', '2025-01-01']
    };
    const rows: [number, number, string, number][] = [
      [0, 0, '3818', 0], // M 1st
      [0, 1, '3818', 3], // M Special
      [1, 0, '3818', 4], // D Consolation
      [2, 0, '8138', 1]  // T 2nd (box)
    ];

    const summary = summarizeNoteHistory(rows, meta, '3818', new Set(['M', 'D']));
    assert.equal(summary.straightHits, 3);
    assert.equal(summary.top3Hits, 1);
    assert.equal(summary.boxHits, 3);

    const byOp = summarizeNoteHistoryByOperator(rows, meta, '3818', ['M', 'D', 'T']);
    assert.deepEqual(byOp.rows, [
      { op: 'M', top3: 1, special: 1, consolation: 0, total: 2 },
      { op: 'D', top3: 0, special: 0, consolation: 1, total: 1 },
      { op: 'T', top3: 0, special: 0, consolation: 0, total: 0 }
    ]);
    assert.deepEqual(byOp.totals, { top3: 1, special: 1, consolation: 1, total: 3 });
  });

  it('respects cutoffIso timeframe and returns concrete straight draw dates sorted newest first', () => {
    const meta = {
      ops: ['M', 'T'] as ('M' | 'T')[],
      tiers: ['1st', '2nd', '3rd', 'Special', 'Consolation'] as (
        | '1st'
        | '2nd'
        | '3rd'
        | 'Special'
        | 'Consolation'
      )[],
      dates: ['2026-12-06', '2025-11-01', '2020-01-05']
    };
    const rows: [number, number, string, number][] = [
      [0, 2, '3358', 0], // 2020-01-05
      [1, 0, '3358', 3], // 2026-12-06
      [0, 1, '3358', 4], // 2025-11-01
      [1, 0, '8533', 1]  // box hit only
    ];

    const cutoff = '2025-01-01';
    const summary = summarizeNoteHistory(rows, meta, '3358', new Set(['M', 'T']), cutoff);
    assert.equal(summary.straightHits, 2);
    assert.equal(summary.boxHits, 3);

    const byOp = summarizeNoteHistoryByOperator(rows, meta, '3358', ['M', 'T'], cutoff);
    assert.equal(byOp.totals.total, 2);

    const drawDates = getNoteDrawDates(rows, meta, '3358', new Set(['M', 'T']), cutoff);
    assert.deepEqual(drawDates, [
      { date: '2026-12-06', op: 'T', tier: 'Special' },
      { date: '2025-11-01', op: 'M', tier: 'Consolation' }
    ]);
  });
});
