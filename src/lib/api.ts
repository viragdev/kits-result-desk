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

const SESSION_TOKEN_STORAGE_KEY = 'kits_result_desk_token';

function getStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/change-password')) {
      setStoredToken(null);
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  auth: {
    me: () => request<{ user: AuthUser }>('/api/auth/me'),
    login: async (identifier: string, password: string) => {
      const res = await request<{ user: AuthUser; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      if (res.token) {
        setStoredToken(res.token);
      }
      return res;
    },
    logout: async () => {
      try {
        return await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
      } finally {
        setStoredToken(null);
      }
    },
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
