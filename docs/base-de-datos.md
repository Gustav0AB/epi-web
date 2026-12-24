# Base de datos y diccionario Prisma

PostgreSQL y `apps/api/prisma/schema.prisma` son la fuente de verdad. Este diccionario reproduce las declaraciones del esquema; `?` indica opcional y `[]` lista. Las columnas con `@relation`, índices, `@@unique`, `@@map` y acciones de borrado están incluidas tal como se definen. Los campos `Json` requieren consultar sus esquemas Zod/servicios: no implican una estructura inmutable entre versiones.

## Relaciones principales

- `Organization` agrupa sitios, usuarios y categorías; `CategorySite` vincula categorías con sitios.
- `JotformAccount` y `JotformForm` identifican el origen; `SurveyDefinition` versiona el instrumento y contiene `Question`/`Weight`.
- `Submission` conserva origen, contexto, estado y revisión; `Answer`, `Participant` y `AggregatedResult` aportan detalle.
- `CourseEdition` tiene una definición principal; `CourseApplication` organiza contexto/momento y `CourseMembership` liga cada envío. `CourseComplement` asocia instrumentos complementarios.
- `Instructor`, `InstructorSite`, `CourseInstructor` y `CqsInstructorIdentity` sostienen la asociación de nombres de CQS.
- `AssistantImport`/`AssistantImportItem` guardan avance y checkpoints; las publicaciones guardan instantáneas. `AuditLog` registra acciones.

La publicación y los resultados históricos no deben reinterpretarse automáticamente con una definición nueva. Las operaciones de actualización usan revisiones y validaciones. Consulta [evaluaciones](evaluaciones-flujo.md) antes de tocar datos.

## Configuración CQS y trazabilidad

`SurveyDefinition.cqsMapping` es JSON validado por `CqsMappingSchema`: identifica grupo, actividad y participantes, hasta tres instructores, preguntas de curso/desarrollo profesional y usos en reporte. Para `overall_satisfaction`, `activity_satisfaction` y `recommendation`, cada entrada de `reportUses` puede guardar `favorableOptions` y `excludedOptions`; ambas listas contienen valores originales de las opciones de esa pregunta. Las demás opciones válidas son no favorables. La configuración pertenece a la definición/version, no a la respuesta ni al curso; no se requiere una tabla nueva para estas listas.

`CourseComplement` identifica el instrumento asociado; `CourseApplication` y `CourseMembership` indican qué envíos pertenecen al curso. La membresía es única por envío. Desvincular conserva `Submission`, incrementa su revisión y establece `autoCourseDisabled` para impedir una reasignación automática. Los enlaces y retiros registran auditoría; la agrupación manual se registra en los metadatos de confirmación disponibles. No editar estas relaciones directamente para resolver un caso operativo.

Una `CourseEditionPublication` contiene una instantánea: cambios posteriores en definiciones, membresías o borradores no reescriben publicaciones guardadas. El comportamiento y los límites se describen en [casos particulares](casos-particulares.md).

## Declaraciones

### User (model)

```prisma
model User {
  id                          String               @id @default(uuid())
  name                        String
  username                    String               @unique
  email                       String               @unique
  password                    String
  role                        Role                 @default(FUNCTIONALITY_USER)
  institutionalPosition       String?
  isActive                    Boolean              @default(true)
  mustChangePassword          Boolean              @default(false)
  failedLoginAttempts         Int                  @default(0)
  lockedUntil                 DateTime?
  sessionValidAfter           DateTime?
  organizationId              String?
  organization                Organization?        @relation(fields: [organizationId], references: [id])
  siteIds                     String[]             @default([])
  excludedSiteIds             String[]             @default([]) // histórico: sustituido por siteIds
  excludedSurveyDefinitionIds String[]             @default([]) // encuestas específicas que este usuario NO puede ver
  userFeatures                UserFeature[]
  userReportTemplates         UserReportTemplate[]
  assignedReports             AssignedReport[]
  createdAt                   DateTime             @default(now())
  updatedAt                   DateTime             @updatedAt
  @@map("users")
}
```

### Organization (model)

```prisma
model Organization {
  id         String     @id @default(uuid())
  name       String     @unique
  isActive   Boolean    @default(true)
  users      User[]
  sites      Site[]
  categories Category[]
  instructors Instructor[]
  createdAt  DateTime   @default(now())
  @@map("organizations")
}
```

### Feature (model)

```prisma
model Feature {
  id           String        @id @default(uuid())
  key          String        @unique
  name         String
  description  String?
  userFeatures UserFeature[]
  createdAt    DateTime      @default(now())
  @@map("features")
}
```

### UserFeature (model)

```prisma
model UserFeature {
  id         String   @id @default(uuid())
  userId     String
  featureKey String
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  feature    Feature  @relation(fields: [featureKey], references: [key], onDelete: Cascade)
  createdAt  DateTime @default(now())
  @@unique([userId, featureKey])
  @@map("user_features")
}
```

### Role (enum)

```prisma
enum Role {
  SYSTEM_ADMIN
  ORG_ADMIN
  REPORT_VIEWER
  FUNCTIONALITY_USER
}
```

### ReportTemplate (model)

```prisma
model ReportTemplate {
  id                  String               @id @default(uuid())
  key                 String               @unique
  name                String
  description         String?
  userReportTemplates UserReportTemplate[]
  createdAt           DateTime             @default(now())
  @@map("report_templates")
}
```

### UserReportTemplate (model)

```prisma
model UserReportTemplate {
  id             String         @id @default(uuid())
  userId         String
  templateKey    String
  user           User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  reportTemplate ReportTemplate @relation(fields: [templateKey], references: [key], onDelete: Cascade)
  createdAt      DateTime       @default(now())
  @@unique([userId, templateKey])
  @@map("user_report_templates")
}
```

### Site (model)

```prisma
model Site {
  instructorLinks InstructorSite[]
  categoryLinks CategorySite[]
  courseEditions CourseEdition[]
  programs String[] @default(["Local", "Visiting", "Otro"])
  activityTypes String[] @default([])
  activities String[] @default([])
  coursePublications CoursePublication[]
  courseExpectations CourseExpectation[]
  id                String             @id @default(uuid())
  name              String             @unique
  isActive          Boolean            @default(true)
  organizationId    String?
  organization      Organization?      @relation(fields: [organizationId], references: [id])
  surveyDefinitions SurveyDefinition[]
  createdAt         DateTime           @default(now())
  @@map("sites")
}
```

### Category (model)

```prisma
model Category {
  siteLinks CategorySite[]
  id             String       @id @default(uuid())
  name           String
  subcategory    String?
  isActive       Boolean      @default(true)
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id])
  createdAt      DateTime     @default(now())
  @@unique([organizationId, name, subcategory])
  @@map("categories")
}
```

### Instructor (model)

```prisma
model Instructor {
  id String @id @default(uuid())
  organizationId String
  organization Organization @relation(fields: [organizationId], references: [id], onDelete: Restrict)
  name String
  nameKey String
  isActive Boolean @default(true)
  createdAt DateTime @default(now())
  sites InstructorSite[]
  courses CourseInstructor[]
  cqsIdentities CqsInstructorIdentity[]
  @@unique([organizationId, nameKey])
  @@map("instructors")
}
```

### InstructorSite (model)

```prisma
model InstructorSite {
  instructorId String
  siteId String
  instructor Instructor @relation(fields: [instructorId], references: [id], onDelete: Cascade)
  site Site @relation(fields: [siteId], references: [id], onDelete: Restrict)
  @@id([instructorId, siteId])
  @@map("instructor_sites")
}
```

### CourseInstructor (model)

```prisma
model CourseInstructor {
  instructorId String
  courseId String
  instructor Instructor @relation(fields: [instructorId], references: [id], onDelete: Restrict)
  course CourseEdition @relation(fields: [courseId], references: [id], onDelete: Restrict)
  createdBy String
  createdAt DateTime @default(now())
  @@id([instructorId, courseId])
  @@map("course_instructors")
}
```

### CqsInstructorIdentity (model)

```prisma
model CqsInstructorIdentity {
  courseId String
  nameKey String
  sourceName String
  instructorId String
  course CourseEdition @relation(fields: [courseId], references: [id], onDelete: Restrict)
  instructor Instructor @relation(fields: [instructorId], references: [id], onDelete: Restrict)
  createdBy String
  createdAt DateTime @default(now())
  @@id([courseId, nameKey])
  @@index([instructorId])
  @@map("cqs_instructor_identities")
}
```

### CategorySite (model)

```prisma
model CategorySite {
  categoryId String
  siteId String
  category Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  site Site @relation(fields: [siteId], references: [id], onDelete: Cascade)
  @@id([categoryId, siteId])
  @@index([siteId])
  @@map("category_sites")
}
```

### InstitutionalPosition (model)

```prisma
model InstitutionalPosition {
  id        String   @id @default(uuid())
  name      String   @unique
  createdAt DateTime @default(now())
  @@map("institutional_positions")
}
```

### JotformForm (model)

```prisma
model JotformForm {
  createdAt String?
  updatedAt String?
  submissionCount Int?
  lastSubmission String?
  url String?
  labelIds String[] @default([])
  setupDraft Json?
  setupRevision Int @default(0)
  id         String   @id // formID de Jotform
  title      String
  status     String // ACTIVE | DISABLED | DELETED, tal como lo manda Jotform
  accountId  String?
  account    JotformAccount? @relation(fields: [accountId], references: [id], onDelete: SetNull)
  importedAt DateTime @default(now())
  syncedAt   DateTime @default(now())
  @@index([accountId])
  @@map("jotform_forms")
}
```

### JotformAccount (model)

```prisma
model JotformAccount {
  excludedLabelIds String[] @default([])
  includedLabelIds String[] @default([])
  labelSelectionMode String @default("exclude")
  id        String   @id @default(uuid())
  name      String
  apiKey    String   @unique
  forms     JotformForm[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@map("jotform_accounts")
}
```

### CatalogField (model)

```prisma
model CatalogField {
  id        String   @id @default(uuid())
  key       String   @unique // versión normalizada de CATALOG_DATA, ej. "GRUPO"
  label     String // texto de la pregunta tal como viene de Jotform, ej. "Grupo"
  options   String[] @default([]) // opciones combinadas (dedup) de todos los forms vistos
  updatedAt DateTime @updatedAt
  createdAt DateTime @default(now())
  @@map("catalog_fields")
}
```

### SurveySetupOption (model)

```prisma
model SurveySetupOption {
  id   String @id @default(uuid())
  kind String
  key  String
  name String
  @@unique([kind, key])
  @@map("survey_setup_options")
}
```

### SurveyDefinition (model)

```prisma
model SurveyDefinition {
  courseComplements CourseComplement[]
  primaryCourses CourseEdition[]
  primaryRelations InstrumentRelation[] @relation("PrimaryInstrument")
  complementaryRelations InstrumentRelation[] @relation("ComplementInstrument")
  courseApplications CourseApplication[]
  matrixDefaults Json?
  cqsMapping Json?
  configurationVersion Int?
  assistantImport AssistantImport?
  categoryWeights Json?
  subcategoryWeights Json?
  analysisWeights Json?
  sourceContract Json?
  sourceConditions String?
  programName String?
  instrumentKind String?
  activityType String?
  description String?
  timeZone String?
  instrumentName String?
  activityName String?
  id            String       @id @default(uuid())
  siteId        String
  site          Site         @relation(fields: [siteId], references: [id], onDelete: Cascade)
  jotformFormId String // el formID que envía el webhook de Jotform
  type          SurveyType   @default(LOCAL)
  version       Int          @default(1)
  openQuestionsSummary String?
  questions     Question[]
  submissions   Submission[]
  createdAt     DateTime     @default(now())
  @@unique([jotformFormId, version])
  @@map("survey_definitions")
}
```

### QuestionRole (enum)

```prisma
enum QuestionRole {
  GENDER
  AGE
  EXCLUDED
  ACTIVITY
  SCHOOL_GROUP
  SCORED
  INFORMATIONAL
  IDENTIFIER
  MOMENT
  FILTER
}
```

### Question (model)

```prisma
model Question {
  sourceContext Json?
  matrixOverride Boolean @default(false)
  classification Json?
  analysisScoring Json?
  analysisParticipation Json?
  isFilter           Boolean @default(false)
  visibility         Json?
  id                 String           @id @default(uuid())
  surveyDefinitionId String
  surveyDefinition   SurveyDefinition @relation(fields: [surveyDefinitionId], references: [id], onDelete: Cascade)
  externalId         String // id/nombre del campo tal como llega en el JSON de Jotform
  text               String
  type               QuestionType
  role               QuestionRole @default(SCORED)
  momentMappings     Json @default("[]")
  optionLabels       Json @default("[]")
  options            String[]         @default([]) // opciones de Jotform (radio/dropdown/checkbox) — solo se usa como sugerencia para ONE_ANSWER.correctAnswer
  weight             Weight? // no aplica a OPEN_TEXT (se revisan manualmente, no se ponderan)
  answers            Answer[]
  createdAt          DateTime         @default(now())
  @@unique([surveyDefinitionId, externalId])
  @@map("questions")
}
```

### Weight (model)

```prisma
model Weight {
  factor        Int      @default(1)
  id            String   @id @default(uuid())
  questionId    String   @unique
  question      Question @relation(fields: [questionId], references: [id], onDelete: Cascade)
  category      String
  subcategory   String?
  maxScore      Float
  correctAnswer String? // solo ONE_ANSWER
  createdAt     DateTime @default(now())
  @@map("weights")
}
```

### Submission (model)

```prisma
model Submission {
  responseFingerprint String?
  courseMembership CourseMembership?
  reviewGender String?
  reviewAge Int?
  reviewActivity String?
  reviewSchool String?
  reviewDate String?
  contextRevision Int @default(0)
  reviewMoment SurveyMoment?
  reviewExcluded Boolean @default(false)
  autoCourseDisabled Boolean @default(false)
  reviewedBy String?
  reviewedAt DateTime?
  id                  String             @id @default(uuid())
  jotformSubmissionId String             @unique
  surveyDefinitionId  String?
  surveyDefinition    SurveyDefinition?  @relation(fields: [surveyDefinitionId], references: [id])
  participantId       String?
  participant         Participant?       @relation(fields: [participantId], references: [id])
  rawJsonData         Json // el JSON crudo — nunca se pierde
  isPre               Boolean? // true = pre-actividad, false = post; null = desconocido
  surveyMoment        SurveyMoment      @default(UNKNOWN)
  status              SubmissionStatus   @default(PENDIENTE_CONFIGURACION)
  processingError     String? // detalle cuando status = ERROR, para revisión manual
  isDuplicate         Boolean            @default(false) // mismo participante+encuesta+momento ya procesado antes
  answers             Answer[]
  results             AggregatedResult[]
  receivedAt          DateTime           @default(now())
  processedAt         DateTime?
  @@index([surveyDefinitionId, responseFingerprint])
  @@map("submissions")
}
```

### Participant (model)

```prisma
model Participant {
  id          String       @id @default(uuid())
  externalId  String       @unique // participant_id de Jotform
  name        String?
  age         Int?
  gender      String?
  school      String?
  groupName   String?
  submissions Submission[]
  @@map("participants")
}
```

### Answer (model)

```prisma
model Answer {
  rawValue Json?
  id           String     @id @default(uuid())
  submissionId String
  submission   Submission @relation(fields: [submissionId], references: [id], onDelete: Cascade)
  questionId   String
  question     Question   @relation(fields: [questionId], references: [id])
  value        String
  @@map("answers")
}
```

### AggregatedResult (model)

```prisma
model AggregatedResult {
  id              String     @id @default(uuid())
  submissionId    String
  submission      Submission @relation(fields: [submissionId], references: [id], onDelete: Cascade)
  category        String
  subcategory     String?
  calculatedScore Float
  maxPossible     Float      @default(0) // suma de maxScore de las preguntas respondidas (las en blanco no cuentan)
  isPrePost       Boolean    @default(false)
  createdAt       DateTime   @default(now())
  @@map("aggregated_results")
}
```

### AuditLog (model)

```prisma
model AuditLog {
  id                  String   @id @default(uuid())
  actorId             String?
  actorUsername       String
  actorRole           String
  actorOrganizationId String?
  action              String
  targetType          String?
  targetId            String?
  metadata            Json?
  createdAt           DateTime @default(now())
  @@index([actorId])
  @@index([action])
  @@index([createdAt])
  @@map("audit_logs")
}
```

### AssignedReport (model)

```prisma
model AssignedReport {
  id          String                  @id @default(uuid())
  userId      String
  user        User                    @relation(fields: [userId], references: [id], onDelete: Cascade)
  templateKey String
  title       String
  status      ReportAssignmentStatus  @default(PENDING)
  filters     Json?
  textContent Json?
  version     Int                     @default(1)
  versions    AssignedReportVersion[]
  createdAt   DateTime                @default(now())
  updatedAt   DateTime                @updatedAt
  @@map("assigned_reports")
}
```

### AssignedReportVersion (model)

```prisma
model AssignedReportVersion {
  id            String                 @id @default(uuid())
  reportId      String
  report        AssignedReport         @relation(fields: [reportId], references: [id], onDelete: Cascade)
  version       Int
  title         String
  status        ReportAssignmentStatus
  filters       Json?
  textContent   Json?
  actorId       String?
  actorUsername String
  createdAt     DateTime               @default(now())
  @@unique([reportId, version])
  @@map("assigned_report_versions")
}
```

### ReportAssignmentStatus (enum)

```prisma
enum ReportAssignmentStatus {
  PENDING
  IN_REVIEW
  PUBLISHED
}
```

### SurveyType (enum)

```prisma
enum SurveyType {
  OTHER
  LOCAL
  VISITING
}
```

### SurveyMoment (enum)

```prisma
enum SurveyMoment {
  PRE
  POST
  POST_POST
  CQS
  UNKNOWN
}
```

### QuestionType (enum)

```prisma
enum QuestionType {
  LIKERT
  ONE_ANSWER
  FREQUENCY
  OPEN_TEXT
}
```

### SubmissionStatus (enum)

```prisma
enum SubmissionStatus {
  PROCESADO
  PENDIENTE_CONFIGURACION
  COMPLETADO
  ERROR
}
```

### CourseExpectation (model)

```prisma
model CourseExpectation {
  siteId String
  school String
  date String
  expectedParticipants Int
  updatedBy String
  updatedAt DateTime @updatedAt
  site Site @relation(fields: [siteId], references: [id], onDelete: Cascade)
  @@id([siteId, school, date])
  @@map("course_expectations")
}
```

### CoursePublication (model)

```prisma
model CoursePublication {
  id String @id @default(uuid())
  siteId String
  site Site @relation(fields: [siteId], references: [id], onDelete: Restrict)
  school String
  date String
  version Int
  surveyDefinitionIds String[]
  snapshot Json
  actorId String
  createdAt DateTime @default(now())
  @@unique([siteId, school, date, version])
  @@map("course_publications")
}
```

### AssistantImport (model)

```prisma
model AssistantImport {
  autoSync Boolean @default(false)
  autoAttempts Int @default(0)
  nextAttemptAt DateTime?
  runId String?
  downloadOffset Int @default(0)
  downloadComplete Boolean @default(false)
  lastPageIds String[] @default([])
  definitionId String @id
  definition SurveyDefinition @relation(fields: [definitionId], references: [id], onDelete: Cascade)
  owner String?
  leaseUntil DateTime?
  status String @default("IDLE")
  total Int @default(0)
  updated Int @default(0)
  pending Int @default(0)
  errors Int @default(0)
  skipped Int @default(0)
  updatedAt DateTime @updatedAt
  items AssistantImportItem[]
  @@index([nextAttemptAt])
  @@map("assistant_imports")
}
```

### AssistantImportItem (model)

```prisma
model AssistantImportItem {
  runId String?
  sourceJson Json?
  definitionId String
  submissionId String
  fingerprint String
  outcome String
  job AssistantImport @relation(fields: [definitionId], references: [definitionId], onDelete: Cascade)
  @@id([definitionId, submissionId])
  @@map("assistant_import_items")
}
```

### CourseEdition (model)

```prisma
model CourseEdition {
  instructorLinks CourseInstructor[]
  cqsIdentities CqsInstructorIdentity[]
  isOpenPublic Boolean @default(false)
  status String @default("DRAFT")
  complements CourseComplement[]
  publications CourseEditionPublication[]
  expectedParticipants Int?
  expectedParticipantsPre Int?
  expectedParticipantsPost Int?
  reportDraft Json?
  id String @id @default(uuid())
  siteId String
  site Site @relation(fields: [siteId], references: [id], onDelete: Restrict)
  primaryDefinitionId String
  primaryDefinition SurveyDefinition @relation(fields: [primaryDefinitionId], references: [id], onDelete: Restrict)
  name String
  school String
  activity String
  revision Int @default(0)
  createdBy String
  createdAt DateTime @default(now())
  applications CourseApplication[]
  @@index([siteId, createdAt])
  @@map("course_editions")
}
```

### InstrumentRelation (model)

```prisma
model InstrumentRelation {
  primaryDefinitionId String
  primaryDefinition SurveyDefinition @relation("PrimaryInstrument", fields: [primaryDefinitionId], references: [id], onDelete: Restrict)
  complementaryDefinitionId String
  complementaryDefinition SurveyDefinition @relation("ComplementInstrument", fields: [complementaryDefinitionId], references: [id], onDelete: Restrict)
  createdBy String
  createdAt DateTime @default(now())
  @@id([primaryDefinitionId, complementaryDefinitionId])
  @@map("instrument_relations")
}
```

### CourseApplication (model)

```prisma
model CourseApplication {
  id String @id @default(uuid())
  courseId String
  course CourseEdition @relation(fields: [courseId], references: [id], onDelete: Restrict)
  definitionId String
  definition SurveyDefinition @relation(fields: [definitionId], references: [id], onDelete: Restrict)
  contextKey String
  date String
  moment SurveyMoment
  createdAt DateTime @default(now())
  memberships CourseMembership[]
  @@unique([courseId, contextKey])
  @@map("course_applications")
}
```

### CourseMembership (model)

```prisma
model CourseMembership {
  submissionId String @id
  submission Submission @relation(fields: [submissionId], references: [id], onDelete: Restrict)
  applicationId String
  application CourseApplication @relation(fields: [applicationId], references: [id], onDelete: Restrict)
  contextRevision Int
  createdBy String
  createdAt DateTime @default(now())
  @@index([applicationId])
  @@map("course_memberships")
}
```

### CourseEditionPublication (model)

```prisma
model CourseEditionPublication {
  id String @id @default(uuid())
  courseId String
  course CourseEdition @relation(fields: [courseId], references: [id], onDelete: Restrict)
  version Int
  actorId String
  name String
  school String
  surveyDefinitionIds String[]
  snapshot Json
  createdAt DateTime @default(now())
  @@unique([courseId, version])
  @@index([createdAt])
  @@map("course_edition_publications")
}
```

### CourseComplement (model)

```prisma
model CourseComplement {
  courseId String
  course CourseEdition @relation(fields: [courseId], references: [id], onDelete: Cascade)
  definitionId String
  definition SurveyDefinition @relation(fields: [definitionId], references: [id], onDelete: Restrict)
  createdBy String
  createdAt DateTime @default(now())
  @@id([courseId, definitionId])
  @@index([definitionId])
  @@map("course_complements")
}
```
