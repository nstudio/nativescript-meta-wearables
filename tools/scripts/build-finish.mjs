#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const packageName = process.argv[2] || 'nativescript-meta-wearables';
const distDir = path.join(rootDir, 'dist', 'packages', packageName);
const publishingAssetsDir = path.join(rootDir, 'tools', 'assets', 'publishing');

if (fs.existsSync(publishingAssetsDir)) {
  for (const entry of fs.readdirSync(publishingAssetsDir)) {
    fs.copyFileSync(path.join(publishingAssetsDir, entry), path.join(distDir, entry));
  }
}

const distPkgJsonPath = path.join(distDir, 'package.json');
if (fs.existsSync(distPkgJsonPath)) {
  const pkg = JSON.parse(fs.readFileSync(distPkgJsonPath, 'utf8'));
  delete pkg.module;
  delete pkg.type;
  fs.writeFileSync(distPkgJsonPath, JSON.stringify(pkg, null, 2) + '\n');
}

console.log(`@nstudio/${packageName} ready to publish in ${path.relative(rootDir, distDir)}`);
