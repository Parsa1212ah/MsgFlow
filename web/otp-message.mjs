export const DEFAULT_OTP_TEMPLATE = 'کد تایید ورود به SMSRelay\n{code}\nاعتبار کد ۵ دقیقه است.';
export function validOtpTemplate(value) {
  return typeof value === 'string' && value.length <= 160 &&
    value.split('{code}').length === 2 && !/[\u0000-\u0009\u000b-\u001f<>]/u.test(value) &&
    !Array.from(value).some(c => c.codePointAt(0) > 0xffff) &&
    !/[{}]/.test(value.replace('{code}', '').replace('{minutes}', ''));
}
