import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, Check, Image as ImageIcon, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { ShareMenuButton } from '../components/ShareBar';
import type { DictionaryDatabase, DictSourceKey } from '../types/lottery';

interface SourceMeta {
  key: DictSourceKey;
  name: string;
  titleEn: string;
  titleZh: string;
  dot: string;
  logo: string;
}

const SOURCES: SourceMeta[] = [
  { key: 'magnum', name: 'Magnum', titleEn: "Magnum's Dictionary", titleZh: '万能万字图', dot: 'bg-[#FACC15]', logo: '/images/logo_magnum.gif' },
  { key: 'sportstoto', name: 'Toto', titleEn: "Toto's Dictionary", titleZh: '多多万字图', dot: 'bg-[#B91C1C]', logo: '/images/logo_toto.gif' },
  { key: 'damacai', name: 'Damacai', titleEn: "Damacai's Dictionary", titleZh: '大马彩万字图', dot: 'bg-[#14247B]', logo: '/images/logo_damacai.gif' },
  { key: 'tpk', name: '大伯公 3D', titleEn: '大伯公 3D', titleZh: '大伯公 3D', dot: 'bg-[#C89B3C]', logo: '/images/tpk.jpg' }
];

const QUICK_CHIPS = [
  { en: 'Dragon', zh: '龙', q: 'dragon', qZh: '龙' },
  { en: 'Tiger', zh: '虎', q: 'tiger', qZh: '虎' },
  { en: 'Snake', zh: '蛇', q: 'snake', qZh: '蛇' },
  { en: 'Money', zh: '钱', q: 'money', qZh: '钱' },
  { en: 'Car', zh: '车', q: 'car', qZh: '车' },
  { en: 'Gold', zh: '金', q: 'gold', qZh: '金' },
  { en: '1234', zh: '1234', q: '1234', qZh: '1234' },
  { en: '8888', zh: '8888', q: '8888', qZh: '8888' }
];

export const DictionaryPage: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || searchParams.get('num4d') || '';

  const [input, setInput] = useState(initialQ);
  const [query, setQuery] = useState(initialQ);
  const [withImage, setWithImage] = useState(true);
  const [enabled, setEnabled] = useState<Set<DictSourceKey>>(
    () => new Set<DictSourceKey>(['magnum', 'sportstoto', 'damacai', 'tpk'])
  );
  const [dictData, setDictData] = useState<DictionaryDatabase | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/data/dictionary.json?v=5', { cache: 'no-cache' })
      .then((r) => r.json())
      .then((d: DictionaryDatabase) => setDictData(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('num4d') || '';
    if (q && q !== query) {
      setInput(q);
      setQuery(q);
    }
  }, [searchParams, query]);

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
    if (clean) setSearchParams({ q: clean });
    else setSearchParams({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(input);
  };

  const activeSources = useMemo(() => SOURCES.filter((s) => enabled.has(s.key)), [enabled]);
  const isExact4D = /^\d{4}$/.test(query);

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
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6 space-y-6">
      {/* Search Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E5DFD2] bg-white p-5 sm:p-6 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]"
      >
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <div className="text-[11px] font-bold tracking-[0.12em] text-[#9A7020] uppercase">
              {t('DREAM & NUMBER DECODER', '万字图梦境解析')}
            </div>
            <h1 className="mt-0.5 text-xl font-extrabold text-[#111827]">
              {t('4D Dictionary — Translate Your Dream Into 4D Numbers', '万字图 — 将您的梦境、事件或灵感转换为万字号码')}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
              <Sparkles className="h-4 w-4 text-[#C89B3C]" />
              <span>{t('31,000 bilingual entries', '收录 31,000 条中英词条')}</span>
            </span>
            <ShareMenuButton
              variant="pill"
              title={
                query
                  ? t(`4DNova 4D Dictionary: ${query}`, `4D星耀 万字图解：「${query}」`)
                  : t('4DNova — Illustrated 4D Dream Dictionary', '4D星耀 — 南洋手绘万字图与大伯公解梦')
              }
              text={
                query
                  ? isZh
                    ? `4D星耀 万字图梦境解析：「${query}」对应的万能、多多、大马彩与大伯公万字号码：`
                    : `4DNova 4D Dream Dictionary for "${query}" — Magnum, SportsToto, Damacai & Tua Pek Kong numbers:`
                  : isZh
                    ? '4D星耀 南洋手绘万字图 — 收录 31,000 条马新万字图与大伯公梦境词条：'
                    : '4DNova Illustrated 4D Dream Dictionary — 31,000 bilingual Malaysian 4D & Tua Pek Kong entries:'
              }
            />
          </div>
        </div>

        {/* Search Input + Button */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              id="num4d"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t(
                'Enter dream keyword (e.g. dragon, money, 龙) or 4D number (e.g. 1234)...',
                '输入中英文关键字（例如：龙、虎、车、dragon）或万字号码（如 1234）...'
              )}
              className="w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] py-3.5 pr-4 pl-11 text-base font-medium text-[#111827] placeholder:text-gray-400 focus:border-[#C89B3C] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C89B3C] px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#B38629]"
          >
            <Search className="h-4 w-4" />
            <span>{t('Search', '搜索')}</span>
          </button>
        </div>

        {/* Quick Popular Dream Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-semibold text-[#6B7280]">{t('Popular:', '热门搜索:')}</span>
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.q}
              type="button"
              onClick={() => runSearch(isZh ? chip.qZh : chip.q)}
              className="rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-1 text-xs font-semibold text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
            >
              {isZh ? chip.zh : chip.en}
            </button>
          ))}
        </div>

        {/* Controls: Top Row (Label + Show Illustrations Toggle) + Symmetrical 2x2 / 4x1 Source Grid */}
        <div className="mt-4 border-t border-[#EFECE4] pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-xs font-extrabold tracking-wider text-[#6B7280] uppercase">
              {t('Sources', '万字图来源')}
            </span>
            <button
              type="button"
              onClick={() => setWithImage((v) => !v)}
              className={`btn-tactile inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                withImage
                  ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                  : 'border-[#E5DFD2] bg-[#FAF8F4] text-gray-500'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{t('Show Illustrations', '显示图解')}</span>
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

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SOURCES.map((src) => {
              const active = enabled.has(src.key);
              return (
                <button
                  key={src.key}
                  type="button"
                  onClick={() => toggleSource(src.key)}
                  className={`btn-tactile flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                    active
                      ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22] shadow-2xs'
                      : 'border-[#E5DFD2] bg-[#FAF8F4] text-gray-600 hover:border-gray-300 hover:text-gray-900'
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <img src={src.logo} alt={src.name} className="h-5 w-5 shrink-0 rounded object-contain" />
                    <span className="truncate">{src.name}</span>
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                      active ? 'bg-[#C89B3C] text-white' : 'border border-[#D5CEBE] bg-white'
                    }`}
                  >
                    {active && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </form>

      {/* Results Area */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-sm text-gray-500">
          {t('Loading 4D Dictionary database...', '正在加载万字图数据库...')}
        </div>
      ) : !query ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center">
          <p className="text-sm font-medium text-[#4B5563]">
            {t(
              'Enter a dream keyword or 4D number above, or tap any popular topic to decode its lucky numbers.',
              '请在上方输入梦境关键字或 4 位号码，或点击热门词条立即查询万字图解。'
            )}
          </p>
        </div>
      ) : isExact4D ? (
        <section className="rounded-2xl border border-[#E5DFD2] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
          <h2 className="mb-4 text-lg font-extrabold text-[#111827] sm:text-xl">
            {t(`Number Dictionary for ${query}`, `${query} 万字图解`)}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {activeSources.map((src) => {
              const num = src.key === 'tpk' ? query.slice(1) : query;
              const entry = dictData?.[src.key]?.[num];
              return (
                <div
                  key={src.key}
                  className="flex flex-col justify-between rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/70 p-2.5 sm:p-3.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap text-[#374151] sm:text-[15px]">
                      <img src={src.logo} alt={src.name} className="h-5 w-5 shrink-0 rounded object-contain" />
                      <span>{src.name}</span>
                    </span>
                    {src.key === 'tpk' ? (
                      <span className="font-mono-num shrink-0 rounded-md bg-white px-2 py-0.5 text-sm font-extrabold text-[#111827] ring-1 ring-[#E5DFD2]">
                        {num}
                      </span>
                    ) : (
                      <Link
                        to={toPath(`/4d-history/${num}`)}
                        className="font-mono-num shrink-0 rounded-md bg-[#0F1218] px-2 py-0.5 text-sm font-extrabold text-[#E6B958] hover:bg-[#C89B3C] hover:text-[#0F1218]"
                      >
                        {num}
                      </Link>
                    )}
                  </div>
                  {withImage && (
                    <div className="my-2.5 flex items-center justify-center sm:my-3">
                      <DreamIllustration en={entry?.[0]} zh={entry?.[1]} num={num} source={src.key} />
                    </div>
                  )}
                  <div className="border-t border-[#EFECE4] pt-2.5 text-center">
                    <div className="text-[19px] leading-relaxed font-semibold tracking-wide text-[#111827] break-words sm:text-[20px]">
                      {isZh ? entry?.[1] || entry?.[0] || '—' : entry?.[0] || entry?.[1] || '—'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : groupedResults.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-sm text-gray-600">
          {t(
            `No dictionary entries matched "${query}". Try another English/Chinese keyword or 4-digit number.`,
            `没有找到与 "${query}" 相关的万字图解，请尝试其他中英文关键字或 4 位号码。`
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedResults.map(({ src, total, shown }) => (
            <section
              key={src.key}
              className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]"
            >
              <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#FAF8F4] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <img src={src.logo} alt={src.name} className="h-6 w-6 rounded object-contain" />
                  <h2 className="text-base font-bold text-[#111827]">
                    {isZh ? src.titleZh : src.titleEn}
                  </h2>
                </div>
                <span className="rounded-full bg-[#F1EDE4] px-3 py-0.5 text-xs font-bold text-[#4A3C22]">
                  {total} {t('entries', '条')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3.5 sm:grid-cols-3 sm:gap-3.5 sm:p-4 lg:grid-cols-4">
                {shown.map((item) => (
                  <div
                    key={`${src.key}-${item.num}`}
                    className="flex flex-col justify-between rounded-xl border border-[#E5DFD2] bg-white p-2.5 transition hover:border-[#C89B3C] hover:shadow-md sm:p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className={`h-2 w-2 rounded-full ${src.dot}`} />
                      {src.key === 'tpk' ? (
                        <span className="font-mono-num rounded-md bg-[#F1EDE4] px-2.5 py-1 text-sm font-extrabold text-[#4A3C22]">
                          {item.num}
                        </span>
                      ) : (
                        <Link
                          to={toPath(`/4d-history/${item.num}`)}
                          className="font-mono-num rounded-md bg-[#0F1218] px-2.5 py-1 text-sm font-extrabold text-[#E6B958] transition hover:bg-[#C89B3C] hover:text-[#0F1218]"
                        >
                          {item.num}
                        </Link>
                      )}
                    </div>

                    {withImage && (
                      <div className="my-2.5 flex items-center justify-center sm:my-3">
                        <DreamIllustration en={item.en} zh={item.zh} num={item.num} source={src.key} />
                      </div>
                    )}

                    <div className="border-t border-[#F3F0E8] pt-2.5 text-center">
                      <div className="text-[19px] leading-relaxed font-semibold tracking-wide text-[#111827] break-words sm:text-[20px]">
                        {isZh ? item.zh || item.en || '—' : item.en || item.zh || '—'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
