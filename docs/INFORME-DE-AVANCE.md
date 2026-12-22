# Informe de avance al 22 de diciembre de 2026

**Plataforma San Lucas Becas.** Competencia UADE y Fundación Pastoral Universitaria San Lucas.  
**Equipo 1, Impulso:** Maria Paz Traversi, Julieta Tatiana Castillo, Valentina Castillo, Melinda Selles y Taiel Vinograd. Referente de la Pastoral: Mauricio Cuellar.

## En una línea

Tenemos una primera versión de los dos módulos de la especificación funcionando en un modo demo con datos de prueba. Todavía la estamos revisando y puliendo, y quedan pendientes la puesta en línea sobre Supabase y la carga de los datos reales de la Fundación.

## Funcionalidades desarrolladas

Lo que sigue está en una primera versión que se puede probar hoy con las cuentas de demo y tiene pruebas automáticas. Seguimos revisando cada pantalla.

**Módulo 1, seguimiento de becados (prioridad 1)**

- **Legajo único.** Se busca a la persona por nombre, DNI o correo y se ve su historia completa en un solo lugar: postulación, documentos, charla, evaluación, ingreso, reportes, fichas del tutor, bitácora, alertas y renovaciones. Era el pedido central del kickoff.
- **Reporte periódico del becado**, con un instrumento único: asistencia, promedio, materias, finales, grupos de estudio, autoevaluación, integración, ánimo y cambios en la situación del hogar. Se guarda solo mientras se escribe.
- **Ficha del tutor UADE**, con la comparación lado a lado entre lo que dice el becado y lo que ve el tutor. El tutor no accede a datos socioeconómicos ni personales.
- **Bitácora del voluntariado pastoral**, privada, con derivación psicosocial.
- **Alertas tempranas automáticas** con semáforo (en regla, preventivo, crítico). Son 13 reglas: ritmo de materias contra la meta anual, promedio, asistencia, caída de notas, pérdida de regularidad, riesgo de abandono, pérdida de ingresos, pedido de acompañamiento, diferencias con el tutor y reporte atrasado, entre otras.
- **Tablero de retención**: UADE frente a las demás universidades, por universidad, cohorte y año de cursada, y entrega de reportes.
- **Renovaciones**: apertura del ciclo, documentación, regularidad confirmada por la universidad, renovación automática donde corresponde (Favaloro y UCA los primeros dos años) y carta de excepción académica en PDF.
- **Importación de planillas históricas** (CSV o Excel) y **exportación** de los listados a CSV, Excel y PDF.

**Módulo 2, aspirantes (prioridad 2)**

- Portada pública, registro con verificación de correo y **formulario de postulación en cinco pasos**, con carácter de declaración jurada.
- **Test de lectura cronometrado**, con el tiempo controlado por el servidor y un solo intento.
- **Pre-filtro automático** al enviar: edad, nacionalidad, promedio, sanciones, materias adeudadas, carrera, ingreso por integrante, zona y test. Quien no continúa queda en una base de re-contacto.
- Carga y revisión de **documentos**, material de **preparación** con simulacros y orientación vocacional.
- **Charla informativa** con turnos, cupo y código QR. Acreditación con cámara, con un código corto o desde la lista. Al cerrar la charla, quien faltó queda dado de baja.
- **Evaluación socioambiental**: cruce con Nosis por planilla, asignación de duplas, **formulario del hogar desde el celular que funciona sin conexión**, tabulación y dictamen sugerido. El dictamen final lo decide una persona.
- **Portal de la universidad**: checklist de lo recibido, notas del ingreso y condición final. Al aprobar, la misma cuenta pasa a ser de becado.
- **Aliados estratégicos** (idea del kickoff): cada escuela o institución ve en qué etapa están sus referidos, sin datos sensibles.

**Transversal**

- **8 perfiles** con permisos aplicados en la base de datos (seguridad por fila en las 30 tablas) y auditoría que no se puede modificar.
- Cronograma del programa, convocatorias y carreras, umbrales configurables, usuarios y perfiles.
- **Identidad visual de la Fundación, en una primera versión:** logo y paleta de la Pastoral San Lucas en toda la plataforma. Diseño pensado primero para celular, con poco texto e íconos.
- **76 pruebas automáticas** de reglas y permisos y **12 flujos de punta a punta** en el navegador. Todas pasan.

## Así se ve hoy

![Portada pública, con la identidad de la Fundación](capturas/01-portada.png)

![Tablero de retención de la Fundación](capturas/10-tablero.png)

![Inicio del becado, con su semáforo y sus metas](capturas/40-mi-beca.png)

![Evaluación socioambiental: cruce de lo declarado, Nosis y la visita](capturas/22-evaluacion-socioambiental.png)

## En desarrollo

- **Puesta en línea sobre Supabase.** El código de conexión y las migraciones están escritos, pero todavía no los probamos contra un proyecto real. Es el siguiente paso.
- **Correos reales** para la verificación y los avisos. Hoy los avisos se ven dentro de la plataforma y, en la demo, el código de verificación se muestra en pantalla.
- **Tareas automáticas diarias** (reportes vencidos, recordatorio de documentos): escritas, sin probar.

## Pendiente

- **Ajustes de diseño y de experiencia de uso (UX/UI)** en varias pantallas: todavía no las revisamos todas en detalle y queremos mejorarlas con lo que surja de las pruebas con usuarios.
- Cargar los **datos reales**: columnas de las planillas de la Fundación, umbrales de alerta, cupos, carreras y lista de aliados. Hoy son valores de ejemplo y se cambian desde la pantalla de configuración.
- Adjuntar el PDF del informe Nosis, ubicar domicilios con un servicio de mapas (hoy se usa una lista de localidades) y recordatorios automáticos a los aliados.
- Pruebas con usuarios reales de cada perfil, prueba del lector de QR en celulares y prueba con el volumen esperado (más de 600 aspirantes por año).
- Versión final de los manuales y capacitación.

## Dificultades y desafíos

- **Todavía no contamos con un entorno en la nube ni con los datos reales.** Lo resolvimos con un modo demo: la base PostgreSQL corre dentro del navegador con las mismas migraciones que van a ir a Supabase, así que lo construido no se rehace.
- **Cada universidad pide cosas distintas.** Las reglas del pre-filtro, los cupos y la renovación automática se configuran por convocatoria y por universidad.
- **Confidencialidad entre perfiles.** La resolvimos en la base de datos y no en las pantallas, y la cubrimos con pruebas: el tutor no ve lo socioeconómico, la dupla de campo no ve los montos declarados y el aliado no ve datos personales.
- **Visitas con mala señal.** El relevamiento se guarda en el teléfono y se envía solo cuando vuelve la conexión.
- **Definiciones que todavía esperamos** (umbrales, columnas de las planillas). Dejamos todo configurable para no frenar el desarrollo.

## Próximos pasos

1. Primera quincena de enero: crear el proyecto en Supabase, aplicar las migraciones, probar el acceso por correo y cargar los datos de la Fundación (planillas y definiciones que esperamos recibir por medio de Juan, y los becados históricos).
2. Segunda quincena de enero: probar con una persona de cada perfil, hacer los ajustes de diseño y de uso, y cerrar los manuales y la capacitación. Todo antes del 31 de enero.
3. Demo presencial el 5 de febrero de 2027.

## Qué se entrega con este informe

- Código fuente completo en <https://github.com/Taiel1998/san-lucas-becas>, con instrucciones para correrlo en una computadora en dos comandos.
- Video de un minuto con la aplicación funcionando.
- Manual de usuario por perfil, manual técnico y guía de puesta en línea.
