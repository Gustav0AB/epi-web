# API HTTP

La aplicación monta rutas en `apps/api/src/app.ts`. Salvo salud y el webhook, `/api` requiere sesión; cada ruta puede agregar rol, funcionalidad y alcance. Las respuestas usan `apiSuccess`/`apiError`; errores de validación, acceso, conflicto y servidor deben distinguirse. Las acciones de revisión concurrente usan revisiones y pueden responder conflicto; recargar antes de reintentar. Los esquemas de solicitud/respuesta están en `packages/shared/src/schemas` y los controladores/servicios correspondientes.

`GET /health` comprueba que el proceso responde, no garantiza que Jotform o los datos sean correctos. `POST /api/webhooks/jotform` recibe el webhook (multipart) y aplica el secreto configurado; no usa el login de un usuario. Las rutas siguientes son inventario derivado de las declaraciones estáticas; para rutas montadas con routers distintos, comprueba el prefijo en `app.ts` y en el archivo fuente. No incluye necesariamente rutas compuestas dinámicamente.

## Rutas principales de cursos y CQS

- `GET /api/surveys/courses/:id/results`: resultados de aprendizaje con alcance.
- `GET /api/surveys/courses/:id/cqs-pending`: devuelve revisión del curso, instrumentos CQS autorizados del mismo sitio, grupos vinculados, candidatos, indicadores de coincidencia y si el curso admite agrupación múltiple. Los candidatos incluyen respuestas sin membresía y grupos en cursos borrador accesibles.
- `POST /api/surveys/courses/:id/cqs-pending`: confirma una lista `groups` con `groupId`, `signature` y `expectedCount`, además de `expectedRevision`. Mantiene el formato anterior de un solo grupo. Una selección admite hasta 100 grupos y 5.000 respuestas; los cursos normales admiten un grupo y los agrupados manualmente varios. Comprueba alcance, estado y concurrencia en una transacción.
- `POST /api/surveys/courses/:id/cqs-unlink`: desvincula los grupos indicados con la misma firma, cantidad y revisión; conserva los envíos y desactiva su reasignación automática.
- `POST /api/surveys/course-selection/confirm`: confirma las respuestas de aprendizaje y correcciones autorizadas; `manuallyGrouped` registra el tipo de selección para el flujo CQS.
- `GET /api/surveys/courses/:id/complements/:definitionId/results`: resultados del complemento ya vinculado.
- `GET/PUT /api/surveys/courses/:id/report-draft`: lectura y guardado versionado del borrador; `POST .../publications` publica bajo las reglas del servidor.
- `POST /api/surveys/followup-cohort`: comparación de cohortes y rangos autorizados.
- `GET /api/surveys/jotform/forms/:formId/migration` y `POST /api/surveys/definitions/:id/migrate`: avance y reintento de importación.

## Inventario por archivo

### auth

Fuente: `apps/api/src/modules/auth/auth.routes.ts`. Prefijo habitual: `/api/auth`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `authRouter` | `POST` | `/login` |

### users

Fuente: `apps/api/src/modules/users/users.routes.ts`. Prefijo habitual: `/api/users`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `usersRouter` | `POST` | `/me/change-password` |
| `usersRouter` | `GET` | `/` |
| `usersRouter` | `GET` | `/:id` |
| `usersRouter` | `POST` | `/` |
| `usersRouter` | `PATCH` | `/:id` |
| `usersRouter` | `DELETE` | `/:id` |
| `usersRouter` | `POST` | `/:id/reset-password` |
| `usersRouter` | `POST` | `/:id/force-logout` |

### features

Fuente: `apps/api/src/modules/features/features.routes.ts`. Prefijo habitual: `/api/features`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `featuresRouter` | `GET` | `/` |

### instructors

Fuente: `apps/api/src/modules/instructors/instructors.routes.ts`. Prefijo habitual: `/api/instructors`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `instructorsRouter` | `GET` | `/` |
| `instructorsRouter` | `POST` | `/` |
| `instructorsRouter` | `POST` | `/:id/courses/:courseId` |
| `instructorsRouter` | `GET` | `/:id/courses/:courseId/cqs-candidates` |
| `instructorsRouter` | `POST` | `/:id/courses/:courseId/cqs-identities` |
| `instructorsRouter` | `POST` | `/:id/courses/:courseId/cqs-identities/remove` |
| `instructorsRouter` | `GET` | `/:id/cqs-results` |

### surveys

Fuente: `apps/api/src/modules/surveys/surveys.routes.ts`. Prefijo habitual: `/api/surveys`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `webhooksRouter` | `POST` | `/jotform` |
| `surveysRouter` | `POST` | `/followup-cohort` |
| `surveysRouter` | `GET` | `/home-summary` |
| `surveysRouter` | `GET` | `/published-courses` |
| `surveysRouter` | `GET` | `/published-report-aggregate` |
| `surveysRouter` | `GET` | `/published-report-options` |
| `surveysRouter` | `GET` | `/published-courses/:id` |
| `surveysRouter` | `GET` | `/courses/:id/publications` |
| `surveysRouter` | `POST` | `/courses/:id/publications` |
| `surveysRouter` | `POST` | `/internal-course-report` |
| `surveysRouter` | `GET` | `/courses` |
| `surveysRouter` | `POST` | `/courses` |
| `surveysRouter` | `GET` | `/courses/options` |
| `surveysRouter` | `GET` | `/courses/:id` |
| `surveysRouter` | `PUT` | `/courses/:id/expected-participants` |
| `surveysRouter` | `GET` | `/courses/:id/report-draft` |
| `surveysRouter` | `PUT` | `/courses/:id/report-draft` |
| `surveysRouter` | `GET` | `/courses/:id/cqs-pending` |
| `surveysRouter` | `POST` | `/courses/:id/cqs-pending` |
| `surveysRouter` | `POST` | `/courses/:id/cqs-unlink` |
| `surveysRouter` | `GET` | `/courses/:id/complements/:definitionId/results` |
| `surveysRouter` | `POST` | `/courses/:id/version` |
| `surveysRouter` | `GET` | `/courses/:id/results` |
| `surveysRouter` | `GET` | `/courses/:id/candidates` |
| `surveysRouter` | `PUT` | `/courses/:id/instruments` |
| `surveysRouter` | `PUT` | `/courses/:id/responses` |
| `surveysRouter` | `GET` | `/schools` |
| `surveysRouter` | `GET` | `/jotform/forms/:formId/response-count` |
| `surveysRouter` | `GET` | `/jotform/forms/:formId/migration` |
| `surveysRouter` | `PATCH` | `/definitions/:id/migration-settings` |
| `surveysRouter` | `POST` | `/definitions/:id/migrate` |
| `surveysRouter` | `GET` | `/jotform/forms/:formId/reprocess-versions` |
| `surveysRouter` | `POST` | `/jotform/forms/:formId/reprocess-versions` |
| `surveysRouter` | `GET` | `/jotform/forms/:formId/course-versions` |
| `surveysRouter` | `POST` | `/jotform/forms/:formId/course-versions/preview` |
| `surveysRouter` | `GET` | `/jotform/labels` |
| `surveysRouter` | `GET` | `/course-publications` |
| `surveysRouter` | `POST` | `/course-publications` |
| `surveysRouter` | `GET` | `/` |
| `surveysRouter` | `GET` | `/pending` |
| `surveysRouter` | `GET` | `/count` |
| `surveysRouter` | `GET` | `/summary` |
| `surveysRouter` | `GET` | `/group-search` |
| `surveysRouter` | `DELETE` | `/:id/course-response` |
| `surveysRouter` | `PUT` | `/:id/review-context` |
| `surveysRouter` | `PUT` | `/:id/review-moment` |
| `surveysRouter` | `PUT` | `/:id/review-exclusion` |
| `surveysRouter` | `GET` | `/course-detail` |
| `surveysRouter` | `PUT` | `/group-expectation` |
| `surveysRouter` | `POST` | `/groups/complete` |
| `surveysRouter` | `GET` | `/groups` |
| `surveysRouter` | `GET` | `/definitions` |
| `surveysRouter` | `GET` | `/definitions/:id/source-contract` |
| `surveysRouter` | `GET` | `/reference-instruments` |
| `surveysRouter` | `GET` | `/definitions/:id/reuse-configuration` |
| `surveysRouter` | `GET` | `/definitions/:id/filters` |
| `surveysRouter` | `GET` | `/definitions/:id/questions` |
| `surveysRouter` | `PATCH` | `/definitions/:id/open-questions-summary` |
| `surveysRouter` | `POST` | `/definitions/:id/weights/import` |
| `surveysRouter` | `POST` | `/definitions/:id/reprocess-pending` |
| `surveysRouter` | `PUT` | `/questions/:id/weight` |
| `surveysRouter` | `DELETE` | `/questions/:id/weight` |
| `surveysRouter` | `PATCH` | `/questions/:id` |
| `surveysRouter` | `POST` | `/:id/reprocess` |
| `surveysRouter` | `GET` | `/unregistered` |
| `surveysRouter` | `POST` | `/definitions` |
| `surveysRouter` | `GET` | `/jotform/forms/:formId/setup` |
| `surveysRouter` | `PUT` | `/jotform/forms/:formId/setup` |
| `surveysRouter` | `GET` | `/jotform/forms` |
| `surveysRouter` | `POST` | `/jotform/forms/sync` |
| `surveysRouter` | `GET` | `/jotform/forms/:formId/questions` |
| `surveysRouter` | `GET` | `/jotform/submissions` |
| `surveysRouter` | `POST` | `/jotform/submissions/import` |
| `surveysRouter` | `GET` | `/jotform/accounts` |
| `surveysRouter` | `POST` | `/jotform/accounts/labels-preview` |
| `surveysRouter` | `GET` | `/jotform/accounts/:id/labels` |
| `surveysRouter` | `PUT` | `/jotform/accounts/:id/labels` |
| `surveysRouter` | `POST` | `/jotform/accounts` |
| `surveysRouter` | `DELETE` | `/jotform/accounts/:id` |
| `reportsRouter` | `GET` | `/results` |
| `reportsRouter` | `GET` | `/detail` |
| `reportsRouter` | `GET` | `/filters` |
| `surveysRouter` | `POST` | `/courses/:id/applications/:applicationId/split` |
| `surveysRouter` | `PUT` | `/courses/:id/main-school` |
| `surveysRouter` | `POST` | `/course-selection/confirm` |
| `surveysRouter` | `POST` | `/courses/:id/complete` |

### catalog

Fuente: `apps/api/src/modules/catalog/catalog.routes.ts`. Prefijo habitual: `/api`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `catalogRouter` | `GET` | `/organizations` |
| `catalogRouter` | `POST` | `/organizations` |
| `catalogRouter` | `PATCH` | `/organizations/:id` |
| `catalogRouter` | `DELETE` | `/organizations/:id` |
| `catalogRouter` | `GET` | `/sites` |
| `catalogRouter` | `POST` | `/sites` |
| `catalogRouter` | `GET` | `/sites/:id/catalog-sources` |
| `catalogRouter` | `POST` | `/sites/:id/duplicate-catalogs` |
| `catalogRouter` | `PATCH` | `/sites/:id` |
| `catalogRouter` | `DELETE` | `/sites/:id` |
| `catalogRouter` | `GET` | `/categories` |
| `catalogRouter` | `POST` | `/categories` |
| `catalogRouter` | `PATCH` | `/categories/:id` |
| `catalogRouter` | `DELETE` | `/categories/:id` |
| `catalogRouter` | `POST` | `/categories/import/preview` |
| `catalogRouter` | `POST` | `/categories/import` |
| `catalogRouter` | `GET` | `/catalog-fields` |
| `catalogRouter` | `GET` | `/report-templates` |
| `catalogRouter` | `POST` | `/report-templates` |
| `catalogRouter` | `PATCH` | `/report-templates/:id` |
| `catalogRouter` | `DELETE` | `/report-templates/:id` |
| `catalogRouter` | `GET` | `/institutional-positions` |
| `catalogRouter` | `POST` | `/institutional-positions` |

### audit

Fuente: `apps/api/src/modules/audit/audit.routes.ts`. Prefijo habitual: `/api`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `auditRouter` | `GET` | `/audit-logs` |

### assigned-reports

Fuente: `apps/api/src/modules/reports-assignment/assigned-reports.routes.ts`. Prefijo habitual: `/api/reports`.

| Router | Método | Ruta declarada |
| --- | --- | --- |
| `assignedReportsRouter` | `GET` | `/assigned` |
| `assignedReportsRouter` | `GET` | `/assignments` |
| `assignedReportsRouter` | `POST` | `/assignments` |
| `assignedReportsRouter` | `PATCH` | `/assignments/:id` |
| `assignedReportsRouter` | `DELETE` | `/assignments/:id` |
| `assignedReportsRouter` | `GET` | `/assignments/:id/versions` |
| `assignedReportsRouter` | `GET` | `/:id/data` |
