import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, History, ArrowUpRight, Loader2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DICT_SOURCES } from '../constants/operators';
import { loadDictShardFor4D, type Dict4DShard } from '../utils/staticData';
import {
  loadHistoryMeta,
  loadHistoryShardForNumber,
  type HistoryMeta,
  type ShardTuple
} from '../utils/historyShard';
import { DreamIllustration } from './DreamIllustration';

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

  const stats = useMemo(() => {
    if (!isValid || !historyMeta) {
      return { straightHits: 0, top3Hits: 0, boxHits: 0, lastDate: '—' };
    }
    let straightHits = 0;
    let top3Hits = 0;
    let lastDateIdx = -1;

    for (const row of shardRows) {
      const dateIdx = row[1];
      const drawn = row[2];
      const tier = historyMeta.tiers[row[3]];
      if (dateIdx > lastDateIdx) lastDateIdx = dateIdx;
      if (drawn === num) {
        straightHits++;
        if (tier === '1st' || tier === '2nd' || tier === '3rd') top3Hits++;
      }
    }

    return {
      straightHits,
      top3Hits,
      boxHits: shardRows.length,
      lastDate: lastDateIdx >= 0 ? historyMeta.dates[lastDateIdx] || '—' : '—'
    };
  }, [isValid, historyMeta, shardRows, num]);

  if (!isValid) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5DFD2] bg-[#FAF8F4] px-4 py-5 text-center text-xs font-medium text-[#6B7280] sm:text-sm">
        {t(
          'Enter a 4-digit number above to auto-load its Nanyang Dream Dictionary & 42-year draw history.',
          '输入完整 4 位万字号码，即自动加载南洋手绘万字图解与 42 年开彩战绩。'
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 42-Year Compact History Summary */}
      <div className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/75 p-3.5 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#C89B3C]" />
            <h3 className="text-sm font-bold text-[#111827]">
              {t(`42-Year History · ${num}`, `42年历史战绩 · ${num}`)}
            </h3>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9A7020]" />}
          </div>
          <Link
            to={toPath(`/4d-history/${num}`)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#9A7020] hover:underline"
          >
            <span>{t('Full 42-Year History', '查看完整42年分析')}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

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
      </div>

      {/* Dream Dictionary Cards */}
      <div className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/75 p-3.5 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#C89B3C]" />
            <h3 className="text-sm font-bold text-[#111827]">
              {t(`4D Dream Dictionary · ${num}`, `万字图解 · ${num}`)}
            </h3>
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
    </div>
  );
};
