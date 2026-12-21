# Administración, roles y acceso

## Roles

| Rol de base | Nombre en cliente | Alcance general |
| --- | --- | --- |
| `SYSTEM_ADMIN` | `system_admin` | Administración global, formularios/cuentas Jotform, auditoría y gestión de versiones. |
| `ORG_ADMIN` | `org_admin` | Administración dentro de su organización y sitios autorizados; no administra organizaciones globales ni cuentas Jotform. |
| `FUNCTIONALITY_USER` | `functionality_user` | Funciones explícitamente asignadas y datos dentro de su alcance. |
| `REPORT_VIEWER` | `report_viewer` | Experiencia de consulta de reportes publicados autorizados. |

El código de `RoleGate`, `requireRole`, `requireFunctionality`, `site-scope.ts` y los servicios concreta las excepciones. El permiso de UI no sustituye el permiso del servidor. Las exclusiones de instrumentos y los sitios autorizados restringen consultas; no se deben deducir permisos solo del nombre de una pantalla.

## Identidad y cuentas

El login entrega una sesión autenticada; usuarios desactivados o sin acceso no deben operar. En el arranque, si no existe administrador de sistema, se crea `admin` con contraseña obtenida de `INITIAL_ADMIN_PASSWORD` (mínimo 12 caracteres) y cambio obligatorio. Si ya existe uno activo no se reemplaza la contraseña; si hay más de uno o está inactivo, el inicio falla y requiere revisión. Nunca documentar ni almacenar contraseñas reales en el repositorio.

## Administración de datos

Un administrador crea organizaciones, sitios, usuarios y catálogos conforme a su ámbito. Las categorías/subcategorías pertenecen al catálogo de la organización y se asignan a sitios; una categoría sin sitio asignado no debe aparecer como disponible para ese sitio. El catálogo puede cambiar sin reescribir retroactivamente la configuración histórica de instrumentos. La importación de categorías agrega y evita duplicados; revisar los resultados de validación.

La auditoría registra acciones y metadatos para investigación; se consulta en `/audit-log` por administrador de sistema. Las claves Jotform son credenciales: no compartirlas en capturas, tickets ni registros.

## Flujo de alta y cambios

El administrador autorizado crea el usuario con identidad, rol y alcance. Las funcionalidades se asignan según la operación requerida; las asociaciones de sitios limitan datos para roles de organización y funcionalidad. Cuando se cambia un permiso o se desactiva una cuenta, las siguientes solicitudes deben verificarse en servidor. La administración de la organización no equivale a privilegios globales.

La categoría se define en el catálogo de organización y se vincula a sitios; al configurar un instrumento se utilizan las opciones activas de su ámbito. Eliminar o desactivar una categoría del catálogo no es equivalente a eliminar datos ya utilizados en versiones históricas. Las opciones de eliminación y sus restricciones deben verificarse en la API para el caso concreto.

Las preguntas de grupo, momento e identificador tienen funciones especiales; cambiar un rol puede alterar agrupación, resultados y reportes de una **versión nueva**. Los cambios históricos se hacen mediante los flujos de actualización explícitos, con controles de compatibilidad y revisión de los cursos afectados.
