# Documentación de EPI SGE

Esta documentación describe el código presente en el repositorio. El contrato ejecutable prevalece sobre los ejemplos: consulta `apps/api/prisma/schema.prisma`, los esquemas de `packages/shared/src/schemas`, las rutas de Express y `apps/web/src/App.tsx`. Una pantalla visible no concede permisos por sí misma: la API vuelve a validar rol y alcance.

## Índice

- [Instalación y despliegue](instalacion.md): requisitos, variables, arranque y webhook.
- [Arquitectura](arquitectura.md) y [frontend y backend](arquitectura-front-backend.md): componentes, rutas, integración y operación.
- [Pantallas](pantallas.md): navegación, controles y acciones por área.
- [Manual de usuario](manual-usuario.md): operación diaria y resolución de casos frecuentes.
- [Manual de administración](manual-admin.md) y [roles y acceso](administracion-accesos-flujo.md).
- [Flujo de instrumentos y respuestas](evaluaciones-flujo.md) y [gestión de evaluaciones](modulo-gestion-de-evalaciones.md).
- [Cálculos y resultados](calculos-resultados.md): bases, pesos, CQS y seguimiento.
- [Base de datos](base-de-datos.md): relaciones, tablas y diccionario generado desde Prisma.
- [API](api.md): contratos, seguridad e inventario de rutas.
- [Referencia de código](referencia-codigo.md): archivos de pantalla, servicios y responsabilidades.
- [Mantenimiento](mantenimiento.md): pruebas, monitoreo y recuperación.

## Estado y límites

Las fórmulas CQS se presentan como propuestas en vista previa, pendientes de aprobación; no deben tratarse como resultados oficiales aprobados. El seguimiento compara cohortes y no demuestra emparejamiento individual. El PDF institucional es una representación separada de la vista HTML y no reproduce necesariamente su diseño o sus imágenes por sitio. La sincronización automática de seis horas está programada para nuevas activaciones; las configuraciones existentes pueden no tenerla habilitada. Los resultados y publicaciones existentes conservan su versión; la actualización de un instrumento no actualiza cursos automáticamente.

Esta documentación es técnica y operativa; no afirma que se hayan ejecutado pruebas de integración, verificado datos reales ni desplegado cambios. Las credenciales y archivos `.env` reales nunca deben incluirse aquí.
