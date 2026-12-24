# Cálculos, bases y límites

## Aprendizaje

El motor agrupa por versión de definición y momento, con bases de respuestas válidas, incompletas, excluidas y contexto pendiente. CQS y seguimiento no son Pre/Post de aprendizaje. Las preguntas evaluables deben tener configuración válida y pertenecer al análisis; preguntas informativas y excluidas no suman puntuación.

En el asistente, los puntos de las categorías se distribuyen sobre 100; las subcategorías de cada categoría deben sumar 100 % y su máximo se distribuye entre las preguntas aplicables. Las opciones de escala reciben valores conforme a la regla configurada, incluida inversión cuando proceda. Se conserva precisión en los cálculos; el formato de pantalla puede presentar menos decimales. En una pregunta de respuesta única pueden configurarse varias respuestas correctas alternativas: cada alternativa correcta obtiene el máximo, no la suma de máximos.

En la agregación de curso una pregunta aporta `puntos / máximo aplicable × 100`; las preguntas dentro de la subcategoría se combinan con igual factor en el flujo actual. Las subcategorías se combinan usando sus pesos configurados; las categorías alimentan el índice con los pesos correspondientes. Sin configuración completa o datos aplicables, el valor puede quedar no disponible: no se sustituye por cero. El código exacto está en `course-results.ts`, `course-aggregation.ts`, `packages/shared/src/course-category-selection.ts` y los esquemas compartidos.

El cambio relativo se calcula respecto a Pre: `(Post − Pre) / Pre × 100`; no está disponible cuando Pre es cero o falta. La mejora general compara únicamente las categorías incluidas y comparables en ambos momentos, aplicando los pesos efectivos; el detalle debe revisarse para conocer exclusiones. No equivale necesariamente a una diferencia de puntos porcentuales. La desviación estándar puede estar deshabilitada, ser poblacional o muestral; la muestral necesita al menos dos valores válidos.

## Calidad CQS

Los resultados de CQS se calculan por instrumento, pregunta y respuestas admitidas. La satisfacción general y la recomendación se muestran al publicar cuando existen datos válidos. Cada resultado conserva la regla utilizada y la interfaz puede mostrar la etiqueta que corresponda al cálculo.

Para **satisfacción general**, **actividades** y **recomendación**, la versión del instrumento guarda por pregunta las opciones favorables y excluidas. Para definiciones anteriores de satisfacción general que no guardaron la nueva configuración, se conserva el reconocimiento previo de escala. El cálculo es `respuestas favorables / respuestas válidas no excluidas × 100`. Las opciones que no se marcan como favorables ni excluidas cuentan como no favorables. La persona configuradora debe elegir al menos una favorable; una opción no puede ser favorable y excluida simultáneamente. Si no hay regla válida, opciones compatibles o denominador, no se inventa un porcentaje.

Ejemplo: en recomendación se puede marcar «Sí» como favorable, «No» como no favorable y «Tal vez» como excluida. En una escala de actividades se pueden marcar las opciones positivas y excluir «no participó», si corresponde. Esas palabras son ejemplos de configuración, no reglas automáticas por texto. Se muestran hasta cinco actividades con mayor porcentaje favorable.

Para satisfacción de instructor y las definiciones antiguas de satisfacción general sin regla explícita se aplican las escalas reconocidas por `cqs-provisional.ts`, entre ellas 4 o 5 en la escala numérica admitida; no asumir que cualquier vocabulario produce un resultado. En reportes de temporada se agregan conteos compatibles y se conservan separadas reglas distintas.

Las citas se eligen desde una respuesta configurada como testimonio; si existe, el nombre procede del mismo envío. Los permisos controlan la visibilidad de comentarios.

## Seguimiento

Se compara el conjunto de cursos del periodo con respuestas del instrumento de seguimiento del evento, no necesariamente las mismas personas. Solo se consideran pares de categorías/subcategorías presentes en ambos instrumentos y reglas/preguntas compatibles; diferencias de texto, opciones, puntuación o configuración pueden impedir comparar. Los rangos de curso y evento son independientes. No afirmar causalidad ni emparejamiento individual.

## Interpretación de resultados

Ante discrepancias, revisa la versión del instrumento, las bases, exclusiones, pesos, configuración y condiciones de publicación antes de cambiar datos. Los indicadores de seguimiento representan cohortes y no identifican por sí mismos cambios individuales.
