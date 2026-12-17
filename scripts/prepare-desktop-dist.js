'use strict';
/* Сборка каталога фронтенда для Tauri-приложения.
 *
 * В десктоп/Android кабельный каталог читается из встроенной SQLite-базы,
 * поэтому 37 МБ JSON-модулей данных в поставку приложения не входят. Веб-сборка
 * (GitHub Pages) и Node-тесты по-прежнему используют модули из src/.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const out = path.join(root, 'dist', 'desktop');
const EXCLUDE = new Set(['cable-catalog-data-core.js', 'cable-catalog-data-variants.js']);

fs.rmSync(out, {recursive: true, force: true});
fs.mkdirSync(out, {recursive: true});

let files = 0;
let bytes = 0;
let skipped = 0;
let skippedBytes = 0;

function copyDir(from, to) {
  for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(target, {recursive: true});
      copyDir(source, target);
      continue;
    }
    const size = fs.statSync(source).size;
    if (from === src && EXCLUDE.has(entry.name)) {
      skipped += 1;
      skippedBytes += size;
      continue;
    }
    fs.copyFileSync(source, target);
    files += 1;
    bytes += size;
  }
}

copyDir(src, out);
console.log(`desktop dist: ${files} files, ${(bytes / 1048576).toFixed(1)} MB; `
  + `excluded ${skipped} data modules, ${(skippedBytes / 1048576).toFixed(1)} MB`);
