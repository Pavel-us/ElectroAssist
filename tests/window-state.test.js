'use strict';
/* Состояние окна desktop-приложения сохраняется штатным Tauri-плагином;
 * Android-сборка его не подключает. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const cargo = fs.readFileSync(path.join(ROOT, 'src-tauri', 'Cargo.toml'), 'utf8');
const rust = fs.readFileSync(path.join(ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8');

assert.match(cargo, /tauri-plugin-window-state = "2"/, 'window-state plugin dependency is declared');
const desktopDeps = cargo.match(/\[target\.'cfg\(not\(target_os = "android"\)\)'\.dependencies\]([\s\S]*?)(?:\n\[|$)/);
assert.ok(desktopDeps, 'desktop dependency section exists');
assert.match(desktopDeps[1], /tauri-plugin-window-state = "2"/, 'plugin is restricted to desktop targets');
assert.match(rust, /tauri_plugin_window_state::Builder::default\(\)/, 'plugin is registered in desktop builder');
assert.match(rust, /StateFlags::SIZE\s*\|\s*tauri_plugin_window_state::StateFlags::POSITION\s*\|\s*tauri_plugin_window_state::StateFlags::MAXIMIZED/, 'window size, position and maximized state are persisted');
const desktopBuilder = rust.match(/#\[cfg\(not\(target_os = "android"\)\)\]\n\s*let builder = builder[\s\S]*?;/);
assert.ok(desktopBuilder, 'desktop builder is cfg-gated');
assert.match(desktopBuilder[0], /tauri_plugin_window_state::Builder::default\(\)/, 'window state plugin is only on desktop');

console.log('Window state: desktop size/position/maximized persistence configured — PASS');
