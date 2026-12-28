import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** Resolve the Android SDK when the build host has not exported SDK variables. */
export function configureAndroidSdk({
  env = process.env,
  home = homedir(),
  platform = process.platform,
  exists = existsSync,
} = {}) {
  const configured = [env.ANDROID_HOME, env.ANDROID_SDK_ROOT]
    .filter(Boolean)
    .map((path) => resolve(path));
  const defaults = platform === 'darwin'
    ? [join(home, 'Library', 'Android', 'sdk')]
    : platform === 'win32'
      ? [join(home, 'AppData', 'Local', 'Android', 'Sdk')]
      : [join(home, 'Android', 'Sdk'), '/opt/android-sdk', '/usr/local/lib/android/sdk'];
  const sdkPath = [...configured, ...defaults].find((path) => exists(path));

  if (!sdkPath) return null;

  env.ANDROID_HOME ??= sdkPath;
  env.ANDROID_SDK_ROOT ??= sdkPath;
  return sdkPath;
}
