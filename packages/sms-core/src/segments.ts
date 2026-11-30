/** Default GSM alphabet (ESC is deliberately excluded) and extension table. */
const BASIC = new Set(Array.from(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
));
const EXTENDED = new Set(Array.from('\f^{}\\[~]|€'));

export type SmsEncoding = 'GSM-7' | 'UCS-2';
export interface SmsSegment { text: string; units: number }
export interface SmsPlan {
  encoding: SmsEncoding;
  units: number;
  segments: SmsSegment[];
}

/** Six-byte UDH, 8-bit concatenation reference; no national language tables. */
export function planSms(body: string, maxSegments = 10): SmsPlan {
  if (typeof body !== 'string' || body.length === 0) {
    throw new Error('SMS_BODY_REQUIRED');
  }
  if (!Number.isInteger(maxSegments) || maxSegments < 1 || maxSegments > 255) {
    throw new Error('INVALID_SEGMENT_LIMIT');
  }
  // Limit allocation even when called outside HTTP validation.
  if (body.length > maxSegments * 160) throw new Error('SMS_TOO_LONG');
  const characters = Array.from(body);
  for (const char of characters) {
    const point = char.codePointAt(0)!;
    if (point > 0xffff || (point >= 0xd800 && point <= 0xdfff)) {
      throw new Error('SMS_UNSUPPORTED_UNICODE');
    }
  }
  const gsm = characters.every(char => BASIC.has(char) || EXTENDED.has(char));
  const cost = (char: string): number => gsm && EXTENDED.has(char) ? 2 : 1;
  const units = characters.reduce((total, char) => total + cost(char), 0);
  const single = gsm ? 160 : 70;
  const capacity = units <= single ? single : gsm ? 153 : 67;
  const segments: SmsSegment[] = [];
  let text = '';
  let used = 0;
  for (const char of characters) {
    const width = cost(char);
    if (used + width > capacity) {
      segments.push({ text, units: used });
      text = '';
      used = 0;
    }
    text += char;
    used += width;
  }
  segments.push({ text, units: used });
  if (segments.length > maxSegments) throw new Error('SMS_TOO_LONG');
  return { encoding: gsm ? 'GSM-7' : 'UCS-2', units, segments };
}
