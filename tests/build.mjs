import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), '--check'], { cwd: root, stdio: 'pipe' });
const client = readFileSync(path.join(root, 'client.js'), 'utf8');
assert.equal(client.includes('id: "dsh-interlude"'), true);
assert.equal(client.includes('id: "interlude-rink"'), true);
assert.equal(client.includes('class InterludeController'), true);
assert.equal(client.includes('class AtlasEngine'), true);
assert.equal(client.includes('function Interlude()'), true);
assert.equal(client.includes('const ASSETS ='), true);
assert.ok(client.length > 30_000_000, 'embedded frame atlas must be present');
for (const marker of ['winterIconFontBase64', 'd09GMgAB', 'dsh-winter-composer', 'id:"winter-rink"', '__WinterRuntime']) {
  assert.equal(client.includes(marker), false, `forbidden marker: ${marker}`);
}
console.log(`build: client.js verified, ${client.length} chars`);
