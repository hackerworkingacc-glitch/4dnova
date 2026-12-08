import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, Image as ImageIcon, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { MultiSelectLogoDropdown } from '../components/MultiSelectLogoDropdown';
import { ShareMenuButton } from '../components/ShareBar';
import { DICT_SOURCES } from '../constants/operators';
import { loadDictionary, loadDictShardFor4D, type Dict4DShard } from '../utils/staticData';
import type { DictionaryDatabase, DictSourceKey } from '../types/lottery';

const QUICK_CHIPS = [
  { en: 'Dragon', zh: '龙', q: 'dragon', qZh: '龙' },
  { en: 'Tiger', zh: '虎', q: 'tiger', qZh: '虎' },
  { en: 'Snake', zh: '蛇', q: 'snake', qZh: '蛇' },
  { en: 'Money', zh: '钱', q: 'money', qZh: '钱' },
  { en: 'Car', zh: '车', q: 'car', qZh: '车' },
  { en: 'Gold', zh: '金', q: 'gold', qZh: '金' },
  { en: 'Turtle', zh: '乌龟', q: 'turtle', qZh: '乌龟' },
  { en: '1234', zh: '1234', q: '1234', qZh: '1234' }
];

export const DictionaryPage: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlParam = searchParams.get('q') ?? searchParams.get('num4d');
  const initialQ = urlParam === null ? '8888' : urlParam;

  const [input, setInput] = useState(initialQ);
  const [query, setQuery] = useState(initialQ);
  const [withImage, setWithImage] = useState(true);
  const [enabled, setEnabled] = useState<Set<DictSourceKey>>(
    () => new Set<DictSourceKey>(['magnum', 'sportstoto', 'damacai', 'tpk'])
  );
  const [dictData, setDictData] = useState<DictionaryDatabase | null>(null);
  const [shardData, setShardData] = useState<Dict4DShard | null>(null);
  const [loading, setLoading] = useState(true);

  const isExact4D = /^\d{4}$/.test(query);

  // Fast path: 4D exact queries (including default 8888) fetch only one ~9.5 KB shard;
  // full 1.12 MB dictionary is only fetched & cached when doing a keyword search.
  useEffect(() => {
    let cancelled = false;
    if (!query) {
      setLoading(false);
      return;
    }
    if (isExact4D) {
      if (dictData) {
        setLoading(false);
        return;
      }
      setLoading(true);
      loadDictShardFor4D(query)
        .then((shard) => {
          if (!cancelled) setShardData(shard);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      if (dictData) {
        setLoading(false);
        return;
      }
      setLoading(true);
      loadDictionary()
        .then((d) => {
          if (!cancelled) setDictData(d);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [query, isExact4D, dictData]);

  useEffect(() => {
    const raw = searchParams.get('q') ?? searchParams.get('num4d');
    const q = raw === null ? '8888' : raw;
    setInput(q);
    setQuery(q);
  }, [searchParams]);

  const toggleSource = (key: DictSourceKey) => {
    setEnabled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const runSearch = (term: string) => {
    const clean = term.trim();
    setInput(clean);
    setQuery(clean);
    setSearchParams({ q: clean });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(input);
  };

  const activeSources = useMemo(() => DICT_SOURCES.filter((s) => enabled.has(s.key)), [enabled]);

  const groupedResults = useMemo(() => {
    if (!query || !dictData || isExact4D) return [];
    const qLower = query.toLowerCase();
    return activeSources
      .map((src) => {
        const map = dictData[src.key] || {};
        const items: { num: string; en: string; zh: string }[] = [];
        for (const [num, entry] of Object.entries(map)) {
          const [en = '', zh = ''] = entry;
          if (
            num.includes(qLower) ||
            en.toLowerCase().includes(qLower) ||
            zh.includes(query)
          ) {
            items.push({ num, en, zh });
          }
        }
        items.sort((a, b) => a.num.localeCompare(b.num));
        return { src, total: items.length, shown: items.slice(0, 80) };
      })
      .filter((g) => g.total > 0);
  }, [query, dictData, isExact4D, activeSources]);

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pt-4 pb-8 sm:space-y-6 sm:px-6 sm:pt-6">
      {/* Compact Editorial Search Card (keeps Dictionary cards above the fold on mobile) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-4"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h1 className="truncate text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
            <span className="sm:hidden">{t('4D Dictionary', '万字图解')}</span>
            <span className="hidden sm:inline">{t('4D Dictionary — Dream & Number Lookup', '万字图 — 输入梦境、事物或号码查万字图解')}</span>
          </h1>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#6B7280] sm:text-xs">
            <Sparkles className="h-3 w-3 shrink-0 text-[#C89B3C]" />
            <span className="sm:hidden">{t('31k entries', '31,000 图解')}</span>
            <span className="hidden sm:inline">{t('31,000 bilingual meanings', '收录 31,000 条中英图解')}</span>
          </span>
        </div>

        {/* Inline Search Input + Button */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              id="dict-query"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t(
                'Dream keyword (dragon, car) or 4D (1234)...',
                '输入梦境关键字（龙、车、dragon）或 4D 号码...'
              )}
              className="h-10 w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] pr-3 pl-9 text-sm font-medium text-[#111827] placeholder:text-[#6B7280] focus:border-[#C89B3C] focus:bg-white focus:outline-none sm:text-base"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#C89B3C] px-4 text-sm font-bold whitespace-nowrap text-white shadow-xs transition hover:bg-[#B38629] sm:px-5"
          >
            <Search className="h-4 w-4" />
            <span>{t('Search', '搜索')}</span>
          </button>
        </div>

        {/* Single-Line Scrollable Popular Dream Chips */}
        <div className="mt-2.5 flex items-center gap-1.5">
          <span className="shrink-0 text-[11px] font-semibold text-[#6B7280] sm:text-xs">
            {t('Popular:', '热门:')}
          </span>
          <div className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.q}
                type="button"
                onClick={() => runSearch(isZh ? chip.qZh : chip.q)}
                className="shrink-0 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6] sm:px-3 sm:py-1 sm:text-xs"
              >
                {isZh ? chip.zh : chip.en}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Sources Selector + Images Switch */}
        <div className="mt-2.5 border-t border-[#EFECE4] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold tracking-wider whitespace-nowrap text-[#6B7280] uppercase sm:text-xs">
              {t(`Sources (${enabled.size}/${DICT_SOURCES.length})`, `万字图版本（已选 ${enabled.size}/${DICT_SOURCES.length}）`)}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={withImage}
              onClick={() => setWithImage((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition sm:px-3 sm:text-xs ${
                withImage
                  ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                  : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#6B7280]'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span className="sm:hidden">{t('Images', '图解')}</span>
              <span className="hidden sm:inline">{t('Show Illustrations', '显示图解')}</span>
              <span
                className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  withImage ? 'bg-[#C89B3C]' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`h-3 w-3 rounded-full bg-white transition-transform ${
                    withImage ? 'translate-x-3' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="lg:max-w-lg">
            <MultiSelectLogoDropdown
              options={DICT_SOURCES.map((s) => ({
                id: s.key,
                label: isZh ? s.titleZh : s.titleEn,
                logo: s.logo
              }))}
              selected={enabled}
              onToggle={toggleSource}
              onClearAll={() => setEnabled(new Set())}
              quickActions={[
                {
                  label: t('Select All', '全选'),
                  onClick: () => setEnabled(new Set<DictSourceKey>(['magnum', 'sportstoto', 'damacai', 'tpk']))
                }
              ]}
              placeholder={t('Select dictionary sources...', '请选择万字图版本...')}
              clearLabel={t('Clear all sources', '清空版本')}
              ariaLabel={t('Dictionary Sources', '万字图版本选择')}
            />
          </div>
        </div>
      </form>

      {/* Results Area */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-xs text-gray-500 sm:text-sm">
          {t('Loading 4D Dictionary...', '正在读取万字图...')}
        </div>
      ) : activeSources.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-8 text-center">
          <p className="text-xs font-medium text-[#4B5563] sm:text-sm">
            {t('Please select at least one dictionary source above.', '请在上方至少选择一个万字图版本。')}
          </p>
          <button
            type="button"
            onClick={() => setEnabled(new Set<DictSourceKey>(['magnum', 'sportstoto', 'damacai', 'tpk']))}
            className="mt-3 rounded-xl bg-[#C89B3C] px-4 py-2 text-xs font-bold text-white hover:bg-[#B38629]"
          >
            {t('Select All Sources', '全选万字图版本')}
          </button>
        </div>
      ) : !query ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center">
          <p className="text-xs font-medium text-[#4B5563] sm:text-sm">
            {t(
              'Enter a dream keyword or 4D number above, or tap any popular topic to find lucky numbers.',
              '请在上方输入梦境关键字或 4 位号码，或点击热门词条立即查万字图解。'
            )}
          </p>
        </div>
      ) : isExact4D ? (
        <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
          <div className="mb-3.5 flex items-center justify-between gap-2 sm:mb-4">
            <h2 className="text-[15px] font-extrabold text-[#111827] sm:text-base">
              {t(`4D Dictionary · ${query}`, `${query} 万字图解`)}
            </h2>
            <ShareMenuButton
              variant="pill"
              title={t(`4DNova 4D Dictionary: ${query}`, `4D星耀 万字图解：「${query}」`)}
              text={
                isZh
                  ? `4D星耀 万字图解：「${query}」对应的万能、多多、大马彩与大伯公万字号码：`
                  : `4DNova 4D Dream Dictionary for "${query}" — Magnum, SportsToto, Damacai & Tua Pek Kong numbers:`
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">
            {activeSources.map((src) => {
              const num = src.key === 'tpk' ? query.slice(1) : query;
              const entry = (dictData?.[src.key]?.[num]) || (shardData?.[src.key]?.[num]);
              return (
                <div
                  key={src.key}
                  className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/70 p-2.5 sm:p-3.5"
                >
                  <div className="flex min-w-0 items-center justify-between gap-1">
                    <span className="inline-flex min-w-0 items-center gap-1 text-xs font-bold whitespace-nowrap text-[#374151] sm:gap-1.5 sm:text-sm">
                      <img src={src.logo} alt={isZh ? src.nameZh : src.name} className="h-4 w-4 shrink-0 rounded object-contain sm:h-5 sm:w-5" />
                      {isZh ? (
                        <span className="truncate">{src.nameZh}</span>
                      ) : (
                        <>
                          <span className="truncate sm:hidden">{src.shortEn}</span>
                          <span className="hidden truncate sm:inline">{src.name}</span>
                        </>
                      )}
                    </span>
                    {src.key === 'tpk' ? (
                      <span
                        title={t('Last 3 digits of 4D', '取 4D 后三位')}
                        className="font-mono-num shrink-0 rounded-md border border-[#E5DFD2] bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-[#111827] sm:px-2 sm:text-xs"
                      >
                        {num}
                        <span className="ml-1 text-[10px] font-semibold text-[#9A7020]">3D</span>
                      </span>
                    ) : (
                      <Link
                        to={toPath(`/4d-history/${num}`)}
                        title={t(`View 4D History for ${num}`, `查看 ${num} 历年中奖记录`)}
                        className="font-mono-num shrink-0 rounded-md bg-[#0F1218] px-1.5 py-0.5 text-[11px] font-extrabold text-[#E6B958] hover:bg-[#C89B3C] hover:text-[#0F1218] sm:px-2 sm:text-xs"
                      >
                        {num}
                      </Link>
                    )}
                  </div>
                  {withImage && (
                    <div className="my-2 flex items-center justify-center sm:my-3">
                      <DreamIllustration en={entry?.[0]} zh={entry?.[1]} num={num} source={src.key} />
                    </div>
                  )}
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
      ) : groupedResults.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-xs text-gray-600 sm:text-sm">
          {t(
            `No dictionary entries matched "${query}". Try another English/Chinese keyword or 4-digit number.`,
            `没有找到与 "${query}" 相关的万字图解，请尝试其他中英文关键字或 4 位号码。`
          )}
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-bold text-[#4B5563] sm:text-sm">
              {t(`Results for "${query}"`, `「${query}」搜索结果`)}
            </span>
            <ShareMenuButton
              variant="pill"
              title={t(`4DNova 4D Dictionary: ${query}`, `4D星耀 万字图解：「${query}」`)}
              text={
                isZh
                  ? `4D星耀 万字图解：「${query}」对应的万能、多多、大马彩与大伯公万字号码：`
                  : `4DNova 4D Dream Dictionary for "${query}" — Magnum, SportsToto, Damacai & Tua Pek Kong numbers:`
              }
            />
          </div>
          {groupedResults.map(({ src, total, shown }) => (
            <section
              key={src.key}
              className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF8F4] px-4 py-3 sm:px-5 sm:py-3.5">
                <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                  <img src={src.logo} alt={src.name} className="h-5 w-5 shrink-0 rounded object-contain sm:h-6 sm:w-6" />
                  <h2 className="truncate text-[15px] font-bold text-[#111827] sm:text-base">
                    {isZh ? src.titleZh : src.titleEn}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-[#F1EDE4] px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-[#4A3C22] sm:px-3">
                  {total} {t('results', '条图解')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 sm:gap-3.5 sm:p-4 lg:grid-cols-4">
                {shown.map((item) => (
                  <div
                    key={`${src.key}-${item.num}`}
                    className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-white p-2.5 transition hover:border-[#C89B3C] hover:shadow-md sm:p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className={`h-2 w-2 rounded-full ${src.dot}`} />
                      {src.key === 'tpk' ? (
                        <span className="font-mono-num rounded-md bg-[#F1EDE4] px-2 py-0.5 text-xs font-extrabold text-[#4A3C22] sm:text-sm">
                          {item.num}
                        </span>
                      ) : (
                        <Link
                          to={toPath(`/4d-history/${item.num}`)}
                          className="font-mono-num rounded-md bg-[#0F1218] px-2 py-0.5 text-xs font-extrabold text-[#E6B958] transition hover:bg-[#C89B3C] hover:text-[#0F1218] sm:text-sm"
                        >
                          {item.num}
                        </Link>
                      )}
                    </div>

                    {withImage && (
                      <div className="my-2 flex items-center justify-center sm:my-3">
                        <DreamIllustration en={item.en} zh={item.zh} num={item.num} source={src.key} />
                      </div>
                    )}

                    <div className="border-t border-[#F3F0E8] pt-2 text-center sm:pt-2.5">
                      <div className="text-[15px] leading-snug font-semibold tracking-wide text-[#111827] break-words sm:text-base sm:leading-relaxed">
                        {isZh ? item.zh || item.en || '—' : item.en || item.zh || '—'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {total > shown.length && (
                <div className="border-t border-[#EFECE4] bg-[#FAF8F4] px-4 py-2.5 text-center text-[11px] font-semibold text-[#6B7280] sm:text-xs">
                  {t(
                    `Showing first ${shown.length} of ${total} matches — enter a more specific keyword to narrow results.`,
                    `仅显示前 ${shown.length} 条结果（共 ${total} 条），请输入更精确的关键字筛选。`
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
