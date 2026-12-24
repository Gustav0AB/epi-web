# Documentación de EPI SGE

Esta documentación describe el código presente en el repositorio. El contrato ejecutable prevalece sobre los ejemplos: consulta `apps/api/prisma/schema.prisma`, los esquemas de `packages/shared/src/schemas`, las rutas de Express y `apps/web/src/App.tsx`. Una pantalla visible no concede permisos por sí misma: la API vuelve a validar rol y alcance.

## Índice

- [Instalación y despliegue](instalacion.md): requisitos, variables, arranque y webhook.
- [Arquitectura](arquitectura.md) y [frontend y backend](arquitectura-front-backend.md): componentes, rutas, integración y operación.
- [Pantallas](pantallas.md): navegación, controles y acciones por área.
- [Contexto funcional](contexto-funcional.md): conceptos y flujo general de aprendizaje, seguimiento y CQS.
- [Manual de usuario](manual-usuario.md): operación diaria y preparación de reportes.
- [Casos particulares](casos-particulares.md): agrupación manual, selección y desvinculación CQS, errores y versiones.
- [Manual de administración](manual-admin.md) y [roles y acceso](administracion-accesos-flujo.md).
- [Flujo de instrumentos y respuestas](evaluaciones-flujo.md) y [gestión de evaluaciones](modulo-gestion-de-evalaciones.md).
- [Cálculos y resultados](calculos-resultados.md): bases, pesos, CQS y seguimiento.
- [Base de datos](base-de-datos.md): relaciones, tablas y diccionario generado desde Prisma.
- [API](api.md): contratos, seguridad e inventario de rutas.
- [Referencia de código](referencia-codigo.md): archivos de pantalla, servicios y responsabilidades.
- [Mantenimiento](mantenimiento.md): pruebas, monitoreo y recuperación.

## Estado y límites

Las reglas de satisfacción general, actividad y recomendación CQS utilizan opciones favorables y excluidas configuradas por pregunta; los resultados publicados usan la instantánea guardada. Las definiciones antiguas de satisfacción general sin regla explícita y los cálculos de instructor conservan sus criterios de reconocimiento. El seguimiento compara cohortes y no demuestra emparejamiento individual. El PDF de curso se genera desde la vista de documento; la vista inmersiva puede tener diferencias de tamaño y comportamiento.

La sincronización automática de seis horas está programada para nuevas activaciones y es independiente del webhook; las configuraciones existentes pueden no tenerla habilitada. La actualización de un instrumento no actualiza cursos automáticamente. La documentación describe también cambios locales aún no desplegados; comprueba la versión del ambiente antes de asumir que una función está disponible.

Esta documentación es técnica y operativa; no afirma que se hayan ejecutado pruebas de integración, verificado datos reales ni desplegado cambios. Las credenciales y archivos `.env` reales nunca deben incluirse aquí.
