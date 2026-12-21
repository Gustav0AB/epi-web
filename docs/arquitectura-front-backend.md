# Arquitectura frontend y backend

## Frontend

`App.tsx` define rutas, áreas y `RoleGate`. `AppLayout` presenta navegación; el visor de reportes puede usar `ReportLayout`. Las áreas se organizan en `features`: encuestas/cursos, reportes, seguimiento, instructores, organizaciones, sitios, categorías, usuarios y auditoría. Las llamadas a encuestas se concentran en `features/surveys/api.ts`; la sesión está en `store/auth.store.ts`. `lib/i18n.tsx` y `lib/locales/{es,en}.json` contienen traducciones; el idioma inicial considera navegador y preferencia guardada. `epi-ui` aporta tablas, paginación, modales, botones y controles. Los colores se definen en `apps/web/src/config/theme.ts`; las fuentes de respaldo son Cambria para encabezados y Calibri para cuerpo, con fallbacks.

El proyecto tiene infraestructura PWA/IndexedDB y sincronización parcial en `lib/offline.ts` y `lib/sync.ts`. No asumir que todas las consultas o escrituras funcionan sin conexión: las operaciones que requieren revisión concurrente deben ejecutarse en línea.

## Backend

`app.ts` configura middleware, límites JSON, rutas y archivos estáticos en producción. Los módulos agrupan rutas/controladores/servicios/repositorios cuando corresponde. `surveys.service.ts` procesa formularios y respuestas; `survey-setup.service.ts` gestiona borradores; `course-editions.service.ts` cubre cursos, resultados y publicación; `assistant-migration.service.ts` usa checkpoints y un worker. `catalog`, `users`, `auth`, `instructors`, `audit` y `reports-assignment` implementan sus áreas respectivas. Prisma encapsula PostgreSQL y Zod valida las entradas compartidas.

## Ciclo de una solicitud

1. La web consulta la API con el token de sesión.
2. El middleware comprueba autenticación y rol/funcionalidad; el servicio aplica alcance por organización, sitio y exclusiones.
3. El servicio valida datos, ejecuta la operación y, donde corresponde, utiliza una transacción y revisión optimista.
4. La respuesta sigue el sobre `success/data` o `success/error`; la interfaz comunica errores sin convertirlos en resultados vacíos.

## Cambios de configuración

Al activar una definición se genera una versión. Importación, migración fuera de cursos y actualización de cursos son operaciones distintas. El procesamiento de versiones protege respuestas completadas/publicadas y conserva las versiones anteriores de los cursos hasta una actualización explícita compatible.
