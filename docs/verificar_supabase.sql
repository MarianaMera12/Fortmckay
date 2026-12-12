-- Anexo de solo lectura. No ejecutado contra una instancia remota.
-- Ejecutar con una cuenta administrativa autorizada; no consulta datos personales.
BEGIN TRANSACTION READ ONLY;

SELECT current_database(), current_setting('TimeZone') AS session_timezone;
SELECT schema_name FROM information_schema.schemata ORDER BY schema_name;
SELECT extname, extversion, extnamespace::regnamespace AS schema_name
FROM pg_extension ORDER BY extname;

SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

SELECT c.relname AS relation, c.relkind, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) AS owner, c.reloptions
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m') ORDER BY c.relname;

SELECT c.conrelid::regclass AS relation, c.conname, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
WHERE n.nspname = 'public' ORDER BY 1,2;
SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' ORDER BY tablename, indexname;
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;
SELECT grantee, table_schema, table_name, privilege_type
FROM information_schema.table_privileges WHERE table_schema = 'public'
ORDER BY table_name, grantee, privilege_type;

SELECT p.oid::regprocedure AS function_name, p.prosecdef AS security_definer,
       pg_get_userbyid(p.proowner) AS owner, p.proacl, p.proconfig,
       pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'reserve_class';
SELECT schemaname, viewname, viewowner, definition FROM pg_views
WHERE schemaname = 'public' AND viewname = 'class_availability';
SELECT pubname, schemaname, tablename FROM pg_publication_tables
WHERE pubname = 'supabase_realtime' ORDER BY schemaname, tablename;
SELECT event_object_schema, event_object_table, trigger_name, action_statement
FROM information_schema.triggers WHERE event_object_schema = 'public';
SELECT to_regclass('supabase_migrations.schema_migrations') AS migration_history_table;
-- Si existe la tabla anterior, revisar su historial por separado.
-- Este inventario no confirma ajustes de Auth, backups, hosting ni el JWT de un usuario.
COMMIT;
