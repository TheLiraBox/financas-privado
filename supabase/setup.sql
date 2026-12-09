-- Finance Book · estrutura do banco e regras de acesso (rodar uma vez no SQL Editor do Supabase)

create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.tx (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.cfg (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.ai_usage (
  id bigserial primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists ai_usage_user_at on public.ai_usage (user_id, at);

alter table public.members  enable row level security;
alter table public.tx       enable row level security;
alter table public.cfg      enable row level security;
alter table public.ai_usage enable row level security;   -- sem políticas: só o servidor acessa

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = (select auth.uid()))
$$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

drop policy if exists "membro ve a si mesmo" on public.members;
create policy "membro ve a si mesmo" on public.members
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "membros: tx" on public.tx;
create policy "membros: tx" on public.tx
  for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "membros: cfg" on public.cfg;
create policy "membros: cfg" on public.cfg
  for all to authenticated using (public.is_member()) with check (public.is_member());

-- sincronização ao vivo entre os dois celulares
alter publication supabase_realtime add table public.tx, public.cfg;

-- fotos: pasta privada, só membros leem e enviam
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "membros: ler fotos" on storage.objects;
create policy "membros: ler fotos" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and public.is_member());
drop policy if exists "membros: enviar fotos" on storage.objects;
create policy "membros: enviar fotos" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.is_member());
drop policy if exists "membros: apagar fotos" on storage.objects;
create policy "membros: apagar fotos" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.is_member());
