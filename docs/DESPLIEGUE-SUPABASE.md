# Puesta en línea sobre Supabase

> **Esta guía todavía no se ejecutó.** El código para Supabase está escrito, pero desde el entorno de desarrollo no se pudo crear un proyecto real. Lo que sigue es el procedimiento previsto. La primera vez hay que tomarlo como una prueba, no como una receta verificada. Lo que ya está probado es el SQL de las migraciones `0001` a `0005`, sobre PGlite y sobre PostgreSQL 16.

## Qué hace falta

- Una cuenta en [supabase.com](https://supabase.com) y un proyecto nuevo, en la región más cercana (São Paulo).
- Un lugar donde alojar el sitio estático: Vercel, Netlify, Cloudflare Pages o similar.
- Node.js 22 para compilar.

## 1. Crear la base

En el proyecto de Supabase, abrir **SQL Editor** y ejecutar las migraciones en orden, una por vez:

1. `supabase/migrations/0001_esquema.sql`
2. `supabase/migrations/0002_identidad_y_becados.sql`
3. `supabase/migrations/0003_aspirantes.sql`
4. `supabase/migrations/0004_consultas.sql`
5. `supabase/migrations/0005_seguridad.sql`
6. `supabase/migrations/0006_storage_supabase.sql`
7. `supabase/migrations/0007_programacion_supabase.sql` (opcional; antes hay que activar `pg_cron` en Database > Extensions)

**No ejecutar** `supabase/local/shim.sql` ni `supabase/local/seed_demo.sql`. El primero imita lo que Supabase ya trae. El segundo carga personas ficticias con un sistema de claves que solo existe en la demo.

Si se usa la CLI de Supabase, alcanza con `supabase link` y `supabase db push`, porque los archivos ya están en `supabase/migrations/`.

## 2. Cargar los datos iniciales

Las migraciones crean la estructura, no el contenido. Antes de abrir una convocatoria hay que cargar:

- universidades y carreras con beca;
- localidades;
- los registros de `settings`: `umbrales_renovacion`, `matriz_socioambiental` y `test_lectura` (el texto del test);
- las preguntas del test de lectura;
- los períodos de seguimiento.

Como referencia, las líneas 27 a 122 de `seed_demo.sql` muestran el formato de cada una con valores de ejemplo. **Pendiente:** armar un archivo de datos iniciales con los valores definitivos de la Fundación. Convocatorias, charlas, aliados y cronograma se cargan después desde la aplicación.

## 3. Configurar el ingreso

En **Authentication**:

1. **Providers > Email:** activar «Confirm email».
2. **Email Templates > Confirm signup:** la aplicación pide un código de 6 números, así que la plantilla tiene que incluir `{{ .Token }}`. Por ejemplo: «Tu código para activar la cuenta es {{ .Token }}».
3. **URL Configuration > Site URL:** la dirección pública del sitio.
4. **SMTP Settings:** el servicio de correo que trae Supabase es de prueba y tiene un límite bajo de envíos por hora. Para una convocatoria real hay que configurar un proveedor propio.

## 4. Crear la primera cuenta de la Fundación

Todas las cuentas nacen como postulante. La primera cuenta administradora se asigna a mano, una sola vez:

1. Registrarse desde la aplicación con el correo de la Fundación y confirmar el código.
2. En SQL Editor:

```sql
update users_profiles set role = 'ADMIN_FUNDACION' where email = 'correo@de-la-fundacion';
```

Desde ahí, los demás perfiles se asignan en la pantalla «Usuarios».

## 5. Compilar y publicar

Crear un archivo `.env` a partir de `.env.example`, con los datos de Project Settings > API:

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=...
```

Va la clave `anon`, que es pública. La clave `service_role` **nunca** va en la aplicación.

```bash
npm ci
npm run build
```

Publicar la carpeta `dist/`. Las rutas usan `#`, así que no hace falta configurar redirecciones en el alojamiento.

## 6. Verificar

Con dos cuentas de prueba, recorrer lo mismo que cubren las pruebas automáticas:

- [ ] Registrarse, recibir el código por correo e ingresar.
- [ ] Completar una postulación y pasar el pre-filtro.
- [ ] Subir un documento y abrirlo desde la cuenta de la Fundación.
- [ ] Con la cuenta postulante, confirmar que no se ve nada de otra persona.
- [ ] Reservar una charla y acreditar con el código.
- [ ] Importar una planilla de becados y enviar un reporte.
- [ ] Revisar que cada acción aparece en «Auditoría».

## Puntos a mirar con atención

Son los lugares donde el modo demo y Supabase se comportan distinto, y donde es más probable que aparezca un ajuste:

- **Disparadores sobre `auth.users`.** La migración `0002` crea dos, para generar el perfil al registrarse. Hay que ejecutarla con el usuario `postgres`, que es el del SQL Editor.
- **Subida de archivos.** La ruta que arma `supa.ts` empieza con el identificador de la persona, y de eso depende la política del depósito.
- **Mensajes de error del ingreso.** `supa.ts` reconoce el caso «correo sin confirmar» por el texto que devuelve Supabase.
- **Horarios de las tareas programadas.** `pg_cron` trabaja en UTC; los horarios de `0007` ya están corridos tres horas.
