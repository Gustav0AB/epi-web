# Casos particulares: cursos y CQS

Esta sección complementa el [manual](manual-usuario.md) y el [flujo de evaluaciones](evaluaciones-flujo.md). Los nombres de botones pueden variar con el idioma y el estado del curso.

## Agrupar filas detectadas cuando el identificador está incompleto

**Situación:** el sistema separó respuestas que pertenecen a una misma actividad porque el identificador no contiene la combinación esperada de fecha y escuela, o porque las filas tienen contextos distintos.

1. En **Cursos**, activa **Agrupar respuestas**, selecciona las filas detectadas que correspondan y confirma la selección. Se abre la revisión del curso; no se crea una publicación.
2. Revisa las escuelas, momentos, fechas, actividad y respuestas. Si hay diferencias que impiden continuar, el diálogo de corrección indica el problema y permite escoger valores para las respuestas afectadas, incluidas actividad y fechas disponibles. Revisa cualquier corrección de escuela o momento que se presente.
3. Revisa el resumen de escuelas, fechas y cambios en el mismo diálogo y confirma solo si realmente corresponden al mismo curso. En la revisión final selecciona la escuela principal o curso abierto al público, introduce participantes esperados y confirma el curso.
4. La operación conserva el origen y registra cambios y auditoría. Requiere respuestas Pre y Post válidas, un instrumento de aprendizaje autorizado, actividad compatible y fechas válidas; también puede rechazar errores de origen, duplicados, cambios simultáneos o respuestas protegidas. Si hay un conflicto de revisión, recarga antes de volver a intentarlo.

Un curso abierto al público puede contener varias escuelas participantes. No deduzcas que todas las respuestas pertenecen a una sola escuela porque se muestre un nombre principal o porque compartan fecha.

## CQS para un curso agrupado manualmente

1. Confirma el curso de aprendizaje y abre **Evaluación de calidad**. Los CQS son datos separados y no aparecen como resultados de aprendizaje.
2. Consulta **Grupos CQS vinculados**. Cada fila identifica instrumento, grupo, fecha y cantidad. Si no están los grupos correctos, selecciona **Agregar instrumento**.
3. Primero aparecen coincidencias recomendadas. También puedes seleccionar un instrumento CQS del mismo sitio y buscar por nombre o fecha. Revisa el grupo, respuestas e instructores, y cualquier aviso de escuela, actividad, fecha o información pendiente.
4. En un curso agrupado manualmente puedes seleccionar varios grupos. En un curso normal el flujo manual admite un grupo; para sustituirlo, desvincula el anterior. El límite de una selección es 100 grupos y 5.000 respuestas.
5. Confirma solo las filas que correspondan. Si alguna estaba asignada a un curso borrador accesible, el modal indica su procedencia y la confirmación la mueve al curso elegido. No mueve respuestas de cursos revisados o publicados desde ese selector.
6. Comprueba las tarjetas de resultados y sus contadores: **envíos admitidos**, **excluidos**, **contexto por revisar** y **origen por revisar**. Vinculado significa que existe una asociación, no que todos los envíos tengan origen, mapeo y opciones válidos para un resultado.

El selector manual permite instrumentos autorizados del mismo sitio aunque su programa difiera. Las recomendaciones no asignan por sí solas; la persona usuaria debe validar los datos. Un grupo sin escuela identificada puede aparecer como una respuesta individual. Las respuestas duplicadas o excluidas no se ofrecen como candidatas pendientes.

## Se vinculó un grupo o instrumento por error

En la pestaña de calidad identifica la fila y usa **Desvincular**; revisa el nombre en el diálogo y confirma. Se elimina la membresía de ese grupo y, cuando ya no quedan respuestas para el instrumento, su complemento. Las respuestas originales no se borran: quedan disponibles para una asignación manual posterior y se desactiva su reasignación automática. También puede desvincularse un complemento sin grupos desde su tarjeta.

Los cursos completados no permiten esta edición directamente. Reabrir un reporte publicado, cuando esté autorizado, es una acción separada con controles y permisos. Las publicaciones ya guardadas son instantáneas y no deben considerarse actualizadas por la desvinculación.

## Hay respuestas, pero no aparece un porcentaje CQS

- **Sin instrumento o grupo:** confirma primero la asociación y que el instrumento sea el correcto. Si no hay filas en el selector, verifica sitio, permisos, migración y si ya están en un curso revisado/publicado.
- **Contexto por revisar:** revisa escuela, actividad, fecha y cambios posteriores a la vinculación. Una asociación manual puede registrar el contexto revisado; no sustituye la comprobación de correspondencia.
- **Origen por revisar:** existen respuestas que no se interpretan de forma segura, por ejemplo identificadores sin resolver o matrices ambiguas. Revisa la estructura y el origen, sin compartir datos personales.
- **Sin preguntas de evaluación:** revisa en la versión CQS las asignaciones a curso, instructor o desarrollo profesional y sus usos en reporte. Una importación de configuración no agrega envíos.
- **Revisa la escala y la recomendación:** las dos últimas opciones de la escala son favorables por defecto; verifica su orden y la opción de inversión. En recomendación configura la respuesta positiva. Usa el diagnóstico del curso para corregir valores no reconocidos o la respuesta positiva para el curso o la versión completa, según permisos.
- **Sin respuestas válidas o porcentaje pendiente:** verifica la distribución, las respuestas excluidas y las opciones efectivas. No reemplaces una falta de datos por cero ni presupongas que todas las respuestas vinculadas se admitieron.

## CQS con instructores o actividad ausente

Los identificadores de instructor 1, 2 y 3 son opcionales; las preguntas de evaluación de un instructor deben corresponder al identificador del mismo instructor. Las referencias como `{instructor2}` pueden sugerir una asignación que debe revisarse. Sin un nombre identificable no se debe atribuir esa evaluación a otra persona. El grupo y la actividad se identifican mediante las preguntas configuradas cuando existen; los avisos de discrepancia requieren revisión humana.

## Corrección de versión y reporte

Modificar la configuración crea una versión nueva; las respuestas vinculadas conservan su versión hasta ejecutar **Actualizar versión del instrumento** en la pestaña de aprendizaje o CQS del curso. El sistema comprueba compatibilidad y conserva las publicaciones anteriores. En CQS, el testimonio aparece cuando la pregunta tiene ese uso en la versión vinculada y hay respuestas válidas; el nombre se obtiene del mismo envío cuando está configurado. La consulta de varios cursos puede incluir CQS compatible y no cambia las membresías individuales.
