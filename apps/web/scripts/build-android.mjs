import { access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { configureAndroidSdk } from './android-sdk.mjs';

const appRoot = process.cwd();
const androidSdk = configureAndroidSdk();
if (androidSdk) {
  console.log(`Using Android SDK at ${androidSdk}`);
} else {
  throw new Error('Android SDK not found. Set ANDROID_HOME or ANDROID_SDK_ROOT, or install it in a standard SDK location.');
}
const androidRoot = resolve(appRoot, 'android');
const isWindows = process.platform === 'win32';
const pnpm = isWindows ? 'pnpm.cmd' : 'pnpm';
const python = isWindows ? 'python' : 'python3';
const requiredExportFiles = [
  'index.html',
  'characters/index.html',
  'characters/new/index.html',
  'characters/edit/index.html',
  'corpus/index.html',
  'sessions/view/index.html',
];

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
for (const file of requiredExportFiles) {
  if (!(await exists(resolve(appRoot, 'dist', file)))) {
    throw new Error(`Static app export is missing dist/${file}. Run the web build before building Android.`);
  }
}

console.log(androidExists
  ? 'Synchronizing the existing Capacitor Android project…'
  : 'Creating the Capacitor Android project for this checkout…');

run(pnpm, ['exec', 'cap', androidExists ? 'sync' : 'add', 'android'], appRoot);
run(python, [
  resolve(appRoot, '../../scripts/enable-android-local-http.py'),
  resolve(androidRoot, 'app/src/main/AndroidManifest.xml'),
], appRoot);
run(
  isWindows ? 'gradlew.bat' : './gradlew',
  ['assembleDebug'],
  androidRoot
);

console.log('Android debug APK built: android/app/build/outputs/apk/debug/app-debug.apk');
