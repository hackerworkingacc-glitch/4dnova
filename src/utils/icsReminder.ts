function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function getNextRegularDrawDateMyt(now: Date): string {
  const mytMs = now.getTime() + 8 * 60 * 60 * 1000;
  for (let delta = 0; delta < 7; delta++) {
    const dt = new Date(mytMs + delta * 24 * 60 * 60 * 1000);
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 3 || dow === 6) {
      const mins = dt.getUTCHours() * 60 + dt.getUTCMinutes();
      if (delta === 0 && mins >= 18 * 60 + 55) continue;
      return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}`;
    }
  }
  const fallback = new Date(mytMs);
  return `${fallback.getUTCFullYear()}${pad2(fallback.getUTCMonth() + 1)}${pad2(fallback.getUTCDate())}`;
}

export function buildDrawReminderIcs(params: {
  noteNum?: string;
  memo?: string;
  isZh: boolean;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const startDay = getNextRegularDrawDateMyt(now);
  const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(
    now.getUTCDate()
  )}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

  const hasNum = Boolean(params.noteNum && /^\d{4}$/.test(params.noteNum));
  const summary = params.isZh
    ? hasNum
      ? `4DNova 万字开彩提醒 · ${params.noteNum}`
      : '4DNova 万字开彩提醒'
    : hasNum
      ? `4DNova 4D Draw Reminder · ${params.noteNum}`
      : '4DNova 4D Draw Reminder';

  const descParts = [
    params.isZh
      ? '4DNova (星耀万字) 开彩日提醒（每周三、六、日 18:55 MYT）'
      : '4DNova 4D Draw Reminder (Wed, Sat, Sun 18:55 MYT)'
  ];
  if (hasNum && params.memo) {
    descParts.push(`${params.noteNum}: ${params.memo}`);
  }
  const uid = `4dnova-${hasNum ? params.noteNum : 'draw'}-${startDay}@4dnova`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//4DNova//4D Notebook//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Kuala_Lumpur',
    'BEGIN:STANDARD',
    'DTSTART:19820101T000000',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:+08',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Kuala_Lumpur:${startDay}T185500`,
    `DTEND;TZID=Asia/Kuala_Lumpur:${startDay}T191500`,
    'RRULE:FREQ=WEEKLY;BYDAY=WE,SA,SU',
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join(' — '))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(summary)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  return lines.join('\r\n') + '\r\n';
}

export function buildGoogleCalendarUrl(params: {
  noteNum?: string;
  memo?: string;
  isZh: boolean;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const startDay = getNextRegularDrawDateMyt(now);
  const hasNum = Boolean(params.noteNum && /^\d{4}$/.test(params.noteNum));
  const title = params.isZh
    ? hasNum
      ? `4DNova 万字开彩提醒 · ${params.noteNum}`
      : '4DNova 万字开彩提醒'
    : hasNum
      ? `4DNova 4D Draw Reminder · ${params.noteNum}`
      : '4DNova 4D Draw Reminder';
  const details = params.isZh
    ? `每周三、六、日 18:55 开彩前提醒${hasNum && params.memo ? `（${params.noteNum}: ${params.memo}）` : ''}`
    : `4DNova Wed/Sat/Sun 6:55 PM MYT draw reminder${hasNum && params.memo ? ` (${params.noteNum}: ${params.memo})` : ''}`;

  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startDay}T185500/${startDay}T191500`,
    ctz: 'Asia/Kuala_Lumpur',
    recur: 'RRULE:FREQ=WEEKLY;BYDAY=WE,SA,SU',
    details
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function downloadDrawReminderIcs(params: {
  noteNum?: string;
  memo?: string;
  isZh: boolean;
}): void {
  if (typeof document === 'undefined') return;
  const ics = buildDrawReminderIcs(params);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.noteNum && /^\d{4}$/.test(params.noteNum)
    ? `4dnova-reminder-${params.noteNum}.ics`
    : '4dnova-draw-reminder.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
