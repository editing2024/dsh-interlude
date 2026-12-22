// Build the DSH single-file web client from independent ES module sources.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(dir);
const read = relative => readFileSync(path.join(root, relative), 'utf8');
const modules = ['src/random.js', 'src/palette.js', 'src/ice.js', 'src/sprites.js', 'src/scenes.js', 'src/controller.js', 'src/host.js'];

function stripModuleSyntax(source) {
  return source.split('\n').map(line => {
    if (/^\s*import\s/.test(line)) return '';
    return line.replace(/^export\s+/, '');
  }).join('\n');
}
function build() {
  const pkg = JSON.parse(read('package.json'));
  const name = pkg.name;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw Error('Invalid package name: ' + name);
  if (name !== 'dsh-interlude') throw Error('Expected the confirmed package name dsh-interlude');
  const sources = modules.map(file => '// ' + file + '\n' + stripModuleSyntax(read(file))).join('\n');
  const head = [
    'window.__ModuleLoader__.load({',
    '  id:' + JSON.stringify(name) + ', factory(require){',
    '    "use strict";',
    '    const React=require("react");',
    sources,
    '    return {inject:["slots"],apply(ctx){',
    '      const name="conversation.input.overlay";',
    '      ctx.slots.inject(name,()=>ctx.slots.register({name,id:name,order:20},Interlude));',
    '    }};',
    '  }',
    '});',
    '',
  ].join('\n');
  // The legacy dismissal key is a sessionStorage identifier kept for migration
  // continuity only; it is not extracted runtime code and is intentionally allowed.
  if (/dsh-winter-composer|winter-rink|__WinterRuntime|runtime-core|google-symbols|WinterGoogleSymbols/.test(head)) {
    throw Error('Legacy or extracted runtime reference found in candidate bundle');
  }
  const target = path.join(root, 'client.js');
  const previous = existsSync(target) ? readFileSync(target, 'utf8') : null;
  if (previous === head) return { changed: false, length: head.length, sha256: createHash('sha256').update(head).digest('hex') };
  writeFileSync(target, head);
  return { changed: true, length: head.length, sha256: createHash('sha256').update(head).digest('hex') };
}

const result = build();
console.log(JSON.stringify(result));