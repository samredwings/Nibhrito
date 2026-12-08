ALTER TABLE "Message"
  ADD CONSTRAINT "Message_participantId_fkey"
  FOREIGN KEY ("participantId") REFERENCES "SessionParticipant"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Memory"
  ADD CONSTRAINT "Memory_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Memory_sessionId_idx" ON "Memory"("sessionId");
