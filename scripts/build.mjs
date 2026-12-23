// Build the DSH single-file web client from independent source modules and
// the local frame atlas. No external network assets or host source code.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(scriptsDir);
const target = path.join(root, 'client.js');
const checkOnly = process.argv.includes('--check');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.name !== 'dsh-interlude') throw Error('Expected the confirmed package name dsh-interlude');

function moduleSource(name) {
  const text = readFileSync(path.join(root, 'src', name), 'utf8');
  return text
    .replace(/^import\s+[^\n]+;\s*$/gm, '')
    .replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, '')
    .replace(/^export\s*\{[^}]*\};?\s*$/gm, '');
}

function loadAssets() {
  const assetDir = path.join(root, 'assets');
  const scenes = {};
  for (const name of ['fish', 'kite', 'hockey', 'skate', 'skate2']) {
    scenes[name] = JSON.parse(readFileSync(path.join(assetDir, `${name}.json`), 'utf8'));
    if (!Array.isArray(scenes[name].pages) || !scenes[name].pages.length) {
      throw Error(`Missing atlas pages: ${name}`);
    }
  }
  return {
    ...scenes,
    ice: readFileSync(path.join(assetDir, 'ice.png')).toString('base64'),
    frost: readFileSync(path.join(assetDir, 'frost.png')).toString('base64'),
  };
}

const controller = moduleSource('controller.js');
const settings = moduleSource('settings.js');
const engine = moduleSource('engine.js');
const host = moduleSource('host.js');
const assetsLiteral = JSON.stringify(loadAssets());

const client = `window.__ModuleLoader__.load({
  id: "dsh-interlude",
  factory(require){
    "use strict";
    const React = require("react");
    const ASSETS = ${assetsLiteral};

${controller}
${settings}
${engine}
${host}

    return { inject: ["slots"], apply(ctx) {
      const name = "conversation.input.overlay";
      ctx.slots.inject(name, () => ctx.slots.register({ name, id: "interlude-rink", order: 20 }, Interlude));
      const settingsName = "settings.section";
      ctx.slots.inject(settingsName, () => ctx.slots.register({ name: settingsName, id: "interlude", order: 36, label: () => "间奏 / Interlude" }, InterludeSettings));
      const iconName = "settings.section.icon";
      ctx.slots.inject(iconName, () => ctx.slots.register({ name: iconName, id: "interlude" }, InterludeIcon));
      const attachSettingsStyle = () => {
        if (typeof document === "undefined" || !document.head) return undefined;
        let node = document.getElementById("dsh-interlude-settings-style");
        if (!node) {
          node = document.createElement("style");
          node.id = "dsh-interlude-settings-style";
          node.textContent = SETTINGS_STYLE;
          document.head.appendChild(node);
        }
        return () => { const current = document.getElementById("dsh-interlude-settings-style"); if (current) current.remove(); };
      };
      if (typeof ctx.effect === "function") ctx.effect(attachSettingsStyle, "dsh-interlude: settings styles");
      else attachSettingsStyle();
    }};
  }
});
`;

const forbidden = [
  /winterIconFontBase64/,
  /d09GMgAB/,
  /dsh-winter-composer/,
  /id:"winter-rink"/,
  /__WinterRuntime/,
  /source-ZgM5id/,
];
for (const pattern of forbidden) {
  if (pattern.test(client)) throw Error(`Forbidden extracted runtime marker matched: ${pattern}`);
}

const sha256 = createHash('sha256').update(client).digest('hex');
const previous = existsSync(target) ? readFileSync(target, 'utf8') : null;
if (checkOnly) {
  if (previous !== client) throw Error('client.js is stale; run npm run build');
  execFileSync(process.execPath, ['--check', target], { stdio: 'pipe' });
  console.log(JSON.stringify({ ok: true, length: client.length, sha256 }));
} else if (previous === client) {
  console.log(JSON.stringify({ changed: false, length: client.length, sha256 }));
} else {
  writeFileSync(target, client);
  execFileSync(process.execPath, ['--check', target], { stdio: 'pipe' });
  console.log(JSON.stringify({ changed: true, length: client.length, sha256 }));
}
