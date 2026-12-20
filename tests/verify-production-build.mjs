import { readFile, stat, readdir } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';

// Build-time only: never imported by the app or its Worker.
// Validate Nitro's real output, not Lovable's internal deployment metadata.
const output = resolve('dist');
const metadata = JSON.parse(await readFile(resolve(output, 'nitro.json'), 'utf8'));

function outputPath(value, label) {
  if (typeof value !== 'string' || !value) throw new Error(`Missing Nitro ${label}`);
  const path = resolve(output, value);
  const local = relative(output, path);
  if (local.startsWith('..') || isAbsolute(local)) {
    throw new Error(`Nitro ${label} must be inside dist`);
  }
  return path;
}

const entry = outputPath(metadata.serverEntry, 'serverEntry');
const publicDir = outputPath(metadata.publicDir, 'publicDir');
const entryInfo = await stat(entry);
if (!entryInfo.isFile() || entryInfo.size === 0) throw new Error('Nitro server bundle is empty');
const assets = await readdir(resolve(publicDir, 'assets'));
if (!assets.some(name => name.endsWith('.js'))) throw new Error('Client JavaScript assets are missing');

const syntax = spawnSync(process.execPath, ['--check', entry], { stdio: 'inherit' });
if (syntax.error) throw syntax.error;
if (syntax.status !== 0) throw new Error('Nitro server entry failed syntax validation');
console.log(`Production output verified: ${metadata.serverEntry}, ${assets.length} client assets`);