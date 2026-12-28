-- Situação da assinatura de cada usuário. Só o servidor grava; o usuário apenas lê a própria.
create table public.assinaturas (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preapproval_id text not null unique,
  status text not null default 'pending',
  pago_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.assinaturas enable row level security;
revoke all on public.assinaturas from anon, authenticated;
grant select on public.assinaturas to authenticated;
create policy "ler a propria assinatura" on public.assinaturas
  for select to authenticated using (auth.uid() = user_id);
