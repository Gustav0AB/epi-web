# Contexto funcional de EPI SGE

Esta guía resume las reglas necesarias para entender las tareas habituales y los casos especiales. Describe el código del repositorio, incluidos cambios locales aún no desplegados; no confirma el estado de ningún ambiente ni de datos reales. Los detalles operativos están en el [manual de usuario](manual-usuario.md), el [flujo de evaluaciones](evaluaciones-flujo.md) y [casos particulares](casos-particulares.md).

## Conceptos y separación de datos

- Un **instrumento** es la configuración versionada de un formulario. Su sitio, programa, preguntas, identificadores, roles y reglas determinan cómo se interpretan las respuestas. Jotform es el origen de los formularios y envíos; PostgreSQL conserva definiciones y respuestas procesadas.
- **Aprendizaje** compara Pre y Post; **seguimiento** compara cohortes con Post-Post, sin asegurar emparejamiento personal. Comparten partes del asistente, pero su propósito y momentos son distintos.
- **CQS** mide la calidad del curso y de instructores; tiene identificadores, asignaciones y resultados propios. No se mezcla con los resultados Pre/Post ni determina sus puntuaciones. Puede aportar satisfacción, actividades, recomendación y testimonio al reporte de curso.
- Una **edición de curso** tiene instrumento principal de aprendizaje, aplicaciones, respuestas vinculadas, datos revisados y, opcionalmente, instrumentos complementarios. Un curso publicado conserva una instantánea; editar una configuración no reescribe automáticamente sus versiones anteriores ni las publicaciones.
- Una escuela o grupo se obtiene de la pregunta configurada como identificador. La actividad del curso procede del identificador de actividad cuando está configurado; no se debe asumir que el nombre del instrumento determina siempre la actividad.

## Recorrido general

1. Se configura la cuenta Jotform y se sincroniza el catálogo. Una persona autorizada configura y activa el instrumento correspondiente al sitio. Para CQS se definen identificadores, bloques y usos de reporte; las opciones favorables de satisfacción general, actividades y recomendación se eligen explícitamente.
2. Las respuestas llegan por importación/sincronización o webhook. La primera activación programa la importación; el worker de seis horas es independiente del webhook. Los archivos CSV/Excel del asistente intercambian **configuración de preguntas**, no son una descarga de las respuestas de participantes.
3. En Cursos se revisan y confirman respuestas de aprendizaje. Los casos que no pudieron agruparse bien pueden corregirse y agruparse manualmente; agrupar no equivale a publicar.
4. En **Evaluación de calidad** se consulta CQS. La asociación automática es conservadora; si no se puede realizar, una persona revisa y selecciona los grupos. La vinculación manual no prueba por sí sola que todas las respuestas sean utilizables en los cálculos.
5. Se revisan resultados, citas y contenidos del reporte, y se publica cuando corresponde. El reporte publicado congela una instantánea; para actualizar cursos o reabrir una publicación se utilizan sus acciones explícitas y permisos correspondientes.

## Criterios importantes

- La selección manual ofrece instrumentos CQS autorizados del mismo sitio, incluso de otro programa; el usuario debe verificar el grupo y las advertencias. La vinculación automática exige coincidencias más estrictas.
- En un curso normal se permite un grupo CQS por el flujo manual; en un curso agrupado manualmente se admiten varios. La identificación de agrupaciones antiguas usa la información disponible en la auditoría y, cuando falta, las escuelas originales detectadas.
- Las opciones configuradas como **favorables** forman el numerador; las **excluidas** no forman parte del denominador. Las demás respuestas válidas cuentan como no favorables. Si falta la regla de actividades o recomendación, no se adivina el porcentaje; las versiones antiguas de satisfacción general conservan su cálculo anterior cuando no tienen una regla explícita.
- Para corregir una definición o sus reglas se debe revisar la versión utilizada por el curso. La actualización explícita de versiones de cursos disponible se aplica al instrumento principal de aprendizaje, no actualiza por sí sola un complemento CQS. No dar por actualizado un curso histórico solo porque existe una versión nueva.
- El acceso depende del usuario, su rol, funcionalidades, sitios y exclusiones de instrumentos; el servidor comprueba el alcance. No documentar ni compartir claves, tokens o respuestas personales.
