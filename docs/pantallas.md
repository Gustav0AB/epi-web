# Pantallas y navegación

El menú efectivo depende del rol, funciones y sitios autorizados. Las rutas se comprueban en `apps/web/src/App.tsx`; algunas rutas antiguas redirigen al área nueva.

| Área | Ruta | Uso y controles principales |
| --- | --- | --- |
| Acceso | `/login` | Inicio de sesión; el idioma puede cambiarse en la interfaz. |
| Inicio | `/home` | Resumen de actividad para quien tenga acceso a `home`. |
| Cursos | `/courses` | Filtros por sitio, instrumento, tipo, estado, escuela y fechas; selección para consulta, agrupación manual y reporte interno. |
| Revisión de curso | Dentro de Cursos | Revisar envíos, contexto, momentos, exclusiones y alertas; confirmar curso; ajustar esperados; consultar aprendizaje, otras preguntas y satisfacción. La fecha ayuda a identificar momentos duplicados o fuera del día. |
| Evaluación de aprendizaje | Dentro del curso | Categorías seleccionables, bases, resultados Pre/Post, mejora, gráficas y descargas disponibles. Las categorías con un solo momento se tratan en otras preguntas. |
| Otras preguntas | Dentro del curso | Preguntas informativas, sin puntuación o con un solo momento; muestra tipo, recuento y momento según la clasificación disponible. |
| Evaluación de satisfacción | Dentro del curso | Resultados CQS por instrumento y uso, actividades, citas e instructores. `Agregar instrumento` muestra recomendaciones, selector CQS y filtros de nombre y fecha; permite un grupo en cursos normales o varios en cursos agrupados manualmente. Los grupos vinculados pueden desvincularse en cursos editables. |
| Seguimiento | `/followup` | Selección de sitio, instrumento de aprendizaje y seguimiento, rangos y comparación de categorías/subcategorías compatibles. |
| Instructores | `/instructors` | Consulta de instructores, sitios/cursos y resultados asociados; visibilidad y detalle dependen del permiso. |
| Instrumentos: formularios | `/instruments/forms` | Catálogo, filtros, sincronización, asistente, versiones, migración y avance. Acceso de administrador de sistema. |
| Instrumentos: cuentas | `/instruments/accounts` | Cuentas Jotform y etiquetas incluidas. Acceso de administrador de sistema. |
| Instrumentos de referencia | `/instruments/references` | Consulta de instrumentos de referencia para administradores. |
| Reportes | `/reports` | Consulta de publicaciones; el visor de reportes usa la vista interactiva. |
| Preparar reporte | `/reports/prepare/:id` | Plantilla de curso, textos/fotos editables, vista previa y publicación según permisos y validaciones. |
| Reporte interno | `/reports/internal` | Consulta agregada de cursos seleccionados; puede incluir revisados y no guarda la consulta como reporte publicado. |
| Administración | `/organization-management` | Pestañas de organizaciones, sitios, usuarios y categorías según rol. |
| Auditoría | `/audit-log` | Consulta de eventos y detalles para administrador de sistema. |

En el asistente de aprendizaje hay cinco pasos: información general, preguntas, ponderaciones, puntuación y revisión/activación. En CQS se muestran tres: información general, identificadores/preguntas y revisión/activación. La revisión por pregunta requiere confirmación manual cuando corresponda. La interfaz usa indicadores de carga tipo skeleton para contenido y estado de carga en controles cuando aplica.

Las imágenes del reporte usan recursos según el nombre del sitio configurado al instrumento principal: México, Belice/Belize, Costa Rica, Galápagos y Yellowstone. El resto usa un estilo neutro. El PDF de curso captura la vista de documento; la vista inmersiva puede diferir en tamaño y comportamiento.

## Detalle de trabajo en Cursos

La lista diferencia cursos de respuestas individuales, muestra totales y estados, y ofrece selección para consulta o agrupación. Los filtros de fecha restringen el conjunto mostrado; para reportes internos los cursos seleccionados deben ser revisados o completados y el límite mostrado es 50. La agrupación manual parte de filas detectadas y pasa a la misma pantalla de confirmación: no constituye por sí sola una publicación.

La revisión muestra datos contextuales y permite abrir respuestas individuales; se pueden corregir momento, escuela, fecha, actividad y otros datos disponibles, excluir o eliminar según el control y permiso. Una alerta de fecha invita a revisar discrepancias; no cambia el momento automáticamente. Después de confirmar, la pestaña de aprendizaje presenta bases, categorías, índices y gráficas. El selector de categorías afecta los resultados comparables. `Otras preguntas` reúne preguntas informativas y resultados que no tienen ambos momentos. La pestaña de calidad es independiente.

## Detalle del asistente

En el primer paso se define el instrumento y se puede importar CSV/Excel o prellenar. La importación muestra cuántas preguntas se procesaron; el usuario termina la revisión en el segundo paso. Una carga nueva sustituye la información precargada para ese flujo. En aprendizaje, el segundo paso muestra filtros de sección, estado, categoría/subcategoría y búsqueda por texto; selección visible, edición masiva y confirmación están disponibles. `Incompleta` indica un requisito faltante; `Pendiente` no equivale necesariamente a incompleta; `Revisada` requiere la acción de revisión y validez.

En ponderaciones se definen puntos por categoría y porcentajes de subcategorías; el asistente calcula máximos por pregunta. En puntuación se revisan las opciones, máximos y dirección de escalas aplicables. El último paso valida y activa; las versiones anteriores conservan su configuración. En CQS, el segundo paso agrupa identificadores y asignaciones de curso, instructores y desarrollo profesional; satisfacción general, actividades y recomendación permiten clasificar sus opciones como favorables, no favorables o excluidas. Las preguntas de actividades con opciones idénticas pueden configurarse en grupo. El tercero revisa y activa. Los identificadores no se asignan en masa.

## Detalle de reportes

El reporte de curso usa fotografías, textos editables y bloques con resultados. La cita puede seleccionarse en satisfacción y conserva el nombre del mismo envío cuando está disponible. En la vista interactiva los textos pueden confirmarse para ver su presentación. El reporte interno agrega cursos seleccionados sin crear por ello una publicación. La consulta de publicaciones trabaja con instantáneas y el PDF de curso captura la vista de documento. Las gráficas pueden exponer exportación PNG o SVG según su componente; la edición concreta posterior depende del programa receptor.
