import type { DictSourceKey, OperatorCode } from '../types/lottery';

export interface CanonicalOperatorMeta {
  code: OperatorCode;
  label: string;
  labelZh: string;
  shortEn: string;
  shortZh: string;
  logo: string;
  dotColor: string;
  headerBg: string;
  headerText: string;
  defaultChecked: boolean;
  specialCount: 10 | 13;
  hasJackpot4D: boolean;
}

export const OPERATORS: CanonicalOperatorMeta[] = [
  {
    code: 'M',
    label: 'Magnum 4D',
    labelZh: '万能 4D',
    shortEn: 'Magnum',
    shortZh: '万能',
    logo: '/images/logo_magnum.gif',
    dotColor: 'bg-[#FACC15]',
    headerBg: 'bg-[#FACC15]',
    headerText: 'text-[#111827]',
    defaultChecked: true,
    specialCount: 13,
    hasJackpot4D: true
  },
  {
    code: 'D',
    label: 'Damacai 1+3D',
    labelZh: '大马彩 1+3D',
    shortEn: 'Damacai',
    shortZh: '大马彩',
    logo: '/images/logo_damacai.gif',
    dotColor: 'bg-[#14247B]',
    headerBg: 'bg-[#14247B]',
    headerText: 'text-white',
    defaultChecked: true,
    specialCount: 10,
    hasJackpot4D: true
  },
  {
    code: 'T',
    label: 'SportsToto 4D',
    labelZh: '多多博彩 4D',
    shortEn: 'SportsToto',
    shortZh: '多多',
    logo: '/images/logo_toto.gif',
    dotColor: 'bg-[#B91C1C]',
    headerBg: 'bg-[#B91C1C]',
    headerText: 'text-white',
    defaultChecked: true,
    specialCount: 13,
    hasJackpot4D: true
  },
  {
    code: 'G',
    label: 'Grand Dragon 4D',
    labelZh: '豪龙 4D',
    shortEn: 'Grand Dragon',
    shortZh: '豪龙',
    logo: '/images/logo_gdlotto.jpg',
    dotColor: 'bg-[#DC2626]',
    headerBg: 'bg-[#DC2626]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 13,
    hasJackpot4D: false
  },
  {
    code: 'N',
    label: 'Nine Lotto',
    labelZh: 'Nine Lotto',
    shortEn: 'Nine Lotto',
    shortZh: '9Lotto',
    logo: '/images/logo_9lotto.jpg',
    dotColor: 'bg-[#B43B0F]',
    headerBg: 'bg-[#B43B0F]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 13,
    hasJackpot4D: false
  },
  {
    code: 'P',
    label: 'Perdana 4D',
    labelZh: 'Perdana 4D',
    shortEn: 'Perdana 4D',
    shortZh: 'Perdana',
    logo: '/images/logo_perdana.jpg',
    dotColor: 'bg-[#1D4ED8]',
    headerBg: 'bg-[#1D4ED8]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 13,
    hasJackpot4D: false
  },
  {
    code: 'H',
    label: 'Lucky Hari Hari 4D',
    labelZh: '天天好运 4D',
    shortEn: 'Hari Hari',
    shortZh: '天天好运',
    logo: '/images/logo_harihari.jpg',
    dotColor: 'bg-[#0F766E]',
    headerBg: 'bg-[#0F766E]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 13,
    hasJackpot4D: false
  },
  {
    code: 'K',
    label: 'Sandakan STC 4D',
    labelZh: '山打根 STC 4D',
    shortEn: 'STC 4D',
    shortZh: '山打根',
    logo: '/images/logo_stc4d.gif',
    dotColor: 'bg-[#F59E0B]',
    headerBg: 'bg-[#F59E0B]',
    headerText: 'text-[#111827]',
    defaultChecked: false,
    specialCount: 13,
    hasJackpot4D: false
  },
  {
    code: 'B',
    label: 'Sabah 88 4D',
    labelZh: '沙巴 88 4D',
    shortEn: 'Sabah 88',
    shortZh: '沙巴88',
    logo: '/images/logo_sabah88.gif',
    dotColor: 'bg-[#2563EB]',
    headerBg: 'bg-[#2563EB]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 13,
    hasJackpot4D: false
  },
  {
    code: 'W',
    label: 'Sarawak CashSweep',
    labelZh: '砂劳越大万',
    shortEn: 'CashSweep',
    shortZh: '砂劳越',
    logo: '/images/logo_cashsweep.gif',
    dotColor: 'bg-[#15803D]',
    headerBg: 'bg-[#15803D]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 10,
    hasJackpot4D: false
  },
  {
    code: 'S',
    label: 'Singapore 4D',
    labelZh: '新加坡 4D',
    shortEn: 'Singapore',
    shortZh: '新加坡',
    logo: '/images/logo_sg4d.gif',
    dotColor: 'bg-[#0284C7]',
    headerBg: 'bg-[#0284C7]',
    headerText: 'text-white',
    defaultChecked: false,
    specialCount: 10,
    hasJackpot4D: false
  }
];

export const WEST_MY_OPS: OperatorCode[] = ['M', 'D', 'T'];
export const ALL_OP_CODES: OperatorCode[] = OPERATORS.map((o) => o.code);
export const OP_META_MAP: Record<OperatorCode, CanonicalOperatorMeta> = Object.fromEntries(
  OPERATORS.map((o) => [o.code, o])
) as Record<OperatorCode, CanonicalOperatorMeta>;

export interface DictSourceMeta {
  key: DictSourceKey;
  name: string;
  nameZh: string;
  shortEn: string;
  titleEn: string;
  titleZh: string;
  dot: string;
  logo: string;
}

export const DICT_SOURCES: DictSourceMeta[] = [
  {
    key: 'magnum',
    name: 'Magnum',
    nameZh: '万能',
    shortEn: 'Magnum',
    titleEn: 'Magnum 4D Dictionary',
    titleZh: '万能万字图',
    dot: 'bg-[#FACC15]',
    logo: '/images/logo_magnum.gif'
  },
  {
    key: 'sportstoto',
    name: 'SportsToto',
    nameZh: '多多',
    shortEn: 'Toto',
    titleEn: 'SportsToto 4D Dictionary',
    titleZh: '多多万字图',
    dot: 'bg-[#B91C1C]',
    logo: '/images/logo_toto.gif'
  },
  {
    key: 'damacai',
    name: 'Damacai',
    nameZh: '大马彩',
    shortEn: 'Damacai',
    titleEn: 'Damacai 4D Dictionary',
    titleZh: '大马彩万字图',
    dot: 'bg-[#14247B]',
    logo: '/images/logo_damacai.gif'
  },
  {
    key: 'tpk',
    name: 'Tua Pek Kong 3D',
    nameZh: '大伯公 3D',
    shortEn: 'TPK 3D',
    titleEn: 'Tua Pek Kong 3D Dictionary',
    titleZh: '大伯公 3D 万字图',
    dot: 'bg-[#C89B3C]',
    logo: '/images/tpk.jpg'
  }
];

export const DICT_SOURCE_MAP: Record<DictSourceKey, DictSourceMeta> = Object.fromEntries(
  DICT_SOURCES.map((s) => [s.key, s])
) as Record<DictSourceKey, DictSourceMeta>;

const ZODIAC_ZH: Record<string, string> = {
  RAT: '鼠',
  MOUSE: '鼠',
  OX: '牛',
  COW: '牛',
  BULL: '牛',
  TIGER: '虎',
  RABBIT: '兔',
  HARE: '兔',
  DRAGON: '龙',
  SNAKE: '蛇',
  HORSE: '马',
  GOAT: '羊',
  SHEEP: '羊',
  RAM: '羊',
  MONKEY: '猴',
  ROOSTER: '鸡',
  CHICKEN: '鸡',
  COCK: '鸡',
  DOG: '狗',
  PIG: '猪',
  BOAR: '猪'
};

export function localizeZodiac(raw?: string, isZh = false): string {
  if (!raw) return '----';
  const trimmed = raw.trim();
  if (!isZh || !trimmed || trimmed === '----' || trimmed === '---') return trimmed || '----';
  return ZODIAC_ZH[trimmed.toUpperCase()] || trimmed;
}
