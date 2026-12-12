-- Golf start times become fixed turns every 1 h 45 min: 90 minutes of play
-- plus the 15-minute break the simulator staff asked for.
-- Turns: 8:00, 9:45, 11:30, 13:15, 15:00, 16:45, 18:30, 20:15.
--   9 holes  (1.5 h) uses one turn  -> 15 free minutes afterwards
--   18 holes (3 h)   uses two turns -> 30 free minutes afterwards
-- golf_availability() and the reservation trigger both read this function, so
-- nothing else changes. Existing bookings keep their times.
create or replace function golf_private.operating_hours()
returns table (opens time, closes time, step interval)
language sql immutable set search_path = ''
as $$ select time '08:00', time '22:00', interval '1 hour 45 minutes' $$;
