#!/usr/bin/env node
/**
 * PRIVA Browser — App Management & Build API
 * Usage:
 *   node scripts/priva-manage.mjs <status|verify|build|apk|preview>
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(cmd) {
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

export function getAppStatus() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
  return {
    name: pkg.name,
    version: pkg.version,
    builds: {
      main: exists('dist-main/main/index.js'),
      renderer: exists('dist-renderer/index.html'),
      mobile: exists('dist-mobile/index.html'),
      androidSynced: exists('android/app/src/main/assets/public/index.html'),
      androidApk: exists('android/app/build/outputs/apk/debug/app-debug.apk'),
    },
  };
}

const action = (process.argv[2] || 'status').toLowerCase();

switch (action) {
  case 'status':
    console.log(JSON.stringify(getAppStatus(), null, 2));
    break;
  case 'verify':
    run(`${npmCmd} run typecheck`);
    run(`${npmCmd} run lint`);
    run(`${npmCmd} test`);
    break;
  case 'build':
    run(`${npmCmd} run build`);
    run(`${npmCmd} run mobile:sync`);
    break;
  case 'apk':
    run(`${npmCmd} run build:apk`);
    break;
  case 'preview':
    run(`${npmCmd} run preview:mobile`);
    break;
  default:
    console.error(`Unknown action "${action}". Use: status | verify | build | apk | preview`);
    process.exit(1);
}
