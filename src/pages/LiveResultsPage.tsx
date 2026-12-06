import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Volume2, VolumeX, Radio, Play, Square } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWakeLock } from '../hooks/useWakeLock';
import { playRevealChime } from '../utils/liveChime';
import { subscribeLiveDraw } from '../lib/firebase';
import type { WestFeedData, EastFeedData, SgFeedData, Standard4DFeed } from '../types/lottery';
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

export type Region = 'west' | 'east' | 'sg';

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
  K: { en: 'Sandakan 4D', zh: '山打根', dot: 'bg-[#F59E0B]' },
  B: { en: 'Sabah 4D', zh: '沙巴 4D', dot: 'bg-[#2563EB]' },
  W: { en: 'CashSweep', zh: '砂劳越大万', dot: 'bg-[#15803D]' },
  S: { en: 'Singapore 4D', zh: '新加坡万字', dot: 'bg-[#0284C7]' }
};

function maskFeedForSimulation<T extends Record<string, Standard4DFeed | undefined>>(raw: T, keys: string[]): T {
  const clone: Record<string, Standard4DFeed | undefined> = { ...raw };
  for (const k of keys) {
    const src = raw[k];
    if (!src) continue;
    const masked: Standard4DFeed = { ...src, LS: '1', P1: '----', P2: '----', P3: '----' };
    for (let i = 1; i <= 13; i++) {
      if (masked[`S${i}`] !== undefined) masked[`S${i}`] = '----';
    }
    for (let i = 1; i <= 10; i++) {
      if (masked[`C${i}`] !== undefined) masked[`C${i}`] = '----';
    }
    clone[k] = masked;
  }
  return clone as T;
}

function getRevealQueue(raw: Record<string, Standard4DFeed | undefined>, opKeys: string[]) {
  // Authentic official draw order: Consolation -> Special -> 3rd -> 2nd -> 1st Prize!
  const slots = [
    ...Array.from({ length: 10 }, (_, i) => `C${i + 1}`),
    ...Array.from({ length: 13 }, (_, i) => `S${i + 1}`),
    'P3',
    'P2',
    'P1'
  ];
  const queue: { op: string; field: string; val: string }[] = [];
  for (const field of slots) {
    for (const op of opKeys) {
      const val = raw[op]?.[field];
      if (val && /^\d{4}$/.test(val)) {
        queue.push({ op, field, val });
      }
    }
  }
  return queue;
}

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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Football-Scoreboard Live Mode states
  const [soundOn, setSoundOn] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [flashMap, setFlashMap] = useState<Record<string, Set<string>>>({});
  const [simulating, setSimulating] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [liveSourceMode, setLiveSourceMode] = useState<'firestore' | 'gas' | 'snapshot'>('snapshot');

  const firestoreActiveRef = useRef(false);

  const westRef = useRef<WestFeedData | null>(null);
  const eastRef = useRef<EastFeedData | null>(null);
  const sgRef = useRef<SgFeedData | null>(null);
  const soundRef = useRef(soundOn);
  const simTimerRef = useRef<number | null>(null);
  const simBackupRef = useRef<WestFeedData | EastFeedData | SgFeedData | null>(null);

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

  const stopSimulation = useCallback(() => {
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    if (simBackupRef.current) {
      if (region === 'west') setWestData(simBackupRef.current as WestFeedData);
      else if (region === 'east') setEastData(simBackupRef.current as EastFeedData);
      else setSgData(simBackupRef.current as SgFeedData);
      simBackupRef.current = null;
    }
    setSimulating(false);
    setFlashMap({});
  }, [region]);

  const startSimulation = useCallback(() => {
    const current = region === 'west' ? westRef.current : region === 'east' ? eastRef.current : sgRef.current;
    if (!current) return;
    const opKeys = region === 'west' ? ['D', 'M', 'T', 'G', 'N'] : region === 'east' ? ['K', 'B', 'W'] : ['S'];

    simBackupRef.current = current;
    setSimulating(true);
    setLiveEvents([]);

    let stateObj = maskFeedForSimulation(current as Record<string, Standard4DFeed | undefined>, opKeys);
    if (region === 'west') setWestData({ ...(stateObj as WestFeedData) });
    else if (region === 'east') setEastData({ ...(stateObj as EastFeedData) });
    else setSgData({ ...(stateObj as SgFeedData) });

    const queue = getRevealQueue(current as Record<string, Standard4DFeed | undefined>, opKeys);
    let cursor = 0;

    simTimerRef.current = window.setInterval(() => {
      if (cursor >= queue.length) {
        if (simTimerRef.current !== null) {
          window.clearInterval(simTimerRef.current);
          simTimerRef.current = null;
        }
        // Mark LS=0 once complete
        const done = { ...(simBackupRef.current as Record<string, Standard4DFeed | undefined>) };
        if (region === 'west') setWestData(done as WestFeedData);
        else if (region === 'east') setEastData(done as EastFeedData);
        else setSgData(done as SgFeedData);
        setSimulating(false);
        return;
      }

      const item = queue[cursor++];
      const nextOp: Standard4DFeed = { ...(stateObj[item.op] || {}), [item.field]: item.val };
      stateObj = { ...stateObj, [item.op]: nextOp };

      if (region === 'west') setWestData({ ...(stateObj as WestFeedData) });
      else if (region === 'east') setEastData({ ...(stateObj as EastFeedData) });
      else setSgData({ ...(stateObj as SgFeedData) });

      pushLiveEvents([item]);
    }, 650);
  }, [region, pushLiveEvents]);

  const applyIncomingFeed = useCallback(
    (json: unknown, source: 'firestore' | 'gas' | 'snapshot') => {
      setLiveSourceMode(source);
      setLastSyncTime(
        new Date().toLocaleTimeString(isZh ? 'zh-CN' : 'en-US', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      );
      if (region === 'west') {
        const next = json as WestFeedData;
        diffFeeds(
          westRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['D', 'M', 'T', 'G', 'N']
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
      } else {
        const next = json as SgFeedData;
        diffFeeds(
          sgRef.current as Record<string, Standard4DFeed | undefined> | null,
          next as Record<string, Standard4DFeed | undefined>,
          ['S']
        );
        if (sgRef.current) setPrevSg(sgRef.current);
        sgRef.current = next;
        setSgData(next);
      }
      setLoading(false);
    },
    [region, isZh, diffFeeds]
  );

  const fetchFeed = useCallback(
    async (manual = false) => {
      if (simTimerRef.current !== null) return; // Don't overwrite active simulation demo
      if (!manual && firestoreActiveRef.current) return; // Zero Apps Script polling while Firestore push is connected!
      if (manual) setRefreshing(true);
      const prefix = isZh ? '/zh-cn' : '';
      const ts = Date.now();
      const gasUrl = getAppsScriptLiveUrl();
      const feedFile =
        region === 'west' ? 'feedwest.json' : region === 'east' ? 'feedeast.json' : 'feedsg.json';

      const loadJson = async (): Promise<{ data: unknown; mode: 'gas' | 'snapshot' }> => {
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
                return { data: parsed, mode: 'gas' };
              }
            }
          } catch {
            // Fall back cleanly to static CDN snapshot
          }
        }
        const res = await fetch(`${prefix}/${feedFile}?_=${ts}`, { cache: 'no-store' });
        return { data: await res.json(), mode: 'snapshot' };
      };

      try {
        const { data, mode } = await loadJson();
        if (!firestoreActiveRef.current || manual) {
          applyIncomingFeed(data, firestoreActiveRef.current ? 'firestore' : mode);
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

  // Stop simulation when switching regions
  useEffect(() => {
    setSimulating(false);
    setLiveEvents([]);
    setFlashMap({});
    return () => {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
    };
  }, [region]);

  const anyLiveActive =
    simulating ||
    westData?.D?.LS === '1' ||
    westData?.M?.LS === '1' ||
    westData?.T?.LS === '1' ||
    westData?.G?.LS === '1' ||
    westData?.N?.LS === '1' ||
    eastData?.K?.LS === '1' ||
    eastData?.B?.LS === '1' ||
    eastData?.W?.LS === '1';

  useEffect(() => {
    setLoading(true);
    setSimulating(false);
    setLiveEvents([]);
    firestoreActiveRef.current = false;

    // Primary real-time channel: Cloud Firestore WebSocket `onSnapshot` push (Scorecast / Asiaboba architecture!)
    // Supports hundreds of concurrent viewers with ZERO polling traffic hitting Google Apps Script.
    const unsubscribe = subscribeLiveDraw(
      region,
      (docData) => {
        if (simTimerRef.current !== null) return;
        const rawStr = isZh ? docData?.payloadZh || docData?.payloadEn : docData?.payloadEn || docData?.payloadZh;
        if (!rawStr) {
          // Doc not seeded yet -> fallback once to Apps Script / CDN
          if (!firestoreActiveRef.current) void fetchFeed(false);
          return;
        }
        try {
          const parsed = JSON.parse(rawStr);
          firestoreActiveRef.current = true;
          applyIncomingFeed(parsed, 'firestore');
        } catch {
          if (!firestoreActiveRef.current) void fetchFeed(false);
        }
      },
      () => {
        // Graceful automatic fallback if Firestore quota or network is unavailable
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
        : sgData?.S?.DD;

  const tabs: { key: Region; label: string; path: string }[] = [
    { key: 'west', label: t('West Malaysia', '万能 多多 大马彩'), path: '/' },
    { key: 'east', label: t('East Malaysia', '沙巴 砂劳越'), path: '/sabah-sarawak-4d-results' },
    { key: 'sg', label: t('Singapore', '新加坡'), path: '/singapore-4d-results' }
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6">
      {/* Sub-header Bar: Region Tabs + Football Live Scoreboard Controls */}
      <div className="mb-4 flex flex-col items-stretch justify-between gap-3 lg:flex-row lg:items-center">
        <div className="inline-flex rounded-full border border-[#E5DFD2] bg-white p-1 shadow-2xs">
          {tabs.map((tab) => {
            const active = region === tab.key;
            return (
              <Link
                key={tab.key}
                to={toPath(tab.path)}
                className={`flex-1 rounded-full px-4 py-2 text-center text-xs font-bold transition sm:flex-none sm:text-sm ${
                  active
                    ? 'bg-[#0F1218] text-[#E6B958] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
          {/* Live Status Pill */}
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-2xs ${
              anyLiveActive
                ? 'border-[#10B981]/50 bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#E5DFD2] bg-white text-[#374151]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                anyLiveActive ? 'animate-ping bg-[#10B981]' : 'animate-pulse bg-[#10B981]'
              }`}
            />
            <span>
              {simulating
                ? t('LIVE DRAW BROADCAST (DEMO)', '实时开彩直播演示中')
                : liveSourceMode === 'firestore'
                  ? t('Firestore Live Push', 'Firestore 实时推送')
                  : liveSourceMode === 'gas'
                    ? t('Apps Script Live 3s', 'Apps Script 3秒实时同步')
                    : t('Live Draw Sync', '实时开彩同步')}
              {drawDateBanner ? ` · ${drawDateBanner}` : ''}
              {lastSyncTime ? ` · ${lastSyncTime}` : ''}
            </span>
          </div>

          {/* Sound Chime Alert Toggle */}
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

          {/* Simulate Live Draw Button (Football Scoreboard Preview) */}
          <button
            onClick={() => (simulating ? stopSimulation() : startSimulation())}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold shadow-2xs transition ${
              simulating
                ? 'border-[#DC2626] bg-[#FEE2E2] text-[#B91C1C]'
                : 'border-[#C89B3C] bg-[#0F1218] text-[#E6B958] hover:bg-[#1D2330]'
            }`}
          >
            {simulating ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
            <span>{simulating ? t('Stop Live Demo', '停止演示') : t('Live Draw Demo', '模拟直播开彩')}</span>
          </button>

          {/* Manual Refresh */}
          <button
            onClick={() => void fetchFeed(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DFD2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#9A7020] ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', '刷新')}</span>
          </button>
        </div>
      </div>

      {/* Football-Scoreboard Style Live Reveal Ticker Strip (shows whenever numbers drop live!) */}
      {(anyLiveActive || liveEvents.length > 0) && (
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
      <p className="mb-4 text-xs text-[#6B7280]">
        {t(
          'Tip: Click any 4D winning number to inspect its 1985–2026 winning history & dream dictionary. Click "Live Draw Demo" to preview real-time number-by-number live scoreboard reveals.',
          '提示：点击任意 4 位中奖号码可直达 1985–2026 历史记录与万字图解；点击「模拟直播开彩」可立即体验足球比分式的逐字实时开彩效果。'
        )}
      </p>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white p-5" />
          ))}
        </div>
      ) : region === 'west' ? (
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

          {/* Row 2: Grand Dragon, Nine Lotto, Magnum Jackpot Gold & Life */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Standard4DCard
              title={t('Grand Dragon 4D', '豪龙 4D')}
              logo="/images/logo_gdlotto.jpg"
              headerBg="bg-[#DC2626]"
              data={westData?.G}
              prevData={prevWest?.G}
              flashKeys={flashMap.G}
              specialCount={13}
            />
            <Standard4DCard
              title={t('Nine Lotto', 'Nine Lotto')}
              logo="/images/logo_9lotto.jpg"
              headerBg="bg-[#B43B0F]"
              data={westData?.N}
              prevData={prevWest?.N}
              flashKeys={flashMap.N}
              specialCount={13}
            />
            <div className="space-y-5">
              <MagnumJackpotGoldCard data={westData?.MJG} />
              <MagnumLifeCard data={westData?.M} />
            </div>
          </div>

          {/* Row 3: SportsToto 5D/6D, SportsToto Lotto + Fireball, Damacai 3+3D */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <SportsToto5D6DCard data={westData?.T} />
            <div className="space-y-5">
              <SportsTotoLottoCard data={westData?.T} />
              <SportsTotoFireballCard data={westData?.T} />
            </div>
            <Damacai3Plus3DCard data={westData?.D6} />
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
      ) : (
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
      )}

      {/* Mobile Floating Refresh Action Button */}
      <button
        onClick={() => void fetchFeed(true)}
        className="fixed right-4 bottom-5 z-30 flex items-center gap-2 rounded-full bg-[#0F1218] px-4 py-2.5 text-xs font-bold text-[#E6B958] shadow-xl ring-1 ring-[#C89B3C]/40 lg:hidden"
        aria-label="Refresh results"
      >
        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        <span>{t('Refresh', '刷新')}</span>
      </button>
    </div>
  );
};
