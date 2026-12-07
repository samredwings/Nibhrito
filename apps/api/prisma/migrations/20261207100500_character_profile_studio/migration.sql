ALTER TABLE "Character"
  ADD COLUMN "title" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "pronouns" TEXT,
  ADD COLUMN "species" TEXT,
  ADD COLUMN "occupation" TEXT,
  ADD COLUMN "appearance" TEXT,
  ADD COLUMN "scenario" TEXT,
  ADD COLUMN "greeting" TEXT,
  ADD COLUMN "exampleDialogue" TEXT,
  ADD COLUMN "keyMemories" TEXT,
  ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
