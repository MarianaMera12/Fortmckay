# Recordatorios de clases de Gym

`gym-reminders` reclama reservas confirmadas mediante `claim_gym_reminder`, comprueba la reserva y su clase justo antes de contactar a Brevo y guarda el resultado con el identificador y número de intento reclamados. El calendario guarda la fecha y la hora local de Alberta por separado. La RPC las convierte con `America/Edmonton` y la Edge Function formatea el instante con esa misma zona.

En modo `live`, una reserva se vuelve elegible dos horas antes del inicio si se creó con al menos dos horas de anticipación. Si queda trabajo pendiente entre ejecuciones, sigue siendo elegible hasta que comience la clase. Cada ejecución reclama hasta 20 reservas por defecto, con dos tareas simultáneas y un presupuesto de 48 segundos. Un HTTP 429 detiene las nuevas reclamaciones de esa ejecución. Las tareas que ya se reclamaron pueden terminar.

## Configuración del administrador

1. En **SQL Editor**, comprueba si la función ya existe con `select to_regprocedure('public.claim_gym_reminder(text,uuid)');`. Ejecuta `supabase/migrations/0012_gym_class_reminders.sql` si faltan las columnas, la función o sus permisos. El archivo conserva una RPC preexistente y restringe la ejecución a `service_role`. Si la RPC ya está instalada, confirma que devuelve el contrato de esa migración y que aplica las reglas de vigencia y anticipación.
2. Reutiliza `BREVO_API_KEY`, `BREVO_SENDER_NAME`, `BREVO_SENDER_EMAIL` y `CRON_SECRET` en los secretos de Edge Functions. La plataforma proporciona `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`. [Secretos de Edge Functions](https://supabase.com/docs/guides/functions/secrets)
3. Configura `GYM_ACTIVE_STATUS=confirmed`, `GYM_REMINDERS_MODE=test` y `GYM_REMINDER_TEST_ID=<UUID de una reserva futura confirmada con un correo de prueba que controles>`. Opcionalmente, fija `GYM_REMINDERS_BATCH_SIZE` a un entero de 1 a 100. El modo de prueba procesa como máximo una reserva e ignora la ventana de dos horas.
4. Despliega desde la raíz del repositorio. La configuración de `supabase/config.toml` aplica a `gym-reminders`, que autentica sus solicitudes con el encabezado `x-cron-secret`. [Despliegue de Edge Functions](https://supabase.com/docs/guides/functions/deploy)

```powershell
supabase functions deploy gym-reminders --project-ref <PROJECT_REF>
```

Si la migración ya se ejecutó manualmente y el proyecto registra migraciones en Supabase CLI, comprueba el esquema y el historial antes de marcar `0012` como aplicada. Volver a ejecutar el SQL no reemplaza una RPC existente ni reinicia estados.

Si el rol de servicio obtiene `42501` para `classes` o `reservations`, revisa sus permisos sobre esas tablas. En un proyecto que haya retirado los permisos predeterminados del rol, estos son los permisos de columnas que usa el flujo. La migración ya concede el permiso de ejecutar la RPC.

```sql
grant select (id, name, instructor, date, start_time, kind)
  on public.classes to service_role;
grant select (id, class_id, name, email, status, created_at, reminder_state, reminder_attempts)
  on public.reservations to service_role;
grant update (reminder_state, reminder_attempts, reminder_sent_at, reminder_error, reminder_message_id)
  on public.reservations to service_role;
```

## Prueba manual y Cron

Con el modo `test` activo, carga el secreto en `$env:CRON_SECRET` de forma segura e invoca la función. La primera llamada debe devolver `testMode: true` y `sent: 1` si Brevo acepta el correo. La segunda debe devolver `processed: 0`. Comprueba la recepción en el correo de prueba y el `reminder_message_id` de esa reserva. Una llamada sin secreto debe devolver 401.

```powershell
Invoke-RestMethod -Method Post `
  -Uri "https://<PROJECT_REF>.supabase.co/functions/v1/gym-reminders" `
  -Headers @{ "x-cron-secret" = $env:CRON_SECRET }
```

Para activar el proceso periódico, cambia `GYM_REMINDERS_MODE` a `live` y configura un trabajo separado que invoque la función por POST cada minuto. Con `pg_cron` y `pg_net` habilitados, guarda la URL base del proyecto en Vault con el nombre `gym_reminders_project_url` y el valor del mismo `CRON_SECRET` con el nombre `gym_reminders_cron_secret`. Usa el siguiente SQL desde el panel para crear el trabajo. [Programación de Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)

```sql
select cron.schedule('gym-reminders', '* * * * *', $job$
  select net.http_post(
    url := (
      select rtrim(decrypted_secret, '/') from vault.decrypted_secrets
      where name = 'gym_reminders_project_url'
    ) || '/functions/v1/gym-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (
      select decrypted_secret from vault.decrypted_secrets where name = 'gym_reminders_cron_secret'
    )),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$job$);
```

Para detener Gym, desactiva el trabajo `gym-reminders` en Cron. Las columnas conservan el historial de intentos.

## Seguimiento

- `sent` significa que Brevo aceptó el mensaje e informó un `messageId`. La entrega se comprueba en Brevo. Si falla la escritura del resultado, la función devuelve HTTP 500 con los contadores observados y la fila puede quedar en `processing`.
- Una clase reprogramada mientras la reserva sigue pendiente se evalúa usando el nuevo horario. Si fecha, hora o datos de reserva cambian entre la reclamación y la comprobación, esa ejecución la omite y registra `failed`. Sigue existiendo un intervalo breve entre la comprobación final y la llamada externa. Las reservas ya notificadas conservan su estado.
- Revisa manualmente los registros `failed` o `processing`. Antes de rearmar uno, comprueba que la reserva sigue vigente y que Brevo no aceptó un correo anterior. Los timeouts y fallos de persistencia pueden dejar el resultado incierto. El proceso no reenvía esas filas automáticamente.
- Para comprobar la RPC en una base local desechable, aplica `0012` y ejecuta `psql -v ON_ERROR_STOP=1 -f supabase/tests/gym_reminders.sql`. Comprueba los tipos de la función con `deno check --no-lock supabase/functions/gym-reminders/index.ts` y el flujo simulado con `node --test supabase/tests/gym_reminders_edge.cjs`.
