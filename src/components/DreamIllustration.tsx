import React, { useEffect, useState } from 'react';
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
  Compass
} from 'lucide-react';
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

export const DreamIllustration: React.FC<DreamIllustrationProps> = ({
  en = '',
  zh = '',
  num,
  source,
  compact = false
}) => {
  const [manifest, setManifest] = useState<DictArtManifest | null>(manifestCache);

  useEffect(() => {
    if (!manifest) {
      void loadArtManifest().then((m) => {
        if (m) setManifest(m);
      });
    }
  }, [manifest]);

  const exactOverrideKey = `${String(zh || '').trim()}|${String(en || '').trim().toLowerCase()}`;
  const overrideUrl = EXACT_OVERRIDES[exactOverrideKey];
  if (overrideUrl) {
    const sizeCls = compact ? 'h-24 w-24' : 'w-full aspect-square';
    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-[#E6DCC6] bg-[#FAF6EC] shadow-sm ring-1 ring-[#C89B3C]/20 ${sizeCls}`}
        role="img"
        aria-label={`${num} ${en} ${zh}`.trim()}
      >
        <img
          src={overrideUrl}
          alt={`${num} ${en} ${zh}`.trim()}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
        />
      </div>
    );
  }

  const conceptKey = normalizeConceptKey(en, zh);
  const artHit = conceptKey && manifest?.map ? manifest.map[conceptKey] : undefined;

  if (artHit) {
    const [sheetId, slot, grid = 2] = artHit;
    const crop = manifest?.crops?.[`${sheetId}:${slot}`];
    const sizeCls = compact ? 'h-24 w-24' : 'w-full aspect-square';
    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-[#E6DCC6] bg-[#FAF6EC] shadow-sm ring-1 ring-[#C89B3C]/20 ${sizeCls}`}
        role="img"
        aria-label={`${num} ${en} ${zh}`.trim()}
      >
        <div
          className="h-full w-full transition-transform duration-300 hover:scale-105"
          style={getBgStyleForSheet(sheetId, slot, grid, crop)}
        />
      </div>
    );
  }

  const Icon = pickIcon(`${en} ${zh}`);
  const theme = SOURCE_ACCENT[source] || SOURCE_ACCENT.tpk;
  const sealChar = (zh || '').replace(/[^\u4e00-\u9fff]/g, '').slice(0, 1) || num.slice(-1);

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${theme.bg} ring-1 ${theme.ring} ${
        compact ? 'h-20 w-20' : 'h-28 w-28'
      }`}
      aria-label={`${num} ${en} ${zh}`.trim()}
    >
      <div className="pointer-events-none absolute -top-3 -right-3 h-12 w-12 rounded-full bg-white/50 blur-md" />
      <div className="pointer-events-none absolute -bottom-3 -left-3 h-10 w-10 rounded-full bg-[#C89B3C]/10 blur-md" />

      <Icon className={`${compact ? 'h-8 w-8' : 'h-11 w-11'} ${theme.icon} drop-shadow-2xs`} strokeWidth={1.75} />

      <span
        className={`absolute right-1.5 bottom-1.5 rounded-md px-1.5 py-0.5 text-[10px] leading-none font-bold shadow-2xs ${theme.stamp}`}
      >
        {sealChar}
      </span>
    </div>
  );
};
