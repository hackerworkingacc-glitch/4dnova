import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Standard4DCard } from '../components/ResultCards';
import type { PastDayContent, CompactDrawData, Standard4DFeed } from '../types/lottery';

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

function formatDrawDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `(${days[dt.getUTCDay()]}) ${String(d).padStart(2, '0')}-${months[m - 1]}-${y}`;
}

function compactToFeed(isoDate: string, item?: CompactDrawData): Standard4DFeed | undefined {
  if (!item) return undefined;
  const feed: Standard4DFeed = {
    DD: formatDrawDateLabel(isoDate),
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

export const PastResultsPage: React.FC = () => {
  const { date: paramDate } = useParams<{ date?: string }>();
  const navigate = useNavigate();
  const { isZh, t, toPath } = useLanguage();

  const [allDates, setAllDates] = useState<string[]>([]);
  const [myDates, setMyDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(paramDate || '');
  const [activeTab, setActiveTab] = useState<'a' | 'b' | 'c' | 'kh'>('a');
  const preferredTabRef = useRef<'a' | 'b' | 'c' | 'kh'>('a');
  const [dayContent, setDayContent] = useState<PastDayContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [monthCache, setMonthCache] = useState<Record<string, Record<string, PastDayContent>>>({});
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11); // 0-indexed (11 = Dec)

  const dateSet = useMemo(() => new Set(allDates), [allDates]);
  const myDateSet = useMemo(() => new Set(myDates), [myDates]);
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
    fetch('/data/past-index.json?v=2', { cache: 'no-cache' })
      .then((r) => r.json())
      .then((idx: { dates?: string[]; myDates?: string[] }) => {
        const list = idx?.dates || [];
        setAllDates(list);
        setMyDates(idx?.myDates || list);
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
    const applyContent = (content: PastDayContent | null) => {
      setDayContent(content);
      if (!content) return;
      const avail: Record<'a' | 'b' | 'c' | 'kh', boolean> = {
        a: Boolean(content.a || content.ops?.D || content.ops?.M || content.ops?.T),
        b: Boolean(content.b || content.ops?.K || content.ops?.B || content.ops?.W),
        c: Boolean(content.c || content.ops?.S),
        kh: Boolean(content.g || content.n || content.p || content.h)
      };
      // Always prefer user's chosen tab (default: West Malaysia 'a') whenever it has results on this date!
      // Only fall back temporarily to Cambodia ('kh') on Mon/Tue/Thu/Fri when MY/SG didn't draw.
      const pref = preferredTabRef.current;
      if (avail[pref]) {
        setActiveTab(pref);
      } else if (avail.a) {
        setActiveTab('a');
      } else if (avail.kh) {
        setActiveTab('kh');
      } else if (avail.b) {
        setActiveTab('b');
      } else if (avail.c) {
        setActiveTab('c');
      }
    };

    if (monthCache[ym]) {
      applyContent(monthCache[ym][selectedDate] || null);
      return;
    }
    setLoading(true);
    fetch(`/data/past/${ym}.json?v=2`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((mData: Record<string, PastDayContent>) => {
        setMonthCache((prev) => ({ ...prev, [ym]: mData }));
        applyContent(mData[selectedDate] || null);
      })
      .catch(() => setDayContent(null))
      .finally(() => setLoading(false));
  }, [selectedDate, monthCache]);

  const chooseDate = (dt: string) => {
    setSelectedDate(dt);
    setCalendarOpen(false);
    navigate(toPath(`/past-results/${dt}`));
  };

  const { prevDrawDate, nextDrawDate } = useMemo(() => {
    if (!selectedDate || allDates.length === 0) {
      return { prevDrawDate: null as string | null, nextDrawDate: null as string | null };
    }
    // allDates is sorted descending (newest -> oldest): always find nearest older/newer draw even if selectedDate isn't listed!
    const prev = allDates.find((d) => d < selectedDate) || null;
    let next: string | null = null;
    for (let i = allDates.length - 1; i >= 0; i--) {
      if (allDates[i] > selectedDate) {
        next = allDates[i];
        break;
      }
    }
    return { prevDrawDate: prev, nextDrawDate: next };
  }, [allDates, selectedDate]);

  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDow = new Date(calYear, calMonth, 1).getDay();

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const hasCambodia = Boolean(dayContent?.g || dayContent?.n || dayContent?.p || dayContent?.h);
  const gdFeed = useMemo(() => compactToFeed(selectedDate, dayContent?.g), [selectedDate, dayContent?.g]);
  const nineFeed = useMemo(() => compactToFeed(selectedDate, dayContent?.n), [selectedDate, dayContent?.n]);
  const perdanaFeed = useMemo(() => compactToFeed(selectedDate, dayContent?.p), [selectedDate, dayContent?.p]);
  const hariFeed = useMemo(() => compactToFeed(selectedDate, dayContent?.h), [selectedDate, dayContent?.h]);

  const hasWest = Boolean(dayContent?.a || dayContent?.ops?.D || dayContent?.ops?.M || dayContent?.ops?.T);
  const hasEast = Boolean(dayContent?.b || dayContent?.ops?.K || dayContent?.ops?.B || dayContent?.ops?.W);
  const hasSg = Boolean(dayContent?.c || dayContent?.ops?.S);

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
                `${allDates.length.toLocaleString()} official draw dates archived across Malaysia (incl. Special Tue), Singapore & Cambodia daily draws.`,
                `已收录 ${allDates.length.toLocaleString()} 期马来西亚（含特别开彩日）、新加坡及柬埔寨每日开彩记录。`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prev Draw */}
            <button
              disabled={!prevDrawDate}
              onClick={() => prevDrawDate && chooseDate(prevDrawDate)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-bold text-[#374151] transition hover:border-[#C89B3C] disabled:opacity-40"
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
                <div className="absolute right-0 z-30 mt-2 w-76 rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-2xl">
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
                      const hasMySg = myDateSet.has(key);
                      const hasAny = dateSet.has(key);
                      const isSel = key === selectedDate;
                      return (
                        <button
                          key={key}
                          onClick={() => chooseDate(key)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono-num transition ${
                            isSel
                              ? 'bg-[#0F1218] font-bold text-[#E6B958]'
                              : hasMySg
                                ? 'bg-[#FBF5E6] font-bold text-[#4A3C22] ring-1 ring-[#C89B3C]/60 hover:bg-[#C89B3C] hover:text-white'
                                : hasAny
                                  ? 'bg-[#FEF2F2] font-semibold text-[#991B1B] ring-1 ring-[#FCA5A5]/70 hover:bg-[#DC2626] hover:text-white'
                                  : 'text-gray-400 hover:bg-gray-100'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 space-y-1.5 border-t border-[#EFECE4] pt-2.5 text-[11px] text-gray-600">
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-3 w-3 shrink-0 rounded bg-[#FBF5E6] ring-1 ring-[#C89B3C]/60" />
                      <span>{t('MY / SG + Cambodia (incl. Special Tue)', '马新 + 柬埔寨开彩日（含特别开彩）')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-3 w-3 shrink-0 rounded bg-[#FEF2F2] ring-1 ring-[#FCA5A5]/70" />
                      <span>{t('Cambodia Daily (GD · Nine · Perdana · Hari Hari)', '柬埔寨每日开彩（豪龙 · 9Lotto · Perdana · 天天好运）')}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Next Draw */}
            <button
              disabled={!nextDrawDate}
              onClick={() => nextDrawDate && chooseDate(nextDrawDate)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-bold text-[#374151] transition hover:border-[#C89B3C] disabled:opacity-40"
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
              className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-2.5 font-mono-num text-sm font-bold text-[#4A3C22] focus:border-[#C89B3C] focus:outline-none"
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
              className="rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-2.5 font-mono-num text-sm font-bold text-[#111827] focus:border-[#C89B3C] focus:outline-none"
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

      {/* Region Tabs: Sleek Single-Row App-Style Underline Bar (100% visible, never 2x2) */}
      <div className="mb-5 border-b border-[#E5DFD2]">
        <div className="no-scrollbar -mb-px flex flex-nowrap items-stretch overflow-x-auto">
          {[
            { key: 'a' as const, label: t('West Malaysia', '西马'), shortLabel: t('West MY', '西马'), hasData: hasWest },
            { key: 'b' as const, label: t('East Malaysia', '东马'), shortLabel: t('East MY', '东马'), hasData: hasEast },
            { key: 'c' as const, label: t('Singapore', '新加坡'), shortLabel: t('Singapore', '新加坡'), hasData: hasSg },
            {
              key: 'kh' as const,
              label: t('Cambodia', '柬埔寨'),
              shortLabel: t('Cambodia', '柬埔寨'),
              hasData: hasCambodia
            }
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  preferredTabRef.current = tab.key;
                  setActiveTab(tab.key);
                }}
                className={`btn-tactile relative inline-flex h-12 flex-1 shrink-0 items-center justify-center gap-1.5 px-2.5 text-[15px] whitespace-nowrap transition-colors duration-200 sm:flex-none sm:px-5 sm:text-[16px] ${
                  active
                    ? 'font-extrabold text-[#0F1218]'
                    : 'font-semibold text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                {tab.hasData && !active && <span className="h-1.5 w-1.5 rounded-full bg-[#C89B3C]" />}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[#C89B3C]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Output */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-12 text-center text-sm text-gray-500">
          {t('Loading archived draw results...', '正在加载过往开彩成绩...')}
        </div>
      ) : (
        <div key={`${activeTab}-${selectedDate}`} className="animate-tab-enter">
          {activeTab === 'kh' ? (
        hasCambodia ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {gdFeed && (
              <Standard4DCard
                title={t('Grand Dragon 4D', '豪龙 4D')}
                logo="/images/logo_gdlotto.jpg"
                headerBg="bg-[#DC2626]"
                headerText="text-white"
                data={gdFeed}
                specialCount={13}
              />
            )}
            {nineFeed && (
              <Standard4DCard
                title="Nine Lotto"
                logo="/images/logo_9lotto.jpg"
                headerBg="bg-[#B43B0F]"
                headerText="text-white"
                data={nineFeed}
                specialCount={13}
              />
            )}
            {perdanaFeed && (
              <Standard4DCard
                title="Perdana 4D"
                logo="/images/logo_perdana.jpg"
                headerBg="bg-[#1D4ED8]"
                headerText="text-white"
                data={perdanaFeed}
                specialCount={13}
              />
            )}
            {hariFeed && (
              <Standard4DCard
                title={t('Lucky Hari Hari 4D', '天天好运 4D')}
                logo="/images/logo_harihari.jpg"
                headerBg="bg-[#0F766E]"
                headerText="text-white"
                data={hariFeed}
                specialCount={13}
              />
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-sm text-gray-600">
            {t(
              `No Cambodia 4D (Grand Dragon / Nine Lotto / Perdana / Lucky Hari Hari) draw archived for ${selectedDate}. Cambodia daily archives start from 2018-12-16.`,
              `日期 ${selectedDate} 暂无柬埔寨万字（豪龙 / Nine Lotto / Perdana / 天天好运）记录。柬埔寨每日开彩档案自 2018-12-16 起收录。`
            )}
          </div>
        )
      ) : dayContent &&
        (dayContent[activeTab] ||
          (activeTab === 'a' && hasWest) ||
          (activeTab === 'b' && hasEast) ||
          (activeTab === 'c' && hasSg)) ? (
        <div className="space-y-6">
          {dayContent[activeTab] ? (
            <div
              className="past-card-grid"
              dangerouslySetInnerHTML={{ __html: localizePastHtml(dayContent[activeTab] || '', isZh) }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {activeTab === 'a' && dayContent.ops?.D && (
                <Standard4DCard
                  title={t('Damacai 1+3D', '大马彩 1+3D')}
                  logo="/images/logo_damacai.gif"
                  headerBg="bg-[#14247B]"
                  headerText="text-white"
                  data={compactToFeed(selectedDate, dayContent.ops.D)}
                />
              )}
              {activeTab === 'a' && dayContent.ops?.M && (
                <Standard4DCard
                  title={t('Magnum 4D', '万能万字')}
                  logo="/images/logo_magnum.gif"
                  headerBg="bg-[#FACC15]"
                  headerText="text-[#0F1218]"
                  data={compactToFeed(selectedDate, dayContent.ops.M)}
                />
              )}
              {activeTab === 'a' && dayContent.ops?.T && (
                <Standard4DCard
                  title={t('SportsToto 4D', '多多博彩')}
                  logo="/images/logo_toto.gif"
                  headerBg="bg-[#B91C1C]"
                  headerText="text-white"
                  data={compactToFeed(selectedDate, dayContent.ops.T)}
                />
              )}
              {activeTab === 'b' && dayContent.ops?.K && (
                <Standard4DCard
                  title={t('Sandakan 4D', '山打根赛马会')}
                  logo="/images/logo_stc4d.gif"
                  headerBg="bg-[#F59E0B]"
                  headerText="text-[#0F1218]"
                  data={compactToFeed(selectedDate, dayContent.ops.K)}
                />
              )}
              {activeTab === 'b' && dayContent.ops?.B && (
                <Standard4DCard
                  title={t('Sabah 4D', '沙巴 4D')}
                  logo="/images/logo_sabah88.gif"
                  headerBg="bg-[#2563EB]"
                  headerText="text-white"
                  data={compactToFeed(selectedDate, dayContent.ops.B)}
                />
              )}
              {activeTab === 'b' && dayContent.ops?.W && (
                <Standard4DCard
                  title={t('Sarawak CashSweep', '砂劳越大万')}
                  logo="/images/logo_cashsweep.gif"
                  headerBg="bg-[#15803D]"
                  headerText="text-white"
                  data={compactToFeed(selectedDate, dayContent.ops.W)}
                />
              )}
              {activeTab === 'c' && dayContent.ops?.S && (
                <Standard4DCard
                  title={t('Singapore 4D', '新加坡万字')}
                  logo="/images/logo_sg4d.gif"
                  headerBg="bg-[#0284C7]"
                  headerText="text-white"
                  data={compactToFeed(selectedDate, dayContent.ops.S)}
                />
              )}
            </div>
          )}
          {/* On West Malaysia tab, also surface Cambodia cards if available on this draw date */}
          {activeTab === 'a' && hasCambodia && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#9A7020] uppercase">
                <span>{t('Cambodia Daily 4D (Same Date)', '同日柬埔寨开彩（豪龙 · Nine Lotto · Perdana · 天天好运）')}</span>
                <span className="h-px flex-1 bg-[#E5DFD2]" />
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {gdFeed && (
                  <Standard4DCard
                    title={t('Grand Dragon 4D', '豪龙 4D')}
                    logo="/images/logo_gdlotto.jpg"
                    headerBg="bg-[#DC2626]"
                    headerText="text-white"
                    data={gdFeed}
                    specialCount={13}
                  />
                )}
                {nineFeed && (
                  <Standard4DCard
                    title="Nine Lotto"
                    logo="/images/logo_9lotto.jpg"
                    headerBg="bg-[#B43B0F]"
                    headerText="text-white"
                    data={nineFeed}
                    specialCount={13}
                  />
                )}
                {perdanaFeed && (
                  <Standard4DCard
                    title="Perdana 4D"
                    logo="/images/logo_perdana.jpg"
                    headerBg="bg-[#1D4ED8]"
                    headerText="text-white"
                    data={perdanaFeed}
                    specialCount={13}
                  />
                )}
                {hariFeed && (
                  <Standard4DCard
                    title={t('Lucky Hari Hari 4D', '天天好运 4D')}
                    logo="/images/logo_harihari.jpg"
                    headerBg="bg-[#0F766E]"
                    headerText="text-white"
                    data={hariFeed}
                    specialCount={13}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5DFD2] bg-white p-10 text-center text-sm text-gray-600">
          {t(
            `No Malaysia/Singapore draw results found for ${selectedDate}. Regular draws are held on Wed, Sat, Sun & Special Tuesdays.`,
            `日期 ${selectedDate} 没有马新万字开彩记录（马新常规开彩日为周三、周六、周日及特别开彩周二）。`
          )}
          {hasCambodia && (
            <div className="mt-4">
              <button
                onClick={() => setActiveTab('kh')}
                className="rounded-full bg-[#0F1218] px-4 py-2 text-xs font-bold text-[#E6B958] hover:bg-[#1D2330]"
              >
                {t('View Cambodia 4D Results for this date', '查看本日柬埔寨（豪龙 · 9Lotto · Perdana · 天天好运）成绩')}
              </button>
            </div>
          )}
        </div>
      )}
        </div>
      )}
    </div>
  );
};
