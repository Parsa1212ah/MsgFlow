import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIranianMobile } from '../packages/sms-core/src/phone-numbers.ts';

// Synthetic format-only fixtures; never use as a transmission destination.
test('normalizes supported Iranian mobile formats', () => {
  const expected = '+989000000000';
  for (const input of ['09000000000', '989000000000', '+989000000000', '00989000000000']) {
    assert.equal(normalizeIranianMobile(input), expected);
  }
});

test('rejects invalid Iranian mobile inputs', () => {
  for (const input of [
    '', '9000000000', '0098900000000', '+9890000000000',
    '+981212345678', '0900000000A', ' 09000000000', '09000000000\n',
    '۰۰۹۸۹۰۰۰۰۰۰۰۰۰', '++989000000000',
  ]) {
    assert.throws(() => normalizeIranianMobile(input), /PHONE_REQUIRED|INVALID_IRANIAN_MOBILE/);
  }
  assert.throws(
    () => normalizeIranianMobile(null as unknown as string),
    /PHONE_REQUIRED|INVALID_IRANIAN_MOBILE/,
  );
});
