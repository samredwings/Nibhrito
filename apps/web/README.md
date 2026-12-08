# Nibhrito Web App


## Bengali Corpus Manager (Android)

Open Bengali Corpus from the workspace navigation. The screen imports PDF and CSV files through the Android WebView file chooser, extracts text locally, proposes vocabulary, and stores the reviewable corpus as one JSON record in app-private IndexedDB.

New expressions remain pending until approved. Approved entries are available to the Bengali corpus retrieval package. Export a JSON backup before clearing Android app data or reinstalling.

Build a debug APK from a clean checkout:

    pnpm install --no-frozen-lockfile
    pnpm --filter @nibhrito/web android:build

The android:build script creates the ignored Capacitor android/ project when it is missing, synchronizes the static Next.js export, and runs Gradle assembleDebug. The APK is written to apps/web/android/app/build/outputs/apk/debug/app-debug.apk.

PDF.js extracts selectable PDF text only. Scanned PDFs require OCR, which is not bundled. Files are processed in the WebView and the corpus JSON is stored locally in IndexedDB. During chat, retrieved snippets can be sent to the selected AI provider; cloud providers may process those snippets off-device. Workbook import is currently unavailable.
