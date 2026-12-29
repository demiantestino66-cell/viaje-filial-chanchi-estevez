# Filial Racing Club Trelew «Chanchi Estévez»

La portada reúne noticias oficiales, el fixture y las posiciones 2027 del primer equipo, el portal del socio y convenios por provincia. El acceso instalado en el celular abre la misma aplicación desde la raíz del dominio.

## Operación de la filial

- **Comisión.** Entrar por Administración. En la ficha se aprueba o rechaza la solicitud, se registra el estado de la cuota y se obtiene el código privado que se entrega al titular. El padrón y el CSV incluyen los lotes sucesivos de la consulta.
- **Socio.** Entrar con DNI y código privado. La credencial tiene frente y dorso. Con aprobación y cuota al día se puede imprimir en A4 o guardar como PDF desde el navegador. La comisión puede usar el mismo diseño al emitirla.
- **Comercio.** Escanear el QR del carnet o escribir sus 16 caracteres en `/validar`. Tocar **Consultar vigencia ahora** y comparar el titular y la terminación del DNI. La consulta vuelve a Supabase y requiere conexión. El código para comercios es distinto del código privado para acceder al portal.
- **Comercios.** Abrir **Comercios** en Administración. Crear el beneficio, cargar el logo desde el equipo y revisar la tarjeta antes de publicarla. Los comercios activos y vigentes aparecen en **Beneficios**.
- **Cuotas.** La comisión mantiene el estado en la ficha. El sistema usa ese estado al verificar el carnet. La cobranza automática y los vencimientos por calendario requieren una definición contable de la filial.

## Auditoría del proyecto recibido

| Hallazgo | Cambio |
| --- | --- |
| El portal leía datos personales directamente de la tabla por DNI. La disponibilidad dependía de las políticas remotas. | Consulta limitada con DNI y un código privado aleatorio por socio. |
| El panel comprobaba si había sesión. La ficha individual consultaba sin una comprobación previa de rol. | Ambos accesos comprueban el permiso de comisión. La migración limita operaciones sobre el padrón incluso si existen políticas permisivas anteriores. |
| Una impresión o captura conservaba la apariencia del carnet después de cambiar la cuota. | El QR consulta el estado registrado al momento de atender. El comercio recibe nombre abreviado, terminación de DNI y habilitación. |
| Noticias y fixture eran tarjetas fijas. El enlace a RacingPass usaba otro subdominio. | La portada consulta las publicaciones oficiales y muestra el fixture y las posiciones 2027 desde Supabase. RacingPass apunta a pass.racingclub.com.ar. |
| El manifiesto declaraba dos tamaños para la misma imagen y la página limitaba el zoom. | Íconos separados de 192, 512 y 180 píxeles, zoom habilitado y tabla desplazable en celular. |
| La compilación dependía de descargar fuentes de Google. | Inter y Oswald se sirven desde la app. |

Los titulares se consultan en el sitio oficial de Racing. Si cambia la estructura de su página de noticias, revisar el extractor en `src/app/api/racing/route.ts`.

## Activación en Supabase y Vercel

El remoto Git identifica el repositorio. El enlace a la web de la filial es el que ya figuraba en la portada. Para actualizar una app instalada hay que identificar en Vercel el proyecto y el dominio que abre ese acceso.

1. Preparar una copia de prueba con la estructura actual de `public.socios` y el bucket público existente `fotos-socios`. Revisar las políticas actuales del bucket, las columnas y las funciones existentes. Las fotos históricas conservan sus direcciones públicas. Comparar los dominios de las fotos con el proyecto seleccionado.
2. Crear las dos cuentas de comisión autorizadas en **Authentication → Users** con **Auto Confirm User**. Ingresar sus credenciales en Supabase Auth.
3. Aplicar `supabase/migrations/202611250001_filial.sql` en esa copia y después `supabase/migrations/20261127230836_restringir_comision.sql`. La primera transacción asigna códigos a socios existentes y nuevos. La segunda habilita los dos correos autorizados y exige una sesión nueva para operar. Coordinar migración y publicación en la misma ventana.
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
- **Fixture.** La comisión publica los datos en Supabase. Ver [Cómo cargar y actualizar el fixture 2027](#cómo-cargar-y-actualizar-el-fixture-2027).
- **Soporte.** La consulta contable de Avellaneda se deriva a RacingPass. El área de viajes enlaza a buscadores de vuelos y colectivos para consultar disponibilidad en origen.

### Verificación local de esta ampliación

Se ejecutaron en Edge los componentes de socio y administración con respuestas de prueba. Se comprobaron los estados pendiente, aprobado y baja, la visualización del aviso, el alta de un movimiento y la publicación mensual. Las pruebas del servidor simularon dos torneos, un resultado con cero goles y la caída del proveedor. Para la difusión por correo se comprobaron la sesión, el rol, el remitente sin configurar, el período inválido, la aceptación simulada, el lote vacío y una respuesta incierta.

La salida a producción todavía requiere comprobar correo de confirmación, alta con foto, aprobación, baja, políticas de acceso y caja contra una base de prueba con las cuatro migraciones. También quedan la entrega real al buzón de prueba y la navegación desde la web institucional. Conservar el WhatsApp del presidente durante la activación.

## Cómo cargar y actualizar el fixture 2027

Las herramientas de edición rápida y carga masiva requieren las migraciones **comercios_filial** y **carga_masiva_partidos**. Aplicá primero **comercios_filial** y después **carga_masiva_partidos**.

Aplicá una vez la migración de comisión `supabase/migrations/20261127230836_restringir_comision.sql` y la del fixture `supabase/migrations/20261127214021_fixture_2027.sql` en el Supabase configurado en la app. Después de [cargar los equipos y escudos](#importar-equipos-y-escudos-desde-espn), iniciá sesión como comisión y entrá a **Administración → Administrar fixture 2027** (`/admin/fixture`). La lectura del fixture y la descarga de escudos son públicas.

1. En **Torneos**, creá la competencia como Liga o Copa. El menor orden aparece primero. Activala para publicarla o desactivala para retirarla de los selectores y del próximo partido.
2. En **Partidos**, elegí la competencia, los equipos y la fecha y hora tal como se anuncian en Argentina. Podés agregar estadio, TV y una nota pública de la filial. Para cerrar el partido, elegí **Finalizado** y guardá ambos goles, incluso si fue 0–0. **Postergado** lo retira de Próximos hasta que confirmes la nueva fecha y lo vuelvas a marcar **Programado**.
3. En **Partidos** usá **Edición rápida** en la fila para actualizar marcador y estado. **Editar ficha** abre además horario, llave, estadio, transmisión y nota pública.
4. En **Posiciones**, elegí competencia y zona, pegá la tabla y tocá **Previsualizar**. Revisá los equipos y usá **Guardar posiciones** para aplicar todo el lote. Los equipos ausentes del pegado conservan sus datos. La clasificación se actualiza por separado del resultado de cada partido.

### Cargar un fixture completo

Elegí la competencia en **Partidos → Cargar partidos en lote**. Pegá desde la planilla o usá un CSV separado por coma o punto y coma. Los encabezados obligatorios son **Instancia**, **Local** y **Visitante**. Podés agregar columnas en cualquier orden.

| Columnas | Cómo completarlas |
| --- | --- |
| Instancia, Local, Visitante | Usá **Fecha 1**, **Fecha 2** o **Cuartos de final**. Se aceptan los nombres y siglas del catálogo. |
| Fecha, Hora | Fecha en **DD/MM/AAAA** o **AAAA-MM-DD**. Hora argentina en **HH:MM**. Si solo se sabe el día, dejá Hora vacía. Si todavía no hay fecha, dejá las dos celdas vacías. |
| Llave, Tramo | Usá la misma instancia y llave para los dos partidos del cruce. Indicá **Ida**, **Vuelta** o **Partido único**. |
| Estado, Goles local, Goles visitante | El estado inicial es **Programado**. Para **Finalizado**, completá los dos goles. **En vivo** y **Postergado** también están disponibles. |
| Estadio, Transmisión, Nota filial | Campos opcionales para la ficha del partido. |

Previsualizá el lote y tocá **Guardar lote de partidos**. Podés pegar hasta 600 partidos de una vez. Si repetís una fila con la misma instancia, equipos, llave y tramo, la app conserva el registro guardado. Para modificarlo usá su ficha o la edición rápida. En competencias de tipo **Copa**, la vista **Llaves** agrupa ida y vuelta y muestra el global cuando terminan ambos partidos.

### Formato para pegar posiciones

Copiá directamente desde una planilla o pegá CSV separado por comas o punto y coma. El encabezado admite `Pos`, `Equipo`, `Pts`, `PJ`, `PG`, `PE`, `PP`, `GF`, `GC` en cualquier orden. También podés pegar una lista JSON con esos mismos campos. El panel reconoce nombres completos, nombres cortos y siglas del catálogo. Una sigla ambigua requiere el nombre completo.

```csv
Pos,Equipo,Pts,PJ,PG,PE,PP,GF,GC
```

`PJ` debe ser igual a `PG + PE + PP`. Si el origen incluye `DIF`, se calcula con `GF - GC`. Podés pegar una tabla completa o solo las filas que quieras actualizar.

La portada lee la temporada 2027. Con la pestaña visible, el próximo partido se actualiza cada minuto y el calendario y las posiciones cada cinco. La tarjeta prioriza un partido en vivo de Racing y luego el primer partido programado por día, incluso con fecha estimada. Los marcadores y las posiciones se actualizan desde la comisión. ESPN solo aporta equipos y escudos.

La vista **Sorteo original** usa [el calendario de la Liga](https://www.ligaprofesional.ar/notas/primera/2026/12/22/se-conocio-el-fixture-2027/) guardado en `src/lib/sorteo-2027.json` y [el cruce de Racing por Copa Argentina](https://www.tycsports.com/copa-argentina/sorteo-copa-argentina-2027-formato-horario-y-donde-ver-en-vivo-id775477.html). Cada jornada contiene el domingo de referencia seguido de los 15 cruces local-visitante. Esta vista está disponible aunque Supabase no responda. No incluye resultados ni reprogramaciones.

## Cómo administrar comercios y beneficios

1. Abrí **Administración → Comercios**. Completá el nombre, el rubro y el beneficio. El campo **Beneficio destacado** aparece en la tarjeta, por ejemplo **15% con el carnet**.
2. En **Dirección y contacto**, cargá la dirección y los canales que correspondan. Con la dirección se genera un enlace de mapa. Podés reemplazarlo por el enlace de Google Maps del local.
3. Cargá el logo o la foto desde el celular o la PC en JPG, PNG o WebP. La app reduce el archivo antes de subirlo a Storage. Revisá el resultado en **Vista previa**.
4. Cargá las condiciones y el último día de vigencia si corresponde. Marcá **Publicar en Beneficios** o guardalo inactivo. El listado permite editar, activar o desactivar en un toque y confirmar el borrado de la ficha.

La migración copia las fichas anteriores con su localidad, condiciones históricas y estado. Los beneficios públicos muestran los comercios activos y vigentes. La comisión administra los registros y el bucket con las dos cuentas autorizadas.

## Instalar la web en el celular

En la portada, tocá **Instalar la app de la filial**. En iPhone usá **Compartir → Agregar a pantalla de inicio** desde Safari. En Android, usá **Instalar app** desde Chrome. El fixture y los beneficios se actualizan cuando hay conexión. La pantalla sin conexión se guarda en el dispositivo y la consulta de socios sigue siendo en línea.

## Servicios y límites de uso

- **Supabase.** Aloja Postgres, Auth y Storage. El plan Free incluye 500 MB de base de datos, 1 GB de archivos y cuotas de transferencia. Consultá el uso en el proyecto. [Planes de Supabase](https://supabase.com/pricing)
- **Vercel.** Hospeda Next.js y las rutas API. En Hobby se aplican límites de ejecución, ancho de banda y despliegues. [Plan Hobby](https://vercel.com/docs/plans/hobby)
- **Avisos por correo.** El envío sigue siendo opcional y usa Resend si se configuran la clave y el remitente. El plan gratuito limita los envíos a 100 por día y 3.000 por mes. La web y WhatsApp siguen disponibles para compartir avisos. [Cuotas de Resend](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- **Datos deportivos, imágenes y enlaces.** El fixture lee Supabase y los escudos se sirven desde su bucket público. El importador consulta ESPN bajo demanda. Las noticias consultan el sitio del club y usan caché. Los enlaces a WhatsApp, Instagram y Maps se abren directamente.

## Importar equipos y escudos desde ESPN

Aplicá primero `supabase/migrations/20261127214021_fixture_2027.sql` en el proyecto Supabase que vayas a usar. Con Node.js 22 o superior y las dependencias instaladas con `npm ci`, podés consultar el catálogo publicado por ESPN desde la raíz del proyecto.

```powershell
node scripts/importar-escudos.mjs --simular
```

Para cargar los datos, usá el archivo local con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` del entorno elegido. Cambiá `.env.local` por `.env.pruebas` para usar la configuración de pruebas.

```powershell
node --env-file=.env.local scripts/importar-escudos.mjs
```

El script muestra el destino antes de pedir el correo y la contraseña de la comisión. Descarga los PNG de Primera División, Copa Argentina, Libertadores y Sudamericana y los sube a `escudos/espn/` con el identificador de ESPN. Si ESPN publica un equipo sin escudo, se cargan sus datos y se conserva la imagen que ya tenga en Supabase. Si falla una descarga, una subida o el guardado, el script indica el equipo y termina con código 1. Podés volver a ejecutar el comando para completar los pendientes.
