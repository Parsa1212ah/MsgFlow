import test from 'node:test';
import assert from 'node:assert/strict';
import { otpMinutes, validOtpMinutes, validOtpDeadline } from '../web/otp-policy.mjs';

test('OTP policy defaults to five minutes and accepts bounded whole minutes', () => {
  assert.equal(otpMinutes(undefined), 5);
  for (const n of [1, 5]) assert.equal(validOtpMinutes(n), true);
  for (const n of [0, 6, 1.5, '5', null]) assert.equal(validOtpMinutes(n), false);
});
test('expired or excessive deadlines cannot be published', () => {
  const now = 1_000_000;
  assert.equal(validOtpDeadline(now, 5, now), false);
  assert.equal(validOtpDeadline(now + 300_000, 5, now), true);
  assert.equal(validOtpDeadline(now + 300_001, 5, now), false);
  assert.equal(validOtpDeadline(undefined, 5, now), false);
});
