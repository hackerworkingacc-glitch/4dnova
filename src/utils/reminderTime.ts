export function computeMytReminderEpochMs(drawDateIso: string, remindTimeHHmm: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(drawDateIso)) return null;
  const timeMatch = remindTimeHHmm.match(/^(\d{2}):(\d{2})$/);
  if (!timeMatch) return null;
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;

  const [y, m, d] = drawDateIso.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hh - 8, mm, 0, 0);
  return Number.isFinite(utcMs) ? utcMs : null;
}

export function buildReminderDocId(noteId: string, fcmToken: string, drawDate = ''): string {
  let h = 2166136261;
  const src = `${noteId}:${drawDate}:${fcmToken}`;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const cleanNote = noteId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'note';
  const cleanDate = drawDate.replace(/[^0-9]/g, '').slice(0, 8);
  const datePart = cleanDate ? `_${cleanDate}` : '';
  return `${cleanNote}${datePart}_${(h >>> 0).toString(16).padStart(8, '0')}`;
}
