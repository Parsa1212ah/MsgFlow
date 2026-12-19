import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_COOLDOWN_MS = 60 * 1000;
export const OTP_WINDOW_MS = 60 * 60 * 1000;
export const OTP_MAX_PER_WINDOW = 3;
export const OTP_MAX_GUESSES = 5;

export function normalizeIranianMobile(value) {
  if (typeof value !== 'string') return null;
  const digits = value.trim()
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  if (/^09\d{9}$/.test(digits)) return `+98${digits.slice(1)}`;
  if (/^989\d{9}$/.test(digits)) return `+${digits}`;
  if (/^\+989\d{9}$/.test(digits)) return digits;
  if (/^00989\d{9}$/.test(digits)) return `+${digits.slice(2)}`;
  return null;
}

export function createOtpCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function otpDigest(secret, challengeId, phone, code) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('OTP_SECRET_NOT_CONFIGURED');
  return createHmac('sha256', secret).update(`${challengeId}\n${phone}\n${code}`).digest('hex');
}

export function verifyOtpDigest(expected, actual) {
  if (!/^[a-f0-9]{64}$/.test(String(expected)) || !/^[a-f0-9]{64}$/.test(String(actual))) return false;
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'));
}

export function normalizeBirthDate(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (/^(19|20)\d{2}-\d{2}-\d{2}$/.test(text)) return text;
  const match = /^(1[2345]\d{2})[/-](\d{2})[/-](\d{2})$/.exec(text);
  if (!match) return null;
  const [, y, m, d] = match;
  const target = Number(y) * 10000 + Number(m) * 100 + Number(d);
  const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone:'UTC', year:'numeric', month:'2-digit', day:'2-digit'
  });
  let low = Math.floor(Date.UTC(Number(y)+621, 0, 1)/86400000);
  let high = low + 500;
  while (low <= high) {
    const mid = Math.floor((low+high)/2);
    const parts = Object.fromEntries(formatter.formatToParts(new Date(mid*86400000)).map(p => [p.type,p.value]));
    const current = Number(parts.year)*10000 + Number(parts.month)*100 + Number(parts.day);
    if (current === target) return new Date(mid*86400000).toISOString().slice(0,10);
    if (current < target) low = mid+1; else high = mid-1;
  }
  return null;
}

export function validateProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const field = (value, max) => typeof value === 'string' && value.trim().length >= 2 &&
    [...value.trim()].length <= max && !/[\u0000-\u001f\u007f<>]/u.test(value) ? value.trim() : null;
  const firstName = field(input.first_name, 80);
  const lastName = field(input.last_name, 80);
  const fatherName = field(input.father_name, 80);
  const activity = field(input.activity, 160);
  const birthDate = normalizeBirthDate(input.birth_date);
  if (!firstName || !lastName || !fatherName || !activity || !birthDate) return null;
  const date = new Date(`${birthDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== birthDate ||
      date.getTime() > Date.now() ||
      date.getTime() < Date.UTC(1900, 0, 1)) return null;
  return { firstName, lastName, fatherName, activity, birthDate };
}
