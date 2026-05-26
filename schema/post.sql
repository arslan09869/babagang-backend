-- ============================================================
--  POST SERVICE DATABASE
--  Tables: posts, post_media, comments, reactions, shares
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
--  POSTS
-- ────────────────────────────────────────────────────────────
CREATE TABLE posts (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  content    TEXT,
  visibility VARCHAR(20) NOT NULL DEFAULT 'friends',
  is_deleted BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (visibility IN ('public', 'friends', 'only_me')),
  CHECK (
    content IS NOT NULL OR  -- at least one must be present
    id IN (SELECT post_id FROM post_media)
  )
  -- NOTE: the content/media check above is advisory;
  --       enforce "post must have content or media" at app layer for reliability
);

CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_posts_user_id    ON posts(user_id);
CREATE INDEX idx_posts_created_at ON posts(created_at DESC);
CREATE INDEX idx_posts_visibility ON posts(visibility);
-- Active posts per user — most common feed query
CREATE INDEX idx_posts_active     ON posts(user_id, created_at DESC) WHERE is_deleted = false;

-- ────────────────────────────────────────────────────────────
--  POST MEDIA  (ordered, multiple media per post)
-- ────────────────────────────────────────────────────────────
CREATE TABLE post_media (
  id          UUID    PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id     UUID    NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  media_id    UUID    NOT NULL,   -- FK to media-service.media (app-enforced)
  order_index INT     NOT NULL DEFAULT 0,

  UNIQUE (post_id, media_id),
  UNIQUE (post_id, order_index),
  CHECK (order_index >= 0)
);

CREATE INDEX idx_post_media_post_id ON post_media(post_id);

-- ────────────────────────────────────────────────────────────
--  COMMENTS  (nested, max depth enforced at app layer)
-- ────────────────────────────────────────────────────────────
CREATE TABLE comments (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id    UUID        NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL,  -- FK to user-service.users (app-enforced)
  parent_id  UUID        REFERENCES comments(id) ON DELETE CASCADE,
  depth      SMALLINT    NOT NULL DEFAULT 0,
  content    TEXT        NOT NULL,
  is_deleted BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (length(trim(content)) > 0),
  CHECK (depth >= 0 AND depth <= 5)  -- max nesting level
);

CREATE TRIGGER trg_comments_updated_at
  BEFORE UPDATE ON comments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_comments_post_id   ON comments(post_id);
CREATE INDEX idx_comments_parent_id ON comments(parent_id);
CREATE INDEX idx_comments_user_id   ON comments(user_id);
CREATE INDEX idx_comments_active    ON comments(post_id, created_at) WHERE is_deleted = false;

-- ────────────────────────────────────────────────────────────
--  REACTIONS  (posts and comments)
-- ────────────────────────────────────────────────────────────
CREATE TABLE reactions (
  user_id       UUID        NOT NULL,  -- FK to user-service (app-enforced)
  target_id     UUID        NOT NULL,  -- post or comment id
  target_type   VARCHAR(20) NOT NULL,
  reaction_type VARCHAR(20) NOT NULL DEFAULT 'like',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (user_id, target_id, target_type),
  CHECK (target_type   IN ('post', 'comment')),
  CHECK (reaction_type IN ('like', 'love', 'haha', 'sad', 'angry', 'wow'))
);

CREATE INDEX idx_reactions_target ON reactions(target_id, target_type);
CREATE INDEX idx_reactions_user   ON reactions(user_id);

-- ────────────────────────────────────────────────────────────
--  SHARES
-- ────────────────────────────────────────────────────────────
CREATE TABLE shares (
  id               UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  original_post_id UUID        NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id          UUID        NOT NULL,  -- FK to user-service (app-enforced)
  content          TEXT,
  visibility       VARCHAR(20) NOT NULL DEFAULT 'friends',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (visibility IN ('public', 'friends', 'only_me'))
);

CREATE INDEX idx_shares_original_post_id ON shares(original_post_id);
CREATE INDEX idx_shares_user_id          ON shares(user_id);
CREATE INDEX idx_shares_created_at       ON shares(user_id, created_at DESC);

-- ────────────────────────────────────────────────────────────
--  SOFT-DELETE VIEWS
-- ────────────────────────────────────────────────────────────
CREATE VIEW active_posts AS
  SELECT * FROM posts WHERE is_deleted = false;

CREATE VIEW active_comments AS
  SELECT * FROM comments WHERE is_deleted = false;

-- ────────────────────────────────────────────────────────────
--  ROW LEVEL SECURITY
-- ────────────────────────────────────────────────────────────
ALTER TABLE posts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments  ENABLE ROW LEVEL SECURITY;
ALTER TABLE reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE shares    ENABLE ROW LEVEL SECURITY;

CREATE POLICY posts_select     ON posts     FOR SELECT USING (true);
CREATE POLICY comments_select  ON comments  FOR SELECT USING (true);
CREATE POLICY reactions_select ON reactions FOR SELECT USING (true);
CREATE POLICY shares_select    ON shares    FOR SELECT USING (true);