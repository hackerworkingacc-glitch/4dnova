import { formatDrawDate } from './dateFormat';
import { OP_META_MAP } from '../constants/operators';
import type { LiveRegion } from '../lib/firebase';
import type { OperatorCode } from '../types/lottery';

export interface SpecialDrawEntry {
  date: string; // YYYY-MM-DD (Tuesday)
  ops: OperatorCode[];
  noteEn?: string;
  noteZh?: string;
}

export interface SpecialDrawsPayload {
  source?: string;
  verifiedAt?: string;
  draws: SpecialDrawEntry[];
}

export interface NextDrawInfo {
  isoDate: string;
  formattedDate: string;
  isSpecial: boolean;
  isTonight: boolean;
  partialOps: OperatorCode[]; // Empty when all operators in the region draw
  labelEn: string;
  labelZh: string;
}

const MY_ALL_OPS: OperatorCode[] = ['M', 'D', 'T', 'K', 'B', 'W'];

/**
 * Official 2026 Malaysia Special Draw calendar (Ministry of Finance approved Tuesdays).
 * Synced with `public/data/special-draws.json` for instant zero-latency rendering.
 */
export const DEFAULT_SPECIAL_DRAWS: SpecialDrawEntry[] = [
  { date: '2026-01-27', ops: MY_ALL_OPS },
  { date: '2026-02-10', ops: MY_ALL_OPS },
  { date: '2026-02-17', ops: MY_ALL_OPS },
  { date: '2026-04-07', ops: MY_ALL_OPS },
  { date: '2026-07-28', ops: MY_ALL_OPS },
  { date: '2026-09-01', ops: MY_ALL_OPS },
  { date: '2026-10-27', ops: MY_ALL_OPS },
  { date: '2026-12-29', ops: MY_ALL_OPS }
];

const REGION_OP_LIST: Record<LiveRegion, OperatorCode[]> = {
  west: ['M', 'T', 'D'],
  east: ['K', 'B', 'W'],
  sg: ['S'],
  cambodia: ['G', 'N', 'P', 'H']
};

/** Returns current Malaysia/Singapore time (`UTC+8`) as `{ isoDate, mins }`. */
export function getMytClock(): { isoDate: string; mins: number } {
  const myt = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const yyyy = myt.getUTCFullYear();
  const mm = String(myt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(myt.getUTCDate()).padStart(2, '0');
  return {
    isoDate: `${yyyy}-${mm}-${dd}`,
    mins: myt.getUTCHours() * 60 + myt.getUTCMinutes()
  };
}

function addDaysIso(isoDate: string, deltaDays: number): { isoDate: string; dow: number } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return {
    isoDate: dt.toISOString().slice(0, 10),
    dow: dt.getUTCDay()
  };
}

/**
 * Finds the scheduled Special Draw operators for a specific `region` on a given `isoDate`, or `null`.
 */
export function getRegionSpecialOpsOnDate(
  region: LiveRegion,
  isoDate: string,
  specialDraws: SpecialDrawEntry[] = DEFAULT_SPECIAL_DRAWS
): OperatorCode[] | null {
  if (region !== 'west' && region !== 'east') return null;
  const hit = specialDraws.find((entry) => entry.date === isoDate);
  if (!hit) return null;
  const regionOps = REGION_OP_LIST[region];
  const ops = regionOps.filter((op) => hit.ops.includes(op));
  return ops.length > 0 ? ops : null;
}

/**
 * Computes the next official draw date for a region (Malaysia/SG/Cambodia), accounting for
 * Wed/Sat/Sun regular draws, official Special Draw Tuesdays, live draw status, and MYT cutoff time.
 */
export function getNextDrawInfo(
  region: LiveRegion,
  latestFeedIsoDates: string[],
  anyLiveActive: boolean,
  isZh: boolean,
  specialDraws: SpecialDrawEntry[] = DEFAULT_SPECIAL_DRAWS
): NextDrawInfo {
  const { isoDate: todayIso, mins: mytMins } = getMytClock();
  const regionOps = REGION_OP_LIST[region];
  const hasTodayFinished =
    !anyLiveActive && latestFeedIsoDates.some((d) => d && d >= todayIso) && mytMins >= 19 * 60 + 30;
  // After 21:30 MYT, even if feed wasn't refreshed yet, tonight's draw window has passed
  const startOffset = hasTodayFinished || mytMins >= 21 * 60 + 30 ? 1 : 0;

  for (let offset = startOffset; offset <= 14; offset++) {
    const { isoDate, dow } = addDaysIso(todayIso, offset);
    let matches = false;
    let isSpecial = false;
    let partialOps: OperatorCode[] = [];

    if (region === 'cambodia') {
      matches = true;
    } else if (region === 'sg') {
      matches = dow === 0 || dow === 3 || dow === 6;
    } else {
      const isRegular = dow === 0 || dow === 3 || dow === 6;
      const spOps = getRegionSpecialOpsOnDate(region, isoDate, specialDraws);
      if (isRegular) {
        matches = true;
      } else if (spOps && spOps.length > 0) {
        matches = true;
        isSpecial = true;
        if (spOps.length < regionOps.length) {
          partialOps = spOps;
        }
      }
    }

    if (!matches) continue;

    const formattedDate = formatDrawDate(isoDate, isZh);
    const isTonight = offset === 0;
    const partialNamesEn = partialOps.map((c) => OP_META_MAP[c]?.shortEn || c).join(' · ');
    const partialNamesZh = partialOps.map((c) => OP_META_MAP[c]?.shortZh || c).join(' · ');

    const labelEn = isSpecial
      ? partialOps.length > 0
        ? `Next Draw: ${formattedDate} · ${partialNamesEn} Special Draw`
        : `Next Draw: ${formattedDate} · Special Draw`
      : isTonight && anyLiveActive
        ? `Drawing Tonight: ${formattedDate} · LIVE`
        : `Next Draw: ${formattedDate}`;

    const labelZh = isSpecial
      ? partialOps.length > 0
        ? `下期开彩：${formattedDate} · 仅${partialNamesZh}特别开彩`
        : `下期开彩：${formattedDate} · 特别开彩`
      : isTonight && anyLiveActive
        ? `今晚开彩：${formattedDate} · 正在直播`
        : `下期开彩：${formattedDate}`;

    return {
      isoDate,
      formattedDate,
      isSpecial,
      isTonight,
      partialOps,
      labelEn,
      labelZh
    };
  }

  const fallback = formatDrawDate(todayIso, isZh);
  return {
    isoDate: todayIso,
    formattedDate: fallback,
    isSpecial: false,
    isTonight: false,
    partialOps: [],
    labelEn: `Next Draw: ${fallback}`,
    labelZh: `下期开彩：${fallback}`
  };
}
