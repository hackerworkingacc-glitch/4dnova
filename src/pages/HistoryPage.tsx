import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Search, BookOpen, ArrowRight, Target, Shuffle, ShieldCheck, Database, Loader2, BarChart3 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { MultiSelectLogoDropdown } from '../components/MultiSelectLogoDropdown';
import { ShareMenuButton } from '../components/ShareBar';
import { OPERATORS, OP_META_MAP, DICT_SOURCES, WEST_MY_OPS, ALL_OP_CODES } from '../constants/operators';
import { loadDbStats, loadDictShardFor4D, type Dict4DShard } from '../utils/staticData';
import type { OperatorCode } from '../types/lottery';
import {
  loadHistoryMeta,
  loadHistoryShardForNumber,
  type HistoryMeta,
  type ShardTuple,
  type DbStats
} from '../utils/historyShard';

interface HitRow {
  op: OperatorCode;
  date: string;
  num: string;
  prize: '1st' | '2nd' | '3rd' | 'Special' | 'Consolation';
}

const INITIAL_BATCH = 60;
const LAZY_BATCH = 80;
const DEFAULT_HISTORY_NUM = '1234';
const MAX_LOOKBACK_YEARS = 42;

interface OperatorSummaryRow {
  op: OperatorCode;
  total: number;
  top3: number;
  special: number;
  consolation: number;
}

interface LazyHistoryTableCardProps {
  title: React.ReactNode;
  icon: React.ReactNode;
  rows: HitRow[];
  loadingShard: boolean;
  t: (en: string, zh: string) => string;
  toPath: (path: string) => string;
  renderPrizeBadge: (prize: HitRow['prize']) => React.ReactNode;
}

const LazyHistoryTableCard: React.FC<LazyHistoryTableCardProps> = ({
  title,
  icon,
  rows,
  loadingShard,
  t,
  toPath,
  renderPrizeBadge
}) => {
  const [limit, setLimit] = useState(INITIAL_BATCH);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Reset visible count whenever filtered rows change
  useEffect(() => {
    setLimit(INITIAL_BATCH);
  }, [rows]);

  const hasMore = rows.length > limit;

  // IntersectionObserver infinite-scroll lazy loader (no manual clicking needed!)
  useEffect(() => {
    if (!hasMore || loadingShard) return;
    const el = sentinelRef.current;
    if (!el) return;

    const loadMore = () => {
      setLimit((prev) => Math.min(prev + LAZY_BATCH, rows.length));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { root: null, rootMargin: '420px 0px', threshold: 0 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadingShard, limit, rows.length]);

  const visible = useMemo(() => rows.slice(0, limit), [rows, limit]);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] px-4 py-3 sm:px-5 sm:py-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="shrink-0">{icon}</span>
          <h3 className="truncate text-[15px] leading-snug font-bold whitespace-nowrap text-[#111827] sm:text-base">{title}</h3>
        </div>
        <span className="shrink-0 rounded-full bg-[#F1EDE4] px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-[#4A3C22] sm:px-3">
          {rows.length.toLocaleString()} {t('hits', '次')}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[#EFECE4] bg-[#FAF8F4] text-left text-[11px] font-extrabold text-[#4B5563] uppercase sm:text-xs">
              <th className="w-10 py-2.5 pr-1 pl-2.5 text-center sm:w-16 sm:py-3 sm:pr-1.5 sm:pl-5">{t('Op', '公司')}</th>
              <th className="px-1.5 py-2.5 sm:px-3.5 sm:py-3">4D</th>
              <th className="px-1.5 py-2.5 whitespace-nowrap sm:px-3.5 sm:py-3">{t('Draw Date', '开彩日期')}</th>
              <th className="py-2.5 pr-2.5 pl-1 text-right whitespace-nowrap sm:py-3 sm:pr-5 sm:pl-2">{t('Prize', '奖项')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F0E8]">
            {loadingShard ? (
              <tr>
                <td colSpan={4} className="px-5 py-10 text-center text-sm text-gray-500">
                  {t('Querying all-time archive shard...', '正在检索历年开彩数据库...')}
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-10 text-center text-sm text-gray-500">
                  {t('No winning records found for the selected criteria.', '所选条件内暂无中奖记录。')}
                </td>
              </tr>
            ) : (
              visible.map((r, i) => {
                const op = OP_META_MAP[r.op];
                return (
                  <tr key={`${r.op}-${r.date}-${r.num}-${i}`} className="transition hover:bg-[#FAF8F4]">
                    <td className="py-2.5 pr-1 pl-2.5 sm:py-3 sm:pr-1.5 sm:pl-5">
                      <span
                        className="mx-auto flex h-7 w-7 items-center justify-center rounded-lg border border-[#EFECE4] bg-white p-0.5 shadow-2xs sm:h-9 sm:w-9"
                        title={op?.label || r.op}
                        aria-label={op?.label || r.op}
                      >
                        {op ? (
                          <img src={op.logo} alt={op.label} className="h-full w-full rounded object-contain" />
                        ) : (
                          <span className="text-xs font-extrabold text-[#111827]">{r.op}</span>
                        )}
                      </span>
                    </td>
                    <td className="font-mono-num px-1.5 py-2.5 text-[18px] font-extrabold whitespace-nowrap text-[#111827] sm:px-3.5 sm:py-3 sm:text-xl">
                      {r.num}
                    </td>
                    <td className="font-mono-num px-1.5 py-2.5 text-xs whitespace-nowrap sm:px-3.5 sm:py-3 sm:text-sm">
                      <Link
                        to={toPath(`/past-results/${r.date}`)}
                        className="font-semibold text-[#9A7020] hover:underline"
                      >
                        {r.date}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-2.5 pl-1 text-right whitespace-nowrap sm:py-3 sm:pr-5 sm:pl-2">
                      {renderPrizeBadge(r.prize)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {hasMore ? (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center gap-2 border-t border-[#EFECE4] bg-[#FAF8F4] px-5 py-3.5 text-xs font-semibold text-[#6B7280]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C89B3C]" />
          <span>
            {t(
              `Showing ${visible.length.toLocaleString()} of ${rows.length.toLocaleString()} · Scroll down to load more automatically`,
              `已显示 ${visible.length.toLocaleString()} / ${rows.length.toLocaleString()} 条 · 向下滚动自动加载`
            )}
          </span>
        </div>
      ) : (
        rows.length > INITIAL_BATCH && (
          <div className="border-t border-[#EFECE4] bg-[#FAF8F4]/70 px-5 py-3 text-center text-[11px] font-medium text-[#6B7280]">
            {t(
              `All ${rows.length.toLocaleString()} matching records loaded`,
              `全部 ${rows.length.toLocaleString()} 条中奖记录已加载完毕`
            )}
          </div>
        )
      )}
    </section>
  );
};

export const HistoryPage: React.FC = () => {
  const { num4d: urlNum } = useParams<{ num4d?: string }>();
  const navigate = useNavigate();
  const { isZh, t, toPath } = useLanguage();

  const initialNum = urlNum && /^\d{4}$/.test(urlNum) ? urlNum : DEFAULT_HISTORY_NUM;
  const [inputNum, setInputNum] = useState(initialNum);
  const [searchedNum, setSearchedNum] = useState(initialNum);
  const [permutation, setPermutation] = useState(true);
  const [selectedOps, setSelectedOps] = useState<Set<OperatorCode>>(
    () => new Set(OPERATORS.filter((o) => o.defaultChecked).map((o) => o.code))
  );
  const [dtFrom, setDtFrom] = useState('');
  const [dtTo, setDtTo] = useState('');

  const [meta, setMeta] = useState<HistoryMeta | null>(null);
  const [shardRows, setShardRows] = useState<ShardTuple[]>([]);
  const [loadingShard, setLoadingShard] = useState(false);
  const [dictShard, setDictShard] = useState<Dict4DShard | null>(null);
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [summaryYears, setSummaryYears] = useState<number>(0); // 0 = All Time (1985–2026), 1..42 = Last N Years
  const [summaryMode, setSummaryMode] = useState<'straight' | 'perm'>('straight');
  const resultsTopRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    loadHistoryMeta().then(setMeta).catch(() => {});
    loadDbStats().then(setDbStats).catch(() => {});
  }, []);

  useEffect(() => {
    const nextNum = urlNum && /^\d{4}$/.test(urlNum) ? urlNum : DEFAULT_HISTORY_NUM;
    setInputNum(nextNum);
    setSearchedNum(nextNum);
    setErrorMsg('');
  }, [urlNum]);

  useEffect(() => {
    if (!searchedNum || !/^\d{4}$/.test(searchedNum)) {
      setShardRows([]);
      setDictShard(null);
      return;
    }
    let cancelled = false;
    setLoadingShard(true);
    loadHistoryShardForNumber(searchedNum)
      .then(({ rows }) => {
        if (!cancelled) setShardRows(rows);
      })
      .catch(() => {
        if (!cancelled) setShardRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingShard(false);
      });
    loadDictShardFor4D(searchedNum)
      .then((shard) => {
        if (!cancelled) setDictShard(shard);
      })
      .catch(() => {
        if (!cancelled) setDictShard(null);
      });
    return () => {
      cancelled = true;
    };
  }, [searchedNum]);

  const toggleOp = (code: OperatorCode) => {
    setSelectedOps((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = inputNum.trim();
      if (!/^\d{4}$/.test(cleaned)) {
        setErrorMsg(t('Please enter a valid 4-digit number (0000 - 9999).', '请输入有效的4位万字号码 (0000 - 9999)。'));
        return;
      }
      setErrorMsg('');
      setSearchedNum(cleaned);
      navigate(toPath(`/4d-history/${cleaned}`), { replace: false });
      window.setTimeout(() => {
        resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    },
    [inputNum, navigate, t, toPath]
  );

  const { straightRows, permRows } = useMemo(() => {
    if (!searchedNum || !meta || shardRows.length === 0) {
      return { straightRows: [] as HitRow[], permRows: [] as HitRow[] };
    }
    const straight: HitRow[] = [];
    const perm: HitRow[] = [];

    for (const [opIdx, dateIdx, num, tierIdx] of shardRows) {
      const op = meta.ops[opIdx];
      if (!op || !selectedOps.has(op)) continue;
      const dt = meta.dates[dateIdx];
      if (!dt) continue;
      if (dtFrom && dt < dtFrom) continue;
      if (dtTo && dt > dtTo) continue;

      const prize = meta.tiers[tierIdx] || 'Special';
      if (num === searchedNum) {
        straight.push({ op, date: dt, num, prize });
      } else if (permutation) {
        perm.push({ op, date: dt, num, prize });
      }
    }
    // Already sorted desc by date in shard export!
    return { straightRows: straight, permRows: perm };
  }, [searchedNum, meta, shardRows, selectedOps, dtFrom, dtTo, permutation]);

  // Keep summaryMode on 'straight' when permutation toggle is off
  useEffect(() => {
    if (!permutation && summaryMode === 'perm') {
      setSummaryMode('straight');
    }
  }, [permutation, summaryMode]);

  const summaryCutoffIso = useMemo(() => {
    if (summaryYears <= 0 || summaryYears > MAX_LOOKBACK_YEARS) return '';
    const now = new Date();
    const cutoff = new Date(now);
    cutoff.setFullYear(now.getFullYear() - summaryYears);
    return cutoff.toISOString().slice(0, 10);
  }, [summaryYears]);

  const {
    summaryRows,
    summaryTotals,
    straightSummaryCount,
    permSummaryCount
  } = useMemo(() => {
    const opsList = OPERATORS.filter((o) => selectedOps.has(o.code));
    const map = new Map<OperatorCode, OperatorSummaryRow>();
    for (const o of opsList) {
      map.set(o.code, { op: o.code, total: 0, top3: 0, special: 0, consolation: 0 });
    }
    let sCount = 0;
    let pCount = 0;

    if (searchedNum && meta && shardRows.length > 0) {
      for (const [opIdx, dateIdx, num, tierIdx] of shardRows) {
        const op = meta.ops[opIdx];
        if (!op || !selectedOps.has(op)) continue;
        const dt = meta.dates[dateIdx];
        if (!dt) continue;
        if (summaryCutoffIso && dt < summaryCutoffIso) continue;

        const isStraight = num === searchedNum;
        if (isStraight) sCount++;
        else pCount++;

        const includeRow = summaryMode === 'straight' ? isStraight : !isStraight;
        if (!includeRow) continue;

        const bucket = map.get(op);
        if (!bucket) continue;
        bucket.total++;
        const prize = meta.tiers[tierIdx] || 'Special';
        if (prize === '1st' || prize === '2nd' || prize === '3rd') bucket.top3++;
        else if (prize === 'Special') bucket.special++;
        else bucket.consolation++;
      }
    }

    const rows = opsList.map((o) => map.get(o.code)!);
    const totals = rows.reduce(
      (acc, r) => ({
        total: acc.total + r.total,
        top3: acc.top3 + r.top3,
        special: acc.special + r.special,
        consolation: acc.consolation + r.consolation
      }),
      { total: 0, top3: 0, special: 0, consolation: 0 }
    );
    return {
      summaryRows: rows,
      summaryTotals: totals,
      straightSummaryCount: sCount,
      permSummaryCount: pCount
    };
  }, [searchedNum, meta, shardRows, selectedOps, summaryCutoffIso, summaryMode]);

  const prizeBadge = (prize: HitRow['prize']) => {
    const sizeCls = 'px-2.5 py-0.5 text-xs sm:px-3 sm:py-1 sm:text-sm';
    if (prize === '1st') {
      return (
        <span className={`inline-flex rounded-full bg-[#FEE2E2] font-bold whitespace-nowrap text-[#B91C1C] ${sizeCls}`}>
          {t('1st Prize', '首奖')}
        </span>
      );
    }
    if (prize === '2nd') {
      return (
        <span className={`inline-flex rounded-full bg-[#DBEAFE] font-bold whitespace-nowrap text-[#1D4ED8] ${sizeCls}`}>
          {t('2nd Prize', '二奖')}
        </span>
      );
    }
    if (prize === '3rd') {
      return (
        <span className={`inline-flex rounded-full bg-[#DBEAFE] font-bold whitespace-nowrap text-[#1D4ED8] ${sizeCls}`}>
          {t('3rd Prize', '三奖')}
        </span>
      );
    }
    if (prize === 'Special') {
      return (
        <span className={`inline-flex rounded-full bg-[#F1EDE4] font-bold whitespace-nowrap text-[#4A3C22] ${sizeCls}`}>
          {t('Special', '特别奖')}
        </span>
      );
    }
    return (
      <span className={`inline-flex rounded-full bg-[#F3F4F6] font-semibold whitespace-nowrap text-[#374151] ${sizeCls}`}>
        {t('Consolation', '安慰奖')}
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pt-4 pb-8 sm:space-y-6 sm:px-6 sm:pt-6">
      {/* Compact Filter Card (fits comfortably on mobile so results appear above the fold) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-4"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h1 className="truncate text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
            <span className="sm:hidden">{t('4D History', '万字历年查询')}</span>
            <span className="hidden sm:inline">{t('4D History — Winning Records & Permutation Lookup', '万字历年查询 — 正字与包字开彩统计')}</span>
          </h1>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#6B7280] sm:text-xs">
            <Database className="h-3 w-3 shrink-0 text-[#C89B3C]" />
            {dbStats ? (
              <span>
                {dbStats.earliestDate.slice(0, 4)}–{dbStats.latestDate.slice(0, 4)} · {dbStats.drawDays.toLocaleString()} {t('draw days', '个开彩日')}
              </span>
            ) : (
              <span>{t('42Y Archive', '42年档案')}</span>
            )}
          </span>
        </div>

        {/* Row 1 (Number + Search) & Row 2 (From | To | Box Switch) */}
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 lg:items-center">
          <div className="flex items-center gap-2 lg:col-span-5">
            <input
              id="num4d"
              type="text"
              inputMode="numeric"
              maxLength={4}
              aria-label={t('4D Number', '万字号码')}
              value={inputNum}
              onChange={(e) => setInputNum(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder={t('Enter 4D (e.g. 1234)', '输入4位号码 (如 1234)')}
              className="font-mono-num h-10 min-w-0 flex-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 text-lg font-extrabold tracking-[0.22em] text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none sm:px-3.5 sm:text-xl"
            />
            <button
              type="submit"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#C89B3C] px-4 text-sm font-bold whitespace-nowrap text-white shadow-xs transition hover:bg-[#B38629] sm:px-5"
            >
              <Search className="h-4 w-4" />
              <span>{t('Search', '搜索')}</span>
            </button>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-1.5 sm:gap-2 lg:col-span-7">
            <input
              type="date"
              aria-label={t('Date From', '开始日期')}
              title={t('Date From', '开始日期')}
              value={dtFrom}
              onChange={(e) => setDtFrom(e.target.value)}
              className="font-mono-num h-10 min-w-0 w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2 text-[11px] font-semibold text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none sm:px-3 sm:text-xs"
            />
            <input
              type="date"
              aria-label={t('Date To', '结束日期')}
              title={t('Date To', '结束日期')}
              value={dtTo}
              onChange={(e) => setDtTo(e.target.value)}
              className="font-mono-num h-10 min-w-0 w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2 text-[11px] font-semibold text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none sm:px-3 sm:text-xs"
            />
            <button
              type="button"
              role="switch"
              aria-checked={permutation}
              aria-label={t('Permutation (Box)', '包字 / 跳字')}
              title={t('Include Permutation / Box combos (iBox, mBox, i-Perm)', '包含包字/跳字全部排列 (iBox / mBox / i-Perm)')}
              onClick={() => setPermutation((v) => !v)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition sm:px-3 ${
                permutation
                  ? 'border-[#C89B3C]/60 bg-[#FBF5E6] text-[#4A3C22]'
                  : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#6B7280]'
              }`}
            >
              <span>{t('Box', '包字')}</span>
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  permutation ? 'bg-[#C89B3C]' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                    permutation ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        {/* Compact Multi-Select Logo Dropdown for Operators */}
        <div className="mt-2.5 border-t border-[#EFECE4] pt-2.5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold tracking-wider text-[#6B7280] uppercase">
              {t(`Operators (${selectedOps.size}/${OPERATORS.length})`, `万字公司（已选 ${selectedOps.size}/${OPERATORS.length}）`)}
            </span>
          </div>

          <div className="lg:max-w-xl">
            <MultiSelectLogoDropdown
              options={OPERATORS.map((op) => ({
                id: op.code,
                label: isZh ? op.labelZh : op.label,
                logo: op.logo
              }))}
              selected={selectedOps}
              onToggle={toggleOp}
              onClearAll={() => setSelectedOps(new Set())}
              quickActions={[
                {
                  label: t('West MY', '仅西马'),
                  onClick: () => setSelectedOps(new Set(WEST_MY_OPS))
                },
                {
                  label: t('Select All', '全选'),
                  onClick: () => setSelectedOps(new Set(ALL_OP_CODES))
                }
              ]}
              placeholder={t('Select 4D operators...', '请选择万字公司...')}
              clearLabel={t('Clear all operators', '清空万字公司')}
              ariaLabel={t('4D Operators', '万字公司选择')}
            />
          </div>
        </div>

        {errorMsg && <p className="mt-2 text-xs font-semibold text-[#C81E1E]">{errorMsg}</p>}
      </form>

      {/* Results Section */}
      {searchedNum && /^\d{4}$/.test(searchedNum) && (
        <div key={searchedNum} className="animate-tab-enter space-y-4 sm:space-y-6">
          <section
            ref={resultsTopRef}
            className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5"
          >
            <div className="mb-3.5 flex items-center justify-between gap-2 sm:mb-4">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <BookOpen className="h-4 w-4 shrink-0 text-[#C89B3C] sm:h-5 sm:w-5" />
                <h2 className="truncate text-[15px] leading-snug font-bold whitespace-nowrap text-[#111827] sm:text-base">
                  <span className="sm:hidden">{t(`4D Dictionary · ${searchedNum}`, `${searchedNum} 万字图解`)}</span>
                  <span className="hidden sm:inline">{t(`Number Dictionary for ${searchedNum}`, `${searchedNum} 万字图解`)}</span>
                </h2>
              </div>
              <Link
                to={toPath(`/4d-dictionary?q=${searchedNum}`)}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-bold whitespace-nowrap text-[#9A7020] hover:underline"
              >
                <span className="sm:hidden">{t('Dictionary', '完整万字图')}</span>
                <span className="hidden sm:inline">{t('Full Dictionary', '查看完整万字图')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">
              {DICT_SOURCES.map((s) => {
                const num = s.key === 'tpk' ? searchedNum.slice(1) : searchedNum;
                const entry = dictShard?.[s.key]?.[num];
                const label = isZh ? s.nameZh : s.shortEn;
                return (
                  <div
                    key={s.key}
                    className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/60 p-2.5 sm:p-3.5"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-1">
                      <span className="inline-flex min-w-0 items-center gap-1 text-xs font-bold text-[#374151] sm:gap-1.5 sm:text-sm">
                        <img src={s.logo} alt={label} className="h-4 w-4 shrink-0 rounded object-contain sm:h-5 sm:w-5" />
                        <span className="truncate whitespace-nowrap">{label}</span>
                      </span>
                      <span
                        title={s.key === 'tpk' ? t('Last 3 digits of 4D', '取 4D 后三位') : undefined}
                        className="font-mono-num shrink-0 rounded-md border border-[#E5DFD2] bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-[#111827] sm:px-2 sm:text-xs"
                      >
                        {num}
                        {s.key === 'tpk' && (
                          <span className="ml-1 text-[10px] font-semibold text-[#9A7020]">3D</span>
                        )}
                      </span>
                    </div>
                    <div className="my-2 flex items-center justify-center sm:my-3">
                      <DreamIllustration en={entry?.[0]} zh={entry?.[1]} num={num} source={s.key} />
                    </div>
                    <div className="border-t border-[#EFECE4] pt-2 text-center sm:pt-2.5">
                      <div className="text-[15px] leading-snug font-semibold tracking-wide text-[#111827] break-words sm:text-base sm:leading-relaxed">
                        {isZh ? entry?.[1] || entry?.[0] || '—' : entry?.[0] || entry?.[1] || '—'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-Operator Winning Summary Card with Interactive Year Lookback Slider */}
          <section className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
            <div className="border-b border-[#EFECE4] px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <BarChart3 className="h-4 w-4 shrink-0 text-[#C89B3C] sm:h-5 sm:w-5" />
                    <h2 className="truncate text-[15px] font-bold text-[#111827] sm:text-base">
                      {t(`Winning Summary · ${searchedNum}`, `${searchedNum} 中奖次数统计`)}
                    </h2>
                  </div>
                  <div className="sm:hidden">
                    <ShareMenuButton
                      variant="pill"
                      title={t(`4DNova — 4D History for ${searchedNum}`, `4D星耀 — ${searchedNum} 万字历年中奖记录`)}
                      text={
                        isZh
                          ? `4D星耀 万字数据统计：${searchedNum} 历年正字开出 ${straightRows.length} 次（跳字共 ${permRows.length} 次）`
                          : `4DNova 4D History for ${searchedNum}: ${straightRows.length} exact hits (${permRows.length} permutation hits)`
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  {permutation && (
                    <div
                      role="tablist"
                      aria-label={t('Summary match type', '总结类型切换')}
                      className="inline-grid grid-cols-2 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] p-0.5 text-xs font-bold"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={summaryMode === 'straight'}
                        onClick={() => setSummaryMode('straight')}
                        className={`rounded-lg px-2.5 py-1.5 whitespace-nowrap transition sm:px-3 ${
                          summaryMode === 'straight'
                            ? 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#C89B3C]/40'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {t(`Straight · ${straightSummaryCount}`, `正字 · ${straightSummaryCount}`)}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={summaryMode === 'perm'}
                        onClick={() => setSummaryMode('perm')}
                        className={`rounded-lg px-2.5 py-1.5 whitespace-nowrap transition sm:px-3 ${
                          summaryMode === 'perm'
                            ? 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#C89B3C]/40'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {t(`Perm (Box) · ${permSummaryCount}`, `跳字 · ${permSummaryCount}`)}
                      </button>
                    </div>
                  )}
                  <div className="hidden sm:block">
                    <ShareMenuButton
                      variant="pill"
                      title={t(`4DNova — 4D History for ${searchedNum}`, `4D星耀 — ${searchedNum} 万字历年中奖记录`)}
                      text={
                        isZh
                          ? `4D星耀 万字数据统计：${searchedNum} 历年正字开出 ${straightRows.length} 次（跳字共 ${permRows.length} 次）`
                          : `4DNova 4D History for ${searchedNum}: ${straightRows.length} exact hits (${permRows.length} permutation hits)`
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Interactive Lookback Slider + Quick Presets (1Y / 3Y / 5Y / 10Y / All) */}
              <div className="mt-3.5 rounded-xl border border-[#EFECE4] bg-[#FAF8F4]/90 px-3 py-2.5 sm:px-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#374151]">
                    {summaryYears === 0
                      ? t(
                          `Timeframe: All Time (${dbStats?.earliestDate.slice(0, 4) || '1985'}–${dbStats?.latestDate.slice(0, 4) || '2026'})`,
                          `统计周期：全部年份 (${dbStats?.earliestDate.slice(0, 4) || '1985'}–${dbStats?.latestDate.slice(0, 4) || '2026'})`
                        )
                      : t(
                          `Timeframe: Last ${summaryYears} ${summaryYears === 1 ? 'Year' : 'Years'} (since ${summaryCutoffIso})`,
                          `统计周期：最近 ${summaryYears} 年（${summaryCutoffIso} 至今）`
                        )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { label: t('1Y', '近1年'), years: 1 },
                      { label: t('3Y', '近3年'), years: 3 },
                      { label: t('5Y', '近5年'), years: 5 },
                      { label: t('10Y', '近10年'), years: 10 },
                      { label: t('All', '全部'), years: 0 }
                    ].map((preset) => {
                      const active = summaryYears === preset.years;
                      return (
                        <button
                          key={preset.years}
                          type="button"
                          onClick={() => setSummaryYears(preset.years)}
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold transition ${
                            active
                              ? 'border-[#C89B3C] bg-[#0F1218] text-[#E6B958]'
                              : 'border-[#E5DFD2] bg-white text-[#4A3C22] hover:border-[#C89B3C] hover:bg-[#FBF5E6]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#6B7280]">
                    {t('1Y', '1年')}
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={MAX_LOOKBACK_YEARS + 1}
                    value={summaryYears === 0 ? MAX_LOOKBACK_YEARS + 1 : summaryYears}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSummaryYears(val > MAX_LOOKBACK_YEARS ? 0 : val);
                    }}
                    aria-label={t('Adjust lookback years slider', '拖动滑块调整统计年数')}
                    className="h-2 flex-1 cursor-pointer accent-[#C89B3C]"
                  />
                  <span className="shrink-0 text-[11px] font-bold text-[#9A7020]">
                    {t('All', '全部')}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-[#6B7280]">
                  {t(
                    'Summary reflects the selected lookback; detail tables below follow your Date From/To filter.',
                    '此处统计框按所选年数即时汇总；下方明细列表则按上方自定义日期范围筛选。'
                  )}
                </p>
              </div>
            </div>

            {selectedOps.size === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-gray-500">
                {t('Select at least one operator above to view winning totals.', '请在上方至少选择一家万字公司以查看统计数据。')}
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full table-auto text-left">
                  <thead className="border-b border-[#EFECE4] bg-[#FAF8F4] text-[11px] font-extrabold tracking-wider text-[#4B5563] uppercase sm:text-xs">
                    <tr>
                      <th className="py-2.5 pr-1 pl-3 sm:py-3 sm:pr-3 sm:pl-5">{t('Operator', '万字公司')}</th>
                      <th className="px-1.5 py-2.5 text-center sm:px-3 sm:py-3">{t('Total', '累计')}</th>
                      <th className="px-1.5 py-2.5 text-center sm:px-3 sm:py-3">{t('Top 3', '头二三奖')}</th>
                      <th className="px-1.5 py-2.5 text-center sm:px-3 sm:py-3">
                        <span className="sm:hidden">{t('Spec.', '特别')}</span>
                        <span className="hidden sm:inline">{t('Special', '特别奖')}</span>
                      </th>
                      <th className="py-2.5 pr-3 pl-1.5 text-center sm:py-3 sm:pr-5 sm:pl-3">
                        <span className="sm:hidden">{t('Cons.', '安慰')}</span>
                        <span className="hidden sm:inline">{t('Consolation', '安慰奖')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F0E8] text-xs sm:text-sm">
                    {summaryRows.map((row) => {
                      const metaOp = OP_META_MAP[row.op];
                      const muted = row.total === 0;
                      const numDimClass = muted ? 'opacity-45' : '';
                      return (
                        <tr key={row.op} className="transition hover:bg-[#FAF8F4]/70">
                          <td className="py-2.5 pr-1 pl-3 sm:py-3 sm:pr-3 sm:pl-5">
                            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
                              <img
                                src={metaOp.logo}
                                alt={metaOp.shortEn}
                                className="h-5 w-5 shrink-0 rounded border border-[#E5DFD2] bg-white object-contain p-0.5 sm:h-6 sm:w-6"
                              />
                              <span className="truncate font-bold text-[#111827] sm:hidden">
                                {isZh ? metaOp.shortZh : metaOp.shortEn}
                              </span>
                              <span className="hidden font-bold text-[#111827] sm:inline">
                                {isZh ? metaOp.labelZh : metaOp.label}
                              </span>
                            </div>
                          </td>
                          <td className={`font-mono-num px-1.5 py-2.5 text-center font-extrabold text-[#111827] sm:px-3 sm:py-3 ${numDimClass}`}>
                            {row.total}
                          </td>
                          <td className={`font-mono-num px-1.5 py-2.5 text-center font-bold text-[#B91C1C] sm:px-3 sm:py-3 ${numDimClass}`}>
                            {row.top3}
                          </td>
                          <td className={`font-mono-num px-1.5 py-2.5 text-center font-semibold text-[#4A3C22] sm:px-3 sm:py-3 ${numDimClass}`}>
                            {row.special}
                          </td>
                          <td className={`font-mono-num py-2.5 pr-3 pl-1.5 text-center font-semibold text-[#4B5563] sm:py-3 sm:pr-5 sm:pl-3 ${numDimClass}`}>
                            {row.consolation}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-[#E5DFD2] bg-[#FBF5E6]/70 text-xs font-extrabold text-[#111827] sm:text-sm">
                    <tr>
                      <td className="py-2.5 pr-1 pl-3 sm:py-3 sm:pr-3 sm:pl-5">
                        {t('Total', '合计')}
                      </td>
                      <td className="font-mono-num px-1.5 py-2.5 text-center sm:px-3 sm:py-3">
                        {summaryTotals.total}
                      </td>
                      <td className="font-mono-num px-1.5 py-2.5 text-center text-[#B91C1C] sm:px-3 sm:py-3">
                        {summaryTotals.top3}
                      </td>
                      <td className="font-mono-num px-1.5 py-2.5 text-center text-[#4A3C22] sm:px-3 sm:py-3">
                        {summaryTotals.special}
                      </td>
                      <td className="font-mono-num py-2.5 pr-3 pl-1.5 text-center text-[#4B5563] sm:py-3 sm:pr-5 sm:pl-3">
                        {summaryTotals.consolation}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          <div className={`grid grid-cols-1 items-start gap-5 ${permutation ? 'lg:grid-cols-2' : ''}`}>
            <LazyHistoryTableCard
              title={
                <>
                  <span className="sm:hidden">{t('Straight History', '正字中奖记录')}</span>
                  <span className="hidden sm:inline">{t('Straight Number History Results', '正字中奖记录')}</span>
                </>
              }
              icon={<Target className="h-4 w-4 text-[#C89B3C] sm:h-5 sm:w-5" />}
              rows={straightRows}
              loadingShard={loadingShard}
              t={t}
              toPath={toPath}
              renderPrizeBadge={prizeBadge}
            />
            {permutation && (
              <LazyHistoryTableCard
                title={
                  <>
                    <span className="sm:hidden">{t('Permutation History', '包字 / 跳字记录')}</span>
                    <span className="hidden sm:inline">{t('Permutation Number History Results', '包字 / 跳字中奖记录')}</span>
                  </>
                }
                icon={<Shuffle className="h-4 w-4 text-[#C89B3C] sm:h-5 sm:w-5" />}
                rows={permRows}
                loadingShard={loadingShard}
                t={t}
                toPath={toPath}
                renderPrizeBadge={prizeBadge}
              />
            )}
          </div>
        </div>
      )}

      {/* Subtle zero-cost architecture trust note */}
      <div className="flex items-center justify-center gap-2 pt-2 text-[11px] text-[#6B7280]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C89B3C]" />
        <span>
          {t(
            'Instant lookup across 42 years of official Malaysia, Singapore & Cambodia 4D draws (1985–2026).',
            '即时查询 1985–2026 年共 42 年马新柬官方万字历年开彩记录。'
          )}
        </span>
      </div>
    </div>
  );
};
