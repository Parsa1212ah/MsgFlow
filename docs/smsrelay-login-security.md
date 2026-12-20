# SMSRelay login security

The phone login form uses a locally hosted ALTCHA widget and a server-signed
PBKDF2 proof of work. No external CAPTCHA account or API key is required.
This raises the cost of automated requests and does not establish human identity.
The SMS code remains the authentication factor.

The challenge endpoint is `GET /api/v1/auth/altcha-challenge`. Submit the
widget's base64 payload as `altcha` with `phone` to
`POST /api/v1/auth/phone/start`. Challenges expire after three minutes.
Signatures are checked server-side and consumed once using migration
`007_altcha_replay.sql`. Signing keys are derived from the existing server-side
OTP secret and are never sent to the browser.

The OTP flow retains a 60-second cooldown per number and a global limit of
100 challenges per hour. The former three-per-number hourly limit is removed.
The widget and its translations are served locally. Production requires HTTPS
for browser cryptography. Protect the challenge endpoint with ingress rate
limits and monitor abuse; proof of work alone cannot stop distributed attacks.
