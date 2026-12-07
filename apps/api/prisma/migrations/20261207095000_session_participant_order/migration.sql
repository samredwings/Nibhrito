ALTER TABLE "SessionParticipant"
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

WITH ordered_participants AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "sessionId" ORDER BY "id") - 1 AS "sortOrder"
  FROM "SessionParticipant"
)
UPDATE "SessionParticipant" AS participant
SET "sortOrder" = ordered_participants."sortOrder"
FROM ordered_participants
WHERE participant."id" = ordered_participants."id";

CREATE INDEX "SessionParticipant_sessionId_sortOrder_idx"
  ON "SessionParticipant"("sessionId", "sortOrder");
