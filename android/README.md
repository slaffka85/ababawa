# Android-клиент Ababawa

WebView-приложение в `android/`. Установленные и тестовые APK открывают
production VPS:

| Назначение | URL |
| --- | --- |
| Веб-клиент (то, что грузит Android) | `https://ababawa.tssv85.com` |
| REST API | `https://ababawa.tssv85.com/api/v1` |
| WebSocket | `wss://ababawa.tssv85.com/api/v1/ws` |

TLS на VPS завершает Nginx; сертификат Let's Encrypt для `ababawa.tssv85.com`
проверяется системным хранилищем Android. Отдельный API-хост приложению не нужен:
страница того же origin ходит в `/api/v1` и `/api/v1/ws`.

Приложение всегда загружает `BuildConfig.DEFAULT_SERVER_URL`. Пользователю не
предлагается вводить или менять адрес сервера.

Пока Ababawa открыта или свёрнута, в шторке висит тихое уведомление «На связи»:
процесс не замораживается, WebSocket жив. Если телефон заблокирован, собеседник
видит жёлтый статус «отошёл». Если полностью смахивать приложение из списка
недавних, соединение закрывается и статус становится «был(а) …».

## Production и локальная разработка

Сборка без переопределений использует production URL.

Локальный адрес можно задать при сборке (приоритет сверху вниз):

1. Gradle property: `./gradlew assembleDebug -Pabv.serverUrl=http://10.0.2.2:5174`
2. `android/local.properties` (файл не коммитится):

   ```properties
   sdk.dir=/path/to/Android/Sdk
   abv.serverUrl=https://192.168.1.10:5174
   ```

Примеры локальных URL:

- эмулятор → Vite на компьютере: `http://10.0.2.2:5174`
- телефон в той же сети: `https://<LAN-IP>:5174` (режим `npm run localhttps`)
- production: `https://ababawa.tssv85.com`

Debug APK доверяет проектному CA из `res/raw/dev_ca.pem` для локального HTTPS.
Cleartext HTTP разрешён, чтобы можно было открыть LAN/эмулятор без TLS.

## Сборка APK

Нужны JDK 17+ и Android SDK Platform 36.

```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

Release-сборка без ключей тоже проходит и даёт неподписанный APK:

```bash
./gradlew assembleRelease
```

Чтобы подписать release локально, задайте переменные окружения
`ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` и
`ANDROID_KEY_PASSWORD`. Если они не заданы, Gradle не ломает debug- и PR-сборки.

Для FCM положите `android/app/google-services.json`. Без этого файла собирается
вариант без push. Package name в файле должен быть `ru.abavava.chat`.

## Подпись release APK и секреты GitHub

Пользователи ставят Ababawa прямой загрузкой APK, поэтому стабильная ссылка
должна отдавать подписанный release:

`https://github.com/slaffka85/ababawa/releases/download/android-latest/ababawa.apk`

Пока секреты не добавлены, workflow на `main` и `workflow_dispatch` публикует
debug APK под тем же именем `ababawa.apk`. В notes релиза явно указано, signed
это release или debug fallback.

1. Создайте keystore (храните файл и пароли вне репозитория):

   ```bash
   keytool -genkeypair -v \
     -keystore ababawa-release.jks \
     -alias ababawa \
     -keyalg RSA \
     -keysize 2048 \
     -validity 10000
   ```

   `keytool` спросит два пароля, которые вы придумываете сами:

   - `Enter keystore password` — пароль файла `.jks`. Его потом кладут в
     `ANDROID_KEYSTORE_PASSWORD`.
   - `Enter key password for <ababawa>` — пароль ключа внутри файла. Его
     потом кладут в `ANDROID_KEY_PASSWORD`. Если нажать Enter, ключ получит
     тот же пароль, что и хранилище.

   Современный keystore PKCS12 принимает только одинаковые пароли хранилища
   и ключа. Проще всего на втором вопросе нажать Enter и затем в оба секрета
   GitHub вставить одну и ту же строку.

2. Закодируйте keystore в одну строку Base64:

   ```bash
   base64 -w 0 ababawa-release.jks > ababawa-release.jks.b64
   ```

   На macOS: `base64 -i ababawa-release.jks | tr -d '\n'`.

3. В GitHub откройте **Settings → Secrets and variables → Actions** и добавьте:

   | Secret | Что вставить |
   | --- | --- |
   | `ANDROID_KEYSTORE_BASE64` | содержимое `ababawa-release.jks.b64` |
   | `ANDROID_KEYSTORE_PASSWORD` | пароль из `Enter keystore password` |
   | `ANDROID_KEY_ALIAS` | alias ключа из команды выше: `ababawa` |
   | `ANDROID_KEY_PASSWORD` | пароль из `Enter key password for <ababawa>`; если нажали Enter — тот же, что у хранилища |

Не коммитьте `.jks`, `.keystore` и пароли. CI декодирует keystore во временный
файл, собирает `assembleRelease` и удаляет файл после сборки.

Для push в публичный APK добавьте ещё один секрет:

| Secret | Что вставить |
| --- | --- |
| `ANDROID_GOOGLE_SERVICES_JSON` | полное содержимое `android/app/google-services.json` |

CI записывает файл только на время сборки и удаляет его после. Если секрет не
задан, APK собирается без FCM. Серверу по-прежнему нужен отдельный Firebase
service-account JSON в `ABV_FCM_SERVICE_ACCOUNT_FILE`.

## Скачать APK на телефон

Workflow [`.github/workflows/android-apk.yml`](../.github/workflows/android-apk.yml)
публикует APK в GitHub Release `android-latest`.

### Прямая ссылка

`https://github.com/slaffka85/ababawa/releases/download/android-latest/ababawa.apk`

1. Откройте ссылку в браузере Android и скачайте `ababawa.apk`.
2. Если Android просит разрешение, включите **Install unknown apps** /
   **Установка неизвестных приложений** для браузера или Files, затем
   подтвердите установку.
3. Запустите **Ababawa**. Приложение само откроет `https://ababawa.tssv85.com`.

Страница релиза: `https://github.com/slaffka85/ababawa/releases/tag/android-latest`.
Рядом лежит копия с коротким SHA коммита, например `ababawa-4074855.apk`.

Push в `main` с изменениями Android обновляет `android-latest`. Можно также
запустить **Actions → Android APK → Run workflow** или запушить тег `android-v*`.

### Через артефакт GitHub Actions

На каждом запуске workflow кладёт APK в artifact `ababawa-apk`. На компьютере:
откройте run → Artifacts → скачайте zip → распакуйте `.apk`. С телефона zip из
Artifacts неудобен: GitHub отдаёт архив, а не сам APK. Для установки с телефона
используйте прямую ссылку выше.

На pull request workflow собирает artifact и не публикует GitHub Release.
VPS-деплой этот workflow не запускает и не меняет
`.github/workflows/deploy-vps.yml`.
