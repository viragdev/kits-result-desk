-- KITS Result Desk — Row Level Security Policies
-- Guarantees private student data and strict admin separation.

alter table public.students enable row level security;
alter table public.subjects enable row level security;
alter table public.examinations enable row level security;
alter table public.marks enable row level security;
alter table public.profiles enable row level security;
alter table public.import_batches enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.current_student_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select student_id
  from public.profiles
  where user_id = auth.uid()
  limit 1;
$$;

-- Profiles: users can view only their own profile; admins can view all
create policy "profiles_select_own" on public.profiles
  for select using (user_id = auth.uid() or public.is_admin());

-- Subjects and examinations: authenticated users can read catalog metadata; admins can manage
create policy "subjects_select_authenticated" on public.subjects
  for select using (auth.uid() is not null);

create policy "subjects_admin_all" on public.subjects
  for all using (public.is_admin()) with check (public.is_admin());

create policy "examinations_select_authenticated" on public.examinations
  for select using (auth.uid() is not null);

create policy "examinations_admin_all" on public.examinations
  for all using (public.is_admin()) with check (public.is_admin());

-- Students: a student can read ONLY their own row; admin can read/manage all
create policy "students_select_own_or_admin" on public.students
  for select using (id = public.current_student_id() or public.is_admin());

create policy "students_admin_manage" on public.students
  for all using (public.is_admin()) with check (public.is_admin());

-- Marks: a student can read ONLY their own marks; admin can read/manage all
create policy "marks_select_own_or_admin" on public.marks
  for select using (student_id = public.current_student_id() or public.is_admin());

create policy "marks_admin_manage" on public.marks
  for all using (public.is_admin()) with check (public.is_admin());

-- Import batches & audit logs: admin only
create policy "import_batches_admin_only" on public.import_batches
  for all using (public.is_admin()) with check (public.is_admin());

create policy "audit_logs_admin_only" on public.audit_logs
  for all using (public.is_admin()) with check (public.is_admin());
