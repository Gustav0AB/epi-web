CREATE TABLE "cqs_result_corrections" (
 "id" TEXT NOT NULL,
 "definitionId" TEXT NOT NULL,
 "scopeKey" TEXT NOT NULL,
 "questionId" TEXT NOT NULL,
 "favorableOptions" JSONB,
 "inverse" BOOLEAN,
 "responseMappings" JSONB NOT NULL,
 "updatedBy" TEXT NOT NULL,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "cqs_result_corrections_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "cqs_result_corrections_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "survey_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "cqs_result_corrections_definitionId_scopeKey_questionId_key" ON "cqs_result_corrections"("definitionId", "scopeKey", "questionId");
CREATE INDEX "cqs_result_corrections_definitionId_scopeKey_idx" ON "cqs_result_corrections"("definitionId", "scopeKey");
