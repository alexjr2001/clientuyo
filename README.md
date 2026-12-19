# Clientuyo

Clientuyo es una PWA para fidelización y retención de pequeños negocios. El idioma se configura por negocio en código.

## Ejecutar

Requiere Node.js 22 o superior.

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

## Alcance actual

- Inicio de sesión con correo y contraseña mediante Supabase Auth para el operador y el personal.
- Plataforma global para crear negocios con una primera sucursal, modificar su nombre, idioma y color de tarjeta, agregar sucursales y asignar o retirar usuarios de Supabase Auth existentes.
- Panel de negocio con resumen visual e identidad real. En **Configuración** se gestionan los datos y sucursales: el administrador del negocio puede editar su nombre y color de tarjeta y añadir sucursales; el personal tiene acceso de lectura. Solo el operador global puede cambiar el idioma y administrar membresías.
- Permisos RLS para aislar los datos de cada negocio. Los datos locales de la demo anterior no se migran ni se muestran automáticamente.
- El personal autenticado puede crear clientes y registrar visitas escaneando el QR de la vista interna de su tarjeta. El backend calcula `ceil(importe / 2)` puntos y permite una visita por cliente y día para todo el negocio, independientemente de la sucursal. La fecha se calcula en `America/Bogota` para negocios en español y `Europe/Berlin` para los de alemán. Cambiar el idioma cambia también la zona horaria usada para futuras visitas.
- El resumen, clientes y visitas leen los datos del negocio en Supabase. Los administradores pueden crear recompensas por puntos; el canje de puntos aún no está disponible. Las campañas solo son visibles para administradores y solo el operador de Clientuyo puede crearlas; la configuración desde la plataforma y el envío todavía no están disponibles.
- Cada negocio puede configurar un premio por visitas. Se incluyen visitas ya registradas: cada vez que se alcanza el objetivo se acumula un premio, aunque no se canjee de inmediato. Al escanear el QR personal, el empleado puede registrar un consumo o elegir **Reclamar premio**. El servidor comprueba la disponibilidad, guarda quién realizó el canje y evita utilizar dos veces el mismo premio. No se descuentan puntos ni se eliminan visitas. El nombre y el objetivo del premio aún no se pueden editar después de guardarlos.
- Un administrador puede obtener, abrir y revocar un enlace de tarjeta desde **Clientes → Ver tarjeta**. La tarjeta muestra visitas, puntos, premio y QR; el botón de recompensa enseña el QR para que el empleado realice el canje desde **Fidelización**. La tarjeta se actualiza al volver a ella, al pulsar **Actualizar** y periódicamente mientras está visible.

La migración `20261219233000_business_activity.sql` copia los registros existentes de las tablas `test_*` a las tablas de actividad. No elimina las tablas anteriores. Si los ejemplos nunca se cargaron en Supabase, no se crean automáticamente. Las nuevas operaciones usan solamente las tablas de actividad; no se deben volver a cargar ejemplos en las tablas antiguas esperando que se sincronicen.

La migración `20261220010000_visit_rewards.sql` añade el premio por visitas, el historial y los enlaces de tarjeta. Hay que aplicarla una sola vez en el SQL Editor después de las migraciones anteriores; crearla localmente no la ejecuta en Supabase.

La migración `20261220020000_campaign_operator_only.sql` restringe la creación de campañas al operador de Clientuyo. Debe aplicarse una sola vez después de las migraciones anteriores.

Las tarjetas no requieren una cuenta de cliente todavía. **Quien tenga su enlace puede ver el nombre, las visitas, los puntos, el premio y el QR, y puede copiarlo.** No se exponen correo, teléfono ni fecha de nacimiento. El enlace no caduca automáticamente; se puede revocar desde la ficha del cliente. El QR es estático y puede copiarse, por lo que este mecanismo no protege contra suplantación. El fragmento del enlace no se envía al servidor web, pero permanece en el historial del navegador y se envía a Supabase al consultar la tarjeta. Aunque la aplicación se ejecute en localhost, la API de Supabase es accesible por internet; un enlace con `localhost` solo abre en ese ordenador. Antes de usar datos reales o desplegar hay que implementar acceso seguro, políticas de privacidad y protección del QR.

**Aún no están implementados:** creación o recuperación de cuentas desde Clientuyo, acceso autenticado del cliente, carga de imágenes, edición y eliminación de clientes, canje de recompensas por puntos, envío de campañas y varios indicadores del dashboard.

El acceso por código en `/acceso-cliente` existe, pero todavía no enlaza las cuentas con tarjetas. Para probarlo por correo hay que configurar las plantillas **Magic link or OTP** y, antes de habilitar registros nuevos, **Confirm sign up** con `{{ .Token }}`. Los proyectos Free nuevos necesitan SMTP propio, un Send Email hook o un plan de pago para editar plantillas. El correo predeterminado solo envía a miembros autorizados del equipo y tiene límites muy bajos.

Ejecuta `npm run test:db` para probar políticas y creación atómica en PostgreSQL local con PGlite. Estas pruebas no sustituyen la comprobación de extremo a extremo con Auth y RLS en Supabase. Antes de producción faltan pruebas con usuarios reales, auditoría completa, privacidad y eliminación de datos, copias de seguridad y monitorización. No usar todavía con datos personales de clientes reales.

Google Wallet y el envío de campañas siguen pendientes.

Las campañas previstas serán gestionadas y activadas por el operador por negocio, con plantillas comunes para cumpleaños e inactividad. El operador definirá el plazo de inactividad (30 días por defecto) y la hora de envío (10:00 por defecto); el aviso de inactividad se repetirá semanalmente hasta que el cliente regrese, incluso cuando el plazo ya se haya superado al activar la campaña. Se prevé correo mediante Resend y notificaciones push con permiso del cliente. Se utilizará la zona horaria actual del negocio: Bogotá para español y Berlín para alemán. Nada de esto envía mensajes todavía.
