import type { OperatorCode, PastDayContent, Standard4DFeed } from '../types/lottery';

export type ParsedPastItem =
  | { kind: 'std4d'; op: OperatorCode; feed: Standard4DFeed }
  | { kind: 'toto5d6d'; op: 'T'; feed: Standard4DFeed }
  | { kind: 'totoLotto'; op: 'T'; feed: Standard4DFeed }
  | { kind: 'damacai3p3d'; op: 'D'; feed: Standard4DFeed }
  | { kind: 'magnumGold'; op: 'M'; feed: Standard4DFeed }
  | { kind: 'magnumLife'; op: 'M'; feed: Standard4DFeed }
  | { kind: 'sabah3d'; op: 'B'; feed: Standard4DFeed }
  | { kind: 'sabahLotto'; op: 'B'; feed: Standard4DFeed }
  | { kind: 'htmlFallback'; op: OperatorCode; html: string };

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatIsoToFeedDD(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `(${days[dt.getUTCDay()]}) ${String(d).padStart(2, '0')}-${MONTHS_SHORT[m - 1]}-${y}`;
}

function parseRdd(rddText: string, fallbackIso: string): { DD: string; DN: string } {
  const cleaned = rddText.replace(/\s+/g, ' ').trim();
  const dnMatch = cleaned.match(/(#[^\s]+)/);
  const dn = dnMatch ? dnMatch[1] : '';
  const ddPart = cleaned.replace(/#[^\s]+/, '').trim();
  return {
    DD: ddPart || formatIsoToFeedDD(fallbackIso),
    DN: dn
  };
}

function detectOperator(mbx: Element, headerText: string): OperatorCode | null {
  const html = mbx.innerHTML;
  if (/dmcl|logo_damacai|Damacai/i.test(html) || /damacai/i.test(headerText)) return 'D';
  if (/m4dl|logo_magnum|logo-m4d|Magnum/i.test(html) || /magnum/i.test(headerText)) return 'M';
  if (/sttl|logo_toto|SportsToto/i.test(html) || /sportstoto|toto/i.test(headerText)) return 'T';
  if (/stcl|logo_stc|Sandakan/i.test(html) || /sandakan|stc/i.test(headerText)) return 'K';
  if (/s88l|logo_sabah88|Sabah/i.test(html) || /sabah/i.test(headerText)) return 'B';
  if (/stecl|logo_cashsweep|CashSweep|Sarawak/i.test(html) || /cashsweep|sarawak/i.test(headerText)) return 'W';
  if (/sgpl|logo_sg4d|Singapore/i.test(html) || /singapore/i.test(headerText)) return 'S';
  return null;
}

function cleanCell(text: string | null | undefined): string {
  return (text || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseStandard4DFeed(mbx: Element, isoDate: string): Standard4DFeed {
  const rddEl = mbx.querySelector('.rdd');
  const { DD, DN } = parseRdd(rddEl?.textContent || '', isoDate);

  const topCells = [...mbx.querySelectorAll('.rtn')].map((td) => cleanCell(td.textContent)).filter(Boolean);
  const zodiacEl = mbx.querySelector('.rmgo');
  const zodiac = cleanCell(zodiacEl?.textContent);

  const specials: string[] = [];
  const consolations: string[] = [];
  const jpValues: string[] = [];

  for (const subTable of mbx.querySelectorAll('table.rtb2')) {
    const header = cleanCell(subTable.querySelector('td.rpl')?.textContent).toLowerCase();
    const cells = [...subTable.querySelectorAll('td.rbn')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    if (header.includes('special')) {
      specials.push(...cells);
    } else if (header.includes('consolation')) {
      consolations.push(...cells);
    }
    const jpRows = [...subTable.querySelectorAll('td.rjpv')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    if (jpRows.length) jpValues.push(...jpRows);
  }

  const feed: Standard4DFeed = {
    DD,
    DN,
    LS: '0',
    P1: topCells[0] || '----',
    P2: topCells[1] || '----',
    P3: topCells[2] || '----'
  };
  if (zodiac) feed.ZODIAC = zodiac;
  specials.forEach((v, i) => {
    feed[`S${i + 1}`] = v;
  });
  consolations.forEach((v, i) => {
    feed[`C${i + 1}`] = v;
  });
  if (jpValues[0]) feed.JP1 = jpValues[0];
  if (jpValues[1]) feed.JP2 = jpValues[1];
  return feed;
}

function parseDamacai3Plus3D(mbx: Element, isoDate: string): Standard4DFeed {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Standard4DFeed = { DD, DN, LS: '0' };

  const tables = [...mbx.querySelectorAll('table.rtb2')];
  if (tables[0]) {
    const rbn = [...tables[0].querySelectorAll('td.rbn')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    feed.P1 = rbn[0] || '------';
    feed.P2 = rbn[1] || '------';
    feed.P3 = rbn[2] || '------';
    feed.PB1 = rbn[3] || '';
    feed.PB2 = rbn[4] || '';
    feed.PB3 = rbn[5] || '';
  }
  for (const subTable of tables.slice(1)) {
    const hdr = cleanCell(subTable.querySelector('td.rpl')?.textContent).toLowerCase();
    const nums = [...subTable.querySelectorAll('td.rmg, td.rbn')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    if (hdr.includes('special')) {
      nums.forEach((v, i) => {
        feed[`S${i + 1}`] = v;
      });
    } else if (hdr.includes('consolation')) {
      nums.forEach((v, i) => {
        feed[`C${i + 1}`] = v;
      });
    }
    const jp = [...subTable.querySelectorAll('td.rjpv')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    if (jp[0]) feed.JP1 = jp[0];
    if (jp[1]) feed.JP2 = jp[1];
    if (jp[2]) feed.JP3 = jp[2];
  }
  return feed;
}

function parseToto5D(mbx: Element, isoDate: string): Partial<Standard4DFeed> {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Partial<Standard4DFeed> = { DD, DN };
  for (const td of mbx.querySelectorAll('td.r5l')) {
    const lbl = cleanCell(td.textContent).toLowerCase();
    const val = cleanCell(td.nextElementSibling?.textContent);
    const m = lbl.match(/^([1-6])/);
    if (m && val) feed[`P5D${m[1]}`] = val;
  }
  return feed;
}

function parseToto6D(mbx: Element, isoDate: string): Partial<Standard4DFeed> {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Partial<Standard4DFeed> = { DD, DN };
  for (const row of mbx.querySelectorAll('table.rtb2 tr')) {
    const cells = [...row.querySelectorAll('td')].map((c) => cleanCell(c.textContent));
    const lbl = (cells[0] || '').toLowerCase();
    if (lbl.startsWith('1')) {
      feed.P6D1 = cells[1] || '';
    } else {
      const m = lbl.match(/^([2-5])/);
      if (m) {
        const idx = m[1];
        const parts = cells.slice(1).filter((v) => v && v.toLowerCase() !== 'or');
        if (parts[0]) feed[`P6D${idx}A`] = parts[0];
        if (parts[1]) feed[`P6D${idx}B`] = parts[1];
      }
    }
  }
  return feed;
}

function parseTotoLotto(mbx: Element, isoDate: string): Standard4DFeed {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Standard4DFeed = { DD, DN, LS: '0' };
  for (const subTable of mbx.querySelectorAll('table.rtb2')) {
    const title = cleanCell(subTable.querySelector('td.rpl')?.textContent).toLowerCase();
    const balls = [...subTable.querySelectorAll('td.rto2')].map((td) => cleanCell(td.textContent)).filter((v) => /^\d+$/.test(v));
    const jps = [...subTable.querySelectorAll('td.rjpv')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    if (title.includes('6/50')) {
      balls.slice(0, 6).forEach((b, i) => {
        feed[`P650${i + 1}`] = b;
      });
      if (balls[6]) feed.P650EX = balls[6];
      if (jps[0]) feed.P650JP1 = jps[0];
      if (jps[1]) feed.P650JP2 = jps[1];
    } else if (title.includes('6/55')) {
      balls.slice(0, 6).forEach((b, i) => {
        feed[`P655${i + 1}`] = b;
      });
      if (jps[0]) feed.P655JP = jps[0];
    } else if (title.includes('6/58')) {
      balls.slice(0, 6).forEach((b, i) => {
        feed[`P658${i + 1}`] = b;
      });
      if (jps[0]) feed.P658JP = jps[0];
    }
  }
  return feed;
}

function parseMagnumGold(mbx: Element, isoDate: string): Standard4DFeed {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Standard4DFeed = { DD, DN, LS: '0' };
  const firstTable = mbx.querySelector('table.rtb2');
  if (firstTable) {
    const digits = [...firstTable.querySelectorAll('td.rmg')]
      .map((td) => cleanCell(td.textContent))
      .filter((v) => /^\d$/.test(v));
    digits.slice(0, 8).forEach((d, i) => {
      feed[`P${i + 1}`] = d;
    });
  }
  const jps = [...mbx.querySelectorAll('td.rjpv')].map((td) => cleanCell(td.textContent)).filter(Boolean);
  if (jps[0]) feed.JP1 = jps[0];
  if (jps[1]) feed.JP2 = jps[1];
  return feed;
}

function parseMagnumLife(mbx: Element, isoDate: string): Standard4DFeed {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Standard4DFeed = { DD, DN, LS: '0' };
  for (const subTable of mbx.querySelectorAll('table.rtb2')) {
    const hdr = cleanCell(subTable.querySelector('td.rpl')?.textContent).toLowerCase();
    const nums = [...subTable.querySelectorAll('td.rto2')].map((td) => cleanCell(td.textContent)).filter(Boolean);
    if (hdr.includes('winning')) {
      nums.slice(0, 8).forEach((n, i) => {
        feed[`L${i + 1}`] = n;
      });
    } else if (hdr.includes('bonus')) {
      if (nums[0]) feed.LB1 = nums[0];
      if (nums[1]) feed.LB2 = nums[1];
    }
  }
  return feed;
}

function parseSabah3D(mbx: Element, isoDate: string): Standard4DFeed {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const nums = [...mbx.querySelectorAll('.rtn')].map((td) => cleanCell(td.textContent)).filter(Boolean);
  return {
    DD,
    DN,
    LS: '0',
    P13D: nums[0] || '---',
    P23D: nums[1] || '---',
    P33D: nums[2] || '---'
  };
}

function parseSabahLotto(mbx: Element, isoDate: string): Standard4DFeed {
  const { DD, DN } = parseRdd(mbx.querySelector('.rdd')?.textContent || '', isoDate);
  const feed: Standard4DFeed = { DD, DN, LS: '0' };
  const balls = [...mbx.querySelectorAll('td.rto2')].map((td) => cleanCell(td.textContent)).filter((v) => /^\d+$/.test(v));
  balls.slice(0, 6).forEach((b, i) => {
    feed[`P645${i + 1}`] = b;
  });
  if (balls[6]) feed.P645EX = balls[6];
  const jps = [...mbx.querySelectorAll('td.rjpv')].map((td) => cleanCell(td.textContent)).filter(Boolean);
  if (jps[0]) feed.P645JP1 = jps[0];
  if (jps[1]) feed.P645JP2 = jps[1];
  return feed;
}

/**
 * Parses archived HTML blocks (`dayContent.a`, `b`, `c`) into structured `<ResultCards>` items
 * using DOMParser so 1985–2026 archived draws gain clickable 4D history links, Share buttons,
 * consistent logos, localized dates, and clean grids.
 */
export function parsePastHtmlCards(dayContent: PastDayContent | null, isoDate: string): ParsedPastItem[] {
  if (!dayContent || typeof DOMParser === 'undefined') return [];
  const parser = new DOMParser();
  const items: ParsedPastItem[] = [];
  let toto5dFeed: Partial<Standard4DFeed> | null = null;
  let toto6dFeed: Partial<Standard4DFeed> | null = null;

  for (const section of [dayContent.a, dayContent.b, dayContent.c]) {
    if (!section) continue;
    const doc = parser.parseFromString(section, 'text/html');
    const mbxNodes = [...doc.querySelectorAll('div.mbx')];
    for (const mbx of mbxNodes) {
      const headerCell = mbx.querySelector('table.rtb table.rtb tr td:last-child') || mbx.querySelector('tr');
      const headerText = cleanCell(headerCell?.textContent);
      if (!headerText) continue;

      const op = detectOperator(mbx, headerText);
      if (!op) continue;

      if (op === 'T' && /5D/i.test(headerText)) {
        toto5dFeed = { ...(toto5dFeed || {}), ...parseToto5D(mbx, isoDate) };
        continue;
      }
      if (op === 'T' && /6D/i.test(headerText)) {
        toto6dFeed = { ...(toto6dFeed || {}), ...parseToto6D(mbx, isoDate) };
        continue;
      }
      if (op === 'T' && /Lotto/i.test(headerText)) {
        items.push({ kind: 'totoLotto', op: 'T', feed: parseTotoLotto(mbx, isoDate) });
        continue;
      }
      if (op === 'D' && /3\+3D/i.test(headerText)) {
        items.push({ kind: 'damacai3p3d', op: 'D', feed: parseDamacai3Plus3D(mbx, isoDate) });
        continue;
      }
      if (op === 'M' && /Jackpot Gold/i.test(headerText)) {
        items.push({ kind: 'magnumGold', op: 'M', feed: parseMagnumGold(mbx, isoDate) });
        continue;
      }
      if (op === 'M' && /Life/i.test(headerText)) {
        items.push({ kind: 'magnumLife', op: 'M', feed: parseMagnumLife(mbx, isoDate) });
        continue;
      }
      if (op === 'B' && /3D/i.test(headerText)) {
        items.push({ kind: 'sabah3d', op: 'B', feed: parseSabah3D(mbx, isoDate) });
        continue;
      }
      if (op === 'B' && /Lotto/i.test(headerText)) {
        items.push({ kind: 'sabahLotto', op: 'B', feed: parseSabahLotto(mbx, isoDate) });
        continue;
      }
      if (/4D|Damacai|CashSweep/i.test(headerText)) {
        items.push({ kind: 'std4d', op, feed: parseStandard4DFeed(mbx, isoDate) });
      } else {
        items.push({ kind: 'htmlFallback', op, html: `<div class="mbx">${mbx.innerHTML}</div>` });
      }
    }
  }

  if (toto5dFeed || toto6dFeed) {
    items.push({
      kind: 'toto5d6d',
      op: 'T',
      feed: {
        DD: toto5dFeed?.DD || toto6dFeed?.DD || formatIsoToFeedDD(isoDate),
        DN: toto5dFeed?.DN || toto6dFeed?.DN || '',
        LS: '0',
        ...(toto5dFeed || {}),
        ...(toto6dFeed || {})
      }
    });
  }

  return items;
}
