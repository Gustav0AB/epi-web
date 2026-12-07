CREATE TABLE "instructors" ("id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "name" TEXT NOT NULL, "nameKey" TEXT NOT NULL, "isActive" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "instructors_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "instructors_organizationId_nameKey_key" ON "instructors"("organizationId", "nameKey");
CREATE TABLE "instructor_sites" ("instructorId" TEXT NOT NULL, "siteId" TEXT NOT NULL, CONSTRAINT "instructor_sites_pkey" PRIMARY KEY ("instructorId", "siteId"));
CREATE TABLE "course_instructors" ("instructorId" TEXT NOT NULL, "courseId" TEXT NOT NULL, "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "course_instructors_pkey" PRIMARY KEY ("instructorId", "courseId"));
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "instructor_sites" ADD CONSTRAINT "instructor_sites_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "instructor_sites" ADD CONSTRAINT "instructor_sites_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_instructors" ADD CONSTRAINT "course_instructors_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "instructors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_instructors" ADD CONSTRAINT "course_instructors_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course_editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
