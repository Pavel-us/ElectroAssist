# Сборка, тестирование и выпуск релизов

## Требования

- Node.js 20 или новее.
- Python 3 — для сборки кабельного каталога, справочника ПУЭ и SQLite-базы.
- Для настольной сборки: Rust toolchain и системные зависимости Tauri 2 для вашей ОС ([официальная инструкция](https://v2.tauri.app/start/prerequisites/)).
- Для Android: JDK 17, Android SDK, Android NDK и Rust-цель `aarch64-linux-android` ([официальная инструкция](https://v2.tauri.app/start/prerequisites/#configure-for-mobile-targets)).

## Основные команды

```bash
npm ci                 # установка зависимостей по lock-файлу
npm test               # автоматические проверки расчётов, справочников и интерфейсной логики
npm run dev            # запуск desktop-приложения через Tauri
npm run build          # сборка установщиков
```

На Windows сборка создаёт установщики MSI/NSIS и portable-вариант, на Linux Tauri формирует AppImage, deb и rpm.

Веб-версия — статические файлы из `src/`; её можно запустить любым локальным HTTP-сервером. Публикация через GitHub Pages описана в `.github/workflows/pages.yml` и выполняется при push в `main`.

## Проверки

- `npm test` — расчётные эталоны и границы, обработка некорректного ввода, видимость полей, нормативные связи, каталоги, ПУЭ, вики и отсутствие внешних ссылок в исходниках.
- `npm run audit` — сводка по реестру инструментов и контрольным примерам.
- `npm run meta:check` — проверка единой версии приложения и ссылок `src/config.js`.
- `npm run stats` — фактические числа реестра (инструменты, примеры, нормативные таблицы); `npm run stats:check` сверяет их с документацией.
- `npm run cable:validate` — проверка кабельной базы и SQLite-снимка.
- `cargo test --manifest-path src-tauri/Cargo.toml` — тесты Rust-бэкенда и встроенного кабельного каталога.

Порядок ручных и автоматических проверок: [`TEST_PLAN.md`](TEST_PLAN.md). Автоматические проверки не заменяют ручную проверку GUI и независимую инженерную приёмку.

## Сборка баз данных и модулей

```bash
npm run cable:rebuild       # кабельный каталог: JSON-модули, индекс и SQLite для Tauri
npm run protection:build    # модуль базы аппаратов защиты
npm run diagnostics:build   # модуль диагностической базы
npm run transformer:build   # модуль справочника трансформаторов
npm run data:build          # protection + diagnostics + transformer
npm run normative:build     # реестр привязок и числовые таблицы (data/normative)
```

Публичная сборка не содержит полных текстов нормативов и их читалок; полный локальный
корпус при наличии проверяется `scripts/normative/build.js` автоматически, но в
репозиторий не входит.

## Android

```bash
npm run tauri -- android init --ci
npm run tauri -- android build --ci --debug --apk --target aarch64
```

Команда с `--debug` предназначена для локальной отладочной сборки. Релизный APK собирает GitHub Actions в job `android`: после `android init` он патчит `src-tauri/gen/android/app/build.gradle.kts` скриптом `scripts/patch-android-signing.js`, кодирует keystore из GitHub Secrets во временный файл, собирает `--apk --target aarch64` без `--debug`, проверяет подпись через `apksigner verify` и публикует `ElectroAssist-Android-arm64-release.apk`.

Для release-подписи в GitHub Secrets должны быть заданы:

- `ANDROID_KEYSTORE_BASE64` — keystore в base64;
- `ANDROID_KEYSTORE_PASSWORD`;
- `ANDROID_KEY_ALIAS`;
- `ANDROID_KEY_PASSWORD`.

Keystore создаётся один раз и хранится вне репозитория:

```bash
keytool -genkeypair -v -keystore electroassist-release.jks \
  -alias electroassist -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 electroassist-release.jks > keystore.b64
```

Потеря keystore или пароля не позволит обновлять уже установленный APK с тем же `applicationId`. AAB для Google Play пока не собирается; в релизе публикуется подписанный APK для прямой установки.

## Релизы

Workflow релизов запускается при создании тега `v*`:

```bash
git tag -a vX.Y.Z -m "ElectroAssist X.Y.Z"
git push origin main
git push origin vX.Y.Z
```

Workflow собирает Windows-установщики и portable ZIP, Linux-пакеты (AppImage, deb, rpm) и подписанный Android release APK, создаёт черновик релиза. Черновик нужно проверить и опубликовать на странице Releases.

Перед тегом версия поднимается централизованно:

```bash
npm run meta:version -- X.Y.Z   # package.json, lock-файлы, Cargo, config.js, journal.js, README и docs
npm run meta:check              # проверка версии и ссылок
npm run stats:check             # проверка чисел в документации
```

После этого вручную дополните `CHANGELOG.md` и выполните `npm test`. Версии зависимостей в `Cargo.lock` и `package-lock.json` скрипт не меняет.

Автообновление desktop-версии использует `tauri-plugin-updater`. Публичный ключ хранится в `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), приватный — только в GitHub Secrets под именем `TAURI_SIGNING_PRIVATE_KEY`. Workflow подписывает обновляемые пакеты и публикует манифест `latest.json`; приложение проверяет его по адресу последнего опубликованного релиза. Приватный ключ нельзя менять или терять: без него существующие установки не смогут принять новые обновления. Windows обновляется через NSIS-установщик, Linux — через AppImage; Android проверяет последний опубликованный релиз через GitHub API и показывает баннер «Доступно обновление» со ссылкой на APK (`ElectroAssist-Android-arm64-release.apk`); скачивание и установка остаются на усмотрение пользователя, приложение не устанавливает APK само. Веб-версия в схему не входит. После установки обновления приложение автоматически перезапускается: на Windows временный PowerShell-скрипт ждёт выхода приложения, выполняет установщик NSIS и открывает обновлённый exe; на Linux отсоединённый `sh` ждёт выхода старого процесса, очищает AppImage-переменные окружения и запускает новую версию.

CI и релизный workflow: `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `.github/workflows/release.yml`. Подробнее о сопровождении: [`MAINTAINER.md`](MAINTAINER.md) и [`PUBLICATION_CHECKLIST.md`](PUBLICATION_CHECKLIST.md).
