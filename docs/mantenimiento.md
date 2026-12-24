# Mantenimiento y operación

## Comprobaciones

Desde la raíz, con dependencias instaladas: `npm run typecheck`, `npm run test:unit` y `npm run build`. Las pruebas de integración (`test:setup-integration`, `test:courses-integration`, `test:results-integration`, `test:publications-integration` en `apps/api`) necesitan una base apropiada y pueden crear/modificar datos. Ejecutarlas solo contra una base de pruebas aislada. Un self-check no sustituye una prueba de extremo a extremo con Jotform.

Revisar migraciones, cambios de contrato compartido, rutas/permisos y diferencias de versión antes de desplegar. Para Prisma, `npm run db:generate` regenera el cliente y `npm run db:migrate` aplica migraciones de desarrollo; en producción usar `npm run db:migrate:prod -w apps/api` dentro del procedimiento de despliegue. No ejecutar limpieza o reset en una base desconocida.

## Incidencias

- **Falla al iniciar por administrador inicial:** si no existe administrador activo, definir `INITIAL_ADMIN_PASSWORD` de al menos 12 caracteres en el entorno correcto. No sobrescribe usuarios existentes. Si hay varios administradores de sistema o el único está inactivo, resolver la inconsistencia.
- **Campo Prisma desconocido:** comprobar que esquema, migraciones y cliente generado correspondan a la misma versión; regenerar el cliente y reiniciar procesos tras revisar el estado de migraciones.
- **No llegan respuestas:** comprobar formulario/cuenta/etiquetas, secreto y entrega del webhook, accesos, estado del instrumento y avance de migración. El worker de seis horas no sustituye la configuración del webhook.
- **CQS sin datos:** confirma versión, instrumento, grupo vinculado, configuración de roles y contadores admitidos, contexto y origen. El enlace automático omite ambigüedades; el selector manual admite grupos sin asignación o procedentes de borradores accesibles del mismo sitio, pero no mueve grupos de cursos revisados/publicados. Para satisfacción general, actividades y recomendación revisa las opciones favorables y excluidas. El CSV/Excel de configuración no aporta por sí mismo envíos de participantes. Consulta [casos particulares](casos-particulares.md).
- **Resultados diferentes a una hoja:** revisar definición/versión, exclusiones, base válida, reglas de inversión, máximos, categorías y momentos. Diferenciar cambio relativo de diferencia absoluta.
- **Pérdida de conexión al importar:** consultar el avance; el servidor puede continuar. Reintentar según el estado sin volver a asociar. Los checkpoints y la exclusión mutua reducen duplicados, pero no justifican borrar datos.

## Seguridad y respaldo

No registrar tokens, credenciales Jotform, contraseñas ni respuestas personales en tickets. Verificar permisos y alcance en la API, no solo en React. Antes de una operación destructiva o de una migración sensible, identificar host/base/entorno, preparar respaldo y procedimiento de restauración y seguir las autorizaciones aplicables. Las publicaciones son instantáneas: proteger su integridad y trazabilidad.
