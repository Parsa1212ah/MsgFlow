/** Normalize an Iranian mobile number to strict E.164 form. */
export function normalizeIranianMobile(input: string): string {
  if (typeof input !== 'string' || input.length === 0) {
    throw new Error('PHONE_REQUIRED');
  }

  let subscriber: string;
  if (/^09[0-9]{9}$/.test(input)) subscriber = input.slice(1);
  else if (/^989[0-9]{9}$/.test(input)) subscriber = input.slice(2);
  else if (/^\+989[0-9]{9}$/.test(input)) subscriber = input.slice(3);
  else if (/^00989[0-9]{9}$/.test(input)) subscriber = input.slice(4);
  else throw new Error('INVALID_IRANIAN_MOBILE');

  return `+98${subscriber}`;
}
