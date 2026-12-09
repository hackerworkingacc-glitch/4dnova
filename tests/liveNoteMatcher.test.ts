import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDrawReminderIcs } from '../src/utils/icsReminder.ts';
import {
  extractDrawEntriesFromRegionPayload,
  matchNotesAgainstLiveDoc,
  formatNeutralMatchMessage
} from '../src/utils/liveNoteMatcher.ts';
import type { NoteItem } from '../src/types/notes.ts';

describe('icsReminder & liveNoteMatcher', () => {
  it('buildDrawReminderIcs outputs recurring Wed/Sat/Sun 18:55 MYT calendar reminder', () => {
    const ics = buildDrawReminderIcs({
      noteNum: '8842',
      memo: 'Car plate',
      isZh: false,
      now: new Date('2026-12-09T04:00:00Z')
    });
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=WE,SA,SU'));
    assert.ok(ics.includes('185500'));
    assert.ok(ics.includes('Asia/Kuala_Lumpur'));
    assert.ok(ics.includes('BEGIN:VALARM'));
    assert.ok(ics.includes('8842'));
    assert.ok(ics.includes('END:VCALENDAR'));
  });

  it('extractDrawEntriesFromRegionPayload extracts P1/P2/P3/Special/Consolation across operators', () => {
    const payload = JSON.stringify({
      M: { DD: '09-Dec-2026 (Wed)', LS: '1', P1: '8842', S1: '4288', C1: '----' },
      T: { DD: '09-Dec-2026 (Wed)', LS: '0', P2: '1234', C3: '5566' },
      D: { DD: '09-Dec-2026 (Wed)', LS: '0', P3: '9999' }
    });
    const entries = extractDrawEntriesFromRegionPayload('west', payload);
    assert.equal(entries.length, 5);
    assert.deepEqual(
      entries.map((e) => `${e.opCode}:${e.tier}:${e.num}:${e.drawIsoDate}`),
      [
        'M:1st:8842:2026-12-09',
        'M:Special:4288:2026-12-09',
        'T:2nd:1234:2026-12-09',
        'T:Consolation:5566:2026-12-09',
        'D:3rd:9999:2026-12-09'
      ]
    );
  });

  it('matchNotesAgainstLiveDoc distinguishes straight vs box and honors boxEnabled', () => {
    const notes: NoteItem[] = [
      { id: 'n1', num: '8842', note: 'Box ON', boxEnabled: true, createdAt: 1700000000000, updatedAt: 1700000000000 },
      { id: 'n2', num: '1234', note: 'Box OFF', boxEnabled: false, createdAt: 1700000000000, updatedAt: 1700000000000 }
    ];
    const payloadEn = JSON.stringify({
      M: { DD: '09-Dec-2026 (Wed)', LS: '1', P1: '8842', S1: '4321' },
      T: { DD: '09-Dec-2026 (Wed)', LS: '1', S2: '2488' }
    });

    const matches = matchNotesAgainstLiveDoc(
      notes,
      'west',
      {
        region: 'west',
        payloadEn,
        isLive: true,
        updatedAt: '2026-12-09T11:15:00Z'
      },
      Date.parse('2026-12-09T11:20:00Z')
    );

    assert.equal(matches.length, 2);
    assert.equal(matches[0].noteId, 'n1');
    assert.equal(matches[0].matchType, 'straight');
    assert.equal(matches[1].noteId, 'n1');
    assert.equal(matches[1].matchType, 'box');
  });

  it('skips stale completed draw when note was created after draw settled, but alerts overnight if note existed beforehand', () => {
    const drawSettledAt = Date.parse('2026-12-06T12:15:00Z'); // Sunday evening after draw
    const payloadEn = JSON.stringify({
      T: { DD: '06-Dec-2026 (Sun)', LS: '0', S1: '1234' }
    });

    const createdMonday: NoteItem = {
      id: 'mon',
      num: '1234',
      note: 'Added Monday',
      boxEnabled: true,
      createdAt: Date.parse('2026-12-07T03:00:00Z'),
      updatedAt: Date.parse('2026-12-07T03:00:00Z')
    };
    const createdSaturday: NoteItem = {
      id: 'sat',
      num: '1234',
      note: 'Added Saturday',
      boxEnabled: true,
      createdAt: Date.parse('2026-12-05T03:00:00Z'),
      updatedAt: Date.parse('2026-12-05T03:00:00Z')
    };

    const matches = matchNotesAgainstLiveDoc(
      [createdMonday, createdSaturday],
      'west',
      {
        region: 'west',
        payloadEn,
        isLive: false,
        updatedAt: new Date(drawSettledAt).toISOString()
      },
      Date.parse('2026-12-07T04:00:00Z') // Monday morning
    );

    assert.equal(matches.length, 1);
    assert.equal(matches[0].noteId, 'sat');
  });

  it('ignores Sunday West MY numbers when Monday Cambodia draw updates live_draws/west updatedAt', () => {
    const payloadEn = JSON.stringify({
      M: { DD: '06-Dec-2026 (Sun)', LS: '0', P1: '1234' },
      G: { DD: '07-Dec-2026 (Mon)', LS: '0', P1: '9999' }
    });
    const createdMonday: NoteItem = {
      id: 'mon-only',
      num: '1234',
      note: 'Added Monday morning',
      boxEnabled: true,
      createdAt: Date.parse('2026-12-07T02:00:00Z'),
      updatedAt: Date.parse('2026-12-07T02:00:00Z')
    };

    const matches = matchNotesAgainstLiveDoc(
      [createdMonday],
      'west',
      {
        region: 'west',
        payloadEn,
        isLive: false,
        updatedAt: '2026-12-07T11:30:00Z'
      },
      Date.parse('2026-12-07T11:35:00Z')
    );

    assert.equal(matches.length, 0);
  });

  it('uses per-operator LS=1 instead of doc-level isLive so stale operators in the same doc do not false-alert', () => {
    const payloadEn = JSON.stringify({
      M: { DD: '09-Dec-2026 (Wed)', LS: '1', P1: '8888' },
      D: { DD: '06-Dec-2026 (Sun)', LS: '0', P1: '1234' }
    });
    const noteM: NoteItem = {
      id: 'n-m',
      num: '8888',
      note: 'Live M',
      boxEnabled: true,
      createdAt: Date.parse('2026-12-09T09:00:00Z'),
      updatedAt: Date.parse('2026-12-09T09:00:00Z')
    };
    const noteD: NoteItem = {
      id: 'n-d',
      num: '1234',
      note: 'Added Monday after Sun D settled',
      boxEnabled: true,
      createdAt: Date.parse('2026-12-07T02:00:00Z'),
      updatedAt: Date.parse('2026-12-07T02:00:00Z')
    };

    const matches = matchNotesAgainstLiveDoc(
      [noteM, noteD],
      'west',
      {
        region: 'west',
        payloadEn,
        isLive: true,
        updatedAt: '2026-12-09T11:05:00Z'
      },
      Date.parse('2026-12-09T11:06:00Z')
    );

    assert.equal(matches.length, 1);
    assert.equal(matches[0].noteId, 'n-m');
  });

  it('skips notes where alertEnabled is explicitly false', () => {
    const notes: NoteItem[] = [
      { id: 'muted', num: '8842', note: 'Muted', boxEnabled: true, alertEnabled: false, createdAt: 1700000000000, updatedAt: 1700000000000 }
    ];
    const payloadEn = JSON.stringify({
      M: { DD: '09-Dec-2026 (Wed)', LS: '1', P1: '8842' }
    });
    const matches = matchNotesAgainstLiveDoc(
      notes,
      'west',
      { region: 'west', payloadEn, isLive: true, updatedAt: '2026-12-09T11:15:00Z' },
      Date.parse('2026-12-09T11:20:00Z')
    );
    assert.equal(matches.length, 0);
  });

  it('formatNeutralMatchMessage uses strictly neutral wording with zero celebratory words', () => {
    const match = {
      matchKey: '2026-12-09:T:Special:4288:n1',
      noteId: 'n1',
      noteNum: '8842',
      drawnNum: '4288',
      matchType: 'box' as const,
      opCode: 'T' as const,
      tier: 'Special' as const,
      drawIsoDate: '2026-12-09'
    };

    const en = formatNeutralMatchMessage(match, false);
    const zh = formatNeutralMatchMessage(match, true);

    assert.ok(en.includes('8842'));
    assert.ok(en.includes('4288'));
    assert.ok(en.includes('SportsToto') || en.includes('Toto'));
    assert.ok(zh.includes('8842'));
    assert.ok(zh.includes('4288'));
    assert.ok(zh.includes('多多'));

    const banned = /congrat|you won|winner|jackpot hit|恭喜|中奖|发财|发大财/i;
    assert.equal(banned.test(en), false, `EN message must be neutral, got: ${en}`);
    assert.equal(banned.test(zh), false, `ZH message must be neutral, got: ${zh}`);
  });
});
