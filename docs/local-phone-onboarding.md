# Local phone onboarding

## Production configuration

Migration 006 adds phone challenges and private profile fields. National ID collection is disabled. Configure SMSRELAY_PHONE_OTP_SECRET with at least 32 random characters, SMSRELAY_PHONE_OTP_URL to the private admin bridge URL, and SMSRELAY_SITE_OTP_TOKEN identically in the API and admin service. Select the site device in the admin panel.

The deployment applied migration 006 and restarted the customer API and admin service. Public routing and health were checked without sending an SMS. A real OTP and first-time account completion still require physical verification. Configure ingress rate limits and monitor OTP abuse before broad public use.

## Flow

1. A visitor enters an Iranian mobile number in the customer panel. Existing and new numbers use the same flow.
2. The local API creates a six-digit, five-minute, single-use challenge. Only a keyed digest is stored. Requests are limited to one per minute and three per hour per number; verification allows five guesses.
3. The local API calls the admin service's loopback-only OTP endpoint with a shared service token. The admin service chooses its saved **site device** and requires a recent device heartbeat and broker connection. The browser cannot choose the device.
4. The admin service stores a command ID before one MQTT publish. It does not automatically retry on an uncertain outcome. A broker acknowledgement means submission to the broker, not receipt on the phone.
5. After valid OTP, a first-time user is taken to profile completion. The API returns `PROFILE_REQUIRED` for device, SMS, history, API-key, and other panel operations until all details are saved.

## Required profile

First name, last name, father's name, date of birth and activity area are required. National ID images are no longer collected.

## Local configuration

Run the existing admin service with MQTT configured and a site device selected in its admin panel. Set `SMSRELAY_SITE_OTP_TOKEN` to a new random secret in its environment. Start `web/customer-server.mjs` with:

- `SMSRELAY_LOCAL_OTP_SECRET`: a separate random string of at least 32 characters used for OTP digests.
- `SMSRELAY_LOCAL_OTP_SENDER_URL`: `http://127.0.0.1:<admin-port>/api/internal/site-otp`.
- `SMSRELAY_LOCAL_OTP_SENDER_TOKEN`: the same secret as the admin service's `SMSRELAY_SITE_OTP_TOKEN`.
- `SMSRELAY_LOCAL_DATA`: optional path to the local JSON account state.
- `SMSRELAY_LOCAL_PORT`: optional customer site port (default 4174).

Keep secrets in local environment variables, not source control. Open the customer site at `http://127.0.0.1:4174/app.html`. If the admin bridge or device is unavailable, the UI reports that code delivery was not confirmed. If an SMS still arrives after an uncertain publish, the same challenge can be verified without requesting another code.

## Validation

Automated tests cover number normalization, challenge replay, rate limits and profile gating. A real OTP and first-time account completion should be verified on the deployed system. Existing password accounts are preserved.
