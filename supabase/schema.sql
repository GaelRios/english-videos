-- =====================================================================
--  English Videos · Base de datos para Supabase
--  Cómo usarlo: Supabase → SQL Editor → New query → pega TODO → Run.
--  Se puede volver a ejecutar sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PROFES
--    Solo las cuentas que estén en esta tabla pueden subir o editar videos.
--    (Una persona que cree una cuenta por su cuenta NO puede subir nada.)
-- ---------------------------------------------------------------------
create table if not exists public.teachers (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null default 'Profe' check (char_length(name) <= 60),
  created_at timestamptz not null default now()
);

alter table public.teachers enable row level security;

drop policy if exists "El profe ve su propio registro" on public.teachers;
create policy "El profe ve su propio registro"
  on public.teachers for select to authenticated
  using (user_id = auth.uid());

-- ¿La persona que hace la petición es profe?
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.teachers where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 2. VIDEOS (con sus tarjetas y palabras del juego)
-- ---------------------------------------------------------------------
create table if not exists public.videos (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 80),
  description   text not null default '' check (char_length(description) <= 120),
  source        text not null default 'youtube' check (source in ('youtube', 'mp4')),
  youtube_id    text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  file_path     text,                       -- solo para videos MP4 subidos (carpeta del profe)
  start_sec     numeric not null default 0 check (start_sec >= 0),
  end_sec       numeric not null default 60,
  -- Tarjetas: [{ "start": 0, "end": 4.5, "en": "Hello!", "es": "¡Hola!" }, ...]
  lines         jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  -- Palabras del juego: [{ "word": "tree", "meaning": "árbol", "emoji": "🌳" }, ...]
  vocab         jsonb not null default '[]'::jsonb check (jsonb_typeof(vocab) = 'array'),
  -- Transcripción tal como la pegó el profe (para volver a crear las tarjetas)
  transcript_en text not null default '' check (char_length(transcript_en) <= 200000),
  transcript_es text not null default '' check (char_length(transcript_es) <= 200000),
  published     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint videos_rango_valido     check (end_sec > start_sec and end_sec - start_sec <= 300),
  constraint videos_tiene_video      check ((source = 'youtube' and youtube_id is not null)
                                         or (source = 'mp4' and file_path is not null)),
  constraint videos_publicado_con_tarjetas check (not published or jsonb_array_length(lines) > 0)
);

create index if not exists videos_publicados_idx on public.videos (published, created_at desc);
create index if not exists videos_owner_idx on public.videos (owner_id, created_at desc);

-- Actualiza updated_at en cada cambio
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists videos_touch on public.videos;
create trigger videos_touch
  before update on public.videos
  for each row execute function public.touch_updated_at();

alter table public.videos enable row level security;

-- Alumnos (sin cuenta) y cualquiera: solo videos publicados. El profe: también sus borradores.
drop policy if exists "Ver videos publicados o propios" on public.videos;
create policy "Ver videos publicados o propios"
  on public.videos for select to anon, authenticated
  using (published or owner_id = auth.uid());

drop policy if exists "El profe crea videos" on public.videos;
create policy "El profe crea videos"
  on public.videos for insert to authenticated
  with check (public.is_teacher() and owner_id = auth.uid());

drop policy if exists "El profe edita sus videos" on public.videos;
create policy "El profe edita sus videos"
  on public.videos for update to authenticated
  using (public.is_teacher() and owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "El profe borra sus videos" on public.videos;
create policy "El profe borra sus videos"
  on public.videos for delete to authenticated
  using (public.is_teacher() and owner_id = auth.uid());

-- ---------------------------------------------------------------------
-- 3. PUNTAJES DEL JUEGO
--    Los alumnos no tienen cuenta: pueden guardar su puntaje, pero no leer los de otros.
--    Solo el profe dueño del video ve los puntajes.
-- ---------------------------------------------------------------------
create table if not exists public.scores (
  id           uuid primary key default gen_random_uuid(),
  video_id     uuid not null references public.videos (id) on delete cascade,
  student_name text not null default '' check (char_length(student_name) <= 24),
  hits         int  not null check (hits >= 0),
  total        int  not null check (total between 1 and 20),
  created_at   timestamptz not null default now(),
  constraint scores_hits_validos check (hits <= total)
);

create index if not exists scores_video_idx on public.scores (video_id, created_at desc);

alter table public.scores enable row level security;

drop policy if exists "Guardar puntaje de un video publicado" on public.scores;
create policy "Guardar puntaje de un video publicado"
  on public.scores for insert to anon, authenticated
  with check (exists (select 1 from public.videos v where v.id = video_id and v.published));

drop policy if exists "El profe ve los puntajes de sus videos" on public.scores;
create policy "El profe ve los puntajes de sus videos"
  on public.scores for select to authenticated
  using (exists (select 1 from public.videos v where v.id = video_id and v.owner_id = auth.uid()));

-- ---------------------------------------------------------------------
-- 4. PERMISOS DE ACCESO (las reglas de arriba deciden QUÉ filas se ven)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.teachers to authenticated;
grant select on public.videos to anon, authenticated;
grant insert, update, delete on public.videos to authenticated;
grant insert on public.scores to anon, authenticated;
grant select on public.scores to authenticated;
grant execute on function public.is_teacher() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. ARCHIVOS MP4 (opcional: solo si el profe sube videos desde su computadora)
--    Cada profe guarda en su carpeta: videos/<su id>/archivo.mp4
--    Plan gratis de Supabase: máximo 50 MB por archivo.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;

drop policy if exists "El profe sube a su carpeta" on storage.objects;
create policy "El profe sube a su carpeta"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.is_teacher()
              and (storage.foldername(name))[1] = auth.uid()::text);

-- (el bucket es público para VER los videos; esta regla deja al profe listar/reemplazar sus archivos)
drop policy if exists "El profe ve su carpeta" on storage.objects;
create policy "El profe ve su carpeta"
  on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "El profe cambia archivos de su carpeta" on storage.objects;
create policy "El profe cambia archivos de su carpeta"
  on storage.objects for update to authenticated
  using (bucket_id = 'videos' and public.is_teacher()
         and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "El profe borra archivos de su carpeta" on storage.objects;
create policy "El profe borra archivos de su carpeta"
  on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.is_teacher()
         and (storage.foldername(name))[1] = auth.uid()::text);
