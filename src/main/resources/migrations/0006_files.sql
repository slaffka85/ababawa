-- Аватары и вложения. Байты лежат на диске, здесь только описание и доступ.

CREATE TABLE blobs (
    id              UUID PRIMARY KEY,
    owner_id        UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES conversations (id) ON DELETE CASCADE,
    message_id      UUID UNIQUE REFERENCES messages (id) ON DELETE CASCADE,
    purpose         TEXT        NOT NULL CHECK (purpose IN ('avatar', 'attachment')),
    original_name   TEXT        NOT NULL,
    content_type    TEXT        NOT NULL,
    size_bytes      BIGINT      NOT NULL CHECK (size_bytes > 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT blobs_purpose_shape CHECK (
        (purpose = 'avatar' AND conversation_id IS NULL AND message_id IS NULL)
        OR (purpose = 'attachment' AND conversation_id IS NOT NULL AND message_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX blobs_one_avatar ON blobs (owner_id) WHERE purpose = 'avatar';
CREATE INDEX blobs_message_idx ON blobs (message_id);

-- Вложение — отдельный вид сообщения. Имя ограничения у inline CHECK в 0001
-- стандартное, но на случай другого имени снимаем любое CHECK, где есть kind.
DO $$
DECLARE
    constraint_name text;
BEGIN
    SELECT con.conname INTO constraint_name
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
     WHERE rel.relname = 'messages'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%kind%';
    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE messages DROP CONSTRAINT %I', constraint_name);
    END IF;
END $$;

ALTER TABLE messages ADD CONSTRAINT messages_kind_check
    CHECK (kind IN ('text', 'system', 'call', 'file'));
