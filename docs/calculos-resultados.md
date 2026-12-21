# Cálculos, bases y límites

## Aprendizaje

El motor agrupa por versión de definición y momento, con bases de respuestas válidas, incompletas, excluidas y contexto pendiente. CQS y seguimiento no son Pre/Post de aprendizaje. Las preguntas evaluables deben tener configuración válida y pertenecer al análisis; preguntas informativas y excluidas no suman puntuación.

En el asistente, los puntos de las categorías se distribuyen sobre 100; las subcategorías de cada categoría deben sumar 100 % y su máximo se distribuye entre las preguntas aplicables. Las opciones de escala reciben valores conforme a la regla configurada, incluida inversión cuando proceda. Se conserva precisión en los cálculos; el formato de pantalla puede presentar menos decimales. En una pregunta de respuesta única pueden configurarse varias respuestas correctas alternativas: cada alternativa correcta obtiene el máximo, no la suma de máximos.

En la agregación de curso una pregunta aporta `puntos / máximo aplicable × 100`; las preguntas dentro de la subcategoría se combinan con igual factor en el flujo actual. Las subcategorías se combinan usando sus pesos configurados; las categorías alimentan el índice con los pesos correspondientes. Sin configuración completa o datos aplicables, el valor puede quedar no disponible: no se sustituye por cero. El código exacto está en `course-results.ts`, `course-aggregation.ts`, `packages/shared/src/course-category-selection.ts` y los esquemas compartidos.

El cambio relativo se calcula respecto a Pre: `(Post − Pre) / Pre × 100`; no está disponible cuando Pre es cero o falta. La mejora general compara únicamente las categorías incluidas y comparables en ambos momentos, aplicando los pesos efectivos; el detalle debe revisarse para conocer exclusiones. No equivale necesariamente a una diferencia de puntos porcentuales. La desviación estándar puede estar deshabilitada, ser poblacional o muestral; la muestral necesita al menos dos valores válidos.

## Calidad CQS: propuestas no aprobadas

Las propuestas se calculan solo si las opciones son reconocibles y los conteos válidos. Recomendación: `Sí / (Sí + No) × 100`; opciones como «tal vez» no entran en ese denominador. Satisfacción, actividades e instructores: `4 o 5 / respuestas válidas × 100` para escala numérica reconocida, o `Excelente o Above Average / respuestas válidas × 100` en vocabularios reconocidos. Se muestran hasta cinco actividades con mayor porcentaje favorable. Sin base suficiente o vocabulario compatible no se inventa un porcentaje. La aprobación de estas reglas sigue pendiente: son solo vista previa y no se presentan como metodología oficial aprobada.

Las citas se eligen desde una respuesta configurada como testimonio; si existe, el nombre procede del mismo envío. El sistema conserva las protecciones de permisos y privacidad de comentarios.

## Seguimiento

Se compara el conjunto de cursos del periodo con respuestas del instrumento de seguimiento del evento, no necesariamente las mismas personas. Solo se consideran pares de categorías/subcategorías presentes en ambos instrumentos y reglas/preguntas compatibles; diferencias de texto, opciones, puntuación o configuración pueden impedir comparar. Los rangos de curso y evento son independientes. No afirmar causalidad ni emparejamiento individual.

## Pendientes metodológicos

Los pesos de IAA corto/largo, suficiencia de CQS y reglas finales de seguimiento requieren validación de EPI cuando no estén aprobados expresamente. El funcionamiento técnico existente no constituye aprobación metodológica. Ante discrepancias revisar la versión, bases, exclusiones, configuración y condiciones de publicación antes de cambiar datos.
