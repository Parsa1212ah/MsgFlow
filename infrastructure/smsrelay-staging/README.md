# SMSRelay local staging services

This compose stack is a development foundation only. It binds MQTT to
`127.0.0.1:1883`; it does not expose a production listener, configure DNS, or
replace the existing server services. Production TLS, device certificates,
ACLs, backups and the backend must be reviewed before exposure.

On 2026-12-07 the server did not have the Docker Compose plugin and Docker Hub
was unreachable through its proxy. PostgreSQL 17 and Mosquitto 2.0.22 were
therefore installed from the server's Ubuntu APT cache instead. The live
staging service configuration and test results are documented in
[`docs/mqtt-staging-validation.md`](../../docs/mqtt-staging-validation.md);
the committed compose file remains the portable definition for a host with
Compose available.

Before starting, create `.env` from `.env.example`, generate a password file
with the Mosquitto tools, and create `acl` from `acl.example`. Never commit
either file. The next milestone adds the backend/API and worker to this same
private network.
