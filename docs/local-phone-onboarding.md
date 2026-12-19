# Local phone onboarding

## Production preparation

The PostgreSQL API now includes phone challenges, profile completion and private
card storage in migration 006. Existing accounts retain their sessions and
password login. New email registrations are disabled. The migration and services
have not been deployed.

Configure `SMSRELAY_PHONE_OTP_SECRET` with at least 32 random characters,
`SMSRELAY_PHONE_OTP_URL` to the private admin bridge URL, and
`SMSRELAY_SITE_OTP_TOKEN` identically in the API and admin service. Set
`SMSRELAY_CLAMAV_HOST` and `SMSRELAY_CLAMAV_PORT` to a private ClamAV service
supporting INSTREAM. Card upload fails closed when scanning is unavailable.
The admin panel must have a site device selected and connected.

Before public activation, exercise migration 006 against a staging PostgreSQL
instance with the actual API role, verify OTP delivery and replay protection
with the selected device, and verify scanner failure and tenant isolation.
Set database encryption, access auditing, backups and a retention/deletion
policy for national ID images. Apply rate limits at the public ingress and
monitor OTP abuse and costs. No production deployment has been performed.

The local development backend can also be used independently for testing.

## Flow

1. A visitor enters an Iranian mobile number in the customer panel. Existing and new numbers use the same flow.
2. The local API creates a six-digit, five-minute, single-use challenge. Only a keyed digest is stored. Requests are limited to one per minute and three per hour per number; verification allows five guesses.
3. The local API calls the admin service's loopback-only OTP endpoint with a shared service token. The admin service chooses its saved **site device** and requires a recent device heartbeat and broker connection. The browser cannot choose the device.
4. The admin service stores a command ID before one MQTT publish. It does not automatically retry on an uncertain outcome. A broker acknowledgement means submission to the broker, not receipt on the phone.
5. After valid OTP, a first-time user is taken to profile completion. The API returns `PROFILE_REQUIRED` for device, SMS, history, API-key, and other panel operations until all details and a card image are saved.

## Required profile

First name, last name, father's name, date of birth (Gregorian date field), activity area, and a national ID card image. The local API checks the date, field lengths, JPEG/PNG signatures, and a 5 MiB limit. Images are stored under a private directory outside the web asset allowlist with a random name and restrictive file permissions. There is no public image URL. The local JSON state stores only the random filename and profile fields. These are sensitive personal records; local development data must be protected and removed when no longer needed.

## Local configuration

Run the existing admin service with MQTT configured and a site device selected in its admin panel. Set `SMSRELAY_SITE_OTP_TOKEN` to a new random secret in its environment. Start `web/customer-server.mjs` with:

- `SMSRELAY_LOCAL_OTP_SECRET`: a separate random string of at least 32 characters used for OTP digests.
- `SMSRELAY_LOCAL_OTP_SENDER_URL`: `http://127.0.0.1:<admin-port>/api/internal/site-otp`.
- `SMSRELAY_LOCAL_OTP_SENDER_TOKEN`: the same secret as the admin service's `SMSRELAY_SITE_OTP_TOKEN`.
- `SMSRELAY_LOCAL_DATA`: optional path to the local JSON account state.
- `SMSRELAY_LOCAL_CARD_DIR`: optional private directory for card images.
- `SMSRELAY_LOCAL_PORT`: optional customer site port (default 4174).

Keep secrets in local environment variables, not source control. Open the customer site at `http://127.0.0.1:4174/app.html`. If the admin bridge or device is unavailable, the UI reports that code delivery was not confirmed. If an SMS still arrives after an uncertain publish, the same challenge can be verified without requesting another code.

## Production validation

Production uses database transactions and row locks for single-use challenges.
The production limits are three requests per number per hour, one per minute,
and 100 requests globally per hour. Identity images are stored in the private
database with per-user row security. Test device rejection, disconnection,
replay and uncertain MQTT outcomes with the physical device before activation.
No physical OTP SMS was sent during development.
