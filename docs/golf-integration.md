# Integración de Golf en Fort McKay

Golf y Gym usan el mismo proyecto de Supabase y el mismo acceso administrativo. El portal de Golf reserva una bahía de forma exclusiva. Las clases, la asistencia, los consentimientos y los miembros de Gym conservan su flujo.

## Modelo de datos

```mermaid
erDiagram
    MEMBERS ||--o{ ATTENDANCE : "registra"
    MEMBERS ||--o{ CONSENTS : "firma"
    CLASSES ||--o{ RESERVATIONS : "recibe"
    GOLF_MEMBERS ||--o{ GOLF_RESERVATIONS : "realiza"
    RESOURCES ||--o{ GOLF_RESERVATIONS : "ocupa"
    AUTH_USERS o|--o{ GOLF_RESERVATIONS : "crea como staff"
    LEGACY_GOLF_CLASSES ||--o{ LEGACY_GOLF_RESERVATIONS : "conserva"
    RESOURCES ||--o{ LEGACY_GOLF_CLASSES : "protege intervalos"
```

Las reservas guardan una copia del nombre, teléfono y correo al confirmar. Las ediciones del miembro no modifican esa copia. Las relaciones de Golf conservan el historial y no borran reservas al eliminar un recurso o un miembro. La única relación con Auth registra quién creó una reserva administrativa y permite conservarla si se elimina su cuenta.

## Reglas y acceso

- La base calcula 90 minutos para 9 hoyos y 180 minutos para 18. Desde `0010`, los inicios son turnos fijos cada 1 h 45 min entre las 8:00 y las 22:00 de Edmonton (8:00, 9:45, 11:30, 13:15, 15:00, 16:45, 18:30 y 20:15), para dejar al menos 15 minutos entre grupos. Una ronda de 18 hoyos ocupa dos turnos; su último inicio es a las 18:30.
- Las conversiones usan `America/Edmonton`. En sistemas con datos de zona horaria antiguos, se aplica UTC−6 desde el 1 de noviembre de 2026. Las fechas históricas conservan las reglas de su época. [Horario oficial de Alberta](https://www.alberta.ca/albertas-new-time-system-abt)
- PostgreSQL impide solapamientos por bahía mediante un índice de exclusión GiST con rangos semiabiertos. Las reservas confirmadas, en curso y completadas ocupan su intervalo. Cancelar o marcar como ausente lo libera.
- Las operaciones administrativas validan el estado y la versión de la fila. Si una reprogramación entra en conflicto, la transacción conserva la reserva original.
- El total de reservas programadas y de jugadores incluye las confirmadas, en curso y completadas del día seleccionado. El total de confirmadas cuenta solo ese estado. El indicador activo de hoy cuenta las confirmadas y en curso de la fecha actual de Edmonton. Los filtros de búsqueda, estado y bahía actúan sobre la tabla.
- Gym y Golf comparten la sesión del panel de administración. Desde `0009`, cualquier cuenta que pueda entrar a `/admin` puede administrar ambos módulos sin una asignación de rol adicional. El portal público conserva el acceso a disponibilidad y a la creación de reservas.
- Una reserva sin miembro seleccionado busca por correo, ignorando mayúsculas y espacios en los extremos. Si no encuentra una coincidencia, crea el miembro dentro de la misma transacción. Si encuentra varios, usa el registro más antiguo y conserva los registros y reservas anteriores. Cada reserva guarda el contacto ingresado en su formulario. El personal también puede seleccionar un miembro en Quick Reservation.
- La disponibilidad pública devuelve horarios y estados del recurso sin datos personales. La creación pública limita a seis reservas exitosas por hora por correo y por teléfono normalizados. El límite se aplica también al llamar a la RPC directamente. Un desafío antibots o un límite por origen requiere infraestructura adicional. La tabla privada de cuotas puede purgarse periódicamente de ventanas vencidas.

## Migración y verificación

1. Verifica el estado de `classes`, `reservations` y de las tablas nuevas en desarrollo y en el destino. Si la base se instaló desde el SQL Editor, revisa el esquema real aunque el historial de migraciones esté vacío. `0008` puede agregar la columna `classes.kind` en una base de Gym anterior a `0007`. Si existe una implementación distinta de Golf, revisa sus tablas y dependencias antes de migrar.
2. Para una instancia con datos, coordina una ventana de mantenimiento y toma un respaldo verificable. Registra los conteos de Gym y de las filas con `classes.kind = 'golf'`. Ensaya la restauración del respaldo en una instancia desechable.
3. Aplica `supabase/migrations/0008_separate_golf_bookings.sql` en orden. Para una base vacía, usa `supabase/schema.sql`, que ya incluye la integración. No apliques el archivo de esquema completo a una base existente.
4. Verifica que las filas de Gym siguen disponibles y que `golf_private.legacy_classes` y `golf_private.legacy_reservations` contienen el inventario anterior. Comprueba que existe una sola bahía inicial activa de capacidad 4.
5. Aplica `supabase/migrations/0009_share_golf_admin_access.sql` para compartir el acceso entre Gym y Golf. Si `0008` ya está aplicada, ejecuta solo `0009`. Despliega la aplicación después de las migraciones. El binario anterior utilizaba las RPC retiradas y requiere coordinarse con el corte. Regenera los tipos contra el entorno migrado con `supabase gen types typescript --local --schema public` si usas Supabase local.
6. Aplica las migraciones pendientes en orden. `supabase/migrations/0011_reuse_golf_members_by_email.sql` activa la reutilización de miembros por correo para las reservas nuevas.

Los horarios de Golf anteriores eran de 120 o 240 minutos y podían tener varias inscripciones en una sesión. La migración guarda sus filas completas en el esquema privado, comprueba las copias y traslada únicamente esas filas fuera de las tablas de Gym. Los intervalos con una confirmación previa siguen bloqueando la bahía hasta el final original. El personal de base de datos puede consultar el archivo para atender esas reservas. El archivo no se publica en la API ni se cuenta en los indicadores nuevos.

Si el cambio debe retirarse antes de admitir nuevas reservas, restaura el respaldo y despliega la versión anterior de la aplicación. Si ya existen reservas nuevas, conserva tanto las filas nuevas como el archivo y prepara una corrección hacia adelante. Restaurar un respaldo previo en ese punto perdería las reservas posteriores al corte.

## Pruebas

En una base local o desechable que simule la instancia de Supabase, aplica el estado anterior, ejecuta `supabase/tests/legacy_golf_fixture.sql` y aplica las migraciones de `0008` a `0011`. Ejecuta después `supabase/tests/legacy_golf_preserved.sql` y `supabase/tests/golf_bookings.sql` con `psql -v ON_ERROR_STOP=1 -f <archivo>`. El conjunto de Golf prueba integridad, duración, horarios, DST, estados, exclusión, autorización, contacto histórico, reutilización por correo, cuota y rollback de una reprogramación conflictiva.

Para la prueba de concurrencia con dos sesiones reales, define `GOLF_TEST_DB` con la URL de una base local desechable migrada y ejecuta `node --test supabase/tests/golf_concurrency.cjs` con `psql` en el PATH. La prueba crea una bahía temporal en la base de pruebas y verifica que la segunda transacción espere, reciba `23P01` y no deje un miembro huérfano.

## Dependencias pendientes

La cancelación y reprogramación públicas quedan pendientes de un mecanismo de verificación de titularidad, por ejemplo, entrega de enlaces privados con tokens de un solo uso almacenados por hash. El número de referencia confirma la recepción y no concede permisos. Las modificaciones están disponibles para el personal autorizado.
