-- ============================================================
--  MEDIA SERVICE DATABASE
--  Tables: media
--  Note: owner_id references users in user-service (no FK across DBs)
--        Integrity enforced at application layer.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ────────────────────────────────────────────────────────────
--  MEDIA
-- ────────────────────────────────────────────────────────────
CREATE TABLE media (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id      UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  media_url     TEXT        NOT NULL,
  media_type    VARCHAR(20) NOT NULL,
  thumbnail_url TEXT,
  duration_secs INT,                    -- for video/audio
  size_bytes    BIGINT,
  mime_type     VARCHAR(100),
  width         INT,                    -- for images/video
  height        INT,
  is_deleted    BOOLEAN     NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (media_type IN ('image', 'video', 'audio')),
  CHECK (duration_secs IS NULL OR duration_secs > 0),
  CHECK (size_bytes    IS NULL OR size_bytes > 0),
  CHECK (width         IS NULL OR width > 0),
  CHECK (height        IS NULL OR height > 0),
  CHECK (media_url     ~* '^https?://')
);

CREATE TRIGGER trg_media_updated_at
  BEFORE UPDATE ON media
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_media_owner_id   ON media(owner_id);
CREATE INDEX idx_media_type       ON media(media_type);
CREATE INDEX idx_media_created_at ON media(owner_id, created_at DESC);
CREATE INDEX idx_media_active     ON media(owner_id) WHERE is_deleted = false;

-- ────────────────────────────────────────────────────────────
--  SOFT-DELETE VIEW
-- ────────────────────────────────────────────────────────────
CREATE VIEW active_media AS
  SELECT * FROM media WHERE is_deleted = false;

ALTER TABLE media ENABLE ROW LEVEL SECURITY;
CREATE POLICY media_select ON media FOR SELECT USING (true);