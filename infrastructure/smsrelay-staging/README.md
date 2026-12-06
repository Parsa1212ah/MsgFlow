# SMSRelay local staging services

This compose stack is a development foundation only. It binds MQTT to
`127.0.0.1:1883`; it does not expose a production listener, configure DNS, or
replace the existing server services. Production TLS, device certificates,
ACLs, backups and the backend must be reviewed before exposure.

Before starting, create `.env` from `.env.example`, generate a password file
with the Mosquitto tools, and create `acl` from `acl.example`. Never commit
either file. The next milestone adds the backend/API and worker to this same
private network.
