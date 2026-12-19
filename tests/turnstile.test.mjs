import assert from 'node:assert/strict';
import test from 'node:test';
import { turnstileConfigured, verifyTurnstile } from '../web/turnstile.mjs';

test('human verification cannot accept missing or oversized tokens', async () => {
  const oldKey = process.env.SMSRELAY_TURNSTILE_SITE_KEY, oldSecret = process.env.SMSRELAY_TURNSTILE_SECRET;
  delete process.env.SMSRELAY_TURNSTILE_SITE_KEY;
  delete process.env.SMSRELAY_TURNSTILE_SECRET;
  try {
    assert.equal(turnstileConfigured(), false);
    assert.equal(await verifyTurnstile('token'), false);
    process.env.SMSRELAY_TURNSTILE_SITE_KEY = 'test';
    process.env.SMSRELAY_TURNSTILE_SECRET = 'test';
    assert.equal(await verifyTurnstile(''), false);
    assert.equal(await verifyTurnstile('a'.repeat(2049)), false);
  } finally {
    if (oldKey === undefined) delete process.env.SMSRELAY_TURNSTILE_SITE_KEY; else process.env.SMSRELAY_TURNSTILE_SITE_KEY = oldKey;
    if (oldSecret === undefined) delete process.env.SMSRELAY_TURNSTILE_SECRET; else process.env.SMSRELAY_TURNSTILE_SECRET = oldSecret;
  }
});
