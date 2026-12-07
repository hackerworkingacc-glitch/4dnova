export type Lang = 'en' | 'zh';

export interface Standard4DFeed {
  DD?: string;
  DN?: string;
  LS?: string;
  P1?: string;
  P2?: string;
  P3?: string;
  ZODIAC?: string;
  JP1?: string;
  JP2?: string;
  JP3?: string;
  [key: string]: string | undefined;
}

export interface WestFeedData {
  D?: Standard4DFeed;
  D6?: Standard4DFeed;
  M?: Standard4DFeed;
  G?: Standard4DFeed;
  N?: Standard4DFeed;
  T?: Standard4DFeed;
  MJG?: Standard4DFeed;
}

export interface EastFeedData {
  K?: Standard4DFeed;
  B?: Standard4DFeed;
  W?: Standard4DFeed;
}

export interface SgFeedData {
  S?: Standard4DFeed;
  G?: Standard4DFeed;
}

export interface CambodiaFeedData {
  G?: Standard4DFeed;
  N?: Standard4DFeed;
  P?: Standard4DFeed;
  H?: Standard4DFeed;
}

export type OperatorCode = 'M' | 'D' | 'T' | 'K' | 'B' | 'W' | 'S' | 'G' | 'N' | 'P' | 'H';

// Compact history draw record: [op, date, p1, p2, p3, specials[], consolations[]]
export type HistoryDrawRecord = [
  OperatorCode,
  string,
  string,
  string,
  string,
  string[],
  string[]
];

export type DictSourceKey = 'magnum' | 'sportstoto' | 'damacai' | 'tpk';

// [en, zh]
export type DictionaryEntry = [string, string];
export type DictionaryDatabase = Record<DictSourceKey, Record<string, DictionaryEntry>>;

export interface CompactDrawData {
  p1: string;
  p2: string;
  p3: string;
  s: string[];
  c: string[];
  dn?: string;
}

export interface PastDayContent {
  a?: string;
  b?: string;
  c?: string;
  g?: CompactDrawData;
  n?: CompactDrawData;
  p?: CompactDrawData;
  h?: CompactDrawData;
  ops?: Partial<Record<OperatorCode, CompactDrawData>>;
}

export interface InfoPageEntry {
  title: string;
  heading: string;
  html: string;
}
