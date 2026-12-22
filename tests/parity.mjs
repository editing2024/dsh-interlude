import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { cwd: root, stdio: 'pipe' });
const built = readFileSync(path.join(root, 'client.js'), 'utf8');
const source = readFileSync(path.join(root, 'src', 'parity-runtime.js'), 'utf8');
assert.equal(built, source);
assert.match(built, /id:"dsh-interlude"/);
assert.match(built, /id:"interlude-rink"/);
assert.doesNotMatch(built, /dsh-winter-composer|@local\/dsh-winter-composer|id:"winter-rink"/);
assert.ok(built.length > 400000, 'parity runtime must be the verified full client');
execFileSync(process.execPath, ['--check', path.join(root, 'client.js')], { cwd: root, stdio: 'pipe' });
console.log('parity: client.js matches the verified renderer, ' + built.length + ' chars');
