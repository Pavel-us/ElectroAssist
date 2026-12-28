#!/usr/bin/env node
'use strict';
/* Добавляет release-signingConfig в сгенерированный Tauri Android-проект.
 * Запускается после `tauri android init` в CI; значения ключа читаются
 * Gradle из переменных окружения и в репозиторий не записываются. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_GRADLE = path.join(ROOT, 'src-tauri', 'gen', 'android', 'app', 'build.gradle.kts');
const MARKER = '// ELECTROASSIST_RELEASE_SIGNING';

function patchAndroidGradle(filePath = DEFAULT_GRADLE) {
  const original = fs.readFileSync(filePath, 'utf8');
  if (original.includes(MARKER)) return {changed: false, path: filePath};
  if (!/\bandroid\s*\{/.test(original)) {
    throw new Error(`${filePath}: не найден блок android {`);
  }
  if (/\bsigningConfigs\s*\{/.test(original)) {
    throw new Error(`${filePath}: signingConfigs уже присутствует и не создан этим патчером`);
  }
  const androidStart = original.search(/\bandroid\s*\{/);
  const buildTypesIndex = original.indexOf('buildTypes {', androidStart);
  if (androidStart < 0 || buildTypesIndex < 0) {
    throw new Error(`${filePath}: не найден блок buildTypes внутри android {`);
  }
  const signingBlock = [
    `    ${MARKER}`,
    '    signingConfigs {',
    '        create("release") {',
    '            storeFile = file(System.getenv("ANDROID_KEYSTORE_PATH") ?: error("ANDROID_KEYSTORE_PATH is not set"))',
    '            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: error("ANDROID_KEYSTORE_PASSWORD is not set")',
    '            keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: error("ANDROID_KEY_ALIAS is not set")',
    '            keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: error("ANDROID_KEY_PASSWORD is not set")',
    '        }',
    '    }',
    ''
  ].join('\n');
  let patched = original.slice(0, buildTypesIndex) + signingBlock + original.slice(buildTypesIndex);
  const releaseMatch = patched.slice(buildTypesIndex).match(/getByName\("release"\)\s*\{/);
  if (!releaseMatch) {
    throw new Error(`${filePath}: внутри buildTypes не найден getByName("release")`);
  }
  const releaseIndex = buildTypesIndex + releaseMatch.index + releaseMatch[0].length;
  patched = patched.slice(0, releaseIndex) + '\n            signingConfig = signingConfigs.getByName("release")' + patched.slice(releaseIndex);
  fs.writeFileSync(filePath, patched);
  return {changed: true, path: filePath};
}

if (require.main === module) {
  try {
    const target = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_GRADLE;
    const result = patchAndroidGradle(target);
    console.log(result.changed ? `Android signing: release signingConfig added to ${target}` : `Android signing: ${target} already patched`);
  } catch (error) {
    console.error('patch-android-signing: ' + error.message);
    process.exit(1);
  }
}

module.exports = {patchAndroidGradle, DEFAULT_GRADLE, MARKER};
