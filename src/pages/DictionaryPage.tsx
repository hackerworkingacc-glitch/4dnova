import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, Sparkles, BookmarkPlus, Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { MultiSelectLogoDropdown } from '../components/MultiSelectLogoDropdown';
import { DICT_SOURCES } from '../constants/operators';
import { loadDictionary, loadDictShardFor4D, type Dict4DShard } from '../utils/staticData';
import type { DictionaryDatabase, DictSourceKey } from '../types/lottery';

const QUICK_CHIPS = [
  { en: '1234', zh: '1234', q: '1234', qZh: '1234' },
  { en: 'Dragon', zh: '龙', q: 'dragon', qZh: '龙' },
  { en: 'Dream of God', zh: '梦见财神', q: 'dream of god', qZh: '梦见财神' }
];

const EN_STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'from', 'with', 'about', 'for', 'and', 'or', 'my', 'i',
  'see', 'seeing', 'saw', 'dream', 'dreamed', 'dreaming', 'dreamt', 'nightmare', 'big', 'small', 'many', 'lots', 'lot',
  'what', 'means', 'meaning', 'number', '4d'
]);

const ZH_PREFIX_FILLER_RE = /^(昨晚|昨天|前天|刚才|刚刚|我|自己|经常|老是|好像)?(又)?(梦见过?|梦到过?|做梦|发梦|看见|看到|遇到|碰到|关于|有关|想查|查询)+/;
const ZH_GENERIC_RE = /(很多|一大堆|一只|一条|一个|一些|那种|那个|这个|的|了|吗|呢|呀|啊)/g;

const EN_SYNONYMS: Record<string, string[]> = {
  wealth: ['prosperity', 'wealthy', 'fortune', 'money', 'rich', 'treasure'],
  prosperity: ['wealth', 'fortune', 'choy san'],
  ghost: ['spirit', 'spook', 'devil', 'phantom'],
  car: ['auto', 'automobile', 'vehicle', 'sedan', 'motor'],
  money: ['cash', 'coin', 'banknote', 'wealth', 'dollar'],
  dead: ['death', 'die', 'corpse', 'funeral', 'coffin'],
  snake: ['serpent', 'cobra', 'python', 'viper'],
  turtle: ['tortoise', 'terrapin']
};

interface ExtractedQuery {
  raw: string;
  rawLower: string;
  coreText: string;
  coreLower: string;
  tokens: string[];
  aliases: Map<string, string[]>;
}

function buildExtractedQuery(rawQuery: string): ExtractedQuery {
  const raw = rawQuery.trim();
  const rawLower = raw.toLowerCase();

  // Strip natural-language dream phrasing in Chinese and English
  const strippedZh = raw
    .replace(ZH_PREFIX_FILLER_RE, '')
    .replace(ZH_GENERIC_RE, ' ')
    .trim();

  const enWordsRaw = rawLower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const enMeaningful = enWordsRaw.filter((w) => w.length >= 2 && !EN_STOP_WORDS.has(w));

  // Extract CJK chunks cleanly (2+ chars, fallback to single non-filler chars if none)
  const cjkRaw = strippedZh.replace(/[a-zA-Z0-9\s.,!?;:'"()（）【】]+/g, ' ').trim();
  const cjkParts = cjkRaw ? cjkRaw.split(/\s+/).filter(Boolean) : [];

  const coreText = (cjkParts.join(' ') || enMeaningful.join(' ') || raw).trim();
  const coreLower = coreText.toLowerCase();

  const tokenSet = new Set<string>();
  for (const w of enMeaningful) tokenSet.add(w);
  for (const p of cjkParts) {
    if (p.length >= 2) {
      tokenSet.add(p);
      // Extract 2-char CJK sub-terms for compound phrases like "财神送金" -> "财神", "送金" if > 3 chars
      if (p.length >= 4) {
        for (let i = 0; i <= p.length - 2; i++) {
          tokenSet.add(p.slice(i, i + 2));
        }
      }
    } else if (p.length === 1 && !['梦', '见', '看', '有', '人'].includes(p)) {
      tokenSet.add(p);
    }
  }
  const tokens = [...tokenSet];

  const aliases = new Map<string, string[]>();
  for (const tok of tokens) {
    if (EN_SYNONYMS[tok]) aliases.set(tok, EN_SYNONYMS[tok]);
  }

  return { raw, rawLower, coreText, coreLower, tokens, aliases };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesAsciiWord(textLower: string, tok: string): boolean {
  const esc = escapeRegExp(tok);
  const re = tok.length <= 4 ? new RegExp(`\\b${esc}(?:s|es)?\\b`, 'i') : new RegExp(`\\b${esc}`, 'i');
  return re.test(textLower);
}

function scoreEntry(q: ExtractedQuery, num: string, en: string, zh: string): number {
  const enLower = en.toLowerCase();

  if (num.includes(q.rawLower) || enLower.includes(q.rawLower) || (q.raw && zh.includes(q.raw))) {
    return 1000;
  }

  if (q.coreLower && q.coreLower.length >= 2) {
    if (enLower.includes(q.coreLower) || (q.coreText && zh.includes(q.coreText))) {
      return 850;
    }
  }

  if (q.tokens.length === 0) return 0;

  let matchedCount = 0;
  let synonymBoostCount = 0;

  for (const tok of q.tokens) {
    const isAscii = /^[a-z0-9-]+$/i.test(tok);
    const directHit = isAscii ? matchesAsciiWord(enLower, tok) || num.includes(tok) : zh.includes(tok);
    if (directHit) {
      matchedCount++;
    } else {
      const syns = q.aliases.get(tok);
      if (syns && syns.some((s) => matchesAsciiWord(enLower, s))) {
        synonymBoostCount++;
      }
    }
  }

  const effectiveHits = matchedCount + synonymBoostCount * 0.8;
  if (effectiveHits <= 0) return 0;

  // All tokens matched (including clean synonyms like God + Prosperity for "God of Wealth")
  if (matchedCount + synonymBoostCount >= q.tokens.length && q.tokens.length >= 2) {
    return 720 + matchedCount * 15;
  }

  // For 2+ word EN queries (e.g. "God of Wealth"), ignore weak single-token matches if token is very generic unless >= 5 chars or direct synonym focus
  if (q.tokens.length >= 2 && matchedCount === 1 && synonymBoostCount === 0) {
    const singleTok = q.tokens.find((tok) =>
      /^[a-z0-9-]+$/i.test(tok) ? matchesAsciiWord(enLower, tok) : zh.includes(tok)
    );
    if (singleTok && /^[a-z0-9-]+$/i.test(singleTok) && singleTok.length < 5) {
      return 0;
    }
  }

  // Partial match: prefer exact multi-token or strong single-token hits
  const minRequired = q.tokens.length >= 3 ? Math.min(2, matchedCount + synonymBoostCount) : 1;
  if (matchedCount + synonymBoostCount < minRequired && matchedCount === 0) return 0;

  return Math.round(300 + effectiveHits * 120);
}

export const DictionaryPage: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();
  const { createNote } = useNotes();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlParam = searchParams.get('q') ?? searchParams.get('num4d');
  const initialQ = urlParam === null ? '8888' : urlParam;

  const [input, setInput] = useState(initialQ);
  const [query, setQuery] = useState(initialQ);
  const [enabled, setEnabled] = useState<Set<DictSourceKey>>(
    () => new Set<DictSourceKey>(['magnum', 'sportstoto', 'damacai', 'tpk'])
  );
  const [dictData, setDictData] = useState<DictionaryDatabase | null>(null);
  const [shardData, setShardData] = useState<Dict4DShard | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedNoteIds, setSavedNoteIds] = useState<Record<string, string>>({});

  const saveDictionaryNote = (saveKey: string, num: string, note: string) => {
    const id = createNote({ num, note });
    setSavedNoteIds((prev) => ({ ...prev, [saveKey]: id }));
  };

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
    const extracted = buildExtractedQuery(query);
    return activeSources
      .map((src) => {
        const map = dictData[src.key] || {};
        const scored: { num: string; en: string; zh: string; score: number }[] = [];
        let topScore = 0;
        for (const [num, entry] of Object.entries(map)) {
          const [en = '', zh = ''] = entry;
          const score = scoreEntry(extracted, num, en, zh);
          if (score > 0) {
            if (score > topScore) topScore = score;
            scored.push({ num, en, zh, score });
          }
        }
        // Keep high-precision exact/core/AND matches uncluttered by loose partial hits
        const filtered =
          topScore >= 850
            ? scored.filter((it) => it.score >= 700)
            : topScore >= 700
              ? scored.filter((it) => it.score >= 420)
              : scored;
        filtered.sort((a, b) => b.score - a.score || a.num.localeCompare(b.num));
        return {
          src,
          total: filtered.length,
          shown: filtered.slice(0, topScore >= 700 ? 80 : 32)
        };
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
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-[#4B5563]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C89B3C]" />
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

        {/* 3 Clean Example Chips with larger legible text */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="shrink-0 text-xs font-bold text-[#4B5563] sm:text-sm">
            {t('Examples:', '例子：')}
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.q}
                type="button"
                onClick={() => runSearch(isZh ? chip.qZh : chip.q)}
                className="shrink-0 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-1 text-xs font-semibold whitespace-nowrap text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6] sm:px-3.5 sm:text-sm"
              >
                {isZh ? chip.zh : chip.en}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Sources Selector */}
        <div className="mt-2.5 border-t border-[#EFECE4] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wider whitespace-nowrap text-[#4B5563] uppercase">
              {t(`Sources (${enabled.size}/${DICT_SOURCES.length})`, `万字图版本（已选 ${enabled.size}/${DICT_SOURCES.length}）`)}
            </span>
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
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
            <h2 className="text-base font-extrabold text-[#111827] sm:text-lg">
              {t(`4D Dictionary · ${query}`, `${query} 万字图解`)}
            </h2>
            {(() => {
              const exactSaveKey = `exact-${query}`;
              const savedId = savedNoteIds[exactSaveKey];
              if (savedId) {
                return (
                  <Link
                    to={toPath(`/notes?id=${savedId}`)}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-100 sm:text-sm"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('Saved · View Note', '已存 · 查看笔记')}</span>
                  </Link>
                );
              }
              return (
                <button
                  type="button"
                  onClick={() => {
                    const meanings = activeSources
                      .map((src) => {
                        const num = src.key === 'tpk' ? query.slice(1) : query;
                        const entry = dictData?.[src.key]?.[num] || shardData?.[src.key]?.[num];
                        const meaning = isZh ? entry?.[1] || entry?.[0] : entry?.[0] || entry?.[1];
                        if (!meaning) return '';
                        return `${isZh ? src.nameZh : src.shortEn}: ${meaning}`;
                      })
                      .filter(Boolean);
                    saveDictionaryNote(exactSaveKey, query, meanings.join(' · '));
                  }}
                  className="btn-tactile inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-[#FBF5E6] px-3 text-xs font-bold whitespace-nowrap text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#F3E8CE] sm:text-sm"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 shrink-0 text-[#9A7020]" />
                  <span>{t('Save to Notes', '保存到笔记')}</span>
                </button>
              );
            })()}
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {activeSources.map((src) => {
              const num = src.key === 'tpk' ? query.slice(1) : query;
              const entry = (dictData?.[src.key]?.[num]) || (shardData?.[src.key]?.[num]);
              return (
                <div
                  key={src.key}
                  className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/70 p-3.5"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-bold whitespace-nowrap text-[#374151]">
                      <img src={src.logo} alt={isZh ? src.nameZh : src.name} className="h-5 w-5 shrink-0 rounded object-contain" />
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
                        className="font-mono-num shrink-0 rounded-md border border-[#E5DFD2] bg-white px-2 py-0.5 text-xs font-extrabold text-[#111827]"
                      >
                        {num}
                        <span className="ml-1 text-xs font-semibold text-[#9A7020]">3D</span>
                      </span>
                    ) : (
                      <Link
                        to={toPath(`/4d-history/${num}`)}
                        title={t(`View 4D History for ${num}`, `查看 ${num} 历年中奖记录`)}
                        className="font-mono-num shrink-0 rounded-md bg-[#0F1218] px-2 py-0.5 text-xs font-extrabold text-[#E6B958] hover:bg-[#C89B3C] hover:text-[#0F1218]"
                      >
                        {num}
                      </Link>
                    )}
                  </div>
                  <div className="my-3 w-full">
                    <DreamIllustration en={entry?.[0]} zh={entry?.[1]} num={num} source={src.key} />
                  </div>
                  <div className="border-t border-[#EFECE4] pt-2.5 text-center">
                    <div className="text-base leading-relaxed font-semibold tracking-wide text-[#111827] break-words">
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
          <div className="px-1">
            <span className="text-xs font-bold text-[#4B5563] sm:text-sm">
              {t(`Results for "${query}"`, `「${query}」搜索结果`)}
            </span>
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

              <div className="grid grid-cols-1 gap-3.5 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-4">
                {shown.map((item) => (
                  <div
                    key={`${src.key}-${item.num}`}
                    className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-white p-3.5 transition hover:border-[#C89B3C] hover:shadow-md"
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

                    <div className="my-3 w-full">
                      <DreamIllustration en={item.en} zh={item.zh} num={item.num} source={src.key} />
                    </div>

                    <div className="border-t border-[#F3F0E8] pt-2.5 text-center">
                      <div className="text-base leading-relaxed font-semibold tracking-wide text-[#111827] break-words">
                        {isZh ? item.zh || item.en || '—' : item.en || item.zh || '—'}
                      </div>
                      {(() => {
                        const cardSaveKey = `kw-${src.key}-${item.num}`;
                        const savedId = savedNoteIds[cardSaveKey];
                        const meaning = isZh ? item.zh || item.en || '' : item.en || item.zh || '';
                        const srcLabel = isZh ? src.nameZh : src.shortEn;
                        if (savedId) {
                          return (
                            <Link
                              to={toPath(`/notes?id=${savedId}`)}
                              className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"
                            >
                              <Check className="h-3.5 w-3.5 shrink-0" />
                              <span>{t('Saved · View Note', '已存 · 查看笔记')}</span>
                            </Link>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              saveDictionaryNote(
                                cardSaveKey,
                                item.num,
                                meaning ? `${srcLabel}: ${meaning}` : srcLabel
                              )
                            }
                            className="btn-tactile mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 text-xs font-bold text-[#4A3C22] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
                          >
                            <BookmarkPlus className="h-3.5 w-3.5 shrink-0 text-[#9A7020]" />
                            <span>{t('Save to Notes', '保存到笔记')}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                ))}
              </div>
              {total > shown.length && (
                <div className="border-t border-[#EFECE4] bg-[#FAF8F4] px-4 py-2.5 text-center text-xs font-semibold text-[#4B5563]">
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
