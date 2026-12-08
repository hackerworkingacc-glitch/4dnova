import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, ZoomIn, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DICT_SOURCE_MAP } from '../constants/operators';
import { getCachedArtManifest, loadArtManifest, type DictArtManifest } from '../utils/staticData';
import type { DictSourceKey } from '../types/lottery';

interface DreamIllustrationProps {
  en?: string;
  zh?: string;
  num: string;
  source: DictSourceKey;
  compact?: boolean;
  size?: 'compact' | 'large' | 'full';
}

function normalizeConceptKey(en = '', zh = ''): string {
  const cleanZh = String(zh || '').trim().replace(/\s+/g, '');
  if (cleanZh && cleanZh !== '—' && cleanZh !== '-') return `zh:${cleanZh}`;
  const cleanEn = String(en || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanEn && cleanEn !== '—' && cleanEn !== '-') return `en:${cleanEn}`;
  return '';
}

const SLOT_BG_2X2: Record<number, string> = {
  0: '1% 1%',
  1: '99% 1%',
  2: '1% 99%',
  3: '99% 99%'
};

const GRID4_POS = ['0.52%', '33.51%', '66.49%', '99.48%'];
function getBgStyleForSheet(
  sheetId: string,
  slot: number,
  grid: number,
  crop?: [number, number, number]
): React.CSSProperties {
  if (crop && crop[2] > 0 && crop[2] < 10000) {
    const cx = crop[0] / 10000;
    const cy = crop[1] / 10000;
    const s = crop[2] / 10000;
    const denom = Math.max(0.0001, 1 - s);
    return {
      backgroundImage: `url('/images/dict-sheets/${sheetId}.webp')`,
      backgroundSize: `${(100 / s).toFixed(3)}% ${(100 / s).toFixed(3)}%`,
      backgroundPosition: `${((cx / denom) * 100).toFixed(3)}% ${((cy / denom) * 100).toFixed(3)}%`,
      backgroundRepeat: 'no-repeat'
    };
  }
  if (grid === 4) {
    const row = Math.floor(slot / 4);
    const col = slot % 4;
    return {
      backgroundImage: `url('/images/dict-sheets/${sheetId}.webp')`,
      backgroundSize: '414% 414%',
      backgroundPosition: `${GRID4_POS[col] || '0.52%'} ${GRID4_POS[row] || '0.52%'}`,
      backgroundRepeat: 'no-repeat'
    };
  }
  return {
    backgroundImage: `url('/images/dict-sheets/${sheetId}.webp')`,
    backgroundSize: '207% 207%',
    backgroundPosition: SLOT_BG_2X2[slot] || '1% 1%',
    backgroundRepeat: 'no-repeat'
  };
}

const SOURCE_ACCENT: Record<DictSourceKey, { ring: string; bg: string; icon: string; stamp: string }> = {
  magnum: {
    ring: 'ring-[#EAB308]/40',
    bg: 'from-[#FEF9C3]/70 to-[#FAF8F4]',
    icon: 'text-[#A16207]',
    stamp: 'bg-[#FEF08A]/80 text-[#713F12]'
  },
  sportstoto: {
    ring: 'ring-[#DC2626]/30',
    bg: 'from-[#FEE2E2]/60 to-[#FAF8F4]',
    icon: 'text-[#B91C1C]',
    stamp: 'bg-[#FECACA]/70 text-[#7F1D1D]'
  },
  damacai: {
    ring: 'ring-[#1D4ED8]/30',
    bg: 'from-[#DBEAFE]/60 to-[#FAF8F4]',
    icon: 'text-[#14247B]',
    stamp: 'bg-[#BFDBFE]/70 text-[#1E3A8A]'
  },
  tpk: {
    ring: 'ring-[#C89B3C]/45',
    bg: 'from-[#FBF5E6] to-[#F3EAD3]/70',
    icon: 'text-[#8C6218]',
    stamp: 'bg-[#EEDBA8]/80 text-[#4A3C22]'
  }
};

const EXACT_OVERRIDES: Record<string, string> = {
  '金条|gold bar': '/images/dict-overrides/gold-bar-single.webp'
};

export const DreamIllustration: React.FC<DreamIllustrationProps> = ({
  en = '',
  zh = '',
  num,
  source,
  compact = false,
  size
}) => {
  const effectiveSize = size || (compact ? 'compact' : 'full');
  const sizeCls =
    effectiveSize === 'compact'
      ? 'h-24 w-24'
      : effectiveSize === 'large'
        ? 'h-24 w-24 sm:h-32 sm:w-32'
        : 'w-full aspect-square';
  const { isZh, t } = useLanguage();
  const [manifest, setManifest] = useState<DictArtManifest | null>(() => getCachedArtManifest());
  const [zoomed, setZoomed] = useState(false);
  const [inView, setInView] = useState(() => effectiveSize !== 'full' || typeof IntersectionObserver === 'undefined');
  const containerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!manifest) {
      void loadArtManifest().then((m) => {
        if (m) setManifest(m);
      });
    }
  }, [manifest]);

  const exactOverrideKey = `${String(zh || '').trim()}|${String(en || '').trim().toLowerCase()}`;
  const overrideUrl = EXACT_OVERRIDES[exactOverrideKey];
  const conceptKey = normalizeConceptKey(en, zh);
  const artHit = conceptKey && manifest?.map ? manifest.map[conceptKey] : undefined;
  const hasArt = Boolean(overrideUrl || artHit);

  // Defer downloading 4K sprite sheets until the illustration card scrolls near the viewport.
  // Must re-run when hasArt flips true (e.g. manifest cached before async dictShard arrives).
  useEffect(() => {
    if (inView || !hasArt || typeof IntersectionObserver === 'undefined') return;
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { root: null, rootMargin: '280px 0px', threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [inView, hasArt]);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [zoomed]);

  const openZoom = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setInView(true);
    setZoomed(true);
  };

  const closeZoom = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setZoomed(false);
  };

  const caption = isZh ? zh || en || '—' : en || zh || '—';
  const srcMeta = DICT_SOURCE_MAP[source] || DICT_SOURCE_MAP.tpk;
  const srcDisplayName = isZh ? srcMeta.nameZh : srcMeta.name;

  const renderLightbox = (artNode: React.ReactNode) => {
    if (!zoomed || typeof document === 'undefined') return null;
    return createPortal(
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        onClick={closeZoom}
        role="dialog"
        aria-modal="true"
        aria-label={`${srcDisplayName} ${num} ${caption}`}
      >
        <div
          className="animate-tab-enter relative w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-2xl sm:max-w-[500px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#FAF8F4] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <img src={srcMeta.logo} alt={srcDisplayName} className="h-6 w-6 rounded object-contain" />
              <span className="text-[15px] font-extrabold text-[#111827] sm:text-base">{srcDisplayName}</span>
              <span className="font-mono-num rounded-md bg-[#0F1218] px-2.5 py-0.5 text-sm font-extrabold text-[#E6B958]">
                {num}
              </span>
            </div>
            <button
              type="button"
              onClick={closeZoom}
              className="btn-tactile flex h-9 w-9 items-center justify-center rounded-full bg-[#EFECE4] text-[#111827] transition hover:bg-[#E5DFD2]"
              aria-label={t('Close preview', '关闭放大预览')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="bg-[#FAF6EC] p-3.5 sm:p-4">
            <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-[#E6DCC6] shadow-md">
              {artNode}
            </div>
          </div>

          <div className="border-t border-[#EFECE4] bg-white px-5 py-4 text-center">
            <div className="text-[18px] leading-relaxed font-bold tracking-wide text-[#111827] break-words sm:text-xl">
              {caption}
            </div>
            <p className="mt-1.5 text-xs font-medium text-[#6B7280]">
              {t('Tap outside or × to close', '点击空白处或右上角 × 关闭')}
            </p>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  if (overrideUrl) {
    return (
      <>
        <button
          ref={containerRef}
          type="button"
          onClick={openZoom}
          className={`group btn-tactile relative block cursor-zoom-in overflow-hidden rounded-xl border border-[#E6DCC6] bg-[#FAF6EC] shadow-sm ring-1 ring-[#C89B3C]/20 focus:ring-2 focus:ring-[#C89B3C] focus:outline-none ${sizeCls}`}
          aria-label={t(`Enlarge ${num} ${caption}`, `点击放大 ${num} ${caption}`)}
        >
          <img
            src={overrideUrl}
            alt={`${num} ${en} ${zh}`.trim()}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white opacity-75 backdrop-blur-2xs transition group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </button>
        {renderLightbox(
          <img src={overrideUrl} alt={`${num} ${en} ${zh}`.trim()} className="h-full w-full object-cover" />
        )}
      </>
    );
  }

  if (artHit) {
    const [sheetId, slot, grid = 2] = artHit;
    const crop = manifest?.crops?.[`${sheetId}:${slot}`];
    const bgStyle = getBgStyleForSheet(sheetId, slot, grid, crop);
    return (
      <>
        <button
          ref={containerRef}
          type="button"
          onClick={openZoom}
          className={`group btn-tactile relative block cursor-zoom-in overflow-hidden rounded-xl border border-[#E6DCC6] bg-[#FAF6EC] shadow-sm ring-1 ring-[#C89B3C]/20 focus:ring-2 focus:ring-[#C89B3C] focus:outline-none ${sizeCls}`}
          aria-label={t(`Enlarge ${num} ${caption}`, `点击放大 ${num} ${caption}`)}
        >
          {inView ? (
            <div className="h-full w-full transition-transform duration-300 group-hover:scale-105" style={bgStyle} />
          ) : (
            <div className="h-full w-full animate-pulse bg-[#F3EAD3]/70" />
          )}
          <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white opacity-75 backdrop-blur-2xs transition group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </button>
        {renderLightbox(<div className="h-full w-full" style={bgStyle} />)}
      </>
    );
  }

  const theme = SOURCE_ACCENT[source] || SOURCE_ACCENT.tpk;
  const sealChar = (zh || '').replace(/[^\u4e00-\u9fff]/g, '').slice(0, 1) || num.slice(-1);

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${theme.bg} ring-1 ${theme.ring} ${sizeCls}`}
      aria-label={`${num} ${en} ${zh}`.trim()}
    >
      <div className="pointer-events-none absolute -top-3 -right-3 h-12 w-12 rounded-full bg-white/50 blur-md" />
      <div className="pointer-events-none absolute -bottom-3 -left-3 h-10 w-10 rounded-full bg-[#C89B3C]/10 blur-md" />

      <Sparkles className={`${effectiveSize !== 'full' ? 'h-10 w-10' : 'h-14 w-14'} ${theme.icon} drop-shadow-2xs`} strokeWidth={1.65} />

      <span
        className={`absolute right-2 bottom-2 rounded-md px-2 py-0.5 text-xs leading-none font-bold shadow-2xs ${theme.stamp}`}
      >
        {sealChar}
      </span>
    </div>
  );
};
