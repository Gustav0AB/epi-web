# Referencia de código y responsabilidades

Esta guía ayuda a localizar la implementación antes de modificar una pantalla o regla. Los archivos listados son puntos de entrada, no contratos independientes; sus importaciones y pruebas completan el comportamiento.

## Pantallas

| Capacidad | Archivos principales | Qué revisar al cambiarla |
| --- | --- | --- |
| Acceso y sesión | `apps/web/src/features/auth/LoginPage.tsx`, `store/auth.store.ts`, `router/ProtectedRoute.tsx` | Inicio, cambio obligatorio de contraseña, sesión y redirecciones. |
| Navegación y permisos | `App.tsx`, `router/RoleGate.tsx`, `layouts/AppLayout.tsx` | Rutas visibles, roles, funciones y manejo de rutas antiguas. La API aplica permisos propios. |
| Cursos y agrupación | `features/surveys/SurveyGroupsPage.tsx`, `CourseSelectionReview.tsx`, `review-warnings.ts` | Filtros, selección, validación de agrupaciones, revisión de momentos y alertas. |
| Respuestas y resultados | `CourseAnswerReview.tsx`, `CourseResultsPage.tsx`, `course-other-questions.ts`, `CourseComparison.tsx` | Exclusiones, bases, filtros por categoría, gráficas y otras preguntas. |
| CQS | `CourseQualityResults.tsx`, `ComplementaryInstrumentsPage.tsx` | Grupos vinculados, recomendaciones, filtros, asignación y desvinculación, citas y resultados de calidad. |
| Jotform e instrumentos | `SurveySettingsPage.tsx`, `JotformFormsCatalog.tsx`, `JotformAccountsPage.tsx` | Cuentas, etiquetas, pasos, borrador, activación, estado de migración y versiones. |
| Preguntas del asistente | `setup-steps.ts`, `setup-bulk-edit.ts`, `CqsMappingEditor.tsx`, `cqs-bulk-edit.ts` | Estados, revisión, edición masiva, validación y asignación CQS. |
| Ponderaciones | `SetupAnalysisScoring.tsx` y módulos `setup-*` | Distribución, máximos, reglas de escala y persistencia de configuración. |
| Seguimiento e instructores | `features/followup/FollowupPage.tsx`, `features/instructors/InstructorsPage.tsx` | Selección de cohortes, rangos, resultados de instructor y exportación. |
| Reportes | `features/reports/CourseReportPage.tsx`, `InternalCourseReportPage.tsx`, `PublishedCourseReportsPage.tsx`, `components/ReportRenderer.tsx` | Borrador, vistas, publicaciones, fotos, recursos por sitio y presentación. |
| Exportaciones | `features/reports/lib/document-pdf.tsx`, `chart-export.ts` | El PDF de curso captura la vista de documento; las exportaciones gráficas conservan sus propias reglas. |
| Administración | `features/organizations`, `sites`, `users`, `categories`, `audit` | Formularios, filtros, permisos y catálogos. |

## Servicios del backend

| Servicio o módulo | Responsabilidad |
| --- | --- |
| `surveys.service.ts` y `surveys.repository.ts` | Registro/versionado de definiciones, ingestión, consultas de grupos y acceso a datos. |
| `survey-setup.service.ts`, `jotform-questions.ts` | Borrador de configuración, mapeo del formulario y validaciones. |
| `assistant-migration.service.ts`, `assistant-migration.worker.ts` | Descarga histórica, checkpoints, arrendamiento, reintentos y programación. |
| `course-editions.service.ts` | Curso, membresías, grupos CQS pendientes, resultados, reporte, publicación y versión. |
| `course-context.ts`, `response-context.ts`, `school-context.ts` | Contexto reconocido, fecha, escuela, actividad y motivos de revisión. |
| `course-results.ts`, `course-aggregation.ts`, `course-standard-deviation.ts` | Bases de preguntas, agregaciones y desviación opcional. |
| `cqs-auto-link.ts`, `cqs-auto-instructors.ts`, `cqs-extraction.ts`, `cqs-provisional.ts` | Vinculación de calidad e instructores, extracción y cálculos; actividades/recomendación usan opciones configuradas por pregunta. |
| `followup-cohort.ts` | Comparación de cohortes y verificación de compatibilidad. |
| `version-reprocess.service.ts`, `course-version-compatibility.ts` | Actualización controlada y análisis de compatibilidad de versiones. |
| `catalog`, `users`, `auth`, `instructors`, `audit`, `reports-assignment` | Administración, identidad, acceso, instructores, eventos y reportes asignados. |

## Validación y regresiones

Los esquemas de entrada y los DTO están en `packages/shared/src/schemas`; la migración de base está en `apps/api/prisma/migrations`. Las pruebas web viven en `apps/web/src/tests`; los `*.selfcheck.ts` e `*.integration.ts` del backend documentan invariantes y operaciones integradas. Al cambiar un contrato compartido, compilar `@epi/shared` antes de compilar sus consumidores. Las pruebas de integración deben utilizar una base aislada.
