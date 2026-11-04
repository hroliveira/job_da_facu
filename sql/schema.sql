-- ============================================================
-- Academic Work Manager — Schema SQL Consolidado e Idempotente
-- Execute este arquivo no SQL Editor do Supabase
-- Pode ser executado em bancos novos ou já existentes com segurança.
-- ============================================================

-- Habilitar extensão de UUID
create extension if not exists "pgcrypto";

-- ============================================================
-- 1. TABELA: profiles (Roles e Perfis dos Usuários)
-- ============================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  avatar_url  text,
  role        text not null default 'aluno' check (role in ('admin', 'academico', 'aluno', 'secretaria')),
  created_at  timestamptz not null default now()
);

-- Garantir colunas essenciais caso a tabela profiles já existisse com outro formato
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'aluno';

alter table public.profiles enable row level security;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (auth.role() = 'authenticated');

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update using (auth.uid() = id);

-- ============================================================
-- TRIGGER: Criar profile automaticamente no signup do usuário
-- ============================================================
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, avatar_url, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    new.raw_user_meta_data->>'avatar_url',
    case 
      when (select count(*) from public.profiles) = 0 then 'admin'
      else 'aluno'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- 2. TABELA: students
-- ============================================================
create table if not exists public.students (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  name                text not null,
  email               text,
  phone               text,
  course              text,
  institution         text,
  ava_login           text,
  ava_password        text,
  professor_regente   text,
  professor_mediador  text,
  notes               text,
  created_at          timestamptz not null default now()
);

-- Garantir colunas adicionais para faculdade principal
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS ava_login         text;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS ava_password      text;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS professor_regente  text;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS professor_mediador text;

alter table public.students enable row level security;

drop policy if exists "students_select" on public.students;
create policy "students_select" on public.students
  for select using (auth.uid() = user_id);

drop policy if exists "students_insert" on public.students;
create policy "students_insert" on public.students
  for insert with check (auth.uid() = user_id);

drop policy if exists "students_update" on public.students;
create policy "students_update" on public.students
  for update using (auth.uid() = user_id);

drop policy if exists "students_delete" on public.students;
create policy "students_delete" on public.students
  for delete using (auth.uid() = user_id);

-- ============================================================
-- 3. TABELA: student_institutions (Múltiplas faculdades por aluno)
-- ============================================================
create table if not exists public.student_institutions (
  id                  uuid primary key default gen_random_uuid(),
  student_id          uuid not null references public.students(id) on delete cascade,
  institution_name    text not null,
  course              text,
  ava_login           text,
  ava_password        text,
  professor_regente   text,
  professor_mediador  text,
  created_at          timestamptz not null default now()
);

alter table public.student_institutions enable row level security;

drop policy if exists "student_institutions_select" on public.student_institutions;
create policy "student_institutions_select" on public.student_institutions
  for select using (
    exists (select 1 from public.students s
            where s.id = student_institutions.student_id
              and s.user_id = auth.uid())
  );

drop policy if exists "student_institutions_insert" on public.student_institutions;
create policy "student_institutions_insert" on public.student_institutions
  for insert with check (
    exists (select 1 from public.students s
            where s.id = student_institutions.student_id
              and s.user_id = auth.uid())
  );

drop policy if exists "student_institutions_update" on public.student_institutions;
create policy "student_institutions_update" on public.student_institutions
  for update using (
    exists (select 1 from public.students s
            where s.id = student_institutions.student_id
              and s.user_id = auth.uid())
  );

drop policy if exists "student_institutions_delete" on public.student_institutions;
create policy "student_institutions_delete" on public.student_institutions
  for delete using (
    exists (select 1 from public.students s
            where s.id = student_institutions.student_id
              and s.user_id = auth.uid())
  );

-- ============================================================
-- 4. TABELA: works (Trabalhos Acadêmicos e Kanban)
-- ============================================================
create table if not exists public.works (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  student_id     uuid references public.students(id) on delete set null,
  title          text not null,
  subject        text,
  type           text default 'essay',
  description    text,
  delivery_date  date,
  status         text not null default 'pending'
                   check (status in ('pending','in_progress','review','delivered','cancelled')),
  price          numeric(10,2) default 0,
  fee_percentage numeric(5,2) not null default 10.00,
  fee_10_paid    boolean not null default false,
  academic_id    uuid references auth.users(id) on delete set null,
  archived       boolean not null default false,
  observations   text,
  created_at     timestamptz not null default now()
);

-- Garantir colunas caso a tabela works já existisse
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS fee_percentage numeric(5,2) DEFAULT 10.00;
UPDATE public.works SET fee_percentage = 10.00 WHERE fee_percentage IS NULL;
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS fee_10_paid boolean NOT NULL DEFAULT false;
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS academic_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.works ADD COLUMN IF NOT EXISTS observations text;

alter table public.works enable row level security;

drop policy if exists "works_select" on public.works;
create policy "works_select" on public.works
  for select using (auth.uid() = user_id);

drop policy if exists "works_insert" on public.works;
create policy "works_insert" on public.works
  for insert with check (auth.uid() = user_id);

drop policy if exists "works_update" on public.works;
create policy "works_update" on public.works
  for update using (auth.uid() = user_id);

drop policy if exists "works_delete" on public.works;
create policy "works_delete" on public.works
  for delete using (auth.uid() = user_id);

-- ============================================================
-- 5. TABELA: payments (Pagamentos)
-- ============================================================
create table if not exists public.payments (
  id              uuid primary key default gen_random_uuid(),
  work_id         uuid not null references public.works(id) on delete cascade,
  amount          numeric(10,2) not null default 0,
  payment_method  text default 'pix',
  status          text not null default 'pending'
                    check (status in ('pending','partial','paid')),
  payment_date    date,
  created_at      timestamptz not null default now()
);

alter table public.payments enable row level security;

drop policy if exists "payments_select" on public.payments;
create policy "payments_select" on public.payments
  for select using (
    exists (
      select 1 from public.works w
      where w.id = payments.work_id
        and w.user_id = auth.uid()
    )
  );

drop policy if exists "payments_insert" on public.payments;
create policy "payments_insert" on public.payments
  for insert with check (
    exists (
      select 1 from public.works w
      where w.id = payments.work_id
        and w.user_id = auth.uid()
    )
  );

drop policy if exists "payments_update" on public.payments;
create policy "payments_update" on public.payments
  for update using (
    exists (
      select 1 from public.works w
      where w.id = payments.work_id
        and w.user_id = auth.uid()
    )
  );

drop policy if exists "payments_delete" on public.payments;
create policy "payments_delete" on public.payments
  for delete using (
    exists (
      select 1 from public.works w
      where w.id = payments.work_id
        and w.user_id = auth.uid()
    )
  );

-- ============================================================
-- 6. TABELA: files (Anexos de Trabalhos)
-- ============================================================
create table if not exists public.files (
  id          uuid primary key default gen_random_uuid(),
  work_id     uuid not null references public.works(id) on delete cascade,
  file_name   text not null,
  file_path   text not null,
  uploaded_at timestamptz not null default now()
);

alter table public.files enable row level security;

drop policy if exists "files_select" on public.files;
create policy "files_select" on public.files
  for select using (
    exists (
      select 1 from public.works w
      where w.id = files.work_id
        and w.user_id = auth.uid()
    )
  );

drop policy if exists "files_insert" on public.files;
create policy "files_insert" on public.files
  for insert with check (
    exists (
      select 1 from public.works w
      where w.id = files.work_id
        and w.user_id = auth.uid()
    )
  );

drop policy if exists "files_delete" on public.files;
create policy "files_delete" on public.files
  for delete using (
    exists (
      select 1 from public.works w
      where w.id = files.work_id
        and w.user_id = auth.uid()
    )
  );

-- ============================================================
-- 7. TABELA: system_settings (Configurações Globais do Sistema)
-- ============================================================
create table if not exists public.system_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null
);

-- Garantir permissões aos papéis do Supabase
GRANT ALL ON TABLE public.system_settings TO authenticated, service_role;
GRANT SELECT ON TABLE public.system_settings TO anon;

alter table public.system_settings enable row level security;

drop policy if exists "system_settings_select" on public.system_settings;
create policy "system_settings_select" on public.system_settings
  for select using (auth.role() = 'authenticated');

drop policy if exists "system_settings_insert" on public.system_settings;
create policy "system_settings_insert" on public.system_settings
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "system_settings_update" on public.system_settings;
create policy "system_settings_update" on public.system_settings
  for update using (auth.role() = 'authenticated');

-- Valor padrão inicial da taxa de secretaria: 10%
insert into public.system_settings (key, value, description)
values ('secretary_fee_percentage', '10'::jsonb, 'Porcentagem padrão da comissão da secretaria sobre os trabalhos')
on conflict (key) do nothing;

-- Recarrega o cache do PostgREST imediatamente no Supabase
NOTIFY pgrst, 'reload schema';

-- ============================================================
-- 8. ÍNDICES DE PERFORMANCE
-- ============================================================
create index if not exists idx_students_user_id on public.students(user_id);
create index if not exists idx_student_institutions_student_id on public.student_institutions(student_id);
create index if not exists idx_works_user_id on public.works(user_id);
create index if not exists idx_works_student_id on public.works(student_id);
create index if not exists idx_works_status on public.works(status);
create index if not exists idx_works_delivery_date on public.works(delivery_date);
create index if not exists idx_works_academic_id on public.works(academic_id);
create index if not exists idx_works_archived on public.works(archived);
create index if not exists idx_works_fee_10_paid on public.works(fee_10_paid);
create index if not exists idx_works_fee_percentage on public.works(fee_percentage);
create index if not exists idx_payments_work_id on public.payments(work_id);
create index if not exists idx_files_work_id on public.files(work_id);
