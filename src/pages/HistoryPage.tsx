import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Search,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Target,
  Shuffle,
  Database,
  Loader2,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  X
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DreamIllustration } from '../components/DreamIllustration';
import { MultiSelectLogoDropdown } from '../components/MultiSelectLogoDropdown';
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

const OPERATOR_EARLIEST_YEAR: Record<OperatorCode, number> = {
  M: 1985,
  D: 1992,
  T: 1992,
  K: 1995,
  W: 1996,
  B: 2001,
  S: 2007,
  P: 2018,
  H: 2019,
  G: 2020,
  N: 2022
};

const OP_CHART_PALETTE: Record<OperatorCode, string> = {
  M: '#EAB308',
  D: '#2563EB',
  T: '#DC2626',
  K: '#D97706',
  B: '#0284C7',
  W: '#059669',
  S: '#4F46E5',
  G: '#B45309',
  N: '#7C3AED',
  P: '#0D9488',
  H: '#65A30D'
};

function getTodayMytIso(): string {
  // Malaysia Time (UTC+8) YYYY-MM-DD
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

interface HistoryDatePickerProps {
  value: string;
  onChange: (iso: string) => void;
  placeholder: string;
  labelPrefix: string;
  allowClear?: boolean;
  align?: 'left' | 'right';
  maxIso?: string;
  isZh: boolean;
  t: (en: string, zh: string) => string;
}

const HistoryDatePicker: React.FC<HistoryDatePickerProps> = ({
  value,
  onChange,
  placeholder,
  labelPrefix,
  allowClear = false,
  align = 'left',
  maxIso = getTodayMytIso(),
  isZh,
  t
}) => {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const maxYear = Number(maxIso.slice(0, 4)) || new Date().getFullYear();

  const initParts = (value || maxIso).split('-').map(Number);
  const [calYear, setCalYear] = useState(initParts[0] || maxYear);
  const [calMonth, setCalMonth] = useState((initParts[1] || 1) - 1);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleOpen = () => {
    if (!open) {
      const refIso = value || maxIso;
      const [y, m] = refIso.split('-').map(Number);
      if (y && m) {
        setCalYear(y);
        setCalMonth(m - 1);
      }
    }
    setOpen((v) => !v);
  };

  const shiftMonth = (delta: number) => {
    let m = calMonth + delta;
    let y = calYear;
    if (m < 0) {
      m = 11;
      y = Math.max(1985, y - 1);
    } else if (m > 11) {
      m = 0;
      y = Math.min(maxYear, y + 1);
    }
    setCalYear(y);
    setCalMonth(m);
  };

  const yearsList = useMemo(() => {
    const arr: number[] = [];
    for (let y = maxYear; y >= 1985; y--) arr.push(y);
    return arr;
  }, [maxYear]);

  const firstDow = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  return (
    <div ref={popRef} className="relative min-w-0">
      <div className="flex h-10 w-full items-center overflow-hidden rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] transition hover:border-[#C89B3C]">
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 px-2.5 text-left text-xs font-semibold text-[#111827] sm:px-3 sm:text-sm"
        >
          <Calendar className="h-4 w-4 shrink-0 text-[#9A7020]" />
          <span className="truncate font-mono-num">
            <span className="hidden text-[#6B7280] sm:inline">{labelPrefix} </span>
            <span className={value ? 'font-bold text-[#111827]' : 'font-medium text-[#6B7280]'}>
              {value || placeholder}
            </span>
          </span>
        </button>
        {allowClear && value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setOpen(false);
            }}
            aria-label={t('Clear start date', '清除开始日期')}
            className="mr-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#6B7280] transition hover:bg-[#EFECE4] hover:text-[#111827]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          className={`absolute top-full z-40 mt-2 w-[min(18.5rem,calc(100vw-2rem))] rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-2xl sm:w-76 sm:p-4 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="mb-3 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="rounded-lg p-1.5 text-gray-600 hover:bg-[#F1EDE4]"
              aria-label={t('Previous month', '上个月')}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              <select
                value={calYear}
                onChange={(e) => setCalYear(Number(e.target.value))}
                className="rounded-lg border border-[#E5DFD2] bg-[#FAF8F4] px-2 py-1 font-mono-num text-xs font-bold text-[#111827]"
              >
                {yearsList.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                value={calMonth}
                onChange={(e) => setCalMonth(Number(e.target.value))}
                className="rounded-lg border border-[#E5DFD2] bg-[#FAF8F4] px-2 py-1 text-xs font-bold text-[#111827]"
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
              aria-label={t('Next month', '下个月')}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 text-center text-xs font-bold text-[#4B5563]">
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
              const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const disabled = iso > maxIso;
              const isSel = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono-num font-semibold transition ${
                    isSel
                      ? 'bg-[#0F1218] font-bold text-[#E6B958]'
                      : disabled
                        ? 'cursor-not-allowed text-[#9CA3AF] opacity-55'
                        : 'text-[#111827] hover:bg-[#FBF5E6] hover:font-bold hover:text-[#9A7020]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#EFECE4] pt-2.5">
            {allowClear ? (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="text-xs font-bold text-[#6B7280] hover:text-[#111827]"
              >
                {t('All Dates', '不限开始日')}
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => {
                onChange(maxIso);
                setOpen(false);
              }}
              className="text-xs font-bold text-[#9A7020] hover:underline"
            >
              {t('Today', '今天')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface TimeframeDropdownProps {
  value: number;
  options: { years: number; label: string }[];
  onChange: (years: number) => void;
  ariaLabel: string;
}

const TimeframeDropdown: React.FC<TimeframeDropdownProps> = ({ value, options, onChange, ariaLabel }) => {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeLabel = options.find((o) => o.years === value)?.label || options[0]?.label || '';

  return (
    <div ref={popRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`btn-tactile inline-flex h-9 min-w-[102px] items-center justify-between gap-1.5 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition sm:min-w-[126px] sm:gap-2.5 sm:px-3.5 sm:text-sm ${
          open
            ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22] ring-2 ring-[#C89B3C]/20'
            : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#111827] hover:border-[#C89B3C] hover:bg-[#FBF5E6]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#9A7020]" />
          <span>{activeLabel}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#6B7280] transition-transform ${open ? 'rotate-180 text-[#9A7020]' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-30 mt-1.5 w-44 overflow-hidden rounded-xl border border-[#E5DFD2] bg-white p-1.5 shadow-xl"
        >
          {options.map((opt) => {
            const selected = opt.years === value;
            return (
              <button
                key={opt.years}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.years);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition sm:text-sm ${
                  selected
                    ? 'bg-[#FBF5E6] font-bold text-[#4A3C22]'
                    : 'text-[#374151] hover:bg-[#FAF8F4] hover:text-[#111827]'
                }`}
              >
                <span>{opt.label}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#C89B3C]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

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
            <tr className="border-b border-[#EFECE4] bg-[#FAF8F4] text-left text-xs font-extrabold text-[#4B5563] uppercase">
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
          <div className="border-t border-[#EFECE4] bg-[#FAF8F4]/70 px-5 py-3 text-center text-xs font-medium text-[#6B7280]">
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
  const [showDict, setShowDict] = useState(false);
  const [selectedOps, setSelectedOps] = useState<Set<OperatorCode>>(
    () => new Set(OPERATORS.filter((o) => o.defaultChecked).map((o) => o.code))
  );
  const [dtFrom, setDtFrom] = useState('');
  const [dtTo, setDtTo] = useState(() => getTodayMytIso());

  const [meta, setMeta] = useState<HistoryMeta | null>(null);
  const [shardRows, setShardRows] = useState<ShardTuple[]>([]);
  const [loadingShard, setLoadingShard] = useState(false);
  const [dictShard, setDictShard] = useState<Dict4DShard | null>(null);
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [summaryYears, setSummaryYears] = useState<number>(0); // 0 = All Time, >0 = Last N Years
  const [summaryMode, setSummaryMode] = useState<'straight' | 'perm'>('straight');
  const [activeSummaryOp, setActiveSummaryOp] = useState<OperatorCode | null>(null);
  const resultsTopRef = useRef<HTMLElement | null>(null);
  const canGoBack = typeof window !== 'undefined' && window.history.length > 1;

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

  // Dynamic dropdown options based on oldest selected operator history span
  const lookbackOptions = useMemo(() => {
    const currentYear = Number(getTodayMytIso().slice(0, 4)) || 2026;
    const activeCodes = selectedOps.size > 0 ? [...selectedOps] : WEST_MY_OPS;
    const earliestYear = Math.min(...activeCodes.map((op) => OPERATOR_EARLIEST_YEAR[op] || 1985));
    const span = currentYear - earliestYear;
    if (span < 10) {
      return [
        { years: 0, label: t('All Time', '全部') },
        { years: 1, label: t('Last 1 Year', '近 1 年') },
        { years: 2, label: t('Last 2 Years', '近 2 年') },
        { years: 3, label: t('Last 3 Years', '近 3 年') },
        { years: 5, label: t('Last 5 Years', '近 5 年') }
      ];
    }
    return [
      { years: 0, label: t('All Time', '全部') },
      { years: 1, label: t('Last 1 Year', '近 1 年') },
      { years: 3, label: t('Last 3 Years', '近 3 年') },
      { years: 5, label: t('Last 5 Years', '近 5 年') },
      { years: 10, label: t('Last 10 Years', '近 10 年') }
    ];
  }, [selectedOps, t]);

  useEffect(() => {
    if (!lookbackOptions.some((o) => o.years === summaryYears)) {
      setSummaryYears(0);
    }
  }, [lookbackOptions, summaryYears]);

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
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {canGoBack && (
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label={t('Go back', '返回上一页')}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 text-xs font-bold text-[#374151] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('Back', '返回')}</span>
              </button>
            )}
            <h1 className="truncate text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
              <span className="sm:hidden">{t('4D History', '万字历年查询')}</span>
              <span className="hidden sm:inline">{t('4D History — Winning Records & Permutation Lookup', '万字历年查询 — 正字与包字开彩统计')}</span>
            </h1>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-[#4B5563]">
            <Database className="h-3.5 w-3.5 shrink-0 text-[#C89B3C]" />
            {dbStats ? (
              <>
                <span className="sm:hidden">
                  {dbStats.earliestDate.slice(0, 4)}–{dbStats.latestDate.slice(0, 4)}
                </span>
                <span className="hidden sm:inline">
                  {dbStats.earliestDate.slice(0, 4)}–{dbStats.latestDate.slice(0, 4)} · {dbStats.drawDays.toLocaleString()}{' '}
                  {t('draw days', '个开彩日')}
                </span>
              </>
            ) : (
              <span>{t('42Y Archive', '42年档案')}</span>
            )}
          </span>
        </div>

        {/* Row 1 (Number + Search) & Row 2 (Only 2 Calendar Date Pickers: Start | End) */}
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

          <div className="grid grid-cols-2 gap-2 lg:col-span-7">
            <HistoryDatePicker
              value={dtFrom}
              onChange={setDtFrom}
              placeholder={t('Select date', '选择日期')}
              labelPrefix={t('From:', '开始：')}
              allowClear
              align="left"
              maxIso={dtTo || getTodayMytIso()}
              isZh={isZh}
              t={t}
            />
            <HistoryDatePicker
              value={dtTo}
              onChange={setDtTo}
              placeholder={getTodayMytIso()}
              labelPrefix={t('To:', '结束：')}
              align="right"
              maxIso={getTodayMytIso()}
              isZh={isZh}
              t={t}
            />
          </div>
        </div>

        {/* Row 3: Operators Dropdown + Box & Dictionary Toggles */}
        <div className="mt-3 border-t border-[#EFECE4] pt-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wider text-[#4B5563] uppercase">
              {t(`Operators (${selectedOps.size}/${OPERATORS.length})`, `万字公司（已选 ${selectedOps.size}/${OPERATORS.length}）`)}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {/* Box (Permutation) Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={permutation}
                aria-label={t('Permutation (Box)', '包字 / 跳字')}
                title={t('Include Permutation / Box combos (iBox, mBox, i-Perm)', '包含包字/跳字全部排列 (iBox / mBox / i-Perm)')}
                onClick={() => setPermutation((v) => !v)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition ${
                  permutation
                    ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                    : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#4B5563]'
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

              {/* 4D Dictionary Section Toggle Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={showDict}
                aria-label={t('Show 4D Dictionary', '显示万字图')}
                title={t('Toggle 4D Dictionary meaning & art cards', '切换显示当前号码万字图解')}
                onClick={() => setShowDict((v) => !v)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition ${
                  showDict
                    ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                    : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#4B5563]'
                }`}
              >
                <span>{t('Dictionary', '万字图')}</span>
                <span
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                    showDict ? 'bg-[#C89B3C]' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                      showDict ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
            </div>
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
        <div key={searchedNum} ref={resultsTopRef as React.RefObject<HTMLDivElement>} className="animate-tab-enter space-y-4 sm:space-y-6">
          {/* Optional 4D Dictionary Card (controlled by 万字图 switch) */}
          {showDict && (
            <section className="rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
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
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold whitespace-nowrap text-[#9A7020] hover:underline sm:text-sm"
                >
                  <span className="sm:hidden">{t('Dictionary', '完整万字图')}</span>
                  <span className="hidden sm:inline">{t('Full Dictionary', '查看完整万字图')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {DICT_SOURCES.map((s) => {
                  const num = s.key === 'tpk' ? searchedNum.slice(1) : searchedNum;
                  const entry = dictShard?.[s.key]?.[num];
                  const label = isZh ? s.nameZh : s.shortEn;
                  return (
                    <div
                      key={s.key}
                      className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/60 p-3.5"
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#374151]">
                          <img src={s.logo} alt={label} className="h-5 w-5 shrink-0 rounded object-contain" />
                          <span className="truncate whitespace-nowrap">{label}</span>
                        </span>
                        <span
                          title={s.key === 'tpk' ? t('Last 3 digits of 4D', '取 4D 后三位') : undefined}
                          className="font-mono-num shrink-0 rounded-md border border-[#E5DFD2] bg-white px-2 py-0.5 text-xs font-extrabold text-[#111827]"
                        >
                          {num}
                          {s.key === 'tpk' && (
                            <span className="ml-1 text-xs font-semibold text-[#9A7020]">3D</span>
                          )}
                        </span>
                      </div>
                      <div className="mx-auto my-3 w-full max-w-[210px] sm:max-w-none">
                        <DreamIllustration en={entry?.[0]} zh={entry?.[1]} num={num} source={s.key} />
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
          )}

          {/* Per-Operator Winning Summary — Editorial SVG Donut + Axis Chart */}
          <section className="rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
            <div className="border-b border-[#EFECE4] px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <BarChart3 className="h-4 w-4 shrink-0 text-[#C89B3C] sm:h-5 sm:w-5" />
                  <h2 className="truncate text-[16px] font-bold text-[#111827] sm:text-lg">
                    <span className="sm:hidden">{t(`Summary · ${searchedNum}`, `${searchedNum} 中奖统计`)}</span>
                    <span className="hidden sm:inline">{t(`Winning Summary · ${searchedNum}`, `${searchedNum} 中奖次数统计`)}</span>
                  </h2>
                </div>
              </div>

              {/* Left: Straight | Box tabs  <--->  Right: Styled Lookback Dropdown (single horizontal row) */}
              <div className="mt-3 flex items-center justify-between gap-2">
                {permutation ? (
                  <div
                    role="tablist"
                    aria-label={t('Summary match type', '统计类型切换')}
                    className="inline-flex items-center rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] p-0.5 text-xs font-bold sm:text-sm"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={summaryMode === 'straight'}
                      onClick={() => setSummaryMode('straight')}
                      className={`rounded-lg px-2 py-1.5 whitespace-nowrap transition sm:px-3 ${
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
                      className={`rounded-lg px-2 py-1.5 whitespace-nowrap transition sm:px-3 ${
                        summaryMode === 'perm'
                          ? 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#C89B3C]/40'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {t(`Box · ${permSummaryCount}`, `跳字 · ${permSummaryCount}`)}
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex h-9 items-center rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 text-xs font-bold text-[#111827] sm:text-sm">
                    {t(`Straight · ${straightSummaryCount}`, `正字 · ${straightSummaryCount}`)}
                  </span>
                )}

                <TimeframeDropdown
                  value={summaryYears}
                  options={lookbackOptions}
                  onChange={setSummaryYears}
                  ariaLabel={t('Summary timeframe', '统计年份范围')}
                />
              </div>
            </div>

            {selectedOps.size === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-[#4B5563]">
                {t('Select at least one operator above to view winning totals.', '请在上方至少选择一家万字公司以查看统计数据。')}
              </div>
            ) : (
              <div className="p-4 sm:p-5">
                {(() => {
                  const totalSum = summaryTotals.total;
                  const r = 64;
                  const circ = 2 * Math.PI * r;
                  const nonZeroOps = summaryRows.filter((row) => row.total > 0);
                  const gap = nonZeroOps.length > 1 ? 3.5 : 0;

                  let accOffset = 0;
                  const opSlices = summaryRows.map((row) => {
                    const color = OP_CHART_PALETTE[row.op] || '#C89B3C';
                    const metaOp = OP_META_MAP[row.op];
                    const pct = totalSum > 0 ? Math.round((row.total / totalSum) * 100) : 0;
                    if (row.total <= 0 || totalSum <= 0) {
                      return { ...row, metaOp, color, pct, dashArray: '', dashOffset: '' };
                    }
                    const rawLen = (row.total / totalSum) * circ;
                    const segLen = Math.max(4, rawLen - gap);
                    const slice = {
                      ...row,
                      metaOp,
                      color,
                      pct,
                      dashArray: `${segLen.toFixed(2)} ${(circ - segLen).toFixed(2)}`,
                      dashOffset: (-accOffset).toFixed(2)
                    };
                    accOffset += rawLen;
                    return slice;
                  });

                  const focusedSlice = activeSummaryOp
                    ? opSlices.find((s) => s.op === activeSummaryOp && selectedOps.has(s.op)) || null
                    : null;

                  const tierKPIs = [
                    {
                      key: 'top3',
                      label: t('Top 3', '头二三奖'),
                      shortLabel: t('Top 3', '头二三'),
                      count: summaryTotals.top3,
                      pct: totalSum > 0 ? Math.round((summaryTotals.top3 / totalSum) * 100) : 0,
                      dotCls: 'bg-[#B91C1C]',
                      textCls: 'text-[#B91C1C]'
                    },
                    {
                      key: 'special',
                      label: t('Special', '特别奖'),
                      shortLabel: t('Special', '特别'),
                      count: summaryTotals.special,
                      pct: totalSum > 0 ? Math.round((summaryTotals.special / totalSum) * 100) : 0,
                      dotCls: 'bg-[#C89B3C]',
                      textCls: 'text-[#9A7020]'
                    },
                    {
                      key: 'consolation',
                      label: t('Consolation', '安慰奖'),
                      shortLabel: t('Cons.', '安慰'),
                      count: summaryTotals.consolation,
                      pct: totalSum > 0 ? Math.round((summaryTotals.consolation / totalSum) * 100) : 0,
                      dotCls: 'bg-[#334155]',
                      textCls: 'text-[#334155]'
                    }
                  ];

                  // Clean round max scale for axis ticks
                  const rawMax = Math.max(...summaryRows.map((row) => row.total), 1);
                  const step = rawMax <= 8 ? 2 : rawMax <= 20 ? 5 : rawMax <= 40 ? 10 : Math.ceil(rawMax / 4 / 5) * 5;
                  const axisMax = Math.max(step * 4, Math.ceil(rawMax / step) * step);
                  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((axisMax / 4) * i));

                  return (
                    <div className="space-y-4">
                      {/* Dual-Panel Bento Analytics Grid */}
                      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
                        {/* Left Panel: Operator Distribution Interactive Donut */}
                        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5DFD2] bg-gradient-to-b from-[#FAF8F4] to-white p-4 lg:col-span-5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold tracking-wider text-[#4A3C22] uppercase">
                              {t('Share by Operator', '各万字机构占比')}
                            </span>
                            {focusedSlice ? (
                              <button
                                type="button"
                                onClick={() => setActiveSummaryOp(null)}
                                className="text-xs font-bold text-[#9A7020] hover:underline"
                              >
                                {t('Reset', '显示全部')}
                              </button>
                            ) : (
                              <span className="hidden text-xs font-medium text-[#6B7280] sm:inline">
                                {t('Tap slice to inspect', '点击查看占比')}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-around lg:flex-col">
                            <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
                              <svg viewBox="0 0 180 180" className="h-full w-full drop-shadow-xs">
                                {/* Soft outer ambient track */}
                                <circle
                                  cx="90"
                                  cy="90"
                                  r={76}
                                  fill="none"
                                  stroke="#EFECE4"
                                  strokeWidth="1.5"
                                />
                                {/* Base ring */}
                                <circle
                                  cx="90"
                                  cy="90"
                                  r={r}
                                  fill="none"
                                  stroke="#EAE3D3"
                                  strokeWidth="20"
                                />
                                {/* Crisp white inner hub */}
                                <circle cx="90" cy="90" r={48} fill="#FFFFFF" />
                                {opSlices
                                  .filter((s) => s.dashArray)
                                  .map((slice) => {
                                    const isActive = activeSummaryOp === slice.op;
                                    const dimmed = activeSummaryOp !== null && !isActive;
                                    return (
                                      <circle
                                        key={slice.op}
                                        cx="90"
                                        cy="90"
                                        r={r}
                                        fill="none"
                                        stroke={slice.color}
                                        strokeWidth={isActive ? 24 : 20}
                                        strokeDasharray={slice.dashArray}
                                        strokeDashoffset={slice.dashOffset}
                                        strokeLinecap="butt"
                                        transform="rotate(-90 90 90)"
                                        className="cursor-pointer transition-all duration-200"
                                        style={{ opacity: dimmed ? 0.35 : 1 }}
                                        onMouseEnter={() => setActiveSummaryOp(slice.op)}
                                        onMouseLeave={() => setActiveSummaryOp(null)}
                                        onClick={() =>
                                          setActiveSummaryOp((prev) => (prev === slice.op ? null : slice.op))
                                        }
                                      >
                                        <title>{`${isZh ? slice.metaOp.labelZh : slice.metaOp.label}: ${slice.total} (${slice.pct}%)`}</title>
                                      </circle>
                                    );
                                  })}
                              </svg>
                              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                                {focusedSlice ? (
                                  <>
                                    <span className="truncate max-w-full text-xs font-extrabold text-[#4A3C22]">
                                      {isZh ? focusedSlice.metaOp.shortZh : focusedSlice.metaOp.shortEn}
                                    </span>
                                    <span className="font-mono-num mt-0.5 text-2xl leading-none font-extrabold text-[#111827]">
                                      {focusedSlice.total}
                                    </span>
                                    <span className="font-mono-num mt-1 text-xs font-bold text-[#9A7020]">
                                      {focusedSlice.pct}%
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="font-mono-num text-3xl leading-none font-extrabold text-[#111827]">
                                      {totalSum}
                                    </span>
                                    <span className="mt-1 text-xs font-bold text-[#6B7280]">
                                      {t('Total Hits', '累计开出')}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Interactive Operator Distribution Legend */}
                            <div className="grid w-full grid-cols-1 gap-1.5 sm:max-w-[235px] lg:max-w-none">
                              {opSlices.map((slice) => {
                                const isActive = activeSummaryOp === slice.op;
                                return (
                                  <button
                                    key={slice.op}
                                    type="button"
                                    onMouseEnter={() => setActiveSummaryOp(slice.op)}
                                    onMouseLeave={() => setActiveSummaryOp(null)}
                                    onClick={() =>
                                      setActiveSummaryOp((prev) => (prev === slice.op ? null : slice.op))
                                    }
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                                      isActive
                                        ? 'border-[#C89B3C] bg-[#FBF5E6] shadow-2xs'
                                        : 'border-[#E5DFD2]/85 bg-white hover:border-[#C89B3C]/60'
                                    } ${slice.total === 0 ? 'opacity-55' : ''}`}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span
                                        className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white shadow-2xs"
                                        style={{ backgroundColor: slice.color }}
                                      />
                                      <img
                                        src={slice.metaOp.logo}
                                        alt={slice.metaOp.shortEn}
                                        className="h-5 w-5 shrink-0 rounded border border-[#EFECE4] bg-white object-contain p-0.5"
                                      />
                                      <span className="truncate font-bold text-[#111827]">
                                        {isZh ? slice.metaOp.shortZh : slice.metaOp.shortEn}
                                      </span>
                                    </span>
                                    <span className="font-mono-num flex shrink-0 items-baseline gap-1 font-extrabold text-[#111827]">
                                      <span>{slice.total}</span>
                                      <span className="text-xs font-semibold text-[#6B7280]">({slice.pct}%)</span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Right Panel: Sleek Operator Prize Tier Telemetry Chart */}
                        <div className="flex flex-col justify-between gap-3.5 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]/60 p-4 lg:col-span-7">
                          {/* Prize Tier KPI Strip */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD2]/80 pb-3">
                            <span className="text-xs font-extrabold tracking-wider text-[#4A3C22] uppercase">
                              {t('Prize Breakdown', '奖项分布明细')}
                            </span>
                            <div className="flex flex-wrap items-center gap-2.5">
                              {tierKPIs.map((kpi) => (
                                <span
                                  key={kpi.key}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DFD2] bg-white px-2.5 py-0.5 text-xs font-bold text-[#374151]"
                                >
                                  <span className={`h-2 w-2 rounded-full ${kpi.dotCls}`} />
                                  <span>{kpi.shortLabel}</span>
                                  <span className={`font-mono-num font-extrabold ${kpi.textCls}`}>{kpi.count}</span>
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Scale Axis Header */}
                          <div className="space-y-3.5">
                            <div className="flex items-center gap-2 sm:gap-3">
                              <div className="w-20 shrink-0 text-xs font-bold text-[#6B7280] sm:w-32">
                                {t('Operator', '万字公司')}
                              </div>
                              <div className="relative flex flex-1 justify-between font-mono-num text-xs font-semibold text-[#6B7280]">
                                {ticks.map((tk, idx) => (
                                  <span key={idx}>{tk}</span>
                                ))}
                              </div>
                              <div className="w-8 shrink-0 text-right text-xs font-bold text-[#6B7280] sm:w-10">
                                {t('Hits', '总计')}
                              </div>
                            </div>

                            {summaryRows.map((row) => {
                              const metaOp = OP_META_MAP[row.op];
                              const barPct = row.total > 0 ? Math.min(100, Math.round((row.total / axisMax) * 100)) : 0;
                              const isHighlighted = activeSummaryOp === row.op;
                              const isDimmed = activeSummaryOp !== null && !isHighlighted;

                              return (
                                <div
                                  key={row.op}
                                  onMouseEnter={() => setActiveSummaryOp(row.op)}
                                  onMouseLeave={() => setActiveSummaryOp(null)}
                                  onClick={() =>
                                    setActiveSummaryOp((prev) => (prev === row.op ? null : row.op))
                                  }
                                  className={`cursor-pointer rounded-xl border px-2.5 py-2 transition ${
                                    isHighlighted
                                      ? 'border-[#C89B3C] bg-white shadow-xs'
                                      : 'border-transparent bg-white/75 hover:border-[#E5DFD2] hover:bg-white'
                                  } ${isDimmed ? 'opacity-50' : ''}`}
                                >
                                  <div className="flex items-center gap-2 sm:gap-3">
                                    <div className="flex w-20 shrink-0 items-center gap-1.5 sm:w-32 sm:gap-2">
                                      <img
                                        src={metaOp.logo}
                                        alt={metaOp.shortEn}
                                        className="h-6 w-6 shrink-0 rounded-md border border-[#E5DFD2] bg-white object-contain p-0.5 sm:h-7 sm:w-7"
                                      />
                                      <span className="truncate text-xs font-bold text-[#111827] sm:text-sm">
                                        {isZh ? metaOp.shortZh : metaOp.shortEn}
                                      </span>
                                    </div>

                                    <div className="relative min-w-0 flex-1">
                                      {/* Subtle dashed vertical reference ticks */}
                                      <div className="pointer-events-none absolute inset-0 flex justify-between px-0.5">
                                        {ticks.map((_, i) => (
                                          <span key={i} className="h-full border-l border-dashed border-[#DFD7C8]/80" />
                                        ))}
                                      </div>

                                      {/* Sleek Pill-Rounded Telemetry Track */}
                                      <div className="relative h-4 w-full overflow-hidden rounded-full bg-[#EFECE4]/85 ring-1 ring-inset ring-black/5">
                                        {row.total > 0 && (
                                          <div
                                            className="flex h-full overflow-hidden rounded-full transition-all duration-300"
                                            style={{ width: `${Math.max(8, barPct)}%` }}
                                          >
                                            {row.top3 > 0 && (
                                              <div
                                                title={`${t('Top 3', '头二三奖')}: ${row.top3}`}
                                                style={{ flexGrow: row.top3 }}
                                                className="h-full border-r border-white/80 bg-[#B91C1C] last:border-r-0"
                                              />
                                            )}
                                            {row.special > 0 && (
                                              <div
                                                title={`${t('Special', '特别奖')}: ${row.special}`}
                                                style={{ flexGrow: row.special }}
                                                className="h-full border-r border-white/80 bg-[#C89B3C] last:border-r-0"
                                              />
                                            )}
                                            {row.consolation > 0 && (
                                              <div
                                                title={`${t('Consolation', '安慰奖')}: ${row.consolation}`}
                                                style={{ flexGrow: row.consolation }}
                                                className="h-full bg-[#334155]"
                                              />
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="font-mono-num w-8 shrink-0 text-right text-sm font-extrabold text-[#111827] sm:w-10 sm:text-base">
                                      {row.total}
                                    </div>
                                  </div>

                                  {/* Crisp Tier Split Sub-Line (Zero Cramped Numbers Inside Bars) */}
                                  <div className="mt-1.5 flex items-center justify-end gap-3 text-xs">
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#6B7280]">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]" />
                                      <span className="font-mono-num font-bold text-[#B91C1C]">{row.top3}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#6B7280]">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#C89B3C]" />
                                      <span className="font-mono-num font-bold text-[#9A7020]">{row.special}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#6B7280]">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#334155]" />
                                      <span className="font-mono-num font-bold text-[#334155]">{row.consolation}</span>
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-between border-t border-[#E5DFD2]/80 pt-2.5 text-xs text-[#6B7280]">
                            <span>
                              {t(
                                `Showing ${summaryRows.length} selected operators`,
                                `统计已选 ${summaryRows.length} 家万字公司`
                              )}
                            </span>
                            <span className="font-mono-num font-bold text-[#111827]">
                              {t('Total', '合计')}: {totalSum}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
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

    </div>
  );
};
