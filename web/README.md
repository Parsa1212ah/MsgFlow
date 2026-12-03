# SMSRelay local website

This directory contains the local reviewable website and customer-application frontend.

Run without installing dependencies:

```powershell
cd web
python -m http.server 4173
```

Open `http://localhost:4173/` for the public site or `http://localhost:4173/app.html#login` for the local application shell.

The public pages, language switcher, responsive layouts, login/register navigation, dashboard navigation, device view and SMS form are implemented locally. The yellow local-preview banner is intentional: no production backend, authentication, MQTT broker, or SMS sending is faked by this frontend. Backend-dependent actions remain pending until the SMSRelay backend contract and local service are implemented.
