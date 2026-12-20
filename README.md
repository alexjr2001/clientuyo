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
- Plataforma global para crear negocios con una primera sucursal, modificar su nombre, idioma y color de tarjeta, agregar sucursales y asignar o retirar usuarios de Supabase Auth existentes.
- Panel de negocio con resumen visual e identidad real. En **Configuración** se gestionan los datos y sucursales: el administrador del negocio puede editar su nombre y color de tarjeta y añadir sucursales; el personal tiene acceso de lectura. Solo el operador global puede cambiar el idioma y administrar membresías.
- Permisos RLS para aislar los datos de cada negocio. Los datos locales de la demo anterior no se migran ni se muestran automáticamente.
- El personal autenticado puede crear clientes y registrar visitas escaneando el QR de la vista interna de su tarjeta. El backend calcula `ceil(importe / 2)` puntos y permite una visita por cliente y día para todo el negocio, independientemente de la sucursal. La fecha se calcula en `America/Bogota` para negocios en español y `Europe/Berlin` para los de alemán. Cambiar el idioma cambia también la zona horaria usada para futuras visitas.
- El resumen, clientes y visitas leen los datos del negocio en Supabase. Los administradores pueden crear y editar recompensas por puntos. El personal puede seleccionar una recompensa al escanear al cliente; el servidor descuenta los puntos de forma atómica, registra quién y en qué sucursal realizó el canje, y rechaza saldos insuficientes y reintentos duplicados. El historial conserva una copia del nombre y costo de la recompensa. Los saldos de clientes, dashboard y tarjetas muestran puntos ganados menos puntos canjeados. Las campañas solo son visibles para administradores y solo el operador de Clientuyo puede crearlas; la configuración desde la plataforma y el envío todavía no están disponibles.
- Cada negocio tiene un único premio por visitas, administrado por el operador de Clientuyo desde la plataforma. Los negocios nuevos empiezan con “Café gratis” cada 10 visitas; Clientuyo puede cambiar el nombre y el objetivo por negocio. Se incluyen visitas ya registradas: cada vez que se alcanza el objetivo se acumula un premio, aunque no se canjee de inmediato. Al escanear el QR personal, el empleado puede registrar un consumo o elegir **Reclamar premio**. El servidor comprueba la disponibilidad, guarda quién realizó el canje y evita utilizar dos veces el mismo premio. No se descuentan puntos ni se eliminan visitas.
- Un administrador puede obtener, abrir y revocar un enlace de tarjeta desde **Clientes → Ver tarjeta**. La tarjeta muestra visitas, saldo neto, progreso hacia recompensas por puntos e historial de canjes; el botón del premio por visitas enseña el QR para que el empleado realice el canje desde **Fidelización**. La tarjeta se actualiza al volver a ella, al pulsar **Actualizar** y periódicamente mientras está visible.
- En **Clientes**, el negocio puede mostrar su QR de registro. El cliente inicia sesión, revisa su perfil y confirma la inscripción; puede reutilizar esos datos para otros negocios y decide el consentimiento comercial por separado para cada negocio. Al iniciar sesión, **Mis tarjetas** muestra las tarjetas cuyo correo coincide con el correo verificado de la cuenta. Los registros duplicados dentro de un negocio no se vinculan automáticamente y requieren revisión; no se permiten nuevos duplicados de correo dentro de un negocio. Si una persona tiene acceso como personal y también tarjetas, puede elegir su espacio al entrar.

La migración `20261219233000_business_activity.sql` copia los registros existentes de las tablas `test_*` a las tablas de actividad. No elimina las tablas anteriores. Si los ejemplos nunca se cargaron en Supabase, no se crean automáticamente. Las nuevas operaciones usan solamente las tablas de actividad; no se deben volver a cargar ejemplos en las tablas antiguas esperando que se sincronicen.

La migración `20261220010000_visit_rewards.sql` añade el premio por visitas, el historial y los enlaces de tarjeta. Hay que aplicarla una sola vez en el SQL Editor después de las migraciones anteriores; crearla localmente no la ejecuta en Supabase.

La migración `20261220020000_campaign_operator_only.sql` restringe la creación de campañas al operador de Clientuyo. Debe aplicarse una sola vez después de las migraciones anteriores.

La migración `20261220030000_manage_loyalty_rewards.sql` limita la configuración del premio por visitas al operador de Clientuyo, crea el valor predeterminado para negocios nuevos y permite que administradores de negocio editen sus recompensas por puntos. Debe aplicarse una sola vez después de las migraciones anteriores.

La migración `20261220040000_point_reward_redemptions.sql` añade el historial de canjes por puntos, los RPC protegidos para gastar puntos y las consultas de saldo e historial de la tarjeta. Debe aplicarse una sola vez después de las migraciones anteriores; crearla localmente no la ejecuta en Supabase.

La migración `20261220050000_customer_accounts.sql` añade perfiles reutilizables, acceso a tarjetas por correo verificado, registro por negocio y prevención de nuevos duplicados. Debe aplicarse una sola vez después de todas las migraciones anteriores. No modifica ni elimina duplicados existentes. Antes de usar el acceso nuevo, verifica el estado remoto y aplica la migración pendiente; el código local no modifica Supabase automáticamente.

Los enlaces de tarjeta antiguos continúan funcionando sin cuenta hasta que un administrador los revoque. **Quien tenga un enlace vigente puede ver la tarjeta y copiar el QR.** La revocación del enlace no desactiva el acceso mediante la cuenta autenticada ni borra datos. El QR es estático y puede copiarse. El fragmento del enlace no se envía al servidor web, pero permanece en el historial del navegador y se envía a Supabase al consultar la tarjeta. Aunque la aplicación se ejecute en localhost, la API de Supabase es accesible por internet; un enlace con `localhost` solo abre en ese ordenador. Antes de usar datos reales o desplegar hay que completar privacidad, gestión de datos y protección del QR.

**Aún no están implementados:** edición y eliminación de clientes por el negocio, solicitudes de eliminación, carga de imágenes, envío de campañas y varios indicadores del dashboard.

Para el acceso por código hay que habilitar registros por email en Supabase Auth y configurar **ambas** plantillas, **Magic link or OTP** y **Confirm sign up**, con `{{ .Token }}`: los usuarios nuevos reciben la segunda. Sin esta configuración un cliente nuevo puede recibir un enlace en vez del código solicitado por la aplicación. Configura SMTP propio, límites de envío y protección contra abuso antes de permitir registros públicos. Si el cliente olvida su contraseña, puede iniciar sesión mediante código y establecer otra desde **Mis tarjetas**.

Ejecuta `npm run test:db` para probar políticas, aislamiento, canjes atómicos, saldos insuficientes, reintentos idempotentes y datos de tarjeta en PostgreSQL local con PGlite. Estas pruebas no sustituyen la comprobación de extremo a extremo con Auth y RLS en Supabase. Antes de producción faltan pruebas con usuarios reales, auditoría completa, privacidad y eliminación de datos, copias de seguridad y monitorización. No usar todavía con datos personales de clientes reales.

Google Wallet y el envío de campañas siguen pendientes.

Las campañas previstas serán gestionadas y activadas por el operador por negocio, con plantillas comunes para cumpleaños e inactividad. El operador definirá el plazo de inactividad (30 días por defecto) y la hora de envío (10:00 por defecto); el aviso de inactividad se repetirá semanalmente hasta que el cliente regrese, incluso cuando el plazo ya se haya superado al activar la campaña. Se prevé correo mediante Resend y notificaciones push con permiso del cliente. Se utilizará la zona horaria actual del negocio: Bogotá para español y Berlín para alemán. Nada de esto envía mensajes todavía.
