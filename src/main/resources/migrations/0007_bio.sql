-- Короткая подпись профиля. Пустое значение хранится как NULL.

ALTER TABLE users ADD COLUMN bio TEXT;

ALTER TABLE users ADD CONSTRAINT users_bio_len
    CHECK (bio IS NULL OR char_length(bio) BETWEEN 1 AND 160);
