CREATE TABLE "instructor_aliases" (
 "id" TEXT NOT NULL,
 "organizationId" TEXT NOT NULL,
 "nameKey" TEXT NOT NULL,
 "instructorId" TEXT NOT NULL,
 "originalInstructorId" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "instructor_aliases_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "instructor_aliases_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "instructor_aliases_organizationId_nameKey_key" ON "instructor_aliases"("organizationId", "nameKey");
CREATE INDEX "instructor_aliases_instructorId_idx" ON "instructor_aliases"("instructorId");
