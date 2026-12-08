const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12'
};

const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const DAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'] as const;

/**
 * Parses an upstream/archive draw date string into ISO `YYYY-MM-DD` (or `''` if unparseable).
 */
export function parseFeedDateToIso(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const dmyMatch = trimmed.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
  if (dmyMatch) {
    const mm = MONTHS[dmyMatch[2].toLowerCase()];
    if (mm) {
      return `${dmyMatch[3]}-${mm}-${dmyMatch[1].padStart(2, '0')}`;
    }
  }

  const isoMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  return '';
}

/**
 * Formats upstream/archive draw dates into compact numeric ISO + weekday format:
 *   EN: "2026-12-06 (Sun)"
 *   ZH: "2026-12-06 (日)"
 * Leaves backend/feed parsing untouched (display-only formatter).
 */
export function formatDrawDate(raw?: string, isZh = false): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';

  const iso = parseFeedDateToIso(trimmed);
  if (!iso) return trimmed;

  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return iso;
  const dow = dt.getUTCDay();
  return isZh ? `${iso} (${DAYS_ZH[dow]})` : `${iso} (${DAYS_EN[dow]})`;
}
