import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Volume2, VolumeX, Radio, Calendar, Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { OP_META_MAP } from '../constants/operators';
import { useWakeLock } from '../hooks/useWakeLock';
import { playRevealChime } from '../utils/liveChime';
import { formatDrawDate, parseFeedDateToIso } from '../utils/dateFormat';
import {
  DEFAULT_SPECIAL_DRAWS,
  getMytClock,
  getNextDrawInfo,
  getRegionSpecialOpsOnDate,
  type SpecialDrawEntry
} from '../utils/drawSchedule';
import { loadSpecialDraws } from '../utils/staticData';
import type { LiveRegion, LiveDrawFirestoreDoc } from '../lib/firebase';
import type {
  WestFeedData,
  EastFeedData,
  SgFeedData,
  CambodiaFeedData,
  OperatorCode,
  Standard4DFeed
} from '../types/lottery';
import {
  Standard4DCard,
  SportsTotoFireballCard,
  MagnumJackpotGoldCard,
  MagnumLifeCard,
  SportsToto5D6DCard,
  SportsTotoLottoCard,
  Damacai3Plus3DCard,
  Sabah3DCard,
  SabahLottoCard,
  SingaporeTotoCard
} from '../components/ResultCards';

export type Region = LiveRegion;

interface LiveEvent {
  id: string;
  opName: string;
  opDot: string;
  tierLabel: string;
  num: string;
  isTop: boolean;
  timeStr: string;
}

interface LiveResultsPageProps {
  region: Region;
}

const REGION_OPS: Record<Region, OperatorCode[]> = {
  west: ['M', 'T', 'D'],
  east: ['K', 'B', 'W'],
  sg: ['S'],
  cambodia: ['G', 'N', 'P', 'H']
};

function orderRegionOps<T extends OperatorCode>(
  baseOrder: T[],
  feeds: Partial<Record<T, { DD?: string; LS?: string } | undefined>>,
  specialOpsToday: OperatorCode[] | null,
  todayIso: string
): T[] {
  const maxIso = baseOrder.reduce((best, code) => {
    const iso = parseFeedDateToIso(feeds[code]?.DD);
    return iso && iso > best ? iso : best;
  }, '');
  const specialSet = specialOpsToday ? new Set(specialOpsToday) : null;
  const isPartialSpecial = Boolean(specialSet && specialSet.size > 0 && specialSet.size < baseOrder.length);

  return [...baseOrder].sort((a, b) => {
    if (isPartialSpecial && specialSet) {
      const aSp = specialSet.has(a) ? 1 : 0;
      const bSp = specialSet.has(b) ? 1 : 0;
      if (aSp !== bSp) return bSp - aSp;
    }
    const aIso = parseFeedDateToIso(feeds[a]?.DD);
    const bIso = parseFeedDateToIso(feeds[b]?.DD);
    const aIsToday = aIso === todayIso ? 1 : 0;
    const bIsToday = bIso === todayIso ? 1 : 0;
    if (aIsToday !== bIsToday) return bIsToday - aIsToday;
    const aIsMax = maxIso && aIso === maxIso ? 1 : 0;
    const bIsMax = maxIso && bIso === maxIso ? 1 : 0;
    if (aIsMax !== bIsMax) return bIsMax - aIsMax;
    const aLive = feeds[a]?.LS === '1' ? 1 : 0;
    const bLive = feeds[b]?.LS === '1' ? 1 : 0;
    if (aLive !== bLive) return bLive - aLive;
    return baseOrder.indexOf(a) - baseOrder.indexOf(b);
  });
}

const FEED_FILES: Record<Region, string> = {
  west: 'feedwest.json',
  east: 'feedeast.json',
  sg: 'feedsg.json',
  cambodia: 'feedcambodia.json'
};

export const LiveResultsPage: React.FC<LiveResultsPageProps> = ({ region }) => {
  const { isZh, t, toPath } = useLanguage();
  useWakeLock();

  const [westData, setWestData] = useState<WestFeedData | null>(null);
  const [prevWest, setPrevWest] = useState<WestFeedData | null>(null);
  const [eastData, setEastData] = useState<EastFeedData | null>(null);
  const [prevEast, setPrevEast] = useState<EastFeedData | null>(null);
  const [sgData, setSgData] = useState<SgFeedData | null>(null);
  const [prevSg, setPrevSg] = useState<SgFeedData | null>(null);
  const [cambodiaData, setCambodiaData] = useState<CambodiaFeedData | null>(null);
  const [prevCambodia, setPrevCambodia] = useState<CambodiaFeedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [specialDraws, setSpecialDraws] = useState<SpecialDrawEntry[]>(DEFAULT_SPECIAL_DRAWS);

  useEffect(() => {
    loadSpecialDraws().then(setSpecialDraws).catch(() => {});
  }, []);

  // Track which regions currently have active live draws (for eye-catching LIVE badge on Cambodia/other tabs!)
  const [liveRegions, setLiveRegions] = useState<Record<Region, boolean>>({
    west: false,
    east: false,
    sg: false,
    cambodia: false
  });

  // Live Draw Scoreboard states (shown only during active live draws)
  const [soundOn, setSoundOn] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [flashMap, setFlashMap] = useState<Record<string, Set<string>>>({});
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [region]);

  const firestoreActiveRef = useRef(false);
  const firestoreDocsRef = useRef<Partial<Record<Region, LiveDrawFirestoreDoc | null>>>({});
  const regionRef = useRef<Region>(region);
  const isZhRef = useRef(isZh);
  regionRef.current = region;
  isZhRef.current = isZh;

  const westRef = useRef<WestFeedData | null>(null);
  const eastRef = useRef<EastFeedData | null>(null);
  const sgRef = useRef<SgFeedData | null>(null);
  const cambodiaRef = useRef<CambodiaFeedData | null>(null);
  const soundRef = useRef(soundOn);
  const flashTimerRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const formatTier = useCallback(
    (field: string) => {
      if (field === 'P1') return t('1st Prize', '首奖');
      if (field === 'P2') return t('2nd Prize', '二奖');
      if (field === 'P3') return t('3rd Prize', '三奖');
      if (field.startsWith('S')) return t('Special', '特别奖');
      return t('Consolation', '安慰奖');
    },
    [t]
  );

  const pushLiveEvents = useCallback(
    (reveals: { op: string; field: string; val: string }[]) => {
      if (reveals.length === 0) return;
      const nowStr = new Date().toLocaleTimeString(isZh ? 'zh-CN' : 'en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });

      const nextFlash: Record<string, Set<string>> = {};
      const newItems: LiveEvent[] = [];
      let hasTop = false;

      for (const r of reveals) {
        if (!nextFlash[r.op]) nextFlash[r.op] = new Set();
        nextFlash[r.op].add(r.field);
        const isTop = r.field === 'P1' || r.field === 'P2' || r.field === 'P3';
        if (isTop) hasTop = true;
        const meta = OP_META_MAP[r.op as keyof typeof OP_META_MAP];
        newItems.push({
          id: `${r.op}-${r.field}-${r.val}-${Date.now()}-${Math.random()}`,
          opName: meta ? (isZh ? meta.shortZh : meta.shortEn) : r.op,
          opDot: meta?.dotColor || 'bg-[#C89B3C]',
          tierLabel: formatTier(r.field),
          num: r.val,
          isTop,
          timeStr: nowStr
        });
      }

      setFlashMap(nextFlash);
      setLiveEvents((prev) => [...newItems, ...prev].slice(0, 14));
      if (soundRef.current) {
        playRevealChime(hasTop);
      }
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => {
        setFlashMap({});
        setPrevWest(null);
        setPrevEast(null);
        setPrevSg(null);
        setPrevCambodia(null);
      }, 2600);
    },
    [isZh, formatTier]
  );

  const diffFeeds = useCallback(
    (
      prevObj: Record<string, Standard4DFeed | undefined> | null,
      nextObj: Record<string, Standard4DFeed | undefined>,
      opKeys: string[]
    ) => {
      if (!prevObj) return;
      const reveals: { op: string; field: string; val: string }[] = [];
      const fields = [
        'P1',
        'P2',
        'P3',
        ...Array.from({ length: 13 }, (_, i) => `S${i + 1}`),
        ...Array.from({ length: 10 }, (_, i) => `C${i + 1}`)
      ];
      for (const op of opKeys) {
        for (const f of fields) {
          const oldV = prevObj[op]?.[f];
          const newV = nextObj[op]?.[f];
          if (oldV === '----' && newV && /^\d{4}$/.test(newV)) {
            reveals.push({ op, field: f, val: newV });
          }
        }
      }
      if (reveals.length > 0) pushLiveEvents(reveals);
    },
    [pushLiveEvents]
  );

  const applyIncomingFeed = useCallback(
    (json: unknown, targetRegion: Region = regionRef.current) => {
      if (targetRegion === 'west') {
        const next = json as WestFeedData;
        diffFeeds(
          westRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['D', 'M', 'T']
        );
        if (westRef.current) setPrevWest(westRef.current);
        westRef.current = next;
        setWestData(next);
      } else if (targetRegion === 'east') {
        const next = json as EastFeedData;
        diffFeeds(
          eastRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['K', 'B', 'W']
        );
        if (eastRef.current) setPrevEast(eastRef.current);
        eastRef.current = next;
        setEastData(next);
      } else if (targetRegion === 'sg') {
        const next = json as SgFeedData;
        diffFeeds(
          sgRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['S']
        );
        if (sgRef.current) setPrevSg(sgRef.current);
        sgRef.current = next;
        setSgData(next);
      } else {
        const next = json as CambodiaFeedData;
        diffFeeds(
          cambodiaRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['G', 'N', 'P', 'H']
        );
        if (cambodiaRef.current) setPrevCambodia(cambodiaRef.current);
        cambodiaRef.current = next;
        setCambodiaData(next);
      }
      if (targetRegion === regionRef.current) {
        setLoading(false);
      }
    },
    [diffFeeds]
  );

  const applyDocForRegion = useCallback(
    (targetRegion: Region, docData: LiveDrawFirestoreDoc | null | undefined): boolean => {
      const zh = isZhRef.current;
      const rawStr = zh ? docData?.payloadZh || docData?.payloadEn : docData?.payloadEn || docData?.payloadZh;
      if (!rawStr) return false;
      try {
        const parsed = JSON.parse(rawStr);
        firestoreActiveRef.current = true;
        applyIncomingFeed(parsed, targetRegion);
        return true;
      } catch {
        return false;
      }
    },
    [applyIncomingFeed]
  );

  const fetchFeed = useCallback(
    async (manual = false, targetRegion: Region = regionRef.current) => {
      if (!manual && firestoreActiveRef.current) return;
      if (manual) setRefreshing(true);
      const prefix = isZhRef.current ? '/zh-cn' : '';
      const feedFile = FEED_FILES[targetRegion];
      const url = manual ? `${prefix}/${feedFile}?_=${Date.now()}` : `${prefix}/${feedFile}`;

      try {
        const res = await fetch(url, manual ? { cache: 'no-store' } : undefined);
        if (res.ok) {
          const data = await res.json();
          if (targetRegion === regionRef.current && (!firestoreActiveRef.current || manual)) {
            applyIncomingFeed(data, targetRegion);
          }
        }
      } catch {
        // Keep last loaded snapshot
      } finally {
        if (targetRegion === regionRef.current) setLoading(false);
        if (manual) {
          if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
          refreshTimerRef.current = window.setTimeout(() => setRefreshing(false), 400);
        }
      }
    },
    [applyIncomingFeed]
  );

  // Single shared set of 4 Firestore listeners (loaded lazily so static feed paints first without waiting for Firebase SDK)
  useEffect(() => {
    let cancelled = false;
    let unsubs: (() => void)[] = [];
    const regions: Region[] = ['west', 'east', 'sg', 'cambodia'];
    void import('../lib/firebase').then(({ subscribeLiveDraw }) => {
      if (cancelled) return;
      unsubs = regions.map((r) =>
        subscribeLiveDraw(
          r,
          (docData) => {
            firestoreDocsRef.current[r] = docData;
            let active = false;
            if (docData?.payloadEn) {
              try {
                const parsed = JSON.parse(docData.payloadEn) as Record<string, { LS?: string }>;
                active = REGION_OPS[r].some((code) => parsed?.[code]?.LS === '1');
              } catch {
                active = Boolean(docData?.isLive);
              }
            } else {
              active = Boolean(docData?.isLive);
            }
            setLiveRegions((prev) => (prev[r] === active ? prev : { ...prev, [r]: active }));

            if (r === regionRef.current) {
              const ok = applyDocForRegion(r, docData);
              if (!ok) {
                firestoreActiveRef.current = false;
                void fetchFeed(false, r);
              }
            }
          },
          () => {
            if (r === regionRef.current) {
              firestoreActiveRef.current = false;
              void fetchFeed(false, r);
            }
          }
        )
      );
    });
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [applyDocForRegion, fetchFeed]);

  useEffect(() => {
    setLiveEvents([]);
    setFlashMap({});
    const cachedDoc = firestoreDocsRef.current[region];
    if (cachedDoc && applyDocForRegion(region, cachedDoc)) {
      setLoading(false);
    } else {
      firestoreActiveRef.current = false;
      setLoading(true);
      let cancelled = false;
      const prefix = isZh ? '/zh-cn' : '';
      fetch(`${prefix}/${FEED_FILES[region]}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((staticData) => {
          if (!cancelled && staticData && !firestoreActiveRef.current) {
            applyIncomingFeed(staticData, region);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      const id = window.setInterval(() => {
        if (!firestoreActiveRef.current) void fetchFeed(false, region);
      }, 15000);
      return () => {
        cancelled = true;
        window.clearInterval(id);
      };
    }

    const id = window.setInterval(() => {
      if (!firestoreActiveRef.current) void fetchFeed(false, region);
    }, 15000);
    return () => {
      window.clearInterval(id);
    };
  }, [region, isZh, applyDocForRegion, applyIncomingFeed, fetchFeed]);

  const anyLiveActive =
    (region === 'west' &&
      (westData?.D?.LS === '1' || westData?.M?.LS === '1' || westData?.T?.LS === '1')) ||
    (region === 'east' &&
      (eastData?.K?.LS === '1' || eastData?.B?.LS === '1' || eastData?.W?.LS === '1')) ||
    (region === 'sg' && sgData?.S?.LS === '1') ||
    (region === 'cambodia' &&
      (cambodiaData?.G?.LS === '1' ||
        cambodiaData?.N?.LS === '1' ||
        cambodiaData?.P?.LS === '1' ||
        cambodiaData?.H?.LS === '1'));

  const regionFeedDates = useMemo(() => {
    const rawList =
      region === 'west'
        ? [westData?.M?.DD, westData?.T?.DD, westData?.D?.DD]
        : region === 'east'
          ? [eastData?.K?.DD, eastData?.B?.DD, eastData?.W?.DD]
          : region === 'sg'
            ? [sgData?.S?.DD]
            : [cambodiaData?.G?.DD, cambodiaData?.N?.DD, cambodiaData?.P?.DD, cambodiaData?.H?.DD];
    return rawList.map((d) => parseFeedDateToIso(d)).filter(Boolean);
  }, [region, westData, eastData, sgData, cambodiaData]);

  const rawDateBanner = useMemo(() => {
    const candidates =
      region === 'west'
        ? [westData?.M?.DD, westData?.T?.DD, westData?.D?.DD]
        : region === 'east'
          ? [eastData?.K?.DD, eastData?.B?.DD, eastData?.W?.DD]
          : region === 'sg'
            ? [sgData?.S?.DD]
            : [cambodiaData?.G?.DD, cambodiaData?.N?.DD, cambodiaData?.P?.DD, cambodiaData?.H?.DD];
    let bestRaw = '';
    let bestIso = '';
    for (const raw of candidates) {
      if (!raw) continue;
      const iso = parseFeedDateToIso(raw);
      if (iso > bestIso) {
        bestIso = iso;
        bestRaw = raw;
      }
    }
    return bestRaw || candidates.find(Boolean) || '';
  }, [region, westData, eastData, sgData, cambodiaData]);
  const drawDateBanner = rawDateBanner ? formatDrawDate(rawDateBanner, isZh) : '';

  const mytTodayIso = getMytClock().isoDate;
  const todaySpecialOps = useMemo(
    () => getRegionSpecialOpsOnDate(region, mytTodayIso, specialDraws),
    [region, mytTodayIso, specialDraws]
  );

  const nextDrawInfo = useMemo(
    () => getNextDrawInfo(region, regionFeedDates, anyLiveActive, isZh, specialDraws),
    [region, regionFeedDates, anyLiveActive, isZh, specialDraws]
  );

  // Real-time 1-second HH:MM:SS countdown to 7:00 PM MYT (19:00:00 +08:00) on the next official draw date
  const [countdownStr, setCountdownStr] = useState('00:00:00');
  useEffect(() => {
    const compute = () => {
      const targetMs = Date.parse(`${nextDrawInfo.isoDate}T19:00:00+08:00`);
      if (Number.isNaN(targetMs)) {
        setCountdownStr('00:00:00');
        return;
      }
      const diffSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      const hh = String(Math.floor(diffSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
      const ss = String(diffSec % 60).padStart(2, '0');
      setCountdownStr(`${hh}:${mm}:${ss}`);
    };
    compute();
    const id = window.setInterval(compute, 1000);
    return () => window.clearInterval(id);
  }, [nextDrawInfo.isoDate]);

  // West MY defaults to Magnum (earliest) -> SportsToto -> Damacai (latest),
  // and automatically promotes any operator drawing alone on a Special Draw / newer date to #1.
  const orderedWestOps = useMemo(
    () =>
      orderRegionOps<'M' | 'T' | 'D'>(
        ['M', 'T', 'D'],
        { M: westData?.M, T: westData?.T, D: westData?.D },
        region === 'west' ? todaySpecialOps : null,
        mytTodayIso
      ),
    [westData, region, todaySpecialOps, mytTodayIso]
  );

  const orderedEastOps = useMemo(
    () =>
      orderRegionOps<'K' | 'B' | 'W'>(
        ['K', 'B', 'W'],
        { K: eastData?.K, B: eastData?.B, W: eastData?.W },
        region === 'east' ? todaySpecialOps : null,
        mytTodayIso
      ),
    [eastData, region, todaySpecialOps, mytTodayIso]
  );

  const orderedCambodiaOps = useMemo(
    () =>
      orderRegionOps<'G' | 'N' | 'P' | 'H'>(
        ['G', 'N', 'P', 'H'],
        { G: cambodiaData?.G, N: cambodiaData?.N, P: cambodiaData?.P, H: cambodiaData?.H },
        null,
        mytTodayIso
      ),
    [cambodiaData, mytTodayIso]
  );

  const tabs: { key: Region; label: string; shortLabel: string; path: string }[] = [
    { key: 'west', label: t('West Malaysia', '西马'), shortLabel: t('West MY', '西马'), path: '/' },
    { key: 'east', label: t('East Malaysia', '东马'), shortLabel: t('East MY', '东马'), path: '/sabah-sarawak-4d-results' },
    { key: 'sg', label: t('Singapore', '新加坡'), shortLabel: t('Singapore', '新加坡'), path: '/singapore-4d-results' },
    { key: 'cambodia', label: t('Cambodia', '柬埔寨'), shortLabel: t('Cambodia', '柬埔寨'), path: '/cambodia-4d-results' }
  ];

  const otherLiveTabs = tabs.filter((tb) => tb.key !== region && liveRegions[tb.key]);

  return (
    <div>
      {/* Pro App-Grade Flush Sticky Region Sub-Navbar (attached seamlessly below top header, single row, 100% visible) */}
      <div className="sticky top-16 z-30 border-b border-[#E5DFD2] bg-white/95 shadow-[0_2px_10px_-3px_rgba(15,18,24,0.06)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 sm:px-6">
          <nav
            aria-label={t('4D Regions', '开彩地区切换')}
            className="no-scrollbar flex w-full flex-nowrap items-stretch overflow-x-auto lg:w-auto"
          >
            {tabs.map((tab) => {
              const active = region === tab.key;
              const isTabLive = liveRegions[tab.key];
              return (
                <Link
                  key={tab.key}
                  ref={active ? activeTabRef : undefined}
                  to={toPath(tab.path)}
                  className={`relative flex h-12 flex-1 shrink-0 items-center justify-center gap-1 px-2 text-[14px] whitespace-nowrap transition-colors duration-200 sm:h-[52px] sm:flex-none sm:gap-1.5 sm:px-5 sm:text-base ${
                    active
                      ? 'font-extrabold text-[#0F1218]'
                      : isTabLive
                        ? 'font-bold text-[#065F46] hover:bg-[#ECFDF5]/60'
                        : 'font-semibold text-[#4B5563] hover:bg-[#FAF8F4] hover:text-[#111827]'
                  }`}
                >
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  {isTabLive && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs leading-none font-extrabold tracking-wider uppercase ${
                        active ? 'bg-[#10B981] text-white' : 'bg-[#DC2626] text-white shadow-2xs'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 animate-ping rounded-full bg-white" />
                      <span>{t('LIVE', '直播')}</span>
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t-full bg-[#C89B3C]" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Results Container */}
      <div className="mx-auto max-w-7xl px-3 pt-4 pb-8 sm:px-6 sm:pt-6">

      {/* Eye-Catching Cross-Tab LIVE Banner (ONLY shown when another region — e.g. Cambodia tonight — is actively drawing LIVE!) */}
      {otherLiveTabs.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10B981]/50 bg-gradient-to-r from-[#0F1218] via-[#13221D] to-[#0F1218] px-4 py-2.5 text-white shadow-md">
          <div className="flex items-center gap-2.5 text-xs font-semibold sm:text-sm">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#DC2626] px-2.5 py-0.5 text-xs font-extrabold tracking-wider text-white uppercase">
              <span className="h-1.5 w-1.5 animate-ping rounded-full bg-white" />
              {t('LIVE NOW', '正在直播')}
            </span>
            <span className="text-gray-100">
              {otherLiveTabs.some((tb) => tb.key === 'cambodia')
                ? t(
                    'Cambodia 4D (Grand Dragon · Nine Lotto · Perdana · Lucky Hari Hari) is drawing LIVE now!',
                    '柬埔寨 4D（豪龙 · Nine Lotto · Perdana · 天天好运）正在实时直播开彩！'
                  )
                : t(
                    `${otherLiveTabs.map((tb) => tb.label).join(' · ')} is drawing LIVE now!`,
                    `${otherLiveTabs.map((tb) => tb.label).join(' · ')} 正在实时直播开彩！`
                  )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {otherLiveTabs.map((tb) => (
              <Link
                key={tb.key}
                to={toPath(tb.path)}
                className="inline-flex items-center gap-1 rounded-full bg-[#E6B958] px-3.5 py-1 text-xs font-extrabold text-[#0F1218] shadow-xs transition hover:bg-[#F0CB75]"
              >
                <span>{t(`View ${tb.shortLabel}`, `查看${tb.shortLabel}`)}</span>
                <span>→</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Football-Scoreboard Style Live Reveal Ticker Strip (ONLY visible during real live draws!) */}
      {anyLiveActive && (
        <div className="mb-4 overflow-hidden rounded-2xl border border-[#C89B3C]/35 bg-[#0F1218] px-4 py-3 text-white shadow-lg">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#10B981]/20 px-2.5 py-1 text-xs font-extrabold tracking-wider text-[#34D399] uppercase ring-1 ring-[#10B981]/40">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              {t('LIVE FEED', '最新揭晓')}
            </span>

            {liveEvents.length === 0 ? (
              <span className="text-xs text-gray-300">
                {t(
                  'Live draw active — waiting for the next winning number...',
                  '已连线实时开彩，等待下一个号码开出...'
                )}
              </span>
            ) : (
              <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-0.5">
                {liveEvents.slice(0, 6).map((ev, idx) => (
                  <div
                    key={ev.id}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
                      idx === 0
                        ? ev.isTop
                          ? 'border-[#FACC15]/70 bg-[#FACC15]/15 text-white'
                          : 'border-[#34D399]/60 bg-[#10B981]/15 text-white'
                        : 'border-white/10 bg-white/5 text-gray-300'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${ev.opDot}`} />
                    <span className="font-semibold">{ev.opName}</span>
                    <span className="text-xs text-gray-300">{ev.tierLabel}</span>
                    <span
                      className={`font-mono-num text-sm font-extrabold ${
                        ev.isTop ? 'text-[#FACC15]' : 'text-[#34D399]'
                      }`}
                    >
                      {ev.num}
                    </span>
                    <span className="font-mono-num text-xs text-gray-400">{ev.timeStr}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top Widget: Sleek Single-Row Next Official Draw & Countdown Strip */}
      <div className="mb-4 flex items-center justify-between gap-2.5 rounded-2xl border border-[#E5DFD2] bg-white px-3.5 py-2.5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:px-5 sm:py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-[0.08em] uppercase">
            <span className={nextDrawInfo.isSpecial ? 'text-[#C81E1E]' : nextDrawInfo.isTonight && anyLiveActive ? 'text-[#065F46]' : 'text-[#9A7020]'}>
              {nextDrawInfo.isSpecial
                ? nextDrawInfo.partialOps.length > 0
                  ? t(
                      `SPECIAL DRAW · ${nextDrawInfo.partialOps.map((c) => OP_META_MAP[c]?.shortEn || c).join(' · ')}`,
                      `特别开彩 · 仅${nextDrawInfo.partialOps.map((c) => OP_META_MAP[c]?.shortZh || c).join(' · ')}`
                    )
                  : t('SPECIAL DRAW', '特别开彩')
                : nextDrawInfo.isTonight && anyLiveActive
                  ? t('DRAWING TONIGHT · LIVE', '今晚开彩 · 正在直播')
                  : t('NEXT DRAW', '下期开彩')}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono-num text-[15px] leading-tight font-extrabold text-[#111827] sm:text-lg">
            <Calendar className="h-4 w-4 shrink-0 text-[#9A7020]" />
            <span className="truncate">{nextDrawInfo.formattedDate}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 rounded-xl bg-[#0F1218] px-3 py-1.5 sm:px-3.5 sm:py-2">
          <Clock className="hidden h-3.5 w-3.5 text-[#C89B3C] sm:block" />
          <span className="hidden text-xs font-semibold text-gray-300 sm:inline">
            {t('7:00 PM MYT', '晚 7:00')}
          </span>
          <span className="font-mono-num text-sm font-extrabold tracking-wider text-[#F0CB75] sm:text-base">
            {countdownStr}
          </span>
        </div>
      </div>

      {/* Results Board Section Header (Anchored directly to the 4D grid below) */}
      <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-[#E5DFD2] pb-2.5 sm:mb-4 sm:pb-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
            {region === 'west'
              ? t('West Malaysia 4D', '西马万字成绩')
              : region === 'east'
                ? t('East Malaysia 4D', '东马万字成绩')
                : region === 'sg'
                  ? t('Singapore 4D', '新加坡万字')
                  : t('Cambodia 4D', '柬埔寨万字')}
          </h1>
          {anyLiveActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#ECFDF5] px-2 py-0.5 font-mono-num text-xs font-bold text-[#065F46]">
              <span className="h-1.5 w-1.5 shrink-0 animate-ping rounded-full bg-[#10B981]" />
              <span>
                {t('LIVE', '直播')}
                {drawDateBanner ? ` · ${drawDateBanner}` : ''}
              </span>
            </span>
          ) : drawDateBanner ? (
            <span className="font-mono-num text-xs font-semibold text-[#4B5563] sm:text-sm">
              {t('Latest: ', '最新开彩：')}
              {drawDateBanner}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {anyLiveActive && (
            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                if (next) playRevealChime(false);
              }}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition sm:px-3 ${
                soundOn
                  ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                  : 'border-[#E5DFD2] bg-white text-[#4B5563] hover:border-[#C89B3C]'
              }`}
              title={t('Toggle sound chime on new number reveal', '开启/关闭新号码揭晓提示音')}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5 text-[#9A7020]" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{soundOn ? t('On', '开') : t('Sound', '音效')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchFeed(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs font-bold whitespace-nowrap text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6] sm:px-3.5 sm:text-sm"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#9A7020] sm:h-4 sm:w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', '刷新')}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white p-5" />
          ))}
        </div>
      ) : (
        <div key={region} className="animate-tab-enter">
          {region === 'west' ? (
            <div className="space-y-6">
          {/* Row 1: Big 3 West MY Operators (Magnum first -> SportsToto -> Damacai last, with auto Special Draw promotion) */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {orderedWestOps.map((code) => {
              if (code === 'M') {
                return (
                  <Standard4DCard
                    key="M"
                    title={t('Magnum 4D', '万能万字')}
                    logo="/images/logo_magnum.gif"
                    headerBg="bg-[#FACC15]"
                    headerText="text-[#111827]"
                    data={westData?.M}
                    prevData={prevWest?.M}
                    flashKeys={flashMap.M}
                    specialCount={13}
                    showJackpot
                    jackpotTitle={t('4D Jackpot Estimated Amount', '预计下期万字积宝奖金')}
                    jp1Label={t('4D Jackpot 1', '4D 积宝 1')}
                    jp2Label={t('4D Jackpot 2', '4D 积宝 2')}
                  />
                );
              }
              if (code === 'T') {
                return (
                  <Standard4DCard
                    key="T"
                    title={t('SportsToto 4D', '多多博彩 4D')}
                    logo={OP_META_MAP.T.logo}
                    headerBg={OP_META_MAP.T.headerBg}
                    data={westData?.T}
                    prevData={prevWest?.T}
                    flashKeys={flashMap.T}
                    specialCount={OP_META_MAP.T.specialCount}
                    showZodiac
                    showJackpot
                    jackpotTitle={t('4D Jackpot Estimated Amount', '预计下期万字积宝奖金')}
                    jp1Label={t('4D Jackpot 1', '4D 积宝 1')}
                    jp2Label={t('4D Jackpot 2', '4D 积宝 2')}
                  />
                );
              }
              return (
                <Standard4DCard
                  key="D"
                  title={t('Damacai 1+3D', '大马彩 1+3D')}
                  logo="/images/logo_damacai.gif"
                  headerBg="bg-[#14247B]"
                  data={westData?.D}
                  prevData={prevWest?.D}
                  flashKeys={flashMap.D}
                  specialCount={10}
                  showJackpot
                  jackpotTitle={t('1+3D Jackpot Estimated Amount', '预计下期 1+3D 积宝奖金')}
                  jp1Label={t('1+3D Jackpot 1', '1+3D 积宝 1')}
                  jp2Label={t('1+3D Jackpot 2', '1+3D 积宝 2')}
                />
              );
            })}
          </div>

          {/* Row 2: Side-games ordered identically to Row 1 (Magnum Gold & Life -> SportsToto 5D/6D -> Damacai 3+3D) */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {orderedWestOps.map((code) => {
              if (code === 'M') {
                return (
                  <div key="M-sub" className="space-y-5">
                    <MagnumJackpotGoldCard data={westData?.MJG} />
                    <MagnumLifeCard data={westData?.M} />
                  </div>
                );
              }
              if (code === 'T') {
                return <SportsToto5D6DCard key="T-sub" data={westData?.T} />;
              }
              return <Damacai3Plus3DCard key="D-sub" data={westData?.D6} />;
            })}
          </div>

          {/* Row 3: SportsToto Lotto + Fireball */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <SportsTotoLottoCard data={westData?.T} />
            <SportsTotoFireballCard data={westData?.T} />
          </div>
        </div>
      ) : region === 'east' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {orderedEastOps.map((code) => {
            if (code === 'K') {
              return (
                <Standard4DCard
                  key="K"
                  title={t('Sandakan STC 4D', '山打根 STC 4D')}
                  logo={OP_META_MAP.K.logo}
                  headerBg={OP_META_MAP.K.headerBg}
                  headerText={OP_META_MAP.K.headerText}
                  data={eastData?.K}
                  prevData={prevEast?.K}
                  flashKeys={flashMap.K}
                  specialCount={OP_META_MAP.K.specialCount}
                />
              );
            }
            if (code === 'B') {
              return (
                <div key="B" className="space-y-5">
                  <Sabah3DCard data={eastData?.B} />
                  <Standard4DCard
                    title={t('Sabah 88 4D', '沙巴 88 4D')}
                    logo={OP_META_MAP.B.logo}
                    headerBg={OP_META_MAP.B.headerBg}
                    data={eastData?.B}
                    prevData={prevEast?.B}
                    flashKeys={flashMap.B}
                    specialCount={OP_META_MAP.B.specialCount}
                  />
                  <SabahLottoCard data={eastData?.B} />
                </div>
              );
            }
            return (
              <Standard4DCard
                key="W"
                title={t('Sarawak CashSweep', '砂劳越大万')}
                logo="/images/logo_cashsweep.gif"
                headerBg="bg-[#15803D]"
                data={eastData?.W}
                prevData={prevEast?.W}
                flashKeys={flashMap.W}
                specialCount={10}
              />
            );
          })}
        </div>
      ) : region === 'sg' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <Standard4DCard
            title={t('Singapore 4D', '新加坡万字')}
            logo="/images/logo_sg4d.gif"
            headerBg="bg-[#0284C7]"
            data={sgData?.S}
            prevData={prevSg?.S}
            flashKeys={flashMap.S}
            specialCount={10}
          />
          <SingaporeTotoCard data={sgData?.G} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {orderedCambodiaOps.map((code) => {
            if (code === 'G') {
              return (
                <Standard4DCard
                  key="G"
                  title={t('Grand Dragon 4D', '豪龙 4D')}
                  logo="/images/logo_gdlotto.jpg"
                  headerBg="bg-[#DC2626]"
                  data={cambodiaData?.G}
                  prevData={prevCambodia?.G}
                  flashKeys={flashMap.G}
                  specialCount={13}
                />
              );
            }
            if (code === 'N') {
              return (
                <Standard4DCard
                  key="N"
                  title="Nine Lotto"
                  logo="/images/logo_9lotto.jpg"
                  headerBg="bg-[#B43B0F]"
                  data={cambodiaData?.N}
                  prevData={prevCambodia?.N}
                  flashKeys={flashMap.N}
                  specialCount={13}
                />
              );
            }
            if (code === 'P') {
              return (
                <Standard4DCard
                  key="P"
                  title="Perdana 4D"
                  logo="/images/logo_perdana.jpg"
                  headerBg="bg-[#1D4ED8]"
                  data={cambodiaData?.P}
                  prevData={prevCambodia?.P}
                  flashKeys={flashMap.P}
                  specialCount={13}
                />
              );
            }
            return (
              <Standard4DCard
                key="H"
                title={t('Lucky Hari Hari 4D', '天天好运 4D')}
                logo="/images/logo_harihari.jpg"
                headerBg="bg-[#0F766E]"
                data={cambodiaData?.H}
                prevData={prevCambodia?.H}
                flashKeys={flashMap.H}
                specialCount={13}
              />
            );
          })}
        </div>
          )}
        </div>
      )}

      <p className="mt-5 text-center text-xs font-medium text-[#6B7280]">
        {t(
          'Tip: Tap any 4D number above to view its 42-year winning history & dream dictionary.',
          '提示：点击任意万字号码，即可查看历年开彩记录与万字图解。'
        )}
      </p>

      </div>
    </div>
  );
};
