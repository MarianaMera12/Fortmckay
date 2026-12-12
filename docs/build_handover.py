from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parent
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.top_margin = sec.bottom_margin = sec.left_margin = sec.right_margin = Inches(1)
for name in ['Normal','Title','Heading 1','Heading 2','Caption','Footer']:
    s=doc.styles[name]; s.font.name='Times New Roman'; s.font.color.rgb=RGBColor(0,0,0)
    s.font.size=Pt(12 if name=='Normal' else 18 if name=='Title' else 15 if name=='Heading 1' else 13 if name=='Heading 2' else 10)
    s.paragraph_format.space_after=Pt(6)
    s.paragraph_format.line_spacing=1.1
    for rf in s.element.xpath('./w:rPr/w:rFonts'):
        for a in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:
            rf.attrib.pop(qn('w:'+a),None)
for b in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'): b.set(qn('w:val'),'nil')
footer=sec.footer.paragraphs[0]; footer.alignment=1
footer.add_run('Fort McKay — Traspaso técnico — ')
field=OxmlElement('w:fldSimple'); field.set(qn('w:instr'),'PAGE'); footer._p.append(field)
def p(t): doc.add_paragraph(t)
def h(t): doc.add_heading(t,2)
def page(t):
    doc.add_page_break(); doc.add_heading(t,1)
def src(t):
    a=doc.add_paragraph('Fuentes del repositorio: '+t)
    for r in a.runs: r.font.size=Pt(10); r.italic=True
def table(headers, rows, widths=None):
    t=doc.add_table(rows=1, cols=len(headers)); t.autofit=False
    if widths:
        for c,w in zip(t.columns,widths): c.width=Inches(w)
    for c,v in zip(t.rows[0].cells,headers): c.text=v
    rep=OxmlElement('w:tblHeader'); t.rows[0]._tr.get_or_add_trPr().append(rep)
    for row in rows:
        for c,v in zip(t.add_row().cells,row): c.text=v
    for i,row in enumerate(t.rows):
        for c in row.cells:
            for para in c.paragraphs:
                para.paragraph_format.space_after=Pt(4)
                for r in para.runs: r.font.size=Pt(10.5); r.bold=(i==0)
            if i==0:
                sh=OxmlElement('w:shd'); sh.set(qn('w:fill'),'E7E6E6'); c._tc.get_or_add_tcPr().append(sh)
            borders=OxmlElement('w:tcBorders')
            for side in ['top','left','bottom','right']:
                e=OxmlElement('w:'+side); e.set(qn('w:val'),'single'); e.set(qn('w:sz'),'4'); e.set(qn('w:color'),'D9D9D9'); borders.append(e)
            c._tc.get_or_add_tcPr().append(borders)

doc.add_heading('Fort McKay: informe técnico',0)
p('Guía de incorporación y traspaso de Supabase')
p('Fecha: 2 de diciembre de 2026. Proyecto: fmfn-gym, versión declarada 1.0.0. Revisión del repositorio: 61878996e302112cbccc54d12def1c4529aaf335.')
h('Qué debe entender el ingeniero entrante')
p('El sistema administra miembros, ingresos y salidas del gimnasio, clases, reservas públicas y aceptación de un consentimiento. Next.js sirve la interfaz y una ruta para generar comprobantes PDF. Supabase aporta autenticación, acceso a PostgreSQL y eventos de asistencia en tiempo real.')
p('Hay dos conjuntos de datos independientes: miembros con asistencia y consentimientos; clases con reservas. Una reserva pública no crea un miembro, no exige una cuenta y no registra asistencia. No existe una relación de base de datos que una ambos conjuntos.')
h('Alcance y nivel de certeza')
p('Este informe describe lo comprobado en el código y los archivos SQL locales. No se consultó el catálogo de una instancia remota, ni se ejecutaron migraciones o pruebas contra producción. Por tanto, el esquema desplegado, sus permisos efectivos, usuarios, volúmenes, copias de seguridad y configuración operativa quedan pendientes de contraste.')
p('El único esquema de negocio declarado es public. El uso de Supabase Auth y Realtime está comprobado en la aplicación; sus objetos internos no están inventariados en el repositorio. No se encontraron integraciones con Storage, Edge Functions ni tareas programadas en el código examinado.')
h('Ruta de lectura')
table(['Sección','Contenido'], [('1','Arquitectura y mapa de código'),('2–3','Esquemas, relaciones y diccionario de datos'),('4','Autenticación y matriz de permisos'),('5','Reserva pública y reglas de concurrencia'),('6','Miembros, asistencia y consentimientos'),('7','Indicadores, tiempo real y fechas'),('8','Migraciones y diferencias conocidas'),('9','Operación, validación y entrega de accesos')],[0.8,5.7])
src('package.json; supabase/schema.sql; lib/queries/; lib/supabase/.')

page('1. Arquitectura y mapa de código')
p('El navegador ejecuta los componentes interactivos de React. Los módulos lib/queries crean un cliente de Supabase y envían consultas de tablas, vistas o RPC directamente al servicio. RLS (seguridad por fila) determina qué datos puede leer o modificar la sesión; ocultar una pantalla no sustituye estas políticas.')
table(['Capa','Responsabilidad y comunicación'],[
('Interfaz pública','/ → PublicSchedule → classes + class_availability. ReserveModal → reserveClass → RPC reserve_class.'),
('Interfaz del personal','/admin y subrutas → lib/queries → API de datos de Supabase → PostgreSQL.'),
('Autenticación','/login → signInWithPassword. El middleware raíz refresca cookies y protege /admin; el layout vuelve a comprobar getUser.'),
('Servidor Next.js','GET /api/consents/[id]/pdf → cliente con cookies → consulta de consentimiento y miembro → @react-pdf/renderer.'),
('Eventos','attendance → publicación supabase_realtime → suscripción de PageHeader → nueva consulta de ocupación.')],[1.25,5.25])
h('Tecnologías declaradas')
p('Next.js 14.2.15, React ^18.3.1, TypeScript ^5.6.3, Tailwind ^3.4.13, @supabase/ssr ^0.5.2, @supabase/supabase-js ^2.116.0, Recharts ^2.12.7 y @react-pdf/renderer ^4.1.6. Son versiones o rangos de package.json; package-lock.json fija las resoluciones para una instalación reproducible.')
h('Archivos que conviene leer primero')
p('supabase/schema.sql contiene el modelo y las políticas. lib/queries separa operaciones de miembros, asistencia, clases, reservas, consentimientos e indicadores. lib/types.ts describe los objetos usados por la UI. types/supabase.ts contiene otro contrato de base de datos, actualmente incompleto respecto del SQL.')
p('app/admin/members/page.tsx administra miembros; app/admin/checkin/page.tsx muestra actividad; app/admin/calendar/page.tsx gestiona clases y reservas; app/admin/page.tsx calcula y muestra indicadores. components/admin concentra formularios y modales; components/community implementa el portal público.')
p('lib/supabase/client.ts se usa en el navegador y lib/supabase/server.ts en el servidor. El middleware efectivo está en middleware.ts, en la raíz; el helper lib/supabase/middleware.ts no es invocado por ese archivo y no debe confundirse con la protección activa.')
src('package.json; middleware.ts; app/admin/layout.tsx; lib/supabase/; lib/queries/; components/admin/PageHeader.tsx.')

page('2. Esquemas y relaciones')
table(['Elemento','Qué está comprobado'],[
('public','Cinco tablas, una vista y una función SQL propias. Todas las tablas de negocio activan RLS.'),
('Auth','La aplicación usa usuarios y sesiones de Supabase Auth. No define tablas propias de perfiles, roles ni relaciones de miembros con auth.users.'),
('Realtime','El SQL añade public.attendance a la publicación supabase_realtime. La publicación no es un esquema de negocio.'),
('Otros esquemas','No hay inventario local de esquemas internos, buckets o extensiones de la instancia. El SQL solicita pgcrypto; su ubicación efectiva debe consultarse.')],[1.2,5.3])
h('Modelo entidad–relación')
table(['Entidad principal','Relación','Entidad dependiente'],[
('members.id','1 a muchos','attendance.member_id'),
('members.id','1 a muchos','consents.member_id'),
('classes.id','1 a muchos','reservations.class_id'),
('classes + reservations','Agregación por clase','class_availability')],[1.8,1.3,3.4])
p('Las tres claves foráneas usan ON DELETE CASCADE. Eliminar un miembro elimina su asistencia y sus consentimientos; eliminar una clase elimina sus reservas. Cancelar una reserva conserva su fila y cambia su estado. Desactivar un miembro conserva sus relaciones, pero la pantalla de miembros llama actualmente al borrado físico.')
p('members.id es la clave UUID interna. members.member_id es un identificador de negocio opcional, de tipo texto y único cuando se informa. En attendance y consents, member_id es un UUID que referencia members.id: el nombre coincide, pero el significado y el tipo son distintos.')
p('El instructor es texto dentro de classes, sin tabla de instructores. Cada fila de classes representa una sesión fechada; no hay tabla de recurrencia. Las reservas guardan nombre, teléfono y correo propios, sin clave foránea a members. No puede inferirse asistencia a una clase a partir de una reserva.')
h('Vista de disponibilidad')
p('class_availability devuelve class_id, capacity y reserved. reserved cuenta únicamente reservas confirmed mediante un LEFT JOIN, por lo que incluye clases sin reservas. No publica nombres, teléfonos ni correos. La aplicación calcula los cupos restantes restando reserved a capacity; la vista no reserva ni bloquea cupos.')
src('supabase/schema.sql, tablas y vista class_availability; lib/queries/classes.ts; app/admin/members/page.tsx.')

page('3. Diccionario de datos')
p('Modelo de referencia: supabase/schema.sql. PK = clave primaria; FK = clave foránea. Todas las PK son UUID con valor predeterminado gen_random_uuid(). Los campos no descritos como opcionales son NOT NULL.')
table(['Tabla','Campos y reglas'],[
('members','id: UUID, PK. first_name, last_name, phone: text obligatorios. email: text opcional. membership_status: text, active por defecto; admite active, paused, inactive. member_id: text opcional y UNIQUE. date_of_birth: date opcional. address, medical_info: text opcionales. has_consent: boolean, true por defecto. created_at: timestamptz, now() por defecto.'),
('attendance','id: UUID, PK. member_id: UUID, FK a members.id. check_in: timestamptz, now() por defecto. check_out: timestamptz opcional; NULL significa sesión abierta. Un índice único parcial permite como máximo una sesión abierta por miembro.'),
('classes','id: UUID, PK. name, instructor: text. date: date. start_time, end_time: time sin zona horaria; end_time debe ser mayor que start_time. capacity: integer mayor que cero. created_at: timestamptz, now() por defecto.'),
('reservations','id: UUID, PK. class_id: UUID, FK a classes.id. name, phone, email: text obligatorios. status: text, confirmed por defecto; admite confirmed o cancelled. created_at: timestamptz, now() por defecto.'),
('consents','id: UUID, PK. member_id: UUID, FK a members.id. accepted_at: timestamptz, now() por defecto. El esquema actual no contiene copia de datos personales, firma ni versión del consentimiento. La migración 0002 difiere; ver sección 8.')],[1.05,5.45])
h('Índices y restricciones relevantes')
p('members tiene índices en lower(first_name), lower(last_name), member_id y phone, además de los creados por PK y UNIQUE. attendance indexa member_id, check_in descendente y sesiones abiertas; incluye otro índice parcial, único, sobre member_id cuando check_out es NULL. classes indexa (date, start_time). reservations indexa class_id y consents indexa member_id.')
p('No se declaran enums PostgreSQL: los estados son text con CHECK. Tampoco se declaran triggers propios. No hay CHECK que relacione check_out con check_in, unicidad de correo por miembro ni restricción única de reserva por clase y correo. La prevención de reservas duplicadas vive en la RPC, no en un índice.')
p('NOT NULL no impide una cadena vacía. El identificador de negocio no tiene generador automático, aunque el formulario muestre “auto” como placeholder. La UI convierte varios campos vacíos del miembro en NULL antes de guardar.')
src('supabase/schema.sql; lib/queries/members.ts, toRow; components/admin/MemberFormModal.tsx.')

page('4. Autenticación y permisos')
p('El personal inicia sesión con correo y contraseña. La sesión se mantiene mediante cookies gestionadas por @supabase/ssr. El middleware raíz y el layout de administración verifican getUser; la ruta PDF hace su propia comprobación y devuelve 401 cuando no hay usuario.')
table(['Objeto','Visitante anon','Usuario authenticated'],[
('members','Sin política de acceso','SELECT, INSERT, UPDATE, DELETE'),
('attendance','Sin política de acceso','SELECT, INSERT, UPDATE, DELETE'),
('classes','SELECT','SELECT, INSERT, UPDATE, DELETE'),
('reservations','Sin acceso directo por RLS','SELECT, INSERT, UPDATE, DELETE'),
('consents','Sin política de acceso','SELECT, INSERT, UPDATE, DELETE'),
('class_availability','SELECT concedido','SELECT concedido'),
('reserve_class','EXECUTE concedido','EXECUTE concedido')],[1.65,2.0,2.85])
p('Esta matriz resume las políticas y concesiones explícitas del SQL; no demuestra los privilegios efectivos de una instancia. El archivo no inventaría todos los GRANT de tablas ni sus propietarios. RLS y privilegios SQL deben verificarse juntos en el entorno real.')
h('Qué significa ser personal en este proyecto')
p('Todas las políticas de administración usan TO authenticated con USING (true) y WITH CHECK (true). No hay comprobación de un rol de empleado, pertenencia a una organización o propiedad de la fila. Cualquier usuario que obtenga una sesión authenticated queda dentro de ese alcance, sujeto a los privilegios de tabla efectivos.')
p('El README indica crear cuentas del personal desde Supabase Auth. No hay pantalla pública de registro en la aplicación revisada. Esto no confirma que el registro esté desactivado en la configuración remota de Auth; ese ajuste debe verificarse antes de entregar la operación.')
h('Excepciones controladas a la lectura de tablas')
p('reserve_class es SECURITY DEFINER y fija search_path = public. Opera con el contexto de privilegios de su propietario para insertar una reserva sin conceder INSERT público a la tabla. La vista de disponibilidad no declara security_invoker; debe verificarse su propietario y comportamiento RLS real, preservando la lectura pública del agregado sin exponer las reservas.')
p('Los clientes usan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Estos nombres están diseñados para configuración pública del navegador. No se encontró uso de service_role en la aplicación; no debe sustituirse la clave publicable por una credencial administrativa.')
src('supabase/schema.sql, RLS y GRANT; middleware.ts; app/admin/layout.tsx; app/login/page.tsx; lib/supabase/client.ts y server.ts.')

page('5. Flujo de reserva pública')
p('El portal carga las clases de la semana y consulta class_availability para mostrar cupos. Al confirmar el formulario, lib/queries/reservations.ts invoca reserve_class con p_class_id, p_name, p_phone y p_email. La función devuelve void: el éxito se identifica por ausencia de error y el portal vuelve a consultar disponibilidad.')
table(['Paso en la RPC','Comportamiento'],[
('1. Bloquear la clase','SELECT ... FOR UPDATE obtiene capacidad, fecha y hora. Las llamadas a esta función para la misma clase se serializan.'),
('2. Comprobar existencia','Si no obtiene capacidad, lanza CLASS_NOT_FOUND.'),
('3. Comprobar horario','Si date + start_time es menor que now(), lanza CLASS_PAST.'),
('4. Comprobar duplicado','Busca confirmed para esa clase con lower(trim(email)) igual al correo recibido; lanza ALREADY_RESERVED.'),
('5. Comprobar capacidad','Cuenta confirmed. Si el total alcanza capacity, lanza CLASS_FULL.'),
('6. Insertar','Guarda nombre y teléfono con trim y correo con trim y minúsculas. status y created_at toman sus valores predeterminados.')],[1.55,4.95])
h('Garantías y límites')
p('El bloqueo protege las comprobaciones y la inserción de llamadas concurrentes a esta RPC. No es una garantía universal frente a todas las escrituras: authenticated tiene política de INSERT y UPDATE directa sobre reservations. Esas operaciones pueden eludir las comprobaciones de cupo, duplicado y fecha.')
p('Tampoco hay una regla que impida reducir capacity por debajo del número de reservas confirmadas. La integridad depende de que los flujos administrativos respeten esas condiciones. No se observó validación SQL de formato de correo o teléfono, ni límites de frecuencia propios para la RPC pública.')
p('El teléfono no identifica duplicados; se permite compartirlo entre familiares. Una reserva cancelled no impide una nueva confirmación con el mismo correo. La cancelación del personal actualiza solo una reserva que aún esté confirmed; si ya no lo está, el cliente muestra un error.')
h('Errores que verá la aplicación')
p('El cliente traduce CLASS_FULL, CLASS_PAST y ALREADY_RESERVED a errores específicos. CLASS_NOT_FOUND y otros errores se propagan como errores genéricos. Los mensajes de la UI no sustituyen la inspección de la respuesta de Supabase para diagnosticar fallos.')
src('supabase/schema.sql, reserve_class; migración 0006; lib/queries/reservations.ts; lib/queries/classes.ts, cancelReservation; components/community/PublicSchedule.tsx.')

page('6. Miembros, asistencia y consentimientos')
h('Alta y mantenimiento de miembros')
p('El formulario valida nombre, apellido y teléfono. En el alta muestra el texto de consentimiento; aceptar crea primero members y después consents mediante dos peticiones distintas. No hay una transacción que abarque ambas. Si falla la segunda, el miembro ya existe y puede conservar has_consent = true sin un registro de consentimiento.')
p('La edición guarda datos del miembro, pero no añade automáticamente un nuevo consentimiento. El mensaje de error sugiere reabrir el miembro y reintentar; el formulario de edición y el modal de consulta revisados no implementan una acción de reintento del consentimiento. Esto requiere un procedimiento de reparación definido.')
h('Entrada, salida y ocupación')
p('QuickCheckIn busca miembros y obtiene sus sesiones abiertas. Si no hay sesión, checkIn inserta attendance; si la hay, checkOut actualiza check_out por el ID de asistencia. Ambos envían la hora del navegador convertida a ISO. El índice único parcial evita dos entradas abiertas para el mismo miembro, incluso con peticiones simultáneas.')
p('La ocupación es el número de filas con check_out IS NULL. No se encontró un cierre automático diario: una salida omitida continúa contando. Ni QuickCheckIn ni la función de inserción comprueban que membership_status sea active o que exista consentimiento. No debe asumirse que paused o inactive bloquean el acceso.')
h('Consulta y generación del comprobante')
p('getConsentByMemberId obtiene el consentimiento más reciente y lo relaciona con los datos actuales del miembro. ViewConsentModal muestra esos datos y enlaza la descarga. La ruta GET /api/consents/[id]/pdf autentica al usuario, consulta por ID y genera el archivo en memoria con @react-pdf/renderer. No lo persiste en Storage.')
p('El PDF usa el texto actual de lib/waiver.ts y los datos actuales de members, junto con accepted_at. Por eso puede cambiar si se edita el miembro o el texto. Aunque existe WAIVER_VERSION = 2026-v1, el flujo actual no la guarda en consents. No es una instantánea inmutable de lo aceptado.')
p('La ruta devuelve 404 tanto ante ausencia de fila como ante un error de esa consulta, y 500 ante otros fallos. next.config.mjs configura paquetes externos y la inclusión de archivos de fuentes de pdfkit para el empaquetado del PDF. Los comentarios mencionan Vercel; no prueban cuál es el alojamiento activo.')
src('components/admin/MemberFormModal.tsx, QuickCheckIn.tsx y ViewConsentModal.tsx; lib/queries/attendance.ts y consents.ts; app/api/consents/[id]/pdf/route.tsx; lib/waiver.ts; next.config.mjs.')

page('7. Indicadores, tiempo real y fechas')
table(['Indicador','Definición implementada'],[
('Ocupación','COUNT de attendance con check_out NULL.'),
('Visitas de hoy','Filas cuyo check_in cae entre el inicio local del día y el siguiente. Son entradas, no personas únicas.'),
('Visitas de la semana','Entradas desde el lunes local hasta el siguiente lunes.'),
('Visitas del mes','Entradas desde el primer día local del mes hasta el instante de consulta.'),
('Gráfico','Entradas del período seleccionado. Vista diaria: buckets de 6:00 a 22:00; semanal por día; mensual por fecha.'),
('Clases populares','Top 3 por nombre de clase, según reservas confirmed creadas en los últimos 30 días; no según fecha de la clase.')],[1.55,4.95])
p('El contador del período del gráfico incluye todas las filas recuperadas; en la vista diaria, las entradas fuera de 6:00–22:00 no aparecen en los buckets. Clases distintas con el mismo nombre se agrupan en el ranking. La actividad reciente es una lista por check_in descendente con límite, sin filtro por el día actual.')
h('Qué se actualiza en tiempo real')
p('PageHeader se suscribe a todos los cambios de public.attendance y vuelve a consultar ocupación. El resto del dashboard carga al montar, cambiar el período o terminar una acción local. No hay suscripción equivalente para todas sus tarjetas, la lista de actividad o el calendario público. Un cambio en otro dispositivo puede actualizar la cabecera sin actualizar todos los indicadores.')
p('El SQL añade attendance a supabase_realtime; si esa publicación no incluye la tabla en el entorno real, el código de suscripción por sí solo no basta. También debe validarse la autorización efectiva de la sesión suscrita.')
h('Tratamiento de fechas y errores')
p('classes usa date y time sin zona. La UI interpreta la combinación como hora local del navegador. La RPC compara esa combinación con now(), un timestamptz: el resultado depende de la zona horaria de la sesión PostgreSQL. El repositorio no fija una zona de negocio común; hay que contrastar navegador, servidor y base de datos antes de atribuir un fallo a CLASS_PAST.')
p('Los límites de los indicadores y los buckets se calculan con Date local y se envían como ISO. La presentación de accepted_at en el PDF usa la zona del servidor. No debe asumirse que todos los dispositivos y el servidor muestran el mismo día u hora.')
p('getDashboardStats no comprueba los errores individuales de las consultas y usa valores vacíos o cero. PublicSchedule también convierte un fallo de carga en una lista vacía. Un tablero en cero o un calendario sin clases puede representar un error de acceso o red, además de ausencia de datos.')
src('lib/queries/stats.ts; lib/utils.ts; components/admin/PageHeader.tsx; app/admin/page.tsx; components/community/PublicSchedule.tsx; supabase/schema.sql.')

page('8. Migraciones y diferencias conocidas')
table(['Archivo','Cambio y precaución'],[
('schema.sql','Referencia para instalaciones nuevas: tablas, índices, RPC final, RLS, vista y publicación. No es completamente idempotente: CREATE POLICY y ADD TABLE a la publicación pueden fallar al repetirse.'),
('0002_consents.sql','Añade campos de miembro y crea consents con datos personales y waiver_version obligatorios. Ese diseño difiere del esquema actual mínimo.'),
('0003_fix_consents_table.sql','Intenta crear la tabla mínima si no existe. No modifica una tabla existente. Contiene CREATE POLICY IF NOT EXISTS, sintaxis inválida, reconocida por 0004.'),
('0004_fix_date_of_birth.sql','Añade date_of_birth y reemplaza la política de consents con DROP POLICY IF EXISTS + CREATE POLICY. No elimina columnas ni obligaciones de 0002.'),
('0005_no_past_reservations.sql','Reemplaza reserve_class para rechazar clases ya iniciadas.'),
('0006_no_duplicate_reservations.sql','Reemplaza la RPC; añade detección de correo duplicado y normalización de valores, conservando las comprobaciones anteriores.')],[1.95,4.55])
h('Diferencias que deben resolverse antes de migrar')
p('Si una instancia conserva full_name, phone y waiver_version como NOT NULL desde 0002, createConsent, que solo envía member_id, puede fallar. CREATE TABLE IF NOT EXISTS no convierte esa tabla al diseño mínimo. No se puede concluir cuál de los dos modelos existe en producción sin inspeccionarla.')
p('El comentario de schema.sql describe una instantánea inmutable, pero sus columnas y el flujo de PDF no la implementan. Es necesario decidir qué modelo se desea y preparar una migración explícita que preserve la información existente, en lugar de volver a ejecutar archivos a ciegas.')
p('types/supabase.ts omite consents y date_of_birth; lib/types.ts sí los contempla. Los clientes no pasan el genérico Database a createBrowserClient/createServerClient. Estos tipos no son una prueba del esquema remoto ni proporcionan actualmente una validación completa de consultas.')
p('El README remite a .env.example, pero no se encontró ese archivo. También ubica el portal en app/(public)/page.tsx, mientras que el archivo real es app/page.tsx. No se encontró supabase/config.toml, una migración 0001 ni un ejecutor de migraciones versionado.')
src('supabase/schema.sql; supabase/migrations/0002–0006; lib/queries/consents.ts; types/supabase.ts; lib/types.ts; README.md.')

page('9. Operación y entrega al nuevo ingeniero')
h('Preparación del entorno')
p('Instalar dependencias desde package-lock.json con npm ci. Crear .env.local con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY del entorno correspondiente, sin copiar secretos al informe. Ejecutar npm run dev. Los scripts disponibles incluyen también build, start y lint; no se declara un script de pruebas automatizadas ni una versión de Node en engines.')
p('Para una base nueva, revisar y aplicar schema.sql una sola vez en un entorno vacío con los servicios Supabase requeridos. Para una base existente, obtener primero estructura, políticas y estado de migraciones. No aplicar toda la cadena histórica sobre el esquema final: contiene diferencias y operaciones no repetibles.')
h('Validación funcional propuesta en un entorno de prueba')
table(['Prueba','Resultado a comprobar'],[
('Acceso','Sin sesión: /admin redirige y PDF devuelve 401. Visitante lee clases y agregado, pero no datos personales.'),
('Reserva','Clase futura con cupo: éxito. Repetir correo normalizado: ALREADY_RESERVED. Pasada: CLASS_PAST. Sin cupo: CLASS_FULL.'),
('Concurrencia','Dos solicitudes por RPC al último cupo: solo una confirma. Usar correos de prueba distintos.'),
('Asistencia','Dos entradas abiertas para un miembro: la segunda falla. La salida reduce ocupación; otro dispositivo actualiza la cabecera.'),
('Consentimiento','Alta completa crea ambas filas. Abrir y descargar PDF. Simular fallo del consentimiento para verificar el estado parcial.'),
('Borrado','Solo con datos desechables: confirmar las cascadas de miembros y clases; comparar con desactivación y cancelación.')],[1.2,5.3])
h('Información pendiente para cerrar el traspaso')
p('Identificar proyectos y responsables de desarrollo y producción, alojamiento y pipeline de despliegue, acceso a Supabase, configuración de registro Auth, inventario de usuarios autorizados, zona horaria de negocio, copias y recuperación, monitoreo y canales de incidentes. Estos datos no están acreditados por el repositorio.')
p('Adjunto: verificar_supabase.sql contiene consultas de solo lectura para inventariar esquemas, columnas, restricciones, índices, RLS, privilegios, propietarios, RPC, vista, extensiones y publicación. Ejecutarlas con una cuenta administrativa autorizada y comparar los resultados con este documento; no extraen filas de miembros ni credenciales.')
p('Prioridades propuestas para el relevo: confirmar el modelo real de consents y el acceso authenticated; acordar cómo preservar consentimientos y evitar estados parciales; fijar la zona horaria; revisar borrado físico, escrituras que eluden la RPC y actualización de tipos. Son asuntos detectados, no correcciones realizadas.')
src('package.json; README.md; lib/supabase/; supabase/schema.sql; anexos del informe.')
doc.core_properties.title='Fort McKay: informe técnico de incorporación'
doc.core_properties.subject='Arquitectura, Supabase y traspaso operativo'
doc.core_properties.author=''
doc.save(ROOT/'Informe_tecnico_Fort_McKay.docx')
print(ROOT/'Informe_tecnico_Fort_McKay.docx')
