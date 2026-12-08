import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  Snowflake,
  Scale,
  Trophy,
  RefreshCw,
  ArrowUpRight,
  BarChart3,
  Clock,
  Info,
  RotateCcw
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { MultiSelectLogoDropdown } from '../components/MultiSelectLogoDropdown';
import { ALL_OP_CODES, OPERATORS, OP_META_MAP, WEST_MY_OPS } from '../constants/operators';
import { loadAiAnalytics, loadDictShardFor4D, type Dict4DShard } from '../utils/staticData';
import { loadHistoryMeta, loadHistoryShardForNumber } from '../utils/historyShard';
import type { DictionaryDatabase, DictSourceKey, OperatorCode } from '../types/lottery';

type AiMainTab = 'jackpot' | 'trends' | 'digits';
type TrendSubTab = 'hot' | 'balanced' | 'cold';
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
  operators: Record<'ALL' | OperatorCode, OperatorAnalytics>;
}

interface LiveNumStat {
  totalHits: number;
  top3Hits: number;
  lastDate: string;
}

const JACKPOT_OPERATORS = OPERATORS.filter((o) => WEST_MY_OPS.includes(o.code));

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
  let high = 0;
  let sum = 0;
  const seen = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const d = Number(numStr[i]);
    if (d % 2 === 1) odd++;
    if (d >= 5) high++;
    sum += d;
    seen.add(d);
  }
  return odd === 2 && high === 2 && sum >= 15 && sum <= 22 && seen.size >= 3;
}

function describeNumberTraits(num: string, isZh: boolean): string[] {
  let odd = 0;
  let high = 0;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const d = Number(num[i]);
    if (d % 2 === 1) odd++;
    if (d >= 5) high++;
    sum += d;
  }
  const even = 4 - odd;
  const low = 4 - high;
  return isZh
    ? [`单双 ${odd}:${even}`, `大小(5-9) ${high}:${low}`, `四位总和 ${sum}`]
    : [`Odd/Even ${odd}:${even}`, `Hi/Lo(5–9) ${high}:${low}`, `Sum ${sum}`];
}

function lookupDictFor4D(
  dict: DictionaryDatabase | null,
  num4d: string,
  selectedOps: Set<OperatorCode>
): { en: string; zh: string; source: DictSourceKey; num: string } | null {
  if (!dict) return null;
  const firstOp = selectedOps.size === 1 ? [...selectedOps][0] : undefined;
  const exactOrder: DictSourceKey[] =
    firstOp === 'T'
      ? ['sportstoto', 'magnum', 'damacai']
      : firstOp === 'D'
        ? ['damacai', 'magnum', 'sportstoto']
        : ['magnum', 'sportstoto', 'damacai'];
  for (const src of exactOrder) {
    const hit = dict[src]?.[num4d];
    if (hit && (hit[0] || hit[1])) {
      return { en: hit[0] || '', zh: hit[1] || '', source: src, num: num4d };
    }
  }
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

function combineOperatorAnalytics(
  analytics: AiAnalyticsPayload,
  selectedOps: Set<OperatorCode>,
  allPoolSize: number
): OperatorAnalytics | null {
  if (selectedOps.size === 0) return null;
  if (selectedOps.size >= allPoolSize && selectedOps.size === ALL_OP_CODES.length) {
    return analytics.operators.ALL;
  }
  const codes = [...selectedOps].filter((c) => Boolean(analytics.operators[c]));
  if (codes.length === 0) return null;
  if (codes.length === 1) return analytics.operators[codes[0]];

  const digitFreq = Array.from({ length: 4 }, () => Array(10).fill(0));
  const hotMap = new Map<string, HotNumberItem>();
  const coldMap = new Map<string, OverdueNumberItem>();
  let latestDate = '';
  let totalDraws = 0;
  let totalRecords = 0;
  let digitSampled = 0;

  for (const code of codes) {
    const op = analytics.operators[code];
    if (!op) continue;
    if (op.latestDate > latestDate) latestDate = op.latestDate;
    totalDraws += op.totalDraws;
    totalRecords += op.totalRecords;
    digitSampled += op.digitSampled;
    for (let p = 0; p < 4; p++) {
      for (let d = 0; d < 10; d++) {
        digitFreq[p][d] += op.digitFreq[p]?.[d] || 0;
      }
    }
    for (const item of op.hotNumbers) {
      const prev = hotMap.get(item.num);
      if (!prev) {
        hotMap.set(item.num, { ...item });
      } else {
        prev.recentHits += item.recentHits;
        prev.allTimeHits += item.allTimeHits;
        prev.top3Hits += item.top3Hits;
        if (item.lastDate > prev.lastDate) prev.lastDate = item.lastDate;
      }
    }
    for (const item of op.overdueNumbers) {
      const prev = coldMap.get(item.num);
      if (!prev) {
        coldMap.set(item.num, { ...item });
      } else {
        prev.allTimeHits += item.allTimeHits;
        prev.top3Hits += item.top3Hits;
        if (item.lastDate > prev.lastDate) prev.lastDate = item.lastDate;
        if (item.daysSince < prev.daysSince) prev.daysSince = item.daysSince;
      }
    }
  }

  const hotNumbers = [...hotMap.values()]
    .sort((a, b) => b.recentHits - a.recentHits || b.allTimeHits - a.allTimeHits)
    .slice(0, 12);
  const overdueNumbers = [...coldMap.values()]
    .sort((a, b) => b.daysSince - a.daysSince || b.allTimeHits - a.allTimeHits)
    .slice(0, 12);

  const interleave = (key: 'hot' | 'cold' | 'balanced'): string[] => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 4 && out.length < 4; i++) {
      for (const code of codes) {
        const val = analytics.operators[code]?.dailyPicks[key]?.[i];
        if (val && !seen.has(val)) {
          seen.add(val);
          out.push(val);
          if (out.length === 4) break;
        }
      }
    }
    return out;
  };

  const pairsOut: [string, string][] = [];
  const pairSeen = new Set<string>();
  for (let i = 0; i < 2 && pairsOut.length < 2; i++) {
    for (const code of codes) {
      const p = analytics.operators[code]?.dailyPicks.jackpot?.[i];
      if (p) {
        const key = `${p[0]}-${p[1]}`;
        if (!pairSeen.has(key)) {
          pairSeen.add(key);
          pairsOut.push(p);
          if (pairsOut.length === 2) break;
        }
      }
    }
  }

  return {
    latestDate,
    totalDraws,
    totalRecords,
    digitSampled,
    hotNumbers,
    overdueNumbers,
    digitFreq,
    dailyPicks: {
      hot: interleave('hot'),
      cold: interleave('cold'),
      balanced: interleave('balanced'),
      jackpot: pairsOut
    }
  };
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
      set.add([0, 1, 2, 3].map((p) => pickWeightedDigit(hotWeights[p])).join(''));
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
      set.add([0, 1, 2, 3].map((p) => pickWeightedDigit(coldWeights[p])).join(''));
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

export const AiPicksPage: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();

  const [analytics, setAnalytics] = useState<AiAnalyticsPayload | null>(null);
  const [dict, setDict] = useState<DictionaryDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [activeTab, setActiveTab] = useState<AiMainTab>('jackpot');
  const [trendSubTab, setTrendSubTab] = useState<TrendSubTab>('hot');

  // Jackpot tab only allows West MY operators that actually offer 4D Jackpot Pairs
  const [jackpotOps, setJackpotOps] = useState<Set<OperatorCode>>(() => new Set(WEST_MY_OPS));
  // Hot/Balanced/Cold & Digit Trend tabs support all 11 operators
  const [trendOps, setTrendOps] = useState<Set<OperatorCode>>(() => new Set(WEST_MY_OPS));

  const [customPicks, setCustomPicks] = useState<{ picks: string[]; pairs: [string, string][] } | null>(null);
  const [rolling, setRolling] = useState(false);
  const [rollingDisplay, setRollingDisplay] = useState<string[]>([]);
  const [numStats, setNumStats] = useState<Record<string, LiveNumStat>>({});

  const rollTimerRef = useRef<number | null>(null);

  const loadAiData = React.useCallback(() => {
    setLoading(true);
    setLoadError(false);
    loadAiAnalytics<AiAnalyticsPayload>()
      .then((aiData) => {
        if (aiData) setAnalytics(aiData);
        else setLoadError(true);
      })
      .catch(() => {
        setLoadError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadAiData();
    return () => {
      if (rollTimerRef.current) window.clearInterval(rollTimerRef.current);
    };
  }, [loadAiData]);

  const activeOps = activeTab === 'jackpot' ? jackpotOps : trendOps;
  const activeStrategy: StrategyId = activeTab === 'jackpot' ? 'jackpot' : trendSubTab;
  const activeOpsKey = useMemo(() => [...activeOps].sort().join(','), [activeOps]);

  // Reset custom picks & clear reroll interval whenever tab, sub-tab, or operator selection changes
  useEffect(() => {
    if (rollTimerRef.current) {
      window.clearInterval(rollTimerRef.current);
      rollTimerRef.current = null;
    }
    setCustomPicks(null);
    setRolling(false);
  }, [activeTab, trendSubTab, activeOpsKey]);

  const toggleJackpotOp = (code: OperatorCode) => {
    setJackpotOps((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleTrendOp = (code: OperatorCode) => {
    setTrendOps((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const opData: OperatorAnalytics | null = useMemo(() => {
    if (!analytics) return null;
    return combineOperatorAnalytics(
      analytics,
      activeOps,
      activeTab === 'jackpot' ? WEST_MY_OPS.length : ALL_OP_CODES.length
    );
  }, [analytics, activeOps, activeTab]);

  const activeNumbers = useMemo(() => {
    if (!opData) return { picks: [] as string[], pairs: [] as [string, string][] };
    if (customPicks) return customPicks;
    if (activeStrategy === 'jackpot') {
      return {
        picks: opData.dailyPicks.jackpot.flat(),
        pairs: opData.dailyPicks.jackpot
      };
    }
    return {
      picks: opData.dailyPicks[activeStrategy],
      pairs: [] as [string, string][]
    };
  }, [opData, customPicks, activeStrategy]);

  const scopeBadgeInfo = useMemo(() => {
    const list = [...activeOps];
    if (list.length === 1) {
      const m = OP_META_MAP[list[0]];
      return {
        logo: m?.logo,
        en: m?.shortEn || list[0],
        zh: m?.shortZh || list[0]
      };
    }
    if (list.length === ALL_OP_CODES.length) {
      return { logo: undefined, en: 'All 11 Operators', zh: '全部 11 家' };
    }
    if (list.length === WEST_MY_OPS.length && WEST_MY_OPS.every((c) => activeOps.has(c))) {
      return { logo: undefined, en: 'West MY (3)', zh: '西马三大' };
    }
    return {
      logo: undefined,
      en: list.map((c) => OP_META_MAP[c]?.shortEn || c).join(' · '),
      zh: list.map((c) => OP_META_MAP[c]?.shortZh || c).join(' · ')
    };
  }, [activeOps]);

  // Lazily fetch ONLY the tiny ~9.5 KB dict-4d shards for numbers rendered on screen
  useEffect(() => {
    const nums = new Set<string>(activeNumbers.picks);
    if (activeTab === 'trends' && opData) {
      if (trendSubTab === 'hot') opData.hotNumbers.forEach((item) => nums.add(item.num));
      if (trendSubTab === 'cold') opData.overdueNumbers.forEach((item) => nums.add(item.num));
    }
    if (nums.size === 0) return;

    let cancelled = false;
    const seenSuffix = new Set<string>();
    const targets: string[] = [];
    for (const n of nums) {
      if (!/^\d{4}$/.test(n)) continue;
      const suffix = n.slice(-2);
      if (!seenSuffix.has(suffix)) {
        seenSuffix.add(suffix);
        targets.push(n);
      }
    }

    Promise.all(targets.map((n) => loadDictShardFor4D(n).catch(() => ({}) as Dict4DShard)))
      .then((shards) => {
        if (cancelled) return;
        setDict((prev) => {
          const next: DictionaryDatabase = {
            magnum: { ...(prev?.magnum || {}) },
            sportstoto: { ...(prev?.sportstoto || {}) },
            damacai: { ...(prev?.damacai || {}) },
            tpk: { ...(prev?.tpk || {}) }
          };
          for (const shard of shards) {
            for (const key of ['magnum', 'sportstoto', 'damacai', 'tpk'] as DictSourceKey[]) {
              if (shard[key]) Object.assign(next[key], shard[key]);
            }
          }
          return next;
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeNumbers.picks, activeTab, trendSubTab, opData]);

  // Fetch genuine 42-year history stats from 64 shards across currently selected operators
  useEffect(() => {
    const nums = activeNumbers.picks;
    if (!nums.length || activeOps.size === 0) return;
    let cancelled = false;

    Promise.all([
      loadHistoryMeta(),
      ...nums.map((n) => loadHistoryShardForNumber(n).then((res) => ({ n, rows: res.rows })))
    ])
      .then(([meta, ...results]) => {
        if (cancelled) return;
        const allowedIndices = new Set<number>(
          [...activeOps].map((code) => meta.ops.indexOf(code)).filter((idx) => idx !== -1)
        );
        const next: Record<string, LiveNumStat> = {};
        for (const { n, rows } of results) {
          let totalHits = 0;
          let top3Hits = 0;
          let lastDate = '';
          for (const row of rows) {
            if (row[2] !== n) continue;
            if (!allowedIndices.has(row[0])) continue;
            totalHits++;
            if (row[3] <= 2) top3Hits++;
            const dt = meta.dates[row[1]] || '';
            if (dt && (!lastDate || dt > lastDate)) lastDate = dt;
          }
          next[`${activeOpsKey}:${n}`] = { totalHits, top3Hits, lastDate };
        }
        setNumStats((prev) => ({ ...prev, ...next }));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeNumbers.picks, activeOps, activeOpsKey]);

  const handleReroll = () => {
    if (!opData || rolling) return;
    setRolling(true);
    let ticks = 0;
    if (rollTimerRef.current) window.clearInterval(rollTimerRef.current);
    rollTimerRef.current = window.setInterval(() => {
      ticks++;
      setRollingDisplay(
        Array.from({ length: 4 }, () => String(Math.floor(Math.random() * 10000)).padStart(4, '0'))
      );
      if (ticks >= 7) {
        if (rollTimerRef.current) window.clearInterval(rollTimerRef.current);
        rollTimerRef.current = null;
        setCustomPicks(generateLivePicks(opData, activeStrategy));
        setRolling(false);
      }
    }, 55);
  };

  const renderOperatorDropdown = (isJackpotTab: boolean, rerollLabel?: string) => {
    const opsList = isJackpotTab ? JACKPOT_OPERATORS : OPERATORS;
    return (
      <div className="mt-4 border-t border-[#EFECE4] pt-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold tracking-wider text-[#4B5563] uppercase">
            {isJackpotTab
              ? t(
                  `4D Jackpot Operators (${jackpotOps.size}/${opsList.length})`,
                  `4D 积宝万字公司（已选 ${jackpotOps.size}/${opsList.length}）`
                )
              : t(
                  `Operators (${trendOps.size}/${opsList.length})`,
                  `万字公司（已选 ${trendOps.size}/${opsList.length}）`
                )}
          </span>
        </div>

        <div className="lg:max-w-xl">
          <MultiSelectLogoDropdown
            options={opsList.map((op) => ({
              id: op.code,
              label: isZh ? op.labelZh : op.label,
              logo: op.logo
            }))}
            selected={isJackpotTab ? jackpotOps : trendOps}
            onToggle={isJackpotTab ? toggleJackpotOp : toggleTrendOp}
            onClearAll={() => (isJackpotTab ? setJackpotOps(new Set()) : setTrendOps(new Set()))}
            quickActions={
              isJackpotTab
                ? [
                    {
                      label: t('All West MY (3)', '全选西马三大'),
                      onClick: () => setJackpotOps(new Set(WEST_MY_OPS))
                    }
                  ]
                : [
                    {
                      label: t('West MY', '仅西马'),
                      onClick: () => setTrendOps(new Set(WEST_MY_OPS))
                    },
                    {
                      label: t('Select All', '全选'),
                      onClick: () => setTrendOps(new Set(ALL_OP_CODES))
                    }
                  ]
            }
            placeholder={t('Select 4D operators...', '请选择万字公司...')}
            clearLabel={t('Clear all operators', '清空万字公司')}
            ariaLabel={t('4D Operators', '万字公司选择')}
          />

          {rerollLabel && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleReroll}
                disabled={rolling || !opData}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F1218] px-4 text-xs font-bold whitespace-nowrap text-[#F0CB75] shadow-sm transition hover:bg-[#1E2433] disabled:opacity-50 sm:w-auto sm:text-sm"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${rolling ? 'animate-spin' : ''}`} />
                <span>{rerollLabel}</span>
              </button>
              {customPicks && (
                <button
                  type="button"
                  onClick={() => setCustomPicks(null)}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 text-xs font-semibold whitespace-nowrap text-gray-700 transition hover:bg-[#FBF5E6] sm:w-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t("Today's Featured", '今日精选')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderEmptyOpsPrompt = (isJackpotTab: boolean) => (
    <div className="rounded-xl border border-dashed border-[#D6CDBB] bg-[#FAF8F4] p-6 text-center">
      <p className="text-sm font-semibold text-[#4B5563]">
        {t('Select at least one operator above to view AI analytics.', '请在上方至少选择一家万字公司以查看统计分析。')}
      </p>
      <button
        type="button"
        onClick={() => (isJackpotTab ? setJackpotOps(new Set(WEST_MY_OPS)) : setTrendOps(new Set(WEST_MY_OPS)))}
        className="btn-tactile mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F1218] px-4 text-xs font-bold text-[#E6B958] hover:bg-[#1D2330]"
      >
        {t('Select West MY Operators', '一键恢复西马三大')}
      </button>
    </div>
  );

  const renderPickCard = (
    num: string,
    idx: number,
    badgeText?: string,
    options?: { flat?: boolean; className?: string }
  ) => {
    const shownNum = rolling && rollingDisplay[idx] ? rollingDisplay[idx] : num;
    const dictHit = lookupDictFor4D(dict, shownNum, activeOps);
    const dictLabel = dictHit ? formatSingleLangLabel(dictHit.en, dictHit.zh, isZh) : '';
    const stat = numStats[`${activeOpsKey}:${shownNum}`];
    const traits = describeNumberTraits(shownNum, isZh);
    const isFlat = options?.flat ?? false;

    const innerContent = (
      <div className="flex h-full flex-col justify-between gap-2.5">
        <div className="flex flex-col items-start">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-md bg-[#0F1218] px-2 py-0.5 text-xs font-bold tracking-wider text-[#E6B958] uppercase">
              {badgeText || (isZh ? `心水 #${idx + 1}` : `PICK #${idx + 1}`)}
            </span>
            <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-[#E5DFD2] bg-[#FAF8F4] px-2 py-0.5 text-xs font-bold text-[#4A3C22]">
              {scopeBadgeInfo.logo && (
                <img
                  src={scopeBadgeInfo.logo}
                  alt={scopeBadgeInfo.en}
                  className="h-3.5 w-3.5 shrink-0 rounded-xs object-contain"
                />
              )}
              <span className="truncate">{isZh ? scopeBadgeInfo.zh : scopeBadgeInfo.en}</span>
            </span>
          </div>

          <Link
            to={toPath(`/4d-history/${shownNum}`)}
            target="_blank"
            rel="noopener noreferrer"
            title={t(`Open 4D history for ${shownNum} in new tab`, `在新分页查看 ${shownNum} 历年开彩记录`)}
            className={`font-mono-num inline-flex items-center gap-1 text-2xl leading-tight font-extrabold tracking-[0.06em] text-[#0F1218] transition group-hover:text-[#9A7020] sm:text-[28px] ${
              rolling ? 'opacity-70 blur-[0.5px]' : ''
            }`}
          >
            <span>{shownNum}</span>
            <ArrowUpRight className="h-4 w-4 text-[#C89B3C] opacity-80 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </Link>

          <div className="my-2.5 flex w-full justify-center">
            <DreamIllustration
              en={dictHit?.en || ''}
              zh={dictHit?.zh || ''}
              num={dictHit?.num || shownNum}
              source={dictHit?.source || 'tpk'}
              size="large"
            />
          </div>

          <div className="w-full">
            {dictLabel ? (
              <p className="text-base leading-snug font-bold break-words text-[#2A241A] sm:text-[17px]">{dictLabel}</p>
            ) : (
              <p className="text-xs leading-snug text-[#4B5563]">
                {t('Tap number for 42-year history', '点击号码查看 42 年历年记录')}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-col gap-0.5 rounded-lg bg-[#F9F6EE] px-2.5 py-1.5 text-xs">
            {stat ? (
              <>
                <span className="font-semibold text-[#5C461B] whitespace-nowrap">
                  {stat.totalHits > 0
                    ? t(`${stat.totalHits} hits · Top3: ${stat.top3Hits}`, `中 ${stat.totalHits} 次 · 前三 ${stat.top3Hits}`)
                    : t('No straight hits yet', '历年未曾正字开出')}
                </span>
                {stat.lastDate && (
                  <span className="font-mono-num text-xs whitespace-nowrap text-[#4B5563]">
                    <span className="hidden min-[380px]:inline">{t('Last ', '近 ')}</span>
                    <span>{stat.lastDate}</span>
                  </span>
                )}
              </>
            ) : (
              <span className="text-[#4B5563]">{t('Checking 42-year archive…', '读取 42 年历史数据…')}</span>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {traits.map((tr) => (
              <span key={tr} className="rounded-md bg-[#F3F4F6] px-1.5 py-0.5 text-xs font-semibold text-[#374151] sm:px-2">
                {tr}
              </span>
            ))}
          </div>
        </div>
      </div>
    );

    if (!isFlat) {
      return (
        <div
          key={`${idx}-${num}`}
          className={`group relative overflow-hidden rounded-xl border border-[#E5DFD2] bg-white p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-[#C89B3C]/60 hover:shadow-md sm:p-4 ${options?.className || ''}`}
        >
          <div className="flex items-stretch gap-3 sm:gap-4">
            {/* Left Column: Badges, Number, Meaning, Stats & Trait Pills */}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-[#0F1218] px-2.5 py-0.5 text-xs font-bold tracking-wider text-[#E6B958] uppercase">
                    {badgeText || (isZh ? `心水 #${idx + 1}` : `PICK #${idx + 1}`)}
                  </span>
                  <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-[#E5DFD2] bg-[#FAF8F4] px-2 py-0.5 text-xs font-bold text-[#4A3C22]">
                    {scopeBadgeInfo.logo && (
                      <img
                        src={scopeBadgeInfo.logo}
                        alt={scopeBadgeInfo.en}
                        className="h-3.5 w-3.5 shrink-0 rounded-xs object-contain"
                      />
                    )}
                    <span className="truncate">{isZh ? scopeBadgeInfo.zh : scopeBadgeInfo.en}</span>
                  </span>
                </div>

                <Link
                  to={toPath(`/4d-history/${shownNum}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t(`Open 4D history for ${shownNum} in new tab`, `在新分页查看 ${shownNum} 历年开彩记录`)}
                  className={`font-mono-num inline-flex items-center gap-1 text-[26px] leading-tight font-extrabold tracking-[0.08em] text-[#0F1218] transition group-hover:text-[#9A7020] sm:text-[30px] ${
                    rolling ? 'opacity-70 blur-[0.5px]' : ''
                  }`}
                >
                  <span>{shownNum}</span>
                  <ArrowUpRight className="h-4 w-4 text-[#C89B3C] opacity-80 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                </Link>

                <div className="mt-1">
                  {dictLabel ? (
                    <p className="text-base leading-snug font-bold break-words text-[#2A241A] sm:text-[17px]">{dictLabel}</p>
                  ) : (
                    <p className="text-sm leading-snug text-[#4B5563]">
                      {t('Tap number to inspect 42-year history', '点击号码查看 42 年历年记录')}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg bg-[#F9F6EE] px-2.5 py-1.5 text-xs">
                  {stat ? (
                    <>
                      <span className="font-semibold text-[#5C461B]">
                        {stat.totalHits > 0
                          ? t(`${stat.totalHits} hits (${stat.top3Hits} Top 3)`, `开出 ${stat.totalHits} 次 (头二三奖 ${stat.top3Hits})`)
                          : t('No straight hits yet', '历年未曾正字开出')}
                      </span>
                      {stat.lastDate && (
                        <span className="font-mono-num text-xs text-[#4B5563]">
                          {t(`Last ${stat.lastDate}`, `最近 ${stat.lastDate}`)}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-[#4B5563]">{t('Checking 42-year archive…', '读取 42 年历史数据…')}</span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {traits.map((tr) => (
                    <span key={tr} className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-xs font-semibold text-[#374151]">
                      {tr}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Vertical Dashed Divider + Centered Illustration */}
            <div className="flex shrink-0 items-center border-l border-dashed border-[#D6CDBB] pl-3 sm:pl-4">
              <DreamIllustration
                en={dictHit?.en || ''}
                zh={dictHit?.zh || ''}
                num={dictHit?.num || shownNum}
                source={dictHit?.source || 'tpk'}
                size="large"
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={`${idx}-${num}`}
        className={`group flex min-w-0 flex-col ${options?.className || ''}`}
      >
        {innerContent}
      </div>
    );
  };

  const renderActionHeader = (titleText: string, descText: string, iconNode: React.ReactNode) => (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[18px] leading-snug font-extrabold tracking-tight text-[#111827] sm:text-2xl">
          {iconNode}
          <span>{titleText}</span>
          <span className="text-sm font-semibold whitespace-nowrap text-[#9A7020] sm:text-base">
            · {isZh ? scopeBadgeInfo.zh : scopeBadgeInfo.en}
          </span>
        </h1>
        {analytics && (
          <span className="font-mono-num inline-flex shrink-0 items-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-bold text-[#4B5563]">
            {analytics.earliestDate.slice(0, 4)}–{analytics.latestDate.slice(0, 4)} · {analytics.totalDraws.toLocaleString()}{' '}
            {t('draws', '期')}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-[#374151] sm:text-base">{descText}</p>
    </div>
  );

  const mainTabs: {
    id: AiMainTab;
    en: string;
    shortEn: string;
    zh: string;
    shortZh: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'jackpot', en: '4D Jackpot Pairs', shortEn: '4D Jackpot', zh: '4D 积宝配对', shortZh: '积宝配对', icon: Trophy },
    { id: 'trends', en: 'Hot & Cold', shortEn: 'Hot & Cold', zh: '红字冷门', shortZh: '红字冷门', icon: Flame },
    { id: 'digits', en: '0–9 Digit Trend', shortEn: '0–9 Digits', zh: '千百十个位', shortZh: '千百十个位', icon: BarChart3 }
  ];

  const trendSubTabs: { id: TrendSubTab; en: string; zh: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'hot', en: 'Hot', zh: '红字', icon: Flame },
    { id: 'balanced', en: 'Balanced', zh: '均衡', icon: Scale },
    { id: 'cold', en: 'Overdue', zh: '追冷', icon: Snowflake }
  ];

  const positionNames = isZh
    ? ['千位 (第1位)', '百位 (第2位)', '十位 (第3位)', '个位 (第4位)']
    : ['Thousands (1st)', 'Hundreds (2nd)', 'Tens (3rd)', 'Units (4th)'];

  return (
    <div>
      {/* Flush Sticky 3-Tab Sub-Navbar (matching LiveResults app-grade UX) */}
      <div className="sticky top-16 z-30 border-b border-[#E5DFD2] bg-white/95 shadow-[0_2px_10px_-3px_rgba(15,18,24,0.06)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center sm:px-6">
          <nav
            aria-label={t('AI Analytics Sections', 'AI 数据模块切换')}
            className="no-scrollbar flex w-full flex-nowrap items-stretch overflow-x-auto lg:w-auto"
          >
            {mainTabs.map((tab) => {
              const TabIcon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`btn-tactile relative flex h-12 flex-1 shrink-0 items-center justify-center gap-1 px-2 text-[14px] whitespace-nowrap transition-colors duration-200 sm:h-[52px] sm:flex-none sm:gap-1.5 sm:px-6 sm:text-base ${
                    active
                      ? 'font-extrabold text-[#0F1218]'
                      : 'font-semibold text-[#4B5563] hover:bg-[#FAF8F4] hover:text-[#111827]'
                  }`}
                >
                  <TabIcon className={`h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4 ${active ? 'text-[#C89B3C]' : 'text-gray-400'}`} />
                  <span className="sm:hidden">{isZh ? tab.shortZh : tab.shortEn}</span>
                  <span className="hidden sm:inline">{isZh ? tab.zh : tab.en}</span>
                  {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[#C89B3C]" />}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-5 px-3 pt-3.5 pb-8 sm:space-y-6 sm:px-6 sm:pt-5">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white/80" />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-[#E5DFD2] bg-white p-8 text-center">
            <p className="text-xs font-medium text-[#4B5563] sm:text-sm">
              {t('Unable to load AI analytics right now. Please try again.', '暂时无法加载 AI 数据分析，请点击重试。')}
            </p>
            <button
              type="button"
              onClick={loadAiData}
              className="btn-tactile mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F1218] px-4 text-xs font-bold text-[#E6B958] hover:bg-[#1D2330]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('Retry', '重新加载')}</span>
            </button>
          </div>
        ) : (
          <div key={activeTab} className="animate-tab-enter space-y-5">
            {/* MAIN TAB 1: Dedicated 4D Jackpot Pair Workbench (West MY Jackpot Operators Only) */}
            {activeTab === 'jackpot' && (
              <div className="space-y-4 sm:space-y-5">
                {/* Form / Controls White Card */}
                <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                  {renderActionHeader(
                    t('4D Jackpot Pair Generator', '4D 积宝双组配对'),
                    t(
                      'Pairs a 12-month hot momentum 4D with an overdue/balanced partner across West MY 4D Jackpot operators (Magnum, Damacai & SportsToto).',
                      '结合近一年热门趋势号与冷号/均衡配对号，专为西马三大 4D 积宝玩法（万能、大马彩、多多）组合推荐。'
                    ),
                    <Trophy className="h-4 w-4 shrink-0 text-[#C89B3C] sm:h-5 sm:w-5" />
                  )}
                  {renderOperatorDropdown(true, t('Generate New Pairs', '换一批双组'))}
                </section>

                {/* Results Response White Card */}
                {!opData ? (
                  renderEmptyOpsPrompt(true)
                ) : (
                  <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                    <div key={activeOpsKey} className="animate-tab-enter grid gap-5 lg:grid-cols-2">
                      {activeNumbers.pairs.map((pair, pIdx) => (
                        <div
                          key={`pair-${pIdx}-${pair[0]}-${pair[1]}`}
                          className="rounded-xl border border-[#C89B3C]/40 bg-[#FAF6EC]/65 p-2.5 sm:p-4"
                        >
                          <div className="mb-2.5 flex items-center justify-between gap-2 sm:mb-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1218] px-3 py-1 text-xs font-bold text-[#F0CB75]">
                              <Trophy className="h-3.5 w-3.5" />
                              <span>{t(`4D Jackpot Pair #${pIdx + 1}`, `4D 积宝双组 #${pIdx + 1}`)}</span>
                            </span>
                            <span className="font-mono-num text-sm font-bold text-[#8C6218]">
                              {rolling && rollingDisplay[pIdx * 2] ? rollingDisplay[pIdx * 2] : pair[0]} +{' '}
                              {rolling && rollingDisplay[pIdx * 2 + 1] ? rollingDisplay[pIdx * 2 + 1] : pair[1]}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 divide-x divide-dashed divide-[#D6CDBB] rounded-xl border border-[#E5DFD2] bg-white p-2 shadow-2xs sm:p-4">
                            {renderPickCard(pair[0], pIdx * 2, isZh ? '心水红字' : 'HOT ANCHOR', {
                              flat: true,
                              className: 'pr-2 sm:pr-4',
                            })}
                            {renderPickCard(pair[1], pIdx * 2 + 1, isZh ? '配对号码' : 'PARTNER', {
                              flat: true,
                              className: 'pl-2 sm:pl-4',
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* MAIN TAB 2: Trend Radar (Hot / Balanced / Cold Sub-Tabs) */}
            {activeTab === 'trends' && (
              <div className="space-y-4 sm:space-y-5">
                {/* Form / Controls White Card */}
                <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                  {/* Unified 3 Sub-Tabs: Hot | Balanced | Cold */}
                  <div
                    role="tablist"
                    aria-label={t('Trend Radar Sub-Tabs', '冷热均衡切换')}
                    className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] p-1"
                  >
                    {trendSubTabs.map((sub) => {
                      const SubIcon = sub.icon;
                      const active = trendSubTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setTrendSubTab(sub.id)}
                          className={`btn-tactile flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-sm font-bold whitespace-nowrap transition sm:text-base ${
                            active
                              ? 'bg-[#0F1218] text-[#F0CB75] shadow-xs'
                              : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                          }`}
                        >
                          <SubIcon className={`h-4 w-4 shrink-0 ${active ? 'text-[#E6B958]' : 'text-[#6B7280]'}`} />
                          <span>{isZh ? sub.zh : sub.en}</span>
                        </button>
                      );
                    })}
                  </div>

                  {trendSubTab === 'hot' &&
                    renderActionHeader(
                      t('Hot 4D Picks', '热门红字选号'),
                      t(
                        'Prioritizes 12-month hot numbers & high-momentum positional digits.',
                        '结合近一年高频红字与千百十个位最旺数字组合推荐。'
                      ),
                      <Flame className="h-4 w-4 shrink-0 text-rose-600 sm:h-5 sm:w-5" />
                    )}
                  {trendSubTab === 'balanced' &&
                    renderActionHeader(
                      t('Balanced Matrix 4D Picks', '单双大小均衡选号'),
                      t(
                        'Enforces 2 Odd : 2 Even, 2 High : 2 Low (5–9) & optimal digit sum (15–22).',
                        '严格筛选 2单2双、2大2小(5-9) 及四位总和（15–22）均衡号码。'
                      ),
                      <Scale className="h-4 w-4 shrink-0 text-[#C89B3C] sm:h-5 sm:w-5" />
                    )}
                  {trendSubTab === 'cold' &&
                    renderActionHeader(
                      t('Overdue Rebound 4D Picks', '超长遗漏追冷选号'),
                      t(
                        'Targets historically frequent numbers overdue for the longest gap.',
                        '筛选历年常开但近期长期未开出的超长遗漏回补号码。'
                      ),
                      <Snowflake className="h-4 w-4 shrink-0 text-sky-600 sm:h-5 sm:w-5" />
                    )}

                  {renderOperatorDropdown(
                    false,
                    trendSubTab === 'hot'
                      ? t('Generate New Hot Picks', '换一批红字')
                      : trendSubTab === 'balanced'
                        ? t('Generate Balanced Picks', '换一批均衡号')
                        : t('Generate Cold Picks', '换一批追冷')
                  )}
                </section>

                {/* Results Response White Card */}
                {!opData ? (
                  renderEmptyOpsPrompt(false)
                ) : (
                  <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                    <div key={`${trendSubTab}-${activeOpsKey}`} className="animate-tab-enter space-y-6">
                      {trendSubTab === 'hot' && (
                        <>
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {activeNumbers.picks.map((num, idx) => renderPickCard(num, idx))}
                          </div>

                          <div className="border-t border-[#EFECE4] pt-5">
                            <div className="mb-3.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="flex items-center gap-1.5 text-[16px] font-extrabold text-[#111827] sm:text-lg">
                                  <Flame className="h-4 w-4 shrink-0 text-rose-600" />
                                  <span>{t('12-Month Hot 4D Top 12', '近 12 个月热门红字 Top 12')}</span>
                                </h3>
                                <p className="mt-1 text-sm leading-relaxed text-[#4B5563]">
                                  {t(
                                    `Most frequently drawn in ${scopeBadgeInfo.en} over the last 365 days`,
                                    `${scopeBadgeInfo.zh} 近一年内开出次数最多的号码`
                                  )}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                                {t('Hot', '热门')}
                              </span>
                            </div>

                            <div className="divide-y divide-[#F2EDE3]">
                              {opData.hotNumbers.map((item, idx) => {
                                const dHit = lookupDictFor4D(dict, item.num, activeOps);
                                const dLabel = dHit ? formatSingleLangLabel(dHit.en, dHit.zh, isZh) : '';
                                return (
                                  <Link
                                    key={item.num}
                                    to={toPath(`/4d-history/${item.num}`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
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
                                      <span className="font-mono-num text-lg font-extrabold tracking-[0.12em] text-[#0F1218]">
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
                                      <div className="mt-0.5 text-xs text-[#4B5563]">
                                        {t(
                                          `All-time ${item.allTimeHits} · Top3 ${item.top3Hits}`,
                                          `历年 ${item.allTimeHits} 次 · 头二三奖 ${item.top3Hits}`
                                        )}
                                      </div>
                                    </div>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}

                      {trendSubTab === 'balanced' && (
                        <>
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {activeNumbers.picks.map((num, idx) => renderPickCard(num, idx))}
                          </div>

                          <div className="border-t border-[#EFECE4] pt-5">
                            <div className="mb-3.5 flex items-center justify-between gap-2">
                              <div>
                                <h3 className="flex items-center gap-1.5 text-[16px] font-extrabold text-[#111827] sm:text-lg">
                                  <Scale className="h-4 w-4 shrink-0 text-[#C89B3C]" />
                                  <span>{t('Balanced Matrix Filter Criteria', '均衡矩阵 4 大核心筛选条件')}</span>
                                </h3>
                                <p className="mt-1 text-sm leading-relaxed text-[#4B5563]">
                                  {t(
                                    'Every generated Balanced pick satisfies all four distribution guards weighted by operator digit frequency.',
                                    '每组均衡号码均结合所选公司的千百十个位热度，并同时通过以下 4 项平衡分布校验。'
                                  )}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-[#FBF5E6] px-2.5 py-1 text-xs font-bold text-[#9A7020]">
                                {t('Balanced', '均衡')}
                              </span>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              {[
                                {
                                  label: t('Odd / Even Ratio', '单双比例'),
                                  val: t('2 Odd : 2 Even', '2 单 : 2 双'),
                                  desc: t('Avoids all-odd / all-even extremes', '避开全单或全双极端偏态')
                                },
                                {
                                  label: t('High / Low (5–9)', '大小分布 (5-9)'),
                                  val: t('2 High : 2 Low', '2 大 : 2 小'),
                                  desc: t('Balances digits 5–9 with 0–4', '平衡 5–9 大号与 0–4 小号')
                                },
                                {
                                  label: t('Golden Sum Range', '四位总和区间'),
                                  val: '15 – 22',
                                  desc: t('Sweet spot of historical Top-3 combinations', '历年常见头二三奖四位总和中心区')
                                },
                                {
                                  label: t('Digit Diversity', '数字离散度'),
                                  val: t('3+ Unique Digits', '至少 3 个不同数字'),
                                  desc: t('Filters excessive duplicate repeats', '过滤过多重号，提升排列覆盖')
                                }
                              ].map((rule) => (
                                <div
                                  key={rule.label}
                                  className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/80 p-3.5"
                                >
                                  <div className="text-xs font-bold tracking-wider text-[#4B5563] uppercase">
                                    {rule.label}
                                  </div>
                                  <div className="mt-1 text-sm font-extrabold text-[#111827]">{rule.val}</div>
                                  <p className="mt-1 text-xs text-[#4B5563]">{rule.desc}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {trendSubTab === 'cold' && (
                        <>
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {activeNumbers.picks.map((num, idx) => renderPickCard(num, idx))}
                          </div>

                          <div className="border-t border-[#EFECE4] pt-5">
                            <div className="mb-3.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="flex items-center gap-1.5 text-[16px] font-extrabold text-[#111827] sm:text-lg">
                                  <Clock className="h-4 w-4 shrink-0 text-sky-600" />
                                  <span>{t('Overdue Cold 4D Top 12', '历年高频超长遗漏 Top 12')}</span>
                                </h3>
                                <p className="mt-1 text-sm leading-relaxed text-[#4B5563]">
                                  {t(
                                    `Historically strong ${scopeBadgeInfo.en} numbers with the longest absence`,
                                    `${scopeBadgeInfo.zh} 历史常开但近期最久未现身的号码`
                                  )}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
                                {t('Overdue', '超长遗漏')}
                              </span>
                            </div>

                            <div className="divide-y divide-[#F2EDE3]">
                              {opData.overdueNumbers.map((item, idx) => {
                                const dHit = lookupDictFor4D(dict, item.num, activeOps);
                                const dLabel = dHit ? formatSingleLangLabel(dHit.en, dHit.zh, isZh) : '';
                                return (
                                  <Link
                                    key={item.num}
                                    to={toPath(`/4d-history/${item.num}`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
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
                                      <span className="font-mono-num text-lg font-extrabold tracking-[0.12em] text-[#0F1218]">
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
                                        {t(`${item.daysSince.toLocaleString()}d overdue`, `已 ${item.daysSince.toLocaleString()} 天未开`)}
                                      </div>
                                      <div className="mt-0.5 text-xs text-[#4B5563]">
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
                        </>
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* MAIN TAB 3: 0-9 Positional Digit Momentum */}
            {activeTab === 'digits' && (
              <div className="space-y-4 sm:space-y-5">
                {/* Form / Controls White Card */}
                <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h1 className="flex items-center gap-1.5 text-[18px] leading-snug font-extrabold tracking-tight text-[#111827] sm:gap-2 sm:text-2xl">
                        <BarChart3 className="h-4 w-4 shrink-0 text-[#C89B3C] sm:h-5 sm:w-5" />
                        <span>{t('0–9 Positional Digit Trend', '千百十个位 0–9 热度图')}</span>
                      </h1>
                      {analytics && (
                        <span className="font-mono-num inline-flex shrink-0 items-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-bold text-[#4B5563]">
                          {analytics.earliestDate.slice(0, 4)}–{analytics.latestDate.slice(0, 4)} ·{' '}
                          {analytics.totalDraws.toLocaleString()} {t('draws', '期')}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#374151] sm:text-base">
                      {t(
                        opData
                          ? `Sampled from the latest ${opData.digitSampled.toLocaleString()} winning records in ${scopeBadgeInfo.en}. Gold bars highlight the hottest digits per position.`
                          : 'Positional 0–9 digit frequency breakdown across your selected operators.',
                        opData
                          ? `统计自 ${scopeBadgeInfo.zh} 最近 ${opData.digitSampled.toLocaleString()} 条中奖记录，金色柱条代表该位最旺数字。`
                          : '统计所选万字公司千百十个位 0–9 的出现热度分布。'
                      )}
                    </p>
                  </div>

                  {renderOperatorDropdown(false)}
                </section>

                {/* Results Response White Card */}
                {!opData ? (
                  renderEmptyOpsPrompt(false)
                ) : (
                  <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                    <div key={activeOpsKey} className="animate-tab-enter">
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {opData.digitFreq.map((counts, posIdx) => {
                          const maxVal = Math.max(...counts, 1);
                          const minVal = Math.min(...counts);
                          const hotDigit = counts.indexOf(maxVal);
                          const coldDigit = counts.indexOf(minVal);
                          return (
                            <div key={posIdx} className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/75 p-4">
                              <div className="mb-3 flex items-center justify-between">
                                <span className="text-sm font-extrabold text-[#0F1218]">{positionNames[posIdx]}</span>
                                <span className="font-mono-num text-xs font-bold text-[#9A7020]">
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
                                      <span className="font-mono-num w-4 text-center font-bold text-gray-700">{digit}</span>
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
                                      <span className="font-mono-num w-9 text-right text-xs font-medium text-[#4B5563]">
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
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* Honest Statistical & Responsible-Play Disclaimer (clean plain note without outer box) */}
            <div className="flex items-start gap-2.5 px-1 pt-2 text-xs leading-relaxed text-[#4B5563]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7020]" />
              <div>
                <span className="font-bold text-[#111827]">
                  {t('Statistical Entertainment Notice: ', '理性参考声明：')}
                </span>
                {t(
                  'Every official 4D draw is an independent random event — no AI or mathematical model can predict or guarantee future winning numbers. All hot/overdue statistics and positional digit charts on this page are compiled from 1985–2026 historical archives for data exploration and entertainment inspiration only. Please play responsibly.',
                  '每一期官方 4D 万字开彩均为独立随机事件，任何 AI 或数学模型都无法准确预测或保证中奖。本页所有冷热号统计与千百十个位热度图均基于 1985–2026 年历年公开开彩数据整理，仅供数据分析与娱乐选号参考，请量力而行、理性投注。'
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
