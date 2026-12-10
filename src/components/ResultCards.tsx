import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import type { Standard4DFeed } from '../types/lottery';
import { useLanguage } from '../context/LanguageContext';
import { localizeZodiac } from '../constants/operators';
import { formatDrawDate } from '../utils/dateFormat';
import { buildOpShareUrl, inferOpCodeFromLogo } from '../utils/shareUrl';
import { ShareMenuButton } from './ShareBar';

function hasPrizeValue(val?: string): boolean {
  if (!val) return false;
  const cleaned = val.trim();
  return !/^[-—\s/]+$|^N\/A$|^RM\s*[-—]+$/i.test(cleaned) && cleaned.length > 0;
}

interface NumberCellProps {
  value?: string;
  prevValue?: string;
  size?: 'hero' | 'grid';
  clickable?: boolean;
  isLive?: boolean;
  justRevealed?: boolean;
}

const NumberCell: React.FC<NumberCellProps> = ({
  value = '----',
  prevValue,
  size = 'grid',
  clickable = true,
  isLive = false,
  justRevealed = false
}) => {
  const { toPath } = useLanguage();
  const isNew = justRevealed || (prevValue === '----' && value !== '----' && value !== prevValue);
  const isPending = !value || value === '----';
  const isFourDigit = /^\d{4}$/.test(value);

  const cls =
    size === 'hero'
      ? 'font-mono-num text-[26px] sm:text-[32px] font-extrabold tracking-tight text-[#111827] leading-none py-1'
      : 'font-mono-num text-[18px] sm:text-xl font-bold text-[#1F2937]';

  const revealAnim = isNew
    ? size === 'hero'
      ? 'animate-nova-top-reveal'
      : 'animate-nova-reveal'
    : '';

  if (clickable && isFourDigit) {
    return (
      <Link
        to={toPath(`/4d-history/${value}`)}
        title={`View 4D History for ${value}`}
        className={`relative inline-block w-full rounded-md transition-colors hover:bg-[#FBF5E6] hover:text-[#9A7020] ${cls} ${revealAnim}`}
      >
        {value}
        {isNew && (
          <span className="absolute top-0.5 right-1 h-1.5 w-1.5 rounded-full bg-[#10B981]" />
        )}
      </Link>
    );
  }

  return (
    <span
      className={`inline-block w-full rounded-md ${cls} ${revealAnim} ${
        isPending && isLive ? 'animate-pending-slot text-[#9CA3AF]' : isPending ? 'text-[#9CA3AF]' : ''
      }`}
    >
      {value || '----'}
    </span>
  );
};

interface Standard4DCardProps {
  title: string;
  logo: string;
  headerBg: string;
  headerText?: string;
  data?: Standard4DFeed;
  prevData?: Standard4DFeed;
  specialCount?: 10 | 13;
  showZodiac?: boolean;
  showJackpot?: boolean;
  jackpotTitle?: string;
  jp1Label?: string;
  jp2Label?: string;
  flashKeys?: Set<string>;
}

export const Standard4DCard: React.FC<Standard4DCardProps> = ({
  title,
  logo,
  headerBg,
  headerText = 'text-white',
  data,
  prevData,
  specialCount = 10,
  showZodiac = false,
  showJackpot = false,
  jackpotTitle,
  jp1Label,
  jp2Label,
  flashKeys
}) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const isLive = data?.LS === '1';
  const ddDisplay = formatDrawDate(data?.DD, isZh);

  const specials = Array.from({ length: specialCount }, (_, i) => ({
    key: `S${i + 1}`,
    val: data?.[`S${i + 1}`] || '----',
    prev: prevData?.[`S${i + 1}`]
  }));

  const consolations = Array.from({ length: 10 }, (_, i) => ({
    key: `C${i + 1}`,
    val: data?.[`C${i + 1}`] || '----',
    prev: prevData?.[`C${i + 1}`]
  }));

  // Compute live reveal progress (23 prizes total: 3 top + 10 special + 10 consolation)
  const revealedTop = [data?.P1, data?.P2, data?.P3].filter((v) => /^\d{4}$/.test(v || '')).length;
  const revealedSpec = specials.filter((s) => /^\d{4}$/.test(s.val)).length;
  const revealedCons = consolations.filter((c) => /^\d{4}$/.test(c.val)).length;
  const revealedTotal = Math.min(23, revealedTop + revealedSpec + revealedCons);
  const progressPct = Math.round((revealedTotal / 23) * 100);

  const shareUrl = buildOpShareUrl(inferOpCodeFromLogo(logo), data, isZh);
  const shareVariant = headerText.includes('111827') ? 'card-dark' : 'card-light';
  const shareText = (() => {
    const datePart = [ddDisplay !== '—' ? ddDisplay : '', data?.DN].filter(Boolean).join(' · ');
    const lines = [
      `${title}${datePart ? ` (${datePart})` : ''}`,
      `${t('1st', '首奖')}: ${data?.P1 || '----'} | ${t('2nd', '二奖')}: ${data?.P2 || '----'} | ${t('3rd', '三奖')}: ${data?.P3 || '----'}`
    ];
    if (showZodiac && data?.ZODIAC) {
      lines.push(`${t('Zodiac', '生肖')}: ${localizeZodiac(data.ZODIAC, isZh)}`);
    }
    const specNums = specials.map((s) => s.val).filter((v) => v && v !== '----');
    if (specNums.length > 0) {
      lines.push(`${t('Special', '特别奖')}: ${specNums.join(' ')}`);
    }
    const consNums = consolations.map((c) => c.val).filter((v) => v && v !== '----');
    if (consNums.length > 0) {
      lines.push(`${t('Consolation', '安慰奖')}: ${consNums.join(' ')}`);
    }
    const hasJp1 = hasPrizeValue(data?.JP1);
    const hasJp2 = hasPrizeValue(data?.JP2);
    if (showJackpot && (hasJp1 || hasJp2)) {
      const jpParts = [
        hasJp1 ? `${jp1Label || t('Jackpot 1', '积宝 1')}: ${data?.JP1}` : '',
        hasJp2 ? `${jp2Label || t('Jackpot 2', '积宝 2')}: ${data?.JP2}` : ''
      ].filter(Boolean);
      lines.push(jpParts.join(' | '));
    }
    return lines.join('\n');
  })();

  return (
    <article
      ref={cardRef}
      className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] transition-shadow hover:shadow-[0_8px_28px_-6px_rgba(17,24,39,0.1)]"
    >
      {/* Operator Brand Header */}
      <div className={`flex items-center justify-between gap-2 px-3.5 py-3 sm:px-4 ${headerBg} ${headerText}`}>
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src={logo} alt={title} className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{title}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isLive && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-xs font-bold tracking-wider text-white backdrop-blur-xs ring-1 ring-white/20">
              <span className="h-2 w-2 animate-ping rounded-full bg-[#34D399]" />
              LIVE
            </span>
          )}
          <ShareMenuButton title={title} text={shareText} url={shareUrl} captureRef={cardRef} variant={shareVariant} />
        </div>
      </div>

      {/* Football-Scoreboard Live Progress Bar (shown during active live draw) */}
      {isLive && (
        <div className="border-b border-[#E5DFD2] bg-[#0F1218] px-4 py-2 text-white">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#34D399]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" />
              {revealedTotal < 23
                ? t('Drawing live...', '正在实时揭晓...')
                : t('All prizes drawn', '全部奖项已揭晓')}
            </span>
            <span className="font-mono-num font-bold text-[#E6B958]">
              {revealedTotal} / 23 ({progressPct}%)
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#E6B958] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Top 3 Podium */}
      <div className="border-b border-[#E5DFD2]">
        <div className="grid grid-cols-3 divide-x divide-white/15 bg-[#0F1218] text-white">
          {[
            { key: 'P1', label: t('1st Prize', '首奖') },
            { key: 'P2', label: t('2nd Prize', '二奖') },
            { key: 'P3', label: t('3rd Prize', '三奖') }
          ].map((prize) => (
            <div
              key={prize.key}
              className="py-1.5 text-center text-xs font-extrabold tracking-[0.06em] uppercase sm:py-2"
            >
              {prize.label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#EFECE4]">
          {[
            { key: 'P1', val: data?.P1, prev: prevData?.P1 },
            { key: 'P2', val: data?.P2, prev: prevData?.P2 },
            { key: 'P3', val: data?.P3, prev: prevData?.P3 }
          ].map((prize) => (
            <div key={prize.key} className="flex flex-col items-center px-1.5 py-2.5 text-center sm:py-3">
              <NumberCell
                value={prize.val}
                prevValue={prize.prev}
                size="hero"
                isLive={isLive}
                justRevealed={flashKeys?.has(prize.key)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Optional SportsToto Zodiac Row */}
      {showZodiac && (
        <div className="flex items-center justify-center gap-2 border-b border-[#E5DFD2] bg-[#FBF5E6] px-4 py-2 text-xs font-bold text-[#4A3C22] sm:text-sm">
          <span className="tracking-wider uppercase opacity-80">{t('Zodiac', '生肖')}:</span>
          <span className="font-mono-num tracking-wide">{localizeZodiac(data?.ZODIAC, isZh)}</span>
        </div>
      )}

      {/* Special Section */}
      <div className="border-b border-[#E5DFD2]">
        <div className="bg-[#0F1218] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-white uppercase sm:py-2">
          {t('Special', '特别奖')}
        </div>
        <div className="grid grid-cols-5 divide-x divide-y divide-[#F3F0E8] px-1 py-1 text-center">
          {specials.slice(0, 10).map((item) => (
            <div key={item.key} className="py-2">
              <NumberCell
                value={item.val}
                prevValue={item.prev}
                isLive={isLive}
                justRevealed={flashKeys?.has(item.key)}
              />
            </div>
          ))}
        </div>
        {specialCount === 13 && (
          <div className="grid grid-cols-5 divide-x divide-[#F3F0E8] border-t border-[#F3F0E8] px-1 py-1 text-center">
            <div />
            {specials.slice(10, 13).map((item) => (
              <div key={item.key} className="py-2">
                <NumberCell
                  value={item.val}
                  prevValue={item.prev}
                  isLive={isLive}
                  justRevealed={flashKeys?.has(item.key)}
                />
              </div>
            ))}
            <div />
          </div>
        )}
      </div>

      {/* Consolation Section */}
      <div className={showJackpot && (hasPrizeValue(data?.JP1) || hasPrizeValue(data?.JP2)) ? 'border-b border-[#E5DFD2]' : ''}>
        <div className="bg-[#0F1218] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-white uppercase sm:py-2">
          {t('Consolation', '安慰奖')}
        </div>
        <div className="grid grid-cols-5 divide-x divide-y divide-[#F3F0E8] px-1 py-1 text-center">
          {consolations.map((item) => (
            <div key={item.key} className="py-2">
              <NumberCell
                value={item.val}
                prevValue={item.prev}
                isLive={isLive}
                justRevealed={flashKeys?.has(item.key)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Optional Estimated Jackpot Footer (only rendered when non-empty jackpot values exist) */}
      {showJackpot && (hasPrizeValue(data?.JP1) || hasPrizeValue(data?.JP2)) && (
        <div className="mt-auto bg-[#FAF8F4] px-4 py-3.5">
          {jackpotTitle && (
            <div className="mb-2 text-center text-xs font-extrabold tracking-wide text-[#5C4B2C] uppercase">
              {jackpotTitle}
            </div>
          )}
          <div className="space-y-1.5 text-sm">
            {hasPrizeValue(data?.JP1) && (
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-bold text-gray-700">{jp1Label || t('Jackpot 1', '积宝 1')}</span>
                <span className="font-mono-num whitespace-nowrap text-[16px] font-extrabold text-[#C81E1E]">
                  {data?.JP1}
                </span>
              </div>
            )}
            {hasPrizeValue(data?.JP2) && (
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-bold text-gray-700">{jp2Label || t('Jackpot 2', '积宝 2')}</span>
                <span className="font-mono-num whitespace-nowrap text-[16px] font-extrabold text-[#C81E1E]">
                  {data?.JP2}
                </span>
              </div>
            )}
          </div>
          <p className="mt-2 text-center text-xs text-gray-500">
            {t('* Estimated amount — confirm with official operator.', '* 预计奖金仅供参考，最终金额以官方公布为准。')}
          </p>
        </div>
      )}
    </article>
  );
};

/* SportsToto 4D Fireball */
export const SportsTotoFireballCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  const extract4D = (raw?: string) => (raw ? raw.match(/\d{4}/g) || [] : []);
  const fb1 = extract4D(data?.FB1);
  const fb2 = extract4D(data?.FB2);
  const fb3 = extract4D(data?.FB3);
  const fbs = extract4D(data?.FBS);
  const fbc = extract4D(data?.FBC);

  if (!data?.FB || data.FB === '----') return null;

  return (
    <article ref={cardRef} className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2 bg-[#B91C1C] px-3.5 py-3 text-white sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo_toto_fireball.png" alt="Toto 4D Fireball" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('SportsToto 4D Fireball', '多多万字火球')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="font-mono-num flex h-8 w-8 items-center justify-center rounded-full bg-white text-base font-extrabold text-[#B91C1C] shadow-xs sm:h-9 sm:w-9 sm:text-lg">
            {data.FB}
          </span>
          <ShareMenuButton
            title={t('SportsToto 4D Fireball', '多多万字火球')}
            text={`${t('SportsToto 4D Fireball', '多多万字火球')} (${ddDisplay})\nFireball: ${data.FB}\n1st: ${fb1.join(', ')}\n2nd: ${fb2.join(', ')}\n3rd: ${fb3.join(', ')}`}
            url={buildOpShareUrl('T', data, isZh)}
            captureRef={cardRef}
            variant="card-light"
          />
        </div>
      </div>

      <div className="border-b border-[#E5DFD2] text-center">
        <div className="grid grid-cols-3 divide-x divide-white/15 bg-[#0F1218] text-white">
          {[t('1st Prize', '首奖'), t('2nd Prize', '二奖'), t('3rd Prize', '三奖')].map((label) => (
            <div key={label} className="py-1.5 text-center text-xs font-extrabold tracking-[0.06em] uppercase sm:py-2">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#EFECE4]">
          {[
            { l: '1', nums: fb1 },
            { l: '2', nums: fb2 },
            { l: '3', nums: fb3 }
          ].map((col) => (
            <div key={col.l} className="p-2.5">
              <div className="space-y-1 font-mono-num text-sm font-bold text-[#111827]">
                {col.nums.map((n, i) => (
                  <div key={i}>{n}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {fbs.length > 0 && (
        <div className="border-b border-[#E5DFD2]">
          <div className="bg-[#0F1218] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-white uppercase sm:py-2">
            {t('Special', '特别奖')} ({fbs.length})
          </div>
          <div className="grid grid-cols-5 gap-y-1 px-2 py-2 text-center font-mono-num text-xs font-semibold text-[#1F2937]">
            {fbs.slice(0, 15).map((n, i) => (
              <div key={i}>{n}</div>
            ))}
          </div>
        </div>
      )}

      {fbc.length > 0 && (
        <div>
          <div className="bg-[#0F1218] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-white uppercase sm:py-2">
            {t('Consolation', '安慰奖')} ({fbc.length})
          </div>
          <div className="grid grid-cols-5 gap-y-1 px-2 py-2 text-center font-mono-num text-xs font-semibold text-[#1F2937]">
            {fbc.slice(0, 15).map((n, i) => (
              <div key={i}>{n}</div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
};

/* Magnum 4D Jackpot Gold */
export const MagnumJackpotGoldCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  const p = (i: number) => data?.[`P${i}`] || '-';

  const hasJp1 = hasPrizeValue(data?.JP1);
  const hasJp2 = hasPrizeValue(data?.JP2);

  const DigitBox: React.FC<{ val?: string; muted?: boolean }> = ({ val, muted }) => (
    <span
      className={`font-mono-num inline-flex h-7 w-[25px] shrink-0 items-center justify-center rounded-md border text-xs font-bold sm:h-8 sm:w-7 sm:text-sm ${
        muted
          ? 'border-[#E5DFD2] bg-[#F1EDE4] text-transparent'
          : 'border-[#D9CEB8] bg-white text-[#111827] shadow-2xs'
      }`}
    >
      {val || ' '}
    </span>
  );

  return (
    <article ref={cardRef} className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#FACC15] px-3.5 py-3 text-[#111827] sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo-m4d-jackpot-gold.png" alt="Magnum Jackpot Gold" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('Magnum 4D Jackpot Gold', '黄金万字积宝')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('Magnum 4D Jackpot Gold', '黄金万字积宝')}
          text={`${t('Magnum 4D Jackpot Gold', '黄金万字积宝')} (${ddDisplay})\n${t('Jackpot 1', '积宝 1')}: ${p(1)}${p(2)} + ${p(3)}${p(4)} + ${p(5)}${p(6)} + ${p(7)}${p(8)}`}
          url={buildOpShareUrl('M', data, isZh)}
          captureRef={cardRef}
          variant="card-dark"
        />
      </div>

      <div className="space-y-4 p-3 sm:p-4">
        <div>
          <div className="mb-2 text-center text-xs font-bold tracking-wider text-[#6B5B3E] uppercase">
            {t('Jackpot 1', '积宝 1')}
          </div>
          <div className="flex flex-nowrap items-center justify-center gap-0.5 sm:gap-1">
            <DigitBox val={p(1)} /><DigitBox val={p(2)} />
            <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
            <DigitBox val={p(3)} /><DigitBox val={p(4)} />
            <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
            <DigitBox val={p(5)} /><DigitBox val={p(6)} />
            <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
            <DigitBox val={p(7)} /><DigitBox val={p(8)} />
          </div>
        </div>

        <div className="border-t border-[#EFECE4] pt-3">
          <div className="mb-2 text-center text-xs font-bold tracking-wider text-[#6B5B3E] uppercase">
            {t('Jackpot 2', '积宝 2')}
          </div>
          <div className="space-y-2">
            <div className="flex flex-nowrap items-center justify-center gap-0.5 sm:gap-1">
              <DigitBox val={p(1)} /><DigitBox val={p(2)} />
              <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
              <DigitBox val={p(3)} /><DigitBox val={p(4)} />
              <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
              <DigitBox val={p(5)} /><DigitBox muted />
              <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
              <DigitBox val={p(7)} /><DigitBox val={p(8)} />
            </div>
            <div className="text-center text-xs font-bold text-[#6B7280] uppercase">{t('or', '或')}</div>
            <div className="flex flex-nowrap items-center justify-center gap-0.5 sm:gap-1">
              <DigitBox muted /><DigitBox val={p(2)} />
              <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
              <DigitBox val={p(3)} /><DigitBox val={p(4)} />
              <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
              <DigitBox val={p(5)} /><DigitBox val={p(6)} />
              <span className="px-0 text-xs font-bold text-gray-400 sm:px-0.5">+</span>
              <DigitBox val={p(7)} /><DigitBox val={p(8)} />
            </div>
          </div>
        </div>
      </div>

      {(hasJp1 || hasJp2) && (
        <div className="mt-auto border-t border-[#E5DFD2] bg-[#FAF8F4] px-4 py-3 text-xs sm:text-sm space-y-1.5">
          {hasJp1 && (
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#374151]">{t('Jackpot 1', '积宝 1')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.JP1}</span>
            </div>
          )}
          {hasJp2 && (
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#374151]">{t('Jackpot 2', '积宝 2')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.JP2}</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
};

/* Magnum Life */
export const MagnumLifeCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  const winNums = Array.from({ length: 8 }, (_, i) => data?.[`L${i + 1}`] || '--');
  const bonusNums = [data?.LB1 || '--', data?.LB2 || '--'];

  return (
    <article ref={cardRef} className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#FACC15] px-3.5 py-3 text-[#111827] sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo-m4d-life.png" alt="Magnum Life" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('Magnum Life', '万能天天彩')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('Magnum Life', '万能天天彩')}
          text={`${t('Magnum Life', '万能天天彩')} (${ddDisplay})\n${t('Winning Numbers', '开彩号码')}: ${winNums.join(' ')}\n${t('Bonus', '特别号码')}: ${bonusNums.join(' ')}`}
          url={buildOpShareUrl('M', data, isZh)}
          captureRef={cardRef}
          variant="card-dark"
        />
      </div>

      <div className="space-y-4 p-4">
        <div>
          <div className="mb-2.5 text-center text-xs font-bold tracking-wider text-[#6B5B3E] uppercase">
            {t('Winning Numbers', '开彩号码')}
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {winNums.map((n, i) => (
              <span
                key={i}
                className="font-mono-num flex h-9 items-center justify-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] text-sm font-bold text-[#111827]"
              >
                {n}
              </span>
            ))}
          </div>
        </div>

        <div className="border-t border-[#EFECE4] pt-3">
          <div className="mb-2 text-center text-xs font-bold tracking-wider text-[#6B5B3E] uppercase">
            {t('Bonus Numbers', '特别号码')}
          </div>
          <div className="flex items-center justify-center gap-3">
            {bonusNums.map((n, i) => (
              <span
                key={i}
                className="font-mono-num flex h-10 w-10 items-center justify-center rounded-full bg-[#C89B3C] text-sm font-extrabold text-white shadow-xs"
              >
                {n}
              </span>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
};

/* SportsToto 5D & 6D */
export const SportsToto5D6DCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const card5dRef = useRef<HTMLElement>(null);
  const card6dRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  const rankLabel = (idx: number) =>
    isZh ? ['首奖', '二奖', '三奖', '四奖', '五奖', '六奖'][idx - 1] || `${idx}奖` : idx === 1 ? '1st' : idx === 2 ? '2nd' : idx === 3 ? '3rd' : `${idx}th`;
  return (
    <div className="space-y-5">
      {/* 5D */}
      <article ref={card5dRef} className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
        <div className="flex items-center justify-between gap-2.5 bg-[#B91C1C] px-3.5 py-3 text-white sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
              <img src="/images/logo_toto5d.gif" alt="SportsToto 5D" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('SportsToto 5D', '多多 5D')}</h2>
              <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
                {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
              </p>
            </div>
          </div>
          <ShareMenuButton
            title={t('SportsToto 5D', '多多 5D')}
            text={`${t('SportsToto 5D', '多多 5D')} (${ddDisplay})\n1st: ${data?.P5D1 || '-'} | 2nd: ${data?.P5D2 || '-'} | 3rd: ${data?.P5D3 || '-'}\n4th: ${data?.P5D4 || '-'} | 5th: ${data?.P5D5 || '-'} | 6th: ${data?.P5D6 || '-'}`}
            url={buildOpShareUrl('T', data, isZh)}
            captureRef={card5dRef}
            variant="card-light"
          />
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-[#EFECE4] text-sm">
          {[1, 4, 2, 5, 3, 6].map((idx) => (
            <div key={idx} className="flex items-center justify-between px-4 py-2.5">
              <span className="rounded-md bg-[#F1EDE4] px-2 py-0.5 text-xs font-bold text-[#4A3C22]">
                {rankLabel(idx)}
              </span>
              <span className="font-mono-num text-lg font-bold text-[#111827]">
                {data?.[`P5D${idx}`] || '-'}
              </span>
            </div>
          ))}
        </div>
      </article>

      {/* 6D */}
      <article ref={card6dRef} className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
        <div className="flex items-center justify-between gap-2.5 bg-[#B91C1C] px-3.5 py-3 text-white sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
              <img src="/images/logo_toto6d.gif" alt="SportsToto 6D" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('SportsToto 6D', '多多 6D')}</h2>
              <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
                {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
              </p>
            </div>
          </div>
          <ShareMenuButton
            title={t('SportsToto 6D', '多多 6D')}
            text={`${t('SportsToto 6D', '多多 6D')} (${ddDisplay})\n1st: ${data?.P6D1 || '-'}\n2nd: ${data?.P6D2A || '-'} / ${data?.P6D2B || '-'}`}
            url={buildOpShareUrl('T', data, isZh)}
            captureRef={card6dRef}
            variant="card-light"
          />
        </div>
        <div className="divide-y divide-[#EFECE4] text-sm">
          <div className="flex items-center justify-between px-4 py-2.5">
            <span className="rounded-md bg-[#FBF5E6] px-2.5 py-0.5 text-xs font-bold text-[#9A7020]">{rankLabel(1)}</span>
            <span className="font-mono-num text-xl font-extrabold text-[#111827]">{data?.P6D1 || '-'}</span>
          </div>
          {[2, 3, 4, 5].map((tier) => (
            <div key={tier} className="flex items-center justify-between gap-2 px-4 py-2">
              <span className="rounded-md bg-[#F1EDE4] px-2 py-0.5 text-xs font-bold text-[#4A3C22]">
                {rankLabel(tier)}
              </span>
              <div className="flex items-center gap-2 font-mono-num text-sm font-semibold text-[#111827]">
                <span>{data?.[`P6D${tier}A`] || '-'}</span>
                <span className="text-xs font-sans text-[#6B7280]">{t('or', '或')}</span>
                <span>{data?.[`P6D${tier}B`] || '-'}</span>
              </div>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
};

/* SportsToto Lotto 6/50, 6/55, 6/58 */
export const SportsTotoLottoCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  const Ball: React.FC<{ n?: string; extra?: boolean }> = ({ n, extra }) => (
    <span
      className={`font-mono-num inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold sm:h-9 sm:w-9 sm:text-sm ${
        extra
          ? 'bg-[#C81E1E] text-white'
          : 'border border-[#E5DFD2] bg-[#FAF8F4] text-[#111827]'
      }`}
    >
      {n || '--'}
    </span>
  );

  const has650Jp1 = hasPrizeValue(data?.P650JP1);
  const has650Jp2 = hasPrizeValue(data?.P650JP2);
  const has655Jp = hasPrizeValue(data?.P655JP);
  const has658Jp = hasPrizeValue(data?.P658JP);

  return (
    <article ref={cardRef} className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#B91C1C] px-3.5 py-3 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo_toto.gif" alt="SportsToto Lotto" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('SportsToto Lotto', '多多乐透六合彩')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('SportsToto Lotto', '多多乐透六合彩')}
          text={`${t('SportsToto Lotto', '多多乐透六合彩')} (${ddDisplay})\n6/50: ${[1, 2, 3, 4, 5, 6].map((i) => data?.[`P650${i}`] || '--').join(' ')} + ${data?.P650EX || '--'}\n6/55: ${[1, 2, 3, 4, 5, 6].map((i) => data?.[`P655${i}`] || '--').join(' ')}\n6/58: ${[1, 2, 3, 4, 5, 6].map((i) => data?.[`P658${i}`] || '--').join(' ')}`}
          url={buildOpShareUrl('T', data, isZh)}
          captureRef={cardRef}
          variant="card-light"
        />
      </div>

      <div className="divide-y divide-[#E5DFD2]">
        {/* Star 6/50 */}
        <div className="p-3 sm:p-4">
          <div className="mb-2 text-center text-xs font-bold tracking-wider text-[#4A3C22] uppercase">
            {t('Star Toto 6/50', '好运多多六合彩 6/50')}
          </div>
          <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((i) => <Ball key={i} n={data?.[`P650${i}`]} />)}
            <span className="px-0.5 font-bold text-[#C81E1E]">+</span>
            <Ball n={data?.P650EX} extra />
          </div>
          {(has650Jp1 || has650Jp2) && (
            <div className="mt-3 space-y-1 text-xs sm:text-sm">
              {has650Jp1 && (
                <div className="flex justify-between">
                  <span className="font-bold text-[#374151]">{t('Jackpot 1', '积宝 1')}</span>
                  <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.P650JP1}</span>
                </div>
              )}
              {has650Jp2 && (
                <div className="flex justify-between">
                  <span className="font-bold text-[#374151]">{t('Jackpot 2', '积宝 2')}</span>
                  <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.P650JP2}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Power 6/55 */}
        <div className="p-3 sm:p-4">
          <div className="mb-2 text-center text-xs font-bold tracking-wider text-[#4A3C22] uppercase">
            {t('Power Toto 6/55', '至尊多多六合彩 6/55')}
          </div>
          <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((i) => <Ball key={i} n={data?.[`P655${i}`]} />)}
          </div>
          {has655Jp && (
            <div className="mt-3 flex justify-between text-xs sm:text-sm">
              <span className="font-bold text-[#374151]">{t('Jackpot', '积宝')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.P655JP}</span>
            </div>
          )}
        </div>

        {/* Supreme 6/58 */}
        <div className="p-3 sm:p-4">
          <div className="mb-2 text-center text-xs font-bold tracking-wider text-[#4A3C22] uppercase">
            {t('Supreme Toto 6/58', '鸿运多多六合彩 6/58')}
          </div>
          <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((i) => <Ball key={i} n={data?.[`P658${i}`]} />)}
          </div>
          {has658Jp && (
            <div className="mt-3 flex justify-between text-xs sm:text-sm">
              <span className="font-bold text-[#374151]">{t('Jackpot', '积宝')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.P658JP}</span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

/* Damacai 3+3D Bonus */
export const Damacai3Plus3DCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  return (
    <article ref={cardRef} className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#14247B] px-3.5 py-3 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo_damacai.gif" alt="Damacai 3+3D" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('Damacai 3+3D Bonus', '大马彩 3+3D 花红')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('Damacai 3+3D Bonus', '大马彩 3+3D 花红')}
          text={`${t('Damacai 3+3D Bonus', '大马彩 3+3D 花红')} (${ddDisplay})\n1st: ${data?.P1 || '------'} (${localizeZodiac(data?.PB1, isZh)})\n2nd: ${data?.P2 || '------'} (${localizeZodiac(data?.PB2, isZh)})\n3rd: ${data?.P3 || '------'} (${localizeZodiac(data?.PB3, isZh)})`}
          url={buildOpShareUrl('D', data, isZh)}
          captureRef={cardRef}
          variant="card-light"
        />
      </div>

      <div className="border-b border-[#E5DFD2] text-center">
        <div className="grid grid-cols-3 divide-x divide-white/15 bg-[#0F1218] text-white">
          {[t('1st Prize', '首奖'), t('2nd Prize', '二奖'), t('3rd Prize', '三奖')].map((label) => (
            <div key={label} className="py-1.5 text-center text-xs font-extrabold tracking-[0.06em] uppercase sm:py-2">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#EFECE4]">
          {[
            { l: '1', v: data?.P1, b: localizeZodiac(data?.PB1, isZh) },
            { l: '2', v: data?.P2, b: localizeZodiac(data?.PB2, isZh) },
            { l: '3', v: data?.P3, b: localizeZodiac(data?.PB3, isZh) }
          ].map((item) => (
            <div key={item.l} className="px-1.5 py-2.5 sm:py-3">
              <div className="font-mono-num text-base font-extrabold text-[#111827] sm:text-lg">{item.v || '------'}</div>
              <div className="mt-1 inline-block rounded-full bg-[#FBF5E6] px-2 py-0.5 text-xs font-bold text-[#4A3C22]">
                {item.b || '---'}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border-b border-[#E5DFD2]">
        <div className="bg-[#0F1218] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-white uppercase sm:py-2">
          {t('Special', '特别奖')}
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F3F0E8] text-center sm:grid-cols-4">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="font-mono-num py-1.5 text-sm font-semibold text-[#1F2937]">
              {data?.[`S${i + 1}`] || '------'}
            </div>
          ))}
        </div>
      </div>

      <div className={hasPrizeValue(data?.JP1) || hasPrizeValue(data?.JP2) || hasPrizeValue(data?.JP3) ? 'border-b border-[#E5DFD2]' : ''}>
        <div className="bg-[#0F1218] py-1.5 text-center text-xs font-extrabold tracking-[0.08em] text-white uppercase sm:py-2">
          {t('Consolation', '安慰奖')}
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F3F0E8] text-center sm:grid-cols-4">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="font-mono-num py-1.5 text-sm font-semibold text-[#1F2937]">
              {data?.[`C${i + 1}`] || '------'}
            </div>
          ))}
        </div>
      </div>

      {(hasPrizeValue(data?.JP1) || hasPrizeValue(data?.JP2) || hasPrizeValue(data?.JP3)) && (
        <div className="mt-auto bg-[#FAF8F4] px-4 py-3 text-xs sm:text-sm space-y-1.5">
          {hasPrizeValue(data?.JP1) && (
            <div className="flex justify-between">
              <span className="font-bold text-[#374151]">{t('1st Bonus', '首奖花红')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.JP1}</span>
            </div>
          )}
          {hasPrizeValue(data?.JP2) && (
            <div className="flex justify-between">
              <span className="font-bold text-[#374151]">{t('2nd Bonus', '二奖花红')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.JP2}</span>
            </div>
          )}
          {hasPrizeValue(data?.JP3) && (
            <div className="flex justify-between">
              <span className="font-bold text-[#374151]">{t('3rd Bonus', '三奖花红')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.JP3}</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
};

/* Sabah 3D */
export const Sabah3DCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  return (
    <article ref={cardRef} className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#2563EB] px-3.5 py-3 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo_sabah88.gif" alt="Sabah 3D" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('Sabah 3D', '沙巴 3D')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('Sabah 3D', '沙巴 3D')}
          text={`${t('Sabah 3D', '沙巴 3D')} (${ddDisplay})\n1st: ${data?.P13D || '---'} | 2nd: ${data?.P23D || '---'} | 3rd: ${data?.P33D || '---'}`}
          url={buildOpShareUrl('B', data, isZh)}
          captureRef={cardRef}
          variant="card-light"
        />
      </div>
      <div className="text-center">
        <div className="grid grid-cols-3 divide-x divide-white/15 bg-[#0F1218] text-white">
          {[t('1st Prize', '首奖'), t('2nd Prize', '二奖'), t('3rd Prize', '三奖')].map((label) => (
            <div key={label} className="py-1.5 text-center text-xs font-extrabold tracking-[0.06em] uppercase sm:py-2">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#EFECE4] py-3">
          {[
            { l: '1', v: data?.P13D },
            { l: '2', v: data?.P23D },
            { l: '3', v: data?.P33D }
          ].map((p) => (
            <div key={p.l}>
              <div className="font-mono-num text-3xl font-extrabold text-[#111827]">{p.v || '---'}</div>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
};

/* Sabah Lotto 6/45 */
export const SabahLottoCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  return (
    <article ref={cardRef} className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#2563EB] px-3.5 py-3 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo_sabah88.gif" alt="Sabah Lotto" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('Sabah Lotto 6/45', '沙巴乐透 6/45')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('Sabah Lotto 6/45', '沙巴乐透 6/45')}
          text={`${t('Sabah Lotto 6/45', '沙巴乐透 6/45')} (${ddDisplay})\n${[1, 2, 3, 4, 5, 6].map((i) => data?.[`P645${i}`] || '--').join(' ')} + ${data?.P645EX || '--'}`}
          url={buildOpShareUrl('B', data, isZh)}
          captureRef={cardRef}
          variant="card-light"
        />
      </div>
      <div className="p-3 sm:p-4">
        <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <span
              key={i}
              className="font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] text-xs font-bold text-[#111827] sm:h-9 sm:w-9 sm:text-sm"
            >
              {data?.[`P645${i}`] || '--'}
            </span>
          ))}
          <span className="px-0.5 font-bold text-[#C81E1E] sm:px-1">+</span>
          <span className="font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C81E1E] text-xs font-bold text-white sm:h-9 sm:w-9 sm:text-sm">
            {data?.P645EX || '--'}
          </span>
        </div>
      </div>
      {(hasPrizeValue(data?.P645JP1) || hasPrizeValue(data?.P645JP2)) && (
        <div className="border-t border-[#E5DFD2] bg-[#FAF8F4] px-4 py-3 text-xs sm:text-sm space-y-1.5">
          {hasPrizeValue(data?.P645JP1) && (
            <div className="flex justify-between">
              <span className="font-bold text-[#374151]">{t('Jackpot 1', '积宝 1')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.P645JP1}</span>
            </div>
          )}
          {hasPrizeValue(data?.P645JP2) && (
            <div className="flex justify-between">
              <span className="font-bold text-[#374151]">{t('Jackpot 2', '积宝 2')}</span>
              <span className="font-mono-num text-[15px] font-extrabold whitespace-nowrap text-[#C81E1E]">{data?.P645JP2}</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
};

/* Singapore Toto */
export const SingaporeTotoCard: React.FC<{ data?: Standard4DFeed }> = ({ data }) => {
  const { isZh, t } = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const ddDisplay = formatDrawDate(data?.DD, isZh);
  return (
    <article ref={cardRef} className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
      <div className="flex items-center justify-between gap-2.5 bg-[#0284C7] px-3.5 py-3 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs sm:h-10 sm:w-10">
            <img src="/images/logo_sg4d.gif" alt="Singapore Toto" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold leading-tight sm:text-base">{t('Singapore Toto', '新加坡多多')}</h2>
            <p className="mt-0.5 truncate text-xs font-semibold opacity-95">
              {ddDisplay} {data?.DN ? `· ${data.DN}` : ''}
            </p>
          </div>
        </div>
        <ShareMenuButton
          title={t('Singapore Toto', '新加坡多多')}
          text={`${t('Singapore Toto', '新加坡多多')} (${ddDisplay})\n${[1, 2, 3, 4, 5, 6].map((i) => data?.[`P${i}`] || '--').join(' ')} + ${data?.P7 || '--'}`}
          url={buildOpShareUrl('S', data, isZh)}
          captureRef={cardRef}
          variant="card-light"
        />
      </div>

      <div className={`${[1, 2, 3, 4, 5, 6].some((g) => hasPrizeValue(data?.[`JP${g}`]) || hasPrizeValue(data?.[`JPW${g}`])) ? 'border-b border-[#E5DFD2]' : ''} p-3 sm:p-4`}>
        <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <span
              key={i}
              className="font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] text-xs font-bold text-[#111827] sm:h-9 sm:w-9 sm:text-sm"
            >
              {data?.[`P${i}`] || '--'}
            </span>
          ))}
          <span className="px-0.5 font-bold text-[#C81E1E] sm:px-1">+</span>
          <span className="font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C81E1E] text-xs font-bold text-white sm:h-9 sm:w-9 sm:text-sm">
            {data?.P7 || '--'}
          </span>
        </div>
      </div>

      {[1, 2, 3, 4, 5, 6].some((g) => hasPrizeValue(data?.[`JP${g}`]) || hasPrizeValue(data?.[`JPW${g}`])) && (
        <div className="p-4">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E5DFD2] bg-[#F1EDE4]/80 text-[#4A3C22]">
                <th className="px-2.5 py-2 text-left font-bold">{t('Prize Group', '奖组')}</th>
                <th className="px-2.5 py-2 text-right font-bold">{t('Share Amount', '每份奖金')}</th>
                <th className="px-2.5 py-2 text-right font-bold">{t('Winning Shares', '中奖份数')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F0E8]">
              {[1, 2, 3, 4, 5, 6].map((g) => (
                <tr key={g}>
                  <td className="px-2.5 py-2 font-semibold text-gray-700">
                    {t(`Group ${g}`, `第 ${g} 组`)}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right font-bold text-[#C81E1E]">
                    {data?.[`JP${g}`] || '—'}
                  </td>
                  <td className="font-mono-num px-2.5 py-2 text-right font-semibold text-gray-700">
                    {data?.[`JPW${g}`] || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
};
