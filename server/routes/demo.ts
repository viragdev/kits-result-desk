import { Router } from 'express';
import { calculateExamSummary } from '../../shared/calculations';
import type { ExaminationRecord, StudentExamResult, SubjectMarkItem } from '../../shared/types';

export const demoRouter = Router();

/**
 * Isolated demo mode using strictly FICTIONAL sample data.
 * Never queries or exposes any of the 68 real student records.
 */
const FICTIONAL_EXAMINATIONS: ExaminationRecord[] = [
  {
    id: 1,
    examinationCode: 'MS1',
    examinationName: 'Mid Semester 1',
    academicYear: '2026-27',
    semester: 'Semester 1',
    displayOrder: 1,
  },
  {
    id: 2,
    examinationCode: 'MS2',
    examinationName: 'Mid Semester 2',
    academicYear: '2026-27',
    semester: 'Semester 1',
    displayOrder: 2,
  },
];

const FICTIONAL_STUDENT = {
  id: 0,
  rollNumber: 'DEMO001',
  fullName: 'AARAV VIKRAM DESHMUKH (DEMO)',
  programme: 'B.Tech CSE (AI & ML)',
  institution: 'KITS Ramtek',
  university: 'RTMNU',
  academicLevel: 'First Year',
  createdAt: '2026-09-01T00:00:00.000Z',
};

const FICTIONAL_MARKS: Record<'MS1' | 'MS2', SubjectMarkItem[]> = {
  MS1: [
    {
      subjectId: 1,
      subjectCode: 'AA',
      subjectName: 'Applied Algebra',
      maximumMarks: 20,
      marksObtained: 18,
      status: 'AVAILABLE',
      updatedAt: '2026-10-12T10:30:00.000Z',
    },
    {
      subjectId: 2,
      subjectCode: 'BEE',
      subjectName: 'Basics of Electronics Engineering',
      maximumMarks: 20,
      marksObtained: 15,
      status: 'AVAILABLE',
      updatedAt: '2026-10-12T10:30:00.000Z',
    },
    {
      subjectId: 3,
      subjectCode: 'BE',
      subjectName: 'Biology for Engineers',
      maximumMarks: 20,
      marksObtained: 16,
      status: 'AVAILABLE',
      updatedAt: '2026-10-12T10:30:00.000Z',
    },
    {
      subjectId: 4,
      subjectCode: 'CS',
      subjectName: 'Communication Skills',
      maximumMarks: 20,
      marksObtained: 17,
      status: 'AVAILABLE',
      updatedAt: '2026-10-12T10:30:00.000Z',
    },
    {
      subjectId: 5,
      subjectCode: 'PSC',
      subjectName: 'Problem Solving Using C',
      maximumMarks: 20,
      marksObtained: 19,
      status: 'AVAILABLE',
      updatedAt: '2026-10-12T10:30:00.000Z',
    },
  ],
  MS2: [
    {
      subjectId: 1,
      subjectCode: 'AA',
      subjectName: 'Applied Algebra',
      maximumMarks: 20,
      marksObtained: 16,
      status: 'AVAILABLE',
      updatedAt: '2026-11-20T14:00:00.000Z',
    },
    {
      subjectId: 2,
      subjectCode: 'BEE',
      subjectName: 'Basics of Electronics Engineering',
      maximumMarks: 20,
      marksObtained: null,
      status: 'PENDING',
      updatedAt: null,
    },
    {
      subjectId: 3,
      subjectCode: 'BE',
      subjectName: 'Biology for Engineers',
      maximumMarks: 20,
      marksObtained: null,
      status: 'ABSENT',
      updatedAt: '2026-11-20T14:00:00.000Z',
    },
    {
      subjectId: 4,
      subjectCode: 'CS',
      subjectName: 'Communication Skills',
      maximumMarks: 20,
      marksObtained: null,
      status: 'PENDING',
      updatedAt: null,
    },
    {
      subjectId: 5,
      subjectCode: 'PSC',
      subjectName: 'Problem Solving Using C',
      maximumMarks: 20,
      marksObtained: 18,
      status: 'AVAILABLE',
      updatedAt: '2026-11-20T14:00:00.000Z',
    },
  ],
};

demoRouter.get('/results', (req, res) => {
  const code = typeof req.query.examCode === 'string' && req.query.examCode.toUpperCase() === 'MS2' ? 'MS2' : 'MS1';
  const examination = FICTIONAL_EXAMINATIONS.find((e) => e.examinationCode === code)!;
  const marks = FICTIONAL_MARKS[code];
  const result: StudentExamResult = {
    student: FICTIONAL_STUDENT,
    examination,
    marks,
    summary: calculateExamSummary(marks),
    generatedAt: new Date().toISOString(),
  };

  res.json({
    examinations: FICTIONAL_EXAMINATIONS,
    result,
  });
});
