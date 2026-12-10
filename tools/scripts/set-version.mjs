#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const version = process.argv[2];
if (!version) {
  console.error('Usage: node tools/scripts/set-version.mjs <version>');
  process.exit(1);
}

const pkgJsonPath = path.join(rootDir, 'packages', 'nativescript-meta-wearables', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
const previous = pkg.version;
pkg.version = version;
fs.writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + '\n');

console.log(`Updated ${pkg.name}: ${previous} -> ${version}`);
