import { access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const appRoot = process.cwd();
const androidRoot = resolve(appRoot, 'android');
const isWindows = process.platform === 'win32';
const pnpm = isWindows ? 'pnpm.cmd' : 'pnpm';

async function exists(path) {
  try { await access(path); return true; }
  catch { return false; }
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: isWindows
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' ' + args.join(' ') + ' failed with exit code ' + result.status);
  }
}

const androidExists = await exists(androidRoot);
console.log(androidExists
  ? 'Synchronizing the existing Capacitor Android project…'
  : 'Creating the Capacitor Android project for this checkout…');

run(pnpm, ['exec', 'cap', androidExists ? 'sync' : 'add', 'android'], appRoot);
run(
  isWindows ? 'gradlew.bat' : './gradlew',
  ['assembleDebug'],
  androidRoot
);

console.log('Android debug APK built: android/app/build/outputs/apk/debug/app-debug.apk');
