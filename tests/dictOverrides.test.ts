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
