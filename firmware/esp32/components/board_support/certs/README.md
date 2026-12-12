# RelayNode HTTPS trust anchor

`isrg-root-x2.pem` is the self-signed ISRG Root X2 CA certificate downloaded
from the official Let's Encrypt certificate repository:

`https://letsencrypt.org/certs/isrg-root-x2.pem`

Verified certificate SHA-256 fingerprint:

`69:72:9B:8E:15:A8:6E:FC:17:7A:57:AF:B7:17:1D:FC:64:AD:D2:8C:2F:CA:8C:F1:50:7E:34:45:3C:CB:14:70`

This is a public CA root, not the RelayNode leaf certificate. Do not replace it
with a certificate captured from the live server. Confirm any future change
against Let's Encrypt's official publication before updating this file.
