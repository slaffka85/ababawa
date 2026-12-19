# Android-клиент Ababawa

WebView-приложение в `android/`. Установленные и тестовые APK по умолчанию
открывают production VPS:

| Назначение | URL |
| --- | --- |
| Веб-клиент (то, что грузит Android) | `https://ababawa.tssv85.com` |
| REST API | `https://ababawa.tssv85.com/api/v1` |
| WebSocket | `wss://ababawa.tssv85.com/api/v1/ws` |

TLS на VPS завершает Nginx; сертификат Let's Encrypt для `ababawa.tssv85.com`
проверяется системным хранилищем Android. Отдельный API-хост приложению не нужен:
страница того же origin ходит в `/api/v1` и `/api/v1/ws`.

## Production и локальная разработка

Сборка без переопределений использует production URL.

Локальный адрес можно задать при сборке (приоритет сверху вниз):

1. Gradle property: `./gradlew assembleDebug -Pabv.serverUrl=http://10.0.2.2:5174`
2. `android/local.properties` (файл не коммитится):

   ```properties
   sdk.dir=/path/to/Android/Sdk
   abv.serverUrl=https://192.168.1.10:5174
   ```

3. Уже установленное приложение: долгое нажатие на экран открывает диалог
   «Адрес сервера». Значение сохраняется на устройстве.

Примеры локальных URL:

- эмулятор → Vite на компьютере: `http://10.0.2.2:5174`
- телефон в той же сети: `https://<LAN-IP>:5174` (режим `npm run localhttps`)
- production: `https://ababawa.tssv85.com`

Старые сохранённые адреса `https://192.168.1.222:5174` и ошибочный хост
`https://abavava.tssv85.com` автоматически заменяются на production URL.

Debug APK доверяет проектному CA из `res/raw/dev_ca.pem` для локального HTTPS.
Cleartext HTTP разрешён, чтобы можно было открыть LAN/эмулятор без TLS.

## Сборка APK

Нужны JDK 17+ и Android SDK Platform 36.

```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

Для FCM положите `android/app/google-services.json`. Без этого файла собирается
вариант без push.

## Скачать тестовый APK на телефон

Workflow [`.github/workflows/android-apk.yml`](../.github/workflows/android-apk.yml)
собирает debug APK, подписанный стандартным debug-ключом. Такой APK ставится на
телефон без отдельного release keystore.

### Через GitHub Releases (удобнее всего на телефоне)

1. Откройте на телефоне страницу релизов:
   `https://github.com/slaffka85/ababawa/releases`
2. Откройте prerelease `android-debug-latest` (свежая сборка `main`) или тег
   `android-v*`.
3. Скачайте `ababawa-debug.apk` (не zip-архив).
4. Откройте скачанный файл. Если Android просит разрешение, включите
   **Install unknown apps** / **Установка неизвестных приложений** для браузера
   или Files, затем подтвердите установку.
5. Запустите **Abavava**. Приложение само откроет `https://ababawa.tssv85.com`.

Push в `main` с изменениями Android публикует prerelease `android-debug-latest`.
Дополнительно можно запустить **Actions → Android APK → Run workflow** с
`publish_release` или запушить тег `android-v*`.

### Через артефакт GitHub Actions

На каждом запуске workflow кладёт APK в artifact `ababawa-debug-apk`. На
компьютере: откройте run → Artifacts → скачайте zip → распакуйте `.apk`.
С телефона zip из Artifacts неудобен: GitHub отдаёт архив, а не сам APK.
Поэтому для установки с телефона используйте Releases.

На pull request workflow собирает artifact. Push в `main` дополнительно
кладёт `.apk` в GitHub Releases. VPS-деплой этот workflow не запускает и не
меняет `.github/workflows/deploy-vps.yml`.
