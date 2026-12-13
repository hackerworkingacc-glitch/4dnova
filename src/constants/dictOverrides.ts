/**
 * Exact `zh|en(lowercase)` artwork overrides that disambiguate polysemous
 * Chinese entries (e.g. `持` Hold vs Maintain, `面` Surface vs Happy Face,
 * `傅` Fu vs Instructor), replace defective AI generations (e.g. 6420), and
 * supply traditional Chinese character seal plaques for pure surname entries.
 */
export const DICT_EXACT_OVERRIDES: Record<string, string> = {
  '金条|gold bar': '/images/dict-overrides/gold-bar-single.webp',
  '持|maintain': '/images/dict-overrides/maintain.webp',
  '傅|instructor': '/images/dict-overrides/instructor.webp',
  '傅|fu': '/images/dict-overrides/char-fu.webp',
  '面|happy face': '/images/dict-overrides/happy-face.webp',
  '面|surface': '/images/dict-overrides/surface.webp',
  '打补针|tonic injection': '/images/dict-overrides/tonic-injection.webp',

  // Pure Chinese surname plaques (matches original Wan Zi Shu character format)
  '棠|tang (surname)': '/images/dict-overrides/char-tang.webp',
  '洛|luo (surname)': '/images/dict-overrides/char-luo.webp',
  '杜|du (surname)': '/images/dict-overrides/char-du.webp',
  '锺|clock / zhong (surname)': '/images/dict-overrides/char-zhong.webp',
  '锺|clock / zhong (chinese surname)': '/images/dict-overrides/char-zhong.webp',
  '罗|luo (surname)': '/images/dict-overrides/char-luo2.webp',
  '艾|ai (surname)': '/images/dict-overrides/char-ai.webp',
  '趙|zhao (surname)': '/images/dict-overrides/char-zhao.webp',
  '趙|zhao (chinese surname)': '/images/dict-overrides/char-zhao.webp',
  '魏|wei (surname)': '/images/dict-overrides/char-wei.webp',
  '秦|qin (surname)': '/images/dict-overrides/char-qin.webp',
  '陈|chan (surname)': '/images/dict-overrides/char-chen.webp',
  '陈|chan (chinese surname)': '/images/dict-overrides/char-chen.webp',
  '荀|xun (surname)': '/images/dict-overrides/char-xun.webp',
  '嵇|ji (surname)': '/images/dict-overrides/char-ji.webp',
  '嵇|surname ji': '/images/dict-overrides/char-ji.webp',
  '阮|ruan (surname)': '/images/dict-overrides/char-ruan.webp',
  '吕|surname lu': '/images/dict-overrides/char-lu.webp',
  '李|surname li': '/images/dict-overrides/char-li.webp',

  // 2026-12-13 Batch — Character & term plaques
  '如|as': '/images/dict-overrides/char-ru.webp',
  '之|the': '/images/dict-overrides/char-zhi.webp',
  '竟|actually': '/images/dict-overrides/char-jing.webp',
  '以|with': '/images/dict-overrides/char-yi.webp',
  '而|moreover': '/images/dict-overrides/char-er.webp',
  '训|train': '/images/dict-overrides/char-xun-train.webp',
  '训|order': '/images/dict-overrides/char-xun-train.webp',
  '猶|jew': '/images/dict-overrides/char-you-trad.webp',
  '犹|similarity': '/images/dict-overrides/char-you.webp',
  '犹|still': '/images/dict-overrides/char-you.webp',
  '同|with': '/images/dict-overrides/char-tong.webp',
  '廉|incorrupt': '/images/dict-overrides/char-lian.webp',
  '廉|decent': '/images/dict-overrides/char-lian.webp',
  '沛|copious': '/images/dict-overrides/char-pei.webp',
  '非|non-': '/images/dict-overrides/char-fei.webp',
  '薄|thin': '/images/dict-overrides/char-bo.webp',
  '飞|fly': '/images/dict-overrides/char-fei-fly.webp',

  // 2026-12-13 Batch — Disambiguated & regenerated Nanyang illustrations
  '强奸|rape': '/images/dict-overrides/police-report-distress.webp',
  '叔|uncle': '/images/dict-overrides/uncle-young.webp',
  '叔|young uncle': '/images/dict-overrides/uncle-young.webp',
  '沛|abundant': '/images/dict-overrides/pei-abundant-strength.webp',
  '急救|cpr (first aid)': '/images/dict-overrides/cpr-first-aid.webp',
  '无比膏|"mopiko" ointment': '/images/dict-overrides/mopiko-ointment.webp',
  '无比膏|mopiko': '/images/dict-overrides/mopiko-ointment.webp',
  '无比膏|mosquito cream': '/images/dict-overrides/mopiko-ointment.webp',
  '摇珠|sway the beads': '/images/dict-overrides/lottery-ball-draw.webp',
  '摇珠|drawing of numbers using balls': '/images/dict-overrides/lottery-ball-draw.webp',
  '国阵|barisan nasional': '/images/dict-overrides/barisan-nasional.webp',
  '国阵|barisan national': '/images/dict-overrides/barisan-nasional.webp',
  '丢失钱|lost or misplaced money': '/images/dict-overrides/lost-money.webp',
  '寒冷|cold': '/images/dict-overrides/cold-weather.webp',
  '寒|cold': '/images/dict-overrides/cold-weather.webp',
  '寒|cold weather': '/images/dict-overrides/cold-weather.webp',
  '赏月|moon sighting': '/images/dict-overrides/moon-sighting.webp',
  '赏月|appreciating the moon': '/images/dict-overrides/moon-sighting.webp',
  '赏月|watch the moon': '/images/dict-overrides/moon-sighting.webp',
  '赏月|admiring the moon': '/images/dict-overrides/moon-sighting.webp',
  '飞|bird flying': '/images/dict-overrides/bird-flying.webp',
  '丙|third': '/images/dict-overrides/third-position.webp',
  '丙|third position': '/images/dict-overrides/third-position.webp',
  '甲|first': '/images/dict-overrides/first-position.webp',
  '甲|first position': '/images/dict-overrides/first-position.webp',
  '律|law': '/images/dict-overrides/law-justice.webp',
  '律|law book': '/images/dict-overrides/law-justice.webp',
  '肆|store': '/images/dict-overrides/store-shophouse.webp',
  'G点|g-spot': '/images/dict-overrides/g-spot.webp'
};

export function getExactDictOverride(zh = '', en = ''): string | undefined {
  const key = `${String(zh || '').trim()}|${String(en || '').trim().toLowerCase()}`;
  return DICT_EXACT_OVERRIDES[key];
}
