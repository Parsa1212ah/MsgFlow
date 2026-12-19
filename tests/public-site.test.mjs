import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const index = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const appShell = readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');

test('public site includes the complete product information architecture', () => {
  for (const section of ['about', 'how', 'features', 'use-cases', 'hardware', 'security', 'api', 'pricing', 'faq', 'contact']) {
    assert.match(index, new RegExp(`id="${section}"`), `missing #${section}`);
  }
  assert.ok((index.match(/data-fa=/g) || []).length >= 40, 'public copy must have Persian/English pairs');
  assert.match(index, /دستگاه SMSRelay/);
  assert.doesNotMatch(index, /ESP32|SIM800C/);
  assert.match(index, /سیم‌کارت خودتان/);
});

test('customer application exposes local preview routes without claiming production behavior', () => {
  for (const route of ['dashboard', 'devices', 'send', 'history', 'api', 'settings']) assert.match(app, new RegExp(`['"]${route}['"]`));
  assert.match(app, /localStorage/);
  assert.match(app, /no real SMS was sent/);
  assert.match(appShell, /app\.js/);
});
