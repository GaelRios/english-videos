-- =====================================================================
--  Dar permiso de PROFE a una cuenta
--  1. Supabase → Authentication → Users → Add user → Create new user
--     (correo y contraseña del profe, marca "Auto Confirm User").
--  2. Supabase → SQL Editor → pega esto, cambia el correo y el nombre → Run.
-- =====================================================================

insert into public.teachers (user_id, name)
select id, 'Profe Ana'                      -- ← nombre que verá en la app
from auth.users
where email = 'correo-del-profe@ejemplo.com' -- ← correo con el que creaste la cuenta
on conflict (user_id) do update set name = excluded.name;

-- Comprobar: debe salir una fila con el correo del profe
select t.name, u.email, t.created_at
from public.teachers t
join auth.users u on u.id = t.user_id;
