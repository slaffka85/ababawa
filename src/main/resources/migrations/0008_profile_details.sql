-- Необязательные поля профиля. Пустое значение хранится как NULL.

ALTER TABLE users ADD COLUMN phone TEXT;
ALTER TABLE users ADD COLUMN birth_date DATE;

ALTER TABLE users ADD CONSTRAINT users_phone_shape
    CHECK (phone IS NULL OR phone ~ '^\+?[0-9]{7,15}$');

ALTER TABLE users ADD CONSTRAINT users_birth_date_min
    CHECK (birth_date IS NULL OR birth_date >= DATE '1900-01-01');
