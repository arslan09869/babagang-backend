-- ============================================================
--  NOTIFICATION SERVICE DATABASE
--  Tables: notifications, push_tokens
--  Cross-service refs (user_id, actor_id) enforced at app layer.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ────────────────────────────────────────────────────────────
--  NOTIFICATIONS
-- ────────────────────────────────────────────────────────────
CREATE TABLE notifications (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID        NOT NULL,   -- recipient (FK to user-service, app-enforced)
  actor_id    UUID        NOT NULL,   -- who triggered the notification
  type        VARCHAR(50) NOT NULL,
  entity_id   UUID,                   -- e.g. post_id, comment_id
  entity_type VARCHAR(30),
  is_read     BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (type IN (
    'friend_request',
    'friend_accepted',
    'post_reaction',
    'post_comment',
    'comment_reply',
    'comment_reaction',
    'share',
    'message',
    'story_view',
    'mention',
    'system'
  )),
  CHECK (
    entity_type IS NULL OR
    entity_type IN ('post', 'comment', 'message', 'story', 'user', 'share')
  ),
  -- entity_id required when entity_type is set
  CHECK (
    (entity_type IS NULL AND entity_id IS NULL) OR
    (entity_type IS NOT NULL AND entity_id IS NOT NULL)
  )
);

CREATE INDEX idx_notifications_user_id    ON notifications(user_id);
CREATE INDEX idx_notifications_unread     ON notifications(user_id, created_at DESC)
  WHERE is_read = false;
CREATE INDEX idx_notifications_created_at ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_type       ON notifications(type);

-- ────────────────────────────────────────────────────────────
--  PUSH TOKENS  (FCM / APNs device tokens)
-- ────────────────────────────────────────────────────────────
CREATE TABLE push_tokens (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID        NOT NULL,
  token      TEXT        NOT NULL UNIQUE,
  platform   VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (platform IN ('ios', 'android', 'web'))
);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_push_tokens_updated_at
  BEFORE UPDATE ON push_tokens
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_push_tokens_user_id  ON push_tokens(user_id);
CREATE INDEX idx_push_tokens_platform ON push_tokens(user_id, platform);

-- ────────────────────────────────────────────────────────────
--  AUTO-CLEANUP: old notifications older than 90 days
--  Requires pg_cron. Uncomment to enable:
-- ────────────────────────────────────────────────────────────
SELECT cron.schedule(
  'delete-old-notifications',
  '0 3 * * *',  -- 3am daily
  $$DELETE FROM notifications WHERE created_at < NOW() - INTERVAL '90 days'$$
);

-- ────────────────────────────────────────────────────────────
--  RLS
-- ────────────────────────────────────────────────────────────
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_tokens   ENABLE ROW LEVEL SECURITY;

CREATE POLICY notifications_select ON notifications FOR SELECT USING (true);
CREATE POLICY push_tokens_select   ON push_tokens   FOR SELECT USING (true);