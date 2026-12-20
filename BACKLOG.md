# Clientuyo — Backlog

Backlog de trabajo para llevar Clientuyo desde el MVP actual hasta una plataforma de fidelización lista para producción. Prioridades:

- **P0 — Bloqueante:** necesario antes de operar con clientes reales.
- **P1 — Producto principal:** necesario para completar la experiencia CRM y retención acordada.
- **P2 — Después del MVP:** ampliaciones y mejoras.

## Ya implementado

- Autenticación de operador y personal con Supabase Auth.
- Aislamiento de negocios mediante RLS; plataforma para negocios, sucursales y membresías.
- Alta de clientes por personal, con email, teléfono, cumpleaños y consentimiento comercial.
- Registro de visitas escaneando QR: una visita por cliente y día; el servidor calcula puntos.
- Un único premio por visitas, con canje auditado, acumulación de premios y protección contra reintentos duplicados.
- Premio predeterminado para negocios nuevos: **Café gratis cada 10 visitas**; el operador puede cambiar nombre y objetivo desde la plataforma.
- Recompensas por puntos: administradores del negocio pueden crearlas y editarlas; el personal autenticado puede canjearlas con saldo suficiente.
- Saldo neto, progreso e historial de canjes por puntos en la tarjeta, el perfil del cliente y el dashboard.
- Canjes por puntos atómicos e idempotentes, con registro de empleado y sucursal; visitas y puntos ganados no se modifican.
- Tarjeta web del cliente con progreso, puntos y QR; el enlace puede revocarse.
- Historial de canjes por visitas y por puntos, interfaz en español/alemán, PWA instalable y dashboard inicial.
- Estados de carga con indicador verde claro y negocio seleccionado destacado en la plataforma.
- Acceso por código o contraseña, QR de registro por negocio, perfil reutilizable y tarjetas vinculadas por correo verificado; requiere aplicar y probar la migración correspondiente en Supabase.
- Las campañas no se envían; la creación/configuración corresponde al operador de Clientuyo, no al negocio.

## P0 — Bloqueante para producción

### P0.1 — Sincronizar y verificar el esquema remoto

- [ ] Comparar las migraciones locales con el estado real de Supabase antes de ejecutar SQL.
- [ ] Aplicar **solo si aún no existen** las migraciones pendientes, en orden y una sola vez. Confirmar especialmente `20261220030000_manage_loyalty_rewards.sql` y `20261220040000_point_reward_redemptions.sql`.
- [ ] Verificar en Supabase que un operador puede configurar el premio y que un administrador/empleado del negocio no puede cambiarlo.
- [ ] Probar la creación de un negocio nuevo y confirmar el valor predeterminado de 10 visitas.
- [ ] Definir un proceso versionado de migraciones para que el estado remoto y el repositorio no vuelvan a divergir.

**Aceptación:** migraciones reconciliadas; pruebas remotas de permisos y flujos pasan sin volver a ejecutar SQL ya aplicado.

### P0.2 — Preparar entornos y despliegue

- [ ] Separar proyectos/credenciales de desarrollo, staging y producción.
- [ ] Desplegar la aplicación en Vercel con HTTPS, dominio y variables públicas de Supabase configuradas por entorno.
- [ ] Mantener secretos de servidor fuera de `VITE_*`, del navegador y del repositorio.
- [ ] Añadir CI para compilación, pruebas y revisión de migraciones en cada cambio.
- [ ] Documentar despliegue, rollback y recuperación ante una migración fallida.

**Aceptación:** una versión de staging desplegada desde el repositorio, reproducible y separada de datos de producción.

### P0.3 — Seguridad, privacidad y operación

- [ ] Revisar RLS y autorización para cada tabla y función RPC con pruebas de negocio cruzado, roles y usuarios anónimos.
- [ ] Sustituir/fortalecer los enlaces portadores de tarjeta y el QR estático antes de exponerlos a producción; definir autenticación/verificación de identidad del cliente.
- [ ] Implementar edición y eliminación de clientes, solicitudes de acceso/eliminación y política de retención de datos.
- [ ] Guardar evidencia y fecha del consentimiento; impedir campañas a quien no haya consentido y respetar bajas posteriores.
- [ ] Definir política de privacidad, términos, tratamiento de datos y proceso para incidentes.
- [ ] Configurar copias de seguridad y probar una restauración.
- [ ] Añadir monitorización de errores, alertas, registros operativos y auditoría de cambios importantes.
- [ ] Completar pruebas de extremo a extremo con usuarios reales en staging.

**Aceptación:** pruebas de autorización y privacidad documentadas; restauración y alertas verificadas; no se usan datos reales antes de cerrar los riesgos de acceso y consentimiento.

## P1 — Producto principal

### P1.1 — Registro y cuenta del cliente

- [x] Permitir que el cliente se registre mediante formulario web o QR del negocio, sin depender de que el empleado cree primero el perfil.
- [x] Verificar el email y asociar la cuenta autenticada con sus tarjetas; dejar los duplicados existentes para revisión.
- [x] Conectar el acceso por código y contraseña con la tarjeta y los datos del cliente.
- [ ] Aplicar la migración de cuentas y comprobar el flujo completo con Auth, RLS y ambas plantillas de correo en un entorno de pruebas.
- [ ] Configurar límites y protección contra abuso del registro público y el envío de códigos.
- [ ] Permitir consultar/editar perfil y gestionar consentimiento, dispositivos push y solicitudes de eliminación.
- [ ] Añadir edición de clientes para personal autorizado y controles contra duplicados por email dentro del negocio.

**Aceptación:** el cliente puede registrarse, acceder a su tarjeta y controlar sus datos; un empleado solo administra clientes de su negocio.

### P1.2 — Alta y permisos de empleados

- [ ] Permitir al administrador del negocio invitar empleados por correo y asignarles acceso al negocio, sin pedirles que copien un User UID.
- [ ] Implementar la invitación/creación desde backend confiable; nunca exponer la clave `service_role` al navegador.
- [ ] Permitir al administrador ver y retirar accesos de su propio negocio; solo el operador de Clientuyo administra negocios y roles globales.
- [ ] Definir recuperación de acceso, invitaciones vencidas y empleados que pertenecen a varias sucursales/negocios.

**Aceptación:** un administrador invita y revoca empleados de su negocio; empleados no pueden administrar miembros ni consultar otros negocios.

### P1.3 — Canje de recompensas por puntos

- [x] Diseñar el saldo y el historial de puntos para permitir gasto sin alterar los puntos ganados por visitas.
- [x] Crear un flujo de canje atómico y autorizado por personal, con registro de empleado, sucursal y momento.
- [x] Evitar saldos negativos, doble canje y reintentos duplicados.
- [x] Mostrar saldo, progreso y movimientos en tarjeta, perfil y dashboard.

**Aceptación:** el saldo se calcula como puntos ganados menos canjes; el servidor bloquea el perfil del cliente durante cada canje y rechaza el saldo insuficiente; el historial conserva la recompensa, el costo, el empleado y la sucursal. Verificado en las pruebas locales PGlite; la migración remota todavía debe aplicarse y probarse.

### P1.4 — CRM y métricas

- [ ] Completar indicadores: clientes nuevos/activos/inactivos, frecuencia y tasa de retorno, última visita y premios próximos.
- [ ] Definir claramente fórmulas y ventanas de tiempo en la zona horaria del negocio.
- [ ] Agregar historial de actividad por cliente y filtros/búsqueda en clientes.
- [ ] Implementar segmentos operativos como clientes inactivos, frecuentes y próximos a premio.
- [ ] Reemplazar los indicadores que hoy aparecen como pendientes y validar los totales con datos de Supabase.

**Aceptación:** cada KPI coincide con consultas de referencia y el negocio puede localizar clientes para una acción de retención.

### P1.5 — Panel de campañas del operador

- [ ] Añadir a `/plataforma` una sección para crear y mantener plantillas comunes en español y alemán.
- [ ] Permitir activar/desactivar cada campaña por negocio; el negocio no crea ni edita campañas.
- [ ] Configurar por negocio el plazo de inactividad (30 días por defecto) y la hora local de envío (10:00 por defecto).
- [ ] Mostrar segmento, estado, próxima ejecución y último envío; ofrecer una prueba/control antes de activar.
- [ ] Mantener cambios de campañas y su autor en un historial administrativo.

**Aceptación:** solo el operador administra plantillas y activación; cada negocio tiene parámetros propios y visibles.

### P1.6 — Automatización de cumpleaños e inactividad

- [ ] Ejecutar los trabajos en backend con programación confiable; nunca desde el navegador del empleado o del cliente.
- [ ] Enviar cumpleaños una vez por año, en la fecha local, y no enviar si faltan datos o consentimiento.
- [ ] Detectar clientes que alcanzan el plazo de inactividad y repetir el aviso cada semana hasta que registren una visita o se desactive la campaña.
- [ ] Al activar una campaña, incluir en el próximo horario a quienes ya superaron el plazo.
- [ ] Revalidar visita, consentimiento, negocio activo y bajas justo antes del envío.
- [ ] Hacer cada ejecución idempotente para impedir duplicados por reintentos, concurrencia o cambios de horario.
- [ ] Usar la zona horaria actual acordada: Bogotá para negocios en español y Berlín para alemán; probar cambios de horario estacional.

**Aceptación:** pruebas de cumpleaños, límites de día/mes, horario de verano, reintentos, visitas recientes y clientes sin consentimiento pasan en staging.

### P1.7 — Correo con Resend

- [ ] Verificar un dominio propio de envío en Resend; el dominio gratuito de Vercel no sirve como dominio propio de remitente.
- [ ] Guardar `RESEND_API_KEY` como secreto del backend/Edge Function, nunca en el frontend ni en `VITE_*`.
- [ ] Crear plantillas transaccionales/marketing bilingües con variables seguras, remitente y enlaces de baja.
- [ ] Implementar envío desde backend, idempotencia, límites y reintentos controlados.
- [ ] Registrar ID/estado del proveedor y procesar rebotes, quejas y bajas mediante webhooks.
- [ ] Probar primero en staging con destinatarios de prueba y después con un grupo interno consentido.

**Bloqueo conocido:** Resend rechazó el dominio gratuito compartido; se requiere un dominio propio verificado para enviar a otros destinatarios.

**Aceptación:** correos de prueba y de producción salen desde el dominio verificado; rebotes y bajas detienen envíos posteriores.

### P1.8 — Notificaciones push

- [ ] Solicitar permiso solo tras una acción explicada del cliente y ofrecer una opción para desactivarlo.
- [ ] Crear y almacenar la suscripción Push API en backend, asociada al cliente autenticado y al negocio.
- [ ] Implementar `push` y `notificationclick` en el service worker; manejar permisos revocados y suscripciones caducadas.
- [ ] Enviar notificaciones desde backend y aplicar consentimiento, segmentación, deduplicación y registro de entrega.
- [ ] Probar navegador cerrado, app en segundo plano, instalación PWA, Android y Safari/iOS (que requiere instalación en pantalla de inicio).

**Aceptación:** el cliente puede activar/desactivar push, recibe una notificación con app cerrada en plataformas compatibles y no se notifica a suscripciones revocadas.

### P1.9 — Historial de comunicaciones

- [ ] Registrar campaña, cliente, canal, plantilla/versión, fecha, estado del proveedor y motivo de omisión.
- [ ] Mostrar historial por cliente y estado agregado por campaña al operador.
- [ ] Evitar almacenar contenido o datos personales innecesarios en logs.

**Aceptación:** se puede explicar qué se envió, a quién, cuándo y si fue entregado/falló, con acceso limitado.

## P2 — Después del MVP

### P2.1 — Google Wallet

- [ ] Preparar Issuer de Google Wallet y credenciales de servidor.
- [ ] Crear clase por negocio y objeto por cliente con QR y progreso.
- [ ] Actualizar la tarjeta tras visitas/canjes y soportar restaurar una tarjeta eliminada.
- [ ] Proteger credenciales, probar ciclo de vida y documentar requisitos de publicación.

### P2.2 — Pulido visual y accesibilidad

- [ ] Extender el sistema visual actual a todos los paneles, estados vacíos, errores, formularios y confirmaciones.
- [ ] Revisar responsive en móvil/tablet, navegación por teclado, contraste, foco visible y lectores de pantalla.
- [ ] Completar traducciones ES/DE y revisar formatos de fecha, moneda y mensajes de error.
- [ ] Validar visualmente con datos reales anonimizados en staging.

### P2.3 — Limpieza y escalabilidad

- [ ] Revisar y retirar componentes de demostración/legado que ya no se usan, después de confirmar que no son rutas activas.
- [ ] Revisar paginación, índices, consultas y tiempos de respuesta con volúmenes crecientes.
- [ ] Añadir herramientas administrativas para soporte sin exponer datos de negocio fuera de permisos auditados.

## Orden sugerido

1. **P0.1:** verificar/aplicar migraciones y confirmar el acceso de operador.
2. **P0.2–P0.3:** staging, seguridad, privacidad, copias y monitorización.
3. **P1.1–P1.2:** registro de clientes y empleados; habilita identidad fiable para tarjeta y push.
4. **P1.3–P1.4:** puntos y CRM.
5. **P1.5–P1.9:** configuración, automatización, proveedores y trazabilidad de campañas.
6. **P2:** Wallet, refinamiento visual y escalabilidad avanzada.
