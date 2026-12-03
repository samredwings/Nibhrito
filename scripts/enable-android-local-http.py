#!/usr/bin/env python3
"""Permit HTTP to a user-configured LAN API in the debug Android WebView."""
from pathlib import Path
import sys

manifest = Path(sys.argv[1] if len(sys.argv) > 1 else 'apps/web/android/app/src/main/AndroidManifest.xml')
if not manifest.is_file():
    raise SystemExit(f'Android manifest not found: {manifest}')

source = manifest.read_text()
application_tag = '<application\n'
if application_tag not in source:
    raise SystemExit('Could not find the Android application element to patch')

if 'android:usesCleartextTraffic=' in source:
    if 'android:usesCleartextTraffic="true"' not in source:
        raise SystemExit('Android manifest explicitly disables cleartext traffic')
else:
    source = source.replace(application_tag, application_tag + '        android:usesCleartextTraffic="true"\n', 1)
    manifest.write_text(source)

print('Debug APK manifest allows HTTP for a user-configured local API URL.')
