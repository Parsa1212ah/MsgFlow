import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIranianMobile } from '../packages/sms-core/src/phone-numbers.ts';

test('normalizes supported Iranian mobile formats', () => {
  const expected = '+989332926862';
  for (const input of ['09332926862', '989332926862', '+989332926862', '00989332926862']) {
    assert.equal(normalizeIranianMobile(input), expected);
  }
});

test('rejects invalid Iranian mobile inputs', () => {
  for (const input of [
    '', '9332926862', '0098933292686', '+9893329268620',
    '+981212345678', '0933292686A', ' 09332926862', '09332926862\n',
    '۰۰۹۸۹۳۳۲۹۲۶۸۶۲', '++989332926862',
  ]) {
    assert.throws(() => normalizeIranianMobile(input), /PHONE_REQUIRED|INVALID_IRANIAN_MOBILE/);
  }
  assert.throws(
    () => normalizeIranianMobile(null as unknown as string),
    /PHONE_REQUIRED|INVALID_IRANIAN_MOBILE/,
  );
});
