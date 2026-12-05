# Carnal Roulette integration

This directory preserves the complete source snapshot uploaded to Dropbox at
/carnal-roulette on 6 December 2026. The original paths, manifests, HTML,
JavaScript, CSS, architecture notes and test harness are retained under
source/ so the existing work is not lost or silently rewritten.

Nibhrito's production scene is implemented in
apps/web/src/features/scene/CarnalRouletteStage.tsx and is driven by the
persisted F-11 scene state/API. It uses the existing consent confirmation,
adult-cast eligibility gate, 1–10 intensity scale, five ordered phases and
server-recorded transition history.

The original standalone page is not loaded by the production application.
Its old asset upload and action runtime has a separate security and privacy
review recorded in SOURCE_AUDIT.md. Preserve the source as provenance; do
not treat the bundled tests/automated-test-script.js as a security suite.
