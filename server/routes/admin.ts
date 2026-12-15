import { Router } from 'express';
import { calculateExamSummary, formatAuditValue } from '../../shared/calculations';
import type {
  AuditLogItem,
  CsvImportPreviewResponse,
  CsvImportPreviewRow,
  ExaminationRecord,
  ImportBatchItem,
  MarkStatus,
  StudentRecord,
  SubjectMarkItem,
  SubjectRecord,
} from '../../shared/types';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from '../auth';
import { getDb } from '../db';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

function parseImportedMark(
  rawValue: string,
  maxMarks: number
): { ok: true; status: MarkStatus; marksObtained: number | null } | { ok: false; error: string } {
  const cleaned = rawValue.trim().toUpperCase();
  if (!cleaned) {
    return { ok: false, error: 'Empty mark value' };
  }
  if (cleaned === 'PENDING') {
    return { ok: true, status: 'PENDING', marksObtained: null };
  }
  if (cleaned === 'ABSENT' || cleaned === 'AB') {
    return { ok: true, status: 'ABSENT', marksObtained: null };
  }
  if (!/^\d+$/.test(cleaned)) {
    return { ok: false, error: `Invalid mark "${rawValue}" (use 0-${maxMarks}, PENDING, or ABSENT)` };
  }
  const num = Number.parseInt(cleaned, 10);
  if (!Number.isInteger(num) || num < 0 || num > maxMarks) {
    return { ok: false, error: `Mark ${num} is outside allowed range 0-${maxMarks}` };
  }
  return { ok: true, status: 'AVAILABLE', marksObtained: num };
}

function buildCsvPreview(
  examinationId: number,
  subjectId: number,
  filename: string,
  csvContent: string
): CsvImportPreviewResponse {
  const db = getDb();

  const examination = db
    .prepare(
      `
      SELECT
        id,
        examination_code AS examinationCode,
        examination_name AS examinationName,
        academic_year AS academicYear,
        semester,
        display_order AS displayOrder
      FROM examinations
      WHERE id = ?
      `
    )
    .get(examinationId) as ExaminationRecord | undefined;

  if (!examination) {
    throw new Error('Selected examination does not exist.');
  }

  const subject = db
    .prepare(
      `
      SELECT
        id,
        subject_code AS subjectCode,
        subject_name AS subjectName,
        maximum_marks AS maximumMarks,
        display_order AS displayOrder
      FROM subjects
      WHERE id = ?
      `
    )
    .get(subjectId) as SubjectRecord | undefined;

  if (!subject) {
    throw new Error('Selected subject does not exist.');
  }

  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one student record.');
  }

  const headers = lines[0]!.split(',').map((h) => h.trim().toLowerCase());
  const rollIndex = headers.findIndex((h) => h === 'roll_number' || h === 'roll' || h === 'rollno');
  if (rollIndex === -1) {
    throw new Error('CSV header must include a "roll_number" column.');
  }

  let markColIndex = headers.findIndex(
    (h) =>
      h === subject.subjectCode.toLowerCase() ||
      h === `${examination.examinationCode.toLowerCase()}_${subject.subjectCode.toLowerCase()}` ||
      h === 'marks' ||
      h === 'mark' ||
      h === 'score' ||
      h === 'value'
  );
  if (markColIndex === -1 && headers.length === 2) {
    markColIndex = rollIndex === 0 ? 1 : 0;
  }
  if (markColIndex === -1) {
    throw new Error(
      `CSV header must contain a column named "${subject.subjectCode}", "${examination.examinationCode}_${subject.subjectCode}", or "marks".`
    );
  }

  const allStudents = db
    .prepare('SELECT id, roll_number, full_name FROM students')
    .all() as Array<{ id: number; roll_number: string; full_name: string }>;
  const studentByRoll = new Map(allStudents.map((s) => [s.roll_number.toUpperCase(), s]));

  const existingMarksRows = db
    .prepare('SELECT student_id, marks_obtained, status FROM marks WHERE examination_id = ? AND subject_id = ?')
    .all(examination.id, subject.id) as Array<{
    student_id: number;
    marks_obtained: number | null;
    status: MarkStatus;
  }>;
  const existingByStudentId = new Map(existingMarksRows.map((m) => [m.student_id, m]));

  const rollCounts = new Map<string, number>();
  const rawRows = lines.slice(1).map((line, idx) => {
    const cols = line.split(',');
    const roll = (cols[rollIndex] ?? '').trim().toUpperCase();
    const rawMark = (cols[markColIndex] ?? '').trim();
    if (roll) {
      rollCounts.set(roll, (rollCounts.get(roll) ?? 0) + 1);
    }
    return { rowNumber: idx + 2, roll, rawMark };
  });

  const duplicateRollNumbers = Array.from(rollCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([roll]) => roll);
  const duplicateSet = new Set(duplicateRollNumbers);

  const previewRows: CsvImportPreviewRow[] = [];
  let validUpdates = 0;
  let unchangedCount = 0;
  let errorCount = 0;

  for (const item of rawRows) {
    if (!item.roll) {
      errorCount += 1;
      previewRows.push({
        rowNumber: item.rowNumber,
        rollNumber: '',
        studentName: null,
        rawValue: item.rawMark,
        parsedStatus: null,
        parsedMarks: null,
        previousStatus: null,
        previousMarks: null,
        action: 'ERROR',
        errorMessage: 'Missing roll number',
      });
      continue;
    }

    const student = studentByRoll.get(item.roll);
    if (!student) {
      errorCount += 1;
      previewRows.push({
        rowNumber: item.rowNumber,
        rollNumber: item.roll,
        studentName: null,
        rawValue: item.rawMark,
        parsedStatus: null,
        parsedMarks: null,
        previousStatus: null,
        previousMarks: null,
        action: 'ERROR',
        errorMessage: `Unknown roll number "${item.roll}"`,
      });
      continue;
    }

    const existing = existingByStudentId.get(student.id);
    const prevStatus: MarkStatus = existing?.status ?? 'PENDING';
    const prevMarks: number | null = prevStatus === 'AVAILABLE' ? (existing?.marks_obtained ?? null) : null;

    if (duplicateSet.has(item.roll)) {
      errorCount += 1;
      previewRows.push({
        rowNumber: item.rowNumber,
        rollNumber: item.roll,
        studentName: student.full_name,
        rawValue: item.rawMark,
        parsedStatus: null,
        parsedMarks: null,
        previousStatus: prevStatus,
        previousMarks: prevMarks,
        action: 'ERROR',
        errorMessage: `Duplicate roll number "${item.roll}" in CSV`,
      });
      continue;
    }

    const parsed = parseImportedMark(item.rawMark, subject.maximumMarks);
    if (!parsed.ok) {
      errorCount += 1;
      previewRows.push({
        rowNumber: item.rowNumber,
        rollNumber: item.roll,
        studentName: student.full_name,
        rawValue: item.rawMark,
        parsedStatus: null,
        parsedMarks: null,
        previousStatus: prevStatus,
        previousMarks: prevMarks,
        action: 'ERROR',
        errorMessage: parsed.error,
      });
      continue;
    }

    const isSame = prevStatus === parsed.status && prevMarks === parsed.marksObtained;
    if (isSame) {
      unchangedCount += 1;
      previewRows.push({
        rowNumber: item.rowNumber,
        rollNumber: item.roll,
        studentName: student.full_name,
        rawValue: item.rawMark,
        parsedStatus: parsed.status,
        parsedMarks: parsed.marksObtained,
        previousStatus: prevStatus,
        previousMarks: prevMarks,
        action: 'UNCHANGED',
        errorMessage: null,
      });
    } else {
      validUpdates += 1;
      previewRows.push({
        rowNumber: item.rowNumber,
        rollNumber: item.roll,
        studentName: student.full_name,
        rawValue: item.rawMark,
        parsedStatus: parsed.status,
        parsedMarks: parsed.marksObtained,
        previousStatus: prevStatus,
        previousMarks: prevMarks,
        action: 'UPDATE',
        errorMessage: null,
      });
    }
  }

  return {
    examination,
    subject,
    filename,
    totalRows: rawRows.length,
    validUpdates,
    unchangedCount,
    errorCount,
    duplicateRollNumbers,
    rows: previewRows,
  };
}

adminRouter.get('/metadata', (_req, res) => {
  const db = getDb();
  const examinations = db
    .prepare(
      `
      SELECT
        id,
        examination_code AS examinationCode,
        examination_name AS examinationName,
        academic_year AS academicYear,
        semester,
        display_order AS displayOrder
      FROM examinations
      ORDER BY display_order ASC, id ASC
      `
    )
    .all() as unknown as ExaminationRecord[];

  const subjects = db
    .prepare(
      `
      SELECT
        id,
        subject_code AS subjectCode,
        subject_name AS subjectName,
        maximum_marks AS maximumMarks,
        display_order AS displayOrder
      FROM subjects
      ORDER BY display_order ASC, id ASC
      `
    )
    .all() as unknown as SubjectRecord[];

  const stats = db
    .prepare(
      `
      SELECT
        (SELECT COUNT(*) FROM students) AS totalStudents,
        (SELECT COUNT(*) FROM marks WHERE status = 'AVAILABLE') AS availableEntries,
        (SELECT COUNT(*) FROM marks WHERE status = 'PENDING') AS pendingEntries,
        (SELECT COUNT(*) FROM marks WHERE status = 'ABSENT') AS absentEntries,
        (SELECT COUNT(*) FROM audit_logs) AS totalAuditLogs
      `
    )
    .get() as {
    totalStudents: number;
    availableEntries: number;
    pendingEntries: number;
    absentEntries: number;
    totalAuditLogs: number;
  };

  res.json({ examinations, subjects, stats });
});

adminRouter.get('/students', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toUpperCase() : '';
  const examIdParam = typeof req.query.examId === 'string' ? Number.parseInt(req.query.examId, 10) : NaN;
  const db = getDb();

  const exam = !Number.isNaN(examIdParam)
    ? (db
        .prepare(
          `SELECT id, examination_code AS examinationCode, examination_name AS examinationName, academic_year AS academicYear, semester, display_order AS displayOrder FROM examinations WHERE id = ?`
        )
        .get(examIdParam) as ExaminationRecord | undefined)
    : (db
        .prepare(
          `SELECT id, examination_code AS examinationCode, examination_name AS examinationName, academic_year AS academicYear, semester, display_order AS displayOrder FROM examinations ORDER BY display_order ASC LIMIT 1`
        )
        .get() as ExaminationRecord | undefined);

  const students = search
    ? (db
        .prepare(
          `
          SELECT
            id,
            roll_number AS rollNumber,
            full_name AS fullName,
            programme,
            institution,
            university,
            academic_level AS academicLevel,
            created_at AS createdAt
          FROM students
          WHERE UPPER(roll_number) LIKE ? OR UPPER(full_name) LIKE ?
          ORDER BY roll_number ASC
          `
        )
        .all(`%${search}%`, `%${search}%`) as unknown as StudentRecord[])
    : (db
        .prepare(
          `
          SELECT
            id,
            roll_number AS rollNumber,
            full_name AS fullName,
            programme,
            institution,
            university,
            academic_level AS academicLevel,
            created_at AS createdAt
          FROM students
          ORDER BY roll_number ASC
          `
        )
        .all() as unknown as StudentRecord[]);

  const subjects = db
    .prepare(
      `SELECT id, subject_code AS subjectCode, subject_name AS subjectName, maximum_marks AS maximumMarks, display_order AS displayOrder FROM subjects ORDER BY display_order ASC, id ASC`
    )
    .all() as unknown as SubjectRecord[];

  const marksRows = exam
    ? (db
        .prepare(
          `
          SELECT student_id, subject_id, marks_obtained, status, updated_at
          FROM marks
          WHERE examination_id = ?
          `
        )
        .all(exam.id) as Array<{
        student_id: number;
        subject_id: number;
        marks_obtained: number | null;
        status: MarkStatus;
        updated_at: string;
      }>)
    : [];

  const marksMap = new Map<string, { marksObtained: number | null; status: MarkStatus; updatedAt: string }>();
  for (const m of marksRows) {
    marksMap.set(`${m.student_id}:${m.subject_id}`, {
      marksObtained: m.marks_obtained,
      status: m.status,
      updatedAt: m.updated_at,
    });
  }

  const records = students.map((student) => {
    const marks: SubjectMarkItem[] = subjects.map((sub) => {
      const entry = marksMap.get(`${student.id}:${sub.id}`);
      const status: MarkStatus = entry?.status ?? 'PENDING';
      return {
        subjectId: sub.id,
        subjectCode: sub.subjectCode,
        subjectName: sub.subjectName,
        maximumMarks: sub.maximumMarks,
        marksObtained: status === 'AVAILABLE' ? (entry?.marksObtained ?? null) : null,
        status,
        updatedAt: entry?.updatedAt ?? null,
      };
    });

    return {
      student,
      marks,
      summary: calculateExamSummary(marks),
    };
  });

  res.json({ examination: exam ?? null, subjects, records });
});

adminRouter.patch('/marks', (req: AuthenticatedRequest, res) => {
  const { studentId, examinationId, subjectId, status, marksObtained, note } = (req.body || {}) as {
    studentId?: number;
    examinationId?: number;
    subjectId?: number;
    status?: MarkStatus;
    marksObtained?: number | null;
    note?: string;
  };

  if (!studentId || !examinationId || !subjectId || !status) {
    res.status(400).json({ error: 'studentId, examinationId, subjectId, and status are required.' });
    return;
  }

  if (!['AVAILABLE', 'PENDING', 'ABSENT'].includes(status)) {
    res.status(400).json({ error: 'Invalid mark status.' });
    return;
  }

  const db = getDb();
  const subject = db
    .prepare('SELECT id, maximum_marks FROM subjects WHERE id = ?')
    .get(subjectId) as { id: number; maximum_marks: number } | undefined;

  if (!subject) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }

  let normalizedMark: number | null = null;
  if (status === 'AVAILABLE') {
    if (
      typeof marksObtained !== 'number' ||
      !Number.isInteger(marksObtained) ||
      marksObtained < 0 ||
      marksObtained > subject.maximum_marks
    ) {
      res.status(400).json({ error: `Marks must be an integer between 0 and ${subject.maximum_marks}.` });
      return;
    }
    normalizedMark = marksObtained;
  }

  const existing = db
    .prepare(
      `SELECT id, marks_obtained, status FROM marks WHERE student_id = ? AND examination_id = ? AND subject_id = ?`
    )
    .get(studentId, examinationId, subjectId) as
    | { id: number; marks_obtained: number | null; status: MarkStatus }
    | undefined;

  const prevValue = existing ? formatAuditValue(existing.status, existing.marks_obtained) : 'PENDING';
  const newValue = formatAuditValue(status, normalizedMark);

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `
      INSERT INTO marks (student_id, subject_id, examination_id, marks_obtained, status, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, subject_id, examination_id) DO UPDATE SET
        marks_obtained = excluded.marks_obtained,
        status = excluded.status,
        updated_at = datetime('now')
      `
    ).run(studentId, subjectId, examinationId, normalizedMark, status);

    db.prepare(
      `
      INSERT INTO audit_logs (admin_id, student_id, examination_id, subject_id, previous_value, new_value, action_type, note)
      VALUES (?, ?, ?, ?, ?, ?, 'MANUAL_UPDATE', ?)
      `
    ).run(req.authUser!.id, studentId, examinationId, subjectId, prevValue, newValue, note?.trim() || null);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.json({ ok: true, previousValue: prevValue, newValue });
});

adminRouter.post('/import/preview', (req, res) => {
  const { examinationId, subjectId, filename, csvContent } = (req.body || {}) as {
    examinationId?: number;
    subjectId?: number;
    filename?: string;
    csvContent?: string;
  };

  if (!examinationId || !subjectId || !csvContent) {
    res.status(400).json({ error: 'Examination, subject, and CSV content are required.' });
    return;
  }

  try {
    const preview = buildCsvPreview(examinationId, subjectId, filename || 'upload.csv', csvContent);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to parse CSV file.' });
  }
});

adminRouter.post('/import/commit', (req: AuthenticatedRequest, res) => {
  const { examinationId, subjectId, filename, csvContent, confirm } = (req.body || {}) as {
    examinationId?: number;
    subjectId?: number;
    filename?: string;
    csvContent?: string;
    confirm?: boolean;
  };

  if (!confirm) {
    res.status(400).json({ error: 'Explicit admin confirmation is required before committing CSV changes.' });
    return;
  }

  if (!examinationId || !subjectId || !csvContent) {
    res.status(400).json({ error: 'Examination, subject, and CSV content are required.' });
    return;
  }

  let preview: CsvImportPreviewResponse;
  try {
    preview = buildCsvPreview(examinationId, subjectId, filename || 'upload.csv', csvContent);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to parse CSV file.' });
    return;
  }

  if (preview.errorCount > 0 || preview.duplicateRollNumbers.length > 0) {
    res.status(400).json({
      error: `Cannot import CSV with ${preview.errorCount} validation error(s). Resolve errors and preview again.`,
    });
    return;
  }

  const db = getDb();
  const studentRows = db.prepare('SELECT id, roll_number FROM students').all() as Array<{
    id: number;
    roll_number: string;
  }>;
  const studentIdByRoll = new Map(studentRows.map((s) => [s.roll_number.toUpperCase(), s.id]));

  const updates = preview.rows.filter((r) => r.action === 'UPDATE');

  db.exec('BEGIN IMMEDIATE;');
  try {
    const batchRes = db
      .prepare(
        `
        INSERT INTO import_batches (admin_id, examination_id, subject_id, filename, total_rows, updated_count, skipped_count)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `
      )
      .run(
        req.authUser!.id,
        preview.examination.id,
        preview.subject.id,
        preview.filename,
        preview.totalRows,
        updates.length,
        preview.unchangedCount
      );

    const batchId = Number(batchRes.lastInsertRowid);

    const upsertMark = db.prepare(
      `
      INSERT INTO marks (student_id, subject_id, examination_id, marks_obtained, status, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, subject_id, examination_id) DO UPDATE SET
        marks_obtained = excluded.marks_obtained,
        status = excluded.status,
        updated_at = datetime('now')
      `
    );

    const insertAudit = db.prepare(
      `
      INSERT INTO audit_logs (admin_id, batch_id, student_id, examination_id, subject_id, previous_value, new_value, action_type, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'CSV_IMPORT', ?)
      `
    );

    for (const row of updates) {
      const studentId = studentIdByRoll.get(row.rollNumber.toUpperCase());
      if (!studentId || !row.parsedStatus) continue;

      upsertMark.run(studentId, preview.subject.id, preview.examination.id, row.parsedMarks, row.parsedStatus);

      const prevValue = formatAuditValue(row.previousStatus ?? 'PENDING', row.previousMarks);
      const newValue = formatAuditValue(row.parsedStatus, row.parsedMarks);

      insertAudit.run(
        req.authUser!.id,
        batchId,
        studentId,
        preview.examination.id,
        preview.subject.id,
        prevValue,
        newValue,
        `CSV import (${preview.filename})`
      );
    }

    db.exec('COMMIT;');

    res.json({
      ok: true,
      batchId,
      updatedCount: updates.length,
      unchangedCount: preview.unchangedCount,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

adminRouter.get('/imports', (_req, res) => {
  const db = getDb();
  const imports = db
    .prepare(
      `
      SELECT
        ib.id,
        u.username AS adminUsername,
        e.examination_name AS examinationName,
        sub.subject_code AS subjectCode,
        sub.subject_name AS subjectName,
        ib.filename,
        ib.total_rows AS totalRows,
        ib.updated_count AS updatedCount,
        ib.skipped_count AS skippedCount,
        ib.created_at AS createdAt
      FROM import_batches ib
      JOIN users u ON u.id = ib.admin_id
      JOIN examinations e ON e.id = ib.examination_id
      JOIN subjects sub ON sub.id = ib.subject_id
      ORDER BY ib.id DESC
      LIMIT 50
      `
    )
    .all() as unknown as ImportBatchItem[];

  res.json({ imports });
});

adminRouter.get('/audit-logs', (_req, res) => {
  const db = getDb();
  const logs = db
    .prepare(
      `
      SELECT
        al.id,
        u.username AS adminUsername,
        s.roll_number AS studentRollNumber,
        s.full_name AS studentName,
        e.examination_name AS examinationName,
        sub.subject_code AS subjectCode,
        sub.subject_name AS subjectName,
        al.previous_value AS previousValue,
        al.new_value AS newValue,
        al.action_type AS actionType,
        al.note,
        al.created_at AS createdAt
      FROM audit_logs al
      JOIN users u ON u.id = al.admin_id
      JOIN students s ON s.id = al.student_id
      JOIN examinations e ON e.id = al.examination_id
      JOIN subjects sub ON sub.id = al.subject_id
      ORDER BY al.id DESC
      LIMIT 100
      `
    )
    .all() as unknown as AuditLogItem[];

  res.json({ logs });
});

adminRouter.post('/examinations', (req, res) => {
  const { examinationCode, examinationName, academicYear, semester } = (req.body || {}) as {
    examinationCode?: string;
    examinationName?: string;
    academicYear?: string;
    semester?: string;
  };

  if (!examinationCode?.trim() || !examinationName?.trim()) {
    res.status(400).json({ error: 'Examination code and name are required.' });
    return;
  }

  const db = getDb();
  const code = examinationCode.trim().toUpperCase();
  const existing = db.prepare('SELECT id FROM examinations WHERE UPPER(examination_code) = ?').get(code);
  if (existing) {
    res.status(409).json({ error: `Examination code "${code}" already exists.` });
    return;
  }

  const maxOrder = (db.prepare('SELECT COALESCE(MAX(display_order), 0) AS m FROM examinations').get() as { m: number })
    .m;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const examRes = db
      .prepare(
        `
        INSERT INTO examinations (examination_code, examination_name, academic_year, semester, display_order)
        VALUES (?, ?, ?, ?, ?)
        `
      )
      .run(
        code,
        examinationName.trim(),
        academicYear?.trim() || '2026-27',
        semester?.trim() || 'Semester 1',
        maxOrder + 1
      );
    const examId = Number(examRes.lastInsertRowid);

    // Initialize PENDING entries for all existing students and subjects
    db.prepare(
      `
      INSERT INTO marks (student_id, subject_id, examination_id, marks_obtained, status)
      SELECT s.id, sub.id, ?, NULL, 'PENDING'
      FROM students s
      CROSS JOIN subjects sub
      `
    ).run(examId);

    db.exec('COMMIT;');
    res.status(201).json({ ok: true, id: examId });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

adminRouter.post('/subjects', (req, res) => {
  const { subjectCode, subjectName, maximumMarks } = (req.body || {}) as {
    subjectCode?: string;
    subjectName?: string;
    maximumMarks?: number;
  };

  if (!subjectCode?.trim() || !subjectName?.trim()) {
    res.status(400).json({ error: 'Subject code and name are required.' });
    return;
  }

  const maxMarks = typeof maximumMarks === 'number' && maximumMarks > 0 ? Math.floor(maximumMarks) : 20;
  const db = getDb();
  const code = subjectCode.trim().toUpperCase();
  const existing = db.prepare('SELECT id FROM subjects WHERE UPPER(subject_code) = ?').get(code);
  if (existing) {
    res.status(409).json({ error: `Subject code "${code}" already exists.` });
    return;
  }

  const maxOrder = (db.prepare('SELECT COALESCE(MAX(display_order), 0) AS m FROM subjects').get() as { m: number }).m;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const subRes = db
      .prepare(
        `
        INSERT INTO subjects (subject_code, subject_name, maximum_marks, display_order)
        VALUES (?, ?, ?, ?)
        `
      )
      .run(code, subjectName.trim(), maxMarks, maxOrder + 1);
    const subjectId = Number(subRes.lastInsertRowid);

    db.prepare(
      `
      INSERT INTO marks (student_id, subject_id, examination_id, marks_obtained, status)
      SELECT s.id, ?, e.id, NULL, 'PENDING'
      FROM students s
      CROSS JOIN examinations e
      `
    ).run(subjectId);

    db.exec('COMMIT;');
    res.status(201).json({ ok: true, id: subjectId });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});
