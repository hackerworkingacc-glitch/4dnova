import { OPERATORS, WEST_MY_OPS } from '../constants/operators';
import type { OperatorCode, Standard4DFeed } from '../types/lottery';
import { parseFeedDateToIso } from './dateFormat';

export const OG_SHARE_ORIGIN = 'https://dresults-4f6ef.web.app';

export function inferOpCodeFromLogo(logoUrl?: string): OperatorCode {
  const s = (logoUrl || '').toLowerCase();
  if (s.includes('magnum') || s.includes('m4d')) return 'M';
  if (s.includes('damacai')) return 'D';
  if (s.includes('toto')) return 'T';
  if (s.includes('stc4d')) return 'K';
  if (s.includes('sabah88')) return 'B';
  if (s.includes('cashsweep')) return 'W';
  if (s.includes('sg4d')) return 'S';
  if (s.includes('gdlotto')) return 'G';
  if (s.includes('9lotto')) return 'N';
  if (s.includes('perdana')) return 'P';
  if (s.includes('harihari')) return 'H';
  return 'M';
}

function buildDrawStateVersion(data?: Standard4DFeed): string {
  if (!data) return 'latest';
  const prizes = [data.P1, data.P2, data.P3];
  for (let i = 1; i <= 13; i += 1) prizes.push(data[`S${i}`]);
  for (let i = 1; i <= 10; i += 1) prizes.push(data[`C${i}`]);
  const revealed = prizes.filter((v) => /^\d{3,4}$/.test(String(v || '').trim())).length;
  const top3 = [data.P1, data.P2, data.P3]
    .map((v) => {
      const clean = String(v || '').trim();
      return /^\d{3,4}$/.test(clean) ? clean : 'x';
    })
    .join('-');
  return `r${revealed}-${top3}`;
}

export function buildOpShareUrl(opCode: OperatorCode, data: Standard4DFeed | undefined, isZh: boolean): string {
  const iso = parseFeedDateToIso(data?.DD) || 'latest';
  const ver = buildDrawStateVersion(data);
  const prefix = isZh ? '/zh-cn' : '';
  return `${OG_SHARE_ORIGIN}${prefix}/s/op/${opCode}/${iso}/${ver}`;
}

export function buildDictShareUrl(num4d: string, isZh: boolean): string | undefined {
  if (!/^\d{4}$/.test(num4d)) return undefined;
  const prefix = isZh ? '/zh-cn' : '';
  return `${OG_SHARE_ORIGIN}${prefix}/s/dict/${num4d}`;
}

export interface HistShareOptions {
  ops?: Iterable<OperatorCode>;
  years?: number;
  mode?: 'straight' | 'perm';
}

export function buildHistShareUrl(
  num4d: string,
  isZh: boolean,
  opts?: HistShareOptions
): string | undefined {
  if (!/^\d{4}$/.test(num4d)) return undefined;
  const prefix = isZh ? '/zh-cn' : '';
  if (!opts) {
    return `${OG_SHARE_ORIGIN}${prefix}/s/hist/${num4d}`;
  }
  const selectedSet = new Set(opts.ops || []);
  const orderedOps = OPERATORS.map((o) => o.code).filter((c) => selectedSet.has(c));
  const opsSlug = (orderedOps.length > 0 ? orderedOps : WEST_MY_OPS).join('');
  const years = opts.years && opts.years > 0 ? Math.min(42, Math.floor(opts.years)) : 0;
  const modeChar = opts.mode === 'perm' ? 'p' : 's';
  return `${OG_SHARE_ORIGIN}${prefix}/s/hist/${num4d}/${opsSlug}-${years}-${modeChar}-v3`;
}
