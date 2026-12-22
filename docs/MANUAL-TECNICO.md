# Manual técnico

Para quien va a mantener, revisar o poner en línea San Lucas Becas. El uso de cada pantalla está en el [manual de usuario](MANUAL-DE-USUARIO.md).

## 1. Decisiones de diseño

**Las reglas viven en la base de datos.** Cada operación sensible (enviar una postulación, dictaminar, resolver una renovación) es una función de PostgreSQL. Las pantallas no escriben en las tablas: invocan esas funciones. Un permiso mal puesto en el navegador no alcanza para saltarse una regla, porque la regla se controla del lado de la base.

**Seguridad por fila en todas las tablas.** El punto de partida es que nadie puede nada. Después se concede lo justo a cada perfil.

**Una sola interfaz de datos, dos implementaciones.** Las pantallas usan la interfaz `Backend` (`src/lib/backend.ts`) y no saben qué hay detrás:

| | Modo demo | Supabase |
| --- | --- | --- |
| Archivo | `src/lib/local.ts` | `src/lib/supa.ts` |
| Base | PGlite, PostgreSQL dentro del navegador | PostgreSQL de Supabase |
| Se activa | Sin variables de entorno | Con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` |
| Estado | Probado | Probado con Supabase en una computadora; falta recorrer cada perfil en el sitio publicado |

Los dos modos ejecutan **los mismos archivos SQL**. Por eso lo que se prueba en la demo (reglas, permisos, auditoría) es el mismo código que va a producción. Lo que cambia es lo que rodea a la base: autenticación, almacenamiento de archivos y envío de correos.

**Operativa antes que vistosa.** En el kickoff la Fundación pidió resolver el núcleo: buscar a una persona y ver toda su historia en un lugar. La interfaz prioriza eso y funciona primero en el celular.

## 2. Identidad visual

La plataforma usa la identidad de la Fundación Pastoral Universitaria San Lucas.

- **Logo.** Está en `src/assets/` en dos tamaños. Se obtuvo a partir de una imagen publicada por la Fundación, así que tiene resolución limitada. **Pendiente:** pedirle a la Fundación el archivo original y reemplazar esos dos archivos; no hay que tocar nada más.
- **Colores.** Salen del logo y están definidos una sola vez, al comienzo de `src/styles.css`: índigo `#25305b` para leer, verde `#2e7d6b` para actuar y azul `#37659e` como apoyo, sobre fondo claro.
- **El círculo** del centro del logo se repite como forma: íconos, iniciales de cada persona, anillos de avance y pasos del recorrido.
- **Semáforo.** Verde, amarillo y rojo se reservan para el nivel de riesgo. El verde del semáforo es más amarillo que el de la marca para que no se confundan, y siempre va acompañado de texto.
- **Tipografía.** Archivo, angosta y firme en los títulos como en el logo, y Faustina para los textos de lectura larga.

### Criterios de uso

- **Letra** de 17 px de base y 15 px de mínimo. Solo los nombres del menú y los números de los avisos son más chicos.
- **Botones y campos** de 44 px de alto o más, con contraste de nivel AA.
- **Un error se muestra junto a su campo**, y el cursor va al primero que falta. Lo resuelve el componente `Form` de `ui.tsx`: `revisar` valida antes de enviar y `ubicar` lleva cada error de la base a su campo.
- **Una acción masiva o definitiva se confirma** con `Confirmar`, que dice a cuántas personas alcanza y qué pasa después.
- **Tablas.** Hasta 860 px de ancho cada fila se muestra como una ficha. Las columnas marcadas `pc` solo aparecen en pantallas más anchas.
- **Menú.** Barra inferior hasta 959 px, columna de íconos hasta 1239 px y menú completo desde ahí.
- **Fechas y horas** en hora argentina, aunque el dispositivo esté en otra zona. Están centralizadas en `formato.ts`.

## 3. Tecnología

| Capa | Herramienta |
| --- | --- |
| Interfaz | React 19, TypeScript, Vite, React Router (rutas con `#`) |
| Datos | PostgreSQL: Supabase en producción, PGlite en la demo |
| Archivos | jsPDF (PDF), read-excel-file y write-excel-file (Excel), PapaParse (CSV) |
| QR | qrcode para generarlo, jsQR para leerlo con la cámara |
| Pruebas | Vitest sobre PGlite, Playwright para los recorridos en navegador, Supabase en Docker |
| Publicación | GitHub Actions y GitHub Pages |

No hay servidor propio. La aplicación compilada es un sitio estático.

## 4. Estructura del código

```
src/
  main.tsx, App.tsx     arranque, rutas y menú por perfil
  sesion.tsx            sesión y perfil actual
  ui.tsx, styles.css    componentes compartidos y sistema visual
  iconos.tsx            íconos de trazo propios
  assets/               logo de la Fundación
  lib/
    backend.ts          interfaz de datos y elección del modo
    local.ts            modo demo
    supa.ts             Supabase
    errores-supabase.ts mensajes de error de Supabase en español
    archivos.ts         importar y exportar CSV, Excel y PDF
    carta.ts            carta de excepción en PDF
    formato.ts          fechas, números y textos en español
  paginas/
    publico.tsx         portada, buscador de carreras, ingreso, registro y recuperación de clave
    postulante.tsx      postulación, test, documentos, charla, preparación
    becado.tsx          mi beca, reporte, renovación
    tutor.tsx, pastoral.tsx, campo.tsx, referente.tsx, aliado.tsx
    admin.tsx           tablero, becados, alertas, renovaciones, importación
    admin-legajo.tsx    legajo único
    admin-aspirantes.tsx  aspirantes, charlas, socioambiental
    admin-programa.tsx  cronograma, convocatorias, configuración, usuarios, auditoría
supabase/
  migrations/
    0001_esquema.sql               tipos y 30 tablas
    0002_identidad_y_becados.sql   perfiles, auditoría, estados, alertas, módulo 1
    0003_aspirantes.sql            módulo 2
    0004_consultas.sql             lecturas armadas para cada perfil
    0005_seguridad.sql             seguridad por fila y permisos
    0006_storage_supabase.sql      solo Supabase: archivos privados
    0007_programacion_supabase.sql solo Supabase: tareas programadas
    0008_montos_en_pesos.sql       lectura de montos con punto de miles
    0009_ajustes_de_la_base.sql    ruta de búsqueda fija e índices
    0010_alertas_y_avisos_claros.sql  textos de alertas y recordatorio de documentos
  datos_iniciales.sql   universidades, carreras, localidades, umbrales y test de lectura
  plantillas/           correos con el código de ingreso y de recuperación
  local/
    shim.sql            imita lo que Supabase ya trae (roles, auth.users, auth.uid)
    seed_demo.sql       personas ficticias de la demo
tests/                  pruebas de la base
e2e/flujos.mjs          recorridos completos en el navegador
scripts/
  pg16.sh               carga todo en un PostgreSQL 16 real
  supabase-local.sh     levanta Supabase en Docker y corre los recorridos ahí
  video.mjs             genera el video de avance
  documentos.mjs        arma los PDF de los manuales
  video-portada.mjs     genera el video de la portada
public/
  manifest.webmanifest, sw.js  instalación en el celular y arranque sin conexión
```

## 5. Modelo de datos

Treinta tablas, con los nombres de la especificación.

| Grupo | Tablas |
| --- | --- |
| Catálogos | `universities`, `universities_careers`, `localities`, `partner_schools`, `settings` |
| Personas | `users_profiles` |
| Convocatoria | `convocations`, `convocation_private`, `info_sessions`, `info_sessions_attendance` |
| Postulación | `applications`, `test_questions`, `comprehension_tests`, `documents`, `socioeconomic_evaluations`, `university_exam_records` |
| Preparación | `preparation_materials`, `mock_attempts`, `vocational_results` |
| Beca | `scholarships`, `followup_periods`, `scholar_followups`, `tutor_evaluations`, `pastoral_interventions`, `risk_alerts`, `renewals` |
| Gestión | `program_phases`, `tasks`, `notifications`, `audit_logs` |

**Una persona, un perfil.** `users_profiles` es el eje. Su `applications` y su `scholarships` cuelgan del mismo registro, y la beca guarda de qué postulación salió. Así el legajo muestra la historia continua, y quien ingresa sigue usando la misma cuenta.

**Becados históricos.** El importador crea el perfil sin cuenta. Cuando esa persona se registra y confirma su correo, el sistema la vincula con su legajo. El vínculo se hace recién con el correo confirmado, para que nadie se quede con un legajo ajeno registrando un correo que no controla.

### Estados de una postulación

```
POSTULACION_EN_CURSO
  ├─ RECHAZADO_PREFILTRO
  └─ PRE_APROBADO ─ CHARLA_RESERVADA
                      ├─ BAJA_INASISTENCIA
                      └─ CHARLA_ASISTIDA ─ SOCIOAMBIENTAL_PENDIENTE
                                             ├─ DICTAMEN_NO_BECABLE
                                             ├─ DICTAMEN_EN_DUDA (pasa a becable o a no becable)
                                             └─ DICTAMEN_BECABLE ─ INGRESO_EN_EVALUACION
                                                                     ├─ NO_INGRESANTE
                                                                     └─ ADMITIDO_BECADO
```

### Estados de una beca

Tres estados activos según el semáforo (`BECADO_ACTIVO_VERDE`, `BECADO_SEGUIMIENTO_AMARILLO`, `BECADO_RIESGO_ROJO`), después `EN_RENOVACION` y su resolución: `RENOVADA`, `RENOVADA_CONDICIONADA`, `NO_RENOVADA`. También `EGRESADO` y `BAJA_ABANDONO`.

Un disparador en cada tabla rechaza cualquier cambio de estado que no esté en estas secuencias, venga de donde venga.

## 6. Seguridad

### Perfiles

| Perfil | Qué alcanza |
| --- | --- |
| `ADMIN_FUNDACION` | Lee todo. Edita en forma directa solo la configuración; el resto, por funciones |
| `POSTULANTE` | Su postulación, sus documentos, su test, su charla |
| `BECADO` | Su beca, sus reportes, su renovación y sus alertas, salvo las que nacen de un tercero |
| `TUTOR_UADE` | Lo académico de su cartera y sus propias fichas |
| `VOLUNTARIO_PASTORAL` | Su célula: beca, reportes, alertas y su bitácora |
| `VOLUNTARIO_CAMPO` | Las visitas que tiene asignadas, sin lo declarado por la familia |
| `REFERENTE_UNIVERSITARIO` | Aspirantes y becados de su universidad, sin datos socioeconómicos |
| `ALIADO_ESTRATEGICO` | Nombre y etapa de las personas que derivó |

### Cómo se aplica

1. `0005_seguridad.sql` **revoca todos los permisos** y activa la seguridad por fila en cada tabla.
2. Hay 70 políticas de lectura. Las básicas son «lo propio» (postulante, becado) y «lo de mi célula» (pastoral).
3. El tutor, el referente, el voluntario de campo y el aliado **no leen tablas**. Usan funciones (`cartera_tutor`, `nomina_universidad`, `visitas_asignadas`, `seguimiento_aliado`) que devuelven solo las columnas que les corresponden.
4. Las escrituras pasan por funciones `SECURITY DEFINER` con `search_path` fijo. Cada una verifica el perfil y la pertenencia antes de actuar. Las funciones internas no tienen permiso de ejecución desde la aplicación.
5. El perfil no viaja en el token: se lee de `users_profiles` en cada consulta con `mi_rol()`.

### Confidencialidad

- La bitácora pastoral y lo que el becado escribe sobre sus dificultades no llegan al tutor ni a la universidad.
- Las alertas que nacen de un tercero (por ejemplo, «el tutor señaló riesgo de abandono») no se muestran al becado.
- El enlace de WhatsApp de cada convocatoria está en una tabla aparte y se entrega solo a quien fue pre-aprobado.
- La dupla de campo no ve los montos declarados, para que su relevamiento sea independiente.

### Auditoría

Un disparador registra en `audit_logs` cada alta, cambio y baja de 22 tablas: quién, con qué perfil, sobre qué y el valor de antes y de después. Otro disparador impide modificar o borrar ese registro.

### Archivos

En Supabase los documentos van a un depósito privado. Cada persona sube a su propia carpeta y los enlaces de descarga vencen a los 60 segundos. Se aceptan PDF, JPG y PNG de hasta 5 MB.

## 7. Reglas de negocio

### Pre-filtro

Al enviar la postulación se evalúan las reglas de la convocatoria (`convocations.rules_json`): edad, nacionalidad, carrera con beca, materias adeudadas, promedio mínimo, sanciones, ingreso por persona del hogar, distancia a la universidad y puntaje mínimo del test. Una regla sin valor no se aplica. Si alguna no se cumple, la postulación queda rechazada con su motivo. Los datos se conservan para re-contacto.

**Montos.** En pesos, el punto separa miles y la coma, centavos: «950.000» son novecientos cincuenta mil. Lo interpretan igual la pantalla (`leerMonto`) y la base (`monto()`), que guarda siempre el número.

Los requisitos base son los del kickoff: menor de 21 años, argentino o naturalizado, sin sanciones y sin adeudar materias.

### Test de lectura

El tiempo lo controla la base, no el navegador: se guarda la hora de inicio y lo que llega fuera de tiempo vale cero. Hay un solo intento. Las respuestas correctas no se envían al navegador.

### Matriz socioambiental

El puntaje sugerido combina ingresos por persona, vivienda, composición familiar y gastos, con los pesos de `settings.matriz_socioambiental`. El cruce marca las diferencias entre lo declarado, Nosis y lo relevado que superan la tolerancia configurada. El puntaje es una ayuda: el dictamen lo decide la Fundación.

### Alertas tempranas

Cada reporte del becado, ficha del tutor, intervención pastoral o novedad de la universidad vuelve a evaluar las reglas. El semáforo es el nivel más alto entre las alertas abiertas.

| Regla | Se activa cuando | Nivel |
| --- | --- | --- |
| `RITMO_MATERIAS` | Lleva menos materias de las esperadas para esa altura del año | Amarillo o rojo |
| `PROMEDIO_BAJO` | El promedio está por debajo del mínimo de renovación | Rojo |
| `NO_REGULAR` | La universidad informa que perdió la regularidad | Rojo |
| `RIESGO_ABANDONO` | El tutor marca riesgo de abandono | Rojo |
| `PERDIDA_INGRESOS` | Informa pérdida de ingresos en el hogar | Rojo |
| `APOYO_PSICOSOCIAL` | Pide acompañamiento | Rojo |
| `DERIVACION_PASTORAL` | El voluntario pide una derivación | Rojo |
| `REPORTE_ATRASADO` | Venció un período sin reporte | Amarillo |
| `ASISTENCIA_BAJA` | La asistencia está por debajo del mínimo | Amarillo |
| `SIN_GRUPO_ESTUDIO` | No participa de grupos de estudio | Amarillo |
| `CAIDA_NOTAS` | El promedio bajó respecto del reporte anterior | Amarillo |
| `INTEGRACION_BAJA` | Señala dificultades de integración o de ánimo | Amarillo |
| `DISCREPANCIA_TUTOR` | Su autoevaluación y la del tutor difieren en 2 puntos o más | Amarillo |

**Ritmo de materias.** Es la regla que la Fundación pidió en el kickoff. Si la meta anual es de 10 materias y el período está al 50% del ciclo, se esperan 5. Por debajo de lo esperado es amarillo. Por debajo del 70% de lo esperado es rojo.

Una alerta se cierra sola cuando deja de cumplirse su condición. Las que nacen de un pedido o de una señal de un tercero se cierran solo a mano, con una nota de resolución.

En cada alerta la Fundación puede abrir un **plan de intervención**: qué se va a hacer, quién lo lleva y cuándo se revisa. El voluntario asignado recibe un aviso.

### Umbrales

Están en `settings.umbrales_renovacion` y se editan desde «Configuración». Son valores de ejemplo hasta recibir los definitivos.

| Clave | Valor | Significado |
| --- | --- | --- |
| `materias_anuales` | 10 | Meta anual, estándar UADE |
| `margen_critico_pct` | 70 | Debajo de este porcentaje de lo esperado, el ritmo es rojo |
| `promedio_minimo` | 6 | Promedio mínimo para renovar |
| `asistencia_minima` | 75 | Asistencia mínima, en porcentaje |
| `caida_promedio` | 1 | Caída del promedio que dispara alerta |
| `integracion_minima` | 2 | Valor de integración o ánimo, de 1 a 5, que dispara alerta |

### Renovación

Requisitos: documentación aprobada, regularidad confirmada por la universidad y ninguna alerta crítica abierta. Si falta alguno, la base no deja renovar sin condiciones: la Fundación puede renovar con condición o no renovar, y debe dejar el motivo. En las universidades con renovación automática durante los primeros años, el ciclo se registra resuelto.

### Recordatorios

| Cuándo | Qué hace | Función |
| --- | --- | --- |
| Todos los días | Busca reportes vencidos y recalcula los semáforos | `verificar_atrasos` |
| Lunes | Avisa a quienes siguen en el proceso y les faltan documentos | `recordar_documentos` |
| Todos los días | Recuerda la charla dos días antes, una sola vez | `recordar_charlas` |
| 1.º de marzo | Recordatorio anual a los aliados | `recordar_aliados` |

Las programa `0007` y corren solo en Supabase. En la demo se disparan desde los botones de cada pantalla. Hoy crean avisos dentro de la plataforma, no correos.

## 8. Modo demo

`src/lib/local.ts` levanta PGlite, guarda la base en el navegador (IndexedDB) y ejecuta `shim.sql`, las migraciones salvo la `0006` y la `0007`, `datos_iniciales.sql` y `seed_demo.sql`.

- Cada consulta corre dentro de una transacción con el rol `authenticated` y el identificador del usuario, igual que en Supabase. La seguridad por fila aplica de verdad.
- La constante `VERSION` de ese archivo fuerza la recarga de la base. **Hay que subirla cada vez que cambia un archivo SQL.**
- Se usa en una pestaña a la vez. Una segunda pestaña muestra un aviso.
- El código de verificación del correo se muestra en pantalla, porque no hay envío de correos.
- Los archivos se guardan en la base del navegador, no en un depósito.

Las personas, escuelas y montos de `seed_demo.sql` son ficticios. Las universidades son las que la Fundación nombró en el kickoff.

## 9. Visitas sin conexión

El relevamiento se completa muchas veces sin señal, así que lo cargado se trata como el único ejemplar.

- **Vive en el teléfono** (`localStorage`) y se borra recién cuando la base confirma que lo recibió.
- **Un error se clasifica** con `ErrorDatos.rechazo`. Si la base evaluó el pedido y no lo aceptó, el relevamiento vuelve a ser borrador, con el motivo a la vista. Ante cualquier otro problema (sin red, sesión vencida, servicio caído) sigue en espera.
- **Se reintenta** al volver la conexión, al volver a la aplicación y con «Enviar ahora». Si un intento anterior llegó pero se perdió la respuesta, se reconoce como enviado.
- **Si la visita pasa a otra dupla,** lo cargado no se envía ni se borra: la pantalla lo avisa y la persona decide. Si se la vuelven a asignar, sale sola.
- **La aplicación abre sin señal.** `public/sw.js` guarda sus archivos, y el perfil y las visitas asignadas quedan en el teléfono del voluntario hasta que cierra la sesión. Los demás perfiles no guardan datos.
- **Cerrar la sesión no depende de la señal.** La cuenta sale del teléfono en el momento, aunque Supabase no conteste. No cierra la sesión en otros dispositivos.

## 10. Pruebas

| Comando | Qué prueba | Resultado al 22/12/2026 |
| --- | --- | --- |
| `npm test` | 89 pruebas de la base sobre PGlite: reglas del módulo de becados, del módulo de aspirantes y permisos por perfil | 89 de 89 |
| `npm run e2e` | 15 recorridos en un navegador real: de la postulación a la renovación, pasando por los 8 perfiles | 15 de 15, sin errores de consola |
| `npm run e2e:senal` | 9 pruebas con mala señal, con el servicio de Supabase simulado: red cortada, sesión vencida, rechazo, respuesta perdida, visita reasignada, apertura y cierre de sesión sin conexión | 9 de 9 |
| `./scripts/supabase-local.sh` | Los 15 recorridos contra un Supabase completo en Docker, con correos en un buzón de prueba | 15 de 15 |
| `./scripts/pg16.sh` | Carga las migraciones y los datos en un PostgreSQL 16 real | Sin errores |
| `npm run build` | Tipos de TypeScript y compilación | Sin errores |

Las pruebas de permisos ejecutan como cada perfil y verifican qué no puede ver ni hacer: por ejemplo, que el tutor no lee la bitácora o que un postulante no ve la postulación de otro.

Los recorridos 1 a 7 y el 12 dependen uno de otro, porque siguen a la misma persona de punta a punta. El resto se puede correr suelto, por ejemplo `SOLO=8,9 npm run e2e`. Con `CAPTURAS=docs/capturas npm run e2e` se regeneran las capturas del manual de usuario.

## 11. Límites conocidos

**Sin probar**

- Cada perfil en el sitio publicado. El sitio y la base ya están en línea, pero los recorridos se corrieron contra una copia local de Supabase.
- El envío de correos desde una cuenta propia. Los códigos llegaron a un buzón de prueba. Los demás avisos son internos, en la campana.
- El lector de QR con la cámara de un celular real. La acreditación por código corto sí está probada.
- La ejecución de las tareas programadas en su horario.
- La lectura completa con un lector de pantalla.

**Sin hacer**

- Reemplazar el logo por el archivo original de la Fundación.
- Datos reales de la Fundación. `datos_iniciales.sql` tiene valores de ejemplo.
- Actualización en vivo entre usuarios. Hoy cada pantalla consulta al abrirse.
- Formularios separados para Buenos Aires e interior, que la Fundación mencionó en el kickoff.
- Pruebas con el volumen esperado: más de 600 postulantes y 300 becas nuevas por año.

**Valores de ejemplo, a confirmar con la Fundación**

Umbrales, pesos de la matriz, cupos, carreras con beca, reglas por universidad y lista de aliados.

**Del modo demo**

Los datos viven en un solo navegador. No sirve para que varias personas trabajen a la vez: para eso hace falta Supabase.

## 12. Cómo seguir

- **Cambiar la base:** siempre en una migración nueva, con el número siguiente. Las que ya están aplicadas en Supabase no se editan. Después hay que sumarla en `local.ts`, `tests/base.ts` y `scripts/pg16.sh`, y subir `VERSION`.
- **Agregar una función:** con su `revoke` y su `grant` en la misma migración, porque la lista de permisos de `0005` no la alcanza.
- **Agregar una regla de alerta:** una llamada más a `regla_alerta` dentro de `evaluar_riesgo` (la versión vigente está en `0010`), con su prueba en `tests/becados.test.ts`.
- **Agregar un requisito al pre-filtro:** en `motivo_prefiltro` (`0003`) y en el editor de reglas de «Convocatorias».
- **Agregar una pantalla:** un componente en `src/paginas/` y su ruta en `App.tsx`. Si necesita datos nuevos, una función de lectura con su permiso.
- **Poner en línea:** [DESPLIEGUE-SUPABASE.md](DESPLIEGUE-SUPABASE.md).
