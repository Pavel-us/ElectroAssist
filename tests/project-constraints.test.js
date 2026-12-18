const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));
const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
const cargo = read('src-tauri/Cargo.toml');
const backend = read('src-tauri/src/lib.rs');
const html = read('src/index.html');
const config = read('src/config.js');
const about = read('src/pilot.js');
const assert = (ok, message) => { if (!ok) throw new Error(message); };
assert(/^\d+\.\d+\.\d+$/.test(pkg.version), 'Package version is a semantic version');
/* Один источник истины — package.json. Версия в остальных файлах должна
 * совпадать с ним, иначе сборка и приложение разойдутся (например, печать
 * протокола покажет старую версию). */
const appVersion = pkg.version;
assert(tauri.version === appVersion, `Tauri version must match package.json (${appVersion})`);
assert(cargo.match(/^version = "([^"]+)"/m)?.[1] === appVersion, `Cargo.toml version must match package.json (${appVersion})`);
assert(new RegExp(`version:'${appVersion.replace(/\./g, '\\.')}'`).test(config), `src/config.js must declare version ${appVersion}`);
assert(new RegExp(`\\[\\[package\\]\\]\\nname = "elektropomoshnik"\\nversion = "${appVersion.replace(/\./g, '\\.')}"`).test(read('src-tauri/Cargo.lock')), `Cargo.lock workspace package must be ${appVersion}`);
assert(JSON.parse(read('package-lock.json')).version === appVersion, `package-lock.json must be ${appVersion}`);
assert(!/serialport\s*=/.test(cargo), 'Active serial-port dependency must be absent');
assert(!/modbus_(read|write)|list_ports|available_ports|open_port|transact\(/.test(backend), 'Desktop backend must not expose active Modbus I/O');
assert(!/modbus\.js/.test(html), 'Active Modbus panel script must not be loaded');
assert(!fs.existsSync(path.join(root, 'src/modbus.js')), 'Obsolete active Modbus panel source must be removed');
assert(/без активного подключения к оборудованию/.test(tauri.bundle.longDescription), 'Application description must state Modbus is reference-only');
assert(/без активного подключения к устройствам/.test(read('README.md')), 'README must document reference-only Modbus');
assert(/repo:'Pavel-us\/ElectroAssist'/.test(config), 'Application links must use the actual GitHub repository');
assert(/T\.filter\(t=>t\.s==='faults'\)\.length/.test(about), 'About window must derive the diagnostic scenario count from the registry');
assert(/Расчётных инструментов<\/span><b>'\+calc/.test(about), 'About window must display the calculation tool count');
assert(/Диагностических сценариев<\/span><b>'\+diag/.test(about), 'About window must display the diagnostic scenario count');
assert(/Всего инструментов<\/span><b>'\+T\.length/.test(about), 'About window must display the total tool registry count');
assert(/\/discussions/.test(about) && /\/issues\/new\/choose/.test(about), 'About window must link to Discussions and issue creation');
/* CSP запрещает встроенные скрипты, поэтому в index.html не должно быть
 * inline <script>, а все подключаемые файлы идут с defer. */
assert(typeof tauri.app?.security?.csp === 'string' && /default-src 'self'/.test(tauri.app.security.csp), 'Tauri CSP must be enabled');
/* Tauri добавляет nonce к статическому <style>, из-за чего 'unsafe-inline'
 * перестаёт действовать и в WebView блокируются динамические <style> и
 * inline-атрибуты style (ломается вёрстка в AppImage/Tauri). Отключаем
 * модификацию только для style-src; script-src остаётся строгим. */
const cspMod = tauri.app?.security?.dangerousDisableAssetCspModification;
assert(Array.isArray(cspMod) && cspMod.includes('style-src'), 'Tauri must not inject style nonces: style-src keeps unsafe-inline for dynamic UI styles');
assert(!cspMod.includes('script-src'), 'script-src CSP modification must stay enabled');
assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'index.html must not contain inline scripts');
const scriptTags = [...html.matchAll(/<script src="[^"]+"[^>]*><\/script>/g)].map(m => m[0]);
assert(scriptTags.length >= 30, 'index.html loads the script bundle');
assert(scriptTags.every(tag => /\bdefer\b/.test(tag)), 'all external scripts must use defer');

console.log(`Project constraints: version ${pkg.version} consistent across files; no active Modbus device I/O; reference calculators retained — PASS`);
