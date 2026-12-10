#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..', '..');
const packages = ['nativescript-meta-wearables'];
const symlinkDir = path.join(rootDir, 'node_modules', '@nstudio');

if (!fs.existsSync(symlinkDir)) {
  fs.mkdirSync(symlinkDir, { recursive: true });
}

for (const pkgName of packages) {
  const distPath = path.join(rootDir, 'dist', 'packages', pkgName);
  const symlinkPath = path.join(symlinkDir, pkgName);

  try {
    const stat = fs.lstatSync(symlinkPath);
    if (stat.isSymbolicLink() || stat.isDirectory()) {
      fs.rmSync(symlinkPath, { recursive: true, force: true });
    }
  } catch {
    // Does not exist yet
  }

  if (!fs.existsSync(distPath)) {
    fs.mkdirSync(distPath, { recursive: true });
    fs.writeFileSync(
      path.join(distPath, 'package.json'),
      JSON.stringify(
        {
          name: `@nstudio/${pkgName}`,
          version: '0.0.0-placeholder',
          main: 'index.js',
        },
        null,
        2
      )
    );
    fs.writeFileSync(path.join(distPath, 'index.js'), `// Placeholder — run npm run build\n`);
  }

  fs.symlinkSync(distPath, symlinkPath, 'dir');
  console.log(`Linked node_modules/@nstudio/${pkgName} -> dist/packages/${pkgName}`);
}
