-- ============================================================
--  STORY SERVICE DATABASE
--  Tables: stories, story_views
--  Cross-service refs (user_id, media_id) enforced at app layer.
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
--  STORIES
-- ────────────────────────────────────────────────────────────
CREATE TABLE stories (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  media_id   UUID        NOT NULL,   -- FK to media-service.media (app-enforced)
  caption    TEXT,
  visibility VARCHAR(20) NOT NULL DEFAULT 'friends',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),

  CHECK (visibility IN ('public', 'friends', 'only_me')),
  CHECK (expires_at > created_at),
  CHECK (caption IS NULL OR length(caption) <= 500)
);

CREATE INDEX idx_stories_user_id    ON stories(user_id);
CREATE INDEX idx_stories_expires_at ON stories(expires_at);
-- Active (non-expired) stories per user — the primary query
CREATE INDEX idx_stories_active     ON stories(user_id, created_at DESC)
  WHERE expires_at > NOW();

-- ────────────────────────────────────────────────────────────
--  STORY VIEWS  (who saw which story)
-- ────────────────────────────────────────────────────────────
CREATE TABLE story_views (
  story_id   UUID        NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_id  UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  viewed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (story_id, viewer_id),
  CHECK (viewer_id IS NOT NULL)
);

CREATE INDEX idx_story_views_viewer_id ON story_views(viewer_id);
CREATE INDEX idx_story_views_story_id  ON story_views(story_id);

-- ────────────────────────────────────────────────────────────
--  AUTO-CLEANUP: expired stories (requires pg_cron extension)
--  Enable with: CREATE EXTENSION IF NOT EXISTS pg_cron;
--  Then uncomment:
-- ────────────────────────────────────────────────────────────
-- SELECT cron.schedule(
--   'delete-expired-stories',
--   '0 * * * *',   -- every hour
--   $$DELETE FROM stories WHERE expires_at < NOW()$$
-- );

-- ────────────────────────────────────────────────────────────
--  VIEWS & RLS
-- ────────────────────────────────────────────────────────────
CREATE VIEW active_stories AS
  SELECT * FROM stories WHERE expires_at > NOW();

ALTER TABLE stories     ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY stories_select     ON stories     FOR SELECT USING (true);
CREATE POLICY story_views_select ON story_views FOR SELECT USING (true);