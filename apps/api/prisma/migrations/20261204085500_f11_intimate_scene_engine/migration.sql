ALTER TABLE "SceneState"
  ADD COLUMN "intimateModeEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "consentConfirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "completedAt" TIMESTAMP(3),
  ADD COLUMN "situation" TEXT;

CREATE TABLE "SceneTransition" (
  "id" TEXT NOT NULL,
  "sceneStateId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromPhase" TEXT,
  "toPhase" TEXT NOT NULL,
  "intensity" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SceneTransition_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SceneTransition_sceneStateId_createdAt_idx" ON "SceneTransition"("sceneStateId", "createdAt");

ALTER TABLE "SceneTransition" ADD CONSTRAINT "SceneTransition_sceneStateId_fkey" FOREIGN KEY ("sceneStateId") REFERENCES "SceneState"("id") ON DELETE CASCADE ON UPDATE CASCADE;
