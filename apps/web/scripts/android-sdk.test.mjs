import { describe, expect, it } from 'vitest';
import { configureAndroidSdk } from './android-sdk.mjs';

describe('configureAndroidSdk', () => {
  it('discovers the standard Linux SDK path when SDK variables are missing', () => {
    const env = {};
    const sdk = configureAndroidSdk({ env, home: '/home/tester', platform: 'linux', exists: (path) => path === '/opt/android-sdk' });

    expect(sdk).toBe('/opt/android-sdk');
    expect(env).toEqual({ ANDROID_HOME: '/opt/android-sdk', ANDROID_SDK_ROOT: '/opt/android-sdk' });
  });

  it('preserves an explicitly configured SDK path', () => {
    const env = { ANDROID_HOME: '/custom/android-sdk' };
    const sdk = configureAndroidSdk({ env, home: '/home/tester', platform: 'linux', exists: (path) => path === '/custom/android-sdk' });

    expect(sdk).toBe('/custom/android-sdk');
    expect(env.ANDROID_SDK_ROOT).toBe('/custom/android-sdk');
  });

  it('returns null when no SDK installation can be found', () => {
    const env = {};
    const sdk = configureAndroidSdk({ env, home: '/home/tester', platform: 'linux', exists: () => false });

    expect(sdk).toBeNull();
    expect(env).toEqual({});
  });
});
