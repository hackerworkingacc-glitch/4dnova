import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, History, ArrowUpRight, Loader2, Calendar } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  ALL_OP_CODES,
  DICT_SOURCES,
  OPERATORS,
  OP_META_MAP,
  WEST_MY_OPS
} from '../constants/operators';
import type { OperatorCode } from '../types/lottery';
import { loadDictShardFor4D, type Dict4DShard } from '../utils/staticData';
import {
  loadHistoryMeta,
  loadHistoryShardForNumber,
  type HistoryMeta,
  type ShardTuple
} from '../utils/historyShard';
import {
  getNoteDrawDates,
  summarizeNoteHistory,
  summarizeNoteHistoryByOperator,
  type NoteDrawDateItem
} from '../utils/noteHistorySummary';
import { DreamIllustration } from './DreamIllustration';
import { MultiSelectLogoDropdown } from './MultiSelectLogoDropdown';

interface NoteNumberInsightsProps {
  num: string;
}

type TimeframeKey = '1y' | '3y' | '5y' | '10y' | 'all';

const EAST_MY_OPS: OperatorCode[] = ['K', 'B', 'W'];
const SG_OPS: OperatorCode[] = ['S'];
const CAMBODIA_OPS: OperatorCode[] = ['G', 'N', 'P', 'H'];

function setsEqual(a: Set<OperatorCode>, b: OperatorCode[]): boolean {
  return a.size === b.length && b.every((code) => a.has(code));
}

function getCutoffIso(tf: TimeframeKey): string | undefined {
  if (tf === 'all') return undefined;
  const years = tf === '1y' ? 1 : tf === '3y' ? 3 : tf === '5y' ? 5 : 10;
  const nowMyt = new Date(Date.now() + 8 * 3600 * 1000);
  nowMyt.setUTCFullYear(nowMyt.getUTCFullYear() - years);
  return nowMyt.toISOString().slice(0, 10);
}

export const NoteNumberInsights: React.FC<NoteNumberInsightsProps> = ({ num }) => {
  const { isZh, t, toPath } = useLanguage();
  const isValid = /^\d{4}$/.test(num);

  const [dictShard, setDictShard] = useState<Dict4DShard | null>(null);
  const [historyMeta, setHistoryMeta] = useState<HistoryMeta | null>(null);
  const [shardRows, setShardRows] = useState<ShardTuple[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOps, setSelectedOps] = useState<Set<OperatorCode>>(
    () => new Set(WEST_MY_OPS)
  );
  const [timeframe, setTimeframe] = useState<TimeframeKey>('all');
  const [showAllDates, setShowAllDates] = useState(false);

  useEffect(() => {
    setShowAllDates(false);
  }, [num, timeframe, selectedOps]);

  useEffect(() => {
    if (!isValid) {
      setDictShard(null);
      setShardRows([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);

    Promise.all([
      loadDictShardFor4D(num).catch(() => null),
      loadHistoryMeta().catch(() => null),
      loadHistoryShardForNumber(num)
        .then((res) => res.rows)
        .catch(() => [] as ShardTuple[])
    ]).then(([dict, meta, rows]) => {
      if (cancelled) return;
      setDictShard(dict);
      if (meta) setHistoryMeta(meta);
      setShardRows(rows);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [num, isValid]);

  const toggleOp = (code: OperatorCode) => {
    setSelectedOps((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const orderedSelectedOps = useMemo(
    () => ALL_OP_CODES.filter((code) => selectedOps.has(code)),
    [selectedOps]
  );

  const cutoffIso = useMemo(() => getCutoffIso(timeframe), [timeframe]);

  const stats = useMemo(
    () =>
      isValid
        ? summarizeNoteHistory(shardRows, historyMeta, num, selectedOps, cutoffIso)
        : { straightHits: 0, top3Hits: 0, boxHits: 0, lastDate: '—' },
    [isValid, historyMeta, shardRows, num, selectedOps, cutoffIso]
  );

  const operatorBreakdown = useMemo(
    () => summarizeNoteHistoryByOperator(shardRows, historyMeta, num, orderedSelectedOps, cutoffIso),
    [shardRows, historyMeta, num, orderedSelectedOps, cutoffIso]
  );

  const drawDates = useMemo(
    () =>
      isValid ? getNoteDrawDates(shardRows, historyMeta, num, selectedOps, cutoffIso) : [],
    [isValid, shardRows, historyMeta, num, selectedOps, cutoffIso]
  );

  const visibleDates = showAllDates ? drawDates : drawDates.slice(0, 10);

  const renderTierPill = (tier: NoteDrawDateItem['tier']) => {
    if (tier === '1st') {
      return (
        <span className="inline-flex rounded-full bg-[#FEE2E2] px-2 py-0.5 text-xs font-bold text-[#B91C1C]">
          {t('1st', '首奖')}
        </span>
      );
    }
    if (tier === '2nd') {
      return (
        <span className="inline-flex rounded-full bg-[#DBEAFE] px-2 py-0.5 text-xs font-bold text-[#1D4ED8]">
          {t('2nd', '二奖')}
        </span>
      );
    }
    if (tier === '3rd') {
      return (
        <span className="inline-flex rounded-full bg-[#DBEAFE] px-2 py-0.5 text-xs font-bold text-[#1D4ED8]">
          {t('3rd', '三奖')}
        </span>
      );
    }
    if (tier === 'Special') {
      return (
        <span className="inline-flex rounded-full bg-[#F1EDE4] px-2 py-0.5 text-xs font-bold text-[#4A3C22]">
          {t('Special', '特别')}
        </span>
      );
    }
    return (
      <span className="inline-flex rounded-full bg-[#F3F4F6] px-2 py-0.5 text-xs font-semibold text-[#374151]">
        {t('Consolation', '安慰')}
      </span>
    );
  };

  if (!isValid) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5DFD2] bg-[#FAF8F4] px-4 py-5 text-center text-xs font-medium text-[#6B7280] sm:text-sm">
        {t(
          'Enter a 4-digit number above to auto-load its 4D Dictionary & 42-year draw history.',
          '输入完整 4 位万字号码，即自动加载万字图解与 42 年开彩战绩。'
        )}
      </div>
    );
  }

  const timeframeOptions: { key: TimeframeKey; labelEn: string; labelZh: string }[] = [
    { key: '1y', labelEn: '1Y', labelZh: '近1年' },
    { key: '3y', labelEn: '3Y', labelZh: '近3年' },
    { key: '5y', labelEn: '5Y', labelZh: '近5年' },
    { key: '10y', labelEn: '10Y', labelZh: '近10年' },
    { key: 'all', labelEn: 'All', labelZh: '全部' }
  ];

  return (
    <div className="space-y-4">
      {/* 1. 4D Dictionary Cards (Placed FIRST above History) */}
      <div className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/75 p-3.5 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#C89B3C]" />
            <h3 className="text-sm font-bold text-[#111827]">
              {t(`4D Dictionary · ${num}`, `万字图解 · ${num}`)}
            </h3>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9A7020]" />}
          </div>
          <Link
            to={toPath(`/4d-dictionary?q=${num}`)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#9A7020] hover:underline"
          >
            <span>{t('Open Dictionary', '打开万字图')}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DICT_SOURCES.map((s) => {
            const keyNum = s.key === 'tpk' ? num.slice(1) : num;
            const entry = dictShard?.[s.key]?.[keyNum];
            return (
              <div
                key={s.key}
                className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-white p-3.5"
              >
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-2 text-base font-extrabold text-[#111827]">
                    <img src={s.logo} alt={isZh ? s.nameZh : s.shortEn} className="h-7 w-7 shrink-0 rounded-md object-contain" />
                    <span className="truncate">{isZh ? s.nameZh : s.shortEn}</span>
                  </span>
                  <span className="font-mono-num shrink-0 rounded-lg border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-1 text-xl font-extrabold tracking-[0.08em] text-[#9A7020]">
                    {keyNum}
                  </span>
                </div>
                <div className="my-3 w-full">
                  <DreamIllustration
                    en={entry?.[0]}
                    zh={entry?.[1]}
                    num={keyNum}
                    source={s.key}
                  />
                </div>
                <div className="border-t border-[#EFECE4] pt-2.5 text-center">
                  <div className="text-base leading-relaxed font-semibold break-words text-[#111827]">
                    {isZh ? entry?.[1] || entry?.[0] || '—' : entry?.[0] || entry?.[1] || '—'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. 42-Year History Summary + Operator Table + Concrete Draw Dates */}
      <div className="space-y-3 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/75 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#C89B3C]" />
            <h3 className="text-sm font-bold text-[#111827]">
              {t(`42-Year History · ${num}`, `42年历史战绩 · ${num}`)}
            </h3>
          </div>
          <Link
            to={toPath(`/4d-history/${num}`)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#9A7020] hover:underline"
          >
            <span>{t('Full 42-Year History', '查看完整42年分析')}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Filter Controls: 5-Region Dropdown + Timeframe Pills */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 sm:max-w-md">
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
                  label: t('All', '全部'),
                  active: setsEqual(selectedOps, ALL_OP_CODES),
                  onClick: () => setSelectedOps(new Set(ALL_OP_CODES))
                },
                {
                  label: t('West', '西马'),
                  active: setsEqual(selectedOps, WEST_MY_OPS),
                  onClick: () => setSelectedOps(new Set(WEST_MY_OPS))
                },
                {
                  label: t('East', '东马'),
                  active: setsEqual(selectedOps, EAST_MY_OPS),
                  onClick: () => setSelectedOps(new Set(EAST_MY_OPS))
                },
                {
                  label: t('Sing', '新加坡'),
                  active: setsEqual(selectedOps, SG_OPS),
                  onClick: () => setSelectedOps(new Set(SG_OPS))
                },
                {
                  label: t('Camb', '柬埔寨'),
                  active: setsEqual(selectedOps, CAMBODIA_OPS),
                  onClick: () => setSelectedOps(new Set(CAMBODIA_OPS))
                }
              ]}
              hideDone
              placeholder={t('Filter 4D operators...', '筛选万字机构...')}
              clearLabel={t('Clear all operators', '清空机构')}
              ariaLabel={t('Filter 4D operators', '筛选万字机构')}
            />
          </div>

          <div className="inline-flex w-fit shrink-0 items-center rounded-xl border border-[#E5DFD2] bg-white p-0.5">
            {timeframeOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTimeframe(opt.key)}
                className={`h-8 rounded-lg px-2.5 text-xs font-bold transition ${
                  timeframe === opt.key
                    ? 'bg-[#0F1218] text-[#F0CB75]'
                    : 'text-[#4B5563] hover:bg-[#FAF8F4]'
                }`}
              >
                {isZh ? opt.labelZh : opt.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Summary Tiles */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-[#E5DFD2] bg-white px-3 py-2">
            <div className="text-xs font-medium text-[#6B7280]">{t('Straight', '正字总开')}</div>
            <div className="font-mono-num text-base font-extrabold text-[#111827]">
              {stats.straightHits}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5DFD2] bg-white px-3 py-2">
            <div className="text-xs font-medium text-[#6B7280]">{t('Top 3', '头二三奖')}</div>
            <div className="font-mono-num text-base font-extrabold text-[#C81E1E]">
              {stats.top3Hits}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5DFD2] bg-white px-3 py-2">
            <div className="text-xs font-medium text-[#6B7280]">{t('Box (All)', '包字总计')}</div>
            <div className="font-mono-num text-base font-extrabold text-[#9A7020]">
              {stats.boxHits}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5DFD2] bg-white px-3 py-2">
            <div className="text-xs font-medium text-[#6B7280]">{t('Last Seen', '最近开出')}</div>
            <div className="font-mono-num truncate text-sm font-bold text-[#374151]">
              {stats.lastDate}
            </div>
          </div>
        </div>

        {/* Per-Operator Breakdown Table */}
        <div className="overflow-hidden rounded-xl border border-[#E5DFD2] bg-white">
          <table className="w-full table-fixed text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5DFD2] bg-[#F1EDE4]/80 font-bold text-[#4B5563]">
                <th className="w-[38%] px-2.5 py-2 sm:px-3">{t('Operator', '万字机构')}</th>
                <th className="px-1.5 py-2 text-right">{t('Top 3', '前三')}</th>
                <th className="px-1.5 py-2 text-right">{t('Spec', '特别')}</th>
                <th className="px-1.5 py-2 text-right">{t('Cons', '安慰')}</th>
                <th className="px-2.5 py-2 text-right sm:px-3">{t('Total', '总数')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EDE4]">
              {operatorBreakdown.rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-xs text-[#6B7280]">
                    {t('Select at least one operator above.', '请在上方至少选择一家万字机构。')}
                  </td>
                </tr>
              ) : (
                operatorBreakdown.rows.map((row) => {
                  const opMeta = OP_META_MAP[row.op];
                  const isZero = row.total === 0;
                  return (
                    <tr key={row.op} className="hover:bg-[#FAF8F4]/70">
                      <td className="px-2.5 py-2 sm:px-3">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <img
                            src={opMeta.logo}
                            alt=""
                            className="h-4 w-4 shrink-0 rounded-sm object-contain"
                          />
                          <span className="truncate font-semibold text-[#111827]">
                            {isZh ? opMeta.shortZh : opMeta.shortEn}
                          </span>
                        </div>
                      </td>
                      <td
                        className={`font-mono-num px-1.5 py-2 text-right font-bold ${
                          row.top3 > 0 ? 'text-[#C81E1E]' : 'text-[#6B7280] opacity-45'
                        }`}
                      >
                        {row.top3}
                      </td>
                      <td
                        className={`font-mono-num px-1.5 py-2 text-right font-semibold ${
                          row.special > 0 ? 'text-[#9A7020]' : 'text-[#6B7280] opacity-45'
                        }`}
                      >
                        {row.special}
                      </td>
                      <td
                        className={`font-mono-num px-1.5 py-2 text-right font-semibold ${
                          row.consolation > 0 ? 'text-[#374151]' : 'text-[#6B7280] opacity-45'
                        }`}
                      >
                        {row.consolation}
                      </td>
                      <td
                        className={`font-mono-num px-2.5 py-2 text-right font-extrabold sm:px-3 ${
                          isZero ? 'text-[#6B7280] opacity-45' : 'text-[#111827]'
                        }`}
                      >
                        {row.total}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {operatorBreakdown.rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-[#E5DFD2] bg-[#FAF8F4] font-extrabold text-[#111827]">
                  <td className="px-2.5 py-2 sm:px-3">{t('Total', '合计')}</td>
                  <td className="font-mono-num px-1.5 py-2 text-right text-[#C81E1E]">
                    {operatorBreakdown.totals.top3}
                  </td>
                  <td className="font-mono-num px-1.5 py-2 text-right text-[#9A7020]">
                    {operatorBreakdown.totals.special}
                  </td>
                  <td className="font-mono-num px-1.5 py-2 text-right text-[#374151]">
                    {operatorBreakdown.totals.consolation}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right sm:px-3">
                    {operatorBreakdown.totals.total}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Concrete Straight Draw Dates List */}
        <div className="overflow-hidden rounded-xl border border-[#E5DFD2] bg-white">
          <div className="flex items-center justify-between border-b border-[#E5DFD2] bg-[#F1EDE4]/70 px-3 py-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#4B5563]">
              <Calendar className="h-3.5 w-3.5 text-[#9A7020]" />
              <span>{t('Draw Dates (Straight)', '具体开彩日期（正字）')}</span>
            </div>
            <span className="font-mono-num text-xs font-bold text-[#6B7280]">
              {drawDates.length}
            </span>
          </div>

          {visibleDates.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[#6B7280]">
              {t('No straight hits in this timeframe.', '所选期间与机构内暂无正字开彩记录。')}
            </div>
          ) : (
            <>
              <table className="w-full table-fixed text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD2] bg-[#FAF8F4] font-bold text-[#6B7280]">
                    <th className="w-[36%] px-2.5 py-1.5 sm:px-3">{t('Date', '日期')}</th>
                    <th className="w-[34%] px-1.5 py-1.5">{t('Operator', '万字机构')}</th>
                    <th className="w-[30%] px-2.5 py-1.5 text-right sm:px-3">{t('Prize', '奖项')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EDE4]">
                  {visibleDates.map((item, idx) => {
                    const opMeta = OP_META_MAP[item.op];
                    return (
                      <tr
                        key={`${item.date}-${item.op}-${item.tier}-${idx}`}
                        className="hover:bg-[#FAF8F4]/70"
                      >
                        <td className="px-2.5 py-2 sm:px-3">
                          <Link
                            to={toPath(`/past-results/${item.date}`)}
                            className="font-mono-num font-bold whitespace-nowrap text-[#111827] hover:text-[#9A7020] hover:underline"
                          >
                            {item.date}
                          </Link>
                        </td>
                        <td className="px-1.5 py-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <img
                              src={opMeta.logo}
                              alt=""
                              className="h-4 w-4 shrink-0 rounded-sm object-contain"
                            />
                            <span className="truncate font-semibold text-[#374151]">
                              {isZh ? opMeta.shortZh : opMeta.shortEn}
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2 text-right sm:px-3">
                          {renderTierPill(item.tier)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {drawDates.length > 10 && (
                <div className="border-t border-[#F1EDE4] bg-[#FAF8F4]/60 px-3 py-2 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllDates((v) => !v)}
                    className="text-xs font-bold text-[#9A7020] hover:underline"
                  >
                    {showAllDates
                      ? t('Show fewer dates', '收起部分日期')
                      : t(`Show all ${drawDates.length} dates`, `展开全部 ${drawDates.length} 期开彩日期`)}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
