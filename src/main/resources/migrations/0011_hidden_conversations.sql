-- Скрытие диалога только у текущего участника. Новое сообщение снимает скрытие.
ALTER TABLE conversation_members
    ADD COLUMN hidden_at TIMESTAMPTZ;

CREATE INDEX conversation_members_hidden_idx
    ON conversation_members (user_id)
    WHERE hidden_at IS NOT NULL;
