# Скриншоты для страницы входа

Страница входа в web-клиенте показывает витрину со скриншотами реального
приложения (`web/src/components/auth/AuthShowcase.tsx`). Картинки лежат в
`web/public/screenshots/`:

| Файл | Что на нём |
|---|---|
| `chat.png` | семейный чат «Семья» глазами папы: мама и Миша слева, его ответы справа, фото людей |
| `call.png` | настоящий аудиозвонок папы маме (соединение установлено, на экране её фото) |

Скриншоты сняты с запущенного приложения, а не собраны в графическом
редакторе. Демо-данные (переписка, имена, звонки) выглядят как настоящие, но
относятся к отдельной демо-БД: `seed-demo.mjs` создаёт её содержимое поверх
обычного API, чтобы не трогать рабочие данные разработчика.

## Как перегенерировать

1. Поднять PostgreSQL и отдельную БД (схему создаст API при старте):

   ```powershell
   docker compose up -d postgres
   docker exec -i abavava-postgres-1 psql -U abavava -d postgres -c "CREATE DATABASE abavava_screens"
   ```

2. Запустить API на этой БД (порт :8082) — демо-аккаунты регистрируются через
   API, поэтому `ABV_SEED` не нужен:

   ```powershell
   $env:ABV_DATABASE_URL='jdbc:postgresql://localhost:5433/abavava_screens?sslmode=disable'
   $env:ABV_MAIL_ENABLED='false'
   $env:ABV_ALLOWED_ORIGINS='http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174'
   java -jar target\abavava-0.1.0-SNAPSHOT.jar
   ```

3. Запустить web-клиент на :5174 (он проксирует `/api` на :8082):

   ```powershell
   cd web; npm run local
   ```

4. Создать пользователей, диалоги и сгенерировать SQL:

   ```powershell
   node web/tools/screenshots/seed-demo.mjs
   ```

   Скрипт пишет `demo-data.sql` (в Git не попадает): сообщения, отметки
   прочтения и историю звонков со временем вида «сегодня/вчера», а не «всё в
   одну минуту».

5. Применить SQL и снять скриншоты:

   ```powershell
   $name = (docker compose ps -q postgres)
   docker cp web/tools/screenshots/demo-data.sql "${name}:/tmp/demo-data.sql"
   docker exec $name psql -U abavava -d abavava_screens -v ON_ERROR_STOP=1 -f /tmp/demo-data.sql
   cd web; node tools/screenshots/capture.mjs
   ```

   `capture.mjs` использует системный Chrome или Edge (Playwright ищет их по
   `channel`), поэтому `npx playwright install` не требуется. Для звонка
   нужны `--use-fake-device-for-media-stream` — они уже переданы в браузер.

6. Проверить страницу входа: `http://localhost:5174/login` (десктоп и телефон).

## Замечания

- Пароль всех демо-аккаунтов — `password123`; они живут только в
  демонстрационной БД и не должны попадать в production.
- Звонок из `capture.mjs` настоящий: после съёмки в демо-БД появляется ещё один
  завершённый звонок — на скриншоты это не влияет.
- Даты в SQL считаются от `now()`, поэтому после съёмки скриншоты «стареют»
  вместе с реальным временем. Для актуальной витрины повторите шаги 4–6.
- Если добавляете ещё один экран, обновите `SHOTS` в `AuthShowcase.tsx` и
  описание в `capture.mjs`.
