# Flujo de instrumentos y evaluaciones

## De Jotform al sistema

1. Se configura una cuenta y etiquetas incluidas; la sincronización trae el catálogo permitido.
2. El administrador abre el asistente, selecciona sitio, programa, tipo de actividad, actividad y tipo de instrumento. El formulario puede recibir configuración desde CSV/Excel o prellenarse desde un instrumento compatible. La carga sirve para comparar y configurar preguntas; el archivo no es la fuente permanente del instrumento.
3. En aprendizaje se revisan tipos, roles, categoría/subcategoría, estado y puntuación. Se pueden filtrar, buscar y editar varias preguntas; las incompletas requieren corrección. Los pesos se configuran en categorías/subcategorías y los máximos se distribuyen entre preguntas y opciones de escala según reglas del asistente.
4. En CQS se identifican grupo, tipo/nombre de participante e instructores opcionales. Se asignan preguntas a curso, instructor o desarrollo profesional y, opcionalmente, a un uso en reporte. Las matrices se expanden en filas; `{instructor1}`, `{instructor2}` y `{instructor3}` pueden sugerir asignaciones. Hay edición masiva de asignación y uso compatible; los usos únicos no se asignan a varias preguntas.
5. Se guarda un borrador o se activa una versión. La versión activa anterior y las publicaciones no se reescriben al editar el borrador.

## Entrada y procesamiento

El webhook y la importación histórica normalizan los datos del proveedor, conservan el origen y procesan la respuesta con su definición. Estados: `PROCESADO`, `PENDIENTE_CONFIGURACION`, `COMPLETADO`, `ERROR`; momentos: `PRE`, `POST`, `POST_POST`, `CQS`, `UNKNOWN`. Identificadores, preguntas informativas, roles y condiciones determinan el procesamiento; no todas las preguntas reciben puntuación.

La primera activación crea un trabajo persistente de importación y sincronización. El worker consulta trabajos pendientes periódicamente y programa la siguiente ejecución a seis horas; la importación usa identificadores y checkpoints para reanudar. Un webhook sigue siendo un mecanismo independiente. Los instrumentos preexistentes pueden tener el ajuste anterior desactivado.

## Agrupación y revisión

Las respuestas de aprendizaje se agrupan cuando el contexto permite identificar curso; las demás requieren intervención. La vista de cursos no debe mezclar CQS con la revisión de aprendizaje. Para CQS se intenta enlazar por sitio, programa, actividad y grupo; la fecha explícita reduce el conjunto. Sin fecha explícita solo se enlaza si existe un único curso compatible. Los casos sin asignación pueden confirmarse por grupo en la pestaña de satisfacción; la asignación manual registra auditoría y contexto revisado. El proceso no traslada automáticamente una respuesta ya vinculada a otro curso.

## Versiones y revisión

Migrar respuestas, actualizar respuestas fuera de cursos y actualizar cursos concretos son operaciones diferentes. Los cambios se validan contra compatibilidad y revisiones concurrentes. Los cursos/publicaciones protegidos no deben mutarse de manera silenciosa. Consulta `course-editions.service.ts`, `version-reprocess.service.ts` y sus pruebas para las restricciones exactas.

## CQS pendiente: confirmación manual

El modal consulta grupos CQS sin membresía dentro del sitio y programa autorizados. Agrupa por definición, fecha y grupo detectado; cuando falta grupo, trata la respuesta de forma individual. Muestra el nombre de grupo e instrumento, fecha, total y nombres de instructores detectados. La persona usuaria selecciona una sola fila y confirma.

El servidor vuelve a consultar el grupo, verifica firma, cantidad y revisión del curso; si el conjunto cambió rechaza el intento. En una transacción crea la relación de complemento, aplicación y membresías, registra el contexto confirmado y auditoría, e intenta asociar los instructores. El contexto manual toma el curso seleccionado; el origen de la respuesta se conserva. Las respuestas excluidas, duplicadas o ya vinculadas no forman parte de la lista pendiente. Un curso completado no es editable por este flujo. El usuario debe comprobar que el grupo realmente corresponde al curso antes de confirmar.

## Actualización y fallas de importación

El trabajo de importación tiene arrendamiento para evitar que dos trabajadores procesen el mismo trabajo simultáneamente; conserva estado, desplazamiento y resultados por envío para reanudar. Existe un límite de reintentos automáticos para interrupciones. La importación preserva respuestas protegidas y no debería reasignar silenciosamente una respuesta que ya pertenece a otra versión. El detalle de casos omitidos debe consultarse en el avance, no inferirse de la cantidad remota.
