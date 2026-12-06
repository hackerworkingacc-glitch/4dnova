import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWakeLock } from '../hooks/useWakeLock';
import type { WestFeedData, EastFeedData, SgFeedData } from '../types/lottery';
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

interface LiveResultsPageProps {
  region: Region;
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

  const westRef = useRef<WestFeedData | null>(null);
  const eastRef = useRef<EastFeedData | null>(null);
  const sgRef = useRef<SgFeedData | null>(null);

  const fetchFeed = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      const prefix = isZh ? '/zh-cn' : '';
      const ts = Date.now();
      // Optional zero-delay Cloudflare Worker live edge relay (set VITE_LIVE_API_BASE in .env)
      const liveBase = (import.meta.env.VITE_LIVE_API_BASE || '').replace(/\/$/, '');
      const feedFile =
        region === 'west' ? 'feedwest.json' : region === 'east' ? 'feedeast.json' : 'feedsg.json';

      const loadJson = async () => {
        if (liveBase) {
          try {
            const liveRes = await fetch(`${liveBase}${prefix}/${feedFile}?_=${ts}`, {
              cache: 'no-store',
              signal: AbortSignal.timeout(5000)
            });
            if (liveRes.ok) return await liveRes.json();
          } catch {
            // Fall back seamlessly to local Hosting snapshot
          }
        }
        const res = await fetch(`${prefix}/${feedFile}?_=${ts}`, { cache: 'no-store' });
        return await res.json();
      };

      try {
        const json = await loadJson();
        if (region === 'west') {
          if (westRef.current) setPrevWest(westRef.current);
          westRef.current = json;
          setWestData(json);
        } else if (region === 'east') {
          if (eastRef.current) setPrevEast(eastRef.current);
          eastRef.current = json;
          setEastData(json);
        } else {
          if (sgRef.current) setPrevSg(sgRef.current);
          sgRef.current = json;
          setSgData(json);
        }
      } catch {
        // Keep last loaded snapshot on transient network hiccup
      } finally {
        setLoading(false);
        if (manual) setTimeout(() => setRefreshing(false), 450);
      }
    },
    [region, isZh]
  );

  useEffect(() => {
    setLoading(true);
    void fetchFeed(false);
    // Poll every 5s when real-time Cloudflare live relay is configured, otherwise every 15s
    const intervalMs = import.meta.env.VITE_LIVE_API_BASE ? 5000 : 15000;
    const id = window.setInterval(() => void fetchFeed(false), intervalMs);
    return () => window.clearInterval(id);
  }, [fetchFeed]);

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
      {/* Sub-header Bar: Region Segmented Tabs + Live Sync Status + Refresh */}
      <div className="mb-6 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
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

        <div className="flex items-center justify-between gap-2.5 sm:justify-end">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5DFD2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#374151] shadow-2xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
            <span>
              {t('Live Draw Sync', '实时开彩同步')}
              {drawDateBanner ? ` · ${drawDateBanner}` : ''}
            </span>
          </div>
          <button
            onClick={() => void fetchFeed(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DFD2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#9A7020] ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', '刷新')}</span>
          </button>
        </div>
      </div>

      {/* Hint bar */}
      <p className="mb-4 text-xs text-[#6B7280]">
        {t(
          'Tip: Click any 4D winning number to instantly inspect its historical winning records & dream dictionary meaning.',
          '提示：点击任意 4 位中奖号码，即可直接查看该号码的历史中奖记录与万字图解。'
        )}
      </p>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-96 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white p-5"
            />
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
              specialCount={13}
            />
            <Standard4DCard
              title={t('Nine Lotto', 'Nine Lotto')}
              logo="/images/logo_9lotto.jpg"
              headerBg="bg-[#B43B0F]"
              data={westData?.N}
              prevData={prevWest?.N}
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
