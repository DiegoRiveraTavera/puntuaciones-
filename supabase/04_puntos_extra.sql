-- =====================================================================
-- 04 · Puntos + / − (puntos sueltos que se ganan o se pierden en un sábado)
-- Ejecutar UNA vez en Supabase → SQL Editor (no borra datos).
-- Agrega:
--   1. la tabla puntos_extra (con reglas RLS iguales al resto: solo la jefatura)
--   2. la columna puntos_extra al ranking_general, sumada al total
-- =====================================================================

-- 1. Tabla
create table if not exists public.puntos_extra (
  id           bigint generated always as identity primary key,
  sesion_id    bigint not null references public.sesiones (id) on delete cascade,
  escuadra_id  bigint not null references public.escuadras (id) on delete cascade,
  puntos       integer not null check (puntos <> 0 and puntos between -1000 and 1000),
  motivo       text not null default '' check (char_length(motivo) <= 120),   -- opcional
  creado_por   uuid not null default auth.uid() references public.perfiles (id),
  creado_en    timestamptz not null default now()
);

create index if not exists puntos_extra_sesion_escuadra on public.puntos_extra (sesion_id, escuadra_id);

-- El motivo es opcional (si la tabla ya se había creado con el motivo obligatorio, se corrige aquí)
alter table public.puntos_extra drop constraint if exists puntos_extra_motivo_check;
alter table public.puntos_extra alter column motivo set default '';
alter table public.puntos_extra add constraint puntos_extra_motivo_check check (char_length(motivo) <= 120);

alter table public.puntos_extra enable row level security;

drop policy if exists "jefatura lee" on public.puntos_extra;
drop policy if exists "jefatura crea a su nombre" on public.puntos_extra;
drop policy if exists "jefatura modifica" on public.puntos_extra;
drop policy if exists "jefatura elimina" on public.puntos_extra;
create policy "jefatura lee" on public.puntos_extra
  for select to authenticated using ((select public.es_jefatura()));
create policy "jefatura crea a su nombre" on public.puntos_extra
  for insert to authenticated with check ((select public.es_jefatura()) and creado_por = (select auth.uid()));
create policy "jefatura modifica" on public.puntos_extra
  for update to authenticated using ((select public.es_jefatura())) with check ((select public.es_jefatura()));
create policy "jefatura elimina" on public.puntos_extra
  for delete to authenticated using ((select public.es_jefatura()));

-- 2. Ranking: misma vista + columna puntos_extra (al final) y el total la incluye.
--    "create or replace" conserva las columnas existentes en el mismo orden.
create or replace view public.ranking_general
with (security_invoker = true)
as
select
  s.id                                          as sesion_id,
  s.fecha,
  e.id                                          as escuadra_id,
  e.nombre                                      as escuadra,
  coalesce(j.puntos, 0)                         as puntos_juegos,
  coalesce(t.total, 0)                          as puntos_tecnica,
  coalesce(f.puntos, 0)                         as puntos_formacion,
  coalesce(j.puntos, 0) + coalesce(t.total, 0) + coalesce(f.puntos, 0) + coalesce(x.puntos, 0) as total,
  coalesce(x.puntos, 0)                         as puntos_extra
from public.sesion_escuadras se
join public.sesiones  s on s.id = se.sesion_id
join public.escuadras e on e.id = se.escuadra_id
left join public.calificaciones_tecnica t on t.sesion_id = s.id and t.escuadra_id = e.id
left join public.formacion f              on f.sesion_id = s.id and f.escuadra_id = e.id
left join lateral (
  select sum(jg.valor) as puntos
  from public.juegos jg
  join public.enfrentamientos en on en.juego_id = jg.id
  where jg.sesion_id = s.id and en.ganador_id = e.id
) j on true
left join lateral (
  select sum(px.puntos) as puntos
  from public.puntos_extra px
  where px.sesion_id = s.id and px.escuadra_id = e.id
) x on true;
