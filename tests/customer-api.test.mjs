import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRecipient, passwordHash, verifyPassword } from '../web/customer-api.mjs';

test('production API normalizes supported Iranian mobile formats', () => {
  for (const [input, expected] of [
    ['09332926862', '+989332926862'],
    ['989332926862', '+989332926862'],
    ['+989332926862', '+989332926862'],
    ['00989332926862', '+989332926862'],
  ]) assert.equal(normalizeRecipient(input), expected);
  for (const input of ['', '0933292686', '098332926862', '+00012345678', 'not-a-number']) {
    assert.equal(normalizeRecipient(input), null, `invalid recipient: ${input}`);
  }
});

test('production API password hashes verify without storing plaintext', () => {
  const password = 'a-long-production-password';
  const encoded = passwordHash(password);
  assert.notEqual(encoded, password);
  assert.equal(verifyPassword(password, encoded), true);
  assert.equal(verifyPassword('wrong-password', encoded), false);
});
