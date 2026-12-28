# Flujo de instrumentos y evaluaciones

## De Jotform al sistema

1. Se configura una cuenta y etiquetas incluidas; la sincronización trae el catálogo permitido.
2. El administrador abre el asistente, selecciona sitio, programa, tipo de actividad y tipo de instrumento. La actividad se identifica desde una pregunta cuando está configurada. El formulario puede recibir configuración desde CSV/Excel o prellenarse desde un instrumento compatible. La carga sirve para comparar y configurar preguntas; el archivo no es la fuente permanente del instrumento ni contiene automáticamente los envíos de participantes. Las exportaciones actuales conservan las reglas CQS; un archivo anterior puede no incluirlas.
3. En aprendizaje se revisan tipos, roles, categoría/subcategoría, estado y puntuación. Se pueden filtrar, buscar y editar varias preguntas; las incompletas requieren corrección. Los pesos se configuran en categorías/subcategorías y los máximos se distribuyen entre preguntas y opciones de escala según reglas del asistente.
4. En CQS se identifican grupo, tipo/nombre de participante e instructores opcionales. Se asignan preguntas a curso, instructor o desarrollo profesional y, opcionalmente, a un uso en reporte. Para satisfacción y actividades, las últimas dos opciones son favorables por defecto; al desactivar escala invertida se toman las primeras dos. En recomendación se selecciona explícitamente la respuesta positiva y las exclusiones correspondientes. Las matrices se expanden en filas; `{instructor1}`, `{instructor2}` y `{instructor3}` pueden sugerir asignaciones. Hay edición masiva de asignación y uso compatible; los usos únicos no se asignan a varias preguntas.
5. Se guarda un borrador o se activa una versión. La versión activa anterior y las publicaciones no se reescriben al editar el borrador.

## Entrada y procesamiento

El webhook y la importación histórica normalizan los datos del proveedor, conservan el origen y procesan la respuesta con su definición. Estados: `PROCESADO`, `PENDIENTE_CONFIGURACION`, `COMPLETADO`, `ERROR`; momentos: `PRE`, `POST`, `POST_POST`, `CQS`, `UNKNOWN`. Identificadores, preguntas informativas, roles y condiciones determinan el procesamiento; no todas las preguntas reciben puntuación.

La primera activación crea un trabajo persistente de importación y sincronización. El worker consulta trabajos pendientes periódicamente y programa la siguiente ejecución a seis horas; la importación usa identificadores y checkpoints para reanudar. Un webhook sigue siendo un mecanismo independiente. Los instrumentos preexistentes pueden tener el ajuste anterior desactivado.

## Agrupación y revisión

Las respuestas de aprendizaje se agrupan cuando el contexto permite identificar curso; las demás requieren intervención. La vista de cursos no debe mezclar CQS con la revisión de aprendizaje. Para CQS se intenta enlazar por sitio, programa, actividad y grupo; la fecha explícita reduce el conjunto. Sin fecha explícita solo se enlaza si existe un único curso compatible. Los casos sin asignación pueden confirmarse por grupo en la pestaña de satisfacción; la asignación manual registra auditoría y contexto revisado. El proceso automático no traslada una respuesta ya vinculada a otro curso; la selección manual puede mover grupos desde un curso borrador accesible.

## Versiones y revisión

Migrar respuestas, actualizar respuestas fuera de cursos y actualizar cursos concretos son operaciones diferentes. Desde la pestaña correspondiente del curso, el administrador puede actualizar individualmente la versión del instrumento de aprendizaje o del CQS vinculado. El sistema verifica compatibilidad antes de mover respuestas y conserva las publicaciones. Los cambios se validan contra compatibilidad y revisiones concurrentes. Los cursos/publicaciones protegidos no deben mutarse de manera silenciosa. Consulta `course-editions.service.ts`, `version-reprocess.service.ts` y sus pruebas para las restricciones exactas.

## CQS: selección, desvinculación y resultados

El modal muestra primero recomendaciones y permite buscar por nombre o fecha después de seleccionar un CQS autorizado del mismo sitio. Las candidatas son respuestas sin membresía y grupos de cursos borrador accesibles; se excluyen duplicadas y excluidas. No presenta para traslado grupos de cursos revisados o publicados. Los avisos de escuela, actividad, fecha, configuración u origen ayudan a revisar la selección; una recomendación no crea por sí sola un vínculo.

El curso normal admite un grupo CQS en el flujo manual. Los cursos agrupados manualmente admiten varios, con un máximo de 100 grupos y 5.000 respuestas por solicitud. El servidor vuelve a comprobar conjunto, firma, conteo, revisión, autorización y estado; crea complemento, aplicación y membresías en una transacción, registra auditoría y procesa instructores. Si proviene de un borrador, mueve la membresía explícitamente. El origen se conserva.

La desvinculación elimina las membresías seleccionadas y retira el complemento si ya no tiene respuestas; marca las respuestas para que no se reasignen automáticamente. Pueden seleccionarse de nuevo manualmente. Los cursos completados están protegidos. El tablero de calidad presenta los grupos vinculados y contadores de contexto/origen, que deben comprobarse aunque la asociación exista.

La satisfacción general, las actividades y los instructores usan las dos opciones favorables determinadas por el orden y la dirección de la escala. Recomendación usa la respuesta positiva configurada. El diagnóstico del curso muestra preguntas que requieren atención; las correcciones pueden aplicarse al curso o a todos los cursos de esa versión, según permisos, y no cambian las respuestas originales ni publicaciones anteriores. Consulta [cálculos](calculos-resultados.md) y [casos particulares](casos-particulares.md).

## Actualización y fallas de importación

El trabajo de importación tiene arrendamiento para evitar que dos trabajadores procesen el mismo trabajo simultáneamente; conserva estado, desplazamiento y resultados por envío para reanudar. Existe un límite de reintentos automáticos para interrupciones. La importación preserva respuestas protegidas y no debería reasignar silenciosamente una respuesta que ya pertenece a otra versión. El detalle de casos omitidos debe consultarse en el avance, no inferirse de la cantidad remota.
