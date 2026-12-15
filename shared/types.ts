export type MarkStatus = 'AVAILABLE' | 'PENDING' | 'ABSENT';

export type UserRole = 'student' | 'admin';

export type ResultStatusCode =
  | 'ALL_AVAILABLE'
  | 'PARTIALLY_UPDATED'
  | 'ALL_PENDING'
  | 'ABSENT_IN_SUBJECTS';

export interface StudentRecord {
  id: number;
  rollNumber: string;
  fullName: string;
  programme: string;
  institution: string;
  university: string;
  academicLevel: string;
  createdAt: string;
}

export interface SubjectRecord {
  id: number;
  subjectCode: string;
  subjectName: string;
  maximumMarks: number;
  displayOrder: number;
}

export interface ExaminationRecord {
  id: number;
  examinationCode: string;
  examinationName: string;
  academicYear: string;
  semester: string;
  displayOrder: number;
}

export interface SubjectMarkItem {
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  maximumMarks: number;
  marksObtained: number | null;
  status: MarkStatus;
  updatedAt: string | null;
}

export interface ExamCalculationSummary {
  totalSubjects: number;
  availableCount: number;
  pendingCount: number;
  absentCount: number;
  availableSubtotal: number;
  availableMaxMarks: number;
  totalMaxMarks: number;
  finalTotal: number | null;
  isComplete: boolean;
  resultStatusCode: ResultStatusCode;
  resultStatusLabel: string;
  resultStatusDescription: string;
}

export interface StudentExamResult {
  student: StudentRecord;
  examination: ExaminationRecord;
  marks: SubjectMarkItem[];
  summary: ExamCalculationSummary;
  generatedAt: string;
}

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  studentId: number | null;
  rollNumber: string | null;
  fullName: string;
  mustChangePassword: boolean;
}

export interface CsvImportPreviewRow {
  rowNumber: number;
  rollNumber: string;
  studentName: string | null;
  rawValue: string;
  parsedStatus: MarkStatus | null;
  parsedMarks: number | null;
  previousStatus: MarkStatus | null;
  previousMarks: number | null;
  action: 'UPDATE' | 'UNCHANGED' | 'ERROR';
  errorMessage: string | null;
}

export interface CsvImportPreviewResponse {
  examination: ExaminationRecord;
  subject: SubjectRecord;
  filename: string;
  totalRows: number;
  validUpdates: number;
  unchangedCount: number;
  errorCount: number;
  duplicateRollNumbers: string[];
  rows: CsvImportPreviewRow[];
}

export interface AuditLogItem {
  id: number;
  adminUsername: string;
  studentRollNumber: string;
  studentName: string;
  examinationName: string;
  subjectCode: string;
  subjectName: string;
  previousValue: string;
  newValue: string;
  actionType: string;
  note: string | null;
  createdAt: string;
}

export interface ImportBatchItem {
  id: number;
  adminUsername: string;
  examinationName: string;
  subjectCode: string;
  subjectName: string;
  filename: string;
  totalRows: number;
  updatedCount: number;
  skippedCount: number;
  createdAt: string;
}
