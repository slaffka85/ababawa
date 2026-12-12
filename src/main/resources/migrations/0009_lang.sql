-- Язык интерфейса аккаунта. Пока человек не выбрал его в настройках, значение NULL.

ALTER TABLE users ADD COLUMN lang TEXT;

ALTER TABLE users ADD CONSTRAINT users_lang_choice
    CHECK (lang IS NULL OR lang IN ('ru', 'en'));
