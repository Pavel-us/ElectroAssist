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

/* Автообновление десктопа: подписанные артефакты, публичный ключ в конфиге,
 * приватный ключ только в GitHub Secrets, манифест latest.json в релизе. */
const workflow = read('.github/workflows/release.yml');
assert(tauri.bundle.createUpdaterArtifacts === true, 'Tauri must create signed updater artifacts');
assert(typeof tauri.plugins?.updater?.pubkey === 'string' && tauri.plugins.updater.pubkey.length > 100, 'Updater public key must be configured');
const decodedPub = Buffer.from(tauri.plugins.updater.pubkey, 'base64').toString('utf8');
assert(decodedPub.startsWith('untrusted comment: minisign public key'), 'Updater config must contain only the public key');
assert(Array.isArray(tauri.plugins.updater.endpoints) && tauri.plugins.updater.endpoints.includes('https://github.com/Pavel-us/ElectroAssist/releases/latest/download/latest.json'), 'Updater endpoint must point to the latest release manifest');
assert(/tauri-plugin-updater/.test(cargo), 'Desktop build must include the Tauri updater plugin');
assert(/app\.updater\(\)/.test(backend) && /update\s*\.\s*download\(/.test(backend), 'Backend must check and download verified updates through the updater plugin');
assert(/TAURI_SIGNING_PRIVATE_KEY: \$\{\{ secrets\.TAURI_SIGNING_PRIVATE_KEY \}\}/.test(workflow), 'Release workflow must use the signing key from GitHub Secrets');
assert(/includeUpdaterJson:\s*true/.test(workflow) && /updaterJsonPreferNsis:\s*true/.test(workflow), 'Release workflow must publish latest.json preferring NSIS on Windows');
assert(!/untrusted comment: rsign encrypted secret key/.test(read('src-tauri/tauri.conf.json')), 'Private signing key must never be stored in the repository');
assert(/id="updCheck"/.test(about) && /check_update/.test(about) && /install_update/.test(about), 'About window must offer update check and installation');

/* Публикация веб-версии: файл подтверждения Google, robots.txt, sitemap.xml
 * и базовые метаданные для поисковой выдачи. */
const googleFile = path.join(root, 'src', 'google71db1af66b1c480b.html');
assert(fs.existsSync(googleFile) && fs.readFileSync(googleFile, 'utf8').includes('google-site-verification: google71db1af66b1c480b.html'), 'Google verification HTML file must be published with the site');
assert(/<title>ElectroAssist[^<]*<\/title>/.test(html), 'Web page title must describe the application');
assert(/<meta name="description" content="[^"]*расч[её]т/i.test(html), 'Web page must have a descriptive meta description');
assert(/Sitemap: https:\/\/pavel-us\.github\.io\/ElectroAssist\/sitemap\.xml/.test(read('src/robots.txt')), 'robots.txt must link to the sitemap');
assert(/<loc>https:\/\/pavel-us\.github\.io\/ElectroAssist\/<\/loc>/.test(read('src/sitemap.xml')), 'sitemap.xml must include the site URL');

console.log(`Project constraints: version ${pkg.version} consistent across files; no active Modbus device I/O; reference calculators retained — PASS`);
