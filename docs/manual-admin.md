# Manual de administración

## Preparación

1. Inicia sesión con el administrador autorizado y selecciona el idioma.
2. Crea o revisa la organización y sus sitios. Configura programa/tipo de actividad/actividad según los catálogos disponibles.
3. En Categorías, crea o importa categorías y subcategorías, y asígnalas a los sitios que las utilizarán. Comprueba duplicados, estado activo y asociaciones.
4. Crea usuarios, roles, funcionalidades y sitios permitidos. Prueba su acceso con una cuenta apropiada; las restricciones se aplican también en servidor.

## Jotform e instrumentos

1. En Instrumentos → Cuentas Jotform, agrega la cuenta y clave; selecciona etiquetas a incluir. Confirma el alcance antes de sincronizar.
2. En Formularios, sincroniza el catálogo y busca el formulario. Abre el asistente, selecciona sitio y tipo de instrumento, y termina la configuración.
3. Al asociar una versión nueva se programa su sincronización; la primera descarga de respuestas queda a cargo del worker. La consulta cada seis horas es distinta del webhook de Jotform. En instalaciones existentes, comprueba el estado de cada instrumento: la activación retroactiva en bloque no está garantizada.
4. En CQS configura identificadores y roles; selecciona el uso de cada pregunta en reporte. Para satisfacción general, actividades y recomendación clasifica cada opción como favorable, no favorable o excluida. La configuración se valida antes de activar y se incluye en los archivos de configuración actuales. Para varias preguntas de actividades con las mismas opciones, selecciónalas y aplica la clasificación mediante la edición masiva.
5. Consulta avance o reintenta una migración interrumpida. La importación conserva checkpoints y evita duplicar identificadores; no implica reemplazar los resultados publicados.

## Versiones, cursos y reportes

Una nueva versión corrige la configuración activa, pero los cursos anteriores no se actualizan solos. Usa las acciones disponibles para actualizar respuestas fuera de cursos o versiones de aprendizaje en cursos seleccionados; revisa incompatibilidades y permisos. La acción de actualizar versiones de cursos no cambia automáticamente las respuestas CQS vinculadas. Las publicaciones y cursos completados tienen protecciones. No borres datos ni reinicies una base sin confirmar entorno y respaldo.

Prepara el reporte desde un curso revisado, valida selección de categorías, fotos y textos, guarda borrador y publica si cumples las validaciones. La satisfacción y recomendación aprobadas pueden incorporarse al reporte publicado; las reglas nuevas de satisfacción general, actividades y recomendación deben estar configuradas por pregunta. Consulta [mantenimiento](mantenimiento.md) para incidencias y [cálculos](calculos-resultados.md) para límites metodológicos.
