export function turnstileConfigured() {
  return !!(process.env.SMSRELAY_TURNSTILE_SITE_KEY && process.env.SMSRELAY_TURNSTILE_SECRET);
}
export async function verifyTurnstile(token) {
  if (!turnstileConfigured() || typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method:'POST', signal:AbortSignal.timeout(6000),
      body:new URLSearchParams({ secret:process.env.SMSRELAY_TURNSTILE_SECRET, response:token })
    });
    const result = await response.json();
    return response.ok && result.success === true && result.action === 'phone_login' &&
      result.hostname === (process.env.SMSRELAY_TURNSTILE_HOSTNAME || 'smsrelay.ir');
  } catch { return false; }
}
