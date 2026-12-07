CREATE TABLE "SceneRuntimeEvent" (
    "id" TEXT NOT NULL,
    "sceneStateId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SceneRuntimeEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SceneRuntimeEvent_sceneStateId_createdAt_idx"
ON "SceneRuntimeEvent"("sceneStateId", "createdAt");

ALTER TABLE "SceneRuntimeEvent"
ADD CONSTRAINT "SceneRuntimeEvent_sceneStateId_fkey"
FOREIGN KEY ("sceneStateId") REFERENCES "SceneState"("id") ON DELETE CASCADE ON UPDATE CASCADE;
