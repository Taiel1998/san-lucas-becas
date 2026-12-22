# San Lucas Becas

Plataforma para la **Fundación Pastoral Universitaria San Lucas**: lleva a cada persona desde la preinscripción a la beca hasta su renovación, en un solo sistema. Desarrollo del **equipo 1, Impulso**, para la competencia UADE.

Estado al 22 de diciembre de 2026: hay una primera versión de los dos módulos funcionando en modo demo, con datos ficticios, todavía en revisión. Faltan la puesta en línea sobre Supabase, los datos reales y ajustes de diseño. El detalle está en [docs/INFORME-DE-AVANCE.md](docs/INFORME-DE-AVANCE.md).

## Probarla en dos minutos

Hace falta [Node.js](https://nodejs.org) 22 o más nuevo.

```bash
git clone https://github.com/Taiel1998/san-lucas-becas.git
cd san-lucas-becas
npm ci
npm run dev
```

Abrí <http://localhost:5173>. Sin configurar nada, la aplicación corre en **modo demo**: una base PostgreSQL completa dentro del navegador ([PGlite](https://pglite.dev)), con las mismas migraciones que van a Supabase y datos de ejemplo. La primera carga tarda unos segundos.

En la pantalla de ingreso hay accesos directos. Todas las cuentas usan la clave `demo1234`. Esos accesos y esas cuentas existen solo en modo demo: conectada a Supabase, la pantalla de ingreso muestra únicamente correo y clave.

| Perfil | Correo | Qué ver |
| --- | --- | --- |
| Fundación | `fundacion@demo.test` | Tablero, legajo único, alertas, renovaciones, aspirantes, socioambiental |
| Becado | `becado@demo.test` | Su semáforo, el reporte periódico, la renovación |
| Postulante | `postulante@demo.test` | Su recorrido, documentos, preparación, charla con QR |
| Tutor UADE | `tutor@demo.test` | Su cartera y la ficha comparativa |
| Voluntariado pastoral | `pastoral@demo.test` | Su célula y la bitácora |
| Voluntariado de campo | `campo@demo.test` | Sus visitas y el relevamiento del hogar |
| Universidad | `uade@demo.test` | Ingreso y regularidad de sus becados |
| Aliado estratégico | `aliado@demo.test` | La etapa de sus referidos |

Para empezar de cero como postulante, usá «Empezar mi postulación» en la portada: en la demo el código de verificación aparece en pantalla.

Dos cosas a tener en cuenta en modo demo: los datos viven solo en ese navegador (el botón «Reiniciar datos» los devuelve al estado inicial) y se usa en una sola pestaña a la vez.

## Qué incluye

- **Módulo 1, seguimiento de becados:** legajo único, reporte periódico, ficha del tutor, bitácora pastoral, alertas tempranas con semáforo, tablero de retención, renovaciones con carta de excepción, importación y exportación.
- **Módulo 2, aspirantes:** convocatorias, formulario en cinco pasos, test de lectura cronometrado, pre-filtro automático, documentos, preparación, charla con QR, evaluación socioambiental con formulario sin conexión, portal de la universidad y aliados.
- **Transversal:** 8 perfiles con permisos en la base de datos, auditoría inmutable, cronograma, configuración de umbrales.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Revisa tipos y compila a `dist/` |
| `npm run preview` | Sirve lo compilado en <http://localhost:4173> |
| `npm test` | 86 pruebas de la base: reglas de negocio y permisos |
| `npm run e2e` | 15 flujos de punta a punta en el navegador (necesita `npm run build` antes) |
| `npm run verificar` | Todo lo anterior, en orden |

Para `npm run e2e` en otra computadora, instalá el navegador una vez con `npx playwright install chromium`.

## Cómo está armado

```
src/
  lib/backend.ts      interfaz única de datos
  lib/supa.ts         implementación para Supabase
  lib/local.ts        implementación para el modo demo (PGlite)
  paginas/            una pantalla o módulo por perfil
  ui.tsx, styles.css  componentes y sistema visual
  iconos.tsx, assets/ íconos propios y logo de la Fundación
supabase/
  migrations/         esquema, reglas, consultas por perfil y seguridad
  local/              datos de ejemplo y adaptación para el modo demo
tests/                pruebas de la base
e2e/                  pruebas de punta a punta
docs/                 informe, manuales, capturas y video
```

Las reglas de negocio y los permisos viven en PostgreSQL, no en las pantallas: funciones para cada operación sensible, seguridad por fila en todas las tablas y auditoría por disparadores. Por eso el modo demo y Supabase comparten el mismo código SQL.

## Documentación

- [Informe de avance](docs/INFORME-DE-AVANCE.md)
- [Manual de usuario](docs/MANUAL-DE-USUARIO.md), por perfil y con capturas
- [Manual técnico](docs/MANUAL-TECNICO.md): arquitectura, modelo de datos, seguridad, reglas y límites conocidos
- [Puesta en línea sobre Supabase](docs/DESPLIEGUE-SUPABASE.md)
- [Video de avance](docs/video/avance-san-lucas-becas.mp4), de un minuto

Los cuatro documentos están también en PDF, en `docs/pdf/`.

## Lo que todavía no está probado

La conexión a Supabase (`src/lib/supa.ts` y las migraciones `0006` y `0007`) está escrita pero no se ejecutó contra un proyecto real. Tampoco se probó el envío de correos ni el lector de QR con la cámara de un celular. El logo se tomó de una imagen publicada por la Fundación: conviene reemplazarlo por el archivo original. Los umbrales, cupos, carreras y aliados son valores de ejemplo.

## Equipo

Maria Paz Traversi, Julieta Tatiana Castillo, Valentina Castillo, Melinda Selles y Taiel Vinograd. Referente de la Pastoral: Mauricio Cuellar.
