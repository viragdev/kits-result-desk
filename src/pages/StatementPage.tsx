import { ArrowLeft, Download, GraduationCap, Printer } from 'lucide-react';
import { formatMarkDisplay } from '@shared/calculations';
import type { ExaminationRecord, StudentExamResult } from '@shared/types';
import { MarkStatusBadge } from '@/components/MarkStatusBadge';
import { Button, Card } from '@/components/ui/primitives';
import { generateMarksStatementPdf } from '@/lib/pdf';
import { cn } from '@/lib/utils';

interface StatementPageProps {
  examinations: ExaminationRecord[];
  selectedExamId: number;
  onSelectExam: (examId: number) => void;
  result: StudentExamResult | null;
  onBackToDashboard: () => void;
}

export function StatementPage({
  examinations,
  selectedExamId,
  onSelectExam,
  result,
  onBackToDashboard,
}: StatementPageProps) {
  if (!result) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </main>
    );
  }

  const incompleteSubjects = result.marks.filter((m) => m.status !== 'AVAILABLE');

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8 space-y-5">
      {/* Action Bar (hidden during print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={onBackToDashboard}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Dashboard
          </Button>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {examinations.map((exam) => (
              <button
                key={exam.id}
                type="button"
                onClick={() => onSelectExam(exam.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  exam.id === selectedExamId
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                {exam.examinationName}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print Statement
          </Button>
          <Button variant="primary" onClick={() => generateMarksStatementPdf(result)}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download as PDF
          </Button>
        </div>
      </div>

      {/* Printable Statement Sheet */}
      <Card className="print-only-card overflow-hidden border-slate-200 bg-white shadow-sm">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-6 sm:px-8 text-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 border border-white/15">
                <GraduationCap className="h-6 w-6 text-white" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight">KITS Result Desk</h1>
                <p className="text-xs text-slate-300">
                  Kavikulguru Institute of Technology and Science (KITS), Ramtek • RTMNU
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                Personal Marks Statement
              </p>
              <p className="text-base font-bold">{result.examination.examinationName}</p>
            </div>
          </div>
        </div>

        {/* Student Metadata */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Student Name
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">{result.student.fullName}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Roll Number
              </p>
              <p className="mt-1 font-mono-tabular text-sm font-bold text-slate-900">
                {result.student.rollNumber}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Programme &amp; Level
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {result.student.programme} ({result.student.academicLevel})
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Examination &amp; Session
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {result.examination.examinationName} • {result.examination.semester} ({result.examination.academicYear})
              </p>
            </div>
          </div>

          {/* Subject-wise Marks Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-900 text-[11px] font-semibold uppercase tracking-wider text-white">
                  <th className="py-3 pl-4 pr-3">Code</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3 text-right">Marks Obtained</th>
                  <th className="py-3 px-3 text-right">Maximum</th>
                  <th className="py-3 pl-3 pr-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {result.marks.map((item) => (
                  <tr key={item.subjectId}>
                    <td className="py-3 pl-4 pr-3 font-mono-tabular font-semibold text-slate-800">
                      {item.subjectCode}
                    </td>
                    <td className="py-3 px-3 text-slate-900">{item.subjectName}</td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                      {item.status === 'AVAILABLE' && item.marksObtained !== null
                        ? item.marksObtained
                        : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-slate-500">
                      {item.maximumMarks}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right">
                      <MarkStatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Final Total
              </p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900">
                {result.summary.isComplete && result.summary.finalTotal !== null
                  ? `${result.summary.finalTotal} / ${result.summary.totalMaxMarks}`
                  : 'Not available'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Available Marks Subtotal
              </p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-slate-900">
                {result.summary.availableCount > 0
                  ? `${result.summary.availableSubtotal} / ${result.summary.availableMaxMarks}`
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Result Status
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {result.summary.resultStatusLabel}
              </p>
            </div>
          </div>

          {/* Incomplete / Absent Subject Breakdown */}
          {incompleteSubjects.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                Incomplete / Non-numerical Subject Statuses
              </p>
              <ul className="space-y-1 text-xs text-slate-700">
                {incompleteSubjects.map((item) => (
                  <li key={item.subjectId} className="flex items-center justify-between">
                    <span>
                      <strong className="font-mono-tabular">{item.subjectCode}</strong> — {item.subjectName}
                    </span>
                    <span className="font-semibold">
                      {formatMarkDisplay(item.status, item.marksObtained, item.maximumMarks)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Footer */}
          <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>
              Generated on{' '}
              <span className="font-medium text-slate-700">
                {new Date(result.generatedAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </p>
            <p>
              Student-developed academic reference. Not an official KITS or RTMNU marksheet.
            </p>
          </div>
        </div>
      </Card>
    </main>
  );
}
