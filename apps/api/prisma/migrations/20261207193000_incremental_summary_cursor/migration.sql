ALTER TABLE "Session"
ADD COLUMN "summaryMessageCount" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "Message_sessionId_createdAt_id_idx"
ON "Message"("sessionId", "createdAt", "id");
