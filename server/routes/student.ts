import { Router } from 'express';
import { calculateExamSummary } from '../../shared/calculations';
import type {
  ExaminationRecord,
  MarkStatus,
  StudentExamResult,
  StudentRecord,
  SubjectMarkItem,
  SubjectRecord,
} from '../../shared/types';
import { requireAuth, requireStudent, type AuthenticatedRequest } from '../auth';
import { getDb } from '../db';

export const studentRouter = Router();

studentRouter.use(requireAuth, requireStudent);

studentRouter.get('/examinations', (_req, res) => {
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

  res.json({ examinations, subjects });
});

studentRouter.get('/results', (req: AuthenticatedRequest, res) => {
  const studentId = req.authUser!.studentId!;
  const examCodeParam = typeof req.query.examCode === 'string' ? req.query.examCode.trim() : '';
  const examIdParam = typeof req.query.examId === 'string' ? Number.parseInt(req.query.examId, 10) : NaN;

  const db = getDb();

  const student = db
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
      WHERE id = ?
      `
    )
    .get(studentId) as StudentRecord | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student record not found.' });
    return;
  }

  let examination: ExaminationRecord | undefined;
  if (!Number.isNaN(examIdParam)) {
    examination = db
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
      .get(examIdParam) as ExaminationRecord | undefined;
  } else if (examCodeParam) {
    examination = db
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
        WHERE UPPER(examination_code) = ?
        `
      )
      .get(examCodeParam.toUpperCase()) as ExaminationRecord | undefined;
  } else {
    examination = db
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
        LIMIT 1
        `
      )
      .get() as ExaminationRecord | undefined;
  }

  if (!examination) {
    res.status(404).json({ error: 'Requested examination was not found.' });
    return;
  }

  // Strictly filter by the authenticated studentId and the single selected examinationId
  const rows = db
    .prepare(
      `
      SELECT
        sub.id AS subjectId,
        sub.subject_code AS subjectCode,
        sub.subject_name AS subjectName,
        sub.maximum_marks AS maximumMarks,
        m.marks_obtained AS marksObtained,
        COALESCE(m.status, 'PENDING') AS status,
        m.updated_at AS updatedAt
      FROM subjects sub
      LEFT JOIN marks m
        ON m.subject_id = sub.id
        AND m.student_id = ?
        AND m.examination_id = ?
      ORDER BY sub.display_order ASC, sub.id ASC
      `
    )
    .all(studentId, examination.id) as Array<{
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    maximumMarks: number;
    marksObtained: number | null;
    status: MarkStatus;
    updatedAt: string | null;
  }>;

  const marks: SubjectMarkItem[] = rows.map((row) => ({
    subjectId: row.subjectId,
    subjectCode: row.subjectCode,
    subjectName: row.subjectName,
    maximumMarks: row.maximumMarks,
    marksObtained: row.status === 'AVAILABLE' ? row.marksObtained : null,
    status: row.status,
    updatedAt: row.updatedAt,
  }));

  const payload: StudentExamResult = {
    student,
    examination,
    marks,
    summary: calculateExamSummary(marks),
    generatedAt: new Date().toISOString(),
  };

  res.json(payload);
});
