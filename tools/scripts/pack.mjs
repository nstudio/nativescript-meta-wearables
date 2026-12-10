#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const outDir = path.resolve(rootDir, process.argv[2] || 'packed');
const distDir = path.join(rootDir, 'dist', 'packages', 'nativescript-meta-wearables');

if (!fs.existsSync(path.join(distDir, 'package.json'))) {
  console.error('dist/packages/nativescript-meta-wearables not built. Run `npm run build` first.');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
execFileSync('npm', ['pack', '--pack-destination', outDir], {
  cwd: distDir,
  stdio: 'inherit',
});
