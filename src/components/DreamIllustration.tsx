import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Car,
  Plane,
  Ship,
  Home,
  Coins,
  Crown,
  Flame,
  Droplets,
  CloudRain,
  Sun,
  Moon,
  TreePine,
  Flower2,
  Fish,
  Bird,
  Bug,
  Cat,
  Dog,
  Utensils,
  Coffee,
  Wine,
  Sword,
  Scissors,
  Watch,
  Smartphone,
  BookOpen,
  Music,
  Heart,
  Users,
  Shield,
  Shirt,
  Gem,
  Mountain,
  Compass,
  ZoomIn,
  X
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { DictSourceKey } from '../types/lottery';

interface DreamIllustrationProps {
  en?: string;
  zh?: string;
  num: string;
  source: DictSourceKey;
  compact?: boolean;
}

interface DictArtManifest {
  version: number;
  sheetsCount: number;
  covered: number;
  // [sheetId, slot] for 2x2 quad, or [sheetId, slot, 4] for 4x4 16-panel sheet
  map: Record<string, [string, number] | [string, number, number]>;
  // Optional pixel-exact crop boxes keyed by `${sheetId}:${slot}` -> [cx_10k, cy_10k, size_10k]
  crops?: Record<string, [number, number, number]>;
}

let manifestCache: DictArtManifest | null = null;
let manifestPromise: Promise<DictArtManifest | null> | null = null;

function loadArtManifest(): Promise<DictArtManifest | null> {
  if (manifestCache) return Promise.resolve(manifestCache);
  if (!manifestPromise) {
    manifestPromise = fetch('/data/dict-art-manifest.json?v=4', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: DictArtManifest | null) => {
        if (data && data.map) manifestCache = data;
        return manifestCache;
      })
      .catch(() => null);
  }
  return manifestPromise;
}

function normalizeConceptKey(en = '', zh = ''): string {
  const cleanZh = String(zh || '').trim().replace(/\s+/g, '');
  if (cleanZh && cleanZh !== '—' && cleanZh !== '-') return `zh:${cleanZh}`;
  const cleanEn = String(en || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanEn && cleanEn !== '—' && cleanEn !== '-') return `en:${cleanEn}`;
  return '';
}

// Exact crop positions (trims ~1.5% on each side so gridlines never peek into the card!)
const SLOT_BG_2X2: Record<number, string> = {
  0: '1% 1%',
  1: '99% 1%',
  2: '1% 99%',
  3: '99% 99%'
};

// For 4x4 sheet with backgroundSize 414% 414%: cell centers cleanly trimmed inside 25%/50%/75% gridlines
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

function pickIcon(text: string) {
  const s = text.toLowerCase();
  if (/car|bus|truck|taxi|lorry|motor|bike|train|wheel|车|驾/.test(s)) return Car;
  if (/plane|flight|airport|rocket|fly|机|飞/.test(s)) return Plane;
  if (/boat|ship|ferry|sail|anchor|船|舟/.test(s)) return Ship;
  if (/house|home|building|hotel|temple|palace|door|bridge|屋|房|楼|庙|桥|门/.test(s)) return Home;
  if (/money|coin|bank|cash|dollar|rich|wealth|lottery|钱|财|银|币/.test(s)) return Coins;
  if (/gold|diamond|ring|jewel|pearl|treasure|金|钻|宝|戒|玉/.test(s)) return Gem;
  if (/king|queen|emperor|prince|crown|dragon|phoenix|王|帝|皇|龙|凤/.test(s)) return Crown;
  if (/fire|burn|candle|lamp|light|explosion|火|灯|烛|燃/.test(s)) return Flame;
  if (/rain|storm|thunder|typhoon|雨|雷|暴/.test(s)) return CloudRain;
  if (/water|river|sea|ocean|swim|well|bath|水|河|海|游|洗/.test(s)) return Droplets;
  if (/sun|day|dawn|bright|日|阳|晴/.test(s)) return Sun;
  if (/moon|night|star|sky|月|星|夜/.test(s)) return Moon;
  if (/mountain|hill|forest|island|山|峰|岛/.test(s)) return Mountain;
  if (/tree|wood|bamboo|leaf|树|木|竹|林/.test(s)) return TreePine;
  if (/flower|rose|lotus|fruit|apple|durian|mango|花|果|莲/.test(s)) return Flower2;
  if (/fish|shrimp|crab|lobster|prawn|shark|whale|arowana|鱼|虾|蟹/.test(s)) return Fish;
  if (/bird|chicken|duck|eagle|owl|pigeon|rooster|swan|鸟|鸡|鸭|鹅|鹰|鸽/.test(s)) return Bird;
  if (/insect|ant|bee|butterfly|spider|worm|mosquito|虫|蚁|蜂|蝶/.test(s)) return Bug;
  if (/cat|tiger|lion|leopard|panther|猫|虎|狮|豹/.test(s)) return Cat;
  if (/dog|wolf|fox|puppy|狗|犬|狼|狐/.test(s)) return Dog;
  if (/knife|cutter|scissor|axe|剪|裁/.test(s)) return Scissors;
  if (/sword|gun|spear|arrow|weapon|war|soldier|刀|剑|枪|炮|战|兵/.test(s)) return Sword;
  if (/watch|clock|time|表|钟/.test(s)) return Watch;
  if (/phone|computer|tv|radio|camera|电|话|视|机/.test(s)) return Smartphone;
  if (/book|pen|letter|school|exam|paper|书|笔|纸|学|考/.test(s)) return BookOpen;
  if (/music|song|dance|drum|piano|guitar|歌|舞|鼓|琴|乐/.test(s)) return Music;
  if (/wine|beer|cocktail|drink|alcohol|酒|饮/.test(s)) return Wine;
  if (/tea|coffee|cup|茶|咖|杯/.test(s)) return Coffee;
  if (/food|rice|eat|noodle|cake|meat|egg|bread|soup|饭|菜|肉|蛋|面|吃|饼|汤/.test(s)) return Utensils;
  if (/love|wedding|marry|kiss|heart|婚|爱|亲|心/.test(s)) return Heart;
  if (/police|guard|army|judge|doctor|警|官|医|护/.test(s)) return Shield;
  if (/hat|clothes|shirt|shoe|dress|coat|umbrella|帽|衣|鞋|裤|裙|伞/.test(s)) return Shirt;
  if (/man|woman|baby|child|family|friend|mother|father|ghost|god|人|男|女|老|少|父|母|子|鬼|神|佛/.test(s)) return Users;
  if (/compass|map|road|travel|路|行|游/.test(s)) return Compass;
  return Sparkles;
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

// Dedicated singular/disambiguated artwork overrides keyed by `${zh}|${en.toLowerCase()}`
const EXACT_OVERRIDES: Record<string, string> = {
  '金条|gold bar': '/images/dict-overrides/gold-bar-single.webp'
};

const SOURCE_META: Record<DictSourceKey, { name: string; logo: string }> = {
  magnum: { name: 'Magnum', logo: '/images/logo_magnum.gif' },
  sportstoto: { name: 'Toto', logo: '/images/logo_toto.gif' },
  damacai: { name: 'Damacai', logo: '/images/logo_damacai.gif' },
  tpk: { name: '大伯公 3D', logo: '/images/tpk.jpg' }
};

export const DreamIllustration: React.FC<DreamIllustrationProps> = ({
  en = '',
  zh = '',
  num,
  source,
  compact = false
}) => {
  const { isZh, t } = useLanguage();
  const [manifest, setManifest] = useState<DictArtManifest | null>(manifestCache);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!manifest) {
      void loadArtManifest().then((m) => {
        if (m) setManifest(m);
      });
    }
  }, [manifest]);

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
  const srcMeta = SOURCE_META[source] || SOURCE_META.tpk;

  const renderLightbox = (artNode: React.ReactNode) => {
    if (!zoomed || typeof document === 'undefined') return null;
    return createPortal(
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        onClick={closeZoom}
        role="dialog"
        aria-modal="true"
        aria-label={`${srcMeta.name} ${num} ${caption}`}
      >
        <div
          className="animate-tab-enter relative w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-2xl sm:max-w-[500px]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#FAF8F4] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <img src={srcMeta.logo} alt={srcMeta.name} className="h-6 w-6 rounded object-contain" />
              <span className="text-base font-extrabold text-[#111827]">{srcMeta.name}</span>
              <span className="font-mono-num rounded-md bg-[#0F1218] px-2.5 py-0.5 text-base font-extrabold text-[#E6B958]">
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

          {/* Enlarged Artwork */}
          <div className="bg-[#FAF6EC] p-3.5 sm:p-4">
            <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-[#E6DCC6] shadow-md">
              {artNode}
            </div>
          </div>

          {/* Large Readable Caption */}
          <div className="border-t border-[#EFECE4] bg-white px-5 py-4 text-center">
            <div className="text-xl leading-relaxed font-bold tracking-wide text-[#111827] break-words sm:text-2xl">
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

  const exactOverrideKey = `${String(zh || '').trim()}|${String(en || '').trim().toLowerCase()}`;
  const overrideUrl = EXACT_OVERRIDES[exactOverrideKey];
  if (overrideUrl) {
    const sizeCls = compact ? 'h-24 w-24' : 'w-full aspect-square';
    return (
      <>
        <button
          type="button"
          onClick={openZoom}
          className={`group btn-tactile relative block cursor-zoom-in overflow-hidden rounded-xl border border-[#E6DCC6] bg-[#FAF6EC] shadow-sm ring-1 ring-[#C89B3C]/20 focus:ring-2 focus:ring-[#C89B3C] focus:outline-none ${sizeCls}`}
          aria-label={t(`Enlarge ${num} ${caption}`, `点击放大 ${num} ${caption}`)}
        >
          <img
            src={overrideUrl}
            alt={`${num} ${en} ${zh}`.trim()}
            loading="lazy"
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

  const conceptKey = normalizeConceptKey(en, zh);
  const artHit = conceptKey && manifest?.map ? manifest.map[conceptKey] : undefined;

  if (artHit) {
    const [sheetId, slot, grid = 2] = artHit;
    const crop = manifest?.crops?.[`${sheetId}:${slot}`];
    const bgStyle = getBgStyleForSheet(sheetId, slot, grid, crop);
    const sizeCls = compact ? 'h-24 w-24' : 'w-full aspect-square';
    return (
      <>
        <button
          type="button"
          onClick={openZoom}
          className={`group btn-tactile relative block cursor-zoom-in overflow-hidden rounded-xl border border-[#E6DCC6] bg-[#FAF6EC] shadow-sm ring-1 ring-[#C89B3C]/20 focus:ring-2 focus:ring-[#C89B3C] focus:outline-none ${sizeCls}`}
          aria-label={t(`Enlarge ${num} ${caption}`, `点击放大 ${num} ${caption}`)}
        >
          <div className="h-full w-full transition-transform duration-300 group-hover:scale-105" style={bgStyle} />
          <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white opacity-75 backdrop-blur-2xs transition group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </button>
        {renderLightbox(<div className="h-full w-full" style={bgStyle} />)}
      </>
    );
  }

  const Icon = pickIcon(`${en} ${zh}`);
  const theme = SOURCE_ACCENT[source] || SOURCE_ACCENT.tpk;
  const sealChar = (zh || '').replace(/[^\u4e00-\u9fff]/g, '').slice(0, 1) || num.slice(-1);

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${theme.bg} ring-1 ${theme.ring} ${
        compact ? 'h-24 w-24' : 'w-full aspect-square'
      }`}
      aria-label={`${num} ${en} ${zh}`.trim()}
    >
      <div className="pointer-events-none absolute -top-3 -right-3 h-12 w-12 rounded-full bg-white/50 blur-md" />
      <div className="pointer-events-none absolute -bottom-3 -left-3 h-10 w-10 rounded-full bg-[#C89B3C]/10 blur-md" />

      <Icon className={`${compact ? 'h-9 w-9' : 'h-14 w-14'} ${theme.icon} drop-shadow-2xs`} strokeWidth={1.65} />

      <span
        className={`absolute right-2 bottom-2 rounded-md px-2 py-0.5 text-xs leading-none font-bold shadow-2xs ${theme.stamp}`}
      >
        {sealChar}
      </span>
    </div>
  );
};
