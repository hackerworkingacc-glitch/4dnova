import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, History, ArrowUpRight, Loader2 } from 'lucide-react';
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
  summarizeNoteHistory,
  summarizeNoteHistoryByOperator
} from '../utils/noteHistorySummary';
import { DreamIllustration } from './DreamIllustration';
import { MultiSelectLogoDropdown } from './MultiSelectLogoDropdown';

interface NoteNumberInsightsProps {
  num: string;
}

export const NoteNumberInsights: React.FC<NoteNumberInsightsProps> = ({ num }) => {
  const { isZh, t, toPath } = useLanguage();
  const isValid = /^\d{4}$/.test(num);

  const [dictShard, setDictShard] = useState<Dict4DShard | null>(null);
  const [historyMeta, setHistoryMeta] = useState<HistoryMeta | null>(null);
  const [shardRows, setShardRows] = useState<ShardTuple[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOps, setSelectedOps] = useState<Set<OperatorCode>>(
    () => new Set(ALL_OP_CODES)
  );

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

  const stats = useMemo(
    () =>
      isValid
        ? summarizeNoteHistory(shardRows, historyMeta, num, selectedOps)
        : { straightHits: 0, top3Hits: 0, boxHits: 0, lastDate: '—' },
    [isValid, historyMeta, shardRows, num, selectedOps]
  );

  const operatorBreakdown = useMemo(
    () => summarizeNoteHistoryByOperator(shardRows, historyMeta, num, orderedSelectedOps),
    [shardRows, historyMeta, num, orderedSelectedOps]
  );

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
                className="flex items-center gap-3 rounded-xl border border-[#E5DFD2] bg-white p-3"
              >
                <div className="shrink-0">
                  <DreamIllustration
                    en={entry?.[0]}
                    zh={entry?.[1]}
                    num={keyNum}
                    source={s.key}
                    compact
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-0.5 flex items-center gap-1.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
                    <span className="truncate text-xs font-bold text-[#6B7280]">
                      {isZh ? s.nameZh : s.shortEn}
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#9A7020]">
                      {keyNum}
                    </span>
                  </div>
                  <div className="line-clamp-2 text-sm font-bold text-[#111827]">
                    {isZh ? entry?.[1] || entry?.[0] || '—' : entry?.[0] || entry?.[1] || '—'}
                  </div>
                  <div className="line-clamp-1 text-xs text-[#6B7280]">
                    {isZh ? entry?.[0] || '' : entry?.[1] || ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. 42-Year History Summary + Per-Operator Breakdown Table (Placed BELOW Dictionary) */}
      <div className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/75 p-3.5 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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

        {/* Operator Filter Dropdown (Defaults to All 11) */}
        <div className="mb-3 max-w-xl">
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
                label: t('Select All', '全选'),
                onClick: () => setSelectedOps(new Set(ALL_OP_CODES))
              },
              {
                label: t('West MY', '仅西马'),
                onClick: () => setSelectedOps(new Set(WEST_MY_OPS))
              }
            ]}
            placeholder={t('Filter 4D operators...', '筛选万字机构...')}
            clearLabel={t('Clear all operators', '清空机构')}
            ariaLabel={t('Filter 4D operators', '筛选万字机构')}
          />
        </div>

        {/* 4 Summary Tiles */}
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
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
      </div>
    </div>
  );
};
