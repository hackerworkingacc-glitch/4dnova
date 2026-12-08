import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, ChevronLeft, ChevronRight, Database, Info } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  Standard4DCard,
  MagnumJackpotGoldCard,
  MagnumLifeCard,
  SportsToto5D6DCard,
  SportsTotoLottoCard,
  Damacai3Plus3DCard,
  Sabah3DCard,
  SabahLottoCard
} from '../components/ResultCards';
import { MultiSelectLogoDropdown } from '../components/MultiSelectLogoDropdown';
import { OPERATORS, WEST_MY_OPS, ALL_OP_CODES, OP_META_MAP } from '../constants/operators';
import { loadPastIndex, loadPastMonth, type PastIndexData } from '../utils/staticData';
import { formatDrawDate } from '../utils/dateFormat';
import { formatIsoToFeedDD, parsePastHtmlCards, type ParsedPastItem } from '../utils/parsePastHtml';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import type { PastDayContent, CompactDrawData, Standard4DFeed, OperatorCode } from '../types/lottery';

const PAST_ORDER: OperatorCode[] = ['M', 'T', 'D', 'K', 'B', 'W', 'S', 'G', 'N', 'P', 'H'];

function compactToFeed(isoDate: string, item?: CompactDrawData): Standard4DFeed | undefined {
  if (!item) return undefined;
  const feed: Standard4DFeed = {
    DD: formatIsoToFeedDD(isoDate),
    DN: item.dn || '',
    LS: '0',
    P1: item.p1,
    P2: item.p2,
    P3: item.p3
  };
  item.s.forEach((v, i) => {
    feed[`S${i + 1}`] = v;
  });
  item.c.forEach((v, i) => {
    feed[`C${i + 1}`] = v;
  });
  return feed;
}

function maskToOps(mask: number, opsOrder: OperatorCode[]): OperatorCode[] {
  const result: OperatorCode[] = [];
  for (let i = 0; i < opsOrder.length; i++) {
    if ((mask & (1 << i)) !== 0) result.push(opsOrder[i]);
  }
  return result;
}

function opsToMask(selected: Set<OperatorCode>, opsOrder: OperatorCode[]): number {
  let mask = 0;
  for (let i = 0; i < opsOrder.length; i++) {
    if (selected.has(opsOrder[i])) mask |= 1 << i;
  }
  return mask;
}

export const PastResultsPage: React.FC = () => {
  const { date: paramDate } = useParams<{ date?: string }>();
  const navigate = useNavigate();
  const { isZh, t, toPath } = useLanguage();

  const [indexData, setIndexData] = useState<PastIndexData | null>(null);
  const [selectedOps, setSelectedOps] = useState<Set<OperatorCode>>(() => new Set(WEST_MY_OPS));
  const [selectedDate, setSelectedDate] = useState<string>(paramDate || '');
  const [dayContent, setDayContent] = useState<PastDayContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoAdjustedDate, setAutoAdjustedDate] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());

  const calendarRef = useRef<HTMLDivElement>(null);
  const lastNavigatedDateRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const [initialized, setInitialized] = useState(false);

  // Close calendar popover on outside click or Escape
  useEffect(() => {
    if (!calendarOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [calendarOpen]);

  // Fetch cached past-index.json once on mount
  useEffect(() => {
    let cancelled = false;
    loadPastIndex()
      .then((raw) => {
        if (cancelled) return;
        const dates = raw?.dates || [];
        const ops = raw?.ops && raw.ops.length > 0 ? raw.ops : ALL_OP_CODES;
        const masks =
          raw?.masks && raw.masks.length === dates.length
            ? raw.masks
            : dates.map(() => (1 << ops.length) - 1);
        setIndexData({ dates, ops, masks });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const dateMaskMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!indexData) return map;
    for (let i = 0; i < indexData.dates.length; i++) {
      map.set(indexData.dates[i], indexData.masks[i]);
    }
    return map;
  }, [indexData]);

  // One-time initialization once indexData loads
  useEffect(() => {
    if (!indexData || initializedRef.current) return;
    initializedRef.current = true;

    const westMask = opsToMask(new Set(WEST_MY_OPS), indexData.ops);
    let initialOps = new Set<OperatorCode>(WEST_MY_OPS);
    let initialDate = '';

    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      const paramMask = dateMaskMap.get(paramDate) || 0;
      if (paramMask !== 0 && (paramMask & westMask) === 0) {
        // Direct link to a date where West MY didn't draw (e.g. Cambodia Mon/Tue/Thu/Fri): select operators that drew on that date
        initialOps = new Set(maskToOps(paramMask, indexData.ops));
        initialDate = paramDate;
        setAutoAdjustedDate(paramDate);
      } else if ((paramMask & westMask) !== 0) {
        initialDate = paramDate;
      }
    }

    if (!initialDate) {
      const targetMask = opsToMask(initialOps, indexData.ops);
      const valid = indexData.dates.filter((_, i) => (indexData.masks[i] & targetMask) !== 0);
      if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
        initialDate = valid.find((d) => d <= paramDate) || valid[0] || '';
      } else {
        initialDate = valid[0] || '';
      }
    }

    setSelectedOps(initialOps);
    if (initialDate) {
      setSelectedDate(initialDate);
      const [y, m] = initialDate.split('-').map(Number);
      if (y && m) {
        setCalYear(y);
        setCalMonth(m - 1);
      }
    }
    setInitialized(true);
  }, [indexData, paramDate, dateMaskMap]);

  // Handle external URL changes (browser Back / Forward or link clicks)
  useEffect(() => {
    if (!indexData || !initialized || !paramDate) return;
    if (paramDate === lastNavigatedDateRef.current) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paramDate)) return;

    const paramMask = dateMaskMap.get(paramDate) || 0;
    const currentMask = opsToMask(selectedOps, indexData.ops);
    if (paramMask !== 0 && (paramMask & currentMask) === 0) {
      setSelectedOps(new Set(maskToOps(paramMask, indexData.ops)));
    }
    setSelectedDate(paramDate);
    const [y, m] = paramDate.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
    }
  }, [paramDate, indexData, initialized, dateMaskMap, selectedOps]);

  // Filtered draw dates for the currently selected operators
  const validDates = useMemo(() => {
    if (!indexData || selectedOps.size === 0) return [];
    const selMask = opsToMask(selectedOps, indexData.ops);
    if (selMask === 0) return [];
    const out: string[] = [];
    for (let i = 0; i < indexData.dates.length; i++) {
      if ((indexData.masks[i] & selMask) !== 0) {
        out.push(indexData.dates[i]);
      }
    }
    return out;
  }, [indexData, selectedOps]);

  const validDateSet = useMemo(() => new Set(validDates), [validDates]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    for (const d of validDates) yrs.add(Number(d.slice(0, 4)));
    return [...yrs].sort((a, b) => b - a);
  }, [validDates]);

  // Whenever selectedOps changes, ensure selectedDate stays on a valid draw date for those operators
  useEffect(() => {
    if (!indexData || !initialized) return;
    if (validDates.length === 0) return;
    if (selectedDate && validDateSet.has(selectedDate)) return;

    const snapped = selectedDate
      ? validDates.find((d) => d <= selectedDate) || validDates[0]
      : validDates[0];
    if (!snapped) return;

    setSelectedDate(snapped);
    const [y, m] = snapped.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
    }
    if (paramDate && paramDate !== snapped) {
      lastNavigatedDateRef.current = snapped;
      navigate(toPath(`/past-results/${snapped}`), { replace: true });
    }
  }, [indexData, initialized, validDates, validDateSet, selectedDate, paramDate, navigate, toPath]);

  // Fetch monthly archive shard via shared staticData cache whenever selectedDate changes
  useEffect(() => {
    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      setDayContent(null);
      return;
    }
    const ym = selectedDate.slice(0, 7);
    let cancelled = false;
    setLoading(true);
    loadPastMonth(ym)
      .then((mData) => {
        if (!cancelled) setDayContent(mData[selectedDate] || null);
      })
      .catch(() => {
        if (!cancelled) setDayContent(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const toggleOp = (code: OperatorCode) => {
    setAutoAdjustedDate(null);
    setSelectedOps((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const chooseDate = (dt: string) => {
    if (!validDateSet.has(dt)) return;
    setSelectedDate(dt);
    const [y, m] = dt.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
    }
    setCalendarOpen(false);
    lastNavigatedDateRef.current = dt;
    navigate(toPath(`/past-results/${dt}`));
  };

  const { prevDrawDate, nextDrawDate } = useMemo(() => {
    if (!selectedDate || validDates.length === 0) {
      return { prevDrawDate: null as string | null, nextDrawDate: null as string | null };
    }
    // validDates is sorted descending (newest -> oldest)
    const prev = validDates.find((d) => d < selectedDate) || null;
    let next: string | null = null;
    for (let i = validDates.length - 1; i >= 0; i--) {
      if (validDates[i] > selectedDate) {
        next = validDates[i];
        break;
      }
    }
    return { prevDrawDate: prev, nextDrawDate: next };
  }, [validDates, selectedDate]);

  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDow = new Date(calYear, calMonth, 1).getDay();

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  // Parse archived HTML into unified structured <ResultCards> + combine with structured Cambodia/ops draws
  const { main4DCards, sideGameItems } = useMemo(() => {
    if (!dayContent || !selectedDate) {
      return {
        main4DCards: [] as { op: OperatorCode; feed: Standard4DFeed }[],
        sideGameItems: [] as ParsedPastItem[]
      };
    }

    const parsedItems = parsePastHtmlCards(dayContent, selectedDate).filter((item) => selectedOps.has(item.op));
    const stdMap = new Map<OperatorCode, Standard4DFeed>();
    const sideList: ParsedPastItem[] = [];

    for (const item of parsedItems) {
      if (item.kind === 'std4d' && !stdMap.has(item.op)) {
        stdMap.set(item.op, item.feed);
      } else if (item.kind !== 'std4d') {
        sideList.push(item);
      }
    }

    // Fallback from structured `ops` map if HTML card wasn't present
    for (const code of ['M', 'T', 'D', 'K', 'B', 'W', 'S'] as OperatorCode[]) {
      if (!selectedOps.has(code) || stdMap.has(code)) continue;
      const feed = compactToFeed(selectedDate, dayContent.ops?.[code]);
      if (feed) stdMap.set(code, feed);
    }

    // Cambodia daily structured draws
    const khEntries: { code: OperatorCode; item?: CompactDrawData }[] = [
      { code: 'G', item: dayContent.g },
      { code: 'N', item: dayContent.n },
      { code: 'P', item: dayContent.p },
      { code: 'H', item: dayContent.h }
    ];
    for (const { code, item } of khEntries) {
      if (!selectedOps.has(code) || stdMap.has(code)) continue;
      const feed = compactToFeed(selectedDate, item);
      if (feed) stdMap.set(code, feed);
    }

    const sortedMain = PAST_ORDER.filter((op) => stdMap.has(op)).map((op) => ({
      op,
      feed: stdMap.get(op)!
    }));
    const sortedSide = [...sideList].sort((a, b) => PAST_ORDER.indexOf(a.op) - PAST_ORDER.indexOf(b.op));

    return { main4DCards: sortedMain, sideGameItems: sortedSide };
  }, [dayContent, selectedDate, selectedOps]);

  const hasAnyResults = main4DCards.length > 0 || sideGameItems.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-3 pt-4 pb-8 sm:px-6 sm:pt-6">
      {/* Header Filter Card: Title + Archive Count -> 11-Operator Multi-Select + Synced Date Picker */}
      <div className="mb-4 rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:mb-5 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h1 className="truncate text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
            <span className="sm:hidden">{t('Past Results', '过往开彩成绩')}</span>
            <span className="hidden sm:inline">{t('Past Draw Results', '过往开彩成绩')}</span>
          </h1>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-[#6B7280]">
            <Database className="h-3 w-3 shrink-0 text-[#C89B3C]" />
            {!indexData ? (
              <span>{t('Loading archive…', '加载档案…')}</span>
            ) : selectedOps.size > 0 ? (
              <span>
                {validDates.length.toLocaleString()}{' '}
                <span className="sm:hidden">{t('draws', '期')}</span>
                <span className="hidden sm:inline">{t('draw dates', '期')}</span>
              </span>
            ) : (
              <span>{t('0 selected', '未选公司')}</span>
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[#EFECE4] pt-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-4">
          {/* 11-Operator Multi-Select Dropdown */}
          <div className="min-w-0 lg:max-w-xl">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold tracking-wider text-[#6B7280] uppercase">
                {t(`Operators (${selectedOps.size}/${OPERATORS.length})`, `万字公司（已选 ${selectedOps.size}/${OPERATORS.length}）`)}
              </span>
            </div>
            <MultiSelectLogoDropdown
              options={OPERATORS.map((op) => ({
                id: op.code,
                label: isZh ? op.labelZh : op.label,
                logo: op.logo
              }))}
              selected={selectedOps}
              onToggle={toggleOp}
              onClearAll={() => {
                setAutoAdjustedDate(null);
                setSelectedOps(new Set());
              }}
              quickActions={[
                {
                  label: t('West MY', '仅西马'),
                  onClick: () => {
                    setAutoAdjustedDate(null);
                    setSelectedOps(new Set(WEST_MY_OPS));
                  }
                },
                {
                  label: t('Select All', '全选'),
                  onClick: () => {
                    setAutoAdjustedDate(null);
                    setSelectedOps(new Set(ALL_OP_CODES));
                  }
                }
              ]}
              placeholder={t('Select 4D operators...', '请选择万字公司...')}
              clearLabel={t('Clear all operators', '清空万字公司')}
              ariaLabel={t('4D Operators', '万字公司选择')}
            />
          </div>

          {/* Date Navigation Bar (Older | Calendar Picker | Newer — strictly synced with selected operators) */}
          <div className="flex items-center justify-between gap-1.5 border-t border-[#EFECE4] pt-3 lg:border-t-0 lg:pt-0 sm:justify-start sm:gap-2">
            {/* Prev Draw */}
            <button
              type="button"
              disabled={!prevDrawDate}
              onClick={() => prevDrawDate && chooseDate(prevDrawDate)}
              className="btn-tactile inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2 text-xs font-bold whitespace-nowrap text-[#374151] transition hover:border-[#C89B3C] disabled:cursor-not-allowed disabled:opacity-40 sm:gap-1 sm:px-3.5 sm:text-sm"
            >
              <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>{t('Older', '上一期')}</span>
            </button>

            {/* Calendar Popover Trigger */}
            <div ref={calendarRef} className="relative min-w-0 shrink-0">
              <button
                type="button"
                disabled={validDates.length === 0}
                onClick={() => {
                  if (!calendarOpen && selectedDate) {
                    const [y, m] = selectedDate.split('-').map(Number);
                    if (y && m) {
                      setCalYear(y);
                      setCalMonth(m - 1);
                    }
                  }
                  setCalendarOpen((v) => !v);
                }}
                className="btn-tactile inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-[#FBF5E6] px-2.5 font-mono-num text-xs font-bold whitespace-nowrap text-[#4A3C22] shadow-2xs transition hover:bg-[#F5E8C7] disabled:cursor-not-allowed disabled:border-[#E5DFD2] disabled:bg-[#FAF8F4] disabled:text-[#6B7280] sm:gap-2 sm:px-4 sm:text-sm"
              >
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[#9A7020] sm:h-4 sm:w-4" />
                {validDates.length > 0 && selectedDate ? (
                  <>
                    <span className="sm:hidden">{selectedDate}</span>
                    <span className="hidden sm:inline">{formatDrawDate(selectedDate, isZh)}</span>
                  </>
                ) : (
                  <span>{t('Select Date', '选择日期')}</span>
                )}
              </button>

              {calendarOpen && (
                <div className="absolute left-1/2 z-30 mt-2 w-72 -translate-x-1/2 rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-2xl sm:right-0 sm:left-auto sm:w-76 sm:translate-x-0 sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => shiftMonth(-1)}
                      className="rounded-lg p-1.5 text-gray-600 hover:bg-[#F1EDE4]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div className="flex items-center gap-1">
                      <select
                        value={calYear}
                        onChange={(e) => setCalYear(Number(e.target.value))}
                        className="rounded-md border border-[#E5DFD2] bg-[#FAF8F4] px-1.5 py-0.5 font-mono-num text-xs font-bold text-[#111827]"
                      >
                        {(availableYears.length ? availableYears : [2026]).map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                      <select
                        value={calMonth}
                        onChange={(e) => setCalMonth(Number(e.target.value))}
                        className="rounded-md border border-[#E5DFD2] bg-[#FAF8F4] px-1.5 py-0.5 text-xs font-bold text-[#111827]"
                      >
                        {Array.from({ length: 12 }, (_, m) => (
                          <option key={m} value={m}>
                            {new Date(2026, m, 1).toLocaleString(isZh ? 'zh-CN' : 'en-US', { month: 'short' })}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      className="rounded-lg p-1.5 text-gray-600 hover:bg-[#F1EDE4]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mb-1 grid grid-cols-7 text-center text-xs font-bold text-[#4B5563]">
                    {(isZh ? ['日', '一', '二', '三', '四', '五', '六'] : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']).map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs">
                    {Array.from({ length: firstDow }).map((_, idx) => (
                      <div key={`e-${idx}`} />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const day = i + 1;
                      const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                      const isValid = validDateSet.has(key);
                      const isSel = key === selectedDate && isValid;
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={!isValid}
                          onClick={() => isValid && chooseDate(key)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono-num transition ${
                            isSel
                              ? 'bg-[#0F1218] font-bold text-[#E6B958]'
                              : isValid
                                ? 'bg-[#FBF5E6] font-bold text-[#4A3C22] ring-1 ring-[#C89B3C]/60 hover:bg-[#C89B3C] hover:text-white'
                                : 'cursor-not-allowed text-[#9CA3AF] opacity-65'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 space-y-1.5 border-t border-[#EFECE4] pt-2.5 text-xs text-gray-600">
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-3 w-3 shrink-0 rounded bg-[#FBF5E6] ring-1 ring-[#C89B3C]/60" />
                      <span>{t('Draw date for selected operators', '所选万字公司有开彩日期')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-3 w-3 shrink-0 rounded bg-gray-100 ring-1 ring-gray-200" />
                      <span>{t('No draw (disabled)', '无开彩（不可点击）')}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Next Draw */}
            <button
              type="button"
              disabled={!nextDrawDate}
              onClick={() => nextDrawDate && chooseDate(nextDrawDate)}
              className="btn-tactile inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2 text-xs font-bold whitespace-nowrap text-[#374151] transition hover:border-[#C89B3C] disabled:cursor-not-allowed disabled:opacity-40 sm:gap-1 sm:px-3.5 sm:text-sm"
            >
              <span>{t('Newer', '下一期')}</span>
              <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Contextual banner when deep link auto-switched operators (e.g. Cambodia-only Monday) */}
      {autoAdjustedDate && autoAdjustedDate === selectedDate && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#C89B3C]/40 bg-[#FBF5E6] px-3.5 py-2.5 text-xs font-medium text-[#4A3C22]">
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-[#9A7020]" />
            <span>
              {t(
                `Showing operators that drew on ${autoAdjustedDate} (West MY had no draw on this date).`,
                `已自动切换至 ${autoAdjustedDate} 当日有开彩的博彩公司（西马当日无开彩）。`
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setAutoAdjustedDate(null)}
            className="shrink-0 font-bold text-[#9A7020] hover:underline"
          >
            {t('Dismiss', '知道了')}
          </button>
        </div>
      )}

      {/* Results Output */}
      {selectedOps.size === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center">
          <p className="text-sm font-medium text-[#4B5563]">
            {t(
              'Please select at least one 4D operator above to view past draw results.',
              '请在上方至少选择一家博彩公司以查看过往开彩成绩。'
            )}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedOps(new Set(WEST_MY_OPS))}
              className="btn-tactile inline-flex h-10 items-center rounded-xl bg-[#C89B3C] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#B38629]"
            >
              {t('Select West MY (Magnum · SportsToto · Damacai)', '一键选择西马三大（万能 · 多多 · 大马彩）')}
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-12 text-center text-sm text-gray-500">
          {t('Loading archived draw results...', '正在加载过往开彩成绩...')}
        </div>
      ) : hasAnyResults ? (
        <div key={`${[...selectedOps].sort().join(',')}-${selectedDate}`} className="animate-tab-enter space-y-6">
          {main4DCards.length > 0 && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {main4DCards.map(({ op, feed }) => {
                const meta = OP_META_MAP[op];
                return (
                  <Standard4DCard
                    key={`std-${op}-${selectedDate}`}
                    title={isZh ? meta.labelZh : meta.label}
                    logo={meta.logo}
                    headerBg={meta.headerBg}
                    headerText={meta.headerText}
                    data={feed}
                    specialCount={meta.specialCount}
                    showZodiac={op === 'T' && Boolean(feed.ZODIAC)}
                    showJackpot={Boolean(feed.JP1 || feed.JP2)}
                  />
                );
              })}
            </div>
          )}

          {sideGameItems.length > 0 && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {sideGameItems.map((item, idx) => {
                if (item.kind === 'magnumGold') return <MagnumJackpotGoldCard key={`mg-${idx}`} data={item.feed} />;
                if (item.kind === 'magnumLife') return <MagnumLifeCard key={`ml-${idx}`} data={item.feed} />;
                if (item.kind === 'toto5d6d') return <SportsToto5D6DCard key={`t56-${idx}`} data={item.feed} />;
                if (item.kind === 'totoLotto') return <SportsTotoLottoCard key={`tl-${idx}`} data={item.feed} />;
                if (item.kind === 'damacai3p3d') return <Damacai3Plus3DCard key={`d3-${idx}`} data={item.feed} />;
                if (item.kind === 'sabah3d') return <Sabah3DCard key={`s3d-${idx}`} data={item.feed} />;
                if (item.kind === 'sabahLotto') return <SabahLottoCard key={`sl-${idx}`} data={item.feed} />;
                if (item.kind === 'htmlFallback') {
                  return (
                    <div
                      key={`fb-${item.op}-${idx}`}
                      className="past-card-grid"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.html) }}
                    />
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-sm text-gray-600">
          {t(
            `No draw results found for the selected operators on ${selectedDate}.`,
            `所选博彩公司在 ${selectedDate} 暂无开彩记录。`
          )}
        </div>
      )}
    </div>
  );
};
