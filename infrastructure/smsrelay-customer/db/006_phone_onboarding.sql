BEGIN;
ALTER TABLE app.users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE app.users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE app.users ADD COLUMN IF NOT EXISTS phone text UNIQUE CHECK (phone ~ '^[+]989[0-9]{9}$');
ALTER TABLE app.users ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT true;
CREATE TABLE app.phone_challenges (
  id uuid PRIMARY KEY,
  phone text NOT NULL,
  digest text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  guesses integer NOT NULL DEFAULT 0,
  consumed_at timestamptz
);
CREATE INDEX phone_challenges_phone_idx ON app.phone_challenges(phone,created_at);
CREATE TABLE app.customer_identity_profiles (
  user_id uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  father_name text NOT NULL,
  birth_date date NOT NULL,
  activity text NOT NULL,
  card_type text,
  card_data bytea,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE app.customer_identity_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.customer_identity_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY identity_self ON app.customer_identity_profiles
  USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON app.phone_challenges, app.customer_identity_profiles TO smsrelay_api;
INSERT INTO app.schema_migrations(version) VALUES ('006_phone_onboarding') ON CONFLICT DO NOTHING;
COMMIT;
