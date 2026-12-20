export const DEFAULT_OTP_MINUTES = 5;
export function validOtpMinutes(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}
export function otpMinutes(value) {
  return validOtpMinutes(value) ? value : DEFAULT_OTP_MINUTES;
}
export function validOtpDeadline(deadline, minutes, now = Date.now()) {
  return Number.isSafeInteger(deadline) && deadline > now &&
    deadline <= now + otpMinutes(minutes) * 60_000;
}
