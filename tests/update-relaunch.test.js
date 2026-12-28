'use strict';
/* После установки обновления десктоп должен сам запуститься заново:
 * Windows — скрытый PowerShell ждёт выхода приложения, ставит NSIS и открывает
 * новый exe; Linux — отсоединённый sh ждёт выхода старого процесса и запускает
 * новую версию без унаследованного AppImage-окружения. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const backend = fs.readFileSync(path.join(ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8');
const pilot = fs.readFileSync(path.join(ROOT, 'src', 'pilot.js'), 'utf8');
const buildDocs = fs.readFileSync(path.join(ROOT, 'docs', 'BUILD.md'), 'utf8');

assert.ok(/\.download\(\|_, _\| \{\}, \|\| \{\}\)/.test(backend), 'update bytes are downloaded and verified by the updater plugin');
assert.ok(!backend.includes('download_and_install'), 'built-in install path with implicit exit is not used');
assert.ok(backend.includes('update.install(&bytes)'), 'Linux installs the verified package explicitly');

assert.ok(backend.includes('fn prepare_windows_install'), 'Windows update staging is implemented');
assert.ok(backend.includes('powershell.exe') && backend.includes('-EncodedCommand'), 'Windows relaunch helper is launched via encoded PowerShell command');
assert.ok(backend.includes('CREATE_NO_WINDOW'), 'Windows helper runs without a console window');
assert.ok(backend.includes("Get-Process -Id $parentPid"), 'Windows helper waits for the current process to exit');
assert.ok(backend.includes("Start-Process -FilePath $installer -ArgumentList @('/P','/UPDATE') -Wait"), 'Windows installer runs passively and is awaited');
assert.ok(backend.includes("Start-Process -FilePath $launch"), 'Windows helper opens the updated application');
assert.ok(backend.includes('InstallLocation') && backend.includes("'ElectroAssist.exe'"), 'Windows helper resolves the installed executable path');
assert.ok(!/Start-Process[^\n]*\/R\b/.test(backend), 'Windows helper does not depend on NSIS /R relaunch');

assert.ok(backend.includes('fn schedule_linux_relaunch'), 'Linux relaunch watcher is implemented');
assert.ok(backend.includes("while kill -0 \"$parent\""), 'Linux watcher waits for the old process to exit');
assert.ok(backend.includes('appimage_clean_env(&mut command)'), 'Linux relaunch clears inherited AppImage library paths');
assert.ok(backend.includes('.env_remove("APPIMAGE")') && backend.includes('.env_remove("APPDIR")'), 'Linux relaunch removes AppImage mount markers');
assert.ok(backend.includes('exec "$target" "$@"'), 'Linux watcher starts the updated application');
assert.ok(backend.includes('app.exit(0)'), 'application exits gracefully after scheduling the relaunch');

assert.ok(backend.includes('fn windows_update_script_waits_installs_and_relaunches'), 'Rust test covers Windows update script');
assert.ok(backend.includes('fn linux_relaunch_script_waits_for_exit_and_execs_target'), 'Rust test covers Linux relaunch script');
assert.ok(/перезапуск/i.test(pilot), 'About window reports download, install and restart');

assert.ok(/перезапускается/i.test(buildDocs), 'BUILD.md documents automatic relaunch after update');

console.log('Обновление desktop: установка, ожидание выхода и автоматический перезапуск Windows/Linux — PASS');
