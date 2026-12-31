import { watch } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipFolder } from './zip.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');

const TARGETS = ['chrome', 'firefox'];
const FIREFOX = {
  id: 'tabdeck@ferhatmedtahar.dev',
  strict_min_version: '128.0',
  data_collection_permissions: { required: ['none'] }
};

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const named = args.filter((a) => !a.startsWith('--'));
const targets = named.length ? named : TARGETS;

for (const target of targets) {
  if (!TARGETS.includes(target)) {
    console.error(`Unknown target "${target}". Use one of: ${TARGETS.join(', ')}`);
    process.exit(1);
  }
}

function manifestFor(target, base, version) {
  const manifest = structuredClone(base);
  manifest.version = version;
  if (target === 'firefox') {
    manifest.background = { scripts: ['background/index.js'], type: 'module' };
    manifest.browser_specific_settings = { gecko: FIREFOX };
  } else {
    manifest.background = { service_worker: 'background/index.js', type: 'module' };
    manifest.minimum_chrome_version = '123';
  }
  return manifest;
}

async function build() {
  const started = Date.now();
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const base = JSON.parse(await readFile(path.join(srcDir, 'manifest.json'), 'utf8'));

  for (const target of targets) {
    const out = path.join(distDir, target);
    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });
    await cp(srcDir, out, { recursive: true });
    const manifest = manifestFor(target, base, pkg.version);
    await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

    if (flags.has('--zip')) {
      const file = path.join(distDir, `tabdeck-${target}-${pkg.version}.zip`);
      await zipFolder(out, file);
      console.log(`packed ${path.relative(root, file)}`);
    }
  }
  console.log(`built ${targets.map((t) => `dist/${t}`).join(', ')} in ${Date.now() - started}ms`);
}

await build();

if (flags.has('--watch')) {
  let timer = null;
  console.log('watching src/ for changes');
  watch(srcDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => build().catch((error) => console.error(error.message)), 100);
  });
}
