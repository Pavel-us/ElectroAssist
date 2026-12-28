'use strict';
/* Android release APK: сборка и подпись выполняются в GitHub Actions,
 * keystore приходит из Secrets, Gradle патчится после android init. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const buildDocs = fs.readFileSync(path.join(ROOT, 'docs', 'BUILD.md'), 'utf8');
const maintainer = fs.readFileSync(path.join(ROOT, 'docs', 'MAINTAINER.md'), 'utf8');
const {patchAndroidGradle, MARKER} = require('../scripts/patch-android-signing.js');

/* Workflow: release-сборка, секреты и проверка подписи. */
for (const secret of ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']) {
  assert.ok(workflow.includes(`secrets.${secret}`), `workflow uses ${secret}`);
}
assert.ok(workflow.includes('printf \'%s\' "$ANDROID_KEYSTORE_BASE64" | base64 --decode'), 'keystore is decoded from the base64 secret in CI');
assert.ok(workflow.includes('node scripts/patch-android-signing.js'), 'workflow patches generated Gradle project after android init');
assert.ok(workflow.includes('npm run tauri -- android build --ci --apk --target aarch64'), 'release APK is built without --debug');
assert.ok(!workflow.includes('--debug --apk'), 'workflow no longer builds a debug APK');
assert.ok(!workflow.includes('Android-arm64-debug.apk'), 'debug APK artifact name is removed');
assert.ok(workflow.includes('apksigner') && workflow.includes('verify --verbose --print-certs'), 'workflow verifies APK signature');
assert.ok(workflow.includes("find src-tauri/gen/android/app/build/outputs/apk -type f -path '*/release/*.apk'"), 'workflow finds the release APK in the Tauri universal output directory');
assert.ok(workflow.includes("grep -qi 'CN=Android Debug'"), 'workflow rejects debug-signed APK');
assert.ok(workflow.includes('dist/ElectroAssist-Android-arm64-release.apk'), 'workflow publishes signed release APK');
assert.ok(workflow.includes('if: always()') && workflow.includes('rm -f "${RUNNER_TEMP}/electroassist-release.jks"'), 'temporary keystore is removed');

/* Документация отражает release APK и секреты. */
assert.ok(!/debug APK|тестовый ARM64 APK|Android-arm64-debug/i.test(readme + '\n' + buildDocs), 'docs do not advertise debug APK');
assert.ok(readme.includes('Подписанный ARM64 release APK'), 'README lists signed release APK');
assert.ok(buildDocs.includes('ANDROID_KEYSTORE_BASE64') && buildDocs.includes('patch-android-signing.js'), 'BUILD.md documents signing');
assert.ok(maintainer.includes('Android release APK подписывается'), 'MAINTAINER.md documents Android signing');

/* Патчер Gradle работает на структуре шаблона Tauri и идемпотентен. */
const fixture = `import java.util.Properties
android {
    compileSdk = 37
    defaultConfig {
        versionName = "1.0"
    }
    buildTypes {
        getByName("debug") {
            isDebuggable = true
        }
        getByName("release") {
            optimization {
               enable = true
            }
            proguardFiles(*fileTree(".") { include("**/*.pro").files.toTypedArray())
        }
    }
}
`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ea-android-signing-'));
try {
  const gradle = path.join(temp, 'build.gradle.kts');
  fs.writeFileSync(gradle, fixture);
  const first = patchAndroidGradle(gradle);
  assert.equal(first.changed, true);
  const patched = fs.readFileSync(gradle, 'utf8');
  assert.equal((patched.match(new RegExp(MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length, 1, 'marker is inserted once');
  assert.match(patched, /signingConfigs \{\n\s+create\("release"\) \{\n\s+storeFile = file\(System\.getenv\("ANDROID_KEYSTORE_PATH"\)/);
  assert.match(patched, /keyAlias = System\.getenv\("ANDROID_KEY_ALIAS"\)/);
  assert.match(patched, /getByName\("release"\) \{\n\s+signingConfig = signingConfigs\.getByName\("release"\)/);
  assert.ok(patched.indexOf('signingConfigs {') < patched.indexOf('buildTypes {'), 'signingConfigs declared before buildTypes');
  const second = patchAndroidGradle(gradle);
  assert.equal(second.changed, false, 'patch is idempotent');
  assert.equal(fs.readFileSync(gradle, 'utf8'), patched);
} finally {
  fs.rmSync(temp, {recursive: true, force: true});
}

console.log('Android release APK: CI-сборка без --debug, Secrets-подпись, apksigner и патчер Gradle — PASS');
