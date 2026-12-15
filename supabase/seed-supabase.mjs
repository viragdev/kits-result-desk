/**
 * Server-side Supabase seeding script (run via Node, never expose service_role key to frontend).
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node supabase/seed-supabase.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables first.');
  process.exit(1);
}

const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
  Prefer: 'return=representation',
};

async function rest(pathname, method = 'GET', body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Supabase REST ${method} ${pathname} failed (${res.status}): ${await res.text()}`);
  }
  return res.json();
}

async function createAuthUser(email, password, metadata) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: metadata,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Create auth user ${email} failed: ${text}`);
  }
  return res.json();
}

const csvPath = path.resolve(process.cwd(), 'server', 'data', 'students_seed.csv');
const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
const rows = lines.slice(1).map((line) => line.split(','));

if (rows.length !== 68) {
  throw new Error(`Expected 68 students, found ${rows.length}`);
}

const subjects = await rest('subjects?on_conflict=subject_code', 'POST', [
  { subject_code: 'AA', subject_name: 'Applied Algebra', maximum_marks: 20, display_order: 1 },
  { subject_code: 'BEE', subject_name: 'Basics of Electronics Engineering', maximum_marks: 20, display_order: 2 },
  { subject_code: 'BE', subject_name: 'Biology for Engineers', maximum_marks: 20, display_order: 3 },
  { subject_code: 'CS', subject_name: 'Communication Skills', maximum_marks: 20, display_order: 4 },
  { subject_code: 'PSC', subject_name: 'Problem Solving Using C', maximum_marks: 20, display_order: 5 },
]);

const exams = await rest('examinations?on_conflict=examination_code', 'POST', [
  { examination_code: 'MS1', examination_name: 'Mid Semester 1', academic_year: '2026-27', semester: 'Semester 1', display_order: 1 },
  { examination_code: 'MS2', examination_name: 'Mid Semester 2', academic_year: '2026-27', semester: 'Semester 1', display_order: 2 },
]);

const subjectByCode = new Map(subjects.map((s) => [s.subject_code, s.id]));
const examByCode = new Map(exams.map((e) => [e.examination_code, e.id]));

function parseCell(raw) {
  const val = raw.trim().toUpperCase();
  if (val === 'PENDING') return { status: 'PENDING', marks_obtained: null };
  if (val === 'ABSENT') return { status: 'ABSENT', marks_obtained: null };
  return { status: 'AVAILABLE', marks_obtained: Number.parseInt(val, 10) };
}

for (const cols of rows) {
  const [rollNumber, fullName, ms1Cs, ms1Psc, ms1Aa, ms1Be, ms1Bee, ms2Cs, ms2Psc, ms2Aa, ms2Be, ms2Bee] = cols;
  const [student] = await rest('students?on_conflict=roll_number', 'POST', [
    { roll_number: rollNumber.trim(), full_name: fullName.trim() },
  ]);
  const authUser = await createAuthUser(`${rollNumber.trim().toLowerCase()}@kits.edu.in`, `Kits@${rollNumber.trim()}`, {
    roll_number: rollNumber.trim(),
    full_name: fullName.trim(),
  });
  await rest('profiles', 'POST', [{ user_id: authUser.id, student_id: student.id, role: 'student' }]);

  const markPayloads = [
    ['MS1', 'CS', ms1Cs],
    ['MS1', 'PSC', ms1Psc],
    ['MS1', 'AA', ms1Aa],
    ['MS1', 'BE', ms1Be],
    ['MS1', 'BEE', ms1Bee],
    ['MS2', 'CS', ms2Cs],
    ['MS2', 'PSC', ms2Psc],
    ['MS2', 'AA', ms2Aa],
    ['MS2', 'BE', ms2Be],
    ['MS2', 'BEE', ms2Bee],
  ].map(([examCode, subjectCode, raw]) => ({
    student_id: student.id,
    examination_id: examByCode.get(examCode),
    subject_id: subjectByCode.get(subjectCode),
    ...parseCell(raw),
  }));

  await rest('marks', 'POST', markPayloads);
}

console.log('Supabase seed complete for 68 students.');
