import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeMytReminderEpochMs, buildReminderDocId } from '../src/utils/reminderTime.ts';
import { parseNotebookState } from '../src/utils/notesStorage.ts';

describe('reminderTime & notesStorage reminder field', () => {
  it('computeMytReminderEpochMs converts YYYY-MM-DD and HH:mm in UTC+8 to exact UTC epoch ms', () => {
    const ms = computeMytReminderEpochMs('2026-12-12', '18:00');
    assert.equal(ms, Date.parse('2026-12-12T10:00:00Z'));
    assert.equal(computeMytReminderEpochMs('bad', '18:00'), null);
    assert.equal(computeMytReminderEpochMs('2026-12-12', '99:99'), null);
  });

  it('buildReminderDocId produces distinct deterministic IDs per drawDate', () => {
    const sat = buildReminderDocId('note-abc_123', 'tok_xyz:1234567890', '2026-12-12');
    const sun = buildReminderDocId('note-abc_123', 'tok_xyz:1234567890', '2026-12-13');
    const satRepeat = buildReminderDocId('note-abc_123', 'tok_xyz:1234567890', '2026-12-12');
    assert.equal(sat, satRepeat);
    assert.notEqual(sat, sun);
    assert.match(sat, /^[a-zA-Z0-9_-]{8,80}$/);
  });

  it('parseNotebookState preserves multi-date drawDates and migrates legacy single drawDate', () => {
    const raw = JSON.stringify({
      v: 1,
      notes: [
        {
          id: 'n1',
          num: '8842',
          note: 'Multi',
          reminder: { drawDates: ['2026-12-12', '2026-12-13'], remindTime: '08:00', enabled: true },
          createdAt: 1000,
          updatedAt: 2000
        },
        {
          id: 'n2',
          num: '1234',
          note: 'Legacy single date',
          reminder: { drawDate: '2026-12-16', remindTime: '12:00', enabled: true },
          createdAt: 1000,
          updatedAt: 2000
        },
        {
          id: 'n3',
          num: '5678',
          note: 'Bad reminder',
          reminder: { drawDates: ['invalid'], remindTime: 'bad' },
          createdAt: 1000,
          updatedAt: 2000
        }
      ],
      deletedIds: {},
      meta: { backupAcked: false }
    });
    const parsed = parseNotebookState(raw);
    assert.ok(parsed);
    assert.deepEqual(parsed.notes[0].reminder, {
      drawDates: ['2026-12-12', '2026-12-13'],
      remindTime: '08:00',
      enabled: true
    });
    assert.deepEqual(parsed.notes[1].reminder, {
      drawDates: ['2026-12-16'],
      remindTime: '12:00',
      enabled: true
    });
    assert.equal(parsed.notes[2].reminder, undefined);
  });
});
