import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { PastDayContent } from '../types/lottery';

function localizePastHtml(html: string, isZh: boolean): string {
  if (!isZh || !html) return html;
  return html
    .replace(/Damacai 1\+3D/g, '大马彩 1+3D')
    .replace(/Damacai 3\+3D/g, '大马彩 3+3D')
    .replace(/Magnum 4D Jackpot Gold/g, '黄金万字积宝')
    .replace(/Magnum 4D/g, '万能万字')
    .replace(/Magnum Life/g, '万能天天彩')
    .replace(/SportsToto 4D/g, '多多博彩万字')
    .replace(/SportsToto 5D/g, '多多 5D')
    .replace(/SportsToto 6D/g, '多多 6D')
    .replace(/SportsToto Lotto/g, '多多乐透')
    .replace(/Star Toto 6\/50/g, '好运多多六合彩 6/50')
    .replace(/Power Toto 6\/55/g, '至尊多多六合彩 6/55')
    .replace(/Supreme Toto 6\/58/g, '鸿运多多六合彩 6/58')
    .replace(/Sandakan 4D/g, '山打根赛马会')
    .replace(/Sabah 3D/g, '沙巴 3D')
    .replace(/Sabah 4D/g, '沙巴 4D')
    .replace(/Sabah Lotto/g, '沙巴乐透')
    .replace(/Sarawak CashSweep/g, '砂劳越大万')
    .replace(/Singapore 4D/g, '新加坡万字')
    .replace(/Singapore Toto/g, '新加坡多多')
    .replace(/1st Prize/g, '首奖')
    .replace(/2nd Prize/g, '二奖')
    .replace(/3rd Prize/g, '三奖')
    .replace(/>Special</g, '>特别奖<')
    .replace(/>Consolation</g, '>安慰奖<')
    .replace(/>Zodiac</g, '>生肖<')
    .replace(/>Bonus</g, '>花红<')
    .replace(/>WINNING NUMBERS</g, '>开彩号码<')
    .replace(/>BONUS NUMBERS</g, '>特别号码<')
    .replace(/Jackpot 1/g, '积宝 1')
    .replace(/Jackpot 2/g, '积宝 2')
    .replace(/>Jackpot</g, '>积宝<')
    .replace(/>or</g, '>或<');
}

export const PastResultsPage: React.FC = () => {
  const { date: paramDate } = useParams<{ date?: string }>();
  const navigate = useNavigate();
  const { isZh, t, toPath } = useLanguage();

  const [allDates, setAllDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(paramDate || '');
  const [activeTab, setActiveTab] = useState<'a' | 'b' | 'c'>('a');
  const [dayContent, setDayContent] = useState<PastDayContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [monthCache, setMonthCache] = useState<Record<string, Record<string, PastDayContent>>>({});
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11); // 0-indexed (11 = Dec)

  const dateSet = useMemo(() => new Set(allDates), [allDates]);
  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    for (const d of allDates) yrs.add(Number(d.slice(0, 4)));
    return [...yrs].sort((a, b) => b - a);
  }, [allDates]);
  const datesInCalYear = useMemo(
    () => allDates.filter((d) => d.startsWith(`${calYear}-`)),
    [allDates, calYear]
  );

  useEffect(() => {
    fetch('/data/past-index.json')
      .then((r) => r.json())
      .then((idx: { dates?: string[] }) => {
        const list = idx?.dates || [];
        setAllDates(list);
        if (paramDate) {
          setSelectedDate(paramDate);
          const [y, m] = paramDate.split('-').map(Number);
          if (y && m) {
            setCalYear(y);
            setCalMonth(m - 1);
          }
        } else if (list.length > 0) {
          setSelectedDate(list[0]);
          const [y, m] = list[0].split('-').map(Number);
          if (y && m) {
            setCalYear(y);
            setCalMonth(m - 1);
          }
        }
      })
      .catch(() => {});
  }, [paramDate]);

  useEffect(() => {
    if (paramDate && paramDate !== selectedDate) {
      setSelectedDate(paramDate);
    }
  }, [paramDate, selectedDate]);

  useEffect(() => {
    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return;
    const ym = selectedDate.slice(0, 7);
    if (monthCache[ym]) {
      setDayContent(monthCache[ym][selectedDate] || null);
      return;
    }
    setLoading(true);
    fetch(`/data/past/${ym}.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((mData: Record<string, PastDayContent>) => {
        setMonthCache((prev) => ({ ...prev, [ym]: mData }));
        setDayContent(mData[selectedDate] || null);
      })
      .catch(() => setDayContent(null))
      .finally(() => setLoading(false));
  }, [selectedDate, monthCache]);

  const chooseDate = (dt: string) => {
    setSelectedDate(dt);
    setCalendarOpen(false);
    navigate(toPath(`/past-results/${dt}`));
  };

  const currentIndex = allDates.indexOf(selectedDate);
  const prevDrawDate = currentIndex >= 0 && currentIndex + 1 < allDates.length ? allDates[currentIndex + 1] : null;
  const nextDrawDate = currentIndex > 0 ? allDates[currentIndex - 1] : null;

  // Build calendar grid for calYear / calMonth
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDow = new Date(calYear, calMonth, 1).getDay();

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6">
      {/* Header Filter Card */}
      <div className="mb-6 rounded-2xl border border-[#E5DFD2] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="text-[11px] font-bold tracking-[0.12em] text-[#9A7020] uppercase">
              {t('DRAW ARCHIVE', '历史开彩档案')}
            </div>
            <h1 className="mt-0.5 text-xl font-extrabold text-[#111827]">
              {t('Past Draw Results', '过往开彩成绩')}
            </h1>
            <p className="mt-1 text-xs text-[#6B7280]">
              {t(
                `${allDates.length} official draw dates archived across West Malaysia, East Malaysia & Singapore.`,
                `已收录 ${allDates.length} 期西马、东马与新加坡官方开彩记录。`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prev Draw */}
            <button
              disabled={!prevDrawDate}
              onClick={() => prevDrawDate && chooseDate(prevDrawDate)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-[#374151] transition hover:border-[#C89B3C] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{t('Older', '上一期')}</span>
            </button>

            {/* Calendar Popover Trigger */}
            <div className="relative">
              <button
                onClick={() => setCalendarOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C] bg-[#FBF5E6] px-4 py-2 font-mono-num text-sm font-bold text-[#4A3C22] shadow-2xs transition hover:bg-[#F5E8C7]"
              >
                <Calendar className="h-4 w-4 text-[#9A7020]" />
                <span>{selectedDate || t('Select Date', '选择日期')}</span>
              </button>

              {calendarOpen && (
                <div className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-2xl">
                  <div className="mb-3 flex items-center justify-between gap-1">
                    <button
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
                      onClick={() => shiftMonth(1)}
                      className="rounded-lg p-1.5 text-gray-600 hover:bg-[#F1EDE4]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-bold text-gray-400">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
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
                      const hasDraw = dateSet.has(key);
                      const isSel = key === selectedDate;
                      return (
                        <button
                          key={key}
                          onClick={() => chooseDate(key)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono-num transition ${
                            isSel
                              ? 'bg-[#0F1218] font-bold text-[#E6B958]'
                              : hasDraw
                                ? 'bg-[#FBF5E6] font-bold text-[#4A3C22] ring-1 ring-[#C89B3C]/50 hover:bg-[#C89B3C] hover:text-white'
                                : 'text-gray-400 hover:bg-gray-100'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex items-center gap-2 border-t border-[#EFECE4] pt-2 text-[11px] text-gray-500">
                    <span className="inline-block h-3 w-3 rounded bg-[#FBF5E6] ring-1 ring-[#C89B3C]/60" />
                    <span>{t('Highlighted dates have draw results', '金色高亮日期为开彩日')}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Next Draw */}
            <button
              disabled={!nextDrawDate}
              onClick={() => nextDrawDate && chooseDate(nextDrawDate)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-[#374151] transition hover:border-[#C89B3C] disabled:opacity-40"
            >
              <span>{t('Newer', '下一期')}</span>
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Quick Year + Draw Date Dropdown */}
            <select
              value={calYear}
              onChange={(e) => {
                const yr = Number(e.target.value);
                setCalYear(yr);
                const firstInYear = allDates.find((d) => d.startsWith(`${yr}-`));
                if (firstInYear) chooseDate(firstInYear);
              }}
              className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-2 font-mono-num text-xs font-bold text-[#4A3C22] focus:border-[#C89B3C] focus:outline-none"
              aria-label="Year"
            >
              {(availableYears.length ? availableYears : [2026]).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={selectedDate}
              onChange={(e) => e.target.value && chooseDate(e.target.value)}
              className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 py-2 font-mono-num text-xs font-semibold text-[#111827] focus:border-[#C89B3C] focus:outline-none"
              aria-label="Draw Date"
            >
              {(datesInCalYear.length ? datesInCalYear : allDates.slice(0, 120)).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Region Tabs */}
      <div className="mb-5 inline-flex rounded-full border border-[#E5DFD2] bg-white p-1 shadow-2xs">
        {[
          { key: 'a' as const, label: t('West Malaysia', '万能 多多 大马彩') },
          { key: 'b' as const, label: t('East Malaysia', '沙巴 砂劳越') },
          { key: 'c' as const, label: t('Singapore', '新加坡') }
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-full px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === tab.key
                ? 'bg-[#0F1218] text-[#E6B958]'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Results Output */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-12 text-center text-sm text-gray-500">
          {t('Loading archived draw results...', '正在加载过往开彩成绩...')}
        </div>
      ) : dayContent && dayContent[activeTab] ? (
        <div
          className="past-card-grid"
          dangerouslySetInnerHTML={{ __html: localizePastHtml(dayContent[activeTab] || '', isZh) }}
        />
      ) : (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-sm text-gray-600">
          {t(
            `No draw results found for ${selectedDate}. 4D draws are typically held on Wed, Sat, Sun & Special Tue.`,
            `日期 ${selectedDate} 没有找到开彩记录。万字通常在星期三、星期六、星期日及特别开彩日开彩。`
          )}
        </div>
      )}
    </div>
  );
};
