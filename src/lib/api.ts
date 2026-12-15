import type {
  AuditLogItem,
  AuthUser,
  CsvImportPreviewResponse,
  ExaminationRecord,
  ImportBatchItem,
  MarkStatus,
  StudentExamResult,
  StudentRecord,
  SubjectMarkItem,
  SubjectRecord,
  ExamCalculationSummary,
} from '@shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  auth: {
    me: () => request<{ user: AuthUser }>('/api/auth/me'),
    login: (identifier: string, password: string) =>
      request<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ ok: boolean; message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    forgotPassword: (identifier: string, email: string) =>
      request<{ ok: boolean; message: string; localVerificationCode?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, email }),
      }),
    resetPassword: (identifier: string, verificationCode: string, newPassword: string) =>
      request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, verificationCode, newPassword }),
      }),
  },
  student: {
    examinations: () =>
      request<{ examinations: ExaminationRecord[]; subjects: SubjectRecord[] }>('/api/student/examinations'),
    results: (examId: number) => request<StudentExamResult>(`/api/student/results?examId=${examId}`),
  },
  demo: {
    results: (examCode: 'MS1' | 'MS2') =>
      request<{ examinations: ExaminationRecord[]; result: StudentExamResult }>(
        `/api/demo/results?examCode=${examCode}`
      ),
  },
  admin: {
    metadata: () =>
      request<{
        examinations: ExaminationRecord[];
        subjects: SubjectRecord[];
        stats: {
          totalStudents: number;
          availableEntries: number;
          pendingEntries: number;
          absentEntries: number;
          totalAuditLogs: number;
        };
      }>('/api/admin/metadata'),
    students: (examId: number, search: string) =>
      request<{
        examination: ExaminationRecord | null;
        subjects: SubjectRecord[];
        records: Array<{
          student: StudentRecord;
          marks: SubjectMarkItem[];
          summary: ExamCalculationSummary;
        }>;
      }>(`/api/admin/students?examId=${examId}&search=${encodeURIComponent(search)}`),
    updateMark: (payload: {
      studentId: number;
      examinationId: number;
      subjectId: number;
      status: MarkStatus;
      marksObtained: number | null;
      note?: string;
    }) =>
      request<{ ok: boolean; previousValue: string; newValue: string }>('/api/admin/marks', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    previewCsv: (payload: {
      examinationId: number;
      subjectId: number;
      filename: string;
      csvContent: string;
    }) =>
      request<CsvImportPreviewResponse>('/api/admin/import/preview', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    commitCsv: (payload: {
      examinationId: number;
      subjectId: number;
      filename: string;
      csvContent: string;
      confirm: boolean;
    }) =>
      request<{ ok: boolean; batchId: number; updatedCount: number; unchangedCount: number }>(
        '/api/admin/import/commit',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    imports: () => request<{ imports: ImportBatchItem[] }>('/api/admin/imports'),
    auditLogs: () => request<{ logs: AuditLogItem[] }>('/api/admin/audit-logs'),
    createExamination: (payload: {
      examinationCode: string;
      examinationName: string;
      academicYear: string;
      semester: string;
    }) =>
      request<{ ok: boolean; id: number }>('/api/admin/examinations', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    createSubject: (payload: { subjectCode: string; subjectName: string; maximumMarks: number }) =>
      request<{ ok: boolean; id: number }>('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
};
