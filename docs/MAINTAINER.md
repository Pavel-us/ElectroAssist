# Сопровождение репозитория ElectroAssist

## Первый push

1. Создайте репозиторий GitHub и загрузите содержимое каталога `ElectroAssist`.
2. Перед публичным открытием выполните все пункты [`PUBLICATION_CHECKLIST.md`](PUBLICATION_CHECKLIST.md).
3. Включите GitHub Actions.
4. Для GitHub Pages откройте **Settings → Pages** и выберите публикацию через **GitHub Actions**. Workflow `.github/workflows/pages.yml` публикует каталог `src/` после push в `main`.
5. После успешной публикации добавьте адрес Pages в поле Website/описание репозитория.

## CI и релизы

- `.github/workflows/ci.yml` запускает `npm ci`, `npm test` и `cargo test`.
- `.github/workflows/pages.yml` публикует браузерную версию.
- `.github/workflows/release.yml` собирает desktop-пакеты только при ручном запуске или push тега `v*`; для подписи автообновлений используется секрет `TAURI_SIGNING_PRIVATE_KEY` и манифест `latest.json`.
- Релиз создаётся тегом `v*`: `git tag vX.Y.Z && git push origin vX.Y.Z`. Workflow собирает черновик, который нужно проверить и опубликовать вручную. Не запускайте release workflow кнопкой вручную: имя тега берётся из названия ветки.
- Перед тегом поднимите версию командой `npm run meta:version -- X.Y.Z`, затем выполните `npm run meta:check`, `npm run stats:check`, `npm test` и дополните `CHANGELOG.md`.
- Windows-установщики не подписаны; Android release APK подписывается release-ключом из GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Keystore и пароли нельзя терять или коммитить; AAB для Google Play пока не собирается.

Для release workflow потребуется разрешение записи содержимого репозитория (используется `GITHUB_TOKEN`). Не выдавайте дополнительные права workflow без необходимости.

## Обработка обратной связи

1. Сначала воспроизведите проблему на указанной версии и зафиксируйте входные данные.
2. Для ошибки расчёта добавьте регрессионный тест до исправления.
3. После исправления выполните `npm test` и проверьте diff.
4. При необходимости сформируйте локальный каталог инструментов командой `npm run docs`; генерируемый файл не включается в репозиторий.
5. Отдельно фиксируйте ручную проверку GUI и сборки; автоматические тесты её не заменяют.

## Подпись установщиков

Подпись Windows-пакетов сертификатом в текущем workflow не настроена. Windows SmartScreen может показывать предупреждение для неподписанной сборки.
