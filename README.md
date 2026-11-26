# Filial Racing Club Trelew «Chanchi Estévez»

La portada reúne noticias oficiales, posiciones del primer equipo, el portal del socio y convenios por provincia. El acceso instalado en el celular abre la misma aplicación desde la raíz del dominio.

## Operación de la filial

- **Comisión.** Entrar por Administración. En la ficha se aprueba o rechaza la solicitud, se registra el estado de la cuota y se obtiene el código privado que se entrega al titular. El padrón y el CSV incluyen los lotes sucesivos de la consulta.
- **Socio.** Entrar con DNI y código privado. La credencial tiene frente y dorso. Con aprobación y cuota al día se puede imprimir en A4 o guardar como PDF desde el navegador. La comisión puede usar el mismo diseño al emitirla.
- **Comercio.** Escanear el QR del carnet o escribir sus 16 caracteres en `/validar`. Tocar **Consultar vigencia ahora** y comparar el titular y la terminación del DNI. La consulta vuelve a Supabase y requiere conexión. El código para comercios es distinto del código privado para acceder al portal.
- **Convenios.** Abrir **Administrar comercios y promociones** en el panel. Indicar comercio, provincia, localidad, dirección y condiciones. Los convenios publicados aparecen en `/beneficios`. Se pueden editar, pausar y reactivar.
- **Cuotas.** La comisión mantiene el estado en la ficha. El sistema usa ese estado al verificar el carnet. La cobranza automática y los vencimientos por calendario requieren una definición contable de la filial.

## Auditoría del proyecto recibido

| Hallazgo | Cambio |
| --- | --- |
| El portal leía datos personales directamente de la tabla por DNI. La disponibilidad dependía de las políticas remotas. | Consulta limitada con DNI y un código privado aleatorio por socio. |
| El panel comprobaba si había sesión. La ficha individual consultaba sin una comprobación previa de rol. | Ambos accesos comprueban el permiso de comisión. La migración limita operaciones sobre el padrón incluso si existen políticas permisivas anteriores. |
| Una impresión o captura conservaba la apariencia del carnet después de cambiar la cuota. | El QR consulta el estado registrado al momento de atender. El comercio recibe nombre abreviado, terminación de DNI y habilitación. |
| Noticias y fixture eran tarjetas fijas. El enlace a RacingPass usaba otro subdominio. | La portada consulta las publicaciones y tablas oficiales cada minuto. En fases sin tabla o si falla la fuente, ofrece el fixture y las noticias del club. RacingPass apunta a pass.racingclub.com.ar. |
| El manifiesto declaraba dos tamaños para la misma imagen y la página limitaba el zoom. | Íconos separados de 192, 512 y 180 píxeles, zoom habilitado y tabla desplazable en celular. |
| La compilación dependía de descargar fuentes de Google. | Inter y Oswald se sirven desde la app. |

La frecuencia de las estadísticas depende de cuándo Racing actualiza su web. Una fase eliminatoria puede tener partidos sin tabla. El código usa la fuente pública oficial y reconoce su estructura HTML. Si Racing la modifica, se deben revisar los extractores en `src/app/api/racing/route.ts`.

## Activación en Supabase y Vercel

El remoto Git identifica el repositorio. El enlace a la web de la filial es el que ya figuraba en la portada. Para actualizar una app instalada hay que identificar en Vercel el proyecto y el dominio que abre ese acceso.

1. Preparar una copia de prueba con la estructura actual de `public.socios` y el bucket público existente `fotos-socios`. Revisar las políticas actuales del bucket, las columnas y las funciones existentes. Las fotos históricas conservan sus direcciones públicas. Comparar los dominios de las fotos con el proyecto seleccionado.
2. Identificar en **Authentication → Users** las cuentas de la comisión. Asignarles el booleano `filial_admin` en **app_metadata** por administración de Supabase. Si se usa el SQL Editor, completar el UUID de la cuenta verificada en esta sentencia. Conserva los demás atributos.

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"filial_admin":true}'::jsonb
   where id = 'UUID-DE-LA-CUENTA-VERIFICADA'::uuid
   returning id;
   ```

3. Aplicar `supabase/migrations/202611250001_filial.sql` en esa copia. La transacción asigna códigos a socios existentes y nuevos. Los registros mantienen sus estados y cuotas actuales. La versión anterior del portal, que usaba solo DNI, deja de funcionar con las nuevas políticas. Coordinar migración y publicación en la misma ventana.
4. Configurar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en el entorno de vista previa de Vercel. La app usa la clave pública. Para desarrollo local usar esas mismas variables en `.env.local`, ejecutar `npm ci` y `npm run dev`.
5. En la vista previa, volver a iniciar sesión como comisión. Registrar una solicitud con foto, aprobarla y entregarle al socio de prueba su código privado. Publicar un convenio en Chubut y otro en una segunda provincia. Abrir el carnet, escanear el QR desde otro teléfono y cambiar la cuota a pendiente. Volver a consultar el mismo QR. Debe pasar a **Sin beneficios**. También verificar el rechazo, la reactivación, la pausa del convenio y el acceso denegado a una cuenta sin rol.
6. Comprobar el mismo circuito en Safari de iPhone y en Android desde la pantalla de inicio, incluida la impresión del QR, y confirmar los titulares y el nombre del torneo frente al sitio oficial. Luego coordinar la activación en el dominio habitual y la entrega privada de códigos a los socios actuales.

La auditoría local no determina las políticas que ya están desplegadas en Supabase ni la asignación real de usuarios a la comisión.

## Comprobaciones de esta revisión

La compilación de producción y TypeScript pasaron. ESLint terminó sin errores. Con datos de prueba se verificaron dos competiciones, la lectura de estadísticas, los titulares sin duplicar y el fallo independiente de una fuente. El QR generado se decodificó y devolvió la dirección esperada con el código del carnet.

En Edge se cargó la portada compilada con respuestas simuladas a 360, 390 y 1366 píxeles. Se mostraron la fila de Racing, los titulares y el convenio sin desborde horizontal de página. A 390 píxeles se probaron las respuestas habilitada y suspendida del verificador. La prueba usó archivos locales debido al bloqueo de conexiones de red del entorno. Quedan por verificar el sitio desplegado con fuentes reales, las políticas y operaciones en la base de prueba, la cámara y la impresión en un teléfono físico y el acceso instalado en iOS y Android.

## Cuenta personal, caja y avisos mensuales

El portal en `viaje-filial-chanchi-estevez.vercel.app` enlaza con la web institucional en `racing-filial-trelew-chanchi.vercel.app`. El proyecto local usa la referencia Supabase `dwjrwnwuktkvdggjnjrh`. Para el enlace de vuelta, el destino recomendado del botón **Portal de socios** del sitio institucional es `https://viaje-filial-chanchi-estevez.vercel.app/mi-cuenta`.

En una base de prueba con el esquema de socios original, aplicar en orden las migraciones 001, 002, 003 y 004. En Authentication comprobar la URL de retorno del correo de confirmación para el dominio correspondiente. La persona responsable debe tener una cuenta real verificada con el rol de comisión descrito arriba.

- **Primera inscripción.** En Mi cuenta, crear el usuario con correo y contraseña, confirmar el correo si Supabase lo solicita, ingresar y completar la ficha. La comisión verifica el titular y aprueba la solicitud en el padrón. El socio ingresa con sus credenciales para ver la cuota local, el carnet y los convenios. Una baja restringe las consultas posteriores y la verificación del QR.
- **Socio ya inscripto.** Desde Mi cuenta puede vincular su ficha existente con DNI y el código privado entregado por la comisión. La operación admite un titular por ficha.
- **Presidencia.** En Administración → Caja y avisos de presidencia se elige el mes. Cada movimiento registra fecha, operador, concepto, tipo e importe en pesos. El saldo mostrado corresponde al movimiento neto de ese mes. Los totales comprenden todos los asientos del período y el panel muestra los últimos 50. Para corregir un asiento se ingresa un contramovimiento con la referencia en el concepto. El estado de cuota de cada socio se gestiona en su ficha.
- **Comunicación.** El aviso guardado para cada mes aparece en Mi cuenta para socios aprobados desde el inicio del mes. WhatsApp permite envío individual desde el panel. Para la difusión por correo, configurar RESEND_API_KEY y FILIAL_EMAIL_FROM con un remitente verificado. El presidente guarda el aviso, selecciona Enviar aviso guardado por correo y confirma. Mantener la pantalla abierta durante el envío. El sistema reserva lotes de hasta 50 destinatarios aprobados con correo confirmado, impide repetir destinatarios para el mismo mes e informa cuántos socios carecen de correo. Cada destinatario recibe un mensaje individual. Revisar los lotes de resultado incierto o rechazados en envios_filial y en el proveedor antes de cualquier reenvío. El contacto público del presidente es +54 9 280 458-8309.
- **Fixture.** Para activar el calendario de todos los equipos, configurar en el servidor de Vercel `FOOTBALL_API_KEY` (API-Football), `RACING_FOOTBALL_TEAM_ID` (identificador de Racing Club de Avellaneda verificado en la cuenta del proveedor) y, si corresponde, `RACING_FOOTBALL_SEASON` (año de inicio de temporada). Sin temporada explícita usa el año actual. El servidor descubre torneos desde los partidos del club y consulta fixture y tabla por liga. Revisar cobertura, costo y cuota de peticiones antes de activarlo. La pantalla consulta cada minuto mientras está visible. Cuando el proveedor no está disponible se ofrece la fuente oficial.
- **Soporte.** La consulta contable de Avellaneda se deriva a RacingPass. El área de viajes enlaza a buscadores de vuelos y colectivos para consultar disponibilidad en origen.

### Verificación local de esta ampliación

Se ejecutaron en Edge los componentes de socio y administración con respuestas de prueba. Se comprobaron los estados pendiente, aprobado y baja, la visualización del aviso, el alta de un movimiento y la publicación mensual. Las pruebas del servidor simularon dos torneos, un resultado con cero goles y la caída del proveedor. Para la difusión por correo se comprobaron la sesión, el rol, el remitente sin configurar, el período inválido, la aceptación simulada, el lote vacío y una respuesta incierta.

La salida a producción todavía requiere comprobar correo de confirmación, alta con foto, aprobación, baja, políticas de acceso y caja contra una base de prueba con las cuatro migraciones. También quedan la entrega real al buzón de prueba, el fixture con una cuenta de datos deportivos y la navegación desde la web institucional. Conservar el WhatsApp del presidente durante la activación.
