import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const listFiles = (dir) =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? listFiles(path) : [path];
  });

test('the service worker keeps every file the app needs', () => {
  const serviceWorker = readFileSync(join(root, 'sw.js'), 'utf8');
  const missing = ['js', 'css', 'fonts']
    .flatMap(listFiles)
    .filter((path) => !path.endsWith('LICENSE') && !serviceWorker.includes(`'${path}'`));
  assert.deepEqual(missing, []);
});
