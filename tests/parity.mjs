import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { cwd: root, stdio: 'pipe' });
const built = readFileSync(path.join(root, 'client.js'), 'utf8');
assert.match(built, /id:\s*"dsh-interlude"/);
assert.match(built, /interlude-actor-canvas/);
assert.match(built, /START_FRAME/);
for (const key of ['fish', 'kite', 'hockey', 'skate', 'skate2']) {
  assert.match(built, new RegExp('"' + key + '":\\{'));
}
assert.doesNotMatch(built, /dsh-winter-composer|@local\/dsh-winter-composer|id:"winter-rink"/);
assert.doesNotMatch(built, /winterIconFontBase64|d09GMgAB|__WinterRuntime|source-ZgM5id/);
execFileSync(process.execPath, ['--check', path.join(root, 'client.js')], { cwd: root, stdio: 'pipe' });
console.log('parity: atlas build verified without third-party font/runtime, ' + built.length + ' chars');
