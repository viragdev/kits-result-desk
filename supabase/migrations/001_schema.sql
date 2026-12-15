-- KITS Result Desk — Supabase PostgreSQL Schema
-- Supports First Year B.Tech CSE (AI & ML) and future semesters/examinations/subjects

create extension if not exists "pgcrypto";

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  roll_number text not null unique,
  full_name text not null,
  programme text not null default 'B.Tech CSE (AI & ML)',
  institution text not null default 'KITS Ramtek',
  university text not null default 'RTMNU',
  academic_level text not null default 'First Year',
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null unique,
  subject_name text not null,
  maximum_marks integer not null check (maximum_marks > 0),
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  examination_code text not null unique,
  examination_name text not null,
  academic_year text not null default '2026-27',
  semester text not null default 'Semester 1',
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.marks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  examination_id uuid not null references public.examinations(id) on delete cascade,
  marks_obtained integer null,
  status text not null check (status in ('AVAILABLE', 'PENDING', 'ABSENT')),
  updated_at timestamptz not null default now(),
  constraint marks_student_subject_exam_unique unique (student_id, subject_id, examination_id),
  constraint marks_value_status_check check (
    (status = 'AVAILABLE' and marks_obtained is not null and marks_obtained >= 0 and marks_obtained <= 20)
    or
    (status in ('PENDING', 'ABSENT') and marks_obtained is null)
  )
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  student_id uuid null references public.students(id) on delete set null,
  role text not null check (role in ('student', 'admin')) default 'student',
  created_at timestamptz not null default now()
);

create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id),
  examination_id uuid not null references public.examinations(id),
  subject_id uuid not null references public.subjects(id),
  filename text not null,
  total_rows integer not null,
  updated_count integer not null,
  skipped_count integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id),
  batch_id uuid null references public.import_batches(id) on delete set null,
  student_id uuid not null references public.students(id) on delete cascade,
  examination_id uuid not null references public.examinations(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  previous_value text not null,
  new_value text not null,
  note text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_marks_student_exam on public.marks(student_id, examination_id);
create index if not exists idx_profiles_user_id on public.profiles(user_id);
create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
