import { createChallenge, verifySolution } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { createHmac, randomInt } from 'node:crypto';

function keys(secret) {
  if (!secret || secret.length < 32) throw new Error('ALTCHA_NOT_CONFIGURED');
  return {
    hmacSignatureSecret:createHmac('sha256',secret).update('altcha-challenge').digest('hex'),
    hmacKeySignatureSecret:createHmac('sha256',secret).update('altcha-key').digest('hex')
  };
}
export async function makeHumanChallenge(secret) {
  return createChallenge({ algorithm:'PBKDF2/SHA-256', cost:1000, counter:randomInt(100,400),
    deriveKey, ...keys(secret), expiresAt:Math.floor(Date.now()/1000)+180 });
}
export async function checkHumanPayload(payload, secret) {
  if (typeof payload !== 'string' || payload.length > 8192) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload,'base64').toString('utf8'));
    if (!parsed?.challenge?.signature || !parsed?.solution) return null;
    const result = await verifySolution({ challenge:parsed.challenge, solution:parsed.solution, deriveKey, ...keys(secret) });
    return result.verified ? parsed.challenge.signature : null;
  } catch { return null; }
}
