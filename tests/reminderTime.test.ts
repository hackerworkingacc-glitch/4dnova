import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeMytReminderEpochMs, buildReminderDocId } from '../src/utils/reminderTime.ts';
import { parseNotebookState } from '../src/utils/notesStorage.ts';

describe('reminderTime & notesStorage reminder field', () => {
  it('computeMytReminderEpochMs converts YYYY-MM-DD and HH:mm in UTC+8 to exact UTC epoch ms', () => {
    const ms = computeMytReminderEpochMs('2026-12-12', '18:00');
    // 2026-12-12 18:00 MYT (UTC+8) == 2026-12-12 10:00:00Z
    assert.equal(ms, Date.parse('2026-12-12T10:00:00Z'));
    assert.equal(computeMytReminderEpochMs('bad', '18:00'), null);
    assert.equal(computeMytReminderEpochMs('2026-12-12', '99:99'), null);
  });

  it('buildReminderDocId produces safe deterministic Firestore document ID', () => {
    const id1 = buildReminderDocId('note-abc_123', 'tok_xyz:1234567890');
    const id2 = buildReminderDocId('note-abc_123', 'tok_xyz:1234567890');
    assert.equal(id1, id2);
    assert.match(id1, /^[a-zA-Z0-9_-]{8,80}$/);
  });

  it('parseNotebookState preserves valid NoteItem.reminder and drops malformed ones', () => {
    const raw = JSON.stringify({
      v: 1,
      notes: [
        {
          id: 'n1',
          num: '8842',
          note: 'Test',
          boxEnabled: true,
          alertEnabled: true,
          reminder: { drawDate: '2026-12-12', remindTime: '18:00', enabled: true },
          createdAt: 1000,
          updatedAt: 2000
        },
        {
          id: 'n2',
          num: '1234',
          note: 'Bad reminder',
          reminder: { drawDate: 'invalid', remindTime: 'bad' },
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
      drawDate: '2026-12-12',
      remindTime: '18:00',
      enabled: true
    });
    assert.equal(parsed.notes[1].reminder, undefined);
  });
});
