import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { DICT_EXACT_OVERRIDES, getExactDictOverride } from '../src/constants/dictOverrides.ts';

const require = createRequire(import.meta.url);
const fnOverrides = require('../functions/dictOverrides.js');

describe('dictOverrides parity & asset integrity', () => {
  it('resolves distinct overrides for polysemous flagged numbers 6402, 6339, 6419, 6420, 6316', () => {
    assert.equal(getExactDictOverride('持', 'Maintain'), '/images/dict-overrides/maintain.webp');
    assert.equal(getExactDictOverride('持', 'Hold'), undefined);

    assert.equal(getExactDictOverride('傅', 'Fu'), '/images/dict-overrides/char-fu.webp');
    assert.equal(getExactDictOverride('傅', 'Instructor'), '/images/dict-overrides/instructor.webp');

    assert.equal(getExactDictOverride('面', 'Surface'), '/images/dict-overrides/surface.webp');
    assert.equal(getExactDictOverride('面', 'Happy Face'), '/images/dict-overrides/happy-face.webp');

    assert.equal(getExactDictOverride('洛', 'Luo (surname)'), '/images/dict-overrides/char-luo.webp');
    assert.equal(getExactDictOverride('打补针', 'Tonic Injection'), '/images/dict-overrides/tonic-injection.webp');
    assert.equal(getExactDictOverride('棠', 'Tang (surname)'), '/images/dict-overrides/char-tang.webp');
  });

  it('resolves 2026-12-13 disambiguated & regenerated entries accurately', () => {
    assert.equal(getExactDictOverride('如', 'As'), '/images/dict-overrides/char-ru.webp');
    assert.equal(getExactDictOverride('训', 'Train'), '/images/dict-overrides/char-xun-train.webp');
    assert.equal(getExactDictOverride('训', 'Order'), '/images/dict-overrides/char-xun-train.webp');
    assert.equal(getExactDictOverride('猶', 'Jew'), '/images/dict-overrides/char-you-trad.webp');
    assert.equal(getExactDictOverride('犹', 'Similarity'), '/images/dict-overrides/char-you.webp');
    assert.equal(getExactDictOverride('伯', 'Uncle'), undefined);
    assert.equal(getExactDictOverride('叔', 'Uncle'), '/images/dict-overrides/uncle-young.webp');
    assert.equal(getExactDictOverride('叔', 'Young Uncle'), '/images/dict-overrides/uncle-young.webp');
    assert.equal(getExactDictOverride('沛', 'Copious'), '/images/dict-overrides/char-pei.webp');
    assert.equal(getExactDictOverride('沛', 'Abundant'), '/images/dict-overrides/pei-abundant-strength.webp');
    assert.equal(getExactDictOverride('急救', 'CPR (First Aid)'), '/images/dict-overrides/cpr-first-aid.webp');
    assert.equal(getExactDictOverride('无比膏', '"Mopiko" Ointment'), '/images/dict-overrides/mopiko-ointment.webp');
    assert.equal(getExactDictOverride('无比膏', 'Mopiko'), '/images/dict-overrides/mopiko-ointment.webp');
    assert.equal(getExactDictOverride('无比膏', 'Mosquito Cream'), '/images/dict-overrides/mopiko-ointment.webp');
    assert.equal(getExactDictOverride('摇珠', 'Sway The Beads'), '/images/dict-overrides/lottery-ball-draw.webp');
    assert.equal(getExactDictOverride('国阵', 'Barisan Nasional'), '/images/dict-overrides/barisan-nasional.webp');
    assert.equal(getExactDictOverride('丢失钱', 'Lost Or Misplaced Money'), '/images/dict-overrides/lost-money.webp');
    assert.equal(getExactDictOverride('强奸', 'Rape'), '/images/dict-overrides/police-report-distress.webp');
    assert.equal(getExactDictOverride('寒冷', 'Cold'), '/images/dict-overrides/cold-weather.webp');
    assert.equal(getExactDictOverride('赏月', 'Moon Sighting'), '/images/dict-overrides/moon-sighting.webp');
    assert.equal(getExactDictOverride('飞', 'Fly'), '/images/dict-overrides/char-fei-fly.webp');
    assert.equal(getExactDictOverride('飞', 'Bird Flying'), '/images/dict-overrides/bird-flying.webp');
    assert.equal(getExactDictOverride('丙', 'Third'), '/images/dict-overrides/third-position.webp');
    assert.equal(getExactDictOverride('甲', 'First'), '/images/dict-overrides/first-position.webp');
    assert.equal(getExactDictOverride('律', 'Law'), '/images/dict-overrides/law-justice.webp');
    assert.equal(getExactDictOverride('肆', 'Store'), '/images/dict-overrides/store-shophouse.webp');
    assert.equal(getExactDictOverride('G点', 'G-Spot'), '/images/dict-overrides/g-spot.webp');
  });

  it('keeps frontend and functions override maps identical with backing files on disk', () => {
    assert.deepEqual(fnOverrides.DICT_EXACT_OVERRIDES, DICT_EXACT_OVERRIDES);

    for (const [key, webPath] of Object.entries(DICT_EXACT_OVERRIDES)) {
      const filename = path.basename(webPath);
      const publicFile = path.resolve('public/images/dict-overrides', filename);
      const fnFile = path.resolve('functions/dict-overrides', filename);
      assert.equal(fs.existsSync(publicFile), true, `Missing public override for ${key}: ${publicFile}`);
      assert.equal(fs.existsSync(fnFile), true, `Missing functions override for ${key}: ${fnFile}`);
    }
  });
});
