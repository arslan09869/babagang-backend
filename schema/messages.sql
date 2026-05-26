-- ============================================================
--  MESSAGING SERVICE DATABASE
--  Tables: conversations, conversation_members, messages,
--          message_receipts, message_reactions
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
--  CONVERSATIONS
-- ────────────────────────────────────────────────────────────
CREATE TABLE conversations (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  is_group    BOOLEAN     NOT NULL DEFAULT false,
  name        VARCHAR(100),           -- only for group chats
  avatar_url  TEXT,                   -- only for group chats
  created_by  UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- bumped on new message

  CHECK (
    (is_group = true  AND name IS NOT NULL) OR
    (is_group = false AND name IS NULL)
  )
);

CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON conversations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_conversations_created_by ON conversations(created_by);
CREATE INDEX idx_conversations_updated_at ON conversations(updated_at DESC);

-- ────────────────────────────────────────────────────────────
--  CONVERSATION MEMBERS
-- ────────────────────────────────────────────────────────────
CREATE TABLE conversation_members (
  conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  is_admin        BOOLEAN     NOT NULL DEFAULT false,
  last_read_at    TIMESTAMPTZ,
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at         TIMESTAMPTZ,           -- NULL = still in conversation

  PRIMARY KEY (conversation_id, user_id),
  CHECK (left_at IS NULL OR left_at > joined_at)
);

CREATE INDEX idx_conv_members_user_id  ON conversation_members(user_id);
CREATE INDEX idx_conv_members_active   ON conversation_members(user_id)
  WHERE left_at IS NULL;  -- only current members

-- ────────────────────────────────────────────────────────────
--  MESSAGES
-- ────────────────────────────────────────────────────────────
CREATE TABLE messages (
  id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  content         TEXT,
  media_id        UUID,                   -- FK to media-service.media (app-enforced)
  reply_to_id     UUID        REFERENCES messages(id) ON DELETE SET NULL,
  is_deleted      BOOLEAN     NOT NULL DEFAULT false,
  deleted_for_all BOOLEAN     NOT NULL DEFAULT false, -- true = unsent for everyone
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Must have content OR media, not neither
  CHECK (content IS NOT NULL OR media_id IS NOT NULL),
  CHECK (length(trim(coalesce(content, 'x'))) > 0)
);

CREATE TRIGGER trg_messages_updated_at
  BEFORE UPDATE ON messages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_messages_conversation_id ON messages(conversation_id, created_at DESC);
CREATE INDEX idx_messages_sender_id       ON messages(sender_id);
CREATE INDEX idx_messages_reply_to        ON messages(reply_to_id) WHERE reply_to_id IS NOT NULL;
CREATE INDEX idx_messages_active          ON messages(conversation_id, created_at DESC)
  WHERE is_deleted = false;

-- ────────────────────────────────────────────────────────────
--  MESSAGE RECEIPTS  (read receipts)
-- ────────────────────────────────────────────────────────────
CREATE TABLE message_receipts (
  message_id UUID        NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL,   -- FK to user-service.users (app-enforced)
  seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (message_id, user_id)
);

CREATE INDEX idx_msg_receipts_user_id ON message_receipts(user_id);

-- ────────────────────────────────────────────────────────────
--  MESSAGE REACTIONS
-- ────────────────────────────────────────────────────────────
CREATE TABLE message_reactions (
  message_id    UUID        NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id       UUID        NOT NULL,  -- FK to user-service (app-enforced)
  reaction_type VARCHAR(20) NOT NULL DEFAULT 'like',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (message_id, user_id),
  CHECK (reaction_type IN ('like', 'love', 'haha', 'sad', 'angry', 'wow'))
);

CREATE INDEX idx_msg_reactions_message_id ON message_reactions(message_id);

-- ────────────────────────────────────────────────────────────
--  VIEWS & RLS
-- ────────────────────────────────────────────────────────────
CREATE VIEW active_messages AS
  SELECT * FROM messages WHERE is_deleted = false AND deleted_for_all = false;

ALTER TABLE conversations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages             ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_receipts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions    ENABLE ROW LEVEL SECURITY;

CREATE POLICY conversations_select        ON conversations        FOR SELECT USING (true);
CREATE POLICY conv_members_select         ON conversation_members FOR SELECT USING (true);
CREATE POLICY messages_select             ON messages             FOR SELECT USING (true);
CREATE POLICY message_receipts_select     ON message_receipts     FOR SELECT USING (true);
CREATE POLICY message_reactions_select    ON message_reactions    FOR SELECT USING (true);