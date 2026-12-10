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
  '李|surname li': '/images/dict-overrides/char-li.webp'
};

export function getExactDictOverride(zh = '', en = ''): string | undefined {
  const key = `${String(zh || '').trim()}|${String(en || '').trim().toLowerCase()}`;
  return DICT_EXACT_OVERRIDES[key];
}
