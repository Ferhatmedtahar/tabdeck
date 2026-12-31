import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const zip = args.includes('--zip');
const named = args.filter((a) => !a.startsWith('--'));
const targets = named.length ? named : ['chrome', 'firefox'];

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const base = JSON.parse(await readFile(path.join(root, 'src/manifest.json'), 'utf8'));

for (const target of targets) {
  if (!['chrome', 'firefox'].includes(target)) throw new Error(`Unknown target: ${target}`);
  const out = path.join(root, 'dist', target);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(path.join(root, 'src'), out, { recursive: true });

  const manifest = structuredClone(base);
  manifest.version = pkg.version;
  if (target === 'firefox') {
    manifest.background = { scripts: ['background.js'], type: 'module' };
    manifest.browser_specific_settings = {
      gecko: {
        id: 'tabdeck@ferhatmedtahar.dev',
        strict_min_version: '128.0',
        data_collection_permissions: { required: ['none'] }
      }
    };
  } else {
    manifest.background = { service_worker: 'background.js', type: 'module' };
  }
  await writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  if (zip) {
    const file = path.join(root, 'dist', `tabdeck-${target}-${pkg.version}.zip`);
    await rm(file, { force: true });
    execFileSync('zip', ['-qr', file, '.'], { cwd: out });
    console.log(`zipped ${path.relative(root, file)}`);
  }
  console.log(`built dist/${target}`);
}
