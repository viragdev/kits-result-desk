# KITS Result Desk

**Tagline:** Your marks. One place.  
Personal examination results portal for **B.Tech Computer Science and Engineering (AI & ML), First Year** at **Kavikulguru Institute of Technology and Science (KITS), Ramtek** (RTMNU).

> **Disclaimer:** KITS Result Desk is a student-developed academic portal and is not an officially authorized KITS or RTMNU service.

## Features

- **Private Student Authentication:** Roll number + password authentication with scrypt-hashed passwords and HTTP-only signed session cookies (`POST /api/auth/login`).
- **Independent Examination Records:** Dedicated tabs for **Mid Semester 1** and **Mid Semester 2** (plus admin support for adding future examinations such as End Semester 1/2 and Second Year assessments).
- **Strict Marks Calculation Engine:**
  - `0` is treated as a valid numerical mark (`0/20`), never converted to `Pending`.
  - `PENDING` and `ABSENT` are never converted to `0` and are excluded from numerical bar charts.
  - Official total out of `100` is computed **only** when all 5 subjects have numerical marks; otherwise an available subtotal and status breakdown are shown.
- **Personal Marks Statement & PDF Export:** Print-friendly marks statement (`window.print()`) and direct `.pdf` download (`jspdf`).
- **Protected Admin Console:** Searchable student records, individual mark updates, validated CSV bulk import with duplicate detection and diff preview, import batch history, and immutable audit logs.
- **Interactive Demo Mode:** Isolated fictional sample data (`DEMO001`) for exploring the portal without exposing any real student records.
- **Supabase Ready:** Includes `supabase/migrations/001_schema.sql`, `supabase/migrations/002_rls.sql`, and `supabase/seed-supabase.mjs` for PostgreSQL + Supabase Auth deployments.

## Getting Started (Local Full-Stack)

```bash
npm install
npm run seed
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:3001`

### Seeded Credentials (Development)

- **Student accounts:** Roll number (e.g. `CS26052`) and initial password `Kits@<ROLL_NUMBER>` (e.g. `Kits@CS26052`). Students can change or reset their password after signing in.
- **Admin account:** Username `ADMIN` and password `KitsAdmin@2026` (override via `KITS_ADMIN_PASSWORD` env var).

## Verification

```bash
npm run build
npm run test:verify
```
