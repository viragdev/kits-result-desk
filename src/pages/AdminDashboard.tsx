import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSpreadsheet,
  History,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { formatMarkDisplay } from '@shared/calculations';
import type {
  AuditLogItem,
  CsvImportPreviewResponse,
  ExamCalculationSummary,
  ExaminationRecord,
  ImportBatchItem,
  MarkStatus,
  StudentRecord,
  SubjectMarkItem,
  SubjectRecord,
} from '@shared/types';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

type AdminTab = 'records' | 'import' | 'history' | 'audit' | 'structure';

interface StudentRowItem {
  student: StudentRecord;
  marks: SubjectMarkItem[];
  summary: ExamCalculationSummary;
}

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>('records');
  const [examinations, setExaminations] = useState<ExaminationRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [stats, setStats] = useState<{
    totalStudents: number;
    availableEntries: number;
    pendingEntries: number;
    absentEntries: number;
    totalAuditLogs: number;
  } | null>(null);

  // Records state
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [records, setRecords] = useState<StudentRowItem[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  // Edit modal state
  const [editingTarget, setEditingTarget] = useState<{
    student: StudentRecord;
    mark: SubjectMarkItem;
  } | null>(null);
  const [editStatus, setEditStatus] = useState<MarkStatus>('AVAILABLE');
  const [editMarksValue, setEditMarksValue] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // CSV Import state
  const [importExamId, setImportExamId] = useState<number | null>(null);
  const [importSubjectId, setImportSubjectId] = useState<number | null>(null);
  const [csvFilename, setCsvFilename] = useState('');
  const [csvContent, setCsvContent] = useState('');
  const [preview, setPreview] = useState<CsvImportPreviewResponse | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  // History & Audit state
  const [imports, setImports] = useState<ImportBatchItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // Structure (future exams / subjects) state
  const [newExamCode, setNewExamCode] = useState('');
  const [newExamName, setNewExamName] = useState('');
  const [newExamYear, setNewExamYear] = useState('2026-27');
  const [newExamSem, setNewExamSem] = useState('Semester 1');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubMax, setNewSubMax] = useState('20');
  const [structureMsg, setStructureMsg] = useState<string | null>(null);
  const [structureErr, setStructureErr] = useState<string | null>(null);

  const loadMetadata = async () => {
    const meta = await api.admin.metadata();
    setExaminations(meta.examinations);
    setSubjects(meta.subjects);
    setStats(meta.stats);
    if (meta.examinations.length > 0 && !selectedExamId) {
      setSelectedExamId(meta.examinations[0]!.id);
    }
    if (meta.examinations.length > 0 && !importExamId) {
      setImportExamId(meta.examinations[0]!.id);
    }
    if (meta.subjects.length > 0 && !importSubjectId) {
      setImportSubjectId(meta.subjects[0]!.id);
    }
  };

  const loadStudents = async (examId: number, query: string) => {
    setRecordsLoading(true);
    try {
      const res = await api.admin.students(examId, query);
      setRecords(res.records);
    } finally {
      setRecordsLoading(false);
    }
  };

  const loadHistoryAndAudit = async () => {
    const [impRes, audRes] = await Promise.all([api.admin.imports(), api.admin.auditLogs()]);
    setImports(impRes.imports);
    setAuditLogs(audRes.logs);
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  useEffect(() => {
    if (selectedExamId) {
      loadStudents(selectedExamId, searchQuery);
    }
  }, [selectedExamId, searchQuery]);

  useEffect(() => {
    if (activeTab === 'history' || activeTab === 'audit') {
      loadHistoryAndAudit();
    }
  }, [activeTab]);

  const openEditMark = (student: StudentRecord, mark: SubjectMarkItem) => {
    setEditingTarget({ student, mark });
    setEditStatus(mark.status);
    setEditMarksValue(mark.status === 'AVAILABLE' && mark.marksObtained !== null ? String(mark.marksObtained) : '0');
    setEditNote('');
    setEditError(null);
  };

  const handleSaveMark = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTarget || !selectedExamId) return;
    setEditError(null);

    let parsedMarks: number | null = null;
    if (editStatus === 'AVAILABLE') {
      const n = Number.parseInt(editMarksValue, 10);
      if (!/^\d+$/.test(editMarksValue.trim()) || Number.isNaN(n) || n < 0 || n > editingTarget.mark.maximumMarks) {
        setEditError(`Enter a whole number between 0 and ${editingTarget.mark.maximumMarks}.`);
        return;
      }
      parsedMarks = n;
    }

    setEditSaving(true);
    try {
      await api.admin.updateMark({
        studentId: editingTarget.student.id,
        examinationId: selectedExamId,
        subjectId: editingTarget.mark.subjectId,
        status: editStatus,
        marksObtained: parsedMarks,
        note: editNote,
      });
      setEditingTarget(null);
      await Promise.all([loadStudents(selectedExamId, searchQuery), loadMetadata()]);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save mark.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleCsvFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFilename(file.name);
    setPreview(null);
    setImportError(null);
    setImportSuccess(null);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvContent(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsText(file);
  };

  const handlePreviewCsv = async () => {
    if (!importExamId || !importSubjectId || !csvContent.trim()) {
      setImportError('Select an examination, a subject, and upload or paste CSV data first.');
      return;
    }
    setImportError(null);
    setImportSuccess(null);
    setImportBusy(true);
    try {
      const res = await api.admin.previewCsv({
        examinationId: importExamId,
        subjectId: importSubjectId,
        filename: csvFilename || 'manual_upload.csv',
        csvContent,
      });
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setImportError(err instanceof Error ? err.message : 'Failed to preview CSV.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleCommitCsv = async () => {
    if (!preview || !importExamId || !importSubjectId) return;
    setImportError(null);
    setImportBusy(true);
    try {
      const res = await api.admin.commitCsv({
        examinationId: importExamId,
        subjectId: importSubjectId,
        filename: preview.filename,
        csvContent,
        confirm: true,
      });
      setImportSuccess(
        `Import batch #${res.batchId} saved: ${res.updatedCount} record(s) updated, ${res.unchangedCount} unchanged.`
      );
      setPreview(null);
      await Promise.all([
        loadMetadata(),
        loadHistoryAndAudit(),
        selectedExamId ? loadStudents(selectedExamId, searchQuery) : Promise.resolve(),
      ]);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Commit failed.');
    } finally {
      setImportBusy(false);
    }
  };

  const downloadSampleTemplate = () => {
    const sub = subjects.find((s) => s.id === importSubjectId);
    const col = sub ? sub.subjectCode : 'MARKS';
    const sample = `roll_number,${col}\nCS26001,18\nCS26002,PENDING\nCS26035,ABSENT\n`;
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sample_${col.toLowerCase()}_import.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddExam = async (e: FormEvent) => {
    e.preventDefault();
    setStructureMsg(null);
    setStructureErr(null);
    try {
      await api.admin.createExamination({
        examinationCode: newExamCode,
        examinationName: newExamName,
        academicYear: newExamYear,
        semester: newExamSem,
      });
      setNewExamCode('');
      setNewExamName('');
      setStructureMsg('New examination added and initialized with Pending records for all students.');
      await loadMetadata();
    } catch (err) {
      setStructureErr(err instanceof Error ? err.message : 'Unable to add examination.');
    }
  };

  const handleAddSubject = async (e: FormEvent) => {
    e.preventDefault();
    setStructureMsg(null);
    setStructureErr(null);
    try {
      await api.admin.createSubject({
        subjectCode: newSubCode,
        subjectName: newSubName,
        maximumMarks: Number.parseInt(newSubMax, 10) || 20,
      });
      setNewSubCode('');
      setNewSubName('');
      setStructureMsg('New subject added across all examinations.');
      await loadMetadata();
    } catch (err) {
      setStructureErr(err instanceof Error ? err.message : 'Unable to add subject.');
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Users }> = [
    { id: 'records', label: 'Student Records', icon: Users },
    { id: 'import', label: 'CSV Import', icon: FileSpreadsheet },
    { id: 'history', label: 'Import History', icon: History },
    { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
    { id: 'structure', label: 'Exams & Subjects', icon: Plus },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      {/* Header Banner */}
      <Card className="bg-slate-900 text-white border-slate-800">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-400/30">
                <ShieldCheck className="h-6 w-6 text-blue-300" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                  Protected Admin Console
                </h1>
                <p className="text-xs text-slate-300">
                  Manage student marks, validate bulk CSV imports, and inspect audit logs.
                </p>
              </div>
            </div>

            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-lg bg-white/10 px-3 py-2">
                  <p className="font-mono-tabular text-base font-bold">{stats.totalStudents}</p>
                  <p className="text-[11px] text-slate-300">Students</p>
                </div>
                <div className="rounded-lg bg-white/10 px-3 py-2">
                  <p className="font-mono-tabular text-base font-bold text-emerald-300">
                    {stats.availableEntries}
                  </p>
                  <p className="text-[11px] text-slate-300">Entered</p>
                </div>
                <div className="rounded-lg bg-white/10 px-3 py-2">
                  <p className="font-mono-tabular text-base font-bold text-amber-300">
                    {stats.pendingEntries}
                  </p>
                  <p className="text-[11px] text-slate-300">Pending</p>
                </div>
                <div className="rounded-lg bg-white/10 px-3 py-2">
                  <p className="font-mono-tabular text-base font-bold text-red-300">
                    {stats.absentEntries}
                  </p>
                  <p className="text-[11px] text-slate-300">Absent</p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Admin Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer',
                isActive
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: STUDENT RECORDS */}
      {activeTab === 'records' && (
        <Card>
          <CardHeader className="border-b border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle>Student Examination Records</CardTitle>
                <CardDescription>
                  Search by roll number or student name and click any subject cell to edit marks.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <select
                  aria-label="Filter by examination"
                  value={selectedExamId ?? ''}
                  onChange={(e) => setSelectedExamId(Number(e.target.value))}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {examinations.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.examinationName}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
                  <Input
                    placeholder="Search roll no. or name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 w-full sm:w-64"
                  />
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3">Roll No.</th>
                    <th className="py-3 px-3">Student Name</th>
                    {subjects.map((sub) => (
                      <th key={sub.id} className="py-3 px-2.5 text-center">
                        {sub.subjectCode}
                      </th>
                    ))}
                    <th className="py-3 pl-3 pr-5 text-right">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recordsLoading && records.length === 0 ? (
                    <tr>
                      <td colSpan={subjects.length + 3} className="py-8 text-center text-slate-500">
                        Loading student records...
                      </td>
                    </tr>
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={subjects.length + 3} className="py-8 text-center text-slate-500">
                        No students matched your search.
                      </td>
                    </tr>
                  ) : (
                    records.map(({ student, marks, summary }) => (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-5 pr-3 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                          {student.rollNumber}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800 whitespace-nowrap">
                          {student.fullName}
                        </td>
                        {marks.map((m) => (
                          <td key={m.subjectId} className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => openEditMark(student, m)}
                              title={`Edit ${m.subjectCode} for ${student.rollNumber}`}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors cursor-pointer border',
                                m.status === 'AVAILABLE'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-mono-tabular'
                                  : m.status === 'ABSENT'
                                    ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              )}
                            >
                              {m.status === 'AVAILABLE' ? m.marksObtained : m.status === 'ABSENT' ? 'ABS' : 'PEN'}
                              <Edit3 className="h-3 w-3 opacity-50" aria-hidden="true" />
                            </button>
                          </td>
                        ))}
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          {summary.isComplete && summary.finalTotal !== null ? (
                            <span className="font-mono-tabular font-bold text-slate-900">
                              {summary.finalTotal}/{summary.totalMaxMarks}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500 font-mono-tabular">
                              {summary.availableCount > 0
                                ? `${summary.availableSubtotal}/${summary.availableMaxMarks} (Partial)`
                                : 'Pending'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: CSV IMPORT */}
      {activeTab === 'import' && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle>Import Subject Marks via CSV</CardTitle>
                  <CardDescription>
                    Select the target examination and subject, upload a CSV, preview all changes, and confirm before saving.
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={downloadSampleTemplate}>
                  Download CSV Template
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              {importError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}
              {importSuccess && (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{importSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="imp-exam" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    1. Select Examination
                  </label>
                  <select
                    id="imp-exam"
                    value={importExamId ?? ''}
                    onChange={(e) => {
                      setImportExamId(Number(e.target.value));
                      setPreview(null);
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {examinations.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.examinationName} ({ex.examinationCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="imp-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    2. Select Subject
                  </label>
                  <select
                    id="imp-subject"
                    value={importSubjectId ?? ''}
                    onChange={(e) => {
                      setImportSubjectId(Number(e.target.value));
                      setPreview(null);
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.subjectCode} — {sub.subjectName} (Max {sub.maximumMarks})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="imp-file" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  3. Upload CSV File (or paste below)
                </label>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
                    <Upload className="h-4 w-4 text-slate-500" />
                    <span>{csvFilename || 'Choose .csv file'}</span>
                    <input
                      id="imp-file"
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvFileChange}
                      className="sr-only"
                    />
                  </label>
                  <span className="text-xs text-slate-500">
                    Accepted values: integer <code className="font-mono-tabular">0–20</code>, <code className="font-mono-tabular">PENDING</code>, or <code className="font-mono-tabular">ABSENT</code>.
                  </span>
                </div>
                <textarea
                  rows={5}
                  placeholder={`roll_number,marks\nCS26052,18\nCS26035,ABSENT`}
                  value={csvContent}
                  onChange={(e) => {
                    setCsvContent(e.target.value);
                    setPreview(null);
                  }}
                  className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono-tabular text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end">
                <Button variant="primary" onClick={handlePreviewCsv} disabled={importBusy}>
                  {importBusy ? 'Validating...' : 'Validate & Preview Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {preview && (
            <Card>
              <CardHeader className="border-b border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle>
                      Preview: {preview.examination.examinationName} • {preview.subject.subjectName}
                    </CardTitle>
                    <CardDescription>
                      {preview.totalRows} row(s) inspected • {preview.validUpdates} update(s) • {preview.unchangedCount} unchanged • {preview.errorCount} error(s)
                    </CardDescription>
                  </div>
                  <Button
                    variant="primary"
                    disabled={importBusy || preview.errorCount > 0 || preview.validUpdates === 0}
                    onClick={handleCommitCsv}
                  >
                    Confirm &amp; Save {preview.validUpdates} Update{preview.validUpdates === 1 ? '' : 's'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {preview.duplicateRollNumbers.length > 0 && (
                  <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                    Duplicate roll numbers detected in CSV: {preview.duplicateRollNumbers.join(', ')}
                  </div>
                )}
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2.5 pl-5 pr-3">Row</th>
                        <th className="py-2.5 px-3">Roll Number</th>
                        <th className="py-2.5 px-3">Student</th>
                        <th className="py-2.5 px-3">Current</th>
                        <th className="py-2.5 px-3">Proposed</th>
                        <th className="py-2.5 pl-3 pr-5 text-right">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.rows.map((r) => (
                        <tr key={`${r.rowNumber}-${r.rollNumber}`} className={r.action === 'ERROR' ? 'bg-red-50/60' : ''}>
                          <td className="py-2.5 pl-5 pr-3 font-mono-tabular text-slate-500">{r.rowNumber}</td>
                          <td className="py-2.5 px-3 font-mono-tabular font-semibold text-slate-900">
                            {r.rollNumber || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{r.studentName || '—'}</td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-500">
                            {r.previousStatus
                              ? formatMarkDisplay(r.previousStatus, r.previousMarks, preview.subject.maximumMarks)
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular font-semibold text-slate-900">
                            {r.parsedStatus
                              ? formatMarkDisplay(r.parsedStatus, r.parsedMarks, preview.subject.maximumMarks)
                              : r.rawValue}
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right">
                            {r.action === 'UPDATE' && <Badge variant="blue">Will Update</Badge>}
                            {r.action === 'UNCHANGED' && <Badge variant="neutral">Unchanged</Badge>}
                            {r.action === 'ERROR' && (
                              <span className="text-red-700 font-medium">{r.errorMessage}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: IMPORT HISTORY */}
      {activeTab === 'history' && (
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle>CSV Import History</CardTitle>
            <CardDescription>Completed bulk CSV imports committed by administrators.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 pl-5 pr-3">Batch</th>
                    <th className="py-3 px-3">File</th>
                    <th className="py-3 px-3">Examination</th>
                    <th className="py-3 px-3">Subject</th>
                    <th className="py-3 px-3 text-right">Updated</th>
                    <th className="py-3 px-3 text-right">Skipped</th>
                    <th className="py-3 pl-3 pr-5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {imports.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No CSV imports recorded yet.
                      </td>
                    </tr>
                  ) : (
                    imports.map((imp) => (
                      <tr key={imp.id}>
                        <td className="py-3 pl-5 pr-3 font-mono-tabular font-semibold">#{imp.id}</td>
                        <td className="py-3 px-3 text-slate-900">{imp.filename}</td>
                        <td className="py-3 px-3 text-slate-700">{imp.examinationName}</td>
                        <td className="py-3 px-3 font-mono-tabular text-slate-700">
                          {imp.subjectCode} ({imp.subjectName})
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-emerald-700">
                          {imp.updatedCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular text-slate-500">
                          {imp.skippedCount}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right text-xs text-slate-500">
                          {imp.createdAt}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle>Audit Logs</CardTitle>
            <CardDescription>Immutable trail of manual edits and CSV mark imports.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 pl-5 pr-3">Student</th>
                    <th className="py-3 px-3">Exam / Subject</th>
                    <th className="py-3 px-3">Previous</th>
                    <th className="py-3 px-3">New</th>
                    <th className="py-3 px-3">Type / Note</th>
                    <th className="py-3 pl-3 pr-5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No audit entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 pl-5 pr-3">
                          <div className="font-mono-tabular font-semibold text-slate-900">
                            {log.studentRollNumber}
                          </div>
                          <div className="text-xs text-slate-500">{log.studentName}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-900">{log.examinationName}</div>
                          <div className="font-mono-tabular text-xs text-slate-500">{log.subjectCode}</div>
                        </td>
                        <td className="py-3 px-3 font-mono-tabular text-slate-500">{log.previousValue}</td>
                        <td className="py-3 px-3 font-mono-tabular font-semibold text-slate-900">
                          {log.newValue}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">{log.actionType}</span>
                          {log.note && <span className="block text-slate-500">{log.note}</span>}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right text-xs text-slate-500">{log.createdAt}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 5: EXAMS & SUBJECTS EXPANSION */}
      {activeTab === 'structure' && (
        <div className="space-y-4">
          {structureMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
              {structureMsg}
            </div>
          )}
          {structureErr && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              {structureErr}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Add Future Examination</CardTitle>
                <CardDescription>
                  Support End Semester 1, End Semester 2, or Second-Year assessments without affecting existing records.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddExam} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Examination Code
                    </label>
                    <Input
                      placeholder="e.g. ES1"
                      value={newExamCode}
                      onChange={(e) => setNewExamCode(e.target.value)}
                      className="font-mono-tabular uppercase"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Examination Name
                    </label>
                    <Input
                      placeholder="e.g. End Semester 1"
                      value={newExamName}
                      onChange={(e) => setNewExamName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Academic Year
                      </label>
                      <Input value={newExamYear} onChange={(e) => setNewExamYear(e.target.value)} required />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Semester
                      </label>
                      <Input value={newExamSem} onChange={(e) => setNewExamSem(e.target.value)} required />
                    </div>
                  </div>
                  <Button type="submit" variant="primary" className="w-full">
                    Add Examination
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Add Additional Subject</CardTitle>
                <CardDescription>
                  Register new curriculum subjects for upcoming semesters.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddSubject} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subject Code
                    </label>
                    <Input
                      placeholder="e.g. DS"
                      value={newSubCode}
                      onChange={(e) => setNewSubCode(e.target.value)}
                      className="font-mono-tabular uppercase"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subject Name
                    </label>
                    <Input
                      placeholder="e.g. Data Structures"
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Maximum Marks
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      value={newSubMax}
                      onChange={(e) => setNewSubMax(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" variant="primary" className="w-full">
                    Add Subject
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* INDIVIDUAL MARK EDIT MODAL */}
      {editingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Update Mark • {editingTarget.mark.subjectCode}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingTarget.student.rollNumber} — {editingTarget.student.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMark} className="mt-5 space-y-4">
              {editError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['AVAILABLE', 'PENDING', 'ABSENT'] as MarkStatus[]).map((statusOption) => (
                    <button
                      key={statusOption}
                      type="button"
                      onClick={() => setEditStatus(statusOption)}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors',
                        editStatus === statusOption
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      )}
                    >
                      {statusOption === 'AVAILABLE'
                        ? 'Marks'
                        : statusOption === 'PENDING'
                          ? 'Pending'
                          : 'Absent'}
                    </button>
                  ))}
                </div>
              </div>

              {editStatus === 'AVAILABLE' && (
                <div>
                  <label htmlFor="edit-marks-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Marks Obtained (0 to {editingTarget.mark.maximumMarks})
                  </label>
                  <Input
                    id="edit-marks-input"
                    type="number"
                    min={0}
                    max={editingTarget.mark.maximumMarks}
                    value={editMarksValue}
                    onChange={(e) => setEditMarksValue(e.target.value)}
                    className="font-mono-tabular"
                    required
                  />
                </div>
              )}

              <div>
                <label htmlFor="edit-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Audit Note (optional)
                </label>
                <Input
                  id="edit-note"
                  placeholder="e.g. Revaluation update"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditingTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={editSaving}>
                  {editSaving ? 'Saving...' : 'Save Update'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
