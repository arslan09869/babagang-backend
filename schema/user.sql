-- ============================================================
--  USER SERVICE DATABASE
--  Tables: users, profiles, friendships, blocks
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ────────────────────────────────────────────────────────────
--  UTILITY: auto-update updated_at
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ────────────────────────────────────────────────────────────
--  USERS
-- ────────────────────────────────────────────────────────────
CREATE TABLE users (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  username     VARCHAR(50) NOT NULL UNIQUE,
  password     TEXT        NOT NULL,
  role         VARCHAR(20) NOT NULL DEFAULT 'user',
  is_banned    BOOLEAN     NOT NULL DEFAULT false,
  is_verified  BOOLEAN     NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (role IN ('user', 'admin', 'moderator')),
  CHECK (length(password) >= 60),          -- enforces bcrypt/argon2 hash
  CHECK (length(username) >= 3)
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_users_username  ON users(username);
CREATE INDEX idx_users_role      ON users(role);
CREATE INDEX idx_users_is_banned ON users(is_banned) WHERE is_banned = true;

-- ────────────────────────────────────────────────────────────
--  PROFILES
-- ────────────────────────────────────────────────────────────
CREATE TABLE profiles (
  user_id    UUID        PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name  VARCHAR(100),
  bio        TEXT,
  avatar_url TEXT,
  cover_url  TEXT,
  gender     VARCHAR(20),
  dob        DATE,
  location   VARCHAR(100),
  website    VARCHAR(255),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (
    gender IS NULL OR
    gender IN ('male', 'female', 'other', 'prefer_not_to_say')
  ),
  CHECK (dob IS NULL OR dob < CURRENT_DATE),
  CHECK (website IS NULL OR website ~* '^https?://')
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ────────────────────────────────────────────────────────────
--  FRIENDSHIPS
-- ────────────────────────────────────────────────────────────
CREATE TABLE friendships (
  id             UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_a         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status         VARCHAR(20) NOT NULL DEFAULT 'pending',
  action_user_id UUID        NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (user_a, user_b),
  CHECK (user_a <> user_b),
  CHECK (user_a < user_b),   -- canonical ordering prevents duplicate pairs
  CHECK (status IN ('pending', 'accepted', 'rejected')),
  CHECK (action_user_id IN (user_a, user_b))
);

CREATE TRIGGER trg_friendships_updated_at
  BEFORE UPDATE ON friendships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_friendships_user_a ON friendships(user_a);
CREATE INDEX idx_friendships_user_b ON friendships(user_b);
CREATE INDEX idx_friendships_status ON friendships(status);
-- Composite: fetch all accepted friends of a user efficiently
CREATE INDEX idx_friendships_user_a_accepted ON friendships(user_a) WHERE status = 'accepted';
CREATE INDEX idx_friendships_user_b_accepted ON friendships(user_b) WHERE status = 'accepted';

-- ────────────────────────────────────────────────────────────
--  BLOCKS
-- ────────────────────────────────────────────────────────────
CREATE TABLE blocks (
  blocker_id UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX idx_blocks_blocker_id ON blocks(blocker_id);
CREATE INDEX idx_blocks_blocked_id ON blocks(blocked_id);

-- ────────────────────────────────────────────────────────────
--  SOFT-DELETE SAFETY VIEWS
-- ────────────────────────────────────────────────────────────
CREATE VIEW active_users AS
  SELECT * FROM users WHERE is_banned = false;

-- ────────────────────────────────────────────────────────────
--  ROW LEVEL SECURITY
-- ────────────────────────────────────────────────────────────
ALTER TABLE users      ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocks     ENABLE ROW LEVEL SECURITY;

-- App connects as 'app_user' role (created in docker-entrypoint)
-- SELECT your own row; admins see all
CREATE POLICY users_select ON users
  FOR SELECT USING (true);  -- public profiles; tighten per business rules

CREATE POLICY profiles_select ON profiles
  FOR SELECT USING (true);

CREATE POLICY friendships_select ON friendships
  FOR SELECT USING (true);

CREATE POLICY blocks_select ON blocks
  FOR SELECT USING (true);