-- PostgreSQL standard_conforming_strings treats the two backslashes in 001
-- literally. Use a character class so E.164 '+' cannot be misinterpreted.
BEGIN;

ALTER TABLE app.messages
  DROP CONSTRAINT IF EXISTS messages_recipient_e164_check;
ALTER TABLE app.messages
  ADD CONSTRAINT messages_recipient_e164_check
  CHECK (recipient_e164 ~ '^[+][1-9][0-9]{7,14}$');

INSERT INTO app.schema_migrations(version)
VALUES ('005_fix_message_recipient_constraint')
ON CONFLICT (version) DO NOTHING;

COMMIT;
