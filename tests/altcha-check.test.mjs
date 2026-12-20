import assert from 'node:assert/strict';
import test from 'node:test';
import { solveChallenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { makeHumanChallenge, checkHumanPayload } from '../web/altcha-check.mjs';

test('self-hosted challenge verifies only with its signing secret', async () => {
  const secret = 'a'.repeat(48);
  const challenge = await makeHumanChallenge(secret);
  const solution = await solveChallenge({ challenge, deriveKey });
  assert.ok(solution);
  const payload = Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
  assert.ok(await checkHumanPayload(payload, secret));
  assert.equal(await checkHumanPayload(payload, 'b'.repeat(48)), null);
  assert.equal(await checkHumanPayload('invalid', secret), null);
});
