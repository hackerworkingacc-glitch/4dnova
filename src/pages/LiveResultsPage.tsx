import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Volume2, VolumeX, Radio, Calendar, Tv, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWakeLock } from '../hooks/useWakeLock';
import { playRevealChime } from '../utils/liveChime';
import { subscribeLiveDraw, type LiveRegion } from '../lib/firebase';
import type {
  WestFeedData,
  EastFeedData,
  SgFeedData,
  CambodiaFeedData,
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

const OP_LABELS: Record<string, { en: string; zh: string; dot: string }> = {
  D: { en: 'Damacai 1+3D', zh: '大马彩 1+3D', dot: 'bg-[#14247B]' },
  M: { en: 'Magnum 4D', zh: '万能万字', dot: 'bg-[#FACC15]' },
  T: { en: 'SportsToto 4D', zh: '多多博彩', dot: 'bg-[#B91C1C]' },
  G: { en: 'Grand Dragon 4D', zh: '豪龙 4D', dot: 'bg-[#DC2626]' },
  N: { en: 'Nine Lotto', zh: 'Nine Lotto', dot: 'bg-[#B43B0F]' },
  P: { en: 'Perdana 4D', zh: 'Perdana 4D', dot: 'bg-[#1D4ED8]' },
  H: { en: 'Lucky Hari Hari 4D', zh: '天天好运 4D', dot: 'bg-[#0F766E]' },
  K: { en: 'Sandakan 4D', zh: '山打根', dot: 'bg-[#F59E0B]' },
  B: { en: 'Sabah 4D', zh: '沙巴 4D', dot: 'bg-[#2563EB]' },
  W: { en: 'CashSweep', zh: '砂劳越大万', dot: 'bg-[#15803D]' },
  S: { en: 'Singapore 4D', zh: '新加坡万字', dot: 'bg-[#0284C7]' }
};

const DEFAULT_APPS_SCRIPT_LIVE_URL =
  'https://script.google.com/macros/s/AKfycbzNkYiJizDHRA-J0r0MzTa_NQjBk4bw7WabxxGE0aR1VG3FAHVM-nfPIwKBz2530i-E/exec';

function getAppsScriptLiveUrl(): string {
  if (typeof window !== 'undefined') {
    const sp = new URLSearchParams(window.location.search);
    const paramUrl = sp.get('liveUrl');
    if (paramUrl && paramUrl.startsWith('https://script.google.com/')) {
      try {
        localStorage.setItem('4dnova_gas_url', paramUrl);
      } catch {}
      return paramUrl;
    }
    try {
      const saved = localStorage.getItem('4dnova_gas_url');
      if (saved && saved.startsWith('https://script.google.com/')) return saved;
    } catch {}
  }
  return (import.meta.env.VITE_APPS_SCRIPT_LIVE_URL || DEFAULT_APPS_SCRIPT_LIVE_URL).trim();
}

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
  // null = auto-expand when Grand Dragon 4D is actively live; boolean = manual user toggle
  const [gdVideoOverride, setGdVideoOverride] = useState<boolean | null>(null);

  const firestoreActiveRef = useRef(false);

  const westRef = useRef<WestFeedData | null>(null);
  const eastRef = useRef<EastFeedData | null>(null);
  const sgRef = useRef<SgFeedData | null>(null);
  const cambodiaRef = useRef<CambodiaFeedData | null>(null);
  const soundRef = useRef(soundOn);

  // Subscribe to `isLive` status of all 4 regions so if Cambodia (or any tab) is drawing live tonight,
  // users on West Malaysia immediately see an eye-catching pulsing LIVE badge & banner on the Cambodia tab!
  useEffect(() => {
    const regionOps: Record<Region, string[]> = {
      west: ['M', 'D', 'T'],
      east: ['K', 'B', 'W'],
      sg: ['S'],
      cambodia: ['G', 'N', 'P', 'H']
    };
    const regions: Region[] = ['west', 'east', 'sg', 'cambodia'];
    const unsubs = regions.map((r) =>
      subscribeLiveDraw(
        r,
        (docData) => {
          let active = false;
          if (docData?.payloadEn) {
            try {
              const parsed = JSON.parse(docData.payloadEn) as Record<string, { LS?: string }>;
              active = regionOps[r].some((code) => parsed?.[code]?.LS === '1');
            } catch {
              active = Boolean(docData?.isLive);
            }
          } else {
            active = Boolean(docData?.isLive);
          }
          setLiveRegions((prev) => (prev[r] === active ? prev : { ...prev, [r]: active }));
        },
        () => {}
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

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
        const meta = OP_LABELS[r.op] || { en: r.op, zh: r.op, dot: 'bg-[#C89B3C]' };
        newItems.push({
          id: `${r.op}-${r.field}-${r.val}-${Date.now()}-${Math.random()}`,
          opName: isZh ? meta.zh : meta.en,
          opDot: meta.dot,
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
      window.setTimeout(() => setFlashMap({}), 2600);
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
    (json: unknown) => {
      if (region === 'west') {
        const next = json as WestFeedData;
        diffFeeds(
          westRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['D', 'M', 'T']
        );
        if (westRef.current) setPrevWest(westRef.current);
        westRef.current = next;
        setWestData(next);
      } else if (region === 'east') {
        const next = json as EastFeedData;
        diffFeeds(
          eastRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['K', 'B', 'W']
        );
        if (eastRef.current) setPrevEast(eastRef.current);
        eastRef.current = next;
        setEastData(next);
      } else if (region === 'sg') {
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
      setLoading(false);
    },
    [region, diffFeeds]
  );

  const fetchFeed = useCallback(
    async (manual = false) => {
      if (!manual && firestoreActiveRef.current) return; // Zero Apps Script polling while Firestore push is connected
      if (manual) setRefreshing(true);
      const prefix = isZh ? '/zh-cn' : '';
      const ts = Date.now();
      const gasUrl = getAppsScriptLiveUrl();
      const feedFile =
        region === 'west'
          ? 'feedwest.json'
          : region === 'east'
            ? 'feedeast.json'
            : region === 'sg'
              ? 'feedsg.json'
              : 'feedcambodia.json';

      const loadJson = async (): Promise<unknown> => {
        if (gasUrl) {
          try {
            const sep = gasUrl.includes('?') ? '&' : '?';
            const liveRes = await fetch(
              `${gasUrl}${sep}region=${region}&lang=${isZh ? 'zh' : 'en'}&_=${ts}`,
              { signal: AbortSignal.timeout(8000) }
            );
            if (liveRes.ok) {
              const parsed = await liveRes.json();
              if (!parsed.error) {
                return parsed;
              }
            }
          } catch {
            // Fall back cleanly to static CDN snapshot
          }
        }
        const res = await fetch(`${prefix}/${feedFile}?_=${ts}`, { cache: 'no-store' });
        return await res.json();
      };

      try {
        const data = await loadJson();
        if (!firestoreActiveRef.current || manual) {
          applyIncomingFeed(data);
        }
      } catch {
        // Keep last loaded snapshot
      } finally {
        setLoading(false);
        if (manual) setTimeout(() => setRefreshing(false), 400);
      }
    },
    [region, isZh, applyIncomingFeed]
  );

  useEffect(() => {
    setLiveEvents([]);
    setFlashMap({});
  }, [region]);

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

  useEffect(() => {
    setLoading(true);
    setLiveEvents([]);
    firestoreActiveRef.current = false;

    // Instant static-CDN warm paint (<80ms) so cards render immediately even before Firestore/GAS responds
    const prefix = isZh ? '/zh-cn' : '';
    const feedFile =
      region === 'west'
        ? 'feedwest.json'
        : region === 'east'
          ? 'feedeast.json'
          : region === 'sg'
            ? 'feedsg.json'
            : 'feedcambodia.json';
    fetch(`${prefix}/${feedFile}?_=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((staticData) => {
        if (staticData && !firestoreActiveRef.current) {
          applyIncomingFeed(staticData);
        }
      })
      .catch(() => {});

    // Real-time Firestore WebSocket push channel (silent under the hood)
    const unsubscribe = subscribeLiveDraw(
      region,
      (docData) => {
        const rawStr = isZh ? docData?.payloadZh || docData?.payloadEn : docData?.payloadEn || docData?.payloadZh;
        if (!rawStr) {
          if (!firestoreActiveRef.current) void fetchFeed(false);
          return;
        }
        try {
          const parsed = JSON.parse(rawStr);
          firestoreActiveRef.current = true;
          applyIncomingFeed(parsed);
        } catch {
          if (!firestoreActiveRef.current) void fetchFeed(false);
        }
      },
      () => {
        firestoreActiveRef.current = false;
        void fetchFeed(false);
      }
    );

    // Fallback polling timer ONLY runs when Firestore push is not active
    const pollMs = getAppsScriptLiveUrl() ? 4500 : 15000;
    const id = window.setInterval(() => {
      if (!firestoreActiveRef.current) void fetchFeed(false);
    }, pollMs);

    return () => {
      unsubscribe();
      window.clearInterval(id);
    };
  }, [region, isZh, applyIncomingFeed, fetchFeed]);

  const drawDateBanner =
    region === 'west'
      ? westData?.M?.DD || westData?.D?.DD
      : region === 'east'
        ? eastData?.K?.DD || eastData?.B?.DD
        : region === 'sg'
          ? sgData?.S?.DD
          : cambodiaData?.G?.DD || cambodiaData?.P?.DD || cambodiaData?.H?.DD || cambodiaData?.N?.DD;

  const tabs: { key: Region; label: string; shortLabel: string; path: string }[] = [
    { key: 'west', label: t('West Malaysia', '西马'), shortLabel: t('West MY', '西马'), path: '/' },
    { key: 'east', label: t('East Malaysia', '东马'), shortLabel: t('East MY', '东马'), path: '/sabah-sarawak-4d-results' },
    { key: 'sg', label: t('Singapore', '新加坡'), shortLabel: t('Singapore', '新加坡'), path: '/singapore-4d-results' },
    { key: 'cambodia', label: t('Cambodia', '柬埔寨'), shortLabel: t('Cambodia', '柬埔寨'), path: '/cambodia-4d-results' }
  ];

  const otherLiveTabs = tabs.filter((tb) => tb.key !== region && liveRegions[tb.key]);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6">
      {/* Sub-header Bar: Senior-Friendly Large Region Tabs (2x2 Grid on Mobile, Single Row on Desktop) */}
      <div className="mb-4 flex flex-col items-stretch justify-between gap-3 lg:flex-row lg:items-center">
        <div className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-[#E5DFD2] bg-white p-1.5 shadow-2xs sm:inline-flex sm:w-auto sm:gap-1 sm:rounded-full sm:p-1.5">
          {tabs.map((tab) => {
            const active = region === tab.key;
            const isTabLive = liveRegions[tab.key];
            return (
              <Link
                key={tab.key}
                to={toPath(tab.path)}
                className={`btn-tactile relative flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-center text-[15px] font-extrabold whitespace-nowrap transition-all duration-200 sm:rounded-full sm:px-5 sm:py-2 sm:text-[15px] ${
                  active
                    ? 'bg-[#0F1218] text-[#E6B958] shadow-sm'
                    : isTabLive
                      ? 'bg-[#ECFDF5] text-[#065F46] ring-1 ring-[#10B981]/60 hover:bg-[#D1FAE5]'
                      : 'text-[#374151] hover:bg-[#F7F5F0] hover:text-[#111827]'
                }`}
              >
                <span>{tab.label}</span>
                {isTabLive && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] leading-none font-extrabold tracking-wider uppercase ${
                      active
                        ? 'bg-[#10B981] text-white'
                        : 'bg-[#DC2626] text-white shadow-xs'
                    }`}
                  >
                    <span className="h-1.5 w-1.5 animate-ping rounded-full bg-white" />
                    <span>{t('LIVE', '直播')}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
          {/* Show LIVE badge + Sound toggle ONLY when an actual draw is live! */}
          {anyLiveActive ? (
            <>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/50 bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-bold text-[#065F46] shadow-2xs">
                <span className="h-2 w-2 animate-ping rounded-full bg-[#10B981]" />
                <span>
                  {t('LIVE DRAW', '正在直播开彩')}
                  {drawDateBanner ? ` · ${drawDateBanner}` : ''}
                </span>
              </div>

              <button
                onClick={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  if (next) playRevealChime(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-2xs transition ${
                  soundOn
                    ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                    : 'border-[#E5DFD2] bg-white text-[#4B5563] hover:border-[#C89B3C]'
                }`}
                title={t('Toggle sound chime on new number reveal', '开启/关闭新号码揭晓提示音')}
              >
                {soundOn ? <Volume2 className="h-3.5 w-3.5 text-[#9A7020]" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{soundOn ? t('Sound On', '音效开') : t('Sound', '音效')}</span>
              </button>
            </>
          ) : (
            drawDateBanner && (
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5DFD2] bg-white px-4 py-2 text-sm font-bold text-[#1F2937] shadow-2xs">
                <Calendar className="h-4 w-4 text-[#9A7020]" />
                <span>{drawDateBanner}</span>
              </div>
            )
          )}

          {/* Manual Refresh */}
          <button
            onClick={() => void fetchFeed(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DFD2] bg-white px-4 py-2 text-sm font-bold text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
          >
            <RefreshCw className={`h-4 w-4 text-[#9A7020] ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', '刷新')}</span>
          </button>
        </div>
      </div>

      {/* Eye-Catching Cross-Tab LIVE Banner (ONLY shown when another region — e.g. Cambodia tonight — is actively drawing LIVE!) */}
      {otherLiveTabs.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10B981]/50 bg-gradient-to-r from-[#0F1218] via-[#13221D] to-[#0F1218] px-4 py-2.5 text-white shadow-md">
          <div className="flex items-center gap-2.5 text-xs font-semibold sm:text-sm">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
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
                <span>{t(`Watch ${tb.label}`, `点击查看${tb.label}`)}</span>
                <span>→</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Football-Scoreboard Style Live Reveal Ticker Strip (ONLY visible during real live draws!) */}
      {anyLiveActive && (
        <div className="mb-5 overflow-hidden rounded-2xl border border-[#C89B3C]/35 bg-[#0F1218] px-4 py-3 text-white shadow-lg">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#10B981]/20 px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-[#34D399] uppercase ring-1 ring-[#10B981]/40">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              {t('LIVE FEED', '最新揭晓')}
            </span>

            {liveEvents.length === 0 ? (
              <span className="text-xs text-gray-300">
                {t(
                  'Connected to live draw board — waiting for next number reveal...',
                  '已连接实时开彩看板，等待下一个号码揭晓...'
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
                    <span className="text-[11px] text-gray-400">{ev.tierLabel}</span>
                    <span
                      className={`font-mono-num text-sm font-extrabold ${
                        ev.isTop ? 'text-[#FACC15]' : 'text-[#34D399]'
                      }`}
                    >
                      {ev.num}
                    </span>
                    <span className="font-mono-num text-[10px] text-gray-500">{ev.timeStr}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hint bar */}
      <p className="mb-4 text-sm font-medium text-[#4B5563]">
        {t(
          'Tip: Click any 4D winning number to inspect its 1985–2026 winning history & dream dictionary.',
          '提示：点击任意 4 位中奖号码可直达 1985–2026 历年中奖记录与万字图解。'
        )}
      </p>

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
          {/* Row 1: Big 3 West MY Operators */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Standard4DCard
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
            <Standard4DCard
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
            <Standard4DCard
              title={t('SportsToto 4D', '多多博彩万字')}
              logo="/images/logo_toto4d.gif"
              headerBg="bg-[#B91C1C]"
              data={westData?.T}
              prevData={prevWest?.T}
              flashKeys={flashMap.T}
              specialCount={13}
              showZodiac
              showJackpot
              jackpotTitle={t('4D Jackpot Estimated Amount', '预计下期万字积宝奖金')}
              jp1Label={t('4D Jackpot 1', '4D 积宝 1')}
              jp2Label={t('4D Jackpot 2', '4D 积宝 2')}
            />
          </div>

          {/* Row 2: Magnum Jackpot Gold & Life, SportsToto 5D/6D, Damacai 3+3D */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-5">
              <MagnumJackpotGoldCard data={westData?.MJG} />
              <MagnumLifeCard data={westData?.M} />
            </div>
            <SportsToto5D6DCard data={westData?.T} />
            <Damacai3Plus3DCard data={westData?.D6} />
          </div>

          {/* Row 3: SportsToto Lotto + Fireball */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <SportsTotoLottoCard data={westData?.T} />
            <SportsTotoFireballCard data={westData?.T} />
          </div>
        </div>
      ) : region === 'east' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <Standard4DCard
            title={t('Sandakan 4D', '山打根赛马会')}
            logo="/images/logo_stc4d.gif"
            headerBg="bg-[#F59E0B]"
            headerText="text-[#064E3B]"
            data={eastData?.K}
            prevData={prevEast?.K}
            flashKeys={flashMap.K}
            specialCount={13}
          />
          <div className="space-y-5">
            <Sabah3DCard data={eastData?.B} />
            <Standard4DCard
              title={t('Sabah 4D', '沙巴 4D')}
              logo="/images/logo_sabah88.gif"
              headerBg="bg-[#2563EB]"
              data={eastData?.B}
              prevData={prevEast?.B}
              flashKeys={flashMap.B}
              specialCount={13}
            />
            <SabahLottoCard data={eastData?.B} />
          </div>
          <Standard4DCard
            title={t('Sarawak CashSweep', '砂劳越大万')}
            logo="/images/logo_cashsweep.gif"
            headerBg="bg-[#15803D]"
            data={eastData?.W}
            prevData={prevEast?.W}
            flashKeys={flashMap.W}
            specialCount={10}
          />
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
        <div className="space-y-5">
          {/* Official Grand Dragon 4D YouTube Live Broadcast (auto-resolves active live stream via permanent channel ID!) */}
          {(() => {
            const gdIsLive = cambodiaData?.G?.LS === '1';
            const showVideo = gdVideoOverride !== null ? gdVideoOverride : gdIsLive;
            return (
              <section className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-[#0F1218] text-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.18)]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    onClick={() => setGdVideoOverride(!showVideo)}
                    className="btn-tactile flex flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white p-0.5">
                      <img
                        src="/images/logo_gdlotto.jpg"
                        alt="Grand Dragon 4D"
                        className="h-full w-full rounded object-contain"
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-extrabold text-white sm:text-base">
                          {t('Grand Dragon 4D Official Live Draw Video', '豪龙 4D 官方现场摇奖直播')}
                        </span>
                        {gdIsLive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2 py-0.5 text-[11px] font-extrabold text-white">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                            {t('LIVE NOW', '正在直播')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-gray-300">
                            <Tv className="h-3 w-3 text-[#E6B958]" />
                            {t('Daily 7:10 PM', '每日 19:10 开播')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400">
                        {t(
                          'Official @GDLotto YouTube stream — tap to show or hide video',
                          '官方 @GDLotto YouTube 实时信号 · 点击可随时展开或收起画面'
                        )}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <a
                      href="https://www.youtube.com/@GDLotto/live"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-tactile inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-[#E6B958] transition hover:bg-white/20"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setGdVideoOverride(!showVideo)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[#E6B958] px-3 py-1.5 text-xs font-extrabold text-[#0F1218] transition hover:bg-[#F2CA74]"
                    >
                      <span>{showVideo ? t('Hide', '收起') : t('Watch Live', '观看直播')}</span>
                      {showVideo ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {showVideo && (
                  <div className="border-t border-white/10 bg-black">
                    <div className="aspect-video w-full">
                      <iframe
                        className="h-full w-full"
                        src="https://www.youtube.com/embed/live_stream?channel=UCmeKvlzTpH3Pt7QkXX1_bMA&rel=0&modestbranding=1"
                        title="Grand Dragon 4D Official Live Draw"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                      />
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Standard4DCard
              title={t('Grand Dragon 4D', '豪龙 4D')}
              logo="/images/logo_gdlotto.jpg"
              headerBg="bg-[#DC2626]"
              data={cambodiaData?.G}
              prevData={prevCambodia?.G}
              flashKeys={flashMap.G}
              specialCount={13}
            />
            <Standard4DCard
              title="Nine Lotto"
              logo="/images/logo_9lotto.jpg"
              headerBg="bg-[#B43B0F]"
              data={cambodiaData?.N}
              prevData={prevCambodia?.N}
              flashKeys={flashMap.N}
              specialCount={13}
            />
            <Standard4DCard
              title="Perdana 4D"
              logo="/images/logo_perdana.jpg"
              headerBg="bg-[#1D4ED8]"
              data={cambodiaData?.P}
              prevData={prevCambodia?.P}
              flashKeys={flashMap.P}
              specialCount={13}
            />
            <Standard4DCard
              title={t('Lucky Hari Hari 4D', '天天好运 4D')}
              logo="/images/logo_harihari.jpg"
              headerBg="bg-[#0F766E]"
              data={cambodiaData?.H}
              prevData={prevCambodia?.H}
              flashKeys={flashMap.H}
              specialCount={13}
            />
          </div>
        </div>
          )}
        </div>
      )}

      {/* Mobile Floating Refresh Action Button */}
      <button
        onClick={() => void fetchFeed(true)}
        className="fixed right-4 bottom-5 z-30 flex items-center gap-2 rounded-full bg-[#0F1218] px-5 py-3 text-sm font-extrabold text-[#E6B958] shadow-xl ring-1 ring-[#C89B3C]/40 lg:hidden"
        aria-label="Refresh results"
      >
        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        <span>{t('Refresh', '刷新')}</span>
      </button>
    </div>
  );
};
