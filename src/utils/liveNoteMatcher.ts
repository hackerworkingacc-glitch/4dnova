import type { LiveDrawFirestoreDoc, LiveRegion } from '../lib/firebase.ts';
import type { OperatorCode, Standard4DFeed } from '../types/lottery.ts';
import type { NoteItem } from '../types/notes.ts';
import { parseFeedDateToIso } from './dateFormat.ts';

export type PrizeTierLabel = '1st' | '2nd' | '3rd' | 'Special' | 'Consolation';

export interface DrawnEntry {
  opCode: OperatorCode;
  drawIsoDate: string;
  tier: PrizeTierLabel;
  num: string;
  isOpLive: boolean;
}

export interface LiveNoteMatch {
  matchKey: string;
  noteId: string;
  noteNum: string;
  drawnNum: string;
  matchType: 'straight' | 'box';
  opCode: OperatorCode;
  tier: PrizeTierLabel;
  drawIsoDate: string;
}

const REGION_OP_KEYS: Record<LiveRegion, OperatorCode[]> = {
  west: ['M', 'T', 'D'],
  east: ['K', 'B', 'W'],
  sg: ['S'],
  cambodia: ['G', 'N', 'P', 'H']
};

const OP_DISPLAY: Record<OperatorCode, { en: string; zh: string }> = {
  M: { en: 'Magnum 4D', zh: '万能' },
  D: { en: 'Damacai', zh: '大马彩' },
  T: { en: 'SportsToto', zh: '多多' },
  K: { en: 'Sandakan 4D', zh: '山打根' },
  B: { en: 'Sabah 88', zh: '沙巴88' },
  W: { en: 'CashSweep', zh: '大万' },
  S: { en: 'Singapore 4D', zh: '新加坡4D' },
  G: { en: 'Grand Dragon', zh: '豪龙' },
  N: { en: 'Nine Lotto', zh: 'Nine Lotto' },
  P: { en: 'Perdana 4D', zh: 'Perdana' },
  H: { en: 'Hari Hari', zh: '天天好运' }
};

const TIER_DISPLAY: Record<PrizeTierLabel, { en: string; zh: string }> = {
  '1st': { en: '1st Prize', zh: '首奖' },
  '2nd': { en: '2nd Prize', zh: '二奖' },
  '3rd': { en: '3rd Prize', zh: '三奖' },
  Special: { en: 'Special', zh: '特别奖' },
  Consolation: { en: 'Consolation', zh: '安慰奖' }
};

const PRIZE_FIELDS: { field: string; tier: PrizeTierLabel }[] = [
  { field: 'P1', tier: '1st' },
  { field: 'P2', tier: '2nd' },
  { field: 'P3', tier: '3rd' },
  ...Array.from({ length: 13 }, (_, i) => ({ field: `S${i + 1}`, tier: 'Special' as const })),
  ...Array.from({ length: 10 }, (_, i) => ({ field: `C${i + 1}`, tier: 'Consolation' as const }))
];

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function sortedDigitsKey(num4d: string): string {
  return num4d.split('').sort().join('');
}

function isoDateInMyt(epochMs: number): string {
  return new Date(epochMs + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function extractDrawEntriesFromRegionPayload(
  region: LiveRegion,
  rawPayload: string
): DrawnEntry[] {
  if (!rawPayload) return [];
  try {
    const parsed = JSON.parse(rawPayload) as Partial<Record<OperatorCode, Standard4DFeed>>;
    if (!parsed || typeof parsed !== 'object') return [];
    const opCodes = REGION_OP_KEYS[region] || [];
    const entries: DrawnEntry[] = [];

    for (const opCode of opCodes) {
      const feed = parsed[opCode];
      if (!feed) continue;
      const drawIsoDate = parseFeedDateToIso(feed.DD);
      if (!drawIsoDate) continue;
      const isOpLive = feed.LS === '1';

      for (const { field, tier } of PRIZE_FIELDS) {
        const val = feed[field];
        if (typeof val === 'string' && /^\d{4}$/.test(val)) {
          entries.push({ opCode, drawIsoDate, tier, num: val, isOpLive });
        }
      }
    }
    return entries;
  } catch {
    return [];
  }
}

function isDrawEligibleForNote(
  note: NoteItem,
  drawIsoDate: string,
  isOpLive: boolean,
  docUpdatedAtMs: number | null,
  nowMs: number
): boolean {
  const drawAgeMs = nowMs - Date.parse(`${drawIsoDate}T12:00:00Z`);
  if (!Number.isFinite(drawAgeMs) || drawAgeMs > SEVEN_DAYS_MS) return false;

  const noteCreatedIso = isoDateInMyt(note.createdAt);
  if (drawIsoDate < noteCreatedIso) return false;

  if (isOpLive) return true;
  if (docUpdatedAtMs !== null && Number.isFinite(docUpdatedAtMs)) {
    return docUpdatedAtMs >= note.createdAt;
  }
  return drawIsoDate > noteCreatedIso;
}

export function matchNotesAgainstLiveDoc(
  notes: NoteItem[],
  region: LiveRegion,
  docData: LiveDrawFirestoreDoc | null,
  nowMs: number = Date.now()
): LiveNoteMatch[] {
  if (!docData || notes.length === 0) return [];
  const rawPayload = docData.payloadEn || docData.payloadZh;
  if (!rawPayload) return [];

  const entries = extractDrawEntriesFromRegionPayload(region, rawPayload);
  if (entries.length === 0) return [];

  const docUpdatedAtMs = docData.updatedAt ? Date.parse(docData.updatedAt) : null;

  const validNotes = notes.filter((n) => /^\d{4}$/.test(n.num) && n.alertEnabled !== false);
  if (validNotes.length === 0) return [];

  const matches: LiveNoteMatch[] = [];
  const seenKeys = new Set<string>();

  for (const note of validNotes) {
    const noteCanon = sortedDigitsKey(note.num);
    for (const entry of entries) {
      if (!isDrawEligibleForNote(note, entry.drawIsoDate, entry.isOpLive, docUpdatedAtMs, nowMs)) {
        continue;
      }

      let matchType: 'straight' | 'box' | null = null;
      if (entry.num === note.num) {
        matchType = 'straight';
      } else if (note.boxEnabled && sortedDigitsKey(entry.num) === noteCanon) {
        matchType = 'box';
      }
      if (!matchType) continue;

      const matchKey = `${entry.drawIsoDate}:${entry.opCode}:${entry.tier}:${entry.num}:${note.id}`;
      if (seenKeys.has(matchKey)) continue;
      seenKeys.add(matchKey);

      matches.push({
        matchKey,
        noteId: note.id,
        noteNum: note.num,
        drawnNum: entry.num,
        matchType,
        opCode: entry.opCode,
        tier: entry.tier,
        drawIsoDate: entry.drawIsoDate
      });
    }
  }

  return matches;
}

/**
 * Formats a strictly neutral live-draw match alert.
 * Never includes celebratory phrasing ("Congratulations", "You won", "恭喜中奖").
 */
export function formatNeutralMatchMessage(match: LiveNoteMatch, isZh: boolean): string {
  const op = OP_DISPLAY[match.opCode]?.[isZh ? 'zh' : 'en'] || match.opCode;
  const tier = TIER_DISPLAY[match.tier]?.[isZh ? 'zh' : 'en'] || match.tier;

  if (isZh) {
    const boxDetail = match.matchType === 'box' ? `（包字 · ${match.drawnNum}）` : '';
    return `开彩比对：你记的 ${match.noteNum}${boxDetail} 在${op}开出${tier}`;
  }

  const boxDetail = match.matchType === 'box' ? ` (Box · ${match.drawnNum})` : '';
  return `Draw match: ${match.noteNum}${boxDetail} appeared in ${op} ${tier}`;
}
