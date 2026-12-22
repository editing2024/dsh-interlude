// Build the DSH single-file web client from the verified parity runtime.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(dir);
const target = path.join(root, 'client.js');
const source = readFileSync(path.join(root, 'src', 'parity-runtime.js'), 'utf8');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.name !== 'dsh-interlude') throw Error('Expected the confirmed package name dsh-interlude');
if (!source.includes('id:"dsh-interlude"')) throw Error('Parity runtime module id mismatch');
if (!source.includes('id:"interlude-rink"')) throw Error('Parity runtime slot id mismatch');
if (/dsh-winter-composer|@local\/dsh-winter-composer|id:"winter-rink"/.test(source)) throw Error('Legacy identifier found in parity runtime');
const previous = existsSync(target) ? readFileSync(target, 'utf8') : null;
const sha256 = createHash('sha256').update(source).digest('hex');
if (previous === source) {
  console.log(JSON.stringify({ changed: false, length: source.length, sha256 }));
} else {
  writeFileSync(target, source);
  console.log(JSON.stringify({ changed: true, length: source.length, sha256 }));
}
