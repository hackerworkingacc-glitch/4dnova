import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Flame,
  Snowflake,
  Scale,
  Trophy,
  RefreshCw,
  Copy,
  Check,
  Search,
  Wand2,
  ArrowUpRight,
  BarChart3,
  Clock,
  Info,
  RotateCcw
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { ShareMenuButton } from '../components/ShareBar';
import { loadHistoryMeta, loadHistoryShardForNumber } from '../utils/historyShard';
import type { DictionaryDatabase, DictSourceKey, OperatorCode } from '../types/lottery';

type ScopeCode = 'ALL' | OperatorCode;
type StrategyId = 'hot' | 'cold' | 'balanced' | 'jackpot';

interface HotNumberItem {
  num: string;
  recentHits: number;
  allTimeHits: number;
  top3Hits: number;
  lastDate: string;
}

interface OverdueNumberItem {
  num: string;
  allTimeHits: number;
  top3Hits: number;
  lastDate: string;
  daysSince: number;
}

interface OperatorAnalytics {
  latestDate: string;
  totalDraws: number;
  totalRecords: number;
  digitSampled: number;
  hotNumbers: HotNumberItem[];
  overdueNumbers: OverdueNumberItem[];
  digitFreq: number[][];
  dailyPicks: {
    hot: string[];
    cold: string[];
    balanced: string[];
    jackpot: [string, string][];
  };
}

interface AiAnalyticsPayload {
  generatedAt: string;
  earliestDate: string;
  latestDate: string;
  totalDraws: number;
  totalRecords: number;
  operators: Record<ScopeCode, OperatorAnalytics>;
}

interface LiveNumStat {
  totalHits: number;
  top3Hits: number;
  lastDate: string;
}

interface DreamMatchItem {
  num: string;
  source: DictSourceKey;
  en: string;
  zh: string;
  matchedTerm: string;
  score: number;
}

const SCOPE_OPTIONS: { code: ScopeCode; en: string; zh: string; logo?: string }[] = [
  { code: 'ALL', en: 'All Operators', zh: '全部博彩' },
  { code: 'M', en: 'Magnum', zh: '万能', logo: '/images/logo_magnum.gif' },
  { code: 'D', en: 'Damacai', zh: '大马彩', logo: '/images/logo_damacai.gif' },
  { code: 'T', en: 'SportsToto', zh: '多多', logo: '/images/logo_toto.gif' },
  { code: 'S', en: 'Singapore', zh: '新加坡', logo: '/images/logo_sg4d.gif' },
  { code: 'B', en: 'Sabah 88', zh: '沙巴88', logo: '/images/logo_sabah88.gif' },
  { code: 'K', en: 'STC 4D', zh: '山打根', logo: '/images/logo_stc4d.gif' },
  { code: 'W', en: 'CashSweep', zh: '砂劳越', logo: '/images/logo_cashsweep.gif' },
  { code: 'G', en: 'Grand Dragon', zh: '豪龙', logo: '/images/logo_gdlotto.jpg' },
  { code: 'N', en: 'Nine Lotto', zh: '9Lotto', logo: '/images/logo_9lotto.jpg' },
  { code: 'P', en: 'Perdana 4D', zh: 'Perdana', logo: '/images/logo_perdana.jpg' },
  { code: 'H', en: 'Lucky Hari Hari', zh: '天天好运', logo: '/images/logo_harihari.jpg' }
];

const SOURCE_LABELS: Record<DictSourceKey, { en: string; zh: string; badge: string }> = {
  magnum: { en: 'Magnum', zh: '万能', badge: 'bg-[#FEF08A] text-[#713F12]' },
  sportstoto: { en: 'Toto', zh: '多多', badge: 'bg-[#FECACA] text-[#7F1D1D]' },
  damacai: { en: 'Damacai', zh: '大马彩', badge: 'bg-[#BFDBFE] text-[#1E3A8A]' },
  tpk: { en: 'Tua Pek Kong', zh: '大伯公', badge: 'bg-[#EEDBA8] text-[#4A3C22]' }
};

const EN_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'under', 'about',
  'last', 'night', 'dream', 'dreamt', 'dreamed', 'dreaming', 'saw', 'see', 'seen', 'was',
  'were', 'had', 'have', 'has', 'are', 'but', 'not', 'you', 'your', 'our', 'their', 'his',
  'her', 'she', 'him', 'they', 'them', 'very', 'some', 'many', 'one', 'two', 'big', 'small',
  'eating', 'ate', 'going', 'went', 'got', 'get', 'near', 'next', 'around', 'then', 'when',
  'while', 'today', 'yesterday', 'morning', 'evening', 'lucky', 'number', 'numbers', 'birthday'
]);

const ZH_STOP_PHRASES = [
  '昨天晚上', '昨晚', '今天', '刚才', '梦到了', '梦见了', '梦到', '梦见', '做梦',
  '看到', '看见', '遇到', '碰到', '出现', '一起', '一只', '一条', '一个', '一群',
  '很多', '非常', '突然', '然后', '接着', '正在', '里面', '外面', '旁边', '生日',
  '车牌', '号码', '幸运', '想要', '买字', '给我', '推荐', '一下', '什么', '时候'
];

const ZH_STOP_CHARS = new Set([
  '我', '你', '他', '她', '它', '们', '的', '了', '在', '是', '有', '和', '跟', '与',
  '去', '来', '到', '上', '下', '中', '里', '外', '把', '被', '很', '太', '也', '都',
  '就', '又', '还', '一', '个', '只', '条', '张', '件', '位', '梦', '见', '看', '吃'
]);

function pickWeightedDigit(weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return Math.floor(Math.random() * 10);
  let r = Math.random() * total;
  for (let d = 0; d < 10; d++) {
    r -= weights[d];
    if (r <= 0) return d;
  }
  return 9;
}

function isBalanced4D(numStr: string): boolean {
  let odd = 0;
  let big = 0;
  let sum = 0;
  const seen = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const d = Number(numStr[i]);
    if (d % 2 === 1) odd++;
    if (d >= 5) big++;
    sum += d;
    seen.add(d);
  }
  return odd === 2 && big === 2 && sum >= 15 && sum <= 22 && seen.size >= 3;
}

function describeNumberTraits(num: string, isZh: boolean): string[] {
  let odd = 0;
  let big = 0;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const d = Number(num[i]);
    if (d % 2 === 1) odd++;
    if (d >= 5) big++;
    sum += d;
  }
  const even = 4 - odd;
  const small = 4 - big;
  return isZh
    ? [`奇偶 ${odd}:${even}`, `大小 ${big}:${small}`, `和值 ${sum}`]
    : [`Odd/Even ${odd}:${even}`, `Big/Small ${big}:${small}`, `Sum ${sum}`];
}

function lookupDictFor4D(
  dict: DictionaryDatabase | null,
  num4d: string
): { en: string; zh: string; source: DictSourceKey; num: string } | null {
  if (!dict) return null;
  const exactOrder: DictSourceKey[] = ['magnum', 'sportstoto', 'damacai'];
  for (const src of exactOrder) {
    const hit = dict[src]?.[num4d];
    if (hit && (hit[0] || hit[1])) {
      return { en: hit[0] || '', zh: hit[1] || '', source: src, num: num4d };
    }
  }
  // Fallback: Tua Pek Kong 3D suffix match (last 3 digits)
  const tail3 = num4d.slice(1);
  const tpkHit = dict.tpk?.[tail3];
  if (tpkHit && (tpkHit[0] || tpkHit[1])) {
    return { en: tpkHit[0] || '', zh: tpkHit[1] || '', source: 'tpk', num: tail3 };
  }
  return null;
}

function formatSingleLangLabel(en: string, zh: string, isZh: boolean): string {
  const cleanZh = (zh || '').trim();
  const cleanEn = (en || '').trim();
  if (isZh) return cleanZh && cleanZh !== '—' ? cleanZh : cleanEn;
  return cleanEn && cleanEn !== '—' ? cleanEn : cleanZh;
}

function generateLivePicks(opData: OperatorAnalytics, strategy: StrategyId): { picks: string[]; pairs: [string, string][] } {
  const hotWeights = opData.digitFreq.map((arr) => arr.map((v) => Math.max(1, v * v)));
  const coldWeights = opData.digitFreq.map((arr) => {
    const maxV = Math.max(...arr, 1);
    return arr.map((v) => Math.max(1, (maxV - v + 1) * (maxV - v + 1)));
  });

  if (strategy === 'hot') {
    const set = new Set<string>();
    const pool = opData.hotNumbers;
    if (pool.length > 0) {
      set.add(pool[Math.floor(Math.random() * Math.min(pool.length, 8))].num);
    }
    let guard = 0;
    while (set.size < 4 && guard++ < 200) {
      const n = [0, 1, 2, 3].map((p) => pickWeightedDigit(hotWeights[p])).join('');
      set.add(n);
    }
    return { picks: [...set], pairs: [] };
  }

  if (strategy === 'cold') {
    const set = new Set<string>();
    const pool = opData.overdueNumbers;
    if (pool.length > 0) {
      set.add(pool[Math.floor(Math.random() * Math.min(pool.length, 8))].num);
    }
    let guard = 0;
    while (set.size < 4 && guard++ < 200) {
      const n = [0, 1, 2, 3].map((p) => pickWeightedDigit(coldWeights[p])).join('');
      set.add(n);
    }
    return { picks: [...set], pairs: [] };
  }

  if (strategy === 'balanced') {
    const set = new Set<string>();
    let guard = 0;
    while (set.size < 4 && guard++ < 800) {
      const n = [0, 1, 2, 3].map((p) => pickWeightedDigit(opData.digitFreq[p])).join('');
      if (isBalanced4D(n)) set.add(n);
    }
    while (set.size < 4) {
      set.add(String(Math.floor(Math.random() * 10000)).padStart(4, '0'));
    }
    return { picks: [...set], pairs: [] };
  }

  // Jackpot pair: 2 pairs of (Hot/Momentum + Overdue/Balanced)
  const hPool = opData.hotNumbers;
  const cPool = opData.overdueNumbers;
  const pickHot = () =>
    Math.random() < 0.5 && hPool.length > 0
      ? hPool[Math.floor(Math.random() * Math.min(hPool.length, 10))].num
      : [0, 1, 2, 3].map((p) => pickWeightedDigit(hotWeights[p])).join('');
  const pickColdOrBal = () => {
    if (Math.random() < 0.5 && cPool.length > 0) {
      return cPool[Math.floor(Math.random() * Math.min(cPool.length, 10))].num;
    }
    for (let i = 0; i < 200; i++) {
      const n = [0, 1, 2, 3].map((p) => pickWeightedDigit(opData.digitFreq[p])).join('');
      if (isBalanced4D(n)) return n;
    }
    return [0, 1, 2, 3].map((p) => pickWeightedDigit(coldWeights[p])).join('');
  };

  const pairs: [string, string][] = [];
  const used = new Set<string>();
  while (pairs.length < 2) {
    const a = pickHot();
    let b = pickColdOrBal();
    if (b === a) b = String((Number(a) + 1379) % 10000).padStart(4, '0');
    const key = `${a}-${b}`;
    if (!used.has(key)) {
      used.add(key);
      pairs.push([a, b]);
    }
  }
  return { picks: pairs.flat(), pairs };
}

function decodeDreamPrompt(
  query: string,
  dict: DictionaryDatabase | null
): { matches: DreamMatchItem[]; extractedNums: string[]; synthesized: string[] } {
  const raw = query.trim();
  if (!raw) return { matches: [], extractedNums: [], synthesized: [] };

  // 1. Extract explicit 4D numbers or dates (e.g. 1995-08-18 -> 1995, 0818, 9508)
  const extractedSet = new Set<string>();
  const explicit4 = raw.match(/\b\d{4}\b/g) || [];
  for (const m of explicit4) extractedSet.add(m);

  const dateMatch = raw.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (dateMatch) {
    const [, yyyy, mm, dd] = dateMatch;
    const m2 = mm.padStart(2, '0');
    const d2 = dd.padStart(2, '0');
    extractedSet.add(`${m2}${d2}`);
    extractedSet.add(`${yyyy.slice(2)}${m2}`);
    extractedSet.add(`${d2}${m2}`);
  } else {
    const allDigits = raw.replace(/\D/g, '');
    if (allDigits.length >= 4 && extractedSet.size === 0) {
      extractedSet.add(allDigits.slice(0, 4));
      if (allDigits.length >= 8) extractedSet.add(allDigits.slice(-4));
    }
  }

  const matches: DreamMatchItem[] = [];
  if (dict) {
    // Prepare English single tokens + 2-word bigrams (e.g. "black cat", "gold coin", "new car")
    const rawEnWords = raw.toLowerCase().match(/[a-z]{2,}/g) || [];
    const enBigrams = new Set<string>();
    for (let i = 0; i < rawEnWords.length - 1; i++) {
      const w1 = rawEnWords[i];
      const w2 = rawEnWords[i + 1];
      if (EN_STOP_WORDS.has(w1) && EN_STOP_WORDS.has(w2)) continue;
      if (w1.length >= 3 && w2.length >= 3) {
        const s1 = w1.endsWith('s') && w1.length > 4 ? w1.slice(0, -1) : w1;
        const s2 = w2.endsWith('s') && w2.length > 4 ? w2.slice(0, -1) : w2;
        enBigrams.add(`${w1} ${w2}`);
        enBigrams.add(`${s1} ${s2}`);
        if (w1 === 'eating' || w1 === 'ate') enBigrams.add(`eat ${s2}`);
      }
    }

    const enTokens = rawEnWords.filter((w) => w.length >= 3 && !EN_STOP_WORDS.has(w));
    const enSet = new Set<string>();
    for (const w of enTokens) {
      enSet.add(w);
      if (w.endsWith('s') && w.length > 4) enSet.add(w.slice(0, -1));
      if (w.endsWith('ing') && w.length > 5) enSet.add(w.slice(0, -3));
    }

    // Prepare Chinese phrases (remove common dream filler words)
    let zhCleaned = raw;
    for (const phrase of ZH_STOP_PHRASES) {
      zhCleaned = zhCleaned.split(phrase).join(' ');
    }
    const zhChunks = zhCleaned.match(/[\u4e00-\u9fff]+/g) || [];
    const zhNgrams = new Set<string>();
    for (const chunk of zhChunks) {
      const len = chunk.length;
      for (let size = Math.min(4, len); size >= 2; size--) {
        for (let i = 0; i <= len - size; i++) {
          const gram = chunk.slice(i, i + size);
          if (![...gram].every((ch) => ZH_STOP_CHARS.has(ch))) {
            zhNgrams.add(gram);
          }
        }
      }
      if (len === 1 && !ZH_STOP_CHARS.has(chunk)) {
        zhNgrams.add(chunk);
      }
    }
    // Also keep single meaningful nouns if no 2-char hits later
    const zhSingleNouns = new Set<string>();
    for (const chunk of zhChunks) {
      for (const ch of chunk) {
        if (!ZH_STOP_CHARS.has(ch)) zhSingleNouns.add(ch);
      }
    }

    const sources: DictSourceKey[] = ['magnum', 'sportstoto', 'damacai', 'tpk'];
    const bestByConcept = new Map<string, DreamMatchItem>();

    const scoreEntry = (src: DictSourceKey, num: string, en: string, zh: string) => {
      const enLow = (en || '').toLowerCase().trim();
      const zhClean = (zh || '').trim();
      let bestScore = 0;
      let matchedTerm = '';

      // Chinese phrase matching (exact > substring)
      for (const gram of zhNgrams) {
        if (!zhClean) continue;
        if (zhClean === gram) {
          const sc = 135 + gram.length * 18 + (src === 'magnum' ? 4 : 0);
          if (sc > bestScore) {
            bestScore = sc;
            matchedTerm = gram;
          }
        } else if (zhClean.includes(gram)) {
          const sc = 78 + gram.length * 14 - Math.min(20, zhClean.length * 2);
          if (sc > bestScore) {
            bestScore = sc;
            matchedTerm = gram;
          }
        }
      }

      // English 2-word phrase matching (highest EN priority: e.g. "black cat", "eat durian", "gold coin")
      for (const bi of enBigrams) {
        if (!enLow) continue;
        if (enLow === bi) {
          const sc = 210 + bi.length * 4;
          if (sc > bestScore) {
            bestScore = sc;
            matchedTerm = bi;
          }
        } else if (enLow.includes(bi)) {
          const sc = 155 + bi.length * 3 - Math.min(20, enLow.length);
          if (sc > bestScore) {
            bestScore = sc;
            matchedTerm = bi;
          }
        }
      }

      // English whole-word matching
      for (const tok of enSet) {
        if (!enLow) continue;
        if (enLow === tok) {
          const sc = 120 + tok.length * 4;
          if (sc > bestScore) {
            bestScore = sc;
            matchedTerm = tok;
          }
        } else if (new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(enLow)) {
          const sc = 78 + tok.length * 3 - Math.min(18, enLow.length);
          if (sc > bestScore) {
            bestScore = sc;
            matchedTerm = tok;
          }
        }
      }

      // Single Chinese char fallback (only if entry itself is 1-2 chars and closely related)
      if (bestScore === 0 && zhClean && zhClean.length <= 2) {
        for (const ch of zhSingleNouns) {
          if (zhClean === ch) {
            bestScore = 55;
            matchedTerm = ch;
            break;
          } else if (zhClean.includes(ch)) {
            bestScore = 36;
            matchedTerm = ch;
            break;
          }
        }
      }

      if (bestScore > 0) {
        // Deduplicate by normalized concept label so identical concepts (e.g. "Cat" across 3 operators) don't repeat
        const conceptKey = zhClean || enLow;
        const prev = bestByConcept.get(conceptKey);
        if (!prev || bestScore > prev.score) {
          bestByConcept.set(conceptKey, {
            num,
            source: src,
            en: en || '',
            zh: zh || '',
            matchedTerm,
            score: bestScore
          });
        }
      }
    };

    for (const src of sources) {
      const table = dict[src];
      if (!table) continue;
      for (const [num, pair] of Object.entries(table)) {
        scoreEntry(src, num, pair[0] || '', pair[1] || '');
      }
    }

    // Diversify matched terms & unique EN/ZH labels so all 8 cards are distinct and high-signal
    const sorted = [...bestByConcept.values()].sort((a, b) => b.score - a.score);
    const termCounts = new Map<string, number>();
    const numSeen = new Set<string>();
    const enSeen = new Set<string>();
    for (const item of sorted) {
      if (matches.length >= 8) break;
      if (numSeen.has(item.num)) continue;
      const enKey = item.en.trim().toLowerCase();
      if (enKey && enSeen.has(enKey)) continue;
      const tc = termCounts.get(item.matchedTerm) || 0;
      if (tc >= 3 && sorted.length > 6) continue;
      numSeen.add(item.num);
      if (enKey) enSeen.add(enKey);
      termCounts.set(item.matchedTerm, tc + 1);
      matches.push(item);
    }
  }

  // Synthesize 3 combined 4D lucky numbers from matches + extracted numbers
  const synthSet = new Set<string>();
  for (const n of extractedSet) {
    if (/^\d{4}$/.test(n)) synthSet.add(n);
  }
  for (const m of matches) {
    if (synthSet.size >= 4) break;
    if (m.num.length === 4) {
      synthSet.add(m.num);
    } else if (m.num.length === 3) {
      // Pad 3D TPK number with lucky lead digit derived deterministically from prompt
      let hash = 0;
      for (let i = 0; i < raw.length; i++) hash = (hash * 31 + raw.charCodeAt(i)) % 1000;
      synthSet.add(`${hash % 10}${m.num}`);
    }
  }
  // If user typed something abstract with 0 dictionary hits, deterministically hash into 2 inspiration 4D numbers
  if (synthSet.size === 0) {
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const n1 = String(Math.abs(h) % 10000).padStart(4, '0');
    const n2 = String(Math.abs(Math.imul(h, 2654435761)) % 10000).padStart(4, '0');
    synthSet.add(n1);
    synthSet.add(n2 === n1 ? '1688' : n2);
  }

  return {
    matches,
    extractedNums: [...extractedSet],
    synthesized: [...synthSet].slice(0, 4)
  };
}

export const AiPicksPage: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();

  const [analytics, setAnalytics] = useState<AiAnalyticsPayload | null>(null);
  const [dict, setDict] = useState<DictionaryDatabase | null>(null);
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState<ScopeCode>('ALL');
  const [strategy, setStrategy] = useState<StrategyId>('hot');

  // Active generated picks (null means show today's deterministic dailyPicks)
  const [customPicks, setCustomPicks] = useState<{ picks: string[]; pairs: [string, string][] } | null>(null);
  const [rolling, setRolling] = useState(false);
  const [rollingDisplay, setRollingDisplay] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  // Real 42-year history stats cache for currently shown generated picks
  const [numStats, setNumStats] = useState<Record<string, LiveNumStat>>({});

  // Dream / Inspiration decoder state
  const [dreamInput, setDreamInput] = useState('');
  const [decodedPrompt, setDecodedPrompt] = useState('');

  const rollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/data/ai-analytics.json?v=1', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/data/dictionary.json?v=5', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))
    ])
      .then(([aiData, dictData]) => {
        if (cancelled) return;
        if (aiData) setAnalytics(aiData);
        if (dictData) setDict(dictData);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (rollTimerRef.current) window.clearInterval(rollTimerRef.current);
    };
  }, []);

  // Reset custom picks when scope or strategy changes so users see Today's Featured Picks first
  useEffect(() => {
    setCustomPicks(null);
    setRolling(false);
  }, [scope, strategy]);

  const opData: OperatorAnalytics | null = useMemo(() => {
    if (!analytics) return null;
    return analytics.operators[scope] || analytics.operators.ALL || null;
  }, [analytics, scope]);

  const activeNumbers = useMemo(() => {
    if (!opData) return { picks: [] as string[], pairs: [] as [string, string][] };
    if (customPicks) return customPicks;
    if (strategy === 'jackpot') {
      return {
        picks: opData.dailyPicks.jackpot.flat(),
        pairs: opData.dailyPicks.jackpot
      };
    }
    return {
      picks: opData.dailyPicks[strategy],
      pairs: [] as [string, string][]
    };
  }, [opData, customPicks, strategy]);

  // Fetch genuine 42-year history stats from 64 shards for all displayed picks
  useEffect(() => {
    const nums = activeNumbers.picks;
    if (!nums.length) return;
    let cancelled = false;

    Promise.all([
      loadHistoryMeta(),
      ...nums.map((n) => loadHistoryShardForNumber(n).then((res) => ({ n, rows: res.rows })))
    ])
      .then(([meta, ...results]) => {
        if (cancelled) return;
        const opIndex = scope === 'ALL' ? -1 : meta.ops.indexOf(scope as OperatorCode);
        const next: Record<string, LiveNumStat> = {};
        for (const { n, rows } of results) {
          let totalHits = 0;
          let top3Hits = 0;
          let lastDate = '';
          for (const row of rows) {
            if (row[2] !== n) continue; // exact 4D match
            if (opIndex !== -1 && row[0] !== opIndex) continue;
            totalHits++;
            if (row[3] <= 2) top3Hits++;
            const dt = meta.dates[row[1]] || '';
            if (dt && (!lastDate || dt > lastDate)) lastDate = dt;
          }
          next[`${scope}:${n}`] = { totalHits, top3Hits, lastDate };
        }
        setNumStats((prev) => ({ ...prev, ...next }));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeNumbers.picks, scope]);

  const handleReroll = () => {
    if (!opData || rolling) return;
    setRolling(true);
    const count = strategy === 'jackpot' ? 4 : 4;
    let ticks = 0;
    if (rollTimerRef.current) window.clearInterval(rollTimerRef.current);
    rollTimerRef.current = window.setInterval(() => {
      ticks++;
      setRollingDisplay(
        Array.from({ length: count }, () => String(Math.floor(Math.random() * 10000)).padStart(4, '0'))
      );
      if (ticks >= 7) {
        if (rollTimerRef.current) window.clearInterval(rollTimerRef.current);
        rollTimerRef.current = null;
        setCustomPicks(generateLivePicks(opData, strategy));
        setRolling(false);
      }
    }, 55);
  };

  const handleCopyPicks = () => {
    const scopeLabel = SCOPE_OPTIONS.find((s) => s.code === scope);
    const title = isZh
      ? `4D星耀 AI 灵感号 (${scopeLabel?.zh || '全部'})`
      : `4DNova AI Picks (${scopeLabel?.en || 'All'})`;
    const body =
      strategy === 'jackpot'
        ? activeNumbers.pairs.map((p, idx) => `#${idx + 1}: ${p[0]} + ${p[1]}`).join('\n')
        : activeNumbers.picks.join(' · ');
    const text = `${title}\n${body}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const dreamResult = useMemo(() => decodeDreamPrompt(decodedPrompt, dict), [decodedPrompt, dict]);

  const dreamExamples = isZh
    ? [
        '昨晚梦见吃榴莲看到黑猫',
        '梦见大伯公发财和金鱼',
        '坐飞机去海边捡到金条',
        '生日 1995-08-18 买新车'
      ]
    : [
        'Dreamt of eating durian with a black cat',
        'Golden dragon flying over the sea',
        'Found gold coins inside an old house',
        'Birthday 1995-08-18 new car'
      ];

  const strategyMeta: {
    id: StrategyId;
    icon: React.FC<{ className?: string }>;
    en: string;
    zh: string;
    descEn: string;
    descZh: string;
  }[] = [
    {
      id: 'hot',
      icon: Flame,
      en: 'Hot Trend',
      zh: '热号追踪',
      descEn: 'Prioritizes 12-month hot numbers & high-momentum positional digits.',
      descZh: '结合近一年高频热门号与千百十个位近期旺数字。'
    },
    {
      id: 'cold',
      icon: Snowflake,
      en: 'Cold Rebound',
      zh: '冷号回补',
      descEn: 'Targets historically frequent numbers overdue for the longest gap.',
      descZh: '筛选历年常开但近期长期遗漏的回补型号码。'
    },
    {
      id: 'balanced',
      icon: Scale,
      en: 'Balanced Matrix',
      zh: '奇偶大小均衡',
      descEn: 'Enforces 2 Odd : 2 Even, 2 Big : 2 Small & optimal digit sum (15–22).',
      descZh: '严格满足 2奇2偶、2大2小及黄金和值区（15–22）。'
    },
    {
      id: 'jackpot',
      icon: Trophy,
      en: '4D Jackpot Pair',
      zh: '4D 积宝双组配对',
      descEn: 'Pairs a hot momentum 4D with an overdue/balanced partner for Jackpot.',
      descZh: '热号趋势搭配冷号/均衡号，生成双组 4D 积宝配对。'
    }
  ];

  const activeStrategyObj = strategyMeta.find((s) => s.id === strategy) || strategyMeta[0];
  const activeScopeObj = SCOPE_OPTIONS.find((s) => s.code === scope) || SCOPE_OPTIONS[0];
  const positionNames = isZh
    ? ['千位 (第1位)', '百位 (第2位)', '十位 (第3位)', '个位 (第4位)']
    : ['Thousands (1st)', 'Hundreds (2nd)', 'Tens (3rd)', 'Units (4th)'];

  const renderPickCard = (num: string, idx: number, badgeText?: string) => {
    const shownNum = rolling && rollingDisplay[idx] ? rollingDisplay[idx] : num;
    const dictHit = lookupDictFor4D(dict, shownNum);
    const dictLabel = dictHit ? formatSingleLangLabel(dictHit.en, dictHit.zh, isZh) : '';
    const stat = numStats[`${scope}:${shownNum}`];
    const traits = describeNumberTraits(shownNum, isZh);

    return (
      <div
        key={`${idx}-${num}`}
        className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#C89B3C]/60 hover:shadow-md"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="mb-1 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-[#0F1218] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#E6B958] uppercase">
                {badgeText || (isZh ? `灵感 #${idx + 1}` : `PICK #${idx + 1}`)}
              </span>
              {dictHit && (
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${SOURCE_LABELS[dictHit.source].badge}`}>
                  {isZh ? SOURCE_LABELS[dictHit.source].zh : SOURCE_LABELS[dictHit.source].en}
                  {dictHit.source === 'tpk' ? ` ${dictHit.num}` : ''}
                </span>
              )}
            </div>
            <Link
              to={toPath(`/4d-history/${shownNum}`)}
              className={`font-mono-num inline-flex items-center gap-1 text-3xl font-black tracking-[0.14em] text-[#0F1218] transition group-hover:text-[#9A7020] ${
                rolling ? 'opacity-70 blur-[0.5px]' : ''
              }`}
            >
              <span>{shownNum}</span>
              <ArrowUpRight className="h-4 w-4 text-[#C89B3C] opacity-70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
            </Link>
          </div>

          <div className="shrink-0">
            <DreamIllustration
              en={dictHit?.en || ''}
              zh={dictHit?.zh || ''}
              num={dictHit?.num || shownNum}
              source={dictHit?.source || 'tpk'}
              compact
            />
          </div>
        </div>

        {/* Single-language Dream Caption (NO truncate / ellipsis) */}
        <div className="mt-3 min-h-[2.5rem] border-t border-[#F1ECE1] pt-2.5">
          {dictLabel ? (
            <p className="text-[15px] leading-snug font-bold break-words text-[#2A241A]">
              {dictLabel}
            </p>
          ) : (
            <p className="text-sm leading-snug text-gray-500">
              {t('Click number to inspect 42-year draw history', '点击号码查看 42 年历年开彩纪录')}
            </p>
          )}
        </div>

        {/* Real 42-year DB history strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-[#F9F6EE] px-3 py-2 text-xs">
          {stat ? (
            <>
              <span className="font-semibold text-[#5C461B]">
                {stat.totalHits > 0
                  ? t(`${stat.totalHits} hits (${stat.top3Hits} Top 3)`, `开出 ${stat.totalHits} 次 (头二三奖 ${stat.top3Hits})`)
                  : t('Never drawn (exact)', '历年未曾正字开出')}
              </span>
              {stat.lastDate && (
                <span className="font-mono-num text-[10px] text-gray-500">
                  {t(`Last ${stat.lastDate}`, `最近 ${stat.lastDate}`)}
                </span>
              )}
            </>
          ) : (
            <span className="text-gray-400">{t('Checking 42-year archive…', '读取 42 年历史数据…')}</span>
          )}
        </div>

        {/* Number traits */}
        <div className="mt-2 flex flex-wrap gap-1">
          {traits.map((tr) => (
            <span
              key={tr}
              className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600"
            >
              {tr}
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#C89B3C]/30 bg-gradient-to-br from-[#0F1218] via-[#161B26] to-[#1D1A14] p-6 text-white shadow-xl sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#C89B3C]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-56 w-56 rounded-full bg-[#E6B958]/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#C89B3C]/40 bg-[#C89B3C]/15 px-3 py-1 text-xs font-semibold text-[#F0CB75]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t('42-Year Statistical AI Engine', '42 年大数据智能灵感引擎')}</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
              {t('4DNova AI Picks & Trend Radar', '4D星耀 AI 推荐与热冷数据雷达')}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-gray-300 sm:text-base">
              {t(
                'Explore 42 years of real Malaysia, Singapore & Cambodia 4D winning records with hot/overdue analytics, balanced number strategies, and our instant dream-sentence decoder.',
                '基于 1985–2026 年马新柬 9 大博彩真实开彩数据，结合冷热号遗漏分析、千百十个位热度模型与一句话梦境解字，为您提供数据化选号灵感。'
              )}
            </p>
          </div>

          {analytics && (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 backdrop-blur-xs">
                <div className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                  {t('Archive Span', '数据跨度')}
                </div>
                <div className="font-mono-num mt-0.5 text-sm font-bold text-[#F0CB75] sm:text-base">
                  {analytics.earliestDate.slice(0, 4)}–{analytics.latestDate.slice(0, 4)}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 backdrop-blur-xs">
                <div className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                  {t('Total Draws', '开彩总期数')}
                </div>
                <div className="font-mono-num mt-0.5 text-sm font-bold text-white sm:text-base">
                  {analytics.totalDraws.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 backdrop-blur-xs">
                <div className="text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                  {t('Winning Records', '中奖记录数')}
                </div>
                <div className="font-mono-num mt-0.5 text-sm font-bold text-white sm:text-base">
                  {analytics.totalRecords.toLocaleString()}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Operator Scope Selector Pills */}
        <div className="relative mt-6 border-t border-white/10 pt-5">
          <div className="mb-2 text-[11px] font-bold tracking-wider text-gray-400 uppercase">
            {t('Select Operator Scope', '选择分析博彩公司')}
          </div>
          <div className="flex flex-wrap gap-2">
            {SCOPE_OPTIONS.map((opt) => {
              const active = scope === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setScope(opt.code)}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-bold transition ${
                    active
                      ? 'bg-[#C89B3C] text-[#0F1218] shadow-sm'
                      : 'border border-white/15 bg-white/8 text-gray-100 hover:border-[#C89B3C]/60 hover:bg-white/15'
                  }`}
                >
                  {opt.logo ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-2xs">
                      <img src={opt.logo} alt={opt.en} className="h-full w-full object-contain" />
                    </span>
                  ) : (
                    <Sparkles className="h-4 w-4 shrink-0" />
                  )}
                  <span>{isZh ? opt.zh : opt.en}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {loading || !opData ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white/80" />
          ))}
        </div>
      ) : (
        <>
          {/* SECTION 1: AI Strategy Lucky Pick Generator */}
          <section className="mt-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#0F1218] sm:text-2xl">
                  <Sparkles className="h-5 w-5 text-[#C89B3C]" />
                  <span>
                    {t('AI Strategy Lucky Picks', 'AI 策略灵感选号器')}
                    <span className="ml-2 text-sm font-semibold text-[#9A7020]">
                      · {isZh ? activeScopeObj.zh : activeScopeObj.en}
                    </span>
                  </span>
                </h2>
                <p className="mt-1 text-xs text-gray-600 sm:text-sm">
                  {isZh ? activeStrategyObj.descZh : activeStrategyObj.descEn}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {customPicks && (
                  <button
                    type="button"
                    onClick={() => setCustomPicks(null)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3 py-2 text-xs font-semibold text-gray-700 transition hover:bg-[#FBF5E6]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t("Today's Featured", '今日精选')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyPicks}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3.5 py-2 text-xs font-semibold text-gray-800 transition hover:border-[#C89B3C]/60 hover:bg-[#FBF5E6]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? t('Copied!', '已复制') : t('Copy Picks', '复制号码')}</span>
                </button>
                <ShareMenuButton
                  variant="pill"
                  title={t('4DNova AI Picks & 42-Year Trend Radar', '4D星耀 AI 推荐与热冷数据雷达')}
                  text={(() => {
                    const picksStr =
                      strategy === 'jackpot'
                        ? activeNumbers.pairs.map((p) => `${p[0]}+${p[1]}`).join(' | ')
                        : activeNumbers.picks.join(' · ');
                    return isZh
                      ? `4D星耀 AI 推荐 (${activeScopeObj.zh} · ${activeStrategyObj.zh})${picksStr ? `：${picksStr}` : ''}`
                      : `4DNova AI Picks (${activeScopeObj.en} · ${activeStrategyObj.en})${picksStr ? `: ${picksStr}` : ''}`;
                  })()}
                />
                <button
                  type="button"
                  onClick={handleReroll}
                  disabled={rolling}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1218] px-4 py-2 text-xs font-bold text-[#F0CB75] shadow-sm transition hover:bg-[#1E2433] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rolling ? 'animate-spin' : ''}`} />
                  <span>{t('Generate New Picks', '换一批灵感号')}</span>
                </button>
              </div>
            </div>

            {/* Strategy Tabs */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {strategyMeta.map((s) => {
                const Icon = s.icon;
                const active = strategy === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStrategy(s.id)}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? 'border-[#C89B3C] bg-[#FBF5E6] shadow-xs ring-1 ring-[#C89B3C]/30'
                        : 'border-[#E5DFD2] bg-white hover:border-[#C89B3C]/40 hover:bg-[#FCFBF8]'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        active ? 'bg-[#0F1218] text-[#E6B958]' : 'bg-[#F5F0E4] text-[#8C6218]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#0F1218] sm:text-[15px]">
                        {isZh ? s.zh : s.en}
                      </div>
                      <div className="mt-0.5 text-xs text-gray-500">
                        {active
                          ? customPicks
                            ? t('Custom roll', '自定义生成')
                            : t(`Updated ${opData.latestDate}`, `更新于 ${opData.latestDate}`)
                          : t('Select strategy', '点击切换')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Generated Picks Grid */}
            <div key={`${scope}-${strategy}`} className="animate-tab-enter">
              {strategy === 'jackpot' ? (
                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  {activeNumbers.pairs.map((pair, pIdx) => (
                    <div
                      key={`pair-${pIdx}-${pair[0]}-${pair[1]}`}
                      className="rounded-3xl border border-[#C89B3C]/35 bg-gradient-to-br from-[#FBF6E9] to-white p-4 shadow-xs"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1218] px-3 py-1 text-xs font-bold text-[#F0CB75]">
                          <Trophy className="h-3.5 w-3.5" />
                          <span>
                            {t(`4D Jackpot Pair #${pIdx + 1}`, `4D 积宝双组配对 #${pIdx + 1}`)}
                          </span>
                        </span>
                        <span className="font-mono-num text-xs font-bold text-[#8C6218]">
                          {pair[0]} + {pair[1]}
                        </span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {renderPickCard(
                          pair[0],
                          pIdx * 2,
                          isZh ? '热号主力' : 'HOT ANCHOR'
                        )}
                        {renderPickCard(
                          pair[1],
                          pIdx * 2 + 1,
                          isZh ? '冷号/均衡配对' : 'PARTNER'
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {activeNumbers.picks.map((num, idx) => renderPickCard(num, idx))}
                </div>
              )}
            </div>
          </section>

          {/* SECTION 2: One-Sentence Dream & Inspiration Decoder */}
          <section className="mt-10 rounded-3xl border border-[#E5DFD2] bg-white p-5 shadow-xs sm:p-7">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#0F1218]">
                  <Wand2 className="h-5 w-5 text-[#C89B3C]" />
                  <span>{t('One-Sentence Dream & Inspiration Decoder', '一句话梦境 / 灵感解字')}</span>
                </h2>
                <p className="mt-1 text-xs text-gray-600 sm:text-sm">
                  {t(
                    'Type your dream, scene, or lucky date — instantly matches all 31,000 Malaysian 4D & Tua Pek Kong dictionary entries with hand-painted illustrations.',
                    '输入您的梦境、生活灵感或幸运生日，即时智能匹配 31,000 条万能/多多/大马彩与大伯公万字图及南洋手绘插画。'
                  )}
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setDecodedPrompt(dreamInput.trim());
              }}
              className="mt-4 flex flex-col gap-2.5 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={dreamInput}
                  onChange={(e) => setDreamInput(e.target.value)}
                  placeholder={t(
                    'e.g. Dreamt of eating durian with a black cat, or birthday 1995-08-18…',
                    '例如：昨晚梦见吃榴莲看到黑猫，或输入生日 1995-08-18…'
                  )}
                  className="w-full rounded-2xl border border-[#DDD5C5] bg-[#FAF8F4] py-3.5 pr-4 pl-10 text-base text-[#0F1218] placeholder-gray-400 outline-none transition focus:border-[#C89B3C] focus:bg-white focus:ring-2 focus:ring-[#C89B3C]/20"
                />
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#C89B3C] px-6 py-3 text-sm font-bold text-[#0F1218] shadow-xs transition hover:bg-[#D9AB4B]"
              >
                <Sparkles className="h-4 w-4" />
                <span>{t('Decode Inspiration', '立即解字选号')}</span>
              </button>
            </form>

            {/* Quick Example Chips */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-gray-500">
                {t('Try:', '试试看：')}
              </span>
              {dreamExamples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setDreamInput(ex);
                    setDecodedPrompt(ex);
                  }}
                  className="rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-1 text-xs font-medium text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
                >
                  {ex}
                </button>
              ))}
            </div>

            {/* Decoded Output */}
            {decodedPrompt && (
              <div className="mt-6 border-t border-[#EFEAE0] pt-5">
                {/* Synthesized Combined Lucky Numbers */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C89B3C]/35 bg-[#FBF6E9] px-4 py-3">
                  <div>
                    <div className="text-[11px] font-bold tracking-wider text-[#9A7020] uppercase">
                      {t('Combined Inspiration Numbers', '梦境融合灵感号')}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-600">
                      {dreamResult.matches.length > 0
                        ? t(
                            `Matched ${dreamResult.matches.length} dictionary symbol(s) from "${decodedPrompt}"`,
                            `从「${decodedPrompt}」解析出 ${dreamResult.matches.length} 个万字图意象`
                          )
                        : t(
                            `No direct symbol match — generated lucky inspiration hash for "${decodedPrompt}"`,
                            `未直接命中词条，已根据「${decodedPrompt}」生成专属灵感号`
                          )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {dreamResult.synthesized.map((n) => (
                      <Link
                        key={n}
                        to={toPath(`/4d-history/${n}`)}
                        className="font-mono-num inline-flex items-center gap-1 rounded-xl bg-[#0F1218] px-3.5 py-1.5 text-base font-extrabold tracking-[0.12em] text-[#F0CB75] transition hover:bg-[#232A3B]"
                      >
                        <span>{n}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 opacity-80" />
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Matched Dream Illustration Cards */}
                {dreamResult.matches.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {dreamResult.matches.map((m) => {
                      const label = formatSingleLangLabel(m.en, m.zh, isZh);
                      const target4d = m.num.length === 4 ? m.num : `0${m.num}`;
                      return (
                        <Link
                          key={`${m.source}-${m.num}-${m.zh}`}
                          to={toPath(`/4d-history/${target4d}`)}
                          className="group flex flex-col items-center rounded-2xl border border-[#E5DFD2] bg-[#FCFBF8] p-3 text-center transition hover:border-[#C89B3C] hover:bg-white hover:shadow-sm"
                        >
                          <div className="mb-2 flex w-full items-center justify-between gap-1">
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${SOURCE_LABELS[m.source].badge}`}
                            >
                              {isZh ? SOURCE_LABELS[m.source].zh : SOURCE_LABELS[m.source].en}
                            </span>
                            <span className="font-mono-num rounded-md bg-[#0F1218] px-2 py-0.5 text-xs font-extrabold tracking-wider text-white">
                              {m.num}
                            </span>
                          </div>
                          <DreamIllustration
                            en={m.en}
                            zh={m.zh}
                            num={m.num}
                            source={m.source}
                            compact
                          />
                          <div className="mt-2.5 text-xs leading-snug font-bold break-words text-[#0F1218] group-hover:text-[#9A7020]">
                            {label}
                          </div>
                          <div className="mt-1 rounded-full bg-[#F3EAD3] px-2 py-0.5 text-[10px] font-semibold text-[#6F4E12]">
                            {t(`Key: ${m.matchedTerm}`, `关键词：${m.matchedTerm}`)}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* SECTION 3: 42-Year Data Analytics Radar (Hot & Overdue + Digit Position Heatmap) */}
          <section className="mt-10 grid gap-6 lg:grid-cols-2">
            {/* Hot Numbers Leaderboard */}
            <div className="rounded-3xl border border-[#E5DFD2] bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#0F1218]">
                    <Flame className="h-5 w-5 text-rose-600" />
                    <span>{t('12-Month Hot 4D Radar', '近 12 个月热门红字 Top 12')}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {t(
                      `Most frequently drawn in ${activeScopeObj.en} over the last 365 days`,
                      `${activeScopeObj.zh} 近一年内开出次数最多的号码`
                    )}
                  </p>
                </div>
                <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700">
                  {t('Hot', '热门')}
                </span>
              </div>

              <div className="divide-y divide-[#F2EDE3]">
                {opData.hotNumbers.map((item, idx) => {
                  const dHit = lookupDictFor4D(dict, item.num);
                  const dLabel = dHit ? formatSingleLangLabel(dHit.en, dHit.zh, isZh) : '';
                  return (
                    <Link
                      key={item.num}
                      to={toPath(`/4d-history/${item.num}`)}
                      className="flex items-center justify-between gap-3 py-2.5 transition hover:bg-[#FCF9F2]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            idx < 3 ? 'bg-rose-600 text-white' : 'bg-[#F3EFE6] text-gray-600'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-mono-num text-lg font-black tracking-[0.12em] text-[#0F1218]">
                          {item.num}
                        </span>
                        {dLabel && (
                          <span className="text-sm leading-snug font-medium break-words text-gray-700">
                            {dLabel}
                          </span>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">
                          {t(`${item.recentHits}× / 1yr`, `近一年 ${item.recentHits} 次`)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-gray-400">
                          {t(
                            `All-time ${item.allTimeHits} · Top3 ${item.top3Hits}`,
                            `历年 ${item.allTimeHits} 次 · 前三奖 ${item.top3Hits}`
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Overdue Numbers Leaderboard */}
            <div className="rounded-3xl border border-[#E5DFD2] bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#0F1218]">
                    <Clock className="h-5 w-5 text-sky-600" />
                    <span>{t('Overdue Cold 4D Radar', '历年高频超长遗漏 Top 12')}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {t(
                      `Historically strong ${activeScopeObj.en} numbers with the longest absence`,
                      `${activeScopeObj.zh} 历史常开但近期最久未现身的号码`
                    )}
                  </p>
                </div>
                <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700">
                  {t('Overdue', '超长遗漏')}
                </span>
              </div>

              <div className="divide-y divide-[#F2EDE3]">
                {opData.overdueNumbers.map((item, idx) => {
                  const dHit = lookupDictFor4D(dict, item.num);
                  const dLabel = dHit ? formatSingleLangLabel(dHit.en, dHit.zh, isZh) : '';
                  return (
                    <Link
                      key={item.num}
                      to={toPath(`/4d-history/${item.num}`)}
                      className="flex items-center justify-between gap-3 py-2.5 transition hover:bg-[#FCF9F2]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            idx < 3 ? 'bg-sky-600 text-white' : 'bg-[#F3EFE6] text-gray-600'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-mono-num text-lg font-black tracking-[0.12em] text-[#0F1218]">
                          {item.num}
                        </span>
                        {dLabel && (
                          <span className="text-sm leading-snug font-medium break-words text-gray-700">
                            {dLabel}
                          </span>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700">
                          {t(`${item.daysSince.toLocaleString()}d ago`, `遗漏 ${item.daysSince.toLocaleString()} 天`)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-gray-400">
                          {t(
                            `All-time ${item.allTimeHits} · Last ${item.lastDate}`,
                            `历年 ${item.allTimeHits} 次 · ${item.lastDate}`
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 4: 0-9 Positional Digit Heatbars */}
          <section className="mt-8 rounded-3xl border border-[#E5DFD2] bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#0F1218]">
                  <BarChart3 className="h-5 w-5 text-[#C89B3C]" />
                  <span>{t('0–9 Positional Digit Momentum', '千 / 百 / 十 / 个位 0–9 近期热度图')}</span>
                </h3>
                <p className="mt-0.5 text-xs text-gray-500">
                  {t(
                    `Sampled from the latest ${opData.digitSampled.toLocaleString()} winning records in ${activeScopeObj.en}. Gold bars highlight the hottest digits per position.`,
                    `统计自 ${activeScopeObj.zh} 最近 ${opData.digitSampled.toLocaleString()} 条中奖记录，金色柱条代表该位最旺数字。`
                  )}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {opData.digitFreq.map((counts, posIdx) => {
                const maxVal = Math.max(...counts, 1);
                const minVal = Math.min(...counts);
                const hotDigit = counts.indexOf(maxVal);
                const coldDigit = counts.indexOf(minVal);
                return (
                  <div
                    key={posIdx}
                    className="rounded-2xl border border-[#EFEAE0] bg-[#FCFBF8] p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#0F1218]">
                        {positionNames[posIdx]}
                      </span>
                      <span className="font-mono-num text-[11px] font-bold text-[#9A7020]">
                        {t(`Hot ${hotDigit} · Cold ${coldDigit}`, `最旺 ${hotDigit} · 最冷 ${coldDigit}`)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {counts.map((cnt, digit) => {
                        const pct = Math.max(12, Math.round((cnt / maxVal) * 100));
                        const isTop = cnt === maxVal;
                        const isLow = cnt === minVal;
                        return (
                          <div key={digit} className="flex items-center gap-2 text-xs">
                            <span className="font-mono-num w-4 text-center font-bold text-gray-700">
                              {digit}
                            </span>
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#ECE7DC]">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isTop
                                    ? 'bg-gradient-to-r from-[#C89B3C] to-[#E6B958]'
                                    : isLow
                                      ? 'bg-sky-400'
                                      : 'bg-[#0F1218]/65'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono-num w-8 text-right text-[11px] font-medium text-gray-500">
                              {cnt}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 5: Honest Statistical & Responsible-Play Disclaimer */}
          <section className="mt-8 rounded-2xl border border-[#E5DFD2] bg-[#FBF7EE] p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#9A7020]" />
              <div className="text-xs leading-relaxed text-[#5C4B2C]">
                <span className="font-bold text-[#0F1218]">
                  {t('Statistical Entertainment Notice: ', '理性参考声明：')}
                </span>
                {t(
                  'Every official 4D draw is an independent random event — no AI or mathematical model can predict or guarantee future winning numbers. All hot/overdue statistics, positional digit charts, and dream-dictionary picks on this page are compiled from 1985–2026 historical archives for data exploration and entertainment inspiration only. Please play responsibly.',
                  '每一期官方 4D 万字开彩均为独立随机事件，任何 AI 或数学模型都无法准确预测或保证中奖。本页所有冷热号统计、位次热度图及梦境解字灵感均基于 1985–2026 年历年公开开彩数据整理，仅供数据分析与娱乐选号参考，请量力而行、理性投注。'
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
