# Clientuyo

Clientuyo es una PWA para fidelización y retención de pequeños negocios. El idioma se configura por negocio en código.

## Ejecutar

Requiere Node.js 22.

```sh
npm install
npm run dev
```

Para comprobar la versión de producción:

```sh
npm run build
npm run preview
```

El service worker se activa en producción, precarga los archivos de la app generados por Vite y se sirve desde `vite preview` o un hosting HTTPS. No se registra durante el servidor de desarrollo.

## Preparar Supabase

1. En el panel del proyecto Supabase, abre **Connect** y localiza la Project URL y la clave publishable (o la clave `anon` heredada).
2. Copia `.env.example` a `.env.local` en la raíz y completa ambas variables. Reinicia `npm run dev` si estaba abierto.
3. Aplica en orden las migraciones de `supabase/migrations`. No se aplican automáticamente.
4. Crea tu usuario en **Authentication → Users** y asígnalo a `clientuyo_private.platform_operators` mediante una operación administrativa confiable. No puedes asignarte este permiso desde la aplicación.
5. Abre `/plataforma` e inicia sesión con ese usuario. Para asignar un empleado, crea primero su usuario en Supabase Auth y luego introduce su User UID y rol en la plataforma.

La plataforma global está en `/plataforma`. Cada negocio tiene una dirección independiente `/negocio/<id>`; el enlace «Abrir panel» lleva a esa dirección. El usuario debe iniciar sesión y tener acceso al negocio, aunque conozca su URL.

Las variables `VITE_` se exponen en el navegador. Nunca pongas ahí contraseñas, claves `secret`, `service_role` ni tokens de administración. `.env.local` está excluido de Git.

Si una migración se ejecuta desde SQL Editor, no queda registrada en el historial de migraciones de Supabase CLI. Antes de usar `supabase db push`, hay que reconciliar ese historial con el estado real de la base de datos para no intentar aplicarla de nuevo.

## Desplegar en Vercel

1. Importa el repositorio en Vercel y selecciona la rama `master` como rama de producción. Vercel detecta Vite y ejecuta `npm run build`; el resultado está en `dist`.
2. En **Settings → Environment Variables**, añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` con la URL del proyecto Supabase y su clave publicable. Selecciona el entorno **Production** y vuelve a desplegar después de añadirlas. Nunca uses una clave `service_role`, secreta o de Resend.
3. En **Settings → Domains**, conecta el dominio deseado y revisa que los registros DNS requeridos por Vercel estén configurados. `vercel.json` permite abrir directamente rutas como `/plataforma`, `/registro/<id>` y `/mis-tarjetas`.
4. Comprueba en Supabase las migraciones y las plantillas OTP indicadas más abajo. Después prueba inicio de sesión, registro y tarjeta en el dominio publicado con datos de prueba. Configura la URL del sitio y las redirecciones de Supabase Auth si usas enlaces de correo o recuperación.

El dominio público no constituye un entorno privado aunque todavía no se anuncie. La aplicación aún no está lista para datos personales reales: sigue pendiente completar los controles de privacidad, seguridad y operación descritos en el backlog.

## Alcance actual

- Inicio de sesión con contraseña o código por correo mediante Supabase Auth para el operador, el personal y los clientes. Desde **Mis tarjetas** se puede crear o cambiar la contraseña después de iniciar sesión.
- Plataforma global para crear negocios con una primera sucursal, modificar su nombre, idioma, fondo, color compartido de círculos y barra de visitas, e imágenes de su identidad; agregar sucursales y asignar o retirar usuarios de Supabase Auth existentes.
- Panel de negocio con resumen visual e identidad real. En **Configuración** se gestionan los datos y sucursales: el administrador del negocio puede editar su nombre, fondo, colores de progreso, logo e imagen de tarjeta y añadir sucursales; el personal tiene acceso de lectura. Solo el operador global puede cambiar el idioma y administrar membresías.
- Permisos RLS para aislar los datos de cada negocio. Los datos locales de la demo anterior no se migran ni se muestran automáticamente.
- El personal autenticado puede crear clientes y registrar visitas escaneando el QR de la vista interna de su tarjeta. El backend calcula `ceil(importe / 2)` puntos y permite una visita por cliente y día para todo el negocio, independientemente de la sucursal. La fecha se calcula en `America/Bogota` para negocios en español y `Europe/Berlin` para los de alemán. Cambiar el idioma cambia también la zona horaria usada para futuras visitas.
- El resumen, clientes y visitas leen los datos del negocio en Supabase. Los administradores pueden crear y editar recompensas por puntos. El personal puede seleccionar una recompensa al escanear al cliente; el servidor descuenta los puntos de forma atómica, registra quién y en qué sucursal realizó el canje, y rechaza saldos insuficientes y reintentos duplicados. El historial conserva una copia del nombre y costo de la recompensa. Los saldos de clientes, dashboard y tarjetas muestran puntos ganados menos puntos canjeados. Los administradores pueden editar la configuración de las campañas fijas de inactividad y cumpleaños, incluido el premio y su vigencia, pero no crear otras. El envío requiere desplegar y configurar el proceso indicado más abajo.
- Cada negocio tiene un único premio por visitas, administrado por el operador de Clientuyo desde la plataforma. Los negocios nuevos empiezan con “Café gratis” cada 10 visitas; Clientuyo puede cambiar el nombre y el objetivo por negocio. Se incluyen visitas ya registradas: cada vez que se alcanza el objetivo se acumula un premio, aunque no se canjee de inmediato. Al escanear el QR personal, el empleado puede registrar un consumo o elegir **Reclamar premio**. El servidor comprueba la disponibilidad, guarda quién realizó el canje y evita utilizar dos veces el mismo premio. No se descuentan puntos ni se eliminan visitas.
- Un administrador puede obtener, abrir y revocar un enlace de tarjeta desde **Clientes → Ver tarjeta**. La tarjeta muestra visitas, saldo neto, progreso hacia recompensas por puntos e historial de canjes; el botón del premio por visitas enseña el QR para que el empleado realice el canje desde **Fidelización**. La tarjeta se actualiza al volver a ella, al pulsar **Actualizar** y periódicamente mientras está visible.
- En **Clientes**, el negocio puede mostrar su QR de registro. El cliente inicia sesión, revisa su perfil y confirma la inscripción; puede reutilizar esos datos para otros negocios y decide el consentimiento comercial por separado para cada negocio. Al iniciar sesión, **Mis tarjetas** muestra las tarjetas cuyo correo coincide con el correo verificado de la cuenta. Los registros duplicados dentro de un negocio no se vinculan automáticamente y requieren revisión; no se permiten nuevos duplicados de correo dentro de un negocio. Si una persona tiene acceso como personal y también tarjetas, puede elegir su espacio al entrar.

La migración `20261219233000_business_activity.sql` copia los registros existentes de las tablas `test_*` a las tablas de actividad. No elimina las tablas anteriores. Si los ejemplos nunca se cargaron en Supabase, no se crean automáticamente. Las nuevas operaciones usan solamente las tablas de actividad; no se deben volver a cargar ejemplos en las tablas antiguas esperando que se sincronicen.

La migración `20261220010000_visit_rewards.sql` añade el premio por visitas, el historial y los enlaces de tarjeta. Hay que aplicarla una sola vez en el SQL Editor después de las migraciones anteriores; crearla localmente no la ejecuta en Supabase.

La migración `20261220020000_campaign_operator_only.sql` restringe la creación de campañas al operador de Clientuyo. Debe aplicarse una sola vez después de las migraciones anteriores.

La migración `20261220030000_manage_loyalty_rewards.sql` limita la configuración del premio por visitas al operador de Clientuyo, crea el valor predeterminado para negocios nuevos y permite que administradores de negocio editen sus recompensas por puntos. Debe aplicarse una sola vez después de las migraciones anteriores.

La migración `20261220040000_point_reward_redemptions.sql` añade el historial de canjes por puntos, los RPC protegidos para gastar puntos y las consultas de saldo e historial de la tarjeta. Debe aplicarse una sola vez después de las migraciones anteriores; crearla localmente no la ejecuta en Supabase.

La migración `20261220050000_customer_accounts.sql` añade perfiles reutilizables, acceso a tarjetas por correo verificado, registro por negocio y prevención de nuevos duplicados. Debe aplicarse una sola vez después de todas las migraciones anteriores. No modifica ni elimina duplicados existentes. Antes de usar el acceso nuevo, verifica el estado remoto y aplica la migración pendiente; el código local no modifica Supabase automáticamente.

La migración `20261221000000_business_images.sql` crea el bucket público `business-images`, limita los archivos a PNG, JPG o WebP de hasta 2 MB y aplica RLS para que solamente el operador global o los administradores de cada negocio puedan cargar, reemplazar o eliminar sus imágenes. Las tarjetas públicas reciben las rutas de esas imágenes.

La migración `20261221000100_business_card_colors.sql` añade el color compartido configurable de los círculos y de la barra de progreso. Los incluye en las respuestas de tarjeta para clientes autenticados y mediante enlaces.

La migración `20261221000200_customer_profile_images.sql` añade la foto de perfil del cliente, el bucket público protegido por usuario y las funciones necesarias para leer y guardar su ruta. Los avatares aparecen en la esquina superior derecha del espacio de cliente.

La migración `20261222000000_fixed_business_campaigns.sql` crea la configuración inicial de campañas por negocio.

La migración `20261222100000_campaign_rewards_and_redemption.sql` deja solo inactividad y cumpleaños, agrega premio y vigencia editables y crea cupones de un solo uso. El personal puede consultar los cupones del cliente al escanearlo y registrar el canje atómicamente con una visita. Debe aplicarse una sola vez después de las migraciones anteriores.

La migración `20261222110000_customer_campaign_coupons.sql` permite que cada cliente autenticado consulte sus propios cupones vigentes en **Mis tarjetas → Mis cupones**. Debe aplicarse después de las migraciones anteriores; no programa ni envía correos.

La migración `20261222120000_campaign_email_delivery.sql` añade la cola de envíos y la baja de comunicaciones. La campaña de cumpleaños usa la fecha guardada en el registro del cliente de cada negocio y no modifica fechas existentes. Aplícala una sola vez después de `20261222110000`; tampoco despliega funciones ni activa el programador.

Cuando una cuenta pertenece a un negocio y también tiene tarjetas de cliente, el selector **Cambiar perfil** permite alternar entre plataforma, negocios y tarjetas desde el selector inicial y desde los espacios internos.

Los enlaces de tarjeta antiguos continúan funcionando sin cuenta hasta que un administrador los revoque. **Quien tenga un enlace vigente puede ver la tarjeta y copiar el QR.** La revocación del enlace no desactiva el acceso mediante la cuenta autenticada ni borra datos. El QR es estático y puede copiarse. El fragmento del enlace no se envía al servidor web, pero permanece en el historial del navegador y se envía a Supabase al consultar la tarjeta. Aunque la aplicación se ejecute en localhost, la API de Supabase es accesible por internet; un enlace con `localhost` solo abre en ese ordenador. Antes de usar datos reales o desplegar hay que completar privacidad, gestión de datos y protección del QR.

**Aún no están implementados:** edición y eliminación de clientes por el negocio, solicitudes de eliminación y varios indicadores del dashboard.

Para el acceso por código hay que habilitar registros por email en Supabase Auth y configurar **ambas** plantillas, **Magic link or OTP** y **Confirm sign up**, con `{{ .Token }}`: los usuarios nuevos reciben la segunda. Sin esta configuración un cliente nuevo puede recibir un enlace en vez del código solicitado por la aplicación. Configura SMTP propio, límites de envío y protección contra abuso antes de permitir registros públicos. Si el cliente olvida su contraseña, puede iniciar sesión mediante código y establecer otra desde **Mis tarjetas**.

Ejecuta `npm run test:db` para probar políticas, aislamiento, canjes atómicos, saldos insuficientes, reintentos idempotentes y datos de tarjeta en PostgreSQL local con PGlite. Estas pruebas no sustituyen la comprobación de extremo a extremo con Auth y RLS en Supabase. Antes de producción faltan pruebas con usuarios reales, auditoría completa, privacidad y eliminación de datos, copias de seguridad y monitorización. No usar todavía con datos personales de clientes reales.

Google Wallet sigue pendiente.

## Activar correos de campañas

El código incluye envío mediante Resend y una función programable, pero **aplicar las migraciones o activar una campaña no configura ni despliega el envío**. Prueba primero en un proyecto de staging con destinatarios propios y consentidos. Antes de usar datos reales siguen pendientes los controles de privacidad y operación indicados arriba.

1. Aplica en orden las migraciones pendientes hasta `20261222120000_campaign_email_delivery.sql`, sin repetir las ya aplicadas. Despliega también la web actualizada: el botón del correo abre `https://clientuyo.com/mis-tarjetas#cupones`, con inicio de sesión cuando sea necesario.
2. Verifica `clientuyo.com` en Resend y que la clave tenga permiso de envío desde `premios@clientuyo.com`. En los secretos de Edge Functions de Supabase configura `RESEND_API_KEY` y un `CAMPAIGN_CRON_SECRET` aleatorio, exclusivo y de al menos 32 caracteres aptos para una cabecera HTTP. No pongas secretos en `VITE_*`, el repositorio ni el chat. Supabase proporciona `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` a las funciones desplegadas.
3. Desde el repositorio, inicia sesión en la CLI de Supabase y despliega las funciones sustituyendo `<project-ref>` por la referencia del proyecto:

   ```sh
   npx supabase login
   npx supabase functions deploy send-campaigns --remote=<project-ref> --no-verify-jwt --use-api --yes
   npx supabase functions deploy campaign-unsubscribe --remote=<project-ref> --no-verify-jwt --use-api --yes
   ```

   La verificación JWT del gateway se desactiva porque `send-campaigns` verifica su propio secreto y la baja utiliza un token individual. No despliegues el programador sin configurar antes el secreto. La baja de un negocio no afecta el consentimiento de otros.
4. Habilita `pg_cron` y `pg_net` en Database → Extensions. En Vault, crea desde su interfaz los secretos `campaign_project_url` con la URL del proyecto Supabase y `campaign_cron_secret` con **el mismo valor** de `CAMPAIGN_CRON_SECRET`. Cualquier rol con acceso a los secretos o a la cola de solicitudes de `pg_net` puede leer el secreto; restringe ese acceso. Comprueba que no existe otro trabajo con este nombre y registra una sola vez:

   ```sql
   select jobid, jobname, schedule from cron.job where jobname = 'clientuyo-campaigns';

   select cron.schedule(
     'clientuyo-campaigns', '0 15 * * *',
     $job$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_project_url') || '/functions/v1/send-campaigns',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_cron_secret')
       ),
       body := '{}'::jsonb,
       timeout_milliseconds := 140000
     );
     $job$
   );
   ```

   Se ejecuta diariamente a las 15:00 UTC: 10:00 en Bogotá y 16:00 o 17:00 en Berlín según la hora de verano. Inactividad se repite cada 15 días locales tras la aceptación del mensaje por Resend hasta que haya una nueva visita; un premio vencido se renueva. Cumpleaños se emite una vez por cumpleaños y puede canjearse desde el envío. Solo se encola a clientes con consentimiento; los correos duplicados dentro de un negocio se excluyen y requieren revisión. El personal aplica el premio en caja.
5. Activa solo campañas de prueba y revisa el correo, el botón, la baja y el canje. Revisa los logs de Edge Functions y el resultado de `net._http_response`: una respuesta 2xx de Resend significa **aceptación**, no entrega. Resend mantiene su propia lista de supresión por rebotes permanentes y quejas; monitorízala.

Para evitar duplicados, los envíos con resultado incierto o error quedan en `attention` y necesitan revisión; **no se reintentan automáticamente**. Consulta `select id, status, created_at, error_message from clientuyo_private.campaign_email_deliveries where status = 'attention';` y contrasta con Resend antes de actuar. Una ejecución tiene un límite de tiempo: si devuelve 503, quedan mensajes pendientes que necesitan otra ejecución autenticada. Las claves de idempotencia de Resend duran 24 horas, así que nunca reenvíes ciegamente una solicitud de resultado desconocido. Las respuestas de `pg_net` se conservan solo por tiempo limitado; configura monitorización externa antes de producción.

Pruebas locales de plantillas y funciones en Windows: `node --experimental-strip-types --test supabase\tests\campaign-email.test.mjs supabase\tests\campaign-functions.test.mjs`. Estas pruebas simulan Resend y no sustituyen un envío real en staging.

El cambio de contraseña desde **Mi perfil** requiere reautenticación mediante un código enviado al correo y confirmación de la nueva contraseña. En Supabase Auth debe estar configurada la plantilla OTP con `{{ .Token }}` y habilitada la opción **Secure password change** en la configuración del proveedor de correo.

El panel presenta dos campañas fijas por negocio: inactividad (30 días sin visita por defecto) y cumpleaños (el mismo día por defecto). El administrador puede activarlas, editar el plazo, el premio, su vigencia, el texto del correo y el botón; el diseño usa las imágenes de identidad del negocio. Al emitir un cupón se exige consentimiento comercial y se guarda una copia del premio y su vencimiento; el canje requiere una visita registrada por el personal y no puede repetirse. La fecha de cumpleaños se calcula en la zona horaria del negocio (Bogotá para español y Berlín para alemán); el 29 de febrero se considera el 28 en años no bisiestos. El envío automático todavía no está implementado.
