#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[key] = next;
        i++;
      } else {
        out[key] = 'true';
      }
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const version = args.version;
const distTag = args['dist-tag'] || 'latest';
const outFile = args.out || 'release-notes.md';
const packageName = '@nstudio/nativescript-meta-wearables';
const changelogPath = path.join(rootDir, 'packages', 'nativescript-meta-wearables', 'CHANGELOG.md');

if (!version) {
  console.error('Missing --version');
  process.exit(1);
}

let section = '';
if (fs.existsSync(changelogPath)) {
  const content = fs.readFileSync(changelogPath, 'utf8');
  const lines = content.split(/\r?\n/);
  let capturing = false;
  const captured = [];
  for (const line of lines) {
    if (line.startsWith('## ')) {
      if (capturing) break;
      if (line === `## ${version}` || line.startsWith(`## ${version} `) || line.startsWith(`## [${version}]`)) {
        capturing = true;
        continue;
      }
    } else if (capturing) {
      captured.push(line);
    }
  }
  section = captured.join('\n').trim();
}

if (!section) {
  try {
    let range = '';
    try {
      const lastTag = execSync('git describe --tags --abbrev=0', { cwd: rootDir, encoding: 'utf8' }).trim();
      if (lastTag) range = `${lastTag}..HEAD`;
    } catch {
      range = '';
    }
    const logCmd = range
      ? `git log ${range} --pretty=format:"- %s (%h)"`
      : `git log -n 20 --pretty=format:"- %s (%h)"`;
    section = execSync(logCmd, { cwd: rootDir, encoding: 'utf8' }).trim();
  } catch {
    section = `- Release ${version}`;
  }
}

const repo = process.env.GITHUB_REPOSITORY || 'nstudio/nativescript-meta-wearables';
const notes = [
  `## ${packageName} ${version}`,
  '',
  section || `- Release ${version}`,
  '',
  '### Install',
  '',
  '```bash',
  `npm install ${packageName}@${version}`,
  '```',
  '',
  `- **npm:** https://www.npmjs.com/package/${packageName} (\`${distTag}\`)`,
  `- **Repository:** https://github.com/${repo}`,
  '',
].join('\n');

fs.writeFileSync(path.resolve(process.cwd(), outFile), notes, 'utf8');
console.log(`Generated release notes at ${outFile}`);
