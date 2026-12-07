ALTER TABLE "Character"
  ADD COLUMN "isDefaultUser" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "Character_single_default_user_idx"
  ON "Character" ("isDefaultUser")
  WHERE "isDefaultUser" = true;

ALTER TABLE "Session"
  ADD COLUMN "userCharacterId" TEXT,
  ADD COLUMN "userCharacterName" TEXT;

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_userCharacterId_fkey"
  FOREIGN KEY ("userCharacterId") REFERENCES "Character"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Session_userCharacterId_idx" ON "Session"("userCharacterId");
