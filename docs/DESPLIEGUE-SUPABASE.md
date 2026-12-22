# Puesta en línea sobre Supabase

La plataforma usa dos servicios: **Supabase** (base de datos, cuentas y archivos) y **GitHub Pages** (el sitio). El proyecto de Supabase se llama `san-lucas-becas` y está en San Pablo, la región más cercana.

## Cómo se prueba antes de subir

`./scripts/supabase-local.sh` levanta un Supabase completo en Docker, carga las migraciones y los datos de ejemplo, y recorre en el navegador los mismos flujos que las pruebas de punta a punta, con correos de verdad en un buzón de prueba. También comprueba lo que solo existe en Supabase: permisos por la API pública, archivos privados y planillas grandes. No toca el proyecto en línea.

## 1. Base de datos

Las migraciones de `supabase/migrations/` se ejecutan en orden, y después `supabase/datos_iniciales.sql`, que carga universidades, carreras, localidades, umbrales y el test de lectura con valores de ejemplo hasta tener los de la Fundación.

**Nunca se ejecuta en línea nada de `supabase/local/`**: son personas ficticias y claves de demostración.

Una vez cargada la base, las migraciones ya aplicadas no se editan. Cada cambio va en un archivo nuevo, con el número siguiente.

## 2. Correo de los códigos

Quien se registra recibe un código de 6 números. El correo que trae Supabase no alcanza: solo le escribe a los miembros de la organización, manda 2 correos por hora y en el plan gratuito no deja cambiar el texto. Hace falta un correo propio.

Lo más simple es una cuenta de Gmail de la Fundación o del equipo, creada para esto (hasta unos 500 correos por día):

1. En la cuenta de Google, activar la **verificación en dos pasos**.
2. En <https://myaccount.google.com/apppasswords>, crear una **contraseña de aplicación** llamada «Becas San Lucas». Son 16 letras.
3. En Supabase, **Authentication > Emails > SMTP Settings**, activar **Custom SMTP** y completar:

| Campo | Valor |
| --- | --- |
| Sender email | la cuenta de Gmail |
| Sender name | Becas San Lucas |
| Host | `smtp.gmail.com` |
| Port | `465` |
| Username | la cuenta de Gmail |
| Password | la contraseña de aplicación |

4. En **Authentication > Emails > Templates**, pegar el contenido de `supabase/plantillas/confirmar-cuenta.html` en «Confirm signup» y el de `supabase/plantillas/recuperar-clave.html` en «Reset password».
5. En **Authentication > Rate Limits**, subir los correos por hora de 30 a 100 antes de abrir una convocatoria.

La contraseña se escribe solo en Supabase. No va en el código, en un chat ni en un correo.

## 3. Ingreso

En **Authentication**:

- **Sign In / Providers > Email:** «Confirm email» activado, largo mínimo de clave 8 y código de 6 números.
- **URL Configuration > Site URL:** la dirección pública del sitio.

## 4. Primera cuenta de la Fundación

Todas las cuentas nacen como postulante. La primera cuenta administradora se asigna a mano, una sola vez: la persona se registra en el sitio, confirma el código y después, en el SQL Editor:

```sql
update users_profiles set role = 'ADMIN_FUNDACION' where email = 'correo@de-la-fundacion';
```

Desde ahí, los demás perfiles se asignan en la pantalla «Usuarios».

## 5. Sitio

`.github/workflows/publicar.yml` compila y publica en GitHub Pages con cada cambio en `main`. En el repositorio, **Settings > Pages > Source** tiene que decir **GitHub Actions**. Antes de publicar, el proceso corre las pruebas y se detiene si en la versión pública quedó algo de la demo.

La clave que figura ahí es la **publicable**: está hecha para verse en el navegador. La clave secreta (`service_role` o `sb_secret_`) nunca va en el repositorio ni en la aplicación.

## 6. Límites del plan gratuito

- Supabase puede **pausar el proyecto tras una semana con poca actividad**. Se reactiva desde el panel. Conviene entrar el día antes de la presentación.
- **No hay copias de seguridad para descargar.** Antes de cargar datos reales de postulantes conviene pasar al plan pago o programar una copia propia.
- Desde una misma conexión se pueden registrar unas 30 personas por hora. En una charla en una escuela, con todos en el mismo wifi, conviene que usen los datos del celular o subir ese límite.
