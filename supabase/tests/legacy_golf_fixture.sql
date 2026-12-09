-- Apply once to a disposable database on schema 0007, then run 0008.
insert into public.members (id, first_name, last_name, phone)
values ('01000000-0000-0000-0000-000000000001', 'Gym', 'Fixture', '7805550100');
insert into public.attendance (member_id)
values ('01000000-0000-0000-0000-000000000001');
insert into public.consents (member_id)
values ('01000000-0000-0000-0000-000000000001');

insert into public.classes (id, kind, name, instructor, date, start_time, end_time, capacity)
values
  ('02000000-0000-0000-0000-000000000001', 'gym', 'Gym fixture', 'Staff',
   (now() at time zone 'America/Edmonton')::date + 8, '10:00', '11:00', 10),
  ('02000000-0000-0000-0000-000000000002', 'golf', '9 holes', '',
   (now() at time zone 'America/Edmonton')::date + 8, '08:00', '10:00', 4);

insert into public.reservations (id, class_id, name, phone, email, status)
values
  ('03000000-0000-0000-0000-000000000001', '02000000-0000-0000-0000-000000000001',
   'Gym Guest', '7805550101', 'gym@example.test', 'confirmed'),
  ('03000000-0000-0000-0000-000000000002', '02000000-0000-0000-0000-000000000002',
   'Golf Guest', '7805550102', 'golf@example.test', 'confirmed'),
  ('03000000-0000-0000-0000-000000000003', '02000000-0000-0000-0000-000000000002',
   'Other Golf Guest', '7805550103', 'other-golf@example.test', 'cancelled');
