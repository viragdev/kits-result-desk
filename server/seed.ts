import fs from 'node:fs';
import path from 'node:path';
import type { MarkStatus } from '../shared/types';
import { hashPassword } from './auth';
import { getDb, initDb } from './db';

function resolveSeedCsvPath(): string {
  const candidates = [
    process.env.LAMBDA_TASK_ROOT
      ? path.join(process.env.LAMBDA_TASK_ROOT, 'server', 'data', 'students_seed.csv')
      : '',
    path.resolve(process.cwd(), 'server', 'data', 'students_seed.csv'),
    path.resolve('/var/task/server/data/students_seed.csv'),
  ].filter(Boolean);
  if (typeof import.meta.dirname === 'string') {
    candidates.push(path.resolve(import.meta.dirname, 'data', 'students_seed.csv'));
    candidates.push(path.resolve(import.meta.dirname, '..', 'server', 'data', 'students_seed.csv'));
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Seed CSV not found. Checked: ${candidates.join(', ')}`);
}

const SUBJECTS = [
  { code: 'AA', name: 'Applied Algebra', max: 20, order: 1 },
  { code: 'BEE', name: 'Basics of Electronics Engineering', max: 20, order: 2 },
  { code: 'BE', name: 'Biology for Engineers', max: 20, order: 3 },
  { code: 'CS', name: 'Communication Skills', max: 20, order: 4 },
  { code: 'PSC', name: 'Problem Solving Using C', max: 20, order: 5 },
] as const;

const EXAMINATIONS = [
  { code: 'MS1', name: 'Mid Semester 1', academicYear: '2026-27', semester: 'Semester 1', order: 1 },
  { code: 'MS2', name: 'Mid Semester 2', academicYear: '2026-27', semester: 'Semester 1', order: 2 },
] as const;

export function parseMarkCell(raw: string): { status: MarkStatus; marksObtained: number | null } {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed === 'PENDING') {
    return { status: 'PENDING', marksObtained: null };
  }
  if (trimmed === 'ABSENT') {
    return { status: 'ABSENT', marksObtained: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid mark cell value "${raw}"`);
  }
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(num) || num < 0 || num > 20) {
    throw new Error(`Numerical mark "${raw}" out of valid range 0..20`);
  }
  return { status: 'AVAILABLE', marksObtained: num };
}

export function loadValidatedSeedRows(): Array<{
  rollNumber: string;
  studentName: string;
  marks: Record<'MS1' | 'MS2', Record<'CS' | 'PSC' | 'AA' | 'BE' | 'BEE', { status: MarkStatus; marksObtained: number | null }>>;
}> {
  const csvContent = fs.readFileSync(resolveSeedCsvPath(), 'utf8').trim();
  const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const expectedHeader =
    'roll_number,student_name,MS1_CS,MS1_PSC,MS1_AA,MS1_BE,MS1_BEE,MS2_CS,MS2_PSC,MS2_AA,MS2_BE,MS2_BEE';

  if (lines[0]?.trim() !== expectedHeader) {
    throw new Error(`Unexpected CSV header: ${lines[0]}`);
  }

  const dataLines = lines.slice(1);
  if (dataLines.length !== 68) {
    throw new Error(`Expected exactly 68 student rows in seed CSV, found ${dataLines.length}`);
  }

  const seenRollNumbers = new Set<string>();
  const parsed: ReturnType<typeof loadValidatedSeedRows> = [];

  for (let i = 0; i < dataLines.length; i += 1) {
    const cols = dataLines[i]!.split(',');
    if (cols.length !== 12) {
      throw new Error(`Row ${i + 2} expected 12 columns, found ${cols.length}`);
    }

    const rollNumber = cols[0]!.trim();
    const studentName = cols[1]!.trim();

    if (!rollNumber || !studentName) {
      throw new Error(`Row ${i + 2} is missing roll_number or student_name`);
    }
    if (seenRollNumbers.has(rollNumber)) {
      throw new Error(`Duplicate roll_number detected in seed CSV: ${rollNumber}`);
    }
    seenRollNumbers.add(rollNumber);

    parsed.push({
      rollNumber,
      studentName,
      marks: {
        MS1: {
          CS: parseMarkCell(cols[2]!),
          PSC: parseMarkCell(cols[3]!),
          AA: parseMarkCell(cols[4]!),
          BE: parseMarkCell(cols[5]!),
          BEE: parseMarkCell(cols[6]!),
        },
        MS2: {
          CS: parseMarkCell(cols[7]!),
          PSC: parseMarkCell(cols[8]!),
          AA: parseMarkCell(cols[9]!),
          BE: parseMarkCell(cols[10]!),
          BEE: parseMarkCell(cols[11]!),
        },
      },
    });
  }

  return parsed;
}

export async function ensureSeeded(forceReset = false): Promise<{ seeded: boolean; studentCount: number }> {
  await initDb();
  const db = getDb();

  if (forceReset) {
    db.exec(`
      DELETE FROM audit_logs;
      DELETE FROM import_batches;
      DELETE FROM password_resets;
      DELETE FROM marks;
      DELETE FROM profiles;
      DELETE FROM users;
      DELETE FROM students;
      DELETE FROM subjects;
      DELETE FROM examinations;
    `);
  }

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM students').get() as { count: number };
  if (countRow.count > 0 && !forceReset) {
    return { seeded: false, studentCount: countRow.count };
  }

  const rows = loadValidatedSeedRows();

  const insertSubject = db.prepare(
    `INSERT INTO subjects (subject_code, subject_name, maximum_marks, display_order)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(subject_code) DO UPDATE SET
       subject_name = excluded.subject_name,
       maximum_marks = excluded.maximum_marks,
       display_order = excluded.display_order`
  );

  const insertExam = db.prepare(
    `INSERT INTO examinations (examination_code, examination_name, academic_year, semester, display_order)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(examination_code) DO UPDATE SET
       examination_name = excluded.examination_name,
       academic_year = excluded.academic_year,
       semester = excluded.semester,
       display_order = excluded.display_order`
  );

  const insertStudent = db.prepare(
    `INSERT INTO students (roll_number, full_name, programme, institution, university, academic_level)
     VALUES (?, ?, 'B.Tech CSE (AI & ML)', 'KITS Ramtek', 'RTMNU', 'First Year')`
  );

  const insertMark = db.prepare(
    `INSERT INTO marks (student_id, subject_id, examination_id, marks_obtained, status)
     VALUES (?, ?, ?, ?, ?)`
  );

  const insertUser = db.prepare(
    `INSERT INTO users (username, email, password_hash, role, must_change_password)
     VALUES (?, ?, ?, ?, 0)`
  );

  const insertProfile = db.prepare(
    `INSERT INTO profiles (user_id, student_id, role)
     VALUES (?, ?, ?)`
  );

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const s of SUBJECTS) {
      insertSubject.run(s.code, s.name, s.max, s.order);
    }

    for (const e of EXAMINATIONS) {
      insertExam.run(e.code, e.name, e.academicYear, e.semester, e.order);
    }

    const subjectRows = db.prepare('SELECT id, subject_code FROM subjects').all() as Array<{
      id: number;
      subject_code: string;
    }>;
    const subjectIdByCode = new Map(subjectRows.map((r) => [r.subject_code, r.id]));

    const examRows = db.prepare('SELECT id, examination_code FROM examinations').all() as Array<{
      id: number;
      examination_code: string;
    }>;
    const examIdByCode = new Map(examRows.map((r) => [r.examination_code, r.id]));

    for (const row of rows) {
      const studentRes = insertStudent.run(row.rollNumber, row.studentName);
      const studentId = Number(studentRes.lastInsertRowid);

      const userPassword = `Kits@${row.rollNumber}`;
      const userEmail = `${row.rollNumber.toLowerCase()}@kits.edu.in`;
      const userRes = insertUser.run(row.rollNumber, userEmail, hashPassword(userPassword), 'student');
      const userId = Number(userRes.lastInsertRowid);
      insertProfile.run(userId, studentId, 'student');

      for (const examCode of ['MS1', 'MS2'] as const) {
        const examId = examIdByCode.get(examCode);
        if (!examId) throw new Error(`Missing exam id for ${examCode}`);

        for (const subjectCode of ['AA', 'BEE', 'BE', 'CS', 'PSC'] as const) {
          const subjectId = subjectIdByCode.get(subjectCode);
          if (!subjectId) throw new Error(`Missing subject id for ${subjectCode}`);

          const cell = row.marks[examCode][subjectCode];
          insertMark.run(studentId, subjectId, examId, cell.marksObtained, cell.status);
        }
      }
    }

    const adminPassword = process.env.KITS_ADMIN_PASSWORD || 'KitsAdmin@2026';
    const adminRes = insertUser.run('ADMIN', 'admin@kits.edu.in', hashPassword(adminPassword), 'admin');
    const adminUserId = Number(adminRes.lastInsertRowid);
    insertProfile.run(adminUserId, null, 'admin');

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return { seeded: true, studentCount: rows.length };
}

// Run directly via `npm run seed`
const isDirectExecution =
  typeof import.meta.filename === 'string' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isDirectExecution) {
  const force = process.argv.includes('--force');
  ensureSeeded(force).then((result) => {
    console.log(
      result.seeded
        ? `Seeded KITS Result Desk database with ${result.studentCount} students.`
        : `Database already contains ${result.studentCount} students (pass --force to re-seed).`
    );
  });
}
