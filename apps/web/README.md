# Nibhrito Web App


## Bengali Corpus Manager (Android)

Open Bengali Corpus from the workspace navigation. The screen imports PDF and CSV files through the Android WebView file chooser, extracts text locally, proposes vocabulary, and stores the reviewable corpus as one JSON record in app-private IndexedDB.

New expressions remain pending until approved. Approved entries are available to the Bengali corpus retrieval package. Export a JSON backup before clearing Android app data or reinstalling.

Build a debug APK from a clean checkout:

    pnpm install --frozen-lockfile
    pnpm --filter @nibhrito/web android:build

The android:build script verifies the exported home, character, corpus, and session pages, creates the ignored Capacitor android/ project when it is missing, synchronizes the static Next.js export, enables HTTP for a user-configured local API, and runs Gradle assembleDebug. The APK is written to apps/web/android/app/build/outputs/apk/debug/app-debug.apk. This is an installable debug build, not a signed production release.

The Android app is a client, not a self-contained offline server: connect it to a reachable Nibhrito API (and its configured database/AI provider) from the app. Without a build-time API URL, Android prompts for one at first launch. After connecting, use **Change server** in the workspace navigation to update the address. HTTP is enabled to support a local-network API; use a trusted network and HTTPS where available. The API server remains responsible for PIN protection when accessed beyond loopback.

PDF.js extracts selectable PDF text only. Scanned PDFs require OCR, which is not bundled. Files are processed in the WebView and the corpus JSON is stored locally in IndexedDB. During chat, retrieved snippets can be sent to the selected AI provider; cloud providers may process those snippets off-device. Workbook import is currently unavailable.
