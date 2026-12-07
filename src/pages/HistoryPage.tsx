import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Search, Check, BookOpen, ArrowRight, Target, Shuffle, ShieldCheck, Database, Loader2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { ShareMenuButton } from '../components/ShareBar';
import type { OperatorCode, DictionaryDatabase, DictSourceKey } from '../types/lottery';
import {
  loadHistoryMeta,
  loadHistoryShardForNumber,
  type HistoryMeta,
  type ShardTuple,
  type DbStats
} from '../utils/historyShard';

interface OperatorMeta {
  code: OperatorCode;
  label: string;
  dotColor: string;
  logo: string;
  defaultChecked: boolean;
}

const OPERATORS: OperatorMeta[] = [
  { code: 'M', label: 'Magnum', dotColor: 'bg-[#FACC15]', logo: '/images/logo_magnum.gif', defaultChecked: true },
  { code: 'D', label: 'Damacai', dotColor: 'bg-[#14247B]', logo: '/images/logo_damacai.gif', defaultChecked: true },
  { code: 'T', label: 'SportsToto', dotColor: 'bg-[#B91C1C]', logo: '/images/logo_toto.gif', defaultChecked: true },
  { code: 'G', label: 'Grand Dragon', dotColor: 'bg-[#DC2626]', logo: '/images/logo_gdlotto.jpg', defaultChecked: false },
  { code: 'N', label: 'Nine Lotto', dotColor: 'bg-[#B43B0F]', logo: '/images/logo_9lotto.jpg', defaultChecked: false },
  { code: 'P', label: 'Perdana 4D', dotColor: 'bg-[#1D4ED8]', logo: '/images/logo_perdana.jpg', defaultChecked: false },
  { code: 'H', label: 'Lucky Hari Hari', dotColor: 'bg-[#0F766E]', logo: '/images/logo_harihari.jpg', defaultChecked: false },
  { code: 'K', label: 'STC 4D', dotColor: 'bg-[#F59E0B]', logo: '/images/logo_stc4d.gif', defaultChecked: false },
  { code: 'B', label: 'Sabah 88', dotColor: 'bg-[#2563EB]', logo: '/images/logo_sabah88.gif', defaultChecked: false },
  { code: 'W', label: 'CashSweep', dotColor: 'bg-[#15803D]', logo: '/images/logo_cashsweep.gif', defaultChecked: false },
  { code: 'S', label: 'Singapore 4D', dotColor: 'bg-[#0284C7]', logo: '/images/logo_sg4d.gif', defaultChecked: false }
];

const OP_LOOKUP: Record<string, OperatorMeta> = Object.fromEntries(OPERATORS.map((o) => [o.code, o]));

interface HitRow {
  op: OperatorCode;
  date: string;
  num: string;
  prize: '1st' | '2nd' | '3rd' | 'Special' | 'Consolation';
}

const INITIAL_BATCH = 60;
const LAZY_BATCH = 80;

interface LazyHistoryTableCardProps {
  title: string;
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
      <div className="flex items-center justify-between border-b border-[#EFECE4] px-5 py-4">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-base font-bold text-[#111827]">{title}</h3>
        </div>
        <span className="rounded-full bg-[#F1EDE4] px-3 py-0.5 text-xs font-bold text-[#4A3C22]">
          {rows.length.toLocaleString()} {t('matches', '条记录')}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[15px] sm:text-base">
          <thead>
            <tr className="border-b border-[#EFECE4] bg-[#FAF8F4] text-left text-xs font-extrabold text-[#4B5563] uppercase sm:text-[13px]">
              <th className="w-12 py-3 pr-1.5 pl-3 text-center sm:w-16 sm:pl-5">{t('Op', '公司')}</th>
              <th className="px-2 py-3 sm:px-3.5">4D</th>
              <th className="px-2 py-3 whitespace-nowrap sm:px-3.5">{t('Draw Date', '开彩日期')}</th>
              <th className="py-3 pr-3 pl-2 text-right whitespace-nowrap sm:pr-5">{t('Prize', '奖项')}</th>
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
                const op = OP_LOOKUP[r.op];
                return (
                  <tr key={`${r.op}-${r.date}-${r.num}-${i}`} className="transition hover:bg-[#FAF8F4]">
                    <td className="py-3 pr-1.5 pl-3 sm:pl-5">
                      <span
                        className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg border border-[#EFECE4] bg-white p-0.5 shadow-2xs sm:h-9 sm:w-9"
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
                    <td className="font-mono-num px-2 py-3 text-[19px] font-extrabold whitespace-nowrap text-[#111827] sm:px-3.5 sm:text-[20px]">
                      {r.num}
                    </td>
                    <td className="font-mono-num px-2 py-3 text-[15.5px] whitespace-nowrap sm:px-3.5 sm:text-[16px]">
                      <Link
                        to={toPath(`/past-results/${r.date}`)}
                        className="font-semibold text-[#9A7020] hover:underline"
                      >
                        {r.date}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 pl-2 text-right whitespace-nowrap sm:pr-5">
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

  const [inputNum, setInputNum] = useState(urlNum || '1234');
  const [searchedNum, setSearchedNum] = useState(urlNum || '');
  const [permutation, setPermutation] = useState(true);
  const [selectedOps, setSelectedOps] = useState<Set<OperatorCode>>(
    () => new Set(OPERATORS.filter((o) => o.defaultChecked).map((o) => o.code))
  );
  const [dtFrom, setDtFrom] = useState('');
  const [dtTo, setDtTo] = useState('');

  const [meta, setMeta] = useState<HistoryMeta | null>(null);
  const [shardRows, setShardRows] = useState<ShardTuple[]>([]);
  const [loadingShard, setLoadingShard] = useState(false);
  const [dictData, setDictData] = useState<DictionaryDatabase | null>(null);
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    loadHistoryMeta().then(setMeta).catch(() => {});
    fetch('/data/dictionary.json?v=5', { cache: 'no-cache' })
      .then((r) => r.json())
      .then(setDictData)
      .catch(() => {});
    fetch('/data/db-stats.json')
      .then((r) => r.json())
      .then(setDbStats)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (urlNum && /^\d{4}$/.test(urlNum)) {
      setInputNum(urlNum);
      setSearchedNum(urlNum);
      setErrorMsg('');
    }
  }, [urlNum]);

  useEffect(() => {
    if (!searchedNum || !/^\d{4}$/.test(searchedNum)) {
      setShardRows([]);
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

  const prizeBadge = (prize: HitRow['prize']) => {
    const sizeCls = isZh
      ? 'px-3.5 py-1 text-[16px] sm:text-[17px]'
      : 'px-3 py-1 text-[14px] sm:text-[15px]';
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
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6 space-y-6">
      {/* Top Elevated Filter Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E5DFD2] bg-white p-5 sm:p-6 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]"
      >
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <div className="text-[11px] font-bold tracking-[0.12em] text-[#9A7020] uppercase">
              {t('NUMBER ANALYTICS', '万字数据分析')}
            </div>
            <h1 className="mt-0.5 text-xl font-extrabold text-[#111827]">
              {t('4D History — Winning Records & Permutation Lookup', '万字数据与统计 — 历年中奖记录查询')}
            </h1>
          </div>
          <div className="inline-flex flex-wrap items-center gap-2 text-xs font-medium text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-1">
              <Database className="h-3.5 w-3.5 text-[#C89B3C]" />
              {dbStats ? (
                <span>
                  {dbStats.earliestDate.slice(0, 4)}–{dbStats.latestDate.slice(0, 4)} ·{' '}
                  {dbStats.drawDays.toLocaleString()} {t('draw days', '期')} ·{' '}
                  {dbStats.winningRecords.toLocaleString()} {t('records', '条中奖记录')}
                </span>
              ) : (
                <span>{t('Official draw archive', '官方开彩档案库')}</span>
              )}
            </span>
            <ShareMenuButton
              variant="pill"
              title={
                searchedNum
                  ? t(`4DNova — 4D History for ${searchedNum}`, `4D星耀 — ${searchedNum} 万字历年中奖记录`)
                  : t('4DNova — 42-Year 4D History & Statistics', '4D星耀 — 42 年万字数据与统计')
              }
              text={
                searchedNum && /^\d{4}$/.test(searchedNum)
                  ? isZh
                    ? `4D星耀 万字数据统计：${searchedNum} 历年正字开出 ${straightRows.length} 次（跳字共 ${permRows.length} 次）`
                    : `4DNova 4D History for ${searchedNum}: ${straightRows.length} exact hits (${permRows.length} permutation hits)`
                  : isZh
                    ? '4D星耀 1985–2026 万字数据与统计 — 一键查询任意号码 42 年中奖记录与跳字次数：'
                    : '4DNova 1985–2026 4D History — Check 42-year winning records & permutations for any 4D number:'
              }
            />
          </div>
        </div>

        {/* Inputs Row */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-4">
            <label htmlFor="num4d" className="mb-1.5 block text-xs font-bold text-[#374151]">
              {t('4D Number', '万字号码')}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="num4d"
                  type="text"
                  maxLength={4}
                  value={inputNum}
                  onChange={(e) => setInputNum(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="1234"
                  className="font-mono-num w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-4 py-2.5 text-2xl font-extrabold tracking-[0.22em] text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md bg-[#F1EDE4] px-2 py-0.5 text-[10px] font-bold text-[#6B7280]">
                  {t('4 Digits', '4位数字')}
                </span>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C89B3C] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#B38629]"
              >
                <Search className="h-4 w-4" />
                <span>{t('Search', '搜索')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                {t('Date From', '开始日期')}
              </label>
              <input
                type="date"
                value={dtFrom}
                onChange={(e) => setDtFrom(e.target.value)}
                className="font-mono-num w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-2.5 text-xs font-semibold text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#374151]">
                {t('Date To', '结束日期')}
              </label>
              <input
                type="date"
                value={dtTo}
                onChange={(e) => setDtTo(e.target.value)}
                className="font-mono-num w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-2.5 text-xs font-semibold text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <div
              onClick={() => setPermutation((v) => !v)}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-4 py-2.5 transition hover:border-[#C89B3C]"
            >
              <div>
                <div className="text-xs font-bold text-[#111827]">{t('Permutation', '跳字 / 排字')}</div>
                <div className="text-[11px] text-[#6B7280]">mBox, iBox, i-Perm</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={permutation}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  permutation ? 'bg-[#C89B3C]' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    permutation ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Uniform Symmetrical Operator Selector Grid (3-col mobile / 4-col tablet / 6-col desktop) */}
        <div className="mt-4 border-t border-[#EFECE4] pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wider text-[#6B7280] uppercase">
              {t(`Operators (${selectedOps.size}/${OPERATORS.length})`, `博彩来源（已选 ${selectedOps.size}/${OPERATORS.length}）`)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedOps(new Set(['M', 'D', 'T'] as OperatorCode[]))}
                className="btn-tactile rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-bold text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
              >
                {t('West MY', '仅西马')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedOps(new Set(OPERATORS.map((o) => o.code)))}
                className="btn-tactile rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-bold text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
              >
                {t('Select All', '全选')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {OPERATORS.map((op) => {
              const active = selectedOps.has(op.code);
              return (
                <button
                  key={op.code}
                  type="button"
                  onClick={() => toggleOp(op.code)}
                  className={`btn-tactile relative flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition ${
                    active
                      ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22] shadow-2xs'
                      : 'border-[#E5DFD2] bg-[#FAF8F4] text-gray-600 hover:border-gray-300 hover:text-gray-900'
                  }`}
                >
                  {active && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#C89B3C] text-white">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#EFECE4] bg-white p-0.5 shadow-2xs">
                    <img src={op.logo} alt={op.label} className="h-full w-full rounded object-contain" />
                  </span>
                  <span className="w-full truncate text-xs font-bold leading-tight">{op.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && <p className="mt-3 text-xs font-semibold text-[#C81E1E]">{errorMsg}</p>}
      </form>

      {/* Results Section */}
      {searchedNum && /^\d{4}$/.test(searchedNum) && (
        <>
          <section className="rounded-2xl border border-[#E5DFD2] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#C89B3C]" />
                <h2 className="text-base font-bold text-[#111827]">
                  {t(`Number Dictionary for ${searchedNum}`, `${searchedNum} 万字图解`)}
                </h2>
              </div>
              <Link
                to={toPath(`/4d-dictionary?q=${searchedNum}`)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#9A7020] hover:underline"
              >
                <span>{t('Full Dictionary', '查看完整万字图')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
              {(
                [
                  { key: 'magnum' as DictSourceKey, name: 'Magnum', dot: 'bg-[#FACC15]', num: searchedNum },
                  { key: 'sportstoto' as DictSourceKey, name: 'Toto', dot: 'bg-[#B91C1C]', num: searchedNum },
                  { key: 'damacai' as DictSourceKey, name: 'Damacai', dot: 'bg-[#14247B]', num: searchedNum },
                  { key: 'tpk' as DictSourceKey, name: '大伯公 3D', dot: 'bg-[#C89B3C]', num: searchedNum.slice(1) }
                ] as const
              ).map((s) => {
                const entry = dictData?.[s.key]?.[s.num];
                return (
                  <div
                    key={s.key}
                    className="flex flex-col justify-between rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/60 p-2.5 sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#374151]">
                        <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
                        {s.name}
                      </span>
                      <span className="font-mono-num rounded-md border border-[#E5DFD2] bg-white px-2 py-0.5 text-sm font-extrabold text-[#111827]">
                        {s.num}
                      </span>
                    </div>
                    <div className="my-2.5 flex items-center justify-center sm:my-3">
                      <DreamIllustration en={entry?.[0]} zh={entry?.[1]} num={s.num} source={s.key} />
                    </div>
                    <div className="border-t border-[#EFECE4] pt-2.5 text-center">
                      <div className="text-[18px] leading-relaxed font-semibold tracking-wide text-[#111827] break-words sm:text-[19px]">
                        {isZh ? entry?.[1] || entry?.[0] || '—' : entry?.[0] || entry?.[1] || '—'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className={`grid grid-cols-1 items-start gap-5 ${permutation ? 'lg:grid-cols-2' : ''}`}>
            <LazyHistoryTableCard
              title={t('Straight Number History Results', '正字中奖记录')}
              icon={<Target className="h-5 w-5 text-[#C89B3C]" />}
              rows={straightRows}
              loadingShard={loadingShard}
              t={t}
              toPath={toPath}
              renderPrizeBadge={prizeBadge}
            />
            {permutation && (
              <LazyHistoryTableCard
                title={t('Permutation Number History Results', '跳字 / 排字中奖记录')}
                icon={<Shuffle className="h-5 w-5 text-[#C89B3C]" />}
                rows={permRows}
                loadingShard={loadingShard}
                t={t}
                toPath={toPath}
                renderPrizeBadge={prizeBadge}
              />
            )}
          </div>
        </>
      )}

      {/* Subtle zero-cost architecture trust note */}
      <div className="flex items-center justify-center gap-2 pt-2 text-[11px] text-[#6B7280]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#C89B3C]" />
        <span>
          {t(
            'Powered by 4DNova 64-shard canonical permutation index for instant zero-latency historical queries.',
            '由 4DNova 64 分片全历史排字索引引擎驱动，毫秒级检索历年万字开彩数据。'
          )}
        </span>
      </div>
    </div>
  );
};
